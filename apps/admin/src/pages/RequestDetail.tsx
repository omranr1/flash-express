import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ExternalLink, Scale } from 'lucide-react'
import {
  ADJUSTABLE,
  calculateQuote,
  calculateShipping,
  Decimal,
  formatCny,
  formatLibyanPhone,
  formatLyd,
  nextAdminStatus,
  PRODUCT_SOURCE_LABELS,
  QUOTABLE,
  quoteSchema,
  REQUEST_STATUS_META,
  SHIPPING_MODE_LABELS,
  TERMINAL,
  WALLET_TX_LABELS,
  WEIGHABLE,
  type AdminRequestDetailDto,
  type RequestStatus,
  type ShippingMode,
} from '@flash/shared'
import {
  Alert,
  Button,
  Card,
  CardHeader,
  cn,
  CopyButton,
  Dialog,
  EmptyState,
  errorMessage,
  formatDateTime,
  Input,
  Money,
  PageLoader,
  requestNo,
  Row,
  StatusBadge,
  Textarea,
  timeLeft,
} from '@flash/ui'
import { api, useAction, useCompanies, useSettings } from '../api'

const ADVANCE_LABELS: Partial<Record<RequestStatus, (mode: ShippingMode) => string>> = {
  PAID: () => 'تم الشراء من البائع',
  PURCHASED: () => 'البائع شحن الطلب',
  SELLER_SHIPPED: (m) => (m === 'OWN_AGENT' ? 'وصل لمخزن وكيل الزبون' : 'وصل مخزن الصين'),
  SHIPPING_PAID: () => 'أُرسل إلى ليبيا',
  IN_TRANSIT: () => 'وصل ليبيا',
  ARRIVED_LIBYA: () => 'سُلّم للزبون',
}

export function RequestDetail() {
  const { id = '' } = useParams()
  const { data: r, isPending, error } = useQuery({ queryKey: ['request', id], queryFn: () => api.get<AdminRequestDetailDto>(`/admin/requests/${id}`) })

  if (isPending) return <PageLoader />
  if (error || !r) return <EmptyState title="تعذر فتح الطلب" text={errorMessage(error)} />

  const quoting = QUOTABLE.includes(r.status)

  return (
    <div className="space-y-5">
      <Link to="/requests" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowRight className="size-4" />
        الطلبات
      </Link>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="ltr text-2xl font-bold">{requestNo(r.number)}</h1>
        <StatusBadge status={r.status} mode={r.shippingMode} expired={r.status === 'QUOTED' && !!r.quoteExpiresAt && new Date(r.quoteExpiresAt) < new Date()} />
        <span className="text-sm text-muted">أُنشئ {formatDateTime(r.createdAt)}</span>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          {quoting ? <QuoteEditor r={r} /> : <ItemsView r={r} />}
          {r.note && (
            <Card className="p-5 text-sm">
              <p className="font-semibold">ملاحظة الزبون</p>
              <p className="mt-1 whitespace-pre-line text-ink-2">{r.note}</p>
            </Card>
          )}
          <Timeline r={r} />
        </div>

        <div className="space-y-5">
          <NextStep r={r} />
          <CustomerCard r={r} />
          <ShippingCard r={r} />
          {r.totalLyd && !quoting && <MoneyCard r={r} />}
          {!TERMINAL.includes(r.status) && <CancelCard r={r} />}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Quote editor                                                       */
/* ------------------------------------------------------------------ */

type QuoteRow = { id: string; title: string; variant: string; quantity: string; unitPriceCny: string; sellerName: string }

function QuoteEditor({ r }: { r: AdminRequestDetailDto }) {
  const { data: settings } = useSettings()
  const sellerById = new Map(r.sellers.map((s) => [s.id, s]))
  const [rows, setRows] = useState<QuoteRow[]>(() =>
    r.items.map((i) => ({
      id: i.id,
      title: i.title ?? '',
      variant: i.variant ?? '',
      quantity: String(i.quantity),
      unitPriceCny: i.unitPriceCny ?? i.customerPriceCny ?? '',
      sellerName: (i.sellerId && sellerById.get(i.sellerId)?.name) || 'البائع 1',
    })),
  )
  const [shippingBySeller, setShippingBySeller] = useState<Record<string, string>>(() => Object.fromEntries(r.sellers.map((s) => [s.name, s.domesticShippingCny])))
  const [adminNote, setAdminNote] = useState(r.adminNote ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const sellerNames = [...new Set(rows.map((row) => row.sellerName.trim()).filter(Boolean))]
  const defaultShipping = settings?.defaultDomesticShippingCny ?? '0'
  const sellers = sellerNames.map((name) => ({ name, domesticShippingCny: shippingBySeller[name] ?? defaultShipping }))

  const payload = {
    items: rows.map((row) => ({ ...row, sellerName: row.sellerName.trim(), variant: row.variant || undefined })),
    sellers,
    adminNote: adminNote || undefined,
  }

  const preview = useMemo(() => {
    if (!settings) return null
    const lines = rows.map((row) => ({ unitPriceCny: Number(row.unitPriceCny) || 0, quantity: Number(row.quantity) || 0 }))
    const q = calculateQuote(lines, sellers.map((s) => ({ domesticShippingCny: Number(s.domesticShippingCny) || 0 })), {
      marginPercent: settings.marginPercent,
      minProfitCny: settings.minProfitCny,
      cnyToLyd: settings.cnyToLyd,
    })
    return { ...q, profitLyd: new Decimal(q.profitCny).times(settings.cnyToLyd).toFixed(2) }
  }, [rows, sellers, settings])

  const send = useAction(() => api.post(`/admin/requests/${r.id}/quote`, payload), { success: 'تم إرسال السعر للزبون', invalidate: [['request', r.id], ['requests']] })

  const update = (id: string, patch: Partial<QuoteRow>) => setRows((list) => list.map((row) => (row.id === id ? { ...row, ...patch } : row)))

  function submit() {
    const parsed = quoteSchema.safeParse(payload)
    if (!parsed.success) {
      const next: Record<string, string> = {}
      for (const i of parsed.error.issues) next[i.path.join('.')] ??= i.message
      return setErrors(next)
    }
    setErrors({})
    send.mutate()
  }

  return (
    <Card>
      <CardHeader
        title={r.status === 'QUOTED' ? 'تعديل التسعير' : 'تسعير الطلب'}
        description="افتح كل رابط، تأكد من الخيار والكمية والحد الأدنى للطلب، ثم أدخل السعر بالقطعة واسم البائع."
      />
      <div className="divide-y divide-line">
        {rows.map((row, index) => {
          const item = r.items[index]!
          const err = (field: string) => errors[`items.${index}.${field}`]
          return (
            <div key={row.id} className="space-y-3 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 text-sm">
                  <p className="font-semibold">
                    منتج {index + 1} · {PRODUCT_SOURCE_LABELS[item.source]}
                  </p>
                  {item.variant && <p className="text-muted">طلب الزبون: {item.variant}</p>}
                  {item.customerPriceCny && <p className="text-muted">السعر الذي رآه: {formatCny(item.customerPriceCny)}</p>}
                  {item.note && <p className="text-muted">ملاحظة: {item.note}</p>}
                </div>
                <a href={item.url} target="_blank" rel="noreferrer noopener" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-xs font-semibold text-white hover:bg-ink-2">
                  فتح الرابط
                  <ExternalLink className="size-3.5" />
                </a>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="اسم المنتج" value={row.title} onChange={(e) => update(row.id, { title: e.target.value })} error={err('title')} />
                <Input label="الخيار (لون / مقاس)" value={row.variant} onChange={(e) => update(row.id, { variant: e.target.value })} error={err('variant')} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Input label="الكمية" inputMode="numeric" dir="ltr" value={row.quantity} onChange={(e) => update(row.id, { quantity: e.target.value.replace(/\D/g, '') })} error={err('quantity')} />
                <Input label="سعر القطعة" inputMode="decimal" dir="ltr" suffix="¥" value={row.unitPriceCny} onChange={(e) => update(row.id, { unitPriceCny: e.target.value.replace(/[^\d.]/g, '') })} error={err('unitPriceCny')} />
                <Input label="البائع" list={`sellers-${r.id}`} value={row.sellerName} onChange={(e) => update(row.id, { sellerName: e.target.value })} error={err('sellerName')} />
              </div>
            </div>
          )
        })}
        <datalist id={`sellers-${r.id}`}>
          {sellerNames.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      </div>

      <div className="space-y-3 border-t border-line bg-wash/50 p-5">
        <p className="text-sm font-semibold">الشحن الداخلي في الصين (مرة واحدة لكل بائع)</p>
        {sellers.map((s) => (
          <div key={s.name} className="flex items-center gap-3">
            <span className="min-w-0 flex-1 truncate text-sm">{s.name}</span>
            <Input
              aria-label={`شحن ${s.name}`}
              inputMode="decimal"
              dir="ltr"
              suffix="¥"
              wrapperClassName="w-36"
              value={shippingBySeller[s.name] ?? defaultShipping}
              onChange={(e) => setShippingBySeller((m) => ({ ...m, [s.name]: e.target.value.replace(/[^\d.]/g, '') }))}
            />
          </div>
        ))}
        {errors.sellers && <p className="text-[13px] text-danger">{errors.sellers}</p>}
      </div>

      <div className="space-y-4 border-t border-line p-5">
        <Textarea label="رسالة للزبون" optional rows={2} value={adminNote} onChange={(e) => setAdminNote(e.target.value)} placeholder="مثال: الحد الأدنى للطلب عند البائع 3 قطع، عدّلنا الكمية." />
        {preview && (
          <div className="rounded-xl border border-line p-4">
            <Row label="المنتجات">
              <span className="ltr">{formatCny(preview.productsCny)}</span>
            </Row>
            <Row label="الشحن الداخلي">
              <span className="ltr">{formatCny(preview.domesticShippingCny)}</span>
            </Row>
            <Row label={`ربح فلاش (${Number(settings!.marginPercent)}%، أقل شيء ${formatCny(settings!.minProfitCny)})`}>
              <span className="ltr">{formatCny(preview.profitCny)}</span>
            </Row>
            <Row label={`الإجمالي (صرف ${Number(settings!.cnyToLyd)})`} strong className="border-t border-line">
              <Money value={preview.totalLyd} className="text-lg" />
            </Row>
            <p className="text-xs text-muted">ربحك من هذا الطلب ≈ {formatLyd(preview.profitLyd)}</p>
          </div>
        )}
        <Button size="lg" block loading={send.isPending} onClick={submit}>
          {r.status === 'QUOTED' ? 'تحديث السعر وإرساله' : 'إرسال السعر للزبون'}
        </Button>
        {r.status === 'QUOTED' && r.quoteExpiresAt && <p className="text-center text-xs text-muted">السعر الحالي صالح {timeLeft(r.quoteExpiresAt) ? `لمدة ${timeLeft(r.quoteExpiresAt)}` : '— انتهت صلاحيته'}</p>}
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/* Read-only items (after payment) with tracking numbers              */
/* ------------------------------------------------------------------ */

function ItemsView({ r }: { r: AdminRequestDetailDto }) {
  const groups = r.sellers.length ? r.sellers.map((s) => ({ seller: s, items: r.items.filter((i) => i.sellerId === s.id) })) : [{ seller: null, items: r.items }]
  const showTracking = !['PAID', 'CANCELLED'].includes(r.status)
  return (
    <Card>
      <CardHeader title={`المنتجات (${r.items.length})`} />
      <div className="divide-y divide-line">
        {groups.map(({ seller, items }) => (
          <div key={seller?.id ?? 'all'} className="p-5">
            {seller && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold">
                  {seller.name} <span className="font-normal text-muted">· شحن داخلي {formatCny(seller.domesticShippingCny)}</span>
                </p>
                {showTracking && <TrackingInput requestId={r.id} sellerId={seller.id} initial={seller.trackingNumber ?? ''} />}
              </div>
            )}
            <ul className="space-y-2">
              {items.map((i) => (
                <li key={i.id} className="flex items-center gap-3 rounded-lg bg-wash/60 p-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{i.title ?? PRODUCT_SOURCE_LABELS[i.source]}</p>
                    <p className="text-muted">
                      {i.variant && `${i.variant} · `}× {i.quantity}
                      {i.unitPriceCny && ` · ${formatCny(i.unitPriceCny)} للقطعة`}
                    </p>
                  </div>
                  <a href={i.url} target="_blank" rel="noreferrer noopener" className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-line" aria-label="فتح الرابط">
                    <ExternalLink className="size-4" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  )
}

function TrackingInput({ requestId, sellerId, initial }: { requestId: string; sellerId: string; initial: string }) {
  const [value, setValue] = useState(initial)
  const save = useAction(() => api.patch(`/admin/requests/${requestId}/sellers/${sellerId}`, { trackingNumber: value.trim() || undefined }), {
    success: 'تم حفظ رقم التتبع',
    invalidate: [['request', requestId]],
  })
  return (
    <div className="flex items-center gap-2">
      <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="رقم التتبع" dir="ltr" className="h-9 w-44 rounded-lg border border-line-strong px-3 text-sm focus:border-ink focus:outline-none" />
      {value !== initial && (
        <Button size="sm" variant="dark" loading={save.isPending} onClick={() => save.mutate()}>
          حفظ
        </Button>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Side panel                                                         */
/* ------------------------------------------------------------------ */

function NextStep({ r }: { r: AdminRequestDetailDto }) {
  const [note, setNote] = useState('')
  const invalidate = [['request', r.id], ['requests']]
  const advance = useAction(() => api.post(`/admin/requests/${r.id}/advance`, { note: note || undefined }), { success: 'تم تحديث الحالة', invalidate, onSuccess: () => setNote('') })
  const next = nextAdminStatus(r.status, r.shippingMode)

  if (WEIGHABLE.includes(r.status) && r.shippingMode === 'FLASH') return <WeightCard r={r} />

  if (next) {
    return (
      <Card className="border-ink p-5">
        <p className="text-sm text-muted">الخطوة التالية</p>
        <div className="mt-3 space-y-3">
          <Input aria-label="ملاحظة للزبون" placeholder="ملاحظة تظهر للزبون (اختياري)" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button block size="lg" loading={advance.isPending} onClick={() => advance.mutate()}>
            {ADVANCE_LABELS[r.status]?.(r.shippingMode) ?? REQUEST_STATUS_META[next].label}
          </Button>
        </div>
        {ADJUSTABLE.includes(r.status) && <AdjustButton r={r} />}
      </Card>
    )
  }

  const waiting: Partial<Record<RequestStatus, string>> = {
    PENDING_QUOTE: 'سعّر الطلب من القائمة على اليمين.',
    QUOTED: 'بانتظار دفع الزبون من محفظته.',
    AWAITING_SHIPPING_PAYMENT: 'بانتظار دفع الزبون لرسوم الشحن.',
    DELIVERED: 'الطلب مكتمل.',
    CANCELLED: r.cancelReason ? `ملغي: ${r.cancelReason}` : 'الطلب ملغي.',
  }
  return (
    <Card className="p-5">
      <p className="text-sm text-muted">الحالة</p>
      <p className="mt-1 font-semibold">{waiting[r.status] ?? REQUEST_STATUS_META[r.status].hint}</p>
    </Card>
  )
}

function WeightCard({ r }: { r: AdminRequestDetailDto }) {
  const { data: companies } = useCompanies()
  const { data: settings } = useSettings()
  const [weight, setWeight] = useState(r.weightKg ?? '')
  const company = companies?.find((c) => c.id === r.shippingCompany?.id)
  const save = useAction(() => api.post(`/admin/requests/${r.id}/weight`, { weightKg: weight }), { success: 'تم حفظ الوزن وإبلاغ الزبون بالمبلغ', invalidate: [['request', r.id], ['requests']] })
  const preview =
    company && settings && Number(weight) > 0
      ? calculateShipping(weight, { pricePerKgUsd: company.pricePerKgUsd, minWeightKg: company.minWeightKg, usdToLyd: settings.usdToLyd })
      : null

  return (
    <Card className="border-ink p-5">
      <p className="flex items-center gap-2 font-semibold">
        <Scale className="size-4" />
        {r.status === 'AWAITING_SHIPPING_PAYMENT' ? 'تصحيح الوزن' : 'أدخل وزن الطرد'}
      </p>
      <div className="mt-3 space-y-3">
        <Input aria-label="الوزن" inputMode="decimal" dir="ltr" suffix="كغ" value={weight} onChange={(e) => setWeight(e.target.value.replace(/[^\d.]/g, ''))} />
        {preview && company && (
          <div className="rounded-lg bg-wash p-3 text-sm">
            <Row label="الوزن المحتسب">{Number(preview.chargeableKg)} كغ</Row>
            <Row label={`× $${company.pricePerKgUsd} × ${Number(settings!.usdToLyd)}`} strong>
              <Money value={preview.totalLyd} />
            </Row>
          </div>
        )}
        <Button block size="lg" loading={save.isPending} disabled={!preview} onClick={() => save.mutate()}>
          حفظ وطلب الدفع من الزبون
        </Button>
      </div>
    </Card>
  )
}

function AdjustButton({ r }: { r: AdminRequestDetailDto }) {
  const [open, setOpen] = useState(false)
  const [direction, setDirection] = useState<'charge' | 'refund'>('charge')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const signed = direction === 'charge' ? amount : `-${amount}`
  const adjust = useAction(() => api.post(`/admin/requests/${r.id}/adjust`, { amountLyd: signed, note }), {
    success: 'تم تسجيل فرق السعر',
    invalidate: [['request', r.id]],
    onSuccess: () => (setOpen(false), setAmount(''), setNote('')),
  })
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-3 w-full text-center text-sm font-medium text-muted underline-offset-4 hover:text-ink hover:underline">
        تغيّر السعر عند البائع؟ سجّل الفرق
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="فرق السعر"
        footer={
          <Button loading={adjust.isPending} disabled={!Number(amount) || note.trim().length < 3} onClick={() => adjust.mutate()}>
            تأكيد
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(['charge', 'refund'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDirection(d)}
                className={cn('h-11 rounded-xl border text-sm font-semibold', direction === d ? 'border-ink bg-ink text-white' : 'border-line hover:bg-wash')}
              >
                {d === 'charge' ? 'خصم من الزبون' : 'إرجاع للزبون'}
              </button>
            ))}
          </div>
          <Input label="المبلغ" inputMode="decimal" dir="ltr" suffix="د.ل" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
          <Input label="السبب (يظهر للزبون)" value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: البائع رفع السعر 5 يوان للقطعة" />
          <p className="text-sm text-muted">
            رصيد الزبون الحالي: <Money value={r.customer.balance} />
          </p>
        </div>
      </Dialog>
    </>
  )
}

function CustomerCard({ r }: { r: AdminRequestDetailDto }) {
  return (
    <Card className="p-5">
      <p className="text-sm text-muted">الزبون</p>
      <Link to={`/customers/${r.customer.id}`} className="mt-1 block font-semibold hover:underline">
        {r.customer.name}
      </Link>
      <div className="flex items-center justify-between">
        <span className="ltr text-sm text-muted">{formatLibyanPhone(r.customer.phone)}</span>
        <CopyButton value={r.customer.phone} />
      </div>
      <Row label="رصيد المحفظة" className="mt-2 border-t border-line">
        <Money value={r.customer.balance} className="font-semibold" />
      </Row>
    </Card>
  )
}

function ShippingCard({ r }: { r: AdminRequestDetailDto }) {
  return (
    <Card className="space-y-2 p-5 text-sm">
      <p className="text-muted">الشحن</p>
      <p className="font-semibold">{SHIPPING_MODE_LABELS[r.shippingMode]}</p>
      {r.shippingCompany && <p>{r.shippingCompany.name}</p>}
      {r.agentName && (
        <>
          <Row label="الوكيل">{r.agentName}</Row>
          <Row label="كود الزبون">
            <span className="flex items-center gap-1">
              <span className="ltr font-semibold">{r.agentCode}</span>
              <CopyButton value={r.agentCode ?? ''} />
            </span>
          </Row>
        </>
      )}
      {r.weightKg && <Row label="الوزن">{Number(r.weightKg)} كغ</Row>}
      {r.shippingMode === 'FLASH' && r.chinaWarehouseAddress && (
        <div className="rounded-lg bg-wash p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted">عنوان مخزن الصين</span>
            <CopyButton value={r.chinaWarehouseAddress} />
          </div>
          <p className="ltr mt-1 text-xs whitespace-pre-line">{r.chinaWarehouseAddress}</p>
        </div>
      )}
    </Card>
  )
}

function MoneyCard({ r }: { r: AdminRequestDetailDto }) {
  return (
    <Card className="p-5 text-sm">
      <p className="text-muted">المبالغ</p>
      <Row label="قيمة الطلب">
        <Money value={r.totalLyd!} />
      </Row>
      {r.profitCny && r.cnyToLyd && (
        <Row label="ربح فلاش">
          <Money value={new Decimal(r.profitCny).times(r.cnyToLyd).toFixed(2)} />
        </Row>
      )}
      {r.shippingLyd && (
        <Row label="الشحن الدولي">
          <Money value={r.shippingLyd} />
        </Row>
      )}
      {r.transactions.length > 0 && (
        <ul className="mt-2 space-y-1.5 border-t border-line pt-3">
          {r.transactions.map((t) => (
            <li key={t.id} className="flex justify-between gap-2 text-xs">
              <span className="text-muted">
                {WALLET_TX_LABELS[t.type]} · {formatDateTime(t.createdAt)}
              </span>
              <Money value={t.amount} signed />
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function CancelCard({ r }: { r: AdminRequestDetailDto }) {
  const paid = r.transactions.reduce((sum, t) => sum.minus(t.amount), new Decimal(0))
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [refund, setRefund] = useState('')
  const hasPaid = paid.gt(0)
  const refundAmount = /^[0-9]+([.][0-9]{1,2})?$/.test(refund) ? new Decimal(refund) : null
  const refundValid = !hasPaid || (refundAmount !== null && refundAmount.lte(paid))
  const cancel = useAction(() => api.post(`/admin/requests/${r.id}/cancel`, { reason, refundLyd: hasPaid ? refund : undefined }), {
    success: 'تم إلغاء الطلب',
    invalidate: [['request', r.id], ['requests']],
    onSuccess: () => setOpen(false),
  })
  return (
    <>
      <Button
        variant="danger"
        block
        onClick={() => {
          // Filled on opening: the customer may have paid since this page was loaded.
          setRefund(paid.toFixed(2))
          setOpen(true)
        }}
      >
        إلغاء الطلب
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={`إلغاء الطلب ${requestNo(r.number)}`}
        footer={
          <Button variant="danger" loading={cancel.isPending} disabled={reason.trim().length < 3 || !refundValid} onClick={() => cancel.mutate()}>
            تأكيد الإلغاء
          </Button>
        }
      >
        <div className="space-y-4">
          <Input label="سبب الإلغاء (يظهر للزبون)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثال: المنتج نفد من البائع" />
          {hasPaid ? (
            <>
              <Input
                label="المبلغ المُرجع للمحفظة"
                inputMode="decimal"
                dir="ltr"
                suffix="د.ل"
                value={refund}
                onChange={(e) => setRefund(e.target.value.replace(/[^\d.]/g, ''))}
                hint={`دفع الزبون ${formatLyd(paid.toFixed(2))} على هذا الطلب`}
                error={refundValid ? undefined : refundAmount ? 'أكبر من المبلغ المدفوع' : 'أدخل مبلغاً صحيحاً (0 إذا لا يوجد استرجاع)'}
              />
              {refundAmount?.lt(paid) && <Alert tone="warning">سيُرجع جزء فقط من المبلغ المدفوع.</Alert>}
            </>
          ) : (
            <p className="text-sm text-muted">لم يدفع الزبون شيئاً على هذا الطلب.</p>
          )}
        </div>
      </Dialog>
    </>
  )
}

function Timeline({ r }: { r: AdminRequestDetailDto }) {
  return (
    <Card>
      <CardHeader title="سجل الطلب" />
      <ol className="space-y-3 p-5">
        {[...r.events].reverse().map((e) => (
          <li key={e.id} className="flex gap-3 text-sm">
            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-ink" />
            <div>
              <span className="font-medium">{REQUEST_STATUS_META[e.status].label}</span>
              <span className="ms-2 text-xs text-subtle">{formatDateTime(e.createdAt)}</span>
              {e.note && <p className="text-muted">{e.note}</p>}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  )
}
