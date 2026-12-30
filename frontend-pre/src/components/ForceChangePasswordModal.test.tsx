import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { initI18n } from '../i18n'
import { ForceChangePasswordModal } from './ForceChangePasswordModal'
import api from '../api/client'

const mockRefreshUser = vi.fn().mockResolvedValue(undefined)
const mockLogout = vi.fn()

vi.mock('../api/client', () => ({
  default: {
    post: vi.fn(),
  },
}))

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'u-onboard-1',
      nom: 'Joan',
      cognoms: 'Test',
      email: 'joan@example.com',
      rol: 'atleta',
      actiu: true,
      must_change_password: true,
    },
    refreshUser: mockRefreshUser,
    logout: mockLogout,
    isAdminImpersonating: false,
  }),
}))

describe('ForceChangePasswordModal', () => {
  beforeAll(async () => {
    await initI18n()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.post).mockResolvedValue({ data: { message: 'ok' } })
  })

  it('does not block /legal-consent even when must_change_password is true', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/legal-consent']}>
        <ForceChangePasswordModal />
      </MemoryRouter>
    )

    expect(container.firstChild).toBeNull()
  })

  it('renders on app routes, submits password change, and refreshes user', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <ForceChangePasswordModal />
      </MemoryRouter>
    )

    expect(screen.getByLabelText(/Contrasenya temporal/i)).toBeTruthy()

    fireEvent.change(screen.getByLabelText(/Contrasenya temporal/i), { target: { value: 'TempPass123!' } })
    fireEvent.change(screen.getByLabelText(/^Nova contrasenya/i), { target: { value: 'NewStrong123!' } })
    fireEvent.change(screen.getByLabelText(/Repeteix la nova contrasenya/i), { target: { value: 'NewStrong123!' } })

    fireEvent.click(screen.getByRole('button', { name: /Guardar i entrar a TrainEE/i }))

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/auth/change-password', {
        old_password: 'TempPass123!',
        new_password: 'NewStrong123!',
      })
    })

    await waitFor(() => {
      expect(mockRefreshUser).toHaveBeenCalledTimes(1)
    })
  })
})
