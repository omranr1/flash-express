import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { Banknote, CreditCard, LayoutDashboard, LogOut, Menu, Package, Settings, Truck, Users, X } from 'lucide-react'
import { adminLoginSchema, type UserDto } from '@flash/shared'
import { Alert, Button, buttonClasses, cn, EmptyState, errorMessage, Input, Logo, PageLoader, safeNext } from '@flash/ui'
import { api, queryClient, useDashboard, useMe } from './api'

export function AdminLayout() {
  const { data: me, isPending } = useMe()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [location.pathname])

  if (isPending) return <PageLoader />
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <aside
        className={cn(
          'fixed inset-y-0 start-0 z-40 flex w-64 flex-col border-e border-line bg-canvas transition-transform lg:sticky lg:top-0 lg:h-dvh lg:w-auto lg:translate-x-0',
          open ? 'translate-x-0' : 'translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between px-5">
          <Link to="/">
            <Logo />
          </Link>
          <button type="button" className="grid size-9 place-items-center rounded-lg hover:bg-wash lg:hidden" onClick={() => setOpen(false)} aria-label="إغلاق القائمة">
            <X className="size-5" />
          </button>
        </div>
        <Sidebar />
        <div className="border-t border-line p-3">
          <p className="truncate px-3 pb-2 text-sm font-medium">{me.name}</p>
          <button
            type="button"
            onClick={async () => {
              await api.post('/admin/auth/logout').catch(() => undefined)
              queryClient.clear()
              queryClient.setQueryData(['me'], null)
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted hover:bg-wash hover:text-danger"
          >
            <LogOut className="size-4" />
            تسجيل الخروج
          </button>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-ink/40 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-canvas/90 px-4 backdrop-blur lg:hidden">
          <button type="button" onClick={() => setOpen(true)} className="grid size-10 place-items-center rounded-lg hover:bg-wash" aria-label="فتح القائمة">
            <Menu className="size-5" />
          </button>
          <Logo compact />
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 py-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

function Sidebar() {
  const { data: d } = useDashboard()
  const items = [
    { to: '/', label: 'الرئيسية', icon: LayoutDashboard, end: true },
    { to: '/requests', label: 'الطلبات', icon: Package, badge: d?.pendingQuotes },
    { to: '/top-ups', label: 'شحن المحافظ', icon: Banknote, badge: d?.pendingTopUps },
    { to: '/customers', label: 'الزبائن', icon: Users },
    { to: '/shipping', label: 'شركات الشحن', icon: Truck },
    { to: '/payment-methods', label: 'طرق الدفع', icon: CreditCard },
    { to: '/settings', label: 'الإعدادات والتسعير', icon: Settings },
  ]
  return (
    <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2" aria-label="القائمة">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            cn('flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] font-medium transition-colors', isActive ? 'bg-ink text-white' : 'text-ink-2 hover:bg-wash')
          }
        >
          {({ isActive }) => (
            <>
              <item.icon className={cn('size-[18px]', isActive && 'text-brand')} />
              <span className="flex-1">{item.label}</span>
              {!!item.badge && <span className="min-w-6 rounded-full bg-brand px-1.5 text-center text-xs font-bold text-ink">{item.badge}</span>}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

export function LoginPage() {
  const { data: me, isPending } = useMe()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (isPending) return <PageLoader />
  if (me) return <Navigate to={safeNext(location.search)} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = adminLoginSchema.safeParse({ username, password })
    if (!parsed.success) return setError(parsed.error.issues[0]!.message)
    setBusy(true)
    setError('')
    try {
      queryClient.setQueryData(['me'], await api.post<UserDto>('/admin/auth/login', { username, password }))
      navigate(safeNext(location.search), { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-wash px-4">
      <form onSubmit={submit} noValidate className="w-full max-w-sm space-y-5 rounded-2xl border border-line bg-canvas p-7 shadow-card">
        <Logo />
        <div>
          <h1 className="text-xl font-bold">لوحة تحكم فلاش</h1>
          <p className="mt-1 text-sm text-muted">للموظفين المصرّح لهم فقط.</p>
        </div>
        {error && <Alert>{error}</Alert>}
        <Input label="اسم المستخدم أو رقم الهاتف" dir="ltr" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
        <Input label="كلمة المرور" type="password" dir="ltr" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <Button type="submit" block size="lg" loading={busy}>
          دخول
        </Button>
      </form>
    </div>
  )
}

export function NotFound() {
  return (
    <EmptyState
      title="الصفحة غير موجودة"
      action={
        <Link to="/" className={buttonClasses({ variant: 'outline' })}>
          الرئيسية
        </Link>
      }
    />
  )
}
