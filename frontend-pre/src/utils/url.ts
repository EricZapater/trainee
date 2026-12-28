const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:'])

/**
 * Validates external URLs before binding them to <a href> or window.open.
 * Rejects javascript:, data:, vbscript:, and malformed URLs.
 */
export function safeExternalUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  try {
    const parsed = new URL(trimmed, window.location.origin)
    if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
      return undefined
    }
    return trimmed.startsWith('/') ? parsed.pathname + parsed.search + parsed.hash : parsed.href
  } catch {
    return undefined
  }
}
