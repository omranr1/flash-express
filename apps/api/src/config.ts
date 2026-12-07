import { z } from 'zod'

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().default(3000),
  /** Proxies in front of the API (Vercel rewrite + Render load balancer = 2). Needed for per-customer rate limits. */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(2),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((v) =>
      v
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean),
    ),
})

export type AppConfig = z.infer<typeof schema>

/** Validated once at startup; the process refuses to boot with a bad environment. */
export const config: AppConfig = (() => {
  const parsed = schema.safeParse(process.env)
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n')
    throw new Error(`Invalid environment:\n${problems}`)
  }
  return parsed.data
})()

export const isProduction = config.NODE_ENV === 'production'
