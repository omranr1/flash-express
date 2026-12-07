import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Package, Search } from 'lucide-react'
import { formatLibyanPhone, PRODUCT_SOURCE_LABELS, type AdminRequestSummaryDto, type Paginated } from '@flash/shared'
import { Card, EmptyState, formatRelative, Money, PageHeader, Pagination, requestNo, Skeleton, StatusBadge, Tabs } from '@flash/ui'
import { api, useDashboard } from '../api'

export const REQUEST_TABS = [
  { value: 'PENDING_QUOTE', label: 'يحتاج تسعير' },
  { value: 'QUOTED', label: 'بانتظار الدفع' },
  { value: 'PAID', label: 'للشراء' },
  { value: 'PURCHASED,SELLER_SHIPPED,AT_CHINA_WAREHOUSE', label: 'عند البائع / الصين' },
  { value: 'AWAITING_SHIPPING_PAYMENT', label: 'بانتظار دفع الشحن' },
  { value: 'SHIPPING_PAID,IN_TRANSIT', label: 'في الطريق' },
  { value: 'ARRIVED_LIBYA', label: 'وصل ليبيا' },
  { value: 'DELIVERED', label: 'مكتمل' },
  { value: 'CANCELLED', label: 'ملغي' },
  { value: '', label: 'الكل' },
]

export function Requests() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? 'PENDING_QUOTE'
  const q = params.get('q') ?? ''
  const page = Number(params.get('page') ?? 1)
  const [search, setSearch] = useState(q)
  const { data: d } = useDashboard()

  const counts: Record<string, number | undefined> = {
    PENDING_QUOTE: d?.pendingQuotes,
    QUOTED: d?.awaitingPayment,
    PAID: d?.toPurchase,
    'PURCHASED,SELLER_SHIPPED,AT_CHINA_WAREHOUSE': d?.inChina,
    AWAITING_SHIPPING_PAYMENT: d?.awaitingShippingPayment,
    'SHIPPING_PAID,IN_TRANSIT': d?.inTransit,
    ARRIVED_LIBYA: d?.readyForPickup,
  }

  const { data, isPending } = useQuery({
    queryKey: ['requests', status, q, page],
    queryFn: () => api.get<Paginated<AdminRequestSummaryDto>>(`/admin/requests?${new URLSearchParams({ status, q, page: String(page) })}`),
    refetchInterval: 30_000,
  })

  const set = (next: Record<string, string>) => setParams({ status, q, ...next }, { replace: true })
  const onSearch = (e: FormEvent) => {
    e.preventDefault()
    set({ q: search.trim(), page: '1', status: search.trim() ? '' : status })
  }

  return (
    <div>
      <PageHeader
        title="الطلبات"
        action={
          <form onSubmit={onSearch} className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="رقم الطلب، اسم أو هاتف الزبون"
              className="h-10 w-full rounded-xl border border-line-strong ps-9 pe-3 text-sm focus:border-ink focus:ring-2 focus:ring-brand/70 focus:outline-none"
            />
          </form>
        }
      />
      <Tabs value={status} onChange={(v) => set({ status: v, page: '1' })} items={REQUEST_TABS.map((t) => ({ ...t, count: counts[t.value] }))} />

      <Card className="mt-4 overflow-hidden">
        {isPending ? (
          <div className="space-y-2 p-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : data?.items.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-wash text-start text-xs text-muted">
                <tr>
                  <th className="px-4 py-3 text-start font-medium">الطلب</th>
                  <th className="px-4 py-3 text-start font-medium">الزبون</th>
                  <th className="px-4 py-3 text-start font-medium">المنتجات</th>
                  <th className="px-4 py-3 text-start font-medium">الحالة</th>
                  <th className="px-4 py-3 text-start font-medium">المبلغ</th>
                  <th className="px-4 py-3 text-start font-medium">آخر تحديث</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.items.map((r) => (
                  <tr key={r.id} className="group relative hover:bg-wash/60">
                    <td className="px-4 py-3">
                      <Link to={`/requests/${r.id}`} className="ltr font-semibold after:absolute after:inset-0">
                        {requestNo(r.number)}
                      </Link>
                      <p className="text-xs text-muted">{r.shippingMode === 'FLASH' ? 'شحن فلاش' : 'وكيل خاص'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{r.customer.name}</p>
                      <p className="ltr text-xs text-muted">{formatLibyanPhone(r.customer.phone)}</p>
                    </td>
                    <td className="max-w-56 px-4 py-3">
                      <p className="truncate">{r.firstItemTitle ?? PRODUCT_SOURCE_LABELS[r.firstItemSource]}</p>
                      <p className="text-xs text-muted">{r.itemCount} منتج</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status} mode={r.shippingMode} expired={r.status === 'QUOTED' && !!r.quoteExpiresAt && new Date(r.quoteExpiresAt) < new Date()} />
                    </td>
                    <td className="px-4 py-3">{r.totalLyd ? <Money value={r.totalLyd} /> : <span className="text-subtle">—</span>}</td>
                    <td className="px-4 py-3 text-muted">{formatRelative(r.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={<Package className="size-5" />} title="لا توجد طلبات هنا" text={q ? `لا نتائج للبحث «${q}».` : 'ستظهر هنا عندما تصل.'} />
        )}
      </Card>
      {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onChange={(p) => set({ page: String(p) })} />}
    </div>
  )
}
