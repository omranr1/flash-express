import { Link } from 'react-router'
import { AlertTriangle, ArrowLeft } from 'lucide-react'
import { Alert, Card, cn, formatRelative, Money, PageHeader, Skeleton } from '@flash/ui'
import { useDashboard, useSettings } from '../api'

const STALE_RATES_MS = 24 * 60 * 60 * 1000

export function Dashboard() {
  const { data: d } = useDashboard()
  const { data: settings } = useSettings()
  const ratesStale = settings && Date.now() - new Date(settings.updatedAt).getTime() > STALE_RATES_MS

  const tasks = [
    { label: 'يحتاج تسعير', value: d?.pendingQuotes, to: '/requests?status=PENDING_QUOTE', urgent: true },
    { label: 'شحن محافظ للمراجعة', value: d?.pendingTopUps, to: '/top-ups', urgent: true },
    { label: 'مدفوع — جاهز للشراء', value: d?.toPurchase, to: '/requests?status=PAID', urgent: true },
    { label: 'بانتظار دفع الزبون', value: d?.awaitingPayment, to: '/requests?status=QUOTED', sub: d?.expiredQuotes ? `و${d.expiredQuotes} بسعر منتهي` : undefined },
    { label: 'عند البائع / مخزن الصين', value: d?.inChina, to: '/requests?status=PURCHASED,SELLER_SHIPPED,AT_CHINA_WAREHOUSE' },
    { label: 'بانتظار دفع الشحن', value: d?.awaitingShippingPayment, to: '/requests?status=AWAITING_SHIPPING_PAYMENT' },
    { label: 'في الطريق إلى ليبيا', value: d?.inTransit, to: '/requests?status=SHIPPING_PAID,IN_TRANSIT' },
    { label: 'وصل ليبيا — للتسليم', value: d?.readyForPickup, to: '/requests?status=ARRIVED_LIBYA' },
  ]

  return (
    <div className="space-y-8">
      <PageHeader title="الرئيسية" description="ما يحتاج انتباهك الآن." />

      {ratesStale && (
        <Alert tone="warning">
          آخر تحديث لأسعار الصرف كان {formatRelative(settings!.updatedAt)}.{' '}
          <Link to="/settings" className="font-semibold underline underline-offset-4">
            حدّثها الآن
          </Link>{' '}
          قبل تسعير طلبات جديدة.
        </Alert>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tasks.map((t: { label: string; value?: number; to: string; urgent?: boolean; sub?: string }) => {
          const hot = t.urgent && !!t.value
          return (
            <Link
              key={t.label}
              to={t.to}
              className={cn(
                'group rounded-card border p-4 transition-colors',
                hot ? 'border-ink bg-brand hover:bg-brand-hover' : 'border-line bg-canvas hover:border-line-strong',
              )}
            >
              <p className={cn('text-sm', hot ? 'text-ink' : 'text-muted')}>{t.label}</p>
              <div className="mt-2 flex items-end justify-between">
                {d ? <span className="text-3xl font-bold">{t.value}</span> : <Skeleton className="h-9 w-10" />}
                <ArrowLeft className="size-4 opacity-40 transition-opacity group-hover:opacity-100" />
              </div>
              {t.sub && <p className="mt-1 text-xs text-muted">{t.sub}</p>}
            </Link>
          )
        })}
      </section>

      <section className="grid gap-3 sm:grid-cols-3">
        <Stat label="مدفوعات هذا الشهر" hint="طلبات + شحن − استرجاع">
          {d ? <Money value={d.revenueThisMonthLyd} /> : null}
        </Stat>
        <Stat label="أرصدة الزبائن" hint="مبالغ في محافظ الزبائن">
          {d ? <Money value={d.walletsTotal} /> : null}
        </Stat>
        <Stat label="الزبائن" hint="حسابات مسجلة">
          {d?.customers}
        </Stat>
      </section>

      {settings && (
        <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <span>
              <span className="text-muted">اليوان: </span>
              <b className="ltr">{Number(settings.cnyToLyd)}</b> د.ل
            </span>
            <span>
              <span className="text-muted">الدولار: </span>
              <b className="ltr">{Number(settings.usdToLyd)}</b> د.ل
            </span>
            <span>
              <span className="text-muted">نسبة الربح: </span>
              <b>{Number(settings.marginPercent)}%</b>
            </span>
          </div>
          <Link to="/settings" className="flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
            {ratesStale && <AlertTriangle className="size-4 text-warning" />}
            تعديل
          </Link>
        </Card>
      )}
    </div>
  )
}

function Stat({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <Card className="p-5">
      <p className="text-sm text-muted">{label}</p>
      <div className="mt-1 text-2xl font-bold">{children ?? <Skeleton className="h-8 w-24" />}</div>
      <p className="mt-1 text-xs text-subtle">{hint}</p>
    </Card>
  )
}
