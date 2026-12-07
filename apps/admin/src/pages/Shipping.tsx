import { useState } from 'react'
import { Pencil, Plus, Trash2, Truck } from 'lucide-react'
import { Decimal, shippingCompanySchema, type AdminShippingCompanyDto } from '@flash/shared'
import { Badge, Button, Card, Checkbox, Dialog, EmptyState, Input, Money, PageHeader, Row, Skeleton, Textarea } from '@flash/ui'
import { api, useAction, useCompanies } from '../api'

type Form = { name: string; pricePerKgUsd: string; costPerKgUsd: string; minWeightKg: string; estimatedDays: string; notes: string; isActive: boolean }
const EMPTY: Form = { name: '', pricePerKgUsd: '', costPerKgUsd: '', minWeightKg: '0', estimatedDays: '', notes: '', isActive: true }

export function Shipping() {
  const { data, isPending } = useCompanies()
  const [editing, setEditing] = useState<AdminShippingCompanyDto | 'new' | null>(null)

  return (
    <div>
      <PageHeader
        title="شركات الشحن"
        description="الأسعار التي يراها الزبون عند اختيار الشحن. التكلفة تظهر لك فقط."
        action={
          <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
            إضافة شركة
          </Button>
        }
      />
      {isPending ? (
        <Skeleton className="h-40" />
      ) : data?.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {data.map((c) => {
            const margin = new Decimal(c.pricePerKgUsd).minus(c.costPerKgUsd)
            return (
              <Card key={c.id} className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-2 font-semibold">
                      {c.name}
                      {!c.isActive && <Badge>موقوفة</Badge>}
                    </p>
                    {c.estimatedDays && <p className="text-sm text-muted">{c.estimatedDays}</p>}
                  </div>
                  <div className="flex gap-1">
                    <button type="button" onClick={() => setEditing(c)} className="grid size-9 place-items-center rounded-lg hover:bg-wash" aria-label="تعديل">
                      <Pencil className="size-4" />
                    </button>
                    <DeleteCompany c={c} />
                  </div>
                </div>
                <div className="mt-3 border-t border-line pt-2 text-sm">
                  <Row label="سعر البيع للكيلو">
                    <span className="ltr">${c.pricePerKgUsd}</span> ≈ <Money value={c.pricePerKgLyd} />
                  </Row>
                  <Row label="التكلفة للكيلو">
                    <span className="ltr">${c.costPerKgUsd}</span>
                  </Row>
                  <Row label="ربحك للكيلو">
                    <span className={margin.isNegative() ? 'ltr text-danger' : 'ltr text-success'}>{margin.isNegative() ? '−' : ''}${margin.abs().toFixed(2)}</span>
                  </Row>
                  <Row label="أقل وزن">{Number(c.minWeightKg)} كغ</Row>
                  <Row label="طلبات">{c.requestCount}</Row>
                </div>
                {c.notes && <p className="mt-2 text-xs text-muted">{c.notes}</p>}
              </Card>
            )
          })}
        </div>
      ) : (
        <Card>
          <EmptyState icon={<Truck className="size-5" />} title="لا توجد شركات شحن" text="أضف شركة واحدة على الأقل ليتمكن الزبائن من اختيار الشحن عن طريق فلاش." />
        </Card>
      )}
      {editing && <CompanyDialog company={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function CompanyDialog({ company, onClose }: { company: AdminShippingCompanyDto | null; onClose: () => void }) {
  const [form, setForm] = useState<Form>(
    company
      ? {
          name: company.name,
          pricePerKgUsd: company.pricePerKgUsd,
          costPerKgUsd: company.costPerKgUsd,
          minWeightKg: String(Number(company.minWeightKg)),
          estimatedDays: company.estimatedDays ?? '',
          notes: company.notes ?? '',
          isActive: company.isActive,
        }
      : EMPTY,
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const payload = { ...form, estimatedDays: form.estimatedDays || undefined, notes: form.notes || undefined }
  const save = useAction(() => (company ? api.put(`/admin/shipping-companies/${company.id}`, payload) : api.post('/admin/shipping-companies', payload)), {
    success: company ? 'تم حفظ التعديلات' : 'تمت إضافة الشركة',
    invalidate: [['companies']],
    onSuccess: onClose,
  })
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }))
  const num = (v: string) => v.replace(/[^\d.]/g, '')

  function submit() {
    const parsed = shippingCompanySchema.safeParse(payload)
    if (!parsed.success) {
      const next: Record<string, string> = {}
      for (const i of parsed.error.issues) next[i.path.join('.')] ??= i.message
      return setErrors(next)
    }
    save.mutate()
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={company ? `تعديل ${company.name}` : 'شركة شحن جديدة'}
      footer={
        <Button loading={save.isPending} onClick={submit}>
          حفظ
        </Button>
      }
    >
      <div className="space-y-4">
        <Input label="اسم الشركة" value={form.name} onChange={(e) => set({ name: e.target.value })} error={errors.name} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="سعر البيع للكيلو" suffix="$" dir="ltr" inputMode="decimal" value={form.pricePerKgUsd} onChange={(e) => set({ pricePerKgUsd: num(e.target.value) })} error={errors.pricePerKgUsd} />
          <Input label="التكلفة للكيلو" suffix="$" dir="ltr" inputMode="decimal" value={form.costPerKgUsd} onChange={(e) => set({ costPerKgUsd: num(e.target.value) })} error={errors.costPerKgUsd} hint="لا يراها الزبون" />
          <Input label="أقل وزن يُحتسب" suffix="كغ" dir="ltr" inputMode="decimal" value={form.minWeightKg} onChange={(e) => set({ minWeightKg: num(e.target.value) })} error={errors.minWeightKg} />
          <Input label="المدة التقريبية" optional value={form.estimatedDays} onChange={(e) => set({ estimatedDays: e.target.value })} placeholder="15-25 يوم" error={errors.estimatedDays} />
        </div>
        <Textarea label="ملاحظات للزبون" optional rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="مثال: الاستلام من مخزن طرابلس" error={errors.notes} />
        <Checkbox checked={form.isActive} onChange={(isActive) => set({ isActive })}>
          متاحة للزبائن
        </Checkbox>
      </div>
    </Dialog>
  )
}

function DeleteCompany({ c }: { c: AdminShippingCompanyDto }) {
  const [open, setOpen] = useState(false)
  const remove = useAction(() => api.del(`/admin/shipping-companies/${c.id}`), { success: 'تم حذف الشركة', invalidate: [['companies']], onSuccess: () => setOpen(false) })
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger" aria-label="حذف">
        <Trash2 className="size-4" />
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={`حذف ${c.name}؟`}
        footer={
          <Button variant="danger" loading={remove.isPending} disabled={c.requestCount > 0} onClick={() => remove.mutate()}>
            حذف نهائي
          </Button>
        }
      >
        <p className="text-sm text-muted">
          {c.requestCount > 0 ? 'هذه الشركة مرتبطة بطلبات سابقة ولا يمكن حذفها. عدّلها وأزل علامة «متاحة للزبائن» بدلاً من ذلك.' : 'لا يمكن التراجع عن الحذف.'}
        </p>
      </Dialog>
    </>
  )
}
