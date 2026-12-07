export type SearchTerm = { kind: 'number'; value: number } | { kind: 'phone'; value: string } | { kind: 'name'; value: string }

/**
 * Admin search boxes accept "#12", "091 234 5678" or a name.
 * Short numbers are record numbers, long numbers are phones (matched on the
 * local part so 09x… and +2189x… both work), anything else is a name.
 */
export function parseSearch(q: string): SearchTerm {
  const compact = q.replace(/[\s#-]/g, '')
  if (/^\d{1,8}$/.test(compact)) return { kind: 'number', value: Number(compact) }
  if (/^\+?\d{9,}$/.test(compact)) return { kind: 'phone', value: compact.replace(/^(\+?218|00218|0)/, '') }
  return { kind: 'name', value: q.trim() }
}
