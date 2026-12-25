import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ConfirmModal } from '../components/ConfirmModal'

export interface ConfirmOptions {
  title?: string
  message: string
  confirmText?: string
  cancelText?: string
  variant?: 'danger' | 'warning' | 'info' | 'success'
}

export interface AlertOptions {
  title?: string
  message: string
  confirmText?: string
  variant?: 'danger' | 'warning' | 'info' | 'success'
}

interface DialogEntry {
  kind: 'confirm' | 'alert'
  title?: string
  message: string
  confirmText?: string
  cancelText?: string
  variant: 'danger' | 'warning' | 'info' | 'success'
  resolveConfirm?: (result: boolean) => void
  resolveAlert?: () => void
}

interface DialogContextType {
  confirm: (opts: string | ConfirmOptions) => Promise<boolean>
  alert: (opts: string | AlertOptions) => Promise<void>
}

const DialogContext = createContext<DialogContextType | undefined>(undefined)

export const DialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useTranslation()
  const queueRef = useRef<DialogEntry[]>([])
  const activeRef = useRef<DialogEntry | null>(null)
  const [active, setActive] = useState<DialogEntry | null>(null)

  const showNext = useCallback(() => {
    const next = queueRef.current.shift() ?? null
    activeRef.current = next
    setActive(next)
  }, [])

  const enqueue = useCallback((entry: DialogEntry) => {
    if (!activeRef.current) {
      activeRef.current = entry
      setActive(entry)
    } else {
      queueRef.current.push(entry)
    }
  }, [])

  const confirm = useCallback(
    (opts: string | ConfirmOptions): Promise<boolean> => {
      const normalized: ConfirmOptions = typeof opts === 'string' ? { message: opts } : opts
      return new Promise<boolean>(resolve => {
        enqueue({
          kind: 'confirm',
          title: normalized.title,
          message: normalized.message,
          confirmText: normalized.confirmText,
          cancelText: normalized.cancelText,
          variant: normalized.variant ?? 'warning',
          resolveConfirm: resolve,
        })
      })
    },
    [enqueue]
  )

  const alert = useCallback(
    (opts: string | AlertOptions): Promise<void> => {
      const normalized: AlertOptions = typeof opts === 'string' ? { message: opts } : opts
      return new Promise<void>(resolve => {
        enqueue({
          kind: 'alert',
          title: normalized.title,
          message: normalized.message,
          confirmText: normalized.confirmText,
          variant: normalized.variant ?? 'danger',
          resolveAlert: resolve,
        })
      })
    },
    [enqueue]
  )

  const handleConfirm = useCallback(() => {
    const current = activeRef.current
    if (!current) return
    showNext()
    if (current.kind === 'confirm') current.resolveConfirm?.(true)
    else current.resolveAlert?.()
  }, [showNext])

  const handleCancel = useCallback(() => {
    const current = activeRef.current
    if (!current) return
    showNext()
    if (current.kind === 'confirm') current.resolveConfirm?.(false)
    else current.resolveAlert?.()
  }, [showNext])

  const value = useMemo(() => ({ confirm, alert }), [confirm, alert])

  return (
    <DialogContext.Provider value={value}>
      {children}
      <ConfirmModal
        isOpen={active !== null}
        title={
          active?.title ??
          (active?.kind === 'alert' ? t('errors.unexpected') : t('common.confirm'))
        }
        message={active?.message ?? ''}
        confirmText={
          active?.confirmText ??
          (active?.kind === 'alert' ? t('common.close') : t('common.confirm'))
        }
        cancelText={active?.cancelText ?? t('common.cancel')}
        variant={active?.variant ?? 'warning'}
        hideCancel={active?.kind === 'alert'}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </DialogContext.Provider>
  )
}

export const useDialog = (): DialogContextType => {
  const ctx = useContext(DialogContext)
  if (!ctx) {
    throw new Error('useDialog must be used within a DialogProvider')
  }
  return ctx
}
