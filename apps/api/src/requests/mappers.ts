import type { Prisma } from '../generated/prisma/client.js'
import type { RequestDetailDto, RequestSummaryDto } from '@flash/shared'

const money = (d: Prisma.Decimal | null) => (d === null ? null : d.toFixed(2))

export const summaryInclude = {
  items: { orderBy: { position: 'asc' }, take: 1, select: { title: true, source: true } },
  _count: { select: { items: true } },
} satisfies Prisma.BuyRequestInclude

export const detailInclude = {
  items: { orderBy: { position: 'asc' } },
  sellers: { orderBy: { name: 'asc' } },
  events: { orderBy: { createdAt: 'asc' } },
  shippingCompany: { select: { id: true, name: true, estimatedDays: true } },
  _count: { select: { items: true } },
} satisfies Prisma.BuyRequestInclude

type SummaryRow = Prisma.BuyRequestGetPayload<{ include: typeof summaryInclude }>
type DetailRow = Prisma.BuyRequestGetPayload<{ include: typeof detailInclude }>

function base(r: SummaryRow | DetailRow, first: { title: string | null; source: RequestSummaryDto['firstItemSource'] } | undefined): RequestSummaryDto {
  return {
    id: r.id,
    number: r.number,
    status: r.status,
    shippingMode: r.shippingMode,
    itemCount: r._count.items,
    firstItemTitle: first?.title ?? null,
    firstItemSource: first?.source ?? 'TAOBAO',
    totalLyd: money(r.totalLyd),
    shippingLyd: money(r.shippingLyd),
    quoteExpiresAt: r.quoteExpiresAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }
}

export const toSummaryDto = (r: SummaryRow): RequestSummaryDto => base(r, r.items[0])

export function toDetailDto(r: DetailRow): RequestDetailDto {
  return {
    ...base(r, r.items[0]),
    items: r.items.map((i) => ({
      id: i.id,
      url: i.url,
      source: i.source,
      title: i.title,
      variant: i.variant,
      quantity: i.quantity,
      customerPriceCny: money(i.customerPriceCny),
      unitPriceCny: money(i.unitPriceCny),
      note: i.note,
      sellerId: i.sellerId,
    })),
    sellers: r.sellers.map((s) => ({
      id: s.id,
      name: s.name,
      domesticShippingCny: s.domesticShippingCny.toFixed(2),
      trackingNumber: s.trackingNumber,
    })),
    events: r.events.map((e) => ({ id: e.id, status: e.status, note: e.note, createdAt: e.createdAt.toISOString() })),
    shippingCompany: r.shippingCompany,
    agentName: r.agentName,
    agentCode: r.agentCode,
    note: r.note,
    adminNote: r.adminNote,
    productsCny: money(r.productsCny),
    domesticShippingCny: money(r.domesticShippingCny),
    serviceFeeCny: money(r.profitCny),
    weightKg: r.weightKg?.toString() ?? null,
    chargeableKg: r.chargeableKg?.toString() ?? null,
    cancelReason: r.cancelReason,
    quotedAt: r.quotedAt?.toISOString() ?? null,
    paidAt: r.paidAt?.toISOString() ?? null,
  }
}
