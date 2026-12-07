import { z } from 'zod'
import { SHIPPING_MODES } from './enums.js'
import { parseProductLink } from './links.js'
import { LIBYAN_PHONE, normalizeLibyanPhone } from './phone.js'

/* ---------- building blocks ---------- */

const text = (max: number) => z.string().trim().max(max, `الحد الأقصى ${max} حرف`)
const optionalText = (max: number) =>
  text(max)
    .optional()
    .transform((v) => (v ? v : undefined))

export const phoneSchema = z
  .string({ error: 'أدخل رقم الهاتف' })
  .transform(normalizeLibyanPhone)
  .refine((v) => LIBYAN_PHONE.test(v), 'رقم هاتف ليبي غير صحيح (مثال: 0912345678)')

export const passwordSchema = z
  .string({ error: 'أدخل كلمة المرور' })
  .min(8, 'كلمة المرور 8 أحرف على الأقل')
  .max(72, 'كلمة المرور طويلة جداً')

/** Number('') and Number(null) are 0, so a cleared field must be turned away before it silently becomes zero. */
const coercedNumber = z.preprocess(
  (v) => (v === null || (typeof v === 'string' && v.trim() === '') ? undefined : v),
  z.coerce.number({ error: 'أدخل رقماً صحيحاً' }),
)

/** Positive amount with at most `decimals` decimal places. Accepts numbers or numeric strings. */
const amount = (opts: { max: number; decimals: number; allowZero?: boolean }) =>
  coercedNumber
    .refine((v) => Number.isFinite(v), 'أدخل رقماً صحيحاً')
    .refine((v) => (opts.allowZero ? v >= 0 : v > 0), opts.allowZero ? 'لا يمكن أن يكون سالباً' : 'يجب أن يكون أكبر من صفر')
    .refine((v) => v <= opts.max, `الحد الأقصى ${opts.max}`)
    .refine((v) => {
      const scaled = v * 10 ** opts.decimals
      return Math.abs(scaled - Math.round(scaled)) < 1e-6
    }, `بحد أقصى ${opts.decimals} أرقام عشرية`)

const signedAmount = (max: number) =>
  coercedNumber
    .refine((v) => Number.isFinite(v) && v !== 0, 'المبلغ لا يمكن أن يكون صفراً')
    .refine((v) => Math.abs(v) <= max, `الحد الأقصى ${max}`)
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'بحد أقصى 2 أرقام عشرية')

const id = z.uuid({ error: 'معرّف غير صحيح' })

/* ---------- auth ---------- */

export const registerSchema = z.object({
  name: text(80).min(2, 'أدخل اسمك'),
  phone: phoneSchema,
  password: passwordSchema,
})
export type RegisterInput = z.input<typeof registerSchema>

export const loginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(1, 'أدخل كلمة المرور'),
})
export type LoginInput = z.input<typeof loginSchema>

/** Starts with a letter, so a username can never be mistaken for a phone number. */
export const STAFF_USERNAME = /^[a-z][a-z0-9._-]{2,29}$/

/** Staff sign in with their username, or with their phone number. */
export const adminLoginSchema = z.object({
  username: text(40).toLowerCase().min(1, 'أدخل اسم المستخدم'),
  password: z.string().min(1, 'أدخل كلمة المرور'),
})

/* ---------- buy requests (customer) ---------- */

export const productLinkSchema = z.string().transform((value, ctx) => {
  const parsed = parseProductLink(value)
  if (!parsed.ok) {
    ctx.addIssue({ code: 'custom', message: parsed.error })
    return z.NEVER
  }
  return parsed
})

export const requestItemInputSchema = z.object({
  link: productLinkSchema,
  title: optionalText(200),
  variant: optionalText(200),
  quantity: z.coerce.number().int('الكمية رقم صحيح').min(1, 'الكمية 1 على الأقل').max(100_000, 'الكمية كبيرة جداً'),
  customerPriceCny: amount({ max: 1_000_000, decimals: 2 }).optional(),
  note: optionalText(500),
})
export type RequestItemInput = z.input<typeof requestItemInputSchema>

export const createRequestSchema = z
  .object({
    items: z.array(requestItemInputSchema).min(1, 'أضف منتجاً واحداً على الأقل').max(30, 'حد أقصى 30 منتجاً في الطلب'),
    shippingMode: z.enum(SHIPPING_MODES, { error: 'اختر طريقة الشحن' }),
    shippingCompanyId: id.optional(),
    agentName: optionalText(120),
    agentCode: optionalText(120),
    note: optionalText(1000),
  })
  .superRefine((value, ctx) => {
    if (value.shippingMode === 'FLASH' && !value.shippingCompanyId) {
      ctx.addIssue({ code: 'custom', path: ['shippingCompanyId'], message: 'اختر شركة الشحن' })
    }
    if (value.shippingMode === 'OWN_AGENT') {
      if (!value.agentName) ctx.addIssue({ code: 'custom', path: ['agentName'], message: 'أدخل اسم وكيل الشحن' })
      if (!value.agentCode) ctx.addIssue({ code: 'custom', path: ['agentCode'], message: 'أدخل كودك عند الوكيل' })
    }
  })
export type CreateRequestInput = z.input<typeof createRequestSchema>

export const estimateSchema = z.object({
  items: z
    .array(z.object({ customerPriceCny: amount({ max: 1_000_000, decimals: 2 }), quantity: z.coerce.number().int().min(1).max(100_000) }))
    .min(1)
    .max(30),
})
export type EstimateInput = z.input<typeof estimateSchema>

/** The amount shown to the customer when they pressed pay; the API refuses if it has changed since. */
const expectedLyd = amount({ max: 1e11, decimals: 2 })

export const payShippingSchema = z.object({ expectedLyd })
export const payRequestSchema = z.object({
  expectedLyd,
  acceptTerms: z.literal(true, { error: 'يجب الموافقة على الشروط قبل الدفع' }),
})

/* ---------- wallet (customer) ---------- */

export const topUpSchema = z.object({
  amount: amount({ max: 100_000, decimals: 2 }),
  methodId: id,
  note: optionalText(500),
})
export type TopUpInput = z.input<typeof topUpSchema>

export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024
export const RECEIPT_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'] as const

/* ---------- admin: requests ---------- */

export const quoteSchema = z
  .object({
    items: z
      .array(
        z.object({
          id,
          title: text(200).min(1, 'أدخل اسم المنتج'),
          variant: optionalText(200),
          quantity: z.coerce.number().int().min(1).max(100_000),
          unitPriceCny: amount({ max: 1_000_000, decimals: 2 }),
          sellerName: text(120).min(1, 'أدخل اسم البائع'),
        }),
      )
      .min(1),
    sellers: z
      .array(z.object({ name: text(120).min(1), domesticShippingCny: amount({ max: 100_000, decimals: 2, allowZero: true }) }))
      .min(1),
    adminNote: optionalText(1000),
  })
  .superRefine((value, ctx) => {
    const names = new Set(value.sellers.map((s) => s.name))
    if (names.size !== value.sellers.length) ctx.addIssue({ code: 'custom', path: ['sellers'], message: 'اسم البائع مكرر' })
    value.items.forEach((item, i) => {
      if (!names.has(item.sellerName)) ctx.addIssue({ code: 'custom', path: ['items', i, 'sellerName'], message: 'البائع غير موجود' })
    })
  })
export type QuoteInput = z.input<typeof quoteSchema>

export const advanceSchema = z.object({ note: optionalText(500) })
export const weightSchema = z.object({ weightKg: amount({ max: 5_000, decimals: 3 }) })
export const adjustSchema = z.object({ amountLyd: signedAmount(1_000_000), note: text(300).min(3, 'اكتب سبب الفرق') })
export const cancelSchema = z.object({
  reason: text(300).min(3, 'اكتب سبب الإلغاء'),
  refundLyd: amount({ max: 1_000_000, decimals: 2, allowZero: true }).optional(),
})
export const sellerTrackingSchema = z.object({ trackingNumber: optionalText(100) })

/* ---------- admin: configuration ---------- */

export const settingsSchema = z.object({
  marginPercent: amount({ max: 100, decimals: 2, allowZero: true }),
  minProfitCny: amount({ max: 100_000, decimals: 2, allowZero: true }),
  defaultDomesticShippingCny: amount({ max: 100_000, decimals: 2, allowZero: true }),
  cnyToLyd: amount({ max: 1_000, decimals: 6 }),
  usdToLyd: amount({ max: 1_000, decimals: 6 }),
  quoteValidityHours: z.coerce.number().int().min(1, 'ساعة على الأقل').max(720, 'حد أقصى 30 يوماً'),
  supportPhone: optionalText(40),
  chinaWarehouseAddress: optionalText(1000),
  terms: text(10_000).min(20, 'اكتب الشروط والأحكام'),
})
export type SettingsInput = z.input<typeof settingsSchema>

export const shippingCompanySchema = z.object({
  name: text(120).min(2, 'أدخل اسم الشركة'),
  pricePerKgUsd: amount({ max: 1_000, decimals: 2 }),
  costPerKgUsd: amount({ max: 1_000, decimals: 2, allowZero: true }),
  minWeightKg: amount({ max: 1_000, decimals: 3, allowZero: true }),
  estimatedDays: optionalText(40),
  notes: optionalText(500),
  isActive: z.boolean(),
})
export type ShippingCompanyInput = z.input<typeof shippingCompanySchema>

export const paymentMethodSchema = z.object({
  name: text(120).min(2, 'أدخل اسم الطريقة'),
  details: text(1000).min(3, 'اكتب التفاصيل التي يراها الزبون'),
  isActive: z.boolean(),
})
export type PaymentMethodInput = z.input<typeof paymentMethodSchema>

/* ---------- admin: customers & wallet ---------- */

export const walletAdjustSchema = z.object({ amountLyd: signedAmount(1_000_000), note: text(300).min(3, 'اكتب السبب') })
export const rejectTopUpSchema = z.object({ reason: text(300).min(3, 'اكتب سبب الرفض') })
export const resetPasswordSchema = z.object({ password: passwordSchema })
export const setActiveSchema = z.object({ isActive: z.boolean() })

/* ---------- list queries ---------- */

export const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  q: z.string().trim().max(100).optional(),
})
