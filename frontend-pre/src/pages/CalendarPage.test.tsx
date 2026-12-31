import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { initI18n } from '../i18n'
import { CalendarPage } from './CalendarPage'
import * as calendarApi from '../api/calendar'
import type { Activitat, Week } from '../types'

vi.mock('../api/calendar', () => ({
  getOpenWeeks: vi.fn(),
  getActivitats: vi.fn(),
  getMySubmission: vi.fn(),
  saveSubmission: vi.fn(),
  getWeekTemplates: vi.fn(),
  createWeekTemplate: vi.fn(),
  deleteWeekTemplate: vi.fn(),
}))

vi.mock('../api/client', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: null }),
  },
}))

const mockWeeks: Week[] = [
  { id: 'w-1', week_start: '2026-12-28', estat: 'oberta' },
]

const mockActivitats: Activitat[] = [
  { id: 'act-run', nom: 'Trail', icona: 'ti-run', color: '#e3001b', ordre: 1, activa: true },
  { id: 'act-gym', nom: 'Força', icona: 'ti-barbell', color: '#2563eb', ordre: 2, activa: true },
]

describe('CalendarPage individualized slot durations', () => {
  beforeAll(async () => {
    await initI18n()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(calendarApi.getOpenWeeks).mockResolvedValue(mockWeeks)
    vi.mocked(calendarApi.getActivitats).mockResolvedValue(mockActivitats)
    vi.mocked(calendarApi.getWeekTemplates).mockResolvedValue([])
    vi.mocked(calendarApi.getMySubmission).mockResolvedValue({
      week_start: '2026-12-28',
      notes_setmana: '',
      estat: 'esborrany',
      slots: [],
    })
    vi.mocked(calendarApi.saveSubmission).mockResolvedValue({ submission_id: 'sub-1', updated_at: '' })
  })

  it('allows setting distinct durations per activity on the same day and saves them individually', async () => {
    render(
      <MemoryRouter initialEntries={['/calendar?week=2026-12-28']}>
        <CalendarPage />
      </MemoryRouter>
    )

    // Wait for calendar and initial week submission to finish loading (Trail is auto-selected in palette)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Força/i })).toBeTruthy()
      expect((screen.getAllByRole('button', { name: /^Afegir$/i })[0] as HTMLButtonElement).disabled).toBe(false)
    })

    // Multi-select Força alongside Trail
    fireEvent.click(screen.getByRole('button', { name: /Força/i }))

    // Add both selected activities to Monday (first "Afegir (2)" button in desktop grid)
    const addButtons = screen.getAllByRole('button', { name: /Afegir \(2\)/i })
    fireEvent.click(addButtons[0])

    // Both desktop and mobile views render; select the first matching per-activity duration selects (desktop)
    const trailDurationSelects = await screen.findAllByLabelText('Durada de Trail')
    const gymDurationSelects = await screen.findAllByLabelText('Durada de Força')

    fireEvent.change(trailDurationSelects[0], { target: { value: '1.5' } })
    fireEvent.change(gymDurationSelects[0], { target: { value: '2.5' } })

    // Verify weekly total reflects 1.5h + 2.5h = 4h
    await waitFor(() => {
      expect(screen.getByText('4h')).toBeTruthy()
    })

    // Save draft and verify individualized durada_hores values are sent
    fireEvent.click(screen.getByRole('button', { name: /Desar com a Esborrany/i }))

    await waitFor(() => {
      expect(calendarApi.saveSubmission).toHaveBeenCalledTimes(1)
    })

    expect(calendarApi.saveSubmission).toHaveBeenCalledWith(
      expect.objectContaining({
        week_start: '2026-12-28',
        estat: 'esborrany',
        slots: [
          expect.objectContaining({ dia: 0, ordre: 0, activitat_id: 'act-run', durada_hores: 1.5 }),
          expect.objectContaining({ dia: 0, ordre: 1, activitat_id: 'act-gym', durada_hores: 2.5 }),
        ],
      })
    )
  })

  it('renders auto-growing multiline notes textareas synced with data-replicated-value and saves line breaks', async () => {
    render(
      <MemoryRouter initialEntries={['/calendar?week=2026-12-28']}>
        <CalendarPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Força/i })).toBeTruthy()
      expect((screen.getAllByRole('button', { name: /^Afegir$/i })[0] as HTMLButtonElement).disabled).toBe(false)
    })

    // Add the auto-selected Trail activity to Monday
    const addButtons = screen.getAllByRole('button', { name: /^Afegir$/i })
    fireEvent.click(addButtons[0])

    // Both desktop (compact) and mobile (mobile) views render <textarea> notes
    const notesTextareas = await screen.findAllByLabelText('Notes de Trail') as HTMLTextAreaElement[]
    expect(notesTextareas).toHaveLength(2)
    notesTextareas.forEach(el => {
      expect(el.tagName).toBe('TEXTAREA')
    })

    const multilineNote = 'Primera línia\nSegona línia amb més detall'
    fireEvent.change(notesTextareas[1], { target: { value: multilineNote } })

    // Verify fallback mirror attribute stays synced on both desktop and mobile wrappers
    await waitFor(() => {
      expect(notesTextareas[0].parentElement?.getAttribute('data-replicated-value')).toBe(multilineNote)
      expect(notesTextareas[1].parentElement?.getAttribute('data-replicated-value')).toBe(multilineNote)
    })

    fireEvent.click(screen.getByRole('button', { name: /Desar com a Esborrany/i }))

    await waitFor(() => {
      expect(calendarApi.saveSubmission).toHaveBeenCalledTimes(1)
    })

    expect(calendarApi.saveSubmission).toHaveBeenCalledWith(
      expect.objectContaining({
        slots: [
          expect.objectContaining({
            dia: 0,
            ordre: 0,
            activitat_id: 'act-run',
            notes: multilineNote,
          }),
        ],
      })
    )
  })
})
