import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { Prisma, type TopUpStatus } from '../generated/prisma/client.js'
import {
  pageQuerySchema,
  RECEIPT_MAX_BYTES,
  rejectTopUpSchema,
  topUpSchema,
  TOP_UP_STATUSES,
  type AdminTopUpDto,
  type Paginated,
  type TopUpDto,
  type WalletDto,
} from '@flash/shared'
import type { Response } from 'express'
import { z } from 'zod'
import { AdminGuard, CurrentUser, CustomerGuard, type SessionUser } from '../auth/session.js'
import { DomainError, NotFound } from '../common/errors.js'
import { detectReceiptType } from '../common/file-type.js'
import { parseSearch } from '../common/search.js'
import { zod } from '../common/validation.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { Ledger, toTxDto, txInclude } from './ledger.js'

const PAGE_SIZE = 20

type UploadedReceipt = { size: number; buffer: Buffer }

const topUpInclude = { method: { select: { name: true } } } satisfies Prisma.TopUpRequestInclude
type TopUpRow = Prisma.TopUpRequestGetPayload<{ include: typeof topUpInclude }>

const toTopUpDto = (t: TopUpRow): TopUpDto => ({
  id: t.id,
  number: t.number,
  amount: t.amount.toFixed(2),
  status: t.status,
  methodName: t.method.name,
  note: t.note,
  rejectReason: t.rejectReason,
  receiptFileId: t.receiptId,
  createdAt: t.createdAt.toISOString(),
  reviewedAt: t.reviewedAt?.toISOString() ?? null,
})

function sendFile(res: Response, file: { mimeType: string; data: Uint8Array }) {
  res.setHeader('Content-Type', file.mimeType)
  res.setHeader('Cache-Control', 'private, max-age=3600')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Disposition', 'inline')
  res.end(Buffer.from(file.data))
}

@Controller()
@UseGuards(CustomerGuard)
export class WalletController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('wallet')
  async wallet(@CurrentUser() user: SessionUser, @Query(zod(pageQuerySchema)) query: z.output<typeof pageQuerySchema>): Promise<WalletDto> {
    const wallet = await this.prisma.wallet.findUniqueOrThrow({ where: { userId: user.id } })
    const [items, total] = await Promise.all([
      this.prisma.walletTransaction.findMany({
        where: { walletId: wallet.id },
        include: txInclude,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      this.prisma.walletTransaction.count({ where: { walletId: wallet.id } }),
    ])
    return { balance: wallet.balance.toFixed(2), transactions: { items: items.map(toTxDto), page: query.page, pageSize: PAGE_SIZE, total } }
  }

  @Get('wallet/top-ups')
  async topUps(@CurrentUser() user: SessionUser): Promise<TopUpDto[]> {
    const rows = await this.prisma.topUpRequest.findMany({ where: { userId: user.id }, include: topUpInclude, orderBy: { createdAt: 'desc' }, take: 50 })
    return rows.map(toTopUpDto)
  }

  @Post('wallet/top-ups')
  @UseInterceptors(FileInterceptor('receipt', { limits: { fileSize: RECEIPT_MAX_BYTES, files: 1 } }))
  async createTopUp(
    @CurrentUser() user: SessionUser,
    @Body(zod(topUpSchema)) body: z.output<typeof topUpSchema>,
    @UploadedFile() receipt: UploadedReceipt | undefined,
  ): Promise<TopUpDto> {
    if (!receipt) throw new BadRequestException({ message: 'أرفق صورة الإيصال' })
    const mimeType = detectReceiptType(receipt.buffer)
    if (!mimeType) throw new BadRequestException({ message: 'الإيصال يجب أن يكون صورة (JPG أو PNG) أو PDF' })
    const method = await this.prisma.paymentMethod.findFirst({ where: { id: body.methodId, isActive: true } })
    if (!method) throw new DomainError('طريقة الدفع غير متاحة')
    const pending = await this.prisma.topUpRequest.count({ where: { userId: user.id, status: 'PENDING' } })
    if (pending >= 3) throw new DomainError('لديك 3 طلبات شحن قيد المراجعة. انتظر مراجعتها أولاً')

    const topUp = await this.prisma.topUpRequest.create({
      data: {
        user: { connect: { id: user.id } },
        method: { connect: { id: method.id } },
        amount: new Prisma.Decimal(body.amount),
        note: body.note ?? null,
        receipt: { create: { ownerId: user.id, mimeType, size: receipt.size, data: new Uint8Array(receipt.buffer) } },
      },
      include: topUpInclude,
    })
    return toTopUpDto(topUp)
  }

  @Get('files/:id')
  async file(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const file = await this.prisma.storedFile.findFirst({ where: { id, ownerId: user.id } })
    if (!file) throw new NotFound('الملف غير موجود')
    sendFile(res, file)
  }
}

const topUpListQuery = pageQuerySchema.extend({ status: z.enum(TOP_UP_STATUSES).optional() })

function topUpSearch(q: string): Prisma.TopUpRequestWhereInput {
  const term = parseSearch(q)
  if (term.kind === 'number') return { number: term.value }
  if (term.kind === 'phone') return { user: { phone: { contains: term.value } } }
  return { user: { name: { contains: term.value, mode: 'insensitive' } } }
}

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminTopUpsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: Ledger,
  ) {}

  @Get('top-ups')
  async list(@Query(zod(topUpListQuery)) query: z.output<typeof topUpListQuery>): Promise<Paginated<AdminTopUpDto>> {
    const where: Prisma.TopUpRequestWhereInput = {
      ...(query.status ? { status: query.status as TopUpStatus } : {}),
      ...(query.q ? topUpSearch(query.q) : {}),
    }
    const [rows, total] = await Promise.all([
      this.prisma.topUpRequest.findMany({
        where,
        include: { ...topUpInclude, user: { select: { id: true, name: true, phone: true, wallet: { select: { balance: true } } } } },
        orderBy: query.status === 'PENDING' ? { createdAt: 'asc' } : { createdAt: 'desc' },
        skip: (query.page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      this.prisma.topUpRequest.count({ where }),
    ])
    return {
      items: rows.map((t) => ({
        ...toTopUpDto(t),
        customer: { id: t.user.id, name: t.user.name, phone: t.user.phone, balance: t.user.wallet?.balance.toFixed(2) ?? '0.00' },
      })),
      page: query.page,
      pageSize: PAGE_SIZE,
      total,
    }
  }

  @Post('top-ups/:id/approve')
  async approve(@CurrentUser() admin: SessionUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.topUpRequest.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: 'APPROVED', reviewedById: admin.id, reviewedAt: new Date() },
      })
      if (claimed.count === 0) throw new DomainError('تمت مراجعة هذا الطلب مسبقاً')
      const topUp = await tx.topUpRequest.findUniqueOrThrow({ where: { id } })
      await this.ledger.post(tx, {
        userId: topUp.userId,
        amount: topUp.amount,
        type: 'TOP_UP',
        note: `شحن رقم ${topUp.number}`,
        topUpId: topUp.id,
        actorId: admin.id,
      })
    })
    return { id }
  }

  @Post('top-ups/:id/reject')
  async reject(
    @CurrentUser() admin: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(zod(rejectTopUpSchema)) body: z.output<typeof rejectTopUpSchema>,
  ) {
    const updated = await this.prisma.topUpRequest.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: 'REJECTED', rejectReason: body.reason, reviewedById: admin.id, reviewedAt: new Date() },
    })
    if (updated.count === 0) throw new DomainError('تمت مراجعة هذا الطلب مسبقاً')
    return { id }
  }

  @Get('files/:id')
  async file(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const file = await this.prisma.storedFile.findUnique({ where: { id } })
    if (!file) throw new NotFound('الملف غير موجود')
    sendFile(res, file)
  }
}
