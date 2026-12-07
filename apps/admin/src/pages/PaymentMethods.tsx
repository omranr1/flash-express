import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CreditCard, Pencil, Plus, Trash2 } from 'lucide-react'
import { paymentMethodSchema, type PaymentMethodDto } from '@flash/shared'
import { Badge, Button, Card, Checkbox, Dialog, EmptyState, Input, PageHeader, Skeleton, Textarea } from '@flash/ui'
import { api, useAction } from '../api'

export function PaymentMethods() {
  const { data, isPending } = useQuery({ queryKey: ['methods'], queryFn: () => api.get<PaymentMethodDto[]>('/admin/payment-methods') })
  const [editing, setEditing] = useState<PaymentMethodDto | 'new' | null>(null)

  return (
    <div>
      <PageHeader
        title="طرق الدفع"
        description="ما يراه الزبون عند شحن محفظته: رقم الحساب، اسم المستفيد، عنوان المكتب..."
        action={
          <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
            إضافة طريقة
          </Button>
        }
      />
      {isPending ? (
        <Skeleton className="h-32" />
      ) : data?.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {data.map((m) => (
            <Card key={m.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="flex items-center gap-2 font-semibold">
                  {m.name}
                  {!m.isActive && <Badge>موقوفة</Badge>}
                </p>
                <div className="flex gap-1">
                  <button type="button" onClick={() => setEditing(m)} className="grid size-9 place-items-center rounded-lg hover:bg-wash" aria-label="تعديل">
                    <Pencil className="size-4" />
                  </button>
                  <DeleteMethod m={m} />
                </div>
              </div>
              <p className="mt-2 rounded-lg bg-wash p-3 text-sm whitespace-pre-line text-ink-2">{m.details}</p>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState icon={<CreditCard className="size-5" />} title="لا توجد طرق دفع" text="أضف طريقة واحدة على الأقل ليتمكن الزبائن من شحن محافظهم." />
        </Card>
      )}
      {editing && <MethodDialog method={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function MethodDialog({ method, onClose }: { method: PaymentMethodDto | null; onClose: () => void }) {
  const [name, setName] = useState(method?.name ?? '')
  const [details, setDetails] = useState(method?.details ?? '')
  const [isActive, setIsActive] = useState(method?.isActive ?? true)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const payload = { name, details, isActive }
  const save = useAction(() => (method ? api.put(`/admin/payment-methods/${method.id}`, payload) : api.post('/admin/payment-methods', payload)), {
    success: 'تم الحفظ',
    invalidate: [['methods']],
    onSuccess: onClose,
  })
  function submit() {
    const parsed = paymentMethodSchema.safeParse(payload)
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
      title={method ? 'تعديل طريقة الدفع' : 'طريقة دفع جديدة'}
      footer={
        <Button loading={save.isPending} onClick={submit}>
          حفظ
        </Button>
      }
    >
      <div className="space-y-4">
        <Input label="الاسم" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: تحويل مصرفي — مصرف الجمهورية" error={errors.name} />
        <Textarea label="التفاصيل التي يراها الزبون" rows={4} value={details} onChange={(e) => setDetails(e.target.value)} placeholder={'رقم الحساب: ...\nاسم المستفيد: ...'} error={errors.details} />
        <Checkbox checked={isActive} onChange={setIsActive}>
          متاحة للزبائن
        </Checkbox>
      </div>
    </Dialog>
  )
}

function DeleteMethod({ m }: { m: PaymentMethodDto }) {
  const [open, setOpen] = useState(false)
  const remove = useAction(() => api.del(`/admin/payment-methods/${m.id}`), { success: 'تم الحذف', invalidate: [['methods']], onSuccess: () => setOpen(false) })
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger" aria-label="حذف">
        <Trash2 className="size-4" />
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={`حذف ${m.name}؟`}
        footer={
          <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
            حذف نهائي
          </Button>
        }
      >
        <p className="text-sm text-muted">إذا استُخدمت هذه الطريقة في عمليات سابقة فلن تُحذف؛ أوقفها بدلاً من ذلك.</p>
      </Dialog>
    </>
  )
}
