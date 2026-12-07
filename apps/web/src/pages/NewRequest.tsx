import { useDeferredValue, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Minus, Plus, Trash2, Truck, UserRoundCheck } from 'lucide-react'
import {
  createRequestSchema,
  formatCny,
  parseProductLink,
  PRODUCT_SOURCE_LABELS,
  type CreateRequestInput,
  type EstimateDto,
  type ShippingMode,
} from '@flash/shared'
import { Alert, ApiError, Badge, Button, Card, CardHeader, cn, errorMessage, Input, Money, PageHeader, Row, Skeleton, Textarea, useToast } from '@flash/ui'
import { api, queryClient, useCompanies } from '../api'

type Item = { key: number; link: string; variant: string; quantity: string; price: string; title: string; note: string }

let nextKey = 1
const emptyItem = (link = ''): Item => ({ key: nextKey++, link, variant: '', quantity: '1', price: '', title: '', note: '' })

export function NewRequest() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const companies = useCompanies()

  const [items, setItems] = useState<Item[]>(() => [emptyItem(params.get('link') ?? '')])
  const [mode, setMode] = useState<ShippingMode>('FLASH')
  const [companyId, setCompanyId] = useState('')
  const [agentName, setAgentName] = useState('')
  const [agentCode, setAgentCode] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const selectedCompany = companyId || companies.data?.[0]?.id || ''
  const update = (key: number, patch: Partial<Item>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)))

  const payload: CreateRequestInput = {
    items: items.map((i) => ({
      link: i.link,
      quantity: Number(i.quantity),
      variant: i.variant || undefined,
      title: i.title || undefined,
      note: i.note || undefined,
      customerPriceCny: i.price ? Number(i.price) : undefined,
    })),
    shippingMode: mode,
    shippingCompanyId: mode === 'FLASH' ? selectedCompany || undefined : undefined,
    agentName: mode === 'OWN_AGENT' ? agentName : undefined,
    agentCode: mode === 'OWN_AGENT' ? agentCode : undefined,
    note: note || undefined,
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    const parsed = createRequestSchema.safeParse(payload)
    if (!parsed.success) {
      const next: Record<string, string> = {}
      for (const issue of parsed.error.issues) next[issue.path.join('.')] ??= issue.message
      setErrors(next)
      setFormError('راجع الحقول المظللة بالأحمر')
      return
    }
    setErrors({})
    setBusy(true)
    try {
      const created = await api.post<{ id: string }>('/requests', payload)
      await queryClient.invalidateQueries({ queryKey: ['requests'] })
      toast('تم إرسال طلبك، سنرسل لك السعر قريباً')
      navigate(`/requests/${created.id}`, { replace: true })
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fieldErrors)
      setFormError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title="طلب جديد" description="الصق روابط المنتجات، ونرسل لك السعر النهائي بالدينار." />

      <div className="space-y-4">
        {items.map((item, index) => (
          <ItemCard
            key={item.key}
            item={item}
            index={index}
            errors={errors}
            onChange={(patch) => update(item.key, patch)}
            onRemove={items.length > 1 ? () => setItems((list) => list.filter((i) => i.key !== item.key)) : undefined}
          />
        ))}
        {items.length < 30 && (
          <button
            type="button"
            onClick={() => setItems((list) => [...list, emptyItem()])}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-card border-2 border-dashed border-line-strong text-sm font-semibold text-ink-2 hover:border-ink hover:text-ink"
          >
            <Plus className="size-4" />
            إضافة منتج آخر
          </button>
        )}
      </div>

      <Card className="mt-6">
        <CardHeader title="الشحن إلى ليبيا" description="يُحسب الشحن الدولي بعد وزن الطرد في مخزن الصين." />
        <div className="space-y-3 p-5">
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="طريقة الشحن">
            <ModeOption active={mode === 'FLASH'} onSelect={() => setMode('FLASH')} icon={<Truck className="size-5" />} title="عن طريق فلاش" text="نستلم طلبك في الصين ونشحنه لك." />
            <ModeOption
              active={mode === 'OWN_AGENT'}
              onSelect={() => setMode('OWN_AGENT')}
              icon={<UserRoundCheck className="size-5" />}
              title="وكيل شحن خاص بي"
              text="نرسل الطلب لمخزن وكيلك في الصين."
            />
          </div>

          {mode === 'FLASH' ? (
            companies.isPending ? (
              <Skeleton className="h-20" />
            ) : companies.data?.length ? (
              <fieldset className="space-y-2">
                <legend className="mb-2 text-sm font-medium text-ink-2">اختر شركة الشحن</legend>
                {companies.data.map((c) => (
                  <label
                    key={c.id}
                    className={cn(
                      'flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors',
                      selectedCompany === c.id ? 'border-ink bg-wash/60 ring-1 ring-ink' : 'border-line hover:border-line-strong',
                    )}
                  >
                    <input type="radio" name="company" className="size-4 accent-ink" checked={selectedCompany === c.id} onChange={() => setCompanyId(c.id)} />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{c.name}</p>
                      <p className="mt-0.5 text-sm text-muted">
                        {c.estimatedDays && `${c.estimatedDays} · `}
                        {Number(c.minWeightKg) > 0 && `أقل وزن ${Number(c.minWeightKg)} كغ`}
                      </p>
                      {c.notes && <p className="mt-1 text-xs text-muted">{c.notes}</p>}
                    </div>
                    <div className="text-end">
                      <Money value={c.pricePerKgLyd} className="font-bold" />
                      <p className="text-xs text-muted">للكيلو</p>
                    </div>
                  </label>
                ))}
                {errors.shippingCompanyId && <p className="text-[13px] text-danger">{errors.shippingCompanyId}</p>}
              </fieldset>
            ) : (
              <Alert tone="warning">لا توجد شركات شحن متاحة حالياً. اختر وكيلك الخاص أو تواصل مع فلاش.</Alert>
            )
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="اسم وكيل الشحن" value={agentName} onChange={(e) => setAgentName(e.target.value)} error={errors.agentName} />
              <Input label="كودك عند الوكيل" value={agentCode} onChange={(e) => setAgentCode(e.target.value)} error={errors.agentCode} dir="ltr" />
              <p className="text-sm text-muted sm:col-span-2">اكتب عنوان مخزن الوكيل في الصين في الملاحظات إن لم يكن معروفاً لدينا.</p>
            </div>
          )}
        </div>
      </Card>

      <div className="mt-6">
        <Textarea label="ملاحظات للطلب" optional value={note} onChange={(e) => setNote(e.target.value)} error={errors.note} placeholder="أي تفاصيل تساعدنا في تنفيذ طلبك" />
      </div>

      <Estimate items={items} />

      {formError && <Alert className="mt-6">{formError}</Alert>}
      <div className="sticky bottom-[76px] z-20 -mx-4 mt-6 border-t border-line bg-canvas/95 px-4 py-3 backdrop-blur md:bottom-0 md:mx-0 md:rounded-card md:border">
        <Button type="submit" block size="lg" loading={busy}>
          إرسال الطلب للتسعير
        </Button>
        <p className="mt-2 text-center text-xs text-muted">لن يُخصم أي مبلغ الآن. ستدفع بعد أن ترى السعر النهائي.</p>
      </div>
    </form>
  )
}

function ItemCard({ item, index, errors, onChange, onRemove }: { item: Item; index: number; errors: Record<string, string>; onChange: (patch: Partial<Item>) => void; onRemove?: () => void }) {
  const [touched, setTouched] = useState(false)
  const [more, setMore] = useState(Boolean(item.title || item.note || item.price))
  const parsed = item.link ? parseProductLink(item.link) : null
  const linkError = errors[`items.${index}.link`] ?? (touched && parsed && !parsed.ok ? parsed.error : undefined)
  const quantity = Number(item.quantity) || 0

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-full bg-ink text-xs font-bold text-brand">{index + 1}</span>
          <span className="font-semibold">منتج</span>
          {parsed?.ok && <Badge>{PRODUCT_SOURCE_LABELS[parsed.source]}</Badge>}
        </div>
        {onRemove && (
          <button type="button" onClick={onRemove} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger" aria-label="حذف المنتج">
            <Trash2 className="size-4" />
          </button>
        )}
      </div>

      <div className="space-y-4">
        <Input
          label="رابط المنتج"
          value={item.link}
          onChange={(e) => onChange({ link: e.target.value })}
          onBlur={() => setTouched(true)}
          error={linkError}
          dir="ltr"
          placeholder="الصق الرابط أو نص المشاركة من التطبيق"
          hint="يمكنك لصق نص المشاركة كاملاً من تطبيق Taobao، وسنستخرج الرابط تلقائياً."
        />
        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <Input
            label="اللون / المقاس / الموديل"
            value={item.variant}
            onChange={(e) => onChange({ variant: e.target.value })}
            error={errors[`items.${index}.variant`]}
            placeholder="مثال: أسود، XL"
          />
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink-2">الكمية</span>
            <div className="flex h-11 items-center rounded-xl border border-line-strong">
              <button type="button" onClick={() => onChange({ quantity: String(Math.max(1, quantity - 1)) })} className="grid h-full w-11 place-items-center text-ink-2 hover:bg-wash" aria-label="إنقاص">
                <Minus className="size-4" />
              </button>
              <input
                value={item.quantity}
                onChange={(e) => onChange({ quantity: e.target.value.replace(/\D/g, '') })}
                inputMode="numeric"
                className="h-full w-16 border-x border-line text-center font-semibold focus:outline-none"
                aria-label="الكمية"
              />
              <button type="button" onClick={() => onChange({ quantity: String(quantity + 1) })} className="grid h-full w-11 place-items-center text-ink-2 hover:bg-wash" aria-label="زيادة">
                <Plus className="size-4" />
              </button>
            </div>
            {errors[`items.${index}.quantity`] && <p className="text-[13px] text-danger">{errors[`items.${index}.quantity`]}</p>}
          </div>
        </div>

        {more ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="السعر الظاهر في الصفحة"
              optional
              inputMode="decimal"
              value={item.price}
              onChange={(e) => onChange({ price: e.target.value.replace(/[^\d.]/g, '') })}
              error={errors[`items.${index}.customerPriceCny`]}
              suffix="¥"
              dir="ltr"
              hint="لحساب تقدير مبدئي فقط"
            />
            <Input label="اسم المنتج" optional value={item.title} onChange={(e) => onChange({ title: e.target.value })} error={errors[`items.${index}.title`]} />
            <Textarea
              label="ملاحظة على هذا المنتج"
              optional
              rows={2}
              value={item.note}
              onChange={(e) => onChange({ note: e.target.value })}
              error={errors[`items.${index}.note`]}
              wrapperClassName="sm:col-span-2"
            />
          </div>
        ) : (
          <button type="button" onClick={() => setMore(true)} className="text-sm font-medium text-ink-2 underline underline-offset-4 hover:text-ink">
            + السعر الظاهر، اسم المنتج، ملاحظة
          </button>
        )}
      </div>
    </Card>
  )
}

function ModeOption({ active, onSelect, icon, title, text }: { active: boolean; onSelect: () => void; icon: ReactNode; title: string; text: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onSelect}
      className={cn('flex items-start gap-3 rounded-xl border p-4 text-start transition-colors', active ? 'border-ink bg-brand-soft ring-1 ring-ink' : 'border-line hover:border-line-strong')}
    >
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg', active ? 'bg-ink text-brand' : 'bg-wash text-ink-2')}>{icon}</span>
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="mt-0.5 block text-sm text-muted">{text}</span>
      </span>
    </button>
  )
}

/** Live estimate once every product has the price the customer saw. */
function Estimate({ items }: { items: Item[] }) {
  const lines = items.map((i) => ({ customerPriceCny: Number(i.price), quantity: Number(i.quantity) }))
  const ready = lines.every((l) => l.customerPriceCny > 0 && l.quantity > 0)
  const deferred = useDeferredValue(lines)
  const estimate = useQuery({
    queryKey: ['estimate', deferred],
    queryFn: () => api.post<EstimateDto>('/requests/estimate', { items: deferred }),
    enabled: ready,
    staleTime: 60_000,
  })
  if (!ready || !estimate.data) return null
  const e = estimate.data
  return (
    <Card className="mt-6 p-5">
      <p className="mb-2 font-semibold">تقدير مبدئي</p>
      <Row label="قيمة المنتجات">
        <span className="ltr">{formatCny(e.productsCny)}</span>
      </Row>
      <Row label="الشحن داخل الصين (تقديري)">
        <span className="ltr">{formatCny(e.domesticShippingCny)}</span>
      </Row>
      <Row label="رسوم الخدمة">
        <span className="ltr">{formatCny(e.serviceFeeCny)}</span>
      </Row>
      <Row label="الإجمالي التقريبي" strong className="mt-1 border-t border-line pt-3">
        <Money value={e.totalLyd} />
      </Row>
      <p className="mt-2 text-xs text-muted">السعر النهائي يصلك بعد المراجعة، ولا يشمل الشحن الدولي.</p>
    </Card>
  )
}
