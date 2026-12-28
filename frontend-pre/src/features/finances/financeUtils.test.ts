import { describe, expect, it } from 'vitest'
import { calcReverseVat, getQuickDatePresetRange } from './financeUtils'

describe('calcReverseVat', () => {
  it('splits 100€ PVP at 21% IVA exactly without losing a cent', () => {
    const res = calcReverseVat(100, 21, 0)
    expect(res.base).toBe(82.64)
    expect(res.iva).toBe(17.36)
    expect(res.total).toBe(100)
  })

  it('handles 0% IVA and IRPF withholding', () => {
    const res = calcReverseVat(100, 0, 15)
    expect(res.base).toBe(100)
    expect(res.iva).toBe(0)
    expect(res.irpf).toBe(15)
    expect(res.total).toBe(85)
  })
})

describe('getQuickDatePresetRange', () => {
  it('returns empty bounds for all', () => {
    expect(getQuickDatePresetRange('all', new Date(2026, 4, 15))).toEqual({ from: '', to: '' })
  })

  it('returns full range for this_month', () => {
    expect(getQuickDatePresetRange('this_month', new Date(2026, 1, 10))).toEqual({
      from: '2026-02-01',
      to: '2026-02-28'
    })
  })

  it('wraps January to previous year December for last_month', () => {
    expect(getQuickDatePresetRange('last_month', new Date(2026, 0, 20))).toEqual({
      from: '2025-12-01',
      to: '2025-12-31'
    })
  })

  it('returns full calendar year for this_year', () => {
    expect(getQuickDatePresetRange('this_year', new Date(2026, 6, 1))).toEqual({
      from: '2026-01-01',
      to: '2026-12-31'
    })
  })
})
