import { describe, expect, it } from 'vitest'
import { calculateQuote, calculateShipping, formatLyd } from './pricing.js'
import { parseProductLink } from './links.js'
import { formatLibyanPhone, normalizeLibyanPhone, isLibyanPhone } from './phone.js'
import { cancelSchema, createRequestSchema, quoteSchema, settingsSchema } from './schemas.js'
import { currentMilestoneIndex, nextAdminStatus } from './workflow.js'

const rules = { marginPercent: 8, minProfitCny: 15, cnyToLyd: '0.85' }

describe('calculateQuote', () => {
  it('applies the percentage margin when it exceeds the minimum', () => {
    const q = calculateQuote([{ unitPriceCny: 50, quantity: 10 }], [{ domesticShippingCny: 12 }], rules)
    expect(q.productsCny).toBe('500.00')
    expect(q.profitCny).toBe('40.00')
    expect(q.totalCny).toBe('552.00')
    expect(q.totalLyd).toBe('469.20')
  })

  it('applies the minimum profit on small orders', () => {
    const q = calculateQuote([{ unitPriceCny: '9.9', quantity: 2 }], [{ domesticShippingCny: 0 }], rules)
    expect(q.profitCny).toBe('15.00')
    expect(q.totalCny).toBe('34.80')
  })

  it('charges domestic shipping once per seller', () => {
    const q = calculateQuote(
      [
        { unitPriceCny: 10, quantity: 1 },
        { unitPriceCny: 10, quantity: 1 },
        { unitPriceCny: 10, quantity: 1 },
      ],
      [{ domesticShippingCny: 12 }, { domesticShippingCny: 8 }],
      rules,
    )
    expect(q.domesticShippingCny).toBe('20.00')
  })

  it('avoids floating point drift', () => {
    const q = calculateQuote([{ unitPriceCny: '0.1', quantity: 3 }], [], { ...rules, minProfitCny: 0, marginPercent: 0, cnyToLyd: 1 })
    expect(q.totalCny).toBe('0.30')
  })
})

describe('calculateShipping', () => {
  it('uses the company minimum weight', () => {
    const s = calculateShipping('0.4', { pricePerKgUsd: 13, minWeightKg: 1, usdToLyd: '5.5' })
    expect(s.chargeableKg).toBe('1.000')
    expect(s.totalLyd).toBe('71.50')
  })
  it('uses the real weight above the minimum', () => {
    expect(calculateShipping('2.35', { pricePerKgUsd: 13, minWeightKg: 1, usdToLyd: 5 }).totalLyd).toBe('152.75')
  })
})

describe('formatLyd', () => {
  it('formats with two decimals and currency', () => expect(formatLyd('1234.5')).toBe('1,234.50 د.ل'))
})

describe('parseProductLink', () => {
  it('extracts the link from Taobao share text', () => {
    const r = parseProductLink('【淘宝】假一赔四 https://e.tb.cn/h.abc123?tk=xyz CZ001 「男士T恤」点击链接直接打开')
    expect(r).toEqual({ ok: true, url: 'https://e.tb.cn/h.abc123?tk=xyz', source: 'TAOBAO' })
  })
  it('recognises 1688 and Tmall', () => {
    expect(parseProductLink('https://detail.1688.com/offer/123.html')).toMatchObject({ ok: true, source: 'ALIBABA_1688' })
    expect(parseProductLink('detail.tmall.com/item.htm?id=1')).toMatchObject({ ok: true, source: 'TMALL' })
  })
  it('rejects unsupported stores', () => {
    expect(parseProductLink('https://www.shein.com/x.html')).toMatchObject({ ok: false })
    expect(parseProductLink('https://evil-taobao.com.attacker.io/x')).toMatchObject({ ok: false })
  })
  it('rejects text without a link', () => expect(parseProductLink('hello')).toMatchObject({ ok: false }))
})

describe('phone', () => {
  it.each(['0912345678', '912345678', '+218912345678', '00218912345678', '091 234 5678', '٠٩١٢٣٤٥٦٧٨'])('normalises %s', (input) => {
    expect(normalizeLibyanPhone(input)).toBe('+218912345678')
  })
  it('rejects non-mobile numbers', () => {
    expect(isLibyanPhone('0212345678')).toBe(false)
    expect(isLibyanPhone('09123')).toBe(false)
  })
  it('formats for display', () => expect(formatLibyanPhone('+218912345678')).toBe('091 234 5678'))
})

describe('schemas', () => {
  const item = { link: 'https://detail.1688.com/offer/1.html', quantity: 2 }
  it('requires a shipping company for FLASH shipping', () => {
    expect(createRequestSchema.safeParse({ items: [item], shippingMode: 'FLASH' }).success).toBe(false)
  })
  it('requires agent name and code for own agent', () => {
    expect(createRequestSchema.safeParse({ items: [item], shippingMode: 'OWN_AGENT', agentName: 'X' }).success).toBe(false)
    expect(createRequestSchema.safeParse({ items: [item], shippingMode: 'OWN_AGENT', agentName: 'X', agentCode: 'LY-1' }).success).toBe(true)
  })
  it('rejects quote items pointing at an unknown seller', () => {
    const r = quoteSchema.safeParse({
      items: [{ id: '0b9c6b34-3a2b-4c11-9d55-0d6a8e9e4f10', title: 'T', quantity: 1, unitPriceCny: 10, sellerName: 'B' }],
      sellers: [{ name: 'A', domesticShippingCny: 0 }],
    })
    expect(r.success).toBe(false)
  })
})

describe('cleared number fields', () => {
  const settings = { marginPercent: '8', minProfitCny: '15', defaultDomesticShippingCny: '0', cnyToLyd: '0.85', usdToLyd: '5.5', quoteValidityHours: '24', terms: 'x'.repeat(20) }
  it('accepts an explicit zero', () => expect(settingsSchema.safeParse({ ...settings, marginPercent: '0' }).success).toBe(true))
  it.each(['', '  ', null, undefined])('never reads %j as a 0%% margin', (marginPercent) => {
    const r = settingsSchema.safeParse({ ...settings, marginPercent })
    expect(r.error?.issues[0]).toMatchObject({ path: ['marginPercent'], message: 'أدخل رقماً صحيحاً' })
  })
  it('never reads a blank refund as "refund nothing"', () => {
    expect(cancelSchema.safeParse({ reason: 'سبب', refundLyd: '' }).success).toBe(false)
    expect(cancelSchema.safeParse({ reason: 'سبب' }).success).toBe(true)
  })
})

describe('workflow', () => {
  it('skips the China warehouse steps for own agent', () => {
    expect(nextAdminStatus('SELLER_SHIPPED', 'OWN_AGENT')).toBe('DELIVERED')
    expect(nextAdminStatus('SELLER_SHIPPED', 'FLASH')).toBe('AT_CHINA_WAREHOUSE')
  })
  it('does not allow skipping the weighing step', () => expect(nextAdminStatus('AT_CHINA_WAREHOUSE', 'FLASH')).toBeNull())
  it('maps statuses to milestones', () => {
    expect(currentMilestoneIndex('QUOTED', 'FLASH')).toBe(0)
    expect(currentMilestoneIndex('DELIVERED', 'OWN_AGENT')).toBe(3)
    expect(currentMilestoneIndex('CANCELLED', 'FLASH')).toBe(-1)
  })
})
