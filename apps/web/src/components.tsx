import { Link } from 'react-router'
import { Check, ChevronLeft } from 'lucide-react'
import {
  currentMilestoneIndex,
  milestonesFor,
  PRODUCT_SOURCE_LABELS,
  type RequestStatus,
  type RequestSummaryDto,
  type ShippingMode,
} from '@flash/shared'
import { cn, formatRelative, Money, requestNo, StatusBadge } from '@flash/ui'

export const isExpired = (r: { status: RequestStatus; quoteExpiresAt: string | null }) =>
  r.status === 'QUOTED' && !!r.quoteExpiresAt && new Date(r.quoteExpiresAt) < new Date()

export function RequestCard({ request }: { request: RequestSummaryDto }) {
  const amount = request.status === 'AWAITING_SHIPPING_PAYMENT' ? request.shippingLyd : request.totalLyd
  return (
    <Link
      to={`/requests/${request.id}`}
      className="flex items-center gap-4 rounded-card border border-line bg-canvas p-4 transition-colors hover:border-line-strong hover:bg-wash/40"
    >
      <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-wash text-xs font-bold text-ink-2">{PRODUCT_SOURCE_LABELS[request.firstItemSource]}</div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="ltr text-sm font-semibold">{requestNo(request.number)}</span>
          <StatusBadge status={request.status} mode={request.shippingMode} expired={isExpired(request)} />
        </div>
        <p className="mt-1 truncate text-sm text-muted">
          {request.firstItemTitle ?? `منتج من ${PRODUCT_SOURCE_LABELS[request.firstItemSource]}`}
          {request.itemCount > 1 && ` و${request.itemCount - 1} منتج آخر`} · {formatRelative(request.updatedAt)}
        </p>
      </div>
      <div className="shrink-0 text-end">
        {amount && <Money value={amount} className="text-sm font-semibold" />}
        <ChevronLeft className="ms-auto mt-0.5 size-4 text-subtle" />
      </div>
    </Link>
  )
}

/** Horizontal progress through the customer-facing milestones. */
export function Milestones({ status, mode }: { status: RequestStatus; mode: ShippingMode }) {
  const steps = milestonesFor(mode)
  const current = currentMilestoneIndex(status, mode)
  const done = status === 'DELIVERED'
  return (
    <ol className="flex items-start">
      {steps.map((step, i) => {
        const complete = done || i < current
        const active = !done && i === current
        return (
          <li key={step.key} className="relative flex flex-1 flex-col items-center text-center">
            {i > 0 && <span className={cn('absolute top-3.5 left-1/2 h-0.5 w-full', complete || active ? 'bg-ink' : 'bg-line')} aria-hidden />}
            <span
              className={cn(
                'relative z-10 grid size-7 place-items-center rounded-full text-xs font-bold ring-4 ring-canvas',
                complete ? 'bg-ink text-brand' : active ? 'bg-brand text-ink ring-brand/30' : 'bg-wash text-subtle',
              )}
            >
              {complete ? <Check className="size-4" strokeWidth={3} /> : i + 1}
            </span>
            <span className={cn('mt-2 text-[11px] leading-tight sm:text-xs', active ? 'font-semibold text-ink' : 'text-muted')}>{step.label}</span>
          </li>
        )
      })}
    </ol>
  )
}
