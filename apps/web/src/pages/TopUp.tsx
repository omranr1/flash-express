import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, FileText, ImagePlus, X } from 'lucide-react'
import { RECEIPT_MAX_BYTES, RECEIPT_MIME_TYPES, topUpSchema, type PaymentMethodDto } from '@flash/shared'
import { Alert, ApiError, Button, Card, CardHeader, cn, CopyButton, EmptyState, errorMessage, Input, PageHeader, Skeleton, Textarea, useToast } from '@flash/ui'
import { api, keys, queryClient, useConfig } from '../api'

const QUICK_AMOUNTS = [100, 250, 500, 1000]

export function TopUp() {
  const navigate = useNavigate()
  const toast = useToast()
  const { data: config } = useConfig()
  const methods = useQuery({ queryKey: keys.methods, queryFn: () => api.get<PaymentMethodDto[]>('/payment-methods') })

  const [methodId, setMethodId] = useState('')
  const [amount, setAmount] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const selected = methods.data?.find((m) => m.id === methodId) ?? methods.data?.[0]
  const preview = useMemo(() => (file?.type.startsWith('image/') ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  function pickFile(f: File | undefined) {
    setErrors((e) => ({ ...e, receipt: '' }))
    if (!f) return
    if (!(RECEIPT_MIME_TYPES as readonly string[]).includes(f.type)) return setErrors((e) => ({ ...e, receipt: 'الإيصال يجب أن يكون صورة أو PDF' }))
    if (f.size > RECEIPT_MAX_BYTES) return setErrors((e) => ({ ...e, receipt: 'حجم الملف أكبر من 5 ميجابايت' }))
    setFile(f)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    const values = { amount, methodId: selected?.id ?? '', note: note || undefined }
    const parsed = topUpSchema.safeParse(values)
    const next: Record<string, string> = {}
    if (!parsed.success) for (const i of parsed.error.issues) next[i.path.join('.')] ??= i.message
    if (!file) next.receipt = 'أرفق صورة الإيصال'
    setErrors(next)
    if (Object.keys(next).length) return

    const form = new FormData()
    form.set('amount', amount)
    form.set('methodId', values.methodId)
    if (values.note) form.set('note', values.note)
    form.set('receipt', file!)
    setBusy(true)
    try {
      await api.upload('/wallet/top-ups', form)
      await queryClient.invalidateQueries({ queryKey: keys.topUps })
      toast('تم إرسال طلب الشحن، سنراجعه ونضيف الرصيد قريباً')
      navigate('/wallet', { replace: true })
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fieldErrors)
      setFormError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  if (methods.isPending) return <Skeleton className="h-64" />

  if (!methods.data?.length) {
    return (
      <Card>
        <EmptyState
          title="شحن المحفظة غير متاح حالياً"
          text={config?.supportPhone ? `تواصل مع فلاش على ${config.supportPhone} لشحن محفظتك.` : 'تواصل مع فلاش لشحن محفظتك.'}
        />
      </Card>
    )
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Link to="/wallet" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowRight className="size-4" />
        المحفظة
      </Link>
      <PageHeader title="شحن المحفظة" description="حوّل المبلغ أو ادفعه نقداً، ثم ارفع صورة الإيصال ونضيف الرصيد بعد المراجعة." />

      <Card>
        <CardHeader title="1. طريقة الدفع" />
        <div className="space-y-2 p-5">
          {methods.data.map((m) => (
            <label key={m.id} className={cn('block cursor-pointer rounded-xl border p-4 transition-colors', selected?.id === m.id ? 'border-ink ring-1 ring-ink' : 'border-line hover:border-line-strong')}>
              <span className="flex items-center gap-3">
                <input type="radio" name="method" className="size-4 accent-ink" checked={selected?.id === m.id} onChange={() => setMethodId(m.id)} />
                <span className="font-semibold">{m.name}</span>
              </span>
              {selected?.id === m.id && (
                <span className="mt-3 flex items-start justify-between gap-3 rounded-lg bg-wash p-3 text-sm">
                  <span className="whitespace-pre-line text-ink-2">{m.details}</span>
                  <CopyButton value={m.details} />
                </span>
              )}
            </label>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title="2. المبلغ" />
        <div className="space-y-3 p-5">
          <Input label="المبلغ المحوَّل" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} error={errors.amount} suffix="د.ل" dir="ltr" />
          <div className="flex flex-wrap gap-2">
            {QUICK_AMOUNTS.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setAmount(String(v))}
                className={cn('h-9 rounded-full border px-4 text-sm font-medium', amount === String(v) ? 'border-ink bg-ink text-white' : 'border-line hover:bg-wash')}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="3. صورة الإيصال" />
        <div className="p-5">
          {file ? (
            <div className="flex items-center gap-4 rounded-xl border border-line p-3">
              {preview ? <img src={preview} alt="الإيصال" className="size-20 rounded-lg object-cover" /> : <FileText className="size-10 text-muted" />}
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-medium">{file.name}</p>
                <p className="text-muted">{(file.size / 1024).toFixed(0)} KB</p>
              </div>
              <button type="button" onClick={() => setFile(null)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-wash" aria-label="إزالة الملف">
                <X className="size-4" />
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line-strong px-4 py-8 text-center hover:border-ink">
              <ImagePlus className="size-7 text-muted" />
              <span className="font-semibold">اختر صورة أو التقطها</span>
              <span className="text-xs text-muted">JPG أو PNG أو PDF — حتى 5 ميجابايت</span>
              <input type="file" accept={RECEIPT_MIME_TYPES.join(',')} className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
            </label>
          )}
          {errors.receipt && <p className="mt-2 text-[13px] text-danger">{errors.receipt}</p>}
        </div>
      </Card>

      <Textarea label="ملاحظة" optional rows={2} value={note} onChange={(e) => setNote(e.target.value)} error={errors.note} placeholder="مثال: اسم المحوِّل إن كان مختلفاً" />

      {formError && <Alert>{formError}</Alert>}
      <Button type="submit" size="lg" block loading={busy}>
        إرسال للمراجعة
      </Button>
    </form>
  )
}
