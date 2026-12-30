import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { initI18n } from '../i18n'
import { ProfilePage } from './ProfilePage'
import api from '../api/client'

vi.mock('../api/client', () => ({
  default: {
    post: vi.fn(),
    patch: vi.fn(),
  },
}))

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'u-1',
      nom: 'Arnau',
      cognoms: 'Soler',
      email: 'arnau@example.com',
      rol: 'atleta',
      actiu: true,
      idioma: 'CAT',
    },
    refreshUser: vi.fn().mockResolvedValue(undefined),
  }),
}))

vi.mock('../context/DialogContext', () => ({
  useDialog: () => ({
    alert: vi.fn().mockResolvedValue(undefined),
  }),
}))

vi.mock('../api/finances', () => ({
  getMyFiscalProfile: vi.fn().mockResolvedValue(null),
  updateMyFiscalProfile: vi.fn().mockResolvedValue({}),
  listMyFactures: vi.fn().mockResolvedValue([]),
  openFacturaDocument: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('../api/missatges', () => ({
  listPushSubscriptions: vi.fn().mockResolvedValue([]),
  sendTestPush: vi.fn().mockResolvedValue({ sent: 0 }),
}))

vi.mock('../utils/pushNotifications', () => ({
  getPushDeviceStatus: vi.fn().mockResolvedValue({ supported: false, permission: 'default', subscribed: false }),
  subscribeCurrentDeviceToPush: vi.fn(),
  unsubscribeCurrentDeviceFromPush: vi.fn(),
}))

describe('ProfilePage password change', () => {
  beforeAll(async () => {
    await initI18n()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.post).mockResolvedValue({ data: { message: 'ok' } })
  })

  it('sends old_password and new_password to /auth/change-password', async () => {
    render(
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>
    )

    fireEvent.change(screen.getByLabelText('Contrasenya actual'), { target: { value: 'OldPass123!' } })
    fireEvent.change(screen.getByLabelText('Nova contrasenya'), { target: { value: 'NewPass456!' } })
    fireEvent.change(screen.getByLabelText('Confirmar nova contrasenya'), { target: { value: 'NewPass456!' } })

    fireEvent.click(screen.getByRole('button', { name: 'Actualitzar Contrasenya' }))

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/auth/change-password', {
        old_password: 'OldPass123!',
        new_password: 'NewPass456!',
      })
    })
  })
})
