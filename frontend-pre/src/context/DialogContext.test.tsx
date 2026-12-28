import React, { useState } from 'react'
import { beforeAll, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { initI18n } from '../i18n'
import { DialogProvider, useDialog } from './DialogContext'

const Harness: React.FC = () => {
  const { confirm, alert: showAlert } = useDialog()
  const [result, setResult] = useState('idle')

  return (
    <div>
      <button
        type="button"
        onClick={async () => {
          const ok = await confirm({ message: 'Are you sure?', variant: 'danger' })
          setResult(ok ? 'confirmed' : 'cancelled')
        }}
      >
        open-confirm
      </button>
      <button
        type="button"
        onClick={async () => {
          await showAlert('Something failed')
          setResult('alert-closed')
        }}
      >
        open-alert
      </button>
      <span data-testid="result">{result}</span>
    </div>
  )
}

describe('DialogContext', () => {
  beforeAll(async () => {
    await initI18n()
  })

  it('resolves confirm to true when confirmed', async () => {
    render(
      <DialogProvider>
        <Harness />
      </DialogProvider>
    )

    fireEvent.click(screen.getByText('open-confirm'))
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText('Are you sure?')).toBeTruthy()

    const buttons = screen.getAllByRole('button')
    const confirmBtn = buttons[buttons.length - 1]
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(screen.getByTestId('result').textContent).toBe('confirmed')
    })
  })

  it('resolves confirm to false on cancel and Escape', async () => {
    render(
      <DialogProvider>
        <Harness />
      </DialogProvider>
    )

    fireEvent.click(screen.getByText('open-confirm'))
    fireEvent.click(screen.getByText('Cancel·lar'))
    await waitFor(() => {
      expect(screen.getByTestId('result').textContent).toBe('cancelled')
    })

    fireEvent.click(screen.getByText('open-confirm'))
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => {
      expect(screen.getByTestId('result').textContent).toBe('cancelled')
    })
  })

  it('renders alert without cancel button and resolves on close', async () => {
    render(
      <DialogProvider>
        <Harness />
      </DialogProvider>
    )

    fireEvent.click(screen.getByText('open-alert'))
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText('Something failed')).toBeTruthy()
    expect(screen.queryByText('Cancel·lar')).toBeNull()

    fireEvent.click(screen.getByText('Tancar'))
    await waitFor(() => {
      expect(screen.getByTestId('result').textContent).toBe('alert-closed')
    })
  })
})
