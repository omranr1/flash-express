import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowLeft, ClipboardPaste, Link2, PackageCheck, Plane, WalletMinimal } from 'lucide-react'
import { parseProductLink } from '@flash/shared'
import { buttonClasses, Card, EmptyState, Money, Skeleton } from '@flash/ui'
import { ACTION_STATUSES, useMe, useRequests, useWallet } from '../api'
import { isExpired, RequestCard } from '../components'

export function Home() {
  const { data: me } = useMe()
  const { data: wallet } = useWallet()
  const actions = useRequests(ACTION_STATUSES)
  const recent = useRequests('')
  const needsAction = actions.data?.items.filter((r) => !isExpired(r)) ?? []
  const firstName = me?.name.split(' ')[0]

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-2xl font-bold">أهلاً {firstName} 👋</h1>
        <p className="mt-1 text-muted">ماذا تريد أن نشتري لك اليوم؟</p>
      </section>

      <PasteLink />

      <section className="grid gap-3 sm:grid-cols-2">
        <Card className="flex items-center justify-between gap-4 bg-ink p-5 text-white">
          <div>
            <p className="text-sm text-white/60">رصيد المحفظة</p>
            <p className="mt-1 text-2xl font-bold">{wallet ? <Money value={wallet.balance} /> : <Skeleton className="h-8 w-28 bg-white/10" />}</p>
          </div>
          <Link to="/wallet/top-up" className={buttonClasses({ size: 'sm' })}>
            <WalletMinimal className="size-4" />
            شحن
          </Link>
        </Card>
        <Card className="flex items-center gap-4 p-5">
          <div className="grid size-11 place-items-center rounded-xl bg-brand-soft text-brand-ink">
            <PackageCheck className="size-5" />
          </div>
          <div>
            <p className="text-sm text-muted">طلبات تحتاج إجراء</p>
            <p className="text-2xl font-bold">{actions.data ? needsAction.length : '—'}</p>
          </div>
        </Card>
      </section>

      {needsAction.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold">يحتاج إجراء منك</h2>
          <div className="space-y-2">
            {needsAction.map((r) => (
              <RequestCard key={r.id} request={r} />
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">آخر الطلبات</h2>
          {!!recent.data?.total && (
            <Link to="/requests" className="text-sm font-medium text-muted hover:text-ink">
              عرض الكل
            </Link>
          )}
        </div>
        {recent.isPending ? (
          <div className="space-y-2">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : recent.data?.items.length ? (
          <div className="space-y-2">
            {recent.data.items.slice(0, 5).map((r) => (
              <RequestCard key={r.id} request={r} />
            ))}
          </div>
        ) : (
          <HowItWorks />
        )}
      </section>
    </div>
  )
}

/** Paste a link right from the home screen; it opens the new-request form pre-filled. */
function PasteLink() {
  const navigate = useNavigate()
  const [value, setValue] = useState('')
  const [error, setError] = useState('')

  const go = (text: string) => {
    const parsed = parseProductLink(text)
    if (!parsed.ok) return setError(parsed.error)
    navigate(`/new?link=${encodeURIComponent(parsed.url)}`)
  }
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    go(value)
  }
  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText()
      setValue(text)
      go(text)
    } catch {
      setError('اسمح بالوصول للحافظة أو الصق الرابط يدوياً')
    }
  }

  return (
    <form onSubmit={onSubmit} className="rounded-card bg-brand p-5">
      <label htmlFor="home-link" className="flex items-center gap-2 font-semibold">
        <Link2 className="size-5" />
        الصق رابط منتج من Taobao أو 1688
      </label>
      <div className="mt-3 flex gap-2">
        <input
          id="home-link"
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            setError('')
          }}
          placeholder="https://detail.1688.com/offer/..."
          dir="ltr"
          className="h-12 min-w-0 flex-1 rounded-xl border-0 bg-canvas px-4 text-[15px] placeholder:text-subtle focus:ring-2 focus:ring-ink focus:outline-none"
        />
        {value ? (
          <button type="submit" className="grid size-12 shrink-0 place-items-center rounded-xl bg-ink text-white" aria-label="متابعة">
            <ArrowLeft className="size-5" />
          </button>
        ) : (
          <button type="button" onClick={pasteFromClipboard} className="flex h-12 shrink-0 items-center gap-1.5 rounded-xl bg-ink px-4 text-sm font-semibold text-white">
            <ClipboardPaste className="size-4" />
            لصق
          </button>
        )}
      </div>
      {error && <p className="mt-2 text-sm font-medium text-danger">{error}</p>}
    </form>
  )
}

function HowItWorks() {
  const steps = [
    { icon: Link2, title: 'الصق الرابط', text: 'من Taobao أو 1688، واختر اللون والمقاس والكمية.' },
    { icon: WalletMinimal, title: 'ادفع بالدينار', text: 'نرسل لك السعر النهائي، وتدفع من محفظتك.' },
    { icon: Plane, title: 'نشتري ونشحن', text: 'تابع طلبك خطوة بخطوة حتى يصل ليبيا.' },
  ]
  return (
    <Card>
      <EmptyState title="لا توجد طلبات بعد" text="هكذا تعمل الخدمة:" />
      <ol className="grid gap-4 px-5 pb-6 sm:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.title} className="rounded-xl bg-wash p-4">
            <div className="flex items-center gap-2">
              <span className="grid size-7 place-items-center rounded-full bg-ink text-xs font-bold text-brand">{i + 1}</span>
              <s.icon className="size-4 text-ink-2" />
            </div>
            <p className="mt-3 font-semibold">{s.title}</p>
            <p className="mt-1 text-sm text-muted">{s.text}</p>
          </li>
        ))}
      </ol>
    </Card>
  )
}
