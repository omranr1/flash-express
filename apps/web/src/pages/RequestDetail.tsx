import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Clock, ExternalLink, MessageSquareText, Scale, Truck, UserRoundCheck } from 'lucide-react'
import {
  Decimal,
  formatCny,
  PRODUCT_SOURCE_LABELS,
  REQUEST_STATUS_META,
  SHIPPING_MODE_LABELS,
  type RequestDetailDto,
  type RequestItemDto,
} from '@flash/shared'
import {
  Alert,
  Button,
  buttonClasses,
  Card,
  CardHeader,
  Checkbox,
  CopyButton,
  Dialog,
  EmptyState,
  errorMessage,
  formatDate,
  formatDateTime,
  Money,
  PageLoader,
  requestNo,
  Row,
  StatusBadge,
  timeLeft,
  useToast,
} from '@flash/ui'
import { api, keys, queryClient, useConfig, useRequest, useWallet } from '../api'
import { isExpired, Milestones } from '../components'

export function RequestDetail() {
  const { id = '' } = useParams()
  const { data: r, isPending, error } = useRequest(id)

  if (isPending) return <PageLoader />
  if (error || !r) return <EmptyState title="الطلب غير موجود" text={errorMessage(error)} />

  const expired = isExpired(r)
  const meta = REQUEST_STATUS_META[r.status]

  return (
    <div className="space-y-4">
      <Link to="/requests" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowRight className="size-4" />
        طلباتي
      </Link>

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="ltr text-2xl font-bold">طلب {requestNo(r.number)}</h1>
            <p className="mt-0.5 text-sm text-muted">أُنشئ {formatDate(r.createdAt)}</p>
          </div>
          <StatusBadge status={r.status} mode={r.shippingMode} expired={expired} />
        </div>
        {r.status !== 'CANCELLED' && (
          <>
            <div className="my-6">
              <Milestones status={r.status} mode={r.shippingMode} />
            </div>
            <p className="rounded-xl bg-wash px-4 py-3 text-sm text-ink-2">{expired ? 'انتهت صلاحية السعر. اطلب إعادة التسعير لنرسل لك سعراً محدثاً.' : meta.hint}</p>
          </>
        )}
        {r.status === 'CANCELLED' && r.cancelReason && (
          <Alert tone="danger" className="mt-4">
            سبب الإلغاء: {r.cancelReason}
          </Alert>
        )}
      </Card>

      {r.adminNote && (
        <Card className="flex gap-3 border-brand bg-brand-soft p-4">
          <MessageSquareText className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="text-sm font-semibold">رسالة من فلاش</p>
            <p className="mt-1 text-sm whitespace-pre-line">{r.adminNote}</p>
          </div>
        </Card>
      )}

      <ActionPanel r={r} expired={expired} />

      {r.totalLyd && <PriceCard r={r} />}

      <ItemsCard r={r} />

      <Card>
        <CardHeader title="الشحن" />
        <div className="flex items-start gap-3 p-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-wash">
            {r.shippingMode === 'FLASH' ? <Truck className="size-5" /> : <UserRoundCheck className="size-5" />}
          </span>
          <div className="text-sm">
            <p className="font-semibold">{SHIPPING_MODE_LABELS[r.shippingMode]}</p>
            {r.shippingCompany && (
              <p className="mt-0.5 text-muted">
                {r.shippingCompany.name}
                {r.shippingCompany.estimatedDays && ` · ${r.shippingCompany.estimatedDays}`}
              </p>
            )}
            {r.agentName && (
              <p className="mt-0.5 text-muted">
                {r.agentName} · الكود <span className="ltr font-medium text-ink">{r.agentCode}</span>
              </p>
            )}
            {r.weightKg && (
              <p className="mt-0.5 text-muted">
                الوزن {Number(r.weightKg)} كغ{r.chargeableKg && Number(r.chargeableKg) !== Number(r.weightKg) && ` (يُحتسب ${Number(r.chargeableKg)} كغ)`}
              </p>
            )}
          </div>
        </div>
        {r.note && <p className="border-t border-line px-5 py-3 text-sm text-muted">ملاحظتك: {r.note}</p>}
      </Card>

      <Card>
        <CardHeader title="سجل الطلب" />
        <ol className="space-y-4 p-5">
          {[...r.events].reverse().map((e, i) => (
            <li key={e.id} className="flex gap-3">
              <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${i === 0 ? 'bg-ink ring-4 ring-brand' : 'bg-line-strong'}`} />
              <div className="text-sm">
                <p className="font-medium">{e.status === 'DELIVERED' && r.shippingMode === 'OWN_AGENT' ? 'وصل لمخزن وكيلك' : REQUEST_STATUS_META[e.status].label}</p>
                {e.note && <p className="text-muted">{e.note}</p>}
                <p className="mt-0.5 text-xs text-subtle">{formatDateTime(e.createdAt)}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function useRequestAction(r: RequestDetailDto, path: string, success: string) {
  const toast = useToast()
  return useMutation({
    mutationFn: (body?: unknown) => api.post(`/requests/${r.id}/${path}`, body),
    onSuccess: () => toast(success),
    onError: (error) => toast(errorMessage(error), 'error'),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.request(r.id) }),
        queryClient.invalidateQueries({ queryKey: ['requests'] }),
        queryClient.invalidateQueries({ queryKey: ['wallet'] }),
      ]),
  })
}

function ActionPanel({ r, expired }: { r: RequestDetailDto; expired: boolean }) {
  const cancel = useRequestAction(r, 'cancel', 'تم إلغاء الطلب')
  const requote = useRequestAction(r, 'requote', 'أرسلنا طلب إعادة التسعير')
  const [confirmCancel, setConfirmCancel] = useState(false)

  const cancelButton = (
    <>
      <button type="button" onClick={() => setConfirmCancel(true)} className="shrink-0 text-sm font-medium whitespace-nowrap text-danger underline-offset-4 hover:underline">
        إلغاء الطلب
      </button>
      <Dialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title="إلغاء الطلب؟"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmCancel(false)}>
              تراجع
            </Button>
            <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate(undefined, { onSettled: () => setConfirmCancel(false) })}>
              نعم، ألغِ الطلب
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">لن يُخصم أي مبلغ. يمكنك إنشاء طلب جديد في أي وقت.</p>
      </Dialog>
    </>
  )

  if (r.status === 'PENDING_QUOTE') {
    return (
      <Card className="flex items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-3">
          <Clock className="size-5 text-warning" />
          <p className="text-sm">نراجع الروابط ونحسب السعر النهائي. سيصلك السعر هنا.</p>
        </div>
        {cancelButton}
      </Card>
    )
  }

  if (r.status === 'QUOTED' && expired) {
    return (
      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <p className="text-sm">انتهت صلاحية السعر لأن أسعار البائعين والصرف تتغير.</p>
        <div className="flex items-center gap-4">
          {cancelButton}
          <Button loading={requote.isPending} onClick={() => requote.mutate(undefined)}>
            اطلب إعادة التسعير
          </Button>
        </div>
      </Card>
    )
  }

  if (r.status === 'QUOTED' && r.totalLyd) {
    return (
      <PayCard
        r={r}
        amount={r.totalLyd}
        path="pay"
        title="ادفع لنبدأ الشراء"
        withTerms
        extra={r.quoteExpiresAt && <p className="text-sm text-muted">السعر صالح لمدة {timeLeft(r.quoteExpiresAt)}</p>}
        footer={cancelButton}
      />
    )
  }

  if (r.status === 'AWAITING_SHIPPING_PAYMENT' && r.shippingLyd) {
    return (
      <PayCard
        r={r}
        amount={r.shippingLyd}
        path="pay-shipping"
        title="ادفع رسوم الشحن الدولي"
        extra={
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <Scale className="size-4" />
            وزن الطرد {Number(r.weightKg)} كغ
          </p>
        }
      />
    )
  }

  return null
}

function PayCard({ r, amount, path, title, withTerms, extra, footer }: { r: RequestDetailDto; amount: string; path: string; title: string; withTerms?: boolean; extra?: ReactNode; footer?: ReactNode }) {
  const { data: wallet } = useWallet()
  const { data: config } = useConfig()
  const [accepted, setAccepted] = useState(false)
  const [showTerms, setShowTerms] = useState(false)
  const [termsError, setTermsError] = useState('')
  const pay = useRequestAction(r, path, 'تم الدفع بنجاح')

  const balance = new Decimal(wallet?.balance ?? 0)
  const shortfall = new Decimal(amount).minus(balance)
  const enough = wallet && shortfall.lte(0)

  return (
    <Card className="overflow-hidden border-ink">
      <div className="bg-ink px-5 py-4 text-white">
        <p className="text-sm text-white/70">{title}</p>
        <p className="mt-1 text-3xl font-bold">
          <Money value={amount} />
        </p>
      </div>
      <div className="space-y-4 p-5">
        {extra}
        <Row label="رصيد محفظتك">{wallet ? <Money value={wallet.balance} /> : '—'}</Row>
        {wallet && !enough && (
          <Alert tone="warning">
            رصيدك لا يكفي. ينقصك <Money value={shortfall.toFixed(2)} className="font-semibold" />.
          </Alert>
        )}
        {withTerms && enough && (
          <Checkbox checked={accepted} onChange={(v) => (setAccepted(v), setTermsError(''))} error={termsError}>
            قرأت{' '}
            <button type="button" onClick={() => setShowTerms(true)} className="font-semibold underline underline-offset-4">
              الشروط والأحكام
            </button>{' '}
            وأوافق عليها، وأتحمل مسؤولية اختيار المنتجات.
          </Checkbox>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {footer ?? <span />}
          {enough ? (
            <Button
              size="lg"
              loading={pay.isPending}
              onClick={() => {
                if (withTerms && !accepted) return setTermsError('وافق على الشروط أولاً')
                pay.mutate(withTerms ? { acceptTerms: true, expectedLyd: amount } : { expectedLyd: amount })
              }}
            >
              ادفع <Money value={amount} />
            </Button>
          ) : (
            <Link to="/wallet/top-up" className={buttonClasses({ size: 'lg' })}>
              اشحن المحفظة
            </Link>
          )}
        </div>
      </div>
      <Dialog open={showTerms} onClose={() => setShowTerms(false)} title="الشروط والأحكام" size="lg">
        <p className="text-sm leading-7 whitespace-pre-line text-ink-2">{config?.terms}</p>
      </Dialog>
    </Card>
  )
}

function PriceCard({ r }: { r: RequestDetailDto }) {
  return (
    <Card>
      <CardHeader title="تفاصيل السعر" />
      <div className="px-5 py-3">
        {r.productsCny && (
          <Row label="قيمة المنتجات">
            <span className="ltr">{formatCny(r.productsCny)}</span>
          </Row>
        )}
        {r.domesticShippingCny && (
          <Row label="الشحن داخل الصين">
            <span className="ltr">{formatCny(r.domesticShippingCny)}</span>
          </Row>
        )}
        {r.serviceFeeCny && (
          <Row label="رسوم الخدمة">
            <span className="ltr">{formatCny(r.serviceFeeCny)}</span>
          </Row>
        )}
        <Row label="إجمالي الطلب" strong className="border-t border-line">
          <Money value={r.totalLyd!} />
        </Row>
        {r.shippingLyd && (
          <Row label="الشحن الدولي" strong>
            <Money value={r.shippingLyd} />
          </Row>
        )}
      </div>
    </Card>
  )
}

function ItemsCard({ r }: { r: RequestDetailDto }) {
  const groups =
    r.sellers.length > 0
      ? r.sellers.map((s) => ({ seller: s, items: r.items.filter((i) => i.sellerId === s.id) })).filter((g) => g.items.length)
      : [{ seller: null, items: r.items }]
  return (
    <Card>
      <CardHeader title={`المنتجات (${r.items.length})`} />
      <div className="divide-y divide-line">
        {groups.map(({ seller, items }) => (
          <div key={seller?.id ?? 'all'} className="px-5 py-4">
            {seller && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-semibold">البائع: {seller.name}</span>
                {seller.trackingNumber && (
                  <span className="flex items-center gap-1 text-muted">
                    رقم التتبع <span className="ltr font-medium text-ink">{seller.trackingNumber}</span>
                    <CopyButton value={seller.trackingNumber} />
                  </span>
                )}
              </div>
            )}
            <ul className="space-y-3">
              {items.map((item) => (
                <ItemRow key={item.id} item={item} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  )
}

function ItemRow({ item }: { item: RequestItemDto }) {
  return (
    <li className="flex items-start gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-wash text-[10px] font-bold text-ink-2">{PRODUCT_SOURCE_LABELS[item.source]}</span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium">{item.title ?? `منتج من ${PRODUCT_SOURCE_LABELS[item.source]}`}</p>
        <p className="text-muted">
          {item.variant && `${item.variant} · `}الكمية {item.quantity}
          {item.unitPriceCny && (
            <>
              {' · '}
              <span className="ltr">{formatCny(item.unitPriceCny)}</span> للقطعة
            </>
          )}
        </p>
        {item.note && <p className="mt-0.5 text-xs text-muted">ملاحظة: {item.note}</p>}
      </div>
      <a href={item.url} target="_blank" rel="noreferrer noopener" className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-wash hover:text-ink" aria-label="فتح رابط المنتج">
        <ExternalLink className="size-4" />
      </a>
    </li>
  )
}
