import { describe, expect, it } from 'vitest'
import type { Activitat, SlotEntry, Week } from '../../types'
import {
  appendActivitiesToDaySlots,
  getMondayISO,
  pickDefaultWeekStart,
  toggleSelectedActivity
} from './calendarUtils'

const makeWeek = (week_start: string, estat: Week['estat']): Week => ({
  id: week_start,
  week_start,
  estat,
  created_at: `${week_start}T00:00:00Z`
})

const runAct: Activitat = {
  id: 'act-run',
  nom: 'Trail Running',
  icona: 'ti-run',
  color: '#e3001b',
  ordre: 1,
  activa: true
}

const gymAct: Activitat = {
  id: 'act-gym',
  nom: 'Força',
  icona: 'ti-barbell',
  color: '#2563eb',
  ordre: 2,
  activa: true
}

const bikeAct: Activitat = {
  id: 'act-bike',
  nom: 'Bici',
  icona: 'ti-bike',
  color: '#16a34a',
  ordre: 3,
  activa: true
}

describe('calendarUtils', () => {
  it('computes local Monday ISO date including Sunday edge case', () => {
    expect(getMondayISO(new Date(2026, 11, 29))).toBe('2026-12-28') // Tuesday
    expect(getMondayISO(new Date(2026, 11, 27))).toBe('2026-12-21') // Sunday
    expect(getMondayISO(new Date(2026, 11, 28))).toBe('2026-12-28') // Monday
  })

  it('prefers open upcoming week when current week is closed', () => {
    const weeks: Week[] = [
      makeWeek('2026-12-21', 'tancada'),
      makeWeek('2026-12-28', 'tancada'),
      makeWeek('2027-01-04', 'oberta'),
      makeWeek('2027-01-11', 'oberta')
    ]
    expect(pickDefaultWeekStart(weeks, '2026-12-28')).toBe('2027-01-04')
  })

  it('honors explicit weekParam when present in sortedWeeks', () => {
    const weeks: Week[] = [
      makeWeek('2026-12-28', 'tancada'),
      makeWeek('2027-01-04', 'oberta')
    ]
    expect(pickDefaultWeekStart(weeks, '2026-12-28', '2026-12-28')).toBe('2026-12-28')
  })

  it('falls back safely when all weeks are closed or list is empty', () => {
    const closedWeeks: Week[] = [
      makeWeek('2026-12-21', 'tancada'),
      makeWeek('2026-12-28', 'tancada')
    ]
    expect(pickDefaultWeekStart(closedWeeks, '2026-12-28')).toBe('2026-12-28')
    expect(pickDefaultWeekStart([], '2026-12-28')).toBe('2026-12-28')
    expect(pickDefaultWeekStart([], '2026-12-28', '2027-01-04')).toBe('2027-01-04')
  })

  it('toggles multiple activities while preserving selection order', () => {
    const step1 = toggleSelectedActivity([], runAct)
    expect(step1.map(a => a.id)).toEqual(['act-run'])

    const step2 = toggleSelectedActivity(step1, gymAct)
    expect(step2.map(a => a.id)).toEqual(['act-run', 'act-gym'])

    const step3 = toggleSelectedActivity(step2, bikeAct)
    expect(step3.map(a => a.id)).toEqual(['act-run', 'act-gym', 'act-bike'])

    const step4 = toggleSelectedActivity(step3, gymAct)
    expect(step4.map(a => a.id)).toEqual(['act-run', 'act-bike'])
  })

  it('appends multiple activities with sequential ordre and inherited duration', () => {
    const existing: SlotEntry[] = [
      {
        dia: 2,
        ordre: 0,
        activitat_id: bikeAct.id,
        activitat_nom: bikeAct.nom,
        durada_hores: 1.5,
        notes: 'suau'
      }
    ]

    const result = appendActivitiesToDaySlots(existing, 2, [runAct, gymAct], 2.0)
    expect(result).toHaveLength(3)
    expect(result[0]).toEqual(existing[0])
    expect(result[1]).toMatchObject({
      dia: 2,
      ordre: 1,
      activitat_id: 'act-run',
      activitat_nom: 'Trail Running',
      durada_hores: 2.0,
      notes: ''
    })
    expect(result[2]).toMatchObject({
      dia: 2,
      ordre: 2,
      activitat_id: 'act-gym',
      activitat_nom: 'Força',
      durada_hores: 2.0,
      notes: ''
    })
  })
})
