import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { initI18n } from '../i18n'
import { FormResponsesPage } from './FormResponsesPage'
import * as formsApi from '../api/forms'
import type { FormResponseWithAnswers, FormWithQuestions } from '../api/forms'

vi.mock('../api/forms', () => ({
  getFormDetails: vi.fn(),
  getFormResponses: vi.fn(),
  updateResponseStatus: vi.fn(),
  updateFormResponseDetails: vi.fn(),
  updateFormAnswer: vi.fn(),
  assignFormResponse: vi.fn(),
  createUserFromFormResponse: vi.fn(),
}))

vi.mock('../api/entrenador', () => ({
  getEntrenadorsList: vi.fn().mockResolvedValue([{ id: 'coach-1', nom: 'Coach One' }]),
}))

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'coach-1', nom: 'Coach', cognoms: 'One', email: 'coach@example.com', rol: 'entrenador' },
  }),
}))

const mockForm: FormWithQuestions = {
  id: 'form-1',
  titol: 'Onboarding Trail',
  descripcio: 'Formulari inicial',
  imatges: [],
  tags: [],
  actiu: true,
  notificar_entrenadors: false,
  created_at: '2026-12-01T10:00:00Z',
  responses_count: 1,
  questions: [
    {
      id: 'q-1',
      form_id: 'form-1',
      pregunta: 'Quina és la teva experiència?',
      tipus: 'textarea',
      opcions: null,
      obligatori: true,
      ordre: 1,
      imatges: [],
      created_at: '2026-12-01T10:00:00Z',
    },
    {
      id: 'q-2',
      form_id: 'form-1',
      pregunta: 'Objectiu principal?',
      tipus: 'text',
      opcions: null,
      obligatori: false,
      ordre: 2,
      imatges: [],
      created_at: '2026-12-01T10:00:00Z',
    },
  ],
}

const createMockResponses = (): FormResponseWithAnswers[] => [
  {
    id: 'resp-1',
    form_id: 'form-1',
    nom_candidat: 'Anna Puig',
    email_candidat: 'anna@example.com',
    telefon_candidat: '600111222',
    estat: 'pendent',
    is_interesting: false,
    comentari: 'Perfil interessant',
    atleta_id: null,
    entrenador_id: 'coach-1',
    atleta_nom: null,
    entrenador_nom: 'Coach One',
    created_at: '2026-12-10T10:00:00Z',
    answers: [
      {
        id: 'ans-1',
        response_id: 'resp-1',
        question_id: 'q-1',
        valor: '5 anys fent curses de muntanya',
        is_interesting: false,
        comentari: null,
        created_at: '2026-12-10T10:00:00Z',
      },
      {
        id: 'ans-2',
        response_id: 'resp-1',
        question_id: 'q-2',
        valor: 'Ultra Pirineu',
        is_interesting: false,
        comentari: 'Comentari antic',
        created_at: '2026-12-10T10:00:00Z',
      },
    ],
  },
]

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/entrenador/forms/form-1/responses']}>
      <Routes>
        <Route path="/entrenador/forms/:id/responses" element={<FormResponsesPage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('FormResponsesPage per-answer stars and comments', () => {
  beforeAll(async () => {
    await initI18n()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(formsApi.getFormDetails).mockResolvedValue(mockForm)
    vi.mocked(formsApi.getFormResponses).mockResolvedValue(createMockResponses())
    vi.mocked(formsApi.updateFormAnswer).mockResolvedValue(undefined)
    vi.mocked(formsApi.updateFormResponseDetails).mockResolvedValue(undefined)
  })

  it('displays answer stars and prefilled comments when opening candidate detail modal', async () => {
    renderPage()

    await waitFor(() => {
      expect(screen.getByText('Anna Puig')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Veure' }))

    await waitFor(() => {
      expect(screen.getByText('5 anys fent curses de muntanya')).toBeTruthy()
      expect(screen.getByText('Ultra Pirineu')).toBeTruthy()
    })

    const starButtons = screen.getAllByRole('button', { name: 'Marcar resposta com a destacada' })
    expect(starButtons).toHaveLength(2)

    const commentTextareas = screen.getAllByLabelText("Comentari de l'entrenador") as HTMLTextAreaElement[]
    expect(commentTextareas).toHaveLength(2)
    expect(commentTextareas[0].value).toBe('')
    expect(commentTextareas[1].value).toBe('Comentari antic')
  })

  it('toggles answer star and updates modal state and table badge', async () => {
    renderPage()

    await waitFor(() => {
      expect(screen.getByText('Anna Puig')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Veure' }))

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Marcar resposta com a destacada' })).toHaveLength(2)
    })

    const starButtons = screen.getAllByRole('button', { name: 'Marcar resposta com a destacada' })
    fireEvent.click(starButtons[0])

    await waitFor(() => {
      expect(formsApi.updateFormAnswer).toHaveBeenCalledWith('ans-1', { is_interesting: true })
      expect(screen.getByRole('button', { name: "Treure estrella d'aquesta resposta" })).toBeTruthy()
      expect(screen.getByTitle('1 destacades')).toBeTruthy()
    })
  })

  it('saves a new per-answer comment', async () => {
    renderPage()

    await waitFor(() => {
      expect(screen.getByText('Anna Puig')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Veure' }))

    await waitFor(() => {
      expect(screen.getAllByLabelText("Comentari de l'entrenador")).toHaveLength(2)
    })

    const commentTextareas = screen.getAllByLabelText("Comentari de l'entrenador")
    fireEvent.change(commentTextareas[0], { target: { value: 'Bona base aeròbica' } })

    const saveButtons = screen.getAllByRole('button', { name: 'Desar' })
    fireEvent.click(saveButtons[0])

    await waitFor(() => {
      expect(formsApi.updateFormAnswer).toHaveBeenCalledWith('ans-1', { comentari: 'Bona base aeròbica' })
    })
  })

  it('sends empty string instead of null when clearing answer and global comments', async () => {
    renderPage()

    await waitFor(() => {
      expect(screen.getByText('Anna Puig')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Veure' }))

    await waitFor(() => {
      expect(screen.getAllByLabelText("Comentari de l'entrenador")).toHaveLength(2)
    })

    const commentTextareas = screen.getAllByLabelText("Comentari de l'entrenador")
    fireEvent.change(commentTextareas[1], { target: { value: '   ' } })

    const saveButtons = screen.getAllByRole('button', { name: 'Desar' })
    fireEvent.click(saveButtons[1])

    await waitFor(() => {
      expect(formsApi.updateFormAnswer).toHaveBeenCalledWith('ans-2', { comentari: '' })
    })

    const globalTextarea = screen.getByLabelText("Anotacions internes de l'entrenador")
    fireEvent.change(globalTextarea, { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Desar observacions' }))

    await waitFor(() => {
      expect(formsApi.updateFormResponseDetails).toHaveBeenCalledWith('resp-1', { comentari: '' })
    })
  })
})
