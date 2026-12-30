import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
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
})
