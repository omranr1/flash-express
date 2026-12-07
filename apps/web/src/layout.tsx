import { useEffect } from 'react'
import { Link, Navigate, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { House, Package, Plus, UserRound, WalletMinimal } from 'lucide-react'
import { buttonClasses, cn, EmptyState, Logo, Money, PageLoader, safeNext } from '@flash/ui'
import { useMe, useWallet } from './api'

const NAV = [
  { to: '/', label: 'الرئيسية', icon: House, end: true },
  { to: '/requests', label: 'طلباتي', icon: Package },
  { to: '/wallet', label: 'المحفظة', icon: WalletMinimal },
  { to: '/account', label: 'حسابي', icon: UserRound },
]

/** Signed-in area: header on top, tab bar at the bottom on phones. */
export function AppLayout() {
  const { data: me, isPending } = useMe()
  const location = useLocation()
  if (isPending) return <PageLoader />
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />

  return (
    <div className="min-h-dvh pb-24 md:pb-10">
      <Header />
      <main className="mx-auto w-full max-w-3xl px-4 pt-5 md:pt-8">
        <Outlet />
      </main>
      <TabBar />
      <ScrollRestoration />
    </div>
  )
}

function Header() {
  const { data: wallet } = useWallet()
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-4 px-4">
        <Link to="/" aria-label="الرئيسية">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="القائمة">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => cn('rounded-lg px-3 py-2 text-sm font-medium', isActive ? 'bg-wash text-ink' : 'text-muted hover:text-ink')}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link to="/wallet" className="rounded-full border border-line px-3 py-1.5 text-sm font-semibold hover:bg-wash" aria-label="رصيد المحفظة">
            {wallet ? <Money value={wallet.balance} /> : '—'}
          </Link>
          <div className="hidden md:block">
            <Link to="/new" className={buttonClasses({ size: 'sm' })}>
              <Plus className="size-4" />
              طلب جديد
            </Link>
          </div>
        </div>
      </div>
    </header>
  )
}

function TabBar() {
  const items = [NAV[0]!, NAV[1]!, null, NAV[2]!, NAV[3]!]
  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/95 backdrop-blur md:hidden" aria-label="القائمة">
      <div className="mx-auto grid max-w-md grid-cols-5 items-end px-2 pt-2">
        {items.map((item) =>
          item ? (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => cn('flex flex-col items-center gap-1 py-1 text-[11px] font-medium', isActive ? 'text-ink' : 'text-subtle')}
            >
              {({ isActive }) => (
                <>
                  <item.icon className="size-6" strokeWidth={isActive ? 2.25 : 1.75} />
                  {item.label}
                </>
              )}
            </NavLink>
          ) : (
            <Link key="new" to="/new" className="-mt-5 flex flex-col items-center gap-1 text-[11px] font-semibold" aria-label="طلب جديد">
              <span className="grid size-13 place-items-center rounded-2xl bg-brand text-ink shadow-pop ring-4 ring-canvas">
                <Plus className="size-6" strokeWidth={2.5} />
              </span>
              طلب جديد
            </Link>
          ),
        )}
      </div>
    </nav>
  )
}

/** Login / register: redirects away when already signed in. */
export function AuthLayout() {
  const { data: me, isPending } = useMe()
  const location = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])
  if (isPending) return <PageLoader />
  if (me) return <Navigate to={safeNext(location.search)} replace />
  return (
    <div className="grid min-h-dvh md:grid-cols-2">
      <div className="flex flex-col px-5 py-8">
        <Logo />
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">
            <Outlet />
          </div>
        </div>
      </div>
      <aside className="relative hidden overflow-hidden bg-ink p-12 text-white md:flex md:flex-col md:justify-end">
        <div className="absolute -top-24 -left-24 size-96 rounded-full bg-brand/15 blur-3xl" />
        <p className="text-sm font-semibold text-brand">اشتريلي من فلاش</p>
        <h2 className="mt-3 text-4xl leading-tight font-bold">
          من Taobao و 1688
          <br />
          إلى ليبيا، بالدينار.
        </h2>
        <ul className="mt-8 space-y-3 text-white/80">
          <li>• الصق الرابط واختر المقاس والكمية</li>
          <li>• نسعّر لك بالدينار ونشتري نيابةً عنك</li>
          <li>• تابع طلبك خطوة بخطوة حتى يوصلك</li>
        </ul>
      </aside>
    </div>
  )
}

export function NotFound() {
  return (
    <EmptyState
      title="الصفحة غير موجودة"
      text="ربما تغيّر الرابط أو حُذفت الصفحة."
      action={
        <Link to="/" className={buttonClasses({ variant: 'outline' })}>
          العودة للرئيسية
        </Link>
      }
    />
  )
}
