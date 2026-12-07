import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '../lib'

const control =
  'w-full rounded-xl border border-line-strong bg-canvas px-3.5 text-[15px] text-ink placeholder:text-subtle transition-colors ' +
  'hover:border-ink-2/40 focus:border-ink focus:outline-none focus:ring-2 focus:ring-brand/70 ' +
  'disabled:cursor-not-allowed disabled:bg-wash aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/20'

type FieldProps = { label?: ReactNode; hint?: ReactNode; error?: string; className?: string; children: (id: string, describedBy?: string) => ReactNode; optional?: boolean }

/** Label + control + hint/error, wired up for screen readers. */
export function Field({ label, hint, error, className, children, optional }: FieldProps) {
  const id = useId()
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-ink-2">
          {label}
          {optional && <span className="ms-1 font-normal text-subtle">(اختياري)</span>}
        </label>
      )}
      {children(id, describedBy)}
      {error ? (
        <p id={`${id}-error`} className="text-[13px] text-danger">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-[13px] text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  )
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode; hint?: ReactNode; error?: string; optional?: boolean; suffix?: ReactNode; wrapperClassName?: string }

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, hint, error, optional, suffix, className, wrapperClassName, ...rest }, ref) {
  return (
    <Field label={label} hint={hint} error={error} optional={optional} className={wrapperClassName}>
      {(id, describedBy) => (
        // The wrapper follows the input direction so the suffix sits on the same side as the padding.
        <div className="relative" dir={rest.dir}>
          <input
            ref={ref}
            id={id}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={cn(control, 'h-11', suffix && 'pe-12', className)}
            {...rest}
          />
          {suffix && <span className="pointer-events-none absolute inset-y-0 end-3.5 flex items-center text-sm text-muted">{suffix}</span>}
        </div>
      )}
    </Field>
  )
})

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: ReactNode; hint?: ReactNode; error?: string; optional?: boolean; wrapperClassName?: string }

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ label, hint, error, optional, className, wrapperClassName, rows = 3, ...rest }, ref) {
  return (
    <Field label={label} hint={hint} error={error} optional={optional} className={wrapperClassName}>
      {(id, describedBy) => (
        <textarea
          ref={ref}
          id={id}
          rows={rows}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(control, 'resize-y py-2.5 leading-relaxed', className)}
          {...rest}
        />
      )}
    </Field>
  )
})

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label?: ReactNode; hint?: ReactNode; error?: string; wrapperClassName?: string }

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ label, hint, error, className, wrapperClassName, children, ...rest }, ref) {
  return (
    <Field label={label} hint={hint} error={error} className={wrapperClassName}>
      {(id, describedBy) => (
        <select ref={ref} id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy} className={cn(control, 'h-11 pe-8', className)} {...rest}>
          {children}
        </select>
      )}
    </Field>
  )
})

export function Checkbox({ checked, onChange, children, error }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode; error?: string }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 size-5 shrink-0 cursor-pointer rounded accent-ink"
        />
        <span>{children}</span>
      </label>
      {error && <p className="mt-1 ms-8 text-[13px] text-danger">{error}</p>}
    </div>
  )
}
