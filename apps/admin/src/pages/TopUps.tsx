import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Banknote, FileText } from 'lucide-react'
import { formatLibyanPhone, type AdminTopUpDto, type Paginated, type TopUpStatus } from '@flash/shared'
import { Button, Card, Dialog, EmptyState, formatDateTime, Input, Money, PageHeader, Pagination, Row, Skeleton, Tabs, TopUpBadge } from '@flash/ui'
import { api, useAction, useDashboard } from '../api'

export function TopUps() {
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') ?? 'PENDING') as TopUpStatus
  const page = Number(params.get('page') ?? 1)
  const { data: d } = useDashboard()
  const { data, isPending } = useQuery({
    queryKey: ['top-ups', status, page],
    queryFn: () => api.get<Paginated<AdminTopUpDto>>(`/admin/top-ups?status=${status}&page=${page}`),
    refetchInterval: 30_000,
  })

  return (
    <div>
      <PageHeader title="شحن المحافظ" description="راجع الإيصال وتأكد من وصول المبلغ قبل القبول." />
      <Tabs
        value={status}
        onChange={(v) => setParams({ status: v })}
        items={[
          { value: 'PENDING', label: 'للمراجعة', count: d?.pendingTopUps },
          { value: 'APPROVED', label: 'مقبول' },
          { value: 'REJECTED', label: 'مرفوض' },
        ]}
      />
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {isPending ? (
          [1, 2].map((i) => <Skeleton key={i} className="h-64" />)
        ) : data?.items.length ? (
          data.items.map((t) => <TopUpCard key={t.id} t={t} />)
        ) : (
          <Card className="md:col-span-2">
            <EmptyState icon={<Banknote className="size-5" />} title={status === 'PENDING' ? 'لا توجد طلبات للمراجعة' : 'لا توجد طلبات'} />
          </Card>
        )}
      </div>
      {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onChange={(p) => setParams({ status, page: String(p) })} />}
    </div>
  )
}

function TopUpCard({ t }: { t: AdminTopUpDto }) {
  const [isImage, setIsImage] = useState(true)
  const [confirm, setConfirm] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const invalidate = [['top-ups'], ['customer', t.customer.id]]
  const approve = useAction(() => api.post(`/admin/top-ups/${t.id}/approve`), { success: `تمت إضافة ${t.amount} د.ل لمحفظة ${t.customer.name}`, invalidate, onSuccess: () => setConfirm(false) })
  const reject = useAction(() => api.post(`/admin/top-ups/${t.id}/reject`, { reason }), { success: 'تم رفض الطلب', invalidate, onSuccess: () => setRejecting(false) })
  const fileUrl = `/api/admin/files/${t.receiptFileId}`

  return (
    <Card className="flex flex-col overflow-hidden">
      <a href={fileUrl} target="_blank" rel="noreferrer" className="block bg-wash" aria-label="فتح الإيصال بالحجم الكامل">
        {isImage ? (
          <img src={fileUrl} alt={`إيصال ${t.number}`} onError={() => setIsImage(false)} className="h-56 w-full object-contain" loading="lazy" />
        ) : (
          <span className="flex h-32 items-center justify-center gap-2 text-sm font-medium">
            <FileText className="size-5" />
            فتح ملف الإيصال
          </span>
        )}
      </a>
      <div className="flex-1 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-2xl font-bold">
              <Money value={t.amount} />
            </p>
            <p className="text-sm text-muted">
              {t.methodName} · <span className="ltr">#{t.number}</span>
            </p>
          </div>
          <TopUpBadge status={t.status} />
        </div>
        <div className="mt-3 border-t border-line pt-2 text-sm">
          <Row label="الزبون">
            <Link to={`/customers/${t.customer.id}`} className="font-medium hover:underline">
              {t.customer.name}
            </Link>
          </Row>
          <Row label="الهاتف">
            <span className="ltr">{formatLibyanPhone(t.customer.phone)}</span>
          </Row>
          <Row label="رصيده الحالي">
            <Money value={t.customer.balance} />
          </Row>
          <Row label="التاريخ">{formatDateTime(t.createdAt)}</Row>
          {t.note && <p className="mt-2 rounded-lg bg-wash p-2.5 text-ink-2">ملاحظة الزبون: {t.note}</p>}
          {t.rejectReason && <p className="mt-2 text-danger">سبب الرفض: {t.rejectReason}</p>}
        </div>
      </div>
      {t.status === 'PENDING' && (
        <div className="flex gap-2 border-t border-line p-4">
          <Button variant="danger" onClick={() => setRejecting(true)}>
            رفض
          </Button>
          <Button block onClick={() => setConfirm(true)}>
            قبول وإضافة الرصيد
          </Button>
        </div>
      )}

      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="تأكيد إضافة الرصيد"
        footer={
          <Button loading={approve.isPending} onClick={() => approve.mutate()}>
            نعم، أضف <Money value={t.amount} />
          </Button>
        }
      >
        <p className="text-sm">
          ستُضاف <Money value={t.amount} className="font-bold" /> إلى محفظة <b>{t.customer.name}</b>. تأكد أن المبلغ وصل فعلاً إلى حساب فلاش. لا يمكن التراجع عن هذه الخطوة إلا بخصم يدوي.
        </p>
      </Dialog>
      <Dialog
        open={rejecting}
        onClose={() => setRejecting(false)}
        title="رفض طلب الشحن"
        footer={
          <Button variant="danger" loading={reject.isPending} disabled={reason.trim().length < 3} onClick={() => reject.mutate()}>
            رفض
          </Button>
        }
      >
        <Input label="سبب الرفض (يظهر للزبون)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثال: الإيصال غير واضح" autoFocus />
      </Dialog>
    </Card>
  )
}
