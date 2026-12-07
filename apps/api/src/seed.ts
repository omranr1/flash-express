/**
 * Creates (or updates the password of) the first admin and the default settings.
 * Usage: set ADMIN_PHONE / ADMIN_PASSWORD (and optionally ADMIN_USERNAME / ADMIN_NAME), then `pnpm db:seed`.
 */
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from './generated/prisma/client.js'
import { hash } from '@node-rs/argon2'
import { LIBYAN_PHONE, normalizeLibyanPhone, STAFF_USERNAME } from '@flash/shared'
import { DEFAULT_SETTINGS } from './settings/defaults.js'

const { DATABASE_URL, ADMIN_PHONE, ADMIN_PASSWORD, ADMIN_NAME } = process.env
const username = process.env.ADMIN_USERNAME?.trim().toLowerCase() || undefined
if (!DATABASE_URL) throw new Error('DATABASE_URL is required')

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: DATABASE_URL }) })

await prisma.settings.upsert({ where: { id: 1 }, update: {}, create: { id: 1, ...DEFAULT_SETTINGS } })
console.log('✓ settings')

if (ADMIN_PHONE && ADMIN_PASSWORD) {
  const phone = normalizeLibyanPhone(ADMIN_PHONE)
  if (!LIBYAN_PHONE.test(phone)) throw new Error('ADMIN_PHONE is not a valid Libyan mobile number')
  if (username && !STAFF_USERNAME.test(username)) throw new Error('ADMIN_USERNAME must be 3-30 characters: a-z, 0-9, dot, dash or underscore, starting with a letter')
  // Short passwords are tolerated only for a database on this machine.
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(DATABASE_URL).hostname)
  const minLength = isLocal ? 8 : 12
  if (ADMIN_PASSWORD.length < minLength) throw new Error(`ADMIN_PASSWORD must be at least ${minLength} characters`)
  const passwordHash = await hash(ADMIN_PASSWORD)
  await prisma.user.upsert({
    where: { phone },
    update: { role: 'ADMIN', username, passwordHash, isActive: true, tokenVersion: { increment: 1 }, failedLogins: 0, lockedUntil: null },
    create: { phone, username, name: ADMIN_NAME || 'مدير فلاش', role: 'ADMIN', passwordHash },
  })
  console.log(`✓ admin ${username ?? phone}`)
} else {
  console.log('• ADMIN_PHONE / ADMIN_PASSWORD not set — skipped admin')
}

await prisma.$disconnect()
