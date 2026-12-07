import { useState } from 'react'
import { Link } from 'react-router'
import { Package, Plus } from 'lucide-react'
import { buttonClasses, Card, EmptyState, PageHeader, Pagination, Skeleton, Tabs } from '@flash/ui'
import { ACTION_STATUSES, ACTIVE_STATUSES, DONE_STATUSES, useRequests } from '../api'
import { RequestCard } from '../components'

const FILTERS = [
  { value: '', label: 'الكل' },
  { value: ACTION_STATUSES, label: 'يحتاج إجراء' },
  { value: ACTIVE_STATUSES, label: 'جارية' },
  { value: DONE_STATUSES, label: 'منتهية' },
]

export function Requests() {
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const { data, isPending } = useRequests(filter, page)

  return (
    <div>
      <PageHeader
        title="طلباتي"
        action={
          <Link to="/new" className={buttonClasses({ size: 'sm' })}>
            <Plus className="size-4" />
            طلب جديد
          </Link>
        }
      />
      <Tabs
        value={filter}
        onChange={(v) => {
          setFilter(v)
          setPage(1)
        }}
        items={FILTERS}
      />
      <div className="mt-4 space-y-2">
        {isPending ? (
          [1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)
        ) : data?.items.length ? (
          data.items.map((r) => <RequestCard key={r.id} request={r} />)
        ) : (
          <Card>
            <EmptyState icon={<Package className="size-5" />} title="لا توجد طلبات هنا" text={filter ? 'جرّب تصنيفاً آخر.' : 'ابدأ بلصق رابط أول منتج.'} />
          </Card>
        )}
      </div>
      {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
    </div>
  )
}
