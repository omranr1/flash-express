import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronLeft, ChevronRight, Copy, X } from 'lucide-react'
import {
  formatLyd,
  OWN_AGENT_DELIVERED_LABEL,
  REQUEST_STATUS_META,
  TOP_UP_STATUS_META,
  type RequestStatus,
  type ShippingMode,
  type Tone,
  type TopUpStatus,
} from '@flash/shared'
import { cn } from '../lib'
import wordmarkUrl from '../assets/wordmark.png'

/* ------------------------------------------------------------------ */
/* Brand                                                              */
/* ------------------------------------------------------------------ */

/** The FLASH bolt-in-circle symbol, drawn as SVG so it stays crisp at any size. */
export function LogoSymbol({ className }: { className?: string }) {
  return (
    <svg viewBox="180 225 1600 1490" className={className} aria-hidden>
      <defs>
        <clipPath id="fx-circle">
          <ellipse cx="977" cy="966" rx="785" ry="730" />
        </clipPath>
      </defs>
      <ellipse cx="977" cy="966" rx="785" ry="730" fill="#cef70d" />
      <polygon clipPath="url(#fx-circle)" fill="#0b0b0b" points="195,945 1255,318 1110,980 1757,878 635,1625 468,1522 805,893" />
    </svg>
  )
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)} dir="ltr">
      <LogoSymbol className="size-8 shrink-0" />
      {!compact && <img src={wordmarkUrl} alt="FLASH" className="h-6 w-auto" />}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Surfaces                                                           */
/* ------------------------------------------------------------------ */

export function Card({ className, children, as: As = 'section' }: { className?: string; children: ReactNode; as?: 'section' | 'div' | 'article' }) {
  return <As className={cn('rounded-card border border-line bg-canvas shadow-card', className)}>{children}</As>
}

export function CardHeader({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 border-b border-line px-5 py-4', className)}>
      <div className="min-w-0">
        <h2 className="font-semibold">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  )
}

export function PageHeader({ title, description, action, back }: { title: ReactNode; description?: ReactNode; action?: ReactNode; back?: ReactNode }) {
  return (
    <header className="mb-6">
      {back}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          {description && <p className="mt-1 text-[15px] text-muted">{description}</p>}
        </div>
        {action}
      </div>
    </header>
  )
}

/** Label / value row used in summaries. */
export function Row({ label, children, strong, className }: { label: ReactNode; children: ReactNode; strong?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center justify-between gap-4 py-2 text-[15px]', strong && 'font-bold', className)}>
      <span className={strong ? 'text-ink' : 'text-muted'}>{label}</span>
      <span className="text-end">{children}</span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Badges                                                             */
/* ------------------------------------------------------------------ */

const toneClass: Record<Tone, string> = {
  neutral: 'bg-wash text-ink-2 ring-line',
  info: 'bg-info-soft text-info ring-info/15',
  warning: 'bg-warning-soft text-warning ring-warning/20',
  success: 'bg-success-soft text-success ring-success/15',
  danger: 'bg-danger-soft text-danger ring-danger/15',
  brand: 'bg-brand text-ink ring-ink/10',
}

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset', toneClass[tone], className)}>
      {children}
    </span>
  )
}

export function StatusBadge({ status, mode, expired }: { status: RequestStatus; mode?: ShippingMode; expired?: boolean }) {
  if (status === 'QUOTED' && expired) return <Badge tone="neutral">انتهت صلاحية السعر</Badge>
  const meta = REQUEST_STATUS_META[status]
  const label = status === 'DELIVERED' && mode === 'OWN_AGENT' ? OWN_AGENT_DELIVERED_LABEL : meta.label
  return <Badge tone={meta.tone}>{label}</Badge>
}

export function TopUpBadge({ status }: { status: TopUpStatus }) {
  const meta = TOP_UP_STATUS_META[status]
  return <Badge tone={meta.tone}>{meta.label}</Badge>
}

/* ------------------------------------------------------------------ */
/* Money                                                              */
/* ------------------------------------------------------------------ */

/** LYD amount. `signed` shows + / − with colour (wallet history). */
export function Money({ value, signed, className }: { value: string; signed?: boolean; className?: string }) {
  const n = Number(value)
  const sign = signed ? (n > 0 ? '+' : '−') : ''
  // Only the digits (and their sign) are left-to-right; the currency follows them in reading order.
  return (
    <span className={cn('inline-block whitespace-nowrap tabular-nums', signed && 'font-semibold', signed && (n > 0 ? 'text-success' : 'text-ink'), className)}>
      <span className="ltr">
        {sign}
        {formatLyd(signed ? Math.abs(n) : value, false)}
      </span>{' '}
      د.ل
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Interaction helpers                                                */
/* ------------------------------------------------------------------ */

export function CopyButton({ value, label = 'نسخ' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(value)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }}
      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-ink-2 hover:bg-wash"
      aria-label={`${label}: ${value}`}
    >
      {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
      {copied ? 'تم النسخ' : label}
    </button>
  )
}

/** Accessible modal built on the native <dialog> element. */
export function Dialog({ open, onClose, title, children, footer, size = 'md' }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'md' | 'lg' }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cn(
        'm-auto max-h-[90dvh] w-[calc(100%-2rem)] overflow-hidden rounded-2xl bg-canvas p-0 text-ink shadow-pop',
        size === 'md' ? 'max-w-md' : 'max-w-2xl',
      )}
    >
      {open && (
        <div className="flex max-h-[90dvh] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <h2 className="text-lg font-semibold">{title}</h2>
            <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-wash" aria-label="إغلاق">
              <X className="size-5" />
            </button>
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-wash/60 px-5 py-3">{footer}</div>}
        </div>
      )}
    </dialog>
  )
}

export function Pagination({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (pages <= 1) return null
  return (
    <nav className="flex items-center justify-between gap-3 px-1 pt-4 text-sm" aria-label="الصفحات">
      <span className="text-muted">
        صفحة {page} من {pages} · {total} نتيجة
      </span>
      <div className="flex gap-1">
        <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)} className="grid size-9 place-items-center rounded-lg border border-line hover:bg-wash disabled:opacity-40" aria-label="السابق">
          <ChevronRight className="size-4" />
        </button>
        <button type="button" disabled={page >= pages} onClick={() => onChange(page + 1)} className="grid size-9 place-items-center rounded-lg border border-line hover:bg-wash disabled:opacity-40" aria-label="التالي">
          <ChevronLeft className="size-4" />
        </button>
      </div>
    </nav>
  )
}

/** Segmented tabs (filters). */
export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (value: T) => void; items: { value: T; label: string; count?: number }[] }) {
  return (
    <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="tablist">
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={value === item.value}
          onClick={() => onChange(item.value)}
          className={cn(
            'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors',
            value === item.value ? 'bg-ink text-white' : 'bg-wash text-ink-2 hover:bg-line',
          )}
        >
          {item.label}
          {item.count !== undefined && item.count > 0 && (
            <span className={cn('rounded-full px-1.5 text-xs', value === item.value ? 'bg-brand text-ink' : 'bg-canvas text-ink')}>{item.count}</span>
          )}
        </button>
      ))}
    </div>
  )
}
