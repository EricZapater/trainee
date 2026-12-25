export type QuickDatePreset = 'all' | 'this_month' | 'last_month' | 'this_year'

export const calcReverseVat = (pvpInput: number, ivaPct: number, irpfPct = 0) => {
  const pvp = Math.round((Number(pvpInput) || 0) * 100) / 100
  const base = Math.round((pvp / (1 + (Number(ivaPct) || 0) / 100)) * 100) / 100
  const iva = Math.round((pvp - base) * 100) / 100
  const irpf = Math.round((base * ((Number(irpfPct) || 0) / 100)) * 100) / 100
  const total = Math.round((pvp - irpf) * 100) / 100
  return { pvp, base, iva, irpf, total }
}

export const getQuickDatePresetRange = (
  preset: QuickDatePreset,
  now: Date = new Date()
): { from: string; to: string } => {
  if (preset === 'all') {
    return { from: '', to: '' }
  }
  if (preset === 'this_month') {
    const y = now.getFullYear()
    const m = String(now.getMonth() + 1).padStart(2, '0')
    const lastD = new Date(y, now.getMonth() + 1, 0).getDate()
    return { from: `${y}-${m}-01`, to: `${y}-${m}-${String(lastD).padStart(2, '0')}` }
  }
  if (preset === 'last_month') {
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const y = prev.getFullYear()
    const m = String(prev.getMonth() + 1).padStart(2, '0')
    const lastD = new Date(y, prev.getMonth() + 1, 0).getDate()
    return { from: `${y}-${m}-01`, to: `${y}-${m}-${String(lastD).padStart(2, '0')}` }
  }
  const y = now.getFullYear()
  return { from: `${y}-01-01`, to: `${y}-12-31` }
}
