import type { Activitat, SlotEntry, Week } from '../../types'

export function getMondayISO(date: Date = new Date()): string {
  const local = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const day = local.getDay()
  const diff = day === 0 ? -6 : 1 - day
  local.setDate(local.getDate() + diff)
  const year = local.getFullYear()
  const month = String(local.getMonth() + 1).padStart(2, '0')
  const dayOfMonth = String(local.getDate()).padStart(2, '0')
  return `${year}-${month}-${dayOfMonth}`
}

export function pickDefaultWeekStart(
  sortedWeeks: Week[],
  todayMonday: string,
  weekParam?: string | null
): string {
  if (weekParam && sortedWeeks.some(w => w.week_start === weekParam)) {
    return weekParam
  }
  if (sortedWeeks.length === 0) {
    return weekParam || todayMonday
  }

  const openCurrentWeek = sortedWeeks.find(
    w => w.week_start === todayMonday && w.estat === 'oberta'
  )
  if (openCurrentWeek) {
    return openCurrentWeek.week_start
  }

  const nextOpenWeek = sortedWeeks.find(
    w => w.estat === 'oberta' && w.week_start >= todayMonday
  )
  if (nextOpenWeek) {
    return nextOpenWeek.week_start
  }

  const anyOpenWeek = sortedWeeks.find(w => w.estat === 'oberta')
  if (anyOpenWeek) {
    return anyOpenWeek.week_start
  }

  const matchingCurrent = sortedWeeks.find(w => w.week_start === todayMonday)
  if (matchingCurrent) {
    return matchingCurrent.week_start
  }

  return sortedWeeks[sortedWeeks.length - 1].week_start
}

export function toggleSelectedActivity(
  selected: Activitat[],
  activity: Activitat
): Activitat[] {
  const exists = selected.some(item => item.id === activity.id)
  if (exists) {
    return selected.filter(item => item.id !== activity.id)
  }
  return [...selected, activity]
}

export function appendActivitiesToDaySlots(
  existing: SlotEntry[],
  dia: number,
  activities: Activitat[],
  duradaHores: number
): SlotEntry[] {
  const added: SlotEntry[] = activities.map((act, idx) => ({
    dia,
    ordre: existing.length + idx,
    activitat_id: act.id,
    activitat_nom: act.nom,
    activitat_icona: act.icona,
    activitat_color: act.color,
    durada_hores: duradaHores,
    notes: ''
  }))
  return [...existing, ...added]
}

export function updateSlotDuration(
  slots: SlotEntry[],
  index: number,
  duradaHores: number
): SlotEntry[] {
  return slots.map((slot, i) => (i === index ? { ...slot, durada_hores: duradaHores } : slot))
}

export function calculateTotalHours(slotsByDay: Record<number, SlotEntry[]>): number {
  return Object.values(slotsByDay).reduce(
    (dayAcc, daySlots) => dayAcc + daySlots.reduce((slotAcc, slot) => slotAcc + (slot.durada_hores || 0), 0),
    0
  )
}

export function serializeSlotsForSubmission(
  slotsByDay: Record<number, SlotEntry[]>,
  fallbackHoresPerDia: Record<number, number>
): SlotEntry[] {
  const allSlots: SlotEntry[] = []
  Object.keys(slotsByDay).forEach(diaKey => {
    const d = parseInt(diaKey, 10)
    ;(slotsByDay[d] || []).forEach((slot, idx) => {
      allSlots.push({
        ...slot,
        dia: d,
        ordre: idx,
        durada_hores: slot.durada_hores || fallbackHoresPerDia[d] || 1.0
      })
    })
  })
  return allSlots
}

export function cloneDaySlotsForDay(
  sourceSlots: SlotEntry[],
  targetDia: number,
  fallbackHores: number
): SlotEntry[] {
  return sourceSlots.map((slot, idx) => ({
    ...slot,
    dia: targetDia,
    ordre: idx,
    durada_hores: slot.durada_hores || fallbackHores
  }))
}
