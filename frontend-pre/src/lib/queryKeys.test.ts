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
  })

  it('builds hierarchical academia query keys including parameterized entries', () => {
    expect(queryKeys.academia.all).toEqual(['academia'])
    expect(queryKeys.academia.manager()).toEqual(['academia', 'manager'])
    expect(queryKeys.academia.catalog()).toEqual(['academia', 'catalog'])
    expect(queryKeys.academia.lesson('lesson-1')).toEqual(['academia', 'lesson', 'lesson-1'])
    expect(queryKeys.academia.analytics('lesson-1')).toEqual(['academia', 'analytics', 'lesson-1'])
  })

  it('returns distinct array references per call', () => {
    const a = queryKeys.finances.reconciliation()
    const b = queryKeys.finances.reconciliation()
    expect(a).toEqual(b)
    expect(a).not.toBe(b)
  })
})
