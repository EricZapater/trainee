const PERSON_NAME_NOISE = new Set([
  'tc', 'camp', 'training', 'zegama', 'chamonix', 'kenia', 'pirineus',
  'eo', 'eof', 'online', 'on', 'line', 'gitraining', 'quota', 'mensual',
  'reserva', 'pago', 'pagament', 'transferencia', 'transferencias',
])

export function guessCleanPersonName(observacions: string): { nom: string; cognoms: string } {
  const tokens = (observacions || '')
    .replace(/[^a-zA-ZÀ-ÿ\s'-]/g, ' ')
    .split(/\s+/)
    .map(tok => tok.trim())
    .filter(tok => tok.length >= 2 && !PERSON_NAME_NOISE.has(tok.toLowerCase()))

  if (tokens.length === 0) return { nom: '', cognoms: '' }
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
  if (tokens.length === 1) return { nom: cap(tokens[0]), cognoms: '' }
  return {
    nom: cap(tokens[0]),
    cognoms: tokens.slice(1).map(cap).join(' '),
  }
}
