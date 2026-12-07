import type { ApiErrorBody } from '@flash/shared'

/** Joins class names, skipping falsy values. */
export function cn(...parts: unknown[]) {
  return parts.filter((p): p is string => typeof p === 'string' && p !== '').join(' ')
}

/* ------------------------------------------------------------------ */
/* API client                                                         */
/* ------------------------------------------------------------------ */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(body.message)
  }

  /** Field → message map for showing errors under inputs. */
  get fieldErrors(): Record<string, string> {
    return Object.fromEntries((this.body.issues ?? []).map((i) => [i.path, i.message]))
  }
}

export const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : error instanceof Error && error.name !== 'TypeError' ? error.message : 'تعذر الاتصال بالخادم. تحقق من الإنترنت'

type Options = { body?: unknown; form?: FormData; signal?: AbortSignal }

/**
 * Same-origin fetch wrapper (each app proxies /api to the API), so the
 * session cookie travels automatically and there is no CORS in production.
 */
export function createApi(onUnauthorized: () => void) {
  async function request<T>(method: string, path: string, options: Options = {}): Promise<T> {
    const headers: Record<string, string> = { accept: 'application/json' }
    let body: BodyInit | undefined
    if (options.form) body = options.form
    else if (options.body !== undefined) {
      headers['content-type'] = 'application/json'
      body = JSON.stringify(options.body)
    }
    const response = await fetch(`/api${path}`, { method, headers, body, credentials: 'same-origin', signal: options.signal })
    if (response.status === 204) return undefined as T
    const data = response.headers.get('content-type')?.includes('json') ? await response.json() : null
    if (!response.ok) {
      if (response.status === 401) onUnauthorized()
      throw new ApiError(response.status, data ?? { message: 'حدث خطأ غير متوقع' })
    }
    return data as T
  }
  return {
    get: <T>(path: string, signal?: AbortSignal) => request<T>('GET', path, { signal }),
    post: <T = void>(path: string, body?: unknown) => request<T>('POST', path, { body }),
    put: <T = void>(path: string, body?: unknown) => request<T>('PUT', path, { body }),
    patch: <T = void>(path: string, body?: unknown) => request<T>('PATCH', path, { body }),
    del: <T = void>(path: string) => request<T>('DELETE', path),
    upload: <T>(path: string, form: FormData) => request<T>('POST', path, { form }),
  }
}

export type Api = ReturnType<typeof createApi>

/* ------------------------------------------------------------------ */
/* formatting                                                         */
/* ------------------------------------------------------------------ */

const LOCALE = 'ar-LY-u-nu-latn'
const dateFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' })
const dateTimeFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const relativeFmt = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' })

export const formatDate = (iso: string) => dateFmt.format(new Date(iso))
export const formatDateTime = (iso: string) => dateTimeFmt.format(new Date(iso))

export function formatRelative(iso: string) {
  const diff = (new Date(iso).getTime() - Date.now()) / 1000
  const abs = Math.abs(diff)
  if (abs < 60) return 'الآن'
  if (abs < 3600) return relativeFmt.format(Math.round(diff / 60), 'minute')
  if (abs < 86400) return relativeFmt.format(Math.round(diff / 3600), 'hour')
  if (abs < 86400 * 7) return relativeFmt.format(Math.round(diff / 86400), 'day')
  return formatDate(iso)
}

/** "باقي 5 ساعات" style countdown for quote expiry. */
export function timeLeft(iso: string) {
  const ms = new Date(iso).getTime() - Date.now()
  if (ms <= 0) return null
  const hours = Math.floor(ms / 3_600_000)
  const minutes = Math.floor((ms % 3_600_000) / 60_000)
  if (hours >= 24) return `${Math.floor(hours / 24)} يوم`
  if (hours > 0) return `${hours} ساعة${minutes ? ` و${minutes} دقيقة` : ''}`
  return `${Math.max(minutes, 1)} دقيقة`
}

export const requestNo = (n: number) => `#${String(n).padStart(4, '0')}`

/**
 * The `?next=` target after signing in. Only same-site paths are allowed, so a
 * crafted login link can never send the user to another website.
 */
export function safeNext(search: string, fallback = '/') {
  const next = new URLSearchParams(search).get('next')
  if (!next?.startsWith('/')) return fallback
  // Resolve it the way the browser would: "//host", "/\\host" and "/<tab>/host" all leave the site.
  const base = 'http://same-site.invalid'
  const url = URL.canParse(next, base) ? new URL(next, base) : null
  // The path itself may still start with "//" (e.g. "/.//host"), which is a host again once navigated to.
  if (!url || url.origin !== base || url.pathname.startsWith('//')) return fallback
  return url.pathname + url.search + url.hash
}
