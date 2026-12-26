import { describe, expect, it } from 'vitest'
import { queryKeys } from './queryKeys'

describe('queryKeys', () => {
  it('builds hierarchical finances query keys under the finances root', () => {
    expect(queryKeys.finances.all).toEqual(['finances'])
    expect(queryKeys.finances.reconciliation()).toEqual(['finances', 'reconciliation'])
    expect(queryKeys.finances.reconciliationAlies()).toEqual(['finances', 'reconciliation-alies'])
    expect(queryKeys.finances.masters()).toEqual(['finances', 'masters'])
    expect(queryKeys.finances.factures()).toEqual(['finances', 'factures'])
    expect(queryKeys.finances.compres()).toEqual(['finances', 'compres'])
    expect(queryKeys.finances.despeses()).toEqual(['finances', 'despeses'])
    expect(queryKeys.finances.graella('2026-12')).toEqual(['finances', 'graella', '2026-12'])
    expect(queryKeys.finances.report('2026-01-01', '2026-12-31', 'emissio')).toEqual([
      'finances',
      'report',
      '2026-01-01',
      '2026-12-31',
      'emissio',
    ])
    expect(queryKeys.finances.cashflow(90, true)).toEqual(['finances', 'cashflow', 90, true])
    expect(queryKeys.finances.dynamicCashflow(3, 6)).toEqual(['finances', 'dynamic-cashflow', 3, 6])
    expect(queryKeys.finances.liquidacio('2026-12', 'total')).toEqual([
      'finances',
      'liquidacio',
      '2026-12',
      'total',
    ])
  })

  it('builds hierarchical academia query keys including parameterized entries', () => {
    expect(queryKeys.academia.all).toEqual(['academia'])
    expect(queryKeys.academia.manager()).toEqual(['academia', 'manager'])
    expect(queryKeys.academia.catalog()).toEqual(['academia', 'catalog'])
    expect(queryKeys.academia.lesson('lesson-1')).toEqual(['academia', 'lesson', 'lesson-1'])
    expect(queryKeys.academia.analytics('lesson-1')).toEqual(['academia', 'analytics', 'lesson-1'])
  })

  it('builds hierarchical modules query keys under the modules root', () => {
    expect(queryKeys.modules.all).toEqual(['modules'])
    expect(queryKeys.modules.active()).toEqual(['modules', 'active'])
    expect(queryKeys.modules.active('u1:atleta')).toEqual(['modules', 'active', 'u1:atleta'])
    expect(queryKeys.modules.admin()).toEqual(['modules', 'admin'])
  })

  it('returns distinct array references per call', () => {
    const a = queryKeys.finances.reconciliation()
    const b = queryKeys.finances.reconciliation()
    expect(a).toEqual(b)
    expect(a).not.toBe(b)
  })
})
