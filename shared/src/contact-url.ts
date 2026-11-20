export class ContactUrlError extends Error {}

/** 空值回傳 null。沒有協定時補上 https://，只接受 http／https 網址。 */
export function normalizeContactUrl(value: unknown, required = false): string | null {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    if (required) throw new ContactUrlError('請填寫聯絡連結')
    return null
  }
  if (typeof value !== 'string' || /\s/.test(value.trim())) {
    throw new ContactUrlError('聯絡連結需為 http 或 https 網址')
  }
  const trimmed = value.trim()
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  if (withScheme.length > 500) throw new ContactUrlError('聯絡連結最多 500 個字元')
  let url: URL
  try { url = new URL(withScheme) } catch { throw new ContactUrlError('聯絡連結需為 http 或 https 網址') }
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password || !url.hostname.includes('.')) {
    throw new ContactUrlError('聯絡連結需為 http 或 https 網址')
  }
  return withScheme
}
