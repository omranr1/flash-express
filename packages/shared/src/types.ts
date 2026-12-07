import type {
  ProductSource,
  RequestStatus,
  Role,
  ShippingMode,
  TopUpStatus,
  WalletTxType,
} from './enums.js'

/** Money and rates travel as strings to keep them exact. */
export type Money = string

export type ApiErrorBody = {
  message: string
  issues?: { path: string; message: string }[]
}

export type Paginated<T> = { items: T[]; page: number; pageSize: number; total: number }

export type UserDto = { id: string; name: string; phone: string; role: Role }

export type PublicConfigDto = {
  supportPhone: string | null
  terms: string
  quoteValidityHours: number
}

export type ShippingCompanyDto = {
  id: string
  name: string
  pricePerKgUsd: Money
  pricePerKgLyd: Money
  minWeightKg: string
  estimatedDays: string | null
  notes: string | null
}

export type AdminShippingCompanyDto = ShippingCompanyDto & {
  costPerKgUsd: Money
  isActive: boolean
  requestCount: number
}

export type PaymentMethodDto = { id: string; name: string; details: string; isActive: boolean }

export type EstimateDto = { productsCny: Money; domesticShippingCny: Money; serviceFeeCny: Money; totalLyd: Money }

export type RequestItemDto = {
  id: string
  url: string
  source: ProductSource
  title: string | null
  variant: string | null
  quantity: number
  customerPriceCny: Money | null
  unitPriceCny: Money | null
  note: string | null
  sellerId: string | null
}

export type RequestSellerDto = {
  id: string
  name: string
  domesticShippingCny: Money
  trackingNumber: string | null
}

export type RequestEventDto = {
  id: string
  status: RequestStatus
  note: string | null
  createdAt: string
}

export type RequestSummaryDto = {
  id: string
  number: number
  status: RequestStatus
  shippingMode: ShippingMode
  itemCount: number
  firstItemTitle: string | null
  firstItemSource: ProductSource
  totalLyd: Money | null
  shippingLyd: Money | null
  quoteExpiresAt: string | null
  createdAt: string
  updatedAt: string
}

export type RequestDetailDto = RequestSummaryDto & {
  items: RequestItemDto[]
  sellers: RequestSellerDto[]
  events: RequestEventDto[]
  shippingCompany: { id: string; name: string; estimatedDays: string | null } | null
  agentName: string | null
  agentCode: string | null
  note: string | null
  adminNote: string | null
  productsCny: Money | null
  domesticShippingCny: Money | null
  serviceFeeCny: Money | null
  weightKg: string | null
  chargeableKg: string | null
  cancelReason: string | null
  quotedAt: string | null
  paidAt: string | null
}

export type AdminRequestSummaryDto = RequestSummaryDto & {
  customer: { id: string; name: string; phone: string }
}

export type AdminRequestDetailDto = RequestDetailDto & {
  customer: { id: string; name: string; phone: string; balance: Money }
  profitCny: Money | null
  cnyToLyd: string | null
  usdToLyd: string | null
  marginPercent: string | null
  minProfitCny: string | null
  transactions: WalletTxDto[]
  chinaWarehouseAddress: string | null
}

export type WalletTxDto = {
  id: string
  type: WalletTxType
  amount: Money
  balanceAfter: Money
  note: string | null
  requestId: string | null
  requestNumber: number | null
  createdAt: string
}

export type WalletDto = { balance: Money; transactions: Paginated<WalletTxDto> }

export type TopUpDto = {
  id: string
  number: number
  amount: Money
  status: TopUpStatus
  methodName: string
  note: string | null
  rejectReason: string | null
  receiptFileId: string
  createdAt: string
  reviewedAt: string | null
}

export type AdminTopUpDto = TopUpDto & {
  customer: { id: string; name: string; phone: string; balance: Money }
}

export type AdminCustomerDto = {
  id: string
  name: string
  phone: string
  isActive: boolean
  balance: Money
  requestCount: number
  createdAt: string
}

export type AdminCustomerDetailDto = AdminCustomerDto & {
  requests: RequestSummaryDto[]
  transactions: WalletTxDto[]
}

export type AdminSettingsDto = {
  marginPercent: string
  minProfitCny: Money
  defaultDomesticShippingCny: Money
  cnyToLyd: string
  usdToLyd: string
  quoteValidityHours: number
  supportPhone: string | null
  chinaWarehouseAddress: string | null
  terms: string
  updatedAt: string
}

export type DashboardDto = {
  pendingQuotes: number
  awaitingPayment: number
  /** Quoted requests whose price expired before the customer paid. */
  expiredQuotes: number
  toPurchase: number
  inChina: number
  awaitingShippingPayment: number
  inTransit: number
  readyForPickup: number
  pendingTopUps: number
  customers: number
  walletsTotal: Money
  revenueThisMonthLyd: Money
}
