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
