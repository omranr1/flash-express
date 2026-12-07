import type { ProductSource } from './enums.js'

const URL_IN_TEXT = /https?:\/\/[^\s<>"'，。、；！【】「」]+/i

/** Hosts we accept, mapped to their source. Order matters: most specific first. */
const HOSTS: { pattern: RegExp; source: ProductSource }[] = [
  { pattern: /(^|\.)tmall\.(com|hk)$/i, source: 'TMALL' },
  { pattern: /(^|\.)1688\.com$/i, source: 'ALIBABA_1688' },
  { pattern: /(^|\.)taobao\.com$/i, source: 'TAOBAO' },
  { pattern: /(^|\.)tb\.cn$/i, source: 'TAOBAO' },
]

export type ParsedLink = { ok: true; url: string; source: ProductSource } | { ok: false; error: string }

/**
 * Accepts whatever the customer pasted (a bare link, or the share text the
 * Taobao / 1688 apps produce with Chinese text around the link), extracts the
 * link, and checks it belongs to a supported marketplace.
 */
export function parseProductLink(input: string): ParsedLink {
  const text = input.trim()
  if (!text) return { ok: false, error: 'الصق رابط المنتج' }

  let candidate = text.match(URL_IN_TEXT)?.[0]
  if (!candidate && /^[\w.-]+\.(com|cn|hk)\//i.test(text)) candidate = `https://${text.split(/\s/)[0]}`
  if (!candidate) return { ok: false, error: 'لم نجد رابطاً في النص الذي لصقته' }

  candidate = candidate.replace(/[)\].,!?،؛]+$/u, '')

  let url: URL
  try {
    url = new URL(candidate)
  } catch {
    return { ok: false, error: 'الرابط غير صحيح' }
  }

  const match = HOSTS.find((h) => h.pattern.test(url.hostname))
  if (!match) return { ok: false, error: 'نقبل حالياً روابط Taobao و Tmall و 1688 فقط' }

  url.protocol = 'https:'
  url.hash = ''
  return { ok: true, url: url.toString(), source: match.source }
}
