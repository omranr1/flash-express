import { Injectable } from '@nestjs/common'
import { Prisma, type RequestStatus } from '../generated/prisma/client.js'
import {
  ADJUSTABLE,
  calculateQuote,
  calculateShipping,
  CUSTOMER_CANCELLABLE,
  nextAdminStatus,
  QUOTABLE,
  REQUEST_STATUS_META,
  TERMINAL,
  WEIGHABLE,
  type adjustSchema,
  type cancelSchema,
  type createRequestSchema,
  type estimateSchema,
  type EstimateDto,
  type quoteSchema,
} from '@flash/shared'
import type { z } from 'zod'
import { DomainError, NotFound } from '../common/errors.js'
import { PrismaService, type Tx } from '../prisma/prisma.service.js'
import { SettingsService } from '../settings/settings.js'
import { Ledger } from '../wallet/ledger.js'

const D = (v: string | number | Prisma.Decimal) => new Prisma.Decimal(v)
const HOUR = 60 * 60 * 1000

type Actor = { id: string }

@Injectable()
export class RequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly ledger: Ledger,
  ) {}

  /* ------------------------------------------------------------------ */
  /* helpers                                                            */
  /* ------------------------------------------------------------------ */

  /**
   * Locks the request row until the transaction ends, so payments, price
   * changes and cancellations of the same request run one after another and
   * each one sees the amounts the previous one left behind.
   */
  private async lock(tx: Tx, id: string) {
    await tx.$queryRaw`SELECT "id" FROM "BuyRequest" WHERE "id" = ${id}::uuid FOR UPDATE`
  }

  private async load(tx: Tx, id: string, userId?: string) {
    await this.lock(tx, id)
    const request = await tx.buyRequest.findFirst({ where: { id, ...(userId ? { userId } : {}) } })
    if (!request) throw new NotFound('الطلب غير موجود')
    return request
  }

  /**
   * Moves a request to a new status only if it is still in one of `from`.
   * The check and the update are one statement, so double clicks or two
   * admins acting at once cannot apply the same step twice.
   */
  private async move(
    tx: Tx,
    id: string,
    from: readonly RequestStatus[],
    to: RequestStatus,
    data: Prisma.BuyRequestUpdateManyMutationInput,
    event: { note?: string | null; actorId: string },
  ) {
    const updated = await tx.buyRequest.updateMany({ where: { id, status: { in: [...from] } }, data: { ...data, status: to } })
    if (updated.count === 0) throw new DomainError('تغيّرت حالة الطلب، حدّث الصفحة وحاول مجدداً')
    await tx.requestEvent.create({ data: { requestId: id, status: to, note: event.note ?? null, actorId: event.actorId } })
  }

  /** Net amount the customer has paid for a request (payments minus refunds). */
  private async netPaid(tx: Tx, requestId: string) {
    const sum = await tx.walletTransaction.aggregate({ where: { requestId }, _sum: { amount: true } })
    return (sum._sum.amount ?? D(0)).neg()
  }

  /* ------------------------------------------------------------------ */
  /* customer                                                           */
  /* ------------------------------------------------------------------ */

  async create(userId: string, input: z.output<typeof createRequestSchema>) {
    if (input.shippingMode === 'FLASH') {
      const company = await this.prisma.shippingCompany.findFirst({ where: { id: input.shippingCompanyId, isActive: true } })
      if (!company) throw new DomainError('شركة الشحن المختارة غير متاحة حالياً')
    }
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.buyRequest.create({
        data: {
          userId,
          shippingMode: input.shippingMode,
          shippingCompanyId: input.shippingMode === 'FLASH' ? input.shippingCompanyId! : null,
          agentName: input.shippingMode === 'OWN_AGENT' ? input.agentName! : null,
          agentCode: input.shippingMode === 'OWN_AGENT' ? input.agentCode! : null,
          note: input.note ?? null,
          items: {
            create: input.items.map((item, position) => ({
              position,
              url: item.link.url,
              source: item.link.source,
              title: item.title ?? null,
              variant: item.variant ?? null,
              quantity: item.quantity,
              customerPriceCny: item.customerPriceCny === undefined ? null : D(item.customerPriceCny),
              note: item.note ?? null,
            })),
          },
        },
      })
      await tx.requestEvent.create({ data: { requestId: request.id, status: 'PENDING_QUOTE', actorId: userId } })
      return request
    })
  }

  /** Rough price from the prices the customer saw. Assumes one seller per product (worst case). */
  async estimate(input: z.output<typeof estimateSchema>): Promise<EstimateDto> {
    const s = await this.settings.get()
    const q = calculateQuote(
      input.items.map((i) => ({ unitPriceCny: i.customerPriceCny, quantity: i.quantity })),
      input.items.map(() => ({ domesticShippingCny: s.defaultDomesticShippingCny })),
      { marginPercent: s.marginPercent, minProfitCny: s.minProfitCny, cnyToLyd: s.cnyToLyd },
    )
    return { productsCny: q.productsCny, domesticShippingCny: q.domesticShippingCny, serviceFeeCny: q.profitCny, totalLyd: q.totalLyd }
  }

  /** `expectedLyd` is the price on the customer's screen: they are never charged an amount they did not see. */
  async pay(userId: string, id: string, expectedLyd: number) {
    await this.prisma.$transaction(async (tx) => {
      const r = await this.load(tx, id, userId)
      if (r.status !== 'QUOTED' || !r.totalLyd) throw new DomainError('الطلب غير جاهز للدفع')
      if (!r.quoteExpiresAt || r.quoteExpiresAt < new Date()) throw new DomainError('انتهت صلاحية السعر، اطلب إعادة التسعير')
      if (!r.totalLyd.equals(expectedLyd)) throw new DomainError('تغيّر السعر، راجع السعر الجديد ثم ادفع')
      const now = new Date()
      await this.move(tx, id, ['QUOTED'], 'PAID', { paidAt: now, termsAcceptedAt: now }, { actorId: userId })
      await this.ledger.post(tx, { userId, amount: r.totalLyd.neg(), type: 'ORDER_PAYMENT', note: `دفع الطلب #${r.number}`, requestId: id, actorId: userId })
    })
  }

  async payShipping(userId: string, id: string, expectedLyd: number) {
    await this.prisma.$transaction(async (tx) => {
      const r = await this.load(tx, id, userId)
      if (r.status !== 'AWAITING_SHIPPING_PAYMENT' || !r.shippingLyd) throw new DomainError('لا توجد رسوم شحن مستحقة على هذا الطلب')
      if (!r.shippingLyd.equals(expectedLyd)) throw new DomainError('تغيّرت رسوم الشحن، راجع المبلغ الجديد ثم ادفع')
      await this.move(tx, id, ['AWAITING_SHIPPING_PAYMENT'], 'SHIPPING_PAID', { shippingPaidAt: new Date() }, { actorId: userId })
      await this.ledger.post(tx, {
        userId,
        amount: r.shippingLyd.neg(),
        type: 'SHIPPING_PAYMENT',
        note: `شحن دولي للطلب #${r.number}`,
        requestId: id,
        actorId: userId,
      })
    })
  }

  async cancelByCustomer(userId: string, id: string) {
    await this.prisma.$transaction(async (tx) => {
      const r = await this.load(tx, id, userId)
      if (!CUSTOMER_CANCELLABLE.includes(r.status)) throw new DomainError('لا يمكن إلغاء الطلب بعد الدفع. تواصل مع فلاش')
      await this.move(tx, id, CUSTOMER_CANCELLABLE, 'CANCELLED', { cancelReason: 'ألغاه الزبون' }, { actorId: userId, note: 'ألغاه الزبون' })
    })
  }

  async requestRequote(userId: string, id: string) {
    await this.prisma.$transaction(async (tx) => {
      const r = await this.load(tx, id, userId)
      if (r.status !== 'QUOTED' || !r.quoteExpiresAt || r.quoteExpiresAt > new Date()) {
        throw new DomainError('السعر الحالي ما زال صالحاً')
      }
      await this.move(tx, id, ['QUOTED'], 'PENDING_QUOTE', { quoteExpiresAt: null }, { actorId: userId, note: 'طلب الزبون إعادة التسعير' })
    })
  }

  /* ------------------------------------------------------------------ */
  /* admin                                                              */
  /* ------------------------------------------------------------------ */

  async quote(actor: Actor, id: string, input: z.output<typeof quoteSchema>) {
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, id)
      const r = await tx.buyRequest.findUnique({ where: { id }, include: { items: { select: { id: true } } } })
      if (!r) throw new NotFound('الطلب غير موجود')
      if (!QUOTABLE.includes(r.status)) throw new DomainError('لا يمكن تعديل السعر بعد الدفع. استخدم «فرق السعر»')

      const known = new Set(r.items.map((i) => i.id))
      const sent = new Set(input.items.map((i) => i.id))
      if (known.size !== sent.size || [...known].some((i) => !sent.has(i))) throw new DomainError('يجب تسعير كل منتجات الطلب')

      const s = await this.settings.get(tx)
      const q = calculateQuote(
        input.items.map((i) => ({ unitPriceCny: i.unitPriceCny, quantity: i.quantity })),
        input.sellers,
        { marginPercent: s.marginPercent, minProfitCny: s.minProfitCny, cnyToLyd: s.cnyToLyd },
      )

      await tx.requestSeller.deleteMany({ where: { requestId: id } })
      const sellerIds = new Map<string, string>()
      for (const seller of input.sellers) {
        const created = await tx.requestSeller.create({
          data: { requestId: id, name: seller.name, domesticShippingCny: D(seller.domesticShippingCny) },
        })
        sellerIds.set(seller.name, created.id)
      }
      for (const item of input.items) {
        await tx.buyRequestItem.update({
          where: { id: item.id },
          data: {
            title: item.title,
            variant: item.variant ?? null,
            quantity: item.quantity,
            unitPriceCny: D(item.unitPriceCny),
            sellerId: sellerIds.get(item.sellerName)!,
          },
        })
      }

      const now = new Date()
      await this.move(
        tx,
        id,
        QUOTABLE,
        'QUOTED',
        {
          marginPercent: s.marginPercent,
          minProfitCny: s.minProfitCny,
          cnyToLyd: s.cnyToLyd,
          productsCny: D(q.productsCny),
          domesticShippingCny: D(q.domesticShippingCny),
          profitCny: D(q.profitCny),
          totalLyd: D(q.totalLyd),
          quotedAt: now,
          quoteExpiresAt: new Date(now.getTime() + s.quoteValidityHours * HOUR),
          adminNote: input.adminNote ?? null,
        },
        { actorId: actor.id, note: r.status === 'QUOTED' ? 'تم تحديث السعر' : null },
      )
    })
  }

  async advance(actor: Actor, id: string, note?: string) {
    await this.prisma.$transaction(async (tx) => {
      const r = await this.load(tx, id)
      const next = nextAdminStatus(r.status, r.shippingMode)
      if (!next) throw new DomainError(`لا توجد خطوة تالية مباشرة من حالة «${REQUEST_STATUS_META[r.status].label}»`)
      await this.move(tx, id, [r.status], next, {}, { actorId: actor.id, note })
    })
  }

  async setWeight(actor: Actor, id: string, weightKg: number) {
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, id)
      const r = await tx.buyRequest.findUnique({ where: { id }, include: { shippingCompany: true } })
      if (!r) throw new NotFound('الطلب غير موجود')
      if (r.shippingMode !== 'FLASH' || !r.shippingCompany) throw new DomainError('هذا الطلب يُشحن عن طريق وكيل الزبون')
      if (!WEIGHABLE.includes(r.status)) throw new DomainError('يُدخل الوزن عندما يكون الطلب في مخزن الصين')
      const s = await this.settings.get(tx)
      const shipping = calculateShipping(weightKg, {
        pricePerKgUsd: r.shippingCompany.pricePerKgUsd,
        minWeightKg: r.shippingCompany.minWeightKg,
        usdToLyd: s.usdToLyd,
      })
      await this.move(
        tx,
        id,
        WEIGHABLE,
        'AWAITING_SHIPPING_PAYMENT',
        {
          weightKg: D(weightKg),
          chargeableKg: D(shipping.chargeableKg),
          shippingPricePerKgUsd: r.shippingCompany.pricePerKgUsd,
          usdToLyd: s.usdToLyd,
          shippingLyd: D(shipping.totalLyd),
        },
        { actorId: actor.id, note: `الوزن ${D(weightKg).toString()} كغ — رسوم الشحن ${shipping.totalLyd} د.ل` },
      )
    })
  }

  /** Positive amount charges the customer, negative refunds them. */
  async adjust(actor: Actor, id: string, input: z.output<typeof adjustSchema>) {
    await this.prisma.$transaction(async (tx) => {
      const r = await this.load(tx, id)
      if (!ADJUSTABLE.includes(r.status) || !r.totalLyd) throw new DomainError('فرق السعر متاح فقط بعد الدفع وقبل شحن البائع')
      const amount = D(input.amountLyd)
      if (r.totalLyd.plus(amount).isNegative()) throw new DomainError('الاسترجاع أكبر من قيمة الطلب')
      await tx.buyRequest.update({ where: { id }, data: { totalLyd: r.totalLyd.plus(amount) } })
      await this.ledger.post(tx, {
        userId: r.userId,
        amount: amount.neg(),
        type: 'PRICE_ADJUSTMENT',
        note: `فرق سعر الطلب #${r.number}: ${input.note}`,
        requestId: id,
        actorId: actor.id,
      })
      const label = amount.isPositive() ? `تم خصم فرق سعر ${amount.toFixed(2)} د.ل` : `تم إرجاع فرق سعر ${amount.abs().toFixed(2)} د.ل`
      await tx.requestEvent.create({ data: { requestId: id, status: r.status, note: `${label} — ${input.note}`, actorId: actor.id } })
    })
  }

  async cancelByAdmin(actor: Actor, id: string, input: z.output<typeof cancelSchema>) {
    await this.prisma.$transaction(async (tx) => {
      const r = await this.load(tx, id)
      if (TERMINAL.includes(r.status)) throw new DomainError('الطلب منتهٍ بالفعل')
      const paid = await this.netPaid(tx, id)
      const refund = input.refundLyd === undefined ? paid : D(input.refundLyd)
      if (refund.greaterThan(paid)) throw new DomainError(`الحد الأقصى للاسترجاع ${paid.toFixed(2)} د.ل`)
      await this.move(tx, id, [r.status], 'CANCELLED', { cancelReason: input.reason }, {
        actorId: actor.id,
        note: refund.greaterThan(0) ? `${input.reason} — تم إرجاع ${refund.toFixed(2)} د.ل للمحفظة` : input.reason,
      })
      if (refund.greaterThan(0)) {
        await this.ledger.post(tx, { userId: r.userId, amount: refund, type: 'REFUND', note: `إلغاء الطلب #${r.number}`, requestId: id, actorId: actor.id })
      }
    })
  }

  async setTracking(id: string, sellerId: string, trackingNumber: string | undefined) {
    const updated = await this.prisma.requestSeller.updateMany({ where: { id: sellerId, requestId: id }, data: { trackingNumber: trackingNumber ?? null } })
    if (updated.count === 0) throw new NotFound('البائع غير موجود')
  }
}
