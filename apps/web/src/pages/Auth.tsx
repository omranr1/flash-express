import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { Eye, EyeOff } from 'lucide-react'
import { loginSchema, registerSchema, type UserDto } from '@flash/shared'
import { Alert, ApiError, Button, errorMessage, Input } from '@flash/ui'
import type { z } from 'zod'
import { api, keys, queryClient } from '../api'

type Errors = Record<string, string>

function issuesToErrors(error: z.ZodError): Errors {
  const errors: Errors = {}
  for (const issue of error.issues) errors[issue.path.join('.')] ??= issue.message
  return errors
}

function PasswordInput({ error, autoComplete, value, onChange }: { error?: string; autoComplete: string; value: string; onChange: (v: string) => void }) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Input
        label="كلمة المرور"
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        error={error}
        dir="ltr"
        className="pe-11"
        hint={autoComplete === 'new-password' ? '8 أحرف على الأقل' : undefined}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute end-1.5 top-[30px] grid size-9 place-items-center rounded-lg text-muted hover:bg-wash"
        aria-label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  )
}

function useAuthSubmit<S extends z.ZodType>(schema: S, path: string) {
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent, values: z.input<S>) {
    event.preventDefault()
    setFormError('')
    const parsed = schema.safeParse(values)
    if (!parsed.success) return setErrors(issuesToErrors(parsed.error))
    setErrors({})
    setBusy(true)
    try {
      const user = await api.post<UserDto>(path, values)
      queryClient.setQueryData(keys.me, user) // AuthLayout redirects to `next`
    } catch (error) {
      if (error instanceof ApiError && error.body.issues) setErrors(error.fieldErrors)
      setFormError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  return { errors, formError, busy, submit }
}

export function Login() {
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const { errors, formError, busy, submit } = useAuthSubmit(loginSchema, '/auth/login')
  const { search } = useLocation()

  return (
    <form onSubmit={(e) => submit(e, { phone, password })} noValidate className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">أهلاً بعودتك</h1>
        <p className="mt-1 text-muted">سجّل الدخول لمتابعة طلباتك ومحفظتك.</p>
      </div>
      {formError && <Alert>{formError}</Alert>}
      <Input
        label="رقم الهاتف"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="09X XXX XXXX"
        dir="ltr"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        error={errors.phone}
        autoFocus
      />
      <PasswordInput autoComplete="current-password" value={password} onChange={setPassword} error={errors.password} />
      <Button type="submit" block size="lg" loading={busy}>
        دخول
      </Button>
      <p className="text-center text-sm text-muted">
        ليس لديك حساب؟{' '}
        <Link to={`/register${search}`} className="font-semibold text-ink underline underline-offset-4">
          أنشئ حساباً
        </Link>
      </p>
      <p className="text-center text-xs text-subtle">نسيت كلمة المرور؟ تواصل مع فلاش لإعادة تعيينها.</p>
    </form>
  )
}

export function Register() {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const { errors, formError, busy, submit } = useAuthSubmit(registerSchema, '/auth/register')
  const { search } = useLocation()

  return (
    <form onSubmit={(e) => submit(e, { name, phone, password })} noValidate className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">حساب جديد</h1>
        <p className="mt-1 text-muted">دقيقة واحدة وتبدأ أول طلب.</p>
      </div>
      {formError && <Alert>{formError}</Alert>}
      <Input label="الاسم" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoFocus />
      <Input
        label="رقم الهاتف"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="09X XXX XXXX"
        dir="ltr"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        error={errors.phone}
        hint="رقم ليبي: 091 / 092 / 093 / 094 / 095"
      />
      <PasswordInput autoComplete="new-password" value={password} onChange={setPassword} error={errors.password} />
      <Button type="submit" block size="lg" loading={busy}>
        إنشاء الحساب
      </Button>
      <p className="text-center text-sm text-muted">
        لديك حساب؟{' '}
        <Link to={`/login${search}`} className="font-semibold text-ink underline underline-offset-4">
          سجّل الدخول
        </Link>
      </p>
    </form>
  )
}
