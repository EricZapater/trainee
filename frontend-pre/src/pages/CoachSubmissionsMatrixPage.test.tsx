import '@testing-library/jest-dom/vitest'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { initI18n } from '../i18n'
import { CoachSubmissionsMatrixPage } from './CoachSubmissionsMatrixPage'
import * as entrenadorApi from '../api/entrenador'

vi.mock('../api/entrenador', () => ({
  getEntrenadorWeeks: vi.fn(),
  getEntrenadorSubmissions: vi.fn(),
  toggleSubmissionGestionat: vi.fn(),
  sendManualReminder: vi.fn(),
  toggleAtletaAbsent: vi.fn(),
  getEntrenadorWellnessOverview: vi.fn(),
}))

describe('CoachSubmissionsMatrixPage active athletes filter', () => {
  beforeAll(async () => {
    await initI18n()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(entrenadorApi.getEntrenadorWeeks).mockResolvedValue([
      { id: 'w-1', week_start: '2026-12-28', estat: 'oberta' },
    ])
    vi.mocked(entrenadorApi.getEntrenadorWellnessOverview).mockResolvedValue({
      week_start: '2026-12-28',
      atletes: [],
    })
    vi.mocked(entrenadorApi.getEntrenadorSubmissions).mockResolvedValue({
      week_start: '2026-12-28',
      atletes: [
        {
          atleta_id: 'ath-active',
          nom: 'Marta',
          cognoms: 'Soler',
          email: 'marta@example.com',
          actiu: true,
          ha_respost: true,
          estat: 'completada',
          gestionat: false,
          absent: false,
          slots: [],
        },
        {
          atleta_id: 'ath-inactive',
          nom: 'Oriol',
          cognoms: 'Baixa',
          email: 'oriol@example.com',
          actiu: false,
          ha_respost: false,
          estat: '',
          gestionat: false,
          absent: false,
          slots: [],
        },
      ],
    })
  })

  it('excludes inactive athletes from the availability matrix and KPIs', async () => {
    render(
      <MemoryRouter>
        <CoachSubmissionsMatrixPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getAllByText(/Marta Soler/i).length).toBeGreaterThan(0)
    })

    expect(screen.queryByText(/Oriol Baixa/i)).toBeNull()
    expect(screen.getByText('1 / 1')).toBeTruthy()
  })

  it('renders a scrollable table region with a sticky header', async () => {
    render(
      <MemoryRouter>
        <CoachSubmissionsMatrixPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getAllByText(/Marta Soler/i).length).toBeGreaterThan(0)
    })

    const region = screen.getByRole('region', { name: /Matriu/i })
    expect(region.getAttribute('tabindex')).toBe('0')
    expect(region.className).toContain('overflow-auto')
    expect(region.className).toContain('max-h-[calc(100vh-14rem)]')

    const table = region.querySelector('table')
    const thead = region.querySelector('thead')
    expect(table?.className).toContain('border-separate')
    expect(thead?.className).toContain('sticky')
    expect(thead?.className).toContain('top-0')
  })

  it('does not show comment indicator when athlete has no comments', async () => {
    render(
      <MemoryRouter>
        <CoachSubmissionsMatrixPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getAllByText(/Marta Soler/i).length).toBeGreaterThan(0)
    })

    expect(screen.queryByRole('button', { name: /Veure .* comentaris de Marta Soler/i })).toBeNull()
  })

  it('shows poka-yoke comment badge and opens modal with week, activity, and wellness origins', async () => {
    vi.mocked(entrenadorApi.getEntrenadorWellnessOverview).mockResolvedValue({
      week_start: '2026-12-28',
      atletes: [
        {
          atleta_id: 'ath-active',
          nom: 'Marta',
          cognoms: 'Soler',
          ha_respost: true,
          alerta: 'groc',
          score: 11,
          rpe_setmanal: 7,
          notes: 'Cames carregades dimecres',
        },
      ],
    })
    vi.mocked(entrenadorApi.getEntrenadorSubmissions).mockResolvedValue({
      week_start: '2026-12-28',
      atletes: [
        {
          atleta_id: 'ath-active',
          nom: 'Marta',
          cognoms: 'Soler',
          email: 'marta@example.com',
          actiu: true,
          ha_respost: true,
          estat: 'completada',
          notes_setmana: 'Aquesta setmana viatjo dijous',
          gestionat: false,
          absent: false,
          slots: [
            {
              dia: 0,
              ordre: 0,
              activitat_id: 'act-1',
              activitat_nom: 'Trail',
              activitat_color: '#16a34a',
              durada_hores: 2,
              notes: 'Només puc a la tarda',
            },
          ],
        },
      ],
    })

    render(
      <MemoryRouter>
        <CoachSubmissionsMatrixPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getAllByText(/Marta Soler/i).length).toBeGreaterThan(0)
    })

    const commentButtons = screen.getAllByRole('button', { name: /Veure 3 comentaris de Marta Soler/i })
    expect(commentButtons.length).toBeGreaterThan(0)

    // Open modal from athlete-level poka-yoke badge
    fireEvent.click(commentButtons[0])
    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(within(dialog).getAllByText('Setmana 28/12 - 03/01').length).toBeGreaterThanOrEqual(2)
    expect(within(dialog).getByText('Aquesta setmana viatjo dijous')).toBeInTheDocument()
    expect(within(dialog).getByText('2h Trail')).toBeInTheDocument()
    expect(within(dialog).getByText('Dia Dl 28/12')).toBeInTheDocument()
    expect(within(dialog).getByText('Només puc a la tarda')).toBeInTheDocument()
    expect(within(dialog).getByText('Check-in de Wellness')).toBeInTheDocument()
    expect(within(dialog).getByText('Cames carregades dimecres')).toBeInTheDocument()

    // Dismiss via Escape key
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()

    // Clicking the activity pill with a comment opens the dialog highlighting that comment
    const slotCommentBtns = screen.getAllByRole('button', { name: /Veure comentari de 2h Trail \(Dl\)/i })
    fireEvent.click(slotCommentBtns[0])

    const dialogFromSlot = screen.getByRole('dialog')
    expect(within(dialogFromSlot).getByText('Seleccionat')).toBeInTheDocument()
    expect(screen.queryByText(/Horari Setmanal/i)).toBeNull()

    // Dismiss via Close button
    const closeButtons = within(dialogFromSlot).getAllByRole('button', { name: /Tancar/i })
    fireEvent.click(closeButtons[0])
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
