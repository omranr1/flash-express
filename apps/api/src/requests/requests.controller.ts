import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common'
import type { Prisma } from '../generated/prisma/client.js'
import {
  adjustSchema,
  advanceSchema,
  cancelSchema,
  createRequestSchema,
  estimateSchema,
  pageQuerySchema,
  payRequestSchema,
  payShippingSchema,
  quoteSchema,
  REQUEST_STATUSES,
  sellerTrackingSchema,
  weightSchema,
  type AdminRequestDetailDto,
  type AdminRequestSummaryDto,
  type Paginated,
  type RequestDetailDto,
  type RequestSummaryDto,
} from '@flash/shared'
import { z } from 'zod'
import { AdminGuard, CurrentUser, CustomerGuard, type SessionUser } from '../auth/session.js'
import { NotFound } from '../common/errors.js'
import { parseSearch } from '../common/search.js'
import { zod } from '../common/validation.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { SettingsService } from '../settings/settings.js'
import { toTxDto, txInclude } from '../wallet/ledger.js'
import { detailInclude, summaryInclude, toDetailDto, toSummaryDto } from './mappers.js'
import { RequestsService } from './requests.service.js'

const PAGE_SIZE = 20

function searchWhere(q: string): Prisma.BuyRequestWhereInput {
  const term = parseSearch(q)
  if (term.kind === 'number') return { number: term.value }
  if (term.kind === 'phone') return { user: { phone: { contains: term.value } } }
  return { user: { name: { contains: term.value, mode: 'insensitive' } } }
}

const listQuery = pageQuerySchema.extend({
  status: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',') : []))
    .pipe(z.array(z.enum(REQUEST_STATUSES))),
})

@Controller('requests')
@UseGuards(CustomerGuard)
export class RequestsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requests: RequestsService,
  ) {}

  @Get()
  async list(@CurrentUser() user: SessionUser, @Query(zod(listQuery)) query: z.output<typeof listQuery>): Promise<Paginated<RequestSummaryDto>> {
    const where: Prisma.BuyRequestWhereInput = { userId: user.id, ...(query.status.length ? { status: { in: query.status } } : {}) }
    const [rows, total] = await Promise.all([
      this.prisma.buyRequest.findMany({ where, include: summaryInclude, orderBy: { createdAt: 'desc' }, skip: (query.page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
      this.prisma.buyRequest.count({ where }),
    ])
    return { items: rows.map(toSummaryDto), page: query.page, pageSize: PAGE_SIZE, total }
  }

  @Post()
  async create(@CurrentUser() user: SessionUser, @Body(zod(createRequestSchema)) body: z.output<typeof createRequestSchema>) {
    const request = await this.requests.create(user.id, body)
    return { id: request.id, number: request.number }
  }

  @Post('estimate')
  @HttpCode(200)
  estimate(@Body(zod(estimateSchema)) body: z.output<typeof estimateSchema>) {
    return this.requests.estimate(body)
  }

  @Get(':id')
  async get(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string): Promise<RequestDetailDto> {
    const r = await this.prisma.buyRequest.findFirst({ where: { id, userId: user.id }, include: detailInclude })
    if (!r) throw new NotFound('الطلب غير موجود')
    return toDetailDto(r)
  }

  @Post(':id/pay')
  @HttpCode(204)
  async pay(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string, @Body(zod(payRequestSchema)) body: z.output<typeof payRequestSchema>) {
    await this.requests.pay(user.id, id, body.expectedLyd)
  }

  @Post(':id/pay-shipping')
  @HttpCode(204)
  async payShipping(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(zod(payShippingSchema)) body: z.output<typeof payShippingSchema>,
  ) {
    await this.requests.payShipping(user.id, id, body.expectedLyd)
  }

  @Post(':id/cancel')
  @HttpCode(204)
  async cancel(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.requests.cancelByCustomer(user.id, id)
  }

  @Post(':id/requote')
  @HttpCode(204)
  async requote(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.requests.requestRequote(user.id, id)
  }
}

@Controller('admin/requests')
@UseGuards(AdminGuard)
export class AdminRequestsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requests: RequestsService,
    private readonly settings: SettingsService,
  ) {}

  @Get()
  async list(@Query(zod(listQuery)) query: z.output<typeof listQuery>): Promise<Paginated<AdminRequestSummaryDto>> {
    const q = query.q?.replace(/^#/, '')
    const where: Prisma.BuyRequestWhereInput = {
      ...(query.status.length ? { status: { in: query.status } } : {}),
      ...(q ? searchWhere(q) : {}),
    }
    const [rows, total] = await Promise.all([
      this.prisma.buyRequest.findMany({
        where,
        include: { ...summaryInclude, user: { select: { id: true, name: true, phone: true } } },
        orderBy: { updatedAt: query.status.length ? 'asc' : 'desc' },
        skip: (query.page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      this.prisma.buyRequest.count({ where }),
    ])
    return { items: rows.map((r) => ({ ...toSummaryDto(r), customer: r.user })), page: query.page, pageSize: PAGE_SIZE, total }
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<AdminRequestDetailDto> {
    const [r, s] = await Promise.all([
      this.prisma.buyRequest.findUnique({
        where: { id },
        include: {
          ...detailInclude,
          user: { select: { id: true, name: true, phone: true, wallet: { select: { balance: true } } } },
          transactions: { include: txInclude, orderBy: { createdAt: 'asc' } },
        },
      }),
      this.settings.get(),
    ])
    if (!r) throw new NotFound('الطلب غير موجود')
    return {
      ...toDetailDto(r),
      customer: { id: r.user.id, name: r.user.name, phone: r.user.phone, balance: r.user.wallet?.balance.toFixed(2) ?? '0.00' },
      profitCny: r.profitCny?.toFixed(2) ?? null,
      cnyToLyd: r.cnyToLyd?.toString() ?? null,
      usdToLyd: r.usdToLyd?.toString() ?? null,
      marginPercent: r.marginPercent?.toString() ?? null,
      minProfitCny: r.minProfitCny?.toFixed(2) ?? null,
      transactions: r.transactions.map(toTxDto),
      chinaWarehouseAddress: s.chinaWarehouseAddress,
    }
  }

  @Post(':id/quote')
  @HttpCode(204)
  quote(@CurrentUser() admin: SessionUser, @Param('id', ParseUUIDPipe) id: string, @Body(zod(quoteSchema)) body: z.output<typeof quoteSchema>) {
    return this.requests.quote(admin, id, body)
  }

  @Post(':id/advance')
  @HttpCode(204)
  advance(@CurrentUser() admin: SessionUser, @Param('id', ParseUUIDPipe) id: string, @Body(zod(advanceSchema)) body: z.output<typeof advanceSchema>) {
    return this.requests.advance(admin, id, body.note)
  }

  @Post(':id/weight')
  @HttpCode(204)
  weight(@CurrentUser() admin: SessionUser, @Param('id', ParseUUIDPipe) id: string, @Body(zod(weightSchema)) body: z.output<typeof weightSchema>) {
    return this.requests.setWeight(admin, id, body.weightKg)
  }

  @Post(':id/adjust')
  @HttpCode(204)
  adjust(@CurrentUser() admin: SessionUser, @Param('id', ParseUUIDPipe) id: string, @Body(zod(adjustSchema)) body: z.output<typeof adjustSchema>) {
    return this.requests.adjust(admin, id, body)
  }

  @Post(':id/cancel')
  @HttpCode(204)
  cancel(@CurrentUser() admin: SessionUser, @Param('id', ParseUUIDPipe) id: string, @Body(zod(cancelSchema)) body: z.output<typeof cancelSchema>) {
    return this.requests.cancelByAdmin(admin, id, body)
  }

  @Patch(':id/sellers/:sellerId')
  @HttpCode(204)
  tracking(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('sellerId', ParseUUIDPipe) sellerId: string,
    @Body(zod(sellerTrackingSchema)) body: z.output<typeof sellerTrackingSchema>,
  ) {
    return this.requests.setTracking(id, sellerId, body.trackingNumber)
  }
}
