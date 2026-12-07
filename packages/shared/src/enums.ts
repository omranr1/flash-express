/**
 * Domain enums shared by the API and both apps.
 * Values mirror the Prisma enums one-to-one.
 */

export const REQUEST_STATUSES = [
  'PENDING_QUOTE',
  'QUOTED',
  'PAID',
  'PURCHASED',
  'SELLER_SHIPPED',
  'AT_CHINA_WAREHOUSE',
  'AWAITING_SHIPPING_PAYMENT',
  'SHIPPING_PAID',
  'IN_TRANSIT',
  'ARRIVED_LIBYA',
  'DELIVERED',
  'CANCELLED',
] as const
export type RequestStatus = (typeof REQUEST_STATUSES)[number]

export const SHIPPING_MODES = ['FLASH', 'OWN_AGENT'] as const
export type ShippingMode = (typeof SHIPPING_MODES)[number]

export const PRODUCT_SOURCES = ['TAOBAO', 'TMALL', 'ALIBABA_1688'] as const
export type ProductSource = (typeof PRODUCT_SOURCES)[number]

export const TOP_UP_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const
export type TopUpStatus = (typeof TOP_UP_STATUSES)[number]

export const WALLET_TX_TYPES = [
  'TOP_UP',
  'ORDER_PAYMENT',
  'SHIPPING_PAYMENT',
  'PRICE_ADJUSTMENT',
  'REFUND',
  'MANUAL_CREDIT',
  'MANUAL_DEBIT',
] as const
export type WalletTxType = (typeof WALLET_TX_TYPES)[number]

export const ROLES = ['CUSTOMER', 'ADMIN'] as const
export type Role = (typeof ROLES)[number]

/** Visual tone used by status badges in both apps. */
export type Tone = 'neutral' | 'info' | 'warning' | 'success' | 'danger' | 'brand'

export const REQUEST_STATUS_META: Record<RequestStatus, { label: string; tone: Tone; hint: string }> = {
  PENDING_QUOTE: { label: 'بانتظار التسعير', tone: 'warning', hint: 'فريقنا يراجع الروابط ويحسب السعر النهائي.' },
  QUOTED: { label: 'جاهز للدفع', tone: 'brand', hint: 'السعر جاهز. ادفع من المحفظة قبل انتهاء صلاحية التسعير.' },
  PAID: { label: 'مدفوع', tone: 'info', hint: 'استلمنا الدفع وسنشتري طلبك قريباً.' },
  PURCHASED: { label: 'تم الشراء', tone: 'info', hint: 'اشترينا المنتجات وننتظر شحن البائع.' },
  SELLER_SHIPPED: { label: 'البائع شحن', tone: 'info', hint: 'البائع أرسل الطلب إلى المخزن في الصين.' },
  AT_CHINA_WAREHOUSE: { label: 'في مخزن الصين', tone: 'info', hint: 'وصل الطلب إلى مخزن الشحن في الصين.' },
  AWAITING_SHIPPING_PAYMENT: { label: 'بانتظار دفع الشحن', tone: 'brand', hint: 'تم وزن الطرد. ادفع رسوم الشحن الدولي ليتم إرساله.' },
  SHIPPING_PAID: { label: 'الشحن مدفوع', tone: 'info', hint: 'دفعت رسوم الشحن، وسيُرسل طردك في أول رحلة.' },
  IN_TRANSIT: { label: 'في الطريق إلى ليبيا', tone: 'info', hint: 'الطرد في الطريق من الصين إلى ليبيا.' },
  ARRIVED_LIBYA: { label: 'وصل ليبيا', tone: 'success', hint: 'الطرد وصل ليبيا وجاهز للاستلام من المخزن.' },
  DELIVERED: { label: 'تم التسليم', tone: 'success', hint: 'تم تسليم الطلب. شكراً لاستخدامك فلاش.' },
  CANCELLED: { label: 'ملغي', tone: 'danger', hint: 'تم إلغاء الطلب.' },
}

/** Final label differs when the customer uses their own agent. */
export const OWN_AGENT_DELIVERED_LABEL = 'وصل لمخزن وكيلك'

export const SHIPPING_MODE_LABELS: Record<ShippingMode, string> = {
  FLASH: 'الشحن عن طريق فلاش',
  OWN_AGENT: 'وكيل شحن خاص بي',
}

export const PRODUCT_SOURCE_LABELS: Record<ProductSource, string> = {
  TAOBAO: 'Taobao',
  TMALL: 'Tmall',
  ALIBABA_1688: '1688',
}

export const TOP_UP_STATUS_META: Record<TopUpStatus, { label: string; tone: Tone }> = {
  PENDING: { label: 'قيد المراجعة', tone: 'warning' },
  APPROVED: { label: 'مقبول', tone: 'success' },
  REJECTED: { label: 'مرفوض', tone: 'danger' },
}

export const WALLET_TX_LABELS: Record<WalletTxType, string> = {
  TOP_UP: 'شحن المحفظة',
  ORDER_PAYMENT: 'دفع طلب',
  SHIPPING_PAYMENT: 'دفع شحن دولي',
  PRICE_ADJUSTMENT: 'فرق سعر',
  REFUND: 'استرجاع',
  MANUAL_CREDIT: 'إضافة رصيد',
  MANUAL_DEBIT: 'خصم رصيد',
}
