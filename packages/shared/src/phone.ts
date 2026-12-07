/**
 * Libyan mobile numbers: 091 / 092 / 093 / 094 / 095 followed by 7 digits.
 * Stored in E.164 form: +2189XXXXXXXX.
 */
const ARABIC_DIGITS = /[٠-٩]/g

export function normalizeLibyanPhone(input: string): string {
  let digits = input
    .replace(ARABIC_DIGITS, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[^\d+]/g, '')
  if (digits.startsWith('+')) digits = digits.slice(1)
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.startsWith('218')) digits = digits.slice(3)
  if (digits.startsWith('0')) digits = digits.slice(1)
  return `+218${digits}`
}

export const LIBYAN_PHONE = /^\+2189[1-5]\d{7}$/

export function isLibyanPhone(input: string): boolean {
  return LIBYAN_PHONE.test(normalizeLibyanPhone(input))
}

/** "+218912345678" → "091 234 5678" */
export function formatLibyanPhone(e164: string): string {
  const local = `0${e164.replace(/^\+218/, '')}`
  return local.length === 10 ? `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}` : e164
}
