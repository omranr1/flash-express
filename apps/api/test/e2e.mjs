/**
 * End-to-end check of the full buy-for-me flow against a running API.
 *   API_URL=http://localhost:3000/api ADMIN_USERNAME=... ADMIN_PASSWORD=... node test/e2e.mjs
 * Uses a fresh random customer each run. Never point it at production.
 */
import assert from 'node:assert/strict'

const API = process.env.API_URL ?? 'http://localhost:3000/api'
const { ADMIN_PASSWORD } = process.env
const ADMIN_LOGIN = process.env.ADMIN_USERNAME || process.env.ADMIN_PHONE
assert.ok(ADMIN_LOGIN && ADMIN_PASSWORD, 'ADMIN_USERNAME (or ADMIN_PHONE) and ADMIN_PASSWORD are required')

function session() {
  const jar = new Map()
  async function call(method, path, body, { expect = [200, 201, 204], form } = {}) {
    const headers = { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') }
    let payload
    if (form) payload = form
    else if (body !== undefined) {
      headers['content-type'] = 'application/json'
      payload = JSON.stringify(body)
    }
    const res = await fetch(API + path, { method, headers, body: payload })
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';')
      const [k, v] = pair.split('=')
      if (v) jar.set(k, v)
      else jar.delete(k)
    }
    const text = await res.text()
    const isJson = res.headers.get('content-type')?.includes('json')
    const data = text && isJson ? JSON.parse(text) : text || null
    const expected = Array.isArray(expect) ? expect : [expect]
    assert.ok(expected.includes(res.status), `${method} ${path} → ${res.status} ${text}`)
    return data
  }
  return {
    get: (p, o) => call('GET', p, undefined, o),
    post: (p, b, o) => call('POST', p, b, o),
    put: (p, b, o) => call('PUT', p, b, o),
    patch: (p, b, o) => call('PATCH', p, b, o),
  }
}

const step = (name) => console.log(`✓ ${name}`)
const rand = () => String(Math.floor(1_000_000 + Math.random() * 8_999_999))

const admin = session()
const customer = session()
const intruder = session()

await admin.post('/admin/auth/login', { username: ADMIN_LOGIN, password: ADMIN_PASSWORD })
step('admin login')

// configuration
await admin.put('/admin/settings', {
  marginPercent: 8,
  minProfitCny: 15,
  defaultDomesticShippingCny: 12,
  cnyToLyd: 0.75,
  usdToLyd: 5.5,
  quoteValidityHours: 24,
  supportPhone: '0910000000',
  chinaWarehouseAddress: 'Guangzhou test warehouse',
  terms: 'شروط تجريبية للاختبار فقط، يجب أن تكون أطول من عشرين حرفاً.',
})
const company = await admin.post('/admin/shipping-companies', {
  name: `شركة اختبار ${rand()}`,
  pricePerKgUsd: 13,
  costPerKgUsd: 10.25,
  minWeightKg: 1,
  estimatedDays: '15-25 يوم',
  isActive: true,
})
const method = await admin.post('/admin/payment-methods', { name: `تحويل ${rand()}`, details: 'حساب رقم 123', isActive: true })
step('settings, shipping company, payment method')

// customer auth
const phone = `092${rand()}`
await customer.post('/auth/register', { name: 'زبون اختبار', phone, password: 'secret-pass-1' })
await customer.post('/auth/register', { name: 'اسم آخر', phone, password: 'secret-pass-1' }, { expect: 409 })
await intruder.post('/auth/login', { phone, password: 'wrong-password' }, { expect: 401 })
await intruder.post('/auth/register', { name: 'متطفل', phone: `094${rand()}`, password: 'secret-pass-2' })
const me = await customer.get('/auth/me')
assert.equal(me.phone, `+218${phone.slice(1)}`)
await customer.get('/admin/dashboard', { expect: 401 })
await admin.get('/auth/me', { expect: 401 })
step('register, duplicate phone, wrong password, role separation')

// public data
const companies = await customer.get('/shipping-companies')
assert.ok(companies.some((c) => c.id === company.id))
assert.equal(companies.find((c) => c.id === company.id).pricePerKgLyd, '71.50')
assert.equal(companies[0].costPerKgUsd, undefined, 'cost must not leak to customers')

// validation
await customer.post('/requests', { items: [{ link: 'https://www.shein.com/p.html', quantity: 1 }], shippingMode: 'FLASH', shippingCompanyId: company.id }, { expect: 400 })
await customer.post('/requests', { items: [{ link: 'https://detail.1688.com/offer/1.html', quantity: 1 }], shippingMode: 'OWN_AGENT' }, { expect: 400 })
step('link + shipping validation')

const estimate = await customer.post('/requests/estimate', { items: [{ customerPriceCny: 50, quantity: 10 }] })
assert.equal(estimate.totalLyd, '414.00') // (500 + 12 + 40) × 0.75
step('estimate')

const created = await customer.post('/requests', {
  items: [
    { link: '【淘宝】https://e.tb.cn/h.test123?tk=abc 「T恤」', variant: 'أسود / L', quantity: 10, customerPriceCny: 50 },
    { link: 'https://detail.1688.com/offer/777.html', quantity: 5 },
  ],
  shippingMode: 'FLASH',
  shippingCompanyId: company.id,
  note: 'اختبار',
})
await intruder.get(`/requests/${created.id}`, { expect: 404 })
let detail = await customer.get(`/requests/${created.id}`)
assert.equal(detail.status, 'PENDING_QUOTE')
assert.equal(detail.items[0].url, 'https://e.tb.cn/h.test123?tk=abc')
step(`request #${created.number} created; other customers cannot see it`)

await customer.post(`/requests/${created.id}/pay`, { acceptTerms: true, expectedLyd: 1 }, { expect: 409 })

const itemIds = detail.items.map((i) => i.id)
await admin.post(`/admin/requests/${created.id}/quote`, {
  items: [
    { id: itemIds[0], title: 'تيشيرت', variant: 'أسود / L', quantity: 10, unitPriceCny: 50, sellerName: 'بائع أ' },
    { id: itemIds[1], title: 'حقيبة', quantity: 5, unitPriceCny: 20, sellerName: 'بائع ب' },
  ],
  sellers: [
    { name: 'بائع أ', domesticShippingCny: 12 },
    { name: 'بائع ب', domesticShippingCny: 8 },
  ],
})
detail = await customer.get(`/requests/${created.id}`)
// products 600, domestic 20, profit 48 → 668 CNY × 0.75 = 501.00
assert.equal(detail.status, 'QUOTED')
assert.equal(detail.totalLyd, '501.00')
assert.equal(detail.serviceFeeCny, '48.00')
step('admin quote → 501.00 LYD')

await customer.post(`/requests/${created.id}/pay`, {}, { expect: 400 })
await customer.post(`/requests/${created.id}/pay`, { acceptTerms: true, expectedLyd: 501 }, { expect: 409 })
step('payment blocked without terms / without balance')

// top-up with a tiny PNG receipt
const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64'))
const form = new FormData()
form.set('amount', '1000')
form.set('methodId', method.id)
form.set('receipt', new Blob([png], { type: 'image/png' }), 'r.png')
const topUp = await customer.post('/wallet/top-ups', undefined, { form })
await intruder.get(`/files/${topUp.receiptFileId}`, { expect: 404 })
await customer.get(`/files/${topUp.receiptFileId}`)
const [a, b] = await Promise.allSettled([
  admin.post(`/admin/top-ups/${topUp.id}/approve`),
  admin.post(`/admin/top-ups/${topUp.id}/approve`),
])
assert.equal([a, b].filter((r) => r.status === 'fulfilled').length, 1, 'top-up approved exactly once')
let wallet = await customer.get('/wallet')
assert.equal(wallet.balance, '1000.00')
step('top-up approved once even with concurrent clicks')

await customer.post(`/requests/${created.id}/pay`, { acceptTerms: true, expectedLyd: 400 }, { expect: 409 })
assert.equal((await customer.get('/wallet')).balance, '1000.00')
step('customer is never charged a price they did not see')

const pays = await Promise.allSettled([
  customer.post(`/requests/${created.id}/pay`, { acceptTerms: true, expectedLyd: 501 }),
  customer.post(`/requests/${created.id}/pay`, { acceptTerms: true, expectedLyd: 501 }),
])
assert.equal(pays.filter((r) => r.status === 'fulfilled').length, 1, 'paid exactly once')
wallet = await customer.get('/wallet')
assert.equal(wallet.balance, '499.00')
step('paid once even with double click → balance 499.00')

await customer.post(`/requests/${created.id}/cancel`, undefined, { expect: 409 })

await admin.post(`/admin/requests/${created.id}/adjust`, { amountLyd: 10, note: 'البائع رفع السعر' })
wallet = await customer.get('/wallet')
assert.equal(wallet.balance, '489.00')
step('price difference charged')

await admin.post(`/admin/requests/${created.id}/advance`, {}) // PURCHASED
await admin.post(`/admin/requests/${created.id}/advance`, {}) // SELLER_SHIPPED
await admin.post(`/admin/requests/${created.id}/advance`, {}) // AT_CHINA_WAREHOUSE
await admin.post(`/admin/requests/${created.id}/advance`, {}, { expect: 409 })
step('advanced to China warehouse; cannot skip weighing')

await admin.post(`/admin/requests/${created.id}/weight`, { weightKg: 2.35 })
detail = await customer.get(`/requests/${created.id}`)
assert.equal(detail.status, 'AWAITING_SHIPPING_PAYMENT')
assert.equal(detail.shippingLyd, '168.03') // 2.35 × 13 × 5.5 = 168.025 → 168.03
await customer.post(`/requests/${created.id}/pay-shipping`, { expectedLyd: 168.03 })
wallet = await customer.get('/wallet')
assert.equal(wallet.balance, '320.97')
step('weight 2.35kg → shipping 168.03 paid')

for (const expected of ['IN_TRANSIT', 'ARRIVED_LIBYA', 'DELIVERED']) {
  await admin.post(`/admin/requests/${created.id}/advance`, {})
  assert.equal((await customer.get(`/requests/${created.id}`)).status, expected)
}
step('delivered')

// second request: paid then cancelled by admin with automatic full refund
const second = await customer.post('/requests', {
  items: [{ link: 'https://item.taobao.com/item.htm?id=1', quantity: 1 }],
  shippingMode: 'OWN_AGENT',
  agentName: 'وكيل',
  agentCode: 'LY-55',
})
const secondItem = (await customer.get(`/requests/${second.id}`)).items[0]
await admin.post(`/admin/requests/${second.id}/quote`, {
  items: [{ id: secondItem.id, title: 'منتج', quantity: 1, unitPriceCny: 100, sellerName: 'س' }],
  sellers: [{ name: 'س', domesticShippingCny: 0 }],
})
await customer.post(`/requests/${second.id}/pay`, { acceptTerms: true, expectedLyd: 86.25 }) // (100 + 15) × 0.75 = 86.25
await admin.post(`/admin/requests/${second.id}/cancel`, { reason: 'المنتج نفد', refundLyd: 999 }, { expect: 409 })
// two staff members changing the price while a third cancels: the refund must still match what was paid
await Promise.allSettled([
  admin.post(`/admin/requests/${second.id}/adjust`, { amountLyd: 5, note: 'فرق سعر' }),
  admin.post(`/admin/requests/${second.id}/adjust`, { amountLyd: 5, note: 'فرق سعر' }),
])
assert.equal((await customer.get(`/requests/${second.id}`)).totalLyd, '96.25')
await Promise.allSettled([
  admin.post(`/admin/requests/${second.id}/adjust`, { amountLyd: 5, note: 'فرق سعر' }),
  admin.post(`/admin/requests/${second.id}/cancel`, { reason: 'المنتج نفد' }),
])
wallet = await customer.get('/wallet')
assert.equal(wallet.balance, '320.97')
step('admin cancel refunds exactly what was paid')

// cancelling before any payment moves no money
const unpaid = await customer.post('/requests', {
  items: [{ link: 'https://item.taobao.com/item.htm?id=2', quantity: 1 }],
  shippingMode: 'OWN_AGENT',
  agentName: 'وكيل',
  agentCode: 'LY-55',
})
await admin.post(`/admin/requests/${unpaid.id}/cancel`, { reason: 'طلب مكرر', refundLyd: '' }, { expect: 400 })
await admin.post(`/admin/requests/${unpaid.id}/cancel`, { reason: 'طلب مكرر', refundLyd: 0 })
assert.equal((await customer.get(`/requests/${unpaid.id}`)).status, 'CANCELLED')
wallet = await customer.get('/wallet')
assert.equal(wallet.balance, '320.97')
step('admin can cancel an unpaid request; a blank refund is refused')

// the third price change only exists if it ran before the cancellation
const types = wallet.transactions.items.map((t) => t.type)
const changes = types.indexOf('ORDER_PAYMENT') - 1
assert.ok(changes === 2 || changes === 3)
assert.deepEqual(types, ['REFUND', ...Array(changes).fill('PRICE_ADJUSTMENT'), 'ORDER_PAYMENT', 'SHIPPING_PAYMENT', 'PRICE_ADJUSTMENT', 'ORDER_PAYMENT', 'TOP_UP'])
step('ledger complete and ordered')

// a file that claims to be a PNG but is really HTML must be refused
const fake = new FormData()
fake.set('amount', '50')
fake.set('methodId', method.id)
fake.set('receipt', new Blob(['<html><script>alert(1)</script></html>'.padEnd(64, ' ')], { type: 'image/png' }), 'evil.png')
await customer.post('/wallet/top-ups', undefined, { form: fake, expect: 400 })
step('receipt checked by content, not by declared type')

// account lockout: 5 wrong passwords lock the account even with the right one; an admin reset unlocks it
const victimPhone = `093${rand()}`
const victim = session()
await victim.post('/auth/register', { name: 'زبون القفل', phone: victimPhone, password: 'right-password-1' })
const attacker = session()
for (let i = 0; i < 5; i++) await attacker.post('/auth/login', { phone: victimPhone, password: `guess-${i}` }, { expect: 401 })
await attacker.post('/auth/login', { phone: victimPhone, password: 'right-password-1' }, { expect: 429 })
const victimId = (await victim.get('/auth/me')).id
await admin.post(`/admin/customers/${victimId}/reset-password`, { password: 'new-password-22' })
await victim.get('/auth/me', { expect: 401 }) // old sessions are signed out
await victim.post('/auth/login', { phone: victimPhone, password: 'new-password-22' })
step('account locks after 5 wrong passwords; admin reset unlocks it and signs out old sessions')

const dashboard = await admin.get('/admin/dashboard')
assert.equal(typeof dashboard.expiredQuotes, 'number')
assert.equal(typeof dashboard.pendingQuotes, 'number')
const list = await admin.get(`/admin/requests?status=DELIVERED&q=${created.number}`)
assert.equal(list.items[0].id, created.id)
step('dashboard + admin search')

console.log('\nAll end-to-end checks passed.')
