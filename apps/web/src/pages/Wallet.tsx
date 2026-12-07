import { useState } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowUpRight, Plus, ReceiptText } from 'lucide-react'
import { WALLET_TX_LABELS, type TopUpDto } from '@flash/shared'
import { buttonClasses, Card, CardHeader, EmptyState, formatDateTime, Money, PageHeader, Pagination, Skeleton, TopUpBadge, requestNo } from '@flash/ui'
import { api, keys, useWallet } from '../api'

export function Wallet() {
  const [page, setPage] = useState(1)
  const { data: wallet, isPending } = useWallet(page)
  const topUps = useQuery({ queryKey: keys.topUps, queryFn: () => api.get<TopUpDto[]>('/wallet/top-ups') })
  const openTopUps = topUps.data?.filter((t) => t.status !== 'APPROVED').slice(0, 5) ?? []

  return (
    <div className="space-y-6">
      <PageHeader title="المحفظة" />

      <Card className="flex flex-wrap items-end justify-between gap-4 bg-ink p-6 text-white">
        <div>
          <p className="text-sm text-white/60">الرصيد المتاح</p>
          <p className="mt-1 text-4xl font-bold">{wallet ? <Money value={wallet.balance} /> : <Skeleton className="h-10 w-40 bg-white/10" />}</p>
        </div>
        <Link to="/wallet/top-up" className={buttonClasses()}>
          <Plus className="size-4" />
          شحن المحفظة
        </Link>
      </Card>

      {openTopUps.length > 0 && (
        <Card>
          <CardHeader title="طلبات الشحن" />
          <ul className="divide-y divide-line">
            {openTopUps.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm">
                <div>
                  <p className="font-medium">
                    <Money value={t.amount} /> · {t.methodName}
                  </p>
                  <p className="text-xs text-muted">{formatDateTime(t.createdAt)}</p>
                  {t.rejectReason && <p className="mt-1 text-xs text-danger">سبب الرفض: {t.rejectReason}</p>}
                </div>
                <TopUpBadge status={t.status} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeader title="الحركات" />
        {isPending ? (
          <div className="space-y-2 p-5">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : wallet?.transactions.items.length ? (
          <ul className="divide-y divide-line">
            {wallet.transactions.items.map((t) => {
              const credit = Number(t.amount) > 0
              return (
                <li key={t.id} className="flex items-center gap-3 px-5 py-3.5">
                  <span className={`grid size-9 shrink-0 place-items-center rounded-full ${credit ? 'bg-success-soft text-success' : 'bg-wash text-ink-2'}`}>
                    {credit ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                  </span>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">
                      {WALLET_TX_LABELS[t.type]}{' '}
                      {t.requestId && t.requestNumber && (
                        <Link to={`/requests/${t.requestId}`} className="ltr text-muted underline underline-offset-2">
                          {requestNo(t.requestNumber)}
                        </Link>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {formatDateTime(t.createdAt)}
                      {t.note && !t.requestId && ` · ${t.note}`}
                    </p>
                  </div>
                  <div className="text-end">
                    <Money value={t.amount} signed />
                    <p className="text-xs text-subtle">
                      الرصيد <Money value={t.balanceAfter} />
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <EmptyState icon={<ReceiptText className="size-5" />} title="لا توجد حركات بعد" text="اشحن محفظتك لتتمكن من دفع طلباتك." />
        )}
        {wallet && (
          <div className="px-5 pb-4">
            <Pagination page={wallet.transactions.page} pageSize={wallet.transactions.pageSize} total={wallet.transactions.total} onChange={setPage} />
          </div>
        )}
      </Card>
    </div>
  )
}
