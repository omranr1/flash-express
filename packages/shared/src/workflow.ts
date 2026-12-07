import type { RequestStatus, ShippingMode } from './enums.js'

/**
 * Status transitions an admin can apply with a plain "next step" action.
 * Steps that need extra data (quote, weight, cancel) have their own endpoints.
 */
export function nextAdminStatus(status: RequestStatus, mode: ShippingMode): RequestStatus | null {
  switch (status) {
    case 'PAID':
      return 'PURCHASED'
    case 'PURCHASED':
      return 'SELLER_SHIPPED'
    case 'SELLER_SHIPPED':
      return mode === 'OWN_AGENT' ? 'DELIVERED' : 'AT_CHINA_WAREHOUSE'
    case 'SHIPPING_PAID':
      return 'IN_TRANSIT'
    case 'IN_TRANSIT':
      return 'ARRIVED_LIBYA'
    case 'ARRIVED_LIBYA':
      return 'DELIVERED'
    default:
      return null
  }
}

/** Statuses in which the customer can still cancel without any money involved. */
export const CUSTOMER_CANCELLABLE: readonly RequestStatus[] = ['PENDING_QUOTE', 'QUOTED']

/** Statuses in which the admin may re-price (send a new quote). */
export const QUOTABLE: readonly RequestStatus[] = ['PENDING_QUOTE', 'QUOTED']

/** Statuses in which the admin may charge or refund a price difference. */
export const ADJUSTABLE: readonly RequestStatus[] = ['PAID', 'PURCHASED']

/** Statuses in which the admin may enter or correct the parcel weight. */
export const WEIGHABLE: readonly RequestStatus[] = ['AT_CHINA_WAREHOUSE', 'AWAITING_SHIPPING_PAYMENT']

export const TERMINAL: readonly RequestStatus[] = ['DELIVERED', 'CANCELLED']

export type Milestone = { key: string; label: string; statuses: readonly RequestStatus[] }

/** Customer-facing progress, grouped into a few clear milestones. */
export function milestonesFor(mode: ShippingMode): Milestone[] {
  const common: Milestone[] = [
    { key: 'quote', label: 'التسعير', statuses: ['PENDING_QUOTE', 'QUOTED'] },
    { key: 'paid', label: 'الدفع', statuses: ['PAID'] },
    { key: 'purchased', label: 'الشراء', statuses: ['PURCHASED', 'SELLER_SHIPPED'] },
  ]
  if (mode === 'OWN_AGENT') {
    return [...common, { key: 'agent', label: 'عند وكيلك', statuses: ['DELIVERED'] }]
  }
  return [
    ...common,
    { key: 'china', label: 'مخزن الصين', statuses: ['AT_CHINA_WAREHOUSE', 'AWAITING_SHIPPING_PAYMENT', 'SHIPPING_PAID'] },
    { key: 'transit', label: 'الشحن', statuses: ['IN_TRANSIT'] },
    { key: 'delivered', label: 'الاستلام', statuses: ['ARRIVED_LIBYA', 'DELIVERED'] },
  ]
}

/** Index of the milestone the request is currently in (-1 when cancelled). */
export function currentMilestoneIndex(status: RequestStatus, mode: ShippingMode): number {
  if (status === 'CANCELLED') return -1
  return milestonesFor(mode).findIndex((m) => m.statuses.includes(status))
}
