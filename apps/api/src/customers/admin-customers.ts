import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common'
import { Prisma, type RequestStatus } from '../generated/prisma/client.js'
import {
  pageQuerySchema,
  resetPasswordSchema,
  setActiveSchema,
  walletAdjustSchema,
  type AdminCustomerDetailDto,
  type AdminCustomerDto,
  type DashboardDto,
  type Paginated,
} from '@flash/shared'
import type { z } from 'zod'
import { hashPassword } from '../auth/auth.controller.js'
import { AdminGuard, CurrentUser, type SessionUser } from '../auth/session.js'
import { NotFound } from '../common/errors.js'
import { parseSearch } from '../common/search.js'
import { zod } from '../common/validation.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { summaryInclude, toSummaryDto } from '../requests/mappers.js'
import { Ledger, toTxDto, txInclude } from '../wallet/ledger.js'

const PAGE_SIZE = 25

const customerSelect = {
  id: true,
  name: true,
  phone: true,
  isActive: true,
  createdAt: true,
  wallet: { select: { balance: true } },
  _count: { select: { requests: true } },
} satisfies Prisma.UserSelect

/** Customers have no record number, so a short number is the part of a phone the admin remembers. */
function searchWhere(q: string): Prisma.UserWhereInput {
  const term = parseSearch(q)
  if (term.kind === 'name') return { name: { contains: term.value, mode: 'insensitive' } }
  return { phone: { contains: term.kind === 'phone' ? term.value : q.replace(/\D/g, '').replace(/^0/, '') } }
}

const toCustomerDto = (u: Prisma.UserGetPayload<{ select: typeof customerSelect }>): AdminCustomerDto => ({
  id: u.id,
  name: u.name,
  phone: u.phone,
  isActive: u.isActive,
  balance: u.wallet?.balance.toFixed(2) ?? '0.00',
  requestCount: u._count.requests,
  createdAt: u.createdAt.toISOString(),
})

@Controller('admin/customers')
@UseGuards(AdminGuard)
export class AdminCustomersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: Ledger,
  ) {}

  @Get()
  async list(@Query(zod(pageQuerySchema)) query: z.output<typeof pageQuerySchema>): Promise<Paginated<AdminCustomerDto>> {
    const where: Prisma.UserWhereInput = {
      role: 'CUSTOMER',
      ...(query.q ? searchWhere(query.q) : {}),
    }
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({ where, select: customerSelect, orderBy: { createdAt: 'desc' }, skip: (query.page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
      this.prisma.user.count({ where }),
    ])
    return { items: rows.map(toCustomerDto), page: query.page, pageSize: PAGE_SIZE, total }
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<AdminCustomerDetailDto> {
    const user = await this.prisma.user.findFirst({ where: { id, role: 'CUSTOMER' }, select: customerSelect })
    if (!user) throw new NotFound('الزبون غير موجود')
    const [requests, transactions] = await Promise.all([
      this.prisma.buyRequest.findMany({ where: { userId: id }, include: summaryInclude, orderBy: { createdAt: 'desc' }, take: 50 }),
      this.prisma.walletTransaction.findMany({ where: { wallet: { userId: id } }, include: txInclude, orderBy: { createdAt: 'desc' }, take: 50 }),
    ])
    return { ...toCustomerDto(user), requests: requests.map(toSummaryDto), transactions: transactions.map(toTxDto) }
  }

  @Post(':id/wallet-adjust')
  @HttpCode(204)
  async adjustWallet(
    @CurrentUser() admin: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(zod(walletAdjustSchema)) body: z.output<typeof walletAdjustSchema>,
  ) {
    const amount = new Prisma.Decimal(body.amountLyd)
    await this.prisma.$transaction((tx) =>
      this.ledger.post(tx, { userId: id, amount, type: amount.isPositive() ? 'MANUAL_CREDIT' : 'MANUAL_DEBIT', note: body.note, actorId: admin.id }),
    )
  }

  /** There is no SMS yet, so forgotten passwords are reset by Flash. Signs the customer out everywhere. */
  @Post(':id/reset-password')
  @HttpCode(204)
  async resetPassword(@Param('id', ParseUUIDPipe) id: string, @Body(zod(resetPasswordSchema)) body: z.output<typeof resetPasswordSchema>) {
    const updated = await this.prisma.user.updateMany({
      where: { id, role: 'CUSTOMER' },
      data: { passwordHash: await hashPassword(body.password), tokenVersion: { increment: 1 }, failedLogins: 0, lockedUntil: null },
    })
    if (updated.count === 0) throw new NotFound('الزبون غير موجود')
  }

  @Post(':id/active')
  @HttpCode(204)
  async setActive(@Param('id', ParseUUIDPipe) id: string, @Body(zod(setActiveSchema)) body: z.output<typeof setActiveSchema>) {
    const updated = await this.prisma.user.updateMany({
      where: { id, role: 'CUSTOMER' },
      data: { isActive: body.isActive, ...(body.isActive ? {} : { tokenVersion: { increment: 1 } }) },
    })
    if (updated.count === 0) throw new NotFound('الزبون غير موجود')
  }
}

@Controller('admin/dashboard')
@UseGuards(AdminGuard)
export class AdminDashboardController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(): Promise<DashboardDto> {
    const count = (status: RequestStatus[]) => this.prisma.buyRequest.count({ where: { status: { in: status } } })
    const monthStart = new Date()
    monthStart.setUTCDate(1)
    monthStart.setUTCHours(0, 0, 0, 0)
    const [pendingQuotes, awaitingPayment, expiredQuotes, toPurchase, inChina, awaitingShippingPayment, inTransit, readyForPickup, pendingTopUps, customers, wallets, revenue] =
      await Promise.all([
        count(['PENDING_QUOTE']),
        // A quote past its validity is not "awaiting payment": the customer must ask for a new price first.
        this.prisma.buyRequest.count({ where: { status: 'QUOTED', quoteExpiresAt: { gt: new Date() } } }),
        this.prisma.buyRequest.count({ where: { status: 'QUOTED', quoteExpiresAt: { lte: new Date() } } }),
        count(['PAID']),
        count(['PURCHASED', 'SELLER_SHIPPED', 'AT_CHINA_WAREHOUSE']),
        count(['AWAITING_SHIPPING_PAYMENT']),
        count(['SHIPPING_PAID', 'IN_TRANSIT']),
        count(['ARRIVED_LIBYA']),
        this.prisma.topUpRequest.count({ where: { status: 'PENDING' } }),
        this.prisma.user.count({ where: { role: 'CUSTOMER' } }),
        this.prisma.wallet.aggregate({ _sum: { balance: true }, where: { user: { role: 'CUSTOMER' } } }),
        this.prisma.walletTransaction.aggregate({
          _sum: { amount: true },
          where: { createdAt: { gte: monthStart }, type: { in: ['ORDER_PAYMENT', 'SHIPPING_PAYMENT', 'PRICE_ADJUSTMENT', 'REFUND'] } },
        }),
      ])
    return {
      pendingQuotes,
      awaitingPayment,
      expiredQuotes,
      toPurchase,
      inChina,
      awaitingShippingPayment,
      inTransit,
      readyForPickup,
      pendingTopUps,
      customers,
      walletsTotal: (wallets._sum.balance ?? new Prisma.Decimal(0)).toFixed(2),
      revenueThisMonthLyd: (revenue._sum.amount ?? new Prisma.Decimal(0)).neg().toFixed(2),
    }
  }
}
