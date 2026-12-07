import { useState, type FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, KeyRound, Search, UserCheck, UserX, Users, Wallet } from 'lucide-react'
import { Decimal, formatLibyanPhone, WALLET_TX_LABELS, type AdminCustomerDetailDto, type AdminCustomerDto, type Paginated } from '@flash/shared'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  cn,
  CopyButton,
  Dialog,
  EmptyState,
  errorMessage,
  formatDate,
  formatDateTime,
  formatRelative,
  Input,
  Money,
  PageHeader,
  PageLoader,
  Pagination,
  requestNo,
  Skeleton,
  StatusBadge,
} from '@flash/ui'
import { api, useAction } from '../api'

export function Customers() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const page = Number(params.get('page') ?? 1)
  const [search, setSearch] = useState(q)
  const { data, isPending } = useQuery({
    queryKey: ['customers', q, page],
    queryFn: () => api.get<Paginated<AdminCustomerDto>>(`/admin/customers?${new URLSearchParams({ q, page: String(page) })}`),
  })
  const onSearch = (e: FormEvent) => {
    e.preventDefault()
    setParams({ q: search.trim() })
  }

  return (
    <div>
      <PageHeader
        title="الزبائن"
        action={
          <form onSubmit={onSearch} className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="الاسم أو رقم الهاتف"
              className="h-10 w-full rounded-xl border border-line-strong ps-9 pe-3 text-sm focus:border-ink focus:ring-2 focus:ring-brand/70 focus:outline-none"
            />
          </form>
        }
      />
      <Card className="overflow-hidden">
        {isPending ? (
          <div className="space-y-2 p-4">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : data?.items.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-wash text-xs text-muted">
                <tr>
                  <th className="px-4 py-3 text-start font-medium">الزبون</th>
                  <th className="px-4 py-3 text-start font-medium">الهاتف</th>
                  <th className="px-4 py-3 text-start font-medium">الرصيد</th>
                  <th className="px-4 py-3 text-start font-medium">الطلبات</th>
                  <th className="px-4 py-3 text-start font-medium">التسجيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.items.map((c) => (
                  <tr key={c.id} className="relative hover:bg-wash/60">
                    <td className="px-4 py-3">
                      <Link to={`/customers/${c.id}`} className="font-medium after:absolute after:inset-0">
                        {c.name}
                      </Link>
                      {!c.isActive && (
                        <Badge tone="danger" className="ms-2">
                          موقوف
                        </Badge>
                      )}
                    </td>
                    <td className="ltr px-4 py-3 text-end text-muted">{formatLibyanPhone(c.phone)}</td>
                    <td className="px-4 py-3">
                      <Money value={c.balance} />
                    </td>
                    <td className="px-4 py-3">{c.requestCount}</td>
                    <td className="px-4 py-3 text-muted">{formatRelative(c.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={<Users className="size-5" />} title="لا يوجد زبائن" text={q ? `لا نتائج للبحث «${q}».` : undefined} />
        )}
      </Card>
      {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onChange={(p) => setParams({ q, page: String(p) })} />}
    </div>
  )
}

export function CustomerDetail() {
  const { id = '' } = useParams()
  const { data: c, isPending, error } = useQuery({ queryKey: ['customer', id], queryFn: () => api.get<AdminCustomerDetailDto>(`/admin/customers/${id}`) })
  if (isPending) return <PageLoader />
  if (error || !c) return <EmptyState title="تعذر فتح الزبون" text={errorMessage(error)} />

  return (
    <div className="space-y-5">
      <Link to="/customers" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowRight className="size-4" />
        الزبائن
      </Link>
      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-4">
          <span className="grid size-14 place-items-center rounded-full bg-brand text-xl font-bold">{c.name.charAt(0)}</span>
          <div>
            <p className="flex items-center gap-2 text-lg font-semibold">
              {c.name}
              {!c.isActive && <Badge tone="danger">موقوف</Badge>}
            </p>
            <p className="flex flex-wrap items-center gap-x-1 text-sm text-muted">
              <span className="ltr whitespace-nowrap">{formatLibyanPhone(c.phone)}</span>
              <CopyButton value={c.phone} />
              <span className="whitespace-nowrap">زبون منذ {formatDate(c.createdAt)}</span>
            </p>
          </div>
        </div>
        <div className="sm:text-end">
          <p className="text-sm text-muted">الرصيد</p>
          <p className="text-2xl font-bold">
            <Money value={c.balance} />
          </p>
        </div>
      </Card>

      <div className="flex flex-wrap gap-2">
        <WalletAdjust c={c} />
        <ResetPassword c={c} />
        <ToggleActive c={c} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title={`الطلبات (${c.requestCount})`} />
          {c.requests.length ? (
            <ul className="divide-y divide-line">
              {c.requests.map((r) => (
                <li key={r.id}>
                  <Link to={`/requests/${r.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-wash/60">
                    <span className="ltr font-semibold">{requestNo(r.number)}</span>
                    <StatusBadge status={r.status} mode={r.shippingMode} />
                    <span className="flex-1 text-end">{r.totalLyd ? <Money value={r.totalLyd} /> : '—'}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="لا توجد طلبات" />
          )}
        </Card>
        <Card>
          <CardHeader title="حركات المحفظة" />
          {c.transactions.length ? (
            <ul className="divide-y divide-line">
              {c.transactions.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {WALLET_TX_LABELS[t.type]}
                      {' '}
                      {t.requestNumber && <span className="ltr text-muted">{requestNo(t.requestNumber)}</span>}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {formatDateTime(t.createdAt)}
                      {t.note && ` · ${t.note}`}
                    </p>
                  </div>
                  <div className="text-end">
                    <Money value={t.amount} signed />
                    <p className="text-xs text-subtle">
                      <Money value={t.balanceAfter} />
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="لا توجد حركات" />
          )}
        </Card>
      </div>
    </div>
  )
}

function WalletAdjust({ c }: { c: AdminCustomerDetailDto }) {
  const [open, setOpen] = useState(false)
  const [direction, setDirection] = useState<'credit' | 'debit'>('credit')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const valid = /^\d+(\.\d{1,2})?$/.test(amount) && Number(amount) > 0
  const after = valid ? new Decimal(c.balance).plus(direction === 'credit' ? amount : `-${amount}`) : null
  const adjust = useAction(() => api.post(`/admin/customers/${c.id}/wallet-adjust`, { amountLyd: direction === 'credit' ? amount : `-${amount}`, note }), {
    success: 'تم تعديل الرصيد',
    invalidate: [['customer', c.id], ['customers']],
    onSuccess: () => (setOpen(false), setAmount(''), setNote('')),
  })
  return (
    <>
      <Button variant="dark" icon={<Wallet className="size-4" />} onClick={() => setOpen(true)}>
        تعديل الرصيد
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="تعديل رصيد المحفظة"
        footer={
          <Button loading={adjust.isPending} disabled={!after || after.isNegative() || note.trim().length < 3} onClick={() => adjust.mutate()}>
            تأكيد
          </Button>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-muted">
            للحالات الاستثنائية فقط (دفع نقدي في المكتب، تعويض...). شحن المحفظة العادي يتم من صفحة «شحن المحافظ».
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(['credit', 'debit'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDirection(d)}
                className={cn('h-11 rounded-xl border text-sm font-semibold', direction === d ? 'border-ink bg-ink text-white' : 'border-line hover:bg-wash')}
              >
                {d === 'credit' ? 'إضافة رصيد' : 'خصم رصيد'}
              </button>
            ))}
          </div>
          <Input label="المبلغ" inputMode="decimal" dir="ltr" suffix="د.ل" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
          <Input label="السبب" value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: دفع نقدي في المكتب" />
          {after && (
            <p className={cn('text-sm', after.isNegative() ? 'text-danger' : 'text-muted')} role="status">
              {after.isNegative() ? (
                <>
                  رصيد الزبون <Money value={c.balance} /> فقط، لا يكفي لهذا الخصم.
                </>
              ) : (
                <>
                  الرصيد بعد التعديل: <Money value={after.toFixed(2)} className="font-bold text-ink" />
                </>
              )}
            </p>
          )}
        </div>
      </Dialog>
    </>
  )
}

function ResetPassword({ c }: { c: AdminCustomerDetailDto }) {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const generate = () => setPassword(Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36)).join('').slice(0, 10))
  const reset = useAction(() => api.post(`/admin/customers/${c.id}/reset-password`, { password }), { success: 'تم تعيين كلمة المرور الجديدة', invalidate: [], onSuccess: () => setOpen(false) })
  return (
    <>
      <Button
        variant="outline"
        icon={<KeyRound className="size-4" />}
        onClick={() => {
          generate()
          setOpen(true)
        }}
      >
        كلمة مرور جديدة
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="تعيين كلمة مرور جديدة"
        footer={
          <Button loading={reset.isPending} disabled={password.length < 8} onClick={() => reset.mutate()}>
            حفظ
          </Button>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-muted">بعد الحفظ يُسجَّل خروج الزبون من كل أجهزته. أرسل له كلمة المرور الجديدة بنفسك.</p>
          <div className="flex items-end gap-2">
            <Input label="كلمة المرور" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} wrapperClassName="flex-1" />
            <CopyButton value={password} />
          </div>
        </div>
      </Dialog>
    </>
  )
}

function ToggleActive({ c }: { c: AdminCustomerDetailDto }) {
  const [open, setOpen] = useState(false)
  const toggle = useAction(() => api.post(`/admin/customers/${c.id}/active`, { isActive: !c.isActive }), {
    success: c.isActive ? 'تم إيقاف الحساب' : 'تم تفعيل الحساب',
    invalidate: [['customer', c.id], ['customers']],
    onSuccess: () => setOpen(false),
  })
  if (!c.isActive)
    return (
      <Button variant="outline" icon={<UserCheck className="size-4" />} loading={toggle.isPending} onClick={() => toggle.mutate()}>
        تفعيل الحساب
      </Button>
    )
  return (
    <>
      <Button variant="danger" icon={<UserX className="size-4" />} onClick={() => setOpen(true)}>
        إيقاف الحساب
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={`إيقاف حساب ${c.name}؟`}
        footer={
          <Button variant="danger" loading={toggle.isPending} onClick={() => toggle.mutate()}>
            إيقاف الحساب
          </Button>
        }
      >
        <p className="text-sm text-muted">يُسجَّل خروج الزبون من كل أجهزته ولا يستطيع الدخول حتى تعيد تفعيله. طلباته ورصيده تبقى كما هي.</p>
      </Dialog>
    </>
  )
}
