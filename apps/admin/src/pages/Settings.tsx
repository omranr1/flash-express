import { useEffect, useState } from 'react'
import { calculateQuote, formatCny, settingsSchema, type AdminSettingsDto } from '@flash/shared'
import { Alert, Button, Card, CardHeader, formatDateTime, Input, Money, PageHeader, PageLoader, Textarea } from '@flash/ui'
import { api, queryClient, useAction, useSettings } from '../api'

type Form = Omit<AdminSettingsDto, 'updatedAt' | 'quoteValidityHours' | 'supportPhone' | 'chinaWarehouseAddress'> & {
  quoteValidityHours: string
  supportPhone: string
  chinaWarehouseAddress: string
}

const toForm = (s: AdminSettingsDto): Form => ({
  ...s,
  marginPercent: String(Number(s.marginPercent)),
  cnyToLyd: String(Number(s.cnyToLyd)),
  usdToLyd: String(Number(s.usdToLyd)),
  quoteValidityHours: String(s.quoteValidityHours),
  supportPhone: s.supportPhone ?? '',
  chinaWarehouseAddress: s.chinaWarehouseAddress ?? '',
})

export function Settings() {
  const { data } = useSettings()
  const [form, setForm] = useState<Form | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  useEffect(() => {
    if (data && !form) setForm(toForm(data))
  }, [data, form])

  const payload = form && {
    ...form,
    supportPhone: form.supportPhone || undefined,
    chinaWarehouseAddress: form.chinaWarehouseAddress || undefined,
  }
  const save = useAction(() => api.put<AdminSettingsDto>('/admin/settings', payload), {
    success: 'تم حفظ الإعدادات',
    invalidate: [['settings']],
    onSuccess: () => queryClient.removeQueries({ queryKey: ['request'] }),
  })

  if (!form || !data) return <PageLoader />
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f!, ...patch }))
  const num = (v: string) => v.replace(/[^\d.]/g, '')

  const example = (() => {
    const parsed = settingsSchema.safeParse(payload)
    if (!parsed.success) return null
    const s = parsed.data
    return calculateQuote([{ unitPriceCny: 50, quantity: 10 }], [{ domesticShippingCny: s.defaultDomesticShippingCny }], s)
  })()

  function submit() {
    const parsed = settingsSchema.safeParse(payload)
    if (!parsed.success) {
      const next: Record<string, string> = {}
      for (const i of parsed.error.issues) next[i.path.join('.')] ??= i.message
      return setErrors(next)
    }
    setErrors({})
    save.mutate()
  }

  return (
    <div className="space-y-5">
      <PageHeader title="الإعدادات والتسعير" description={`آخر حفظ ${formatDateTime(data.updatedAt)}`} />
      <Alert tone="info">التغييرات تنطبق على الأسعار الجديدة فقط. الطلبات المسعّرة سابقاً تحتفظ بأسعارها.</Alert>

      <Card>
        <CardHeader title="أسعار الصرف" description="حدّثها يومياً قبل التسعير." />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Input label="1 يوان صيني =" suffix="د.ل" dir="ltr" inputMode="decimal" value={form.cnyToLyd} onChange={(e) => set({ cnyToLyd: num(e.target.value) })} error={errors.cnyToLyd} />
          <Input label="1 دولار أمريكي =" suffix="د.ل" dir="ltr" inputMode="decimal" value={form.usdToLyd} onChange={(e) => set({ usdToLyd: num(e.target.value) })} error={errors.usdToLyd} />
        </div>
      </Card>

      <Card>
        <CardHeader title="ربح فلاش والتسعير" />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Input label="نسبة الربح من قيمة المنتجات" suffix="%" dir="ltr" inputMode="decimal" value={form.marginPercent} onChange={(e) => set({ marginPercent: num(e.target.value) })} error={errors.marginPercent} />
          <Input label="أقل ربح للطلب" suffix="¥" dir="ltr" inputMode="decimal" value={form.minProfitCny} onChange={(e) => set({ minProfitCny: num(e.target.value) })} error={errors.minProfitCny} />
          <Input
            label="الشحن الداخلي الافتراضي لكل بائع"
            suffix="¥"
            dir="ltr"
            inputMode="decimal"
            value={form.defaultDomesticShippingCny}
            onChange={(e) => set({ defaultDomesticShippingCny: num(e.target.value) })}
            error={errors.defaultDomesticShippingCny}
            hint="يُقترح عند التسعير ويُستخدم في التقدير المبدئي للزبون"
          />
          <Input label="صلاحية السعر" suffix="ساعة" dir="ltr" inputMode="numeric" value={form.quoteValidityHours} onChange={(e) => set({ quoteValidityHours: e.target.value.replace(/\D/g, '') })} error={errors.quoteValidityHours} />
        </div>
        {example && (
          <div className="mx-5 mb-5 rounded-xl bg-wash p-4 text-sm">
            <p className="font-medium">مثال: 10 قطع × ¥50 من بائع واحد</p>
            <p className="mt-1 text-muted">
              منتجات {formatCny(example.productsCny)} + شحن داخلي {formatCny(example.domesticShippingCny)} + ربح {formatCny(example.profitCny)} ={' '}
              <Money value={example.totalLyd} className="font-bold text-ink" />
            </p>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="بيانات التواصل والمخزن" />
        <div className="grid gap-4 p-5">
          <Input label="رقم الدعم (يظهر للزبائن، ويُستخدم لزر واتساب)" dir="ltr" value={form.supportPhone} onChange={(e) => set({ supportPhone: e.target.value })} error={errors.supportPhone} />
          <Textarea
            label="عنوان مخزن الشحن في الصين"
            optional
            rows={3}
            dir="ltr"
            value={form.chinaWarehouseAddress}
            onChange={(e) => set({ chinaWarehouseAddress: e.target.value })}
            hint="يظهر لك في صفحة الطلب لنسخه عند الشراء. لا يظهر للزبائن."
            error={errors.chinaWarehouseAddress}
          />
        </div>
      </Card>

      <Card>
        <CardHeader title="الشروط والأحكام" description="يوافق عليها الزبون قبل كل دفع." />
        <div className="p-5">
          <Textarea aria-label="الشروط والأحكام" rows={12} value={form.terms} onChange={(e) => set({ terms: e.target.value })} error={errors.terms} />
        </div>
      </Card>

      <div className="sticky bottom-4 flex justify-end">
        <Button size="lg" loading={save.isPending} onClick={submit} className="shadow-pop">
          حفظ الإعدادات
        </Button>
      </div>
    </div>
  )
}
