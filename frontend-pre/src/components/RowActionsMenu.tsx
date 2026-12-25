import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { MoreHorizontal } from 'lucide-react'
import { safeExternalUrl } from '../utils/url'

export interface RowActionItem {
  key: string
  label: string
  icon?: React.ReactNode
  onClick?: () => void
  href?: string
  target?: string
  tone?: 'default' | 'emerald' | 'amber' | 'indigo' | 'danger'
  disabled?: boolean
  dividerBefore?: boolean
}

interface RowActionsMenuProps {
  items: RowActionItem[]
  ariaLabel?: string
}

const TONE_CLASS: Record<NonNullable<RowActionItem['tone']>, string> = {
  default: 'text-slate-700 hover:bg-slate-50',
  emerald: 'text-emerald-700 hover:bg-emerald-50',
  amber: 'text-amber-700 hover:bg-amber-50',
  indigo: 'text-indigo-700 hover:bg-indigo-50',
  danger: 'text-rose-700 hover:bg-rose-50'
}

export const RowActionsMenu: React.FC<RowActionsMenuProps> = ({ items, ariaLabel }) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState<{ right: number; top?: number; bottom?: number }>({ right: 16, top: 0 })
  const btnRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node | null
      if (btnRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return
      }
      setOpen(false)
    }

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }

    const handleClose = () => setOpen(false)

    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    window.addEventListener('scroll', handleClose, { capture: true })
    window.addEventListener('resize', handleClose)

    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
      window.removeEventListener('scroll', handleClose, { capture: true })
      window.removeEventListener('resize', handleClose)
    }
  }, [open])

  if (items.length === 0) return null

  const toggle = () => {
    if (open) {
      setOpen(false)
      return
    }
    const rect = btnRef.current?.getBoundingClientRect()
    if (!rect) {
      setOpen(true)
      return
    }
    const right = Math.max(8, window.innerWidth - rect.right)
    const estHeight = items.length * 36 + 16
    if (window.innerHeight - rect.bottom < estHeight && rect.top > estHeight) {
      setCoords({ right, bottom: window.innerHeight - rect.top + 6, top: undefined })
    } else {
      setCoords({ right, top: rect.bottom + 6, bottom: undefined })
    }
    setOpen(true)
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-label={ariaLabel || t('common.moreActions')}
        aria-expanded={open}
        title={ariaLabel || t('common.moreActions')}
        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors inline-flex items-center justify-center"
      >
        <MoreHorizontal className="w-3.5 h-3.5" />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: 'fixed',
              zIndex: 85,
              right: coords.right,
              top: coords.top,
              bottom: coords.bottom
            }}
            className="min-w-[180px] py-1.5 bg-white border border-slate-200 rounded-xl shadow-xl text-xs"
          >
            {items.map((item, idx) => {
              const toneClass = TONE_CLASS[item.tone || 'default']
              const baseClass = `w-full px-3 py-2 text-left font-bold flex items-center gap-2 transition-colors ${toneClass} ${
                item.disabled ? 'opacity-50 pointer-events-none' : ''
              }`

              return (
                <React.Fragment key={item.key}>
                  {item.dividerBefore && idx > 0 && <div className="my-1 border-t border-slate-100" />}
                  {item.href && safeExternalUrl(item.href) ? (
                    <a
                      role="menuitem"
                      href={safeExternalUrl(item.href)}
                      target={item.target || '_blank'}
                      rel="noopener noreferrer"
                      onClick={() => setOpen(false)}
                      className={baseClass}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </a>
                  ) : (
                    <button
                      role="menuitem"
                      type="button"
                      disabled={item.disabled}
                      onClick={() => {
                        setOpen(false)
                        item.onClick?.()
                      }}
                      className={baseClass}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  )}
                </React.Fragment>
              )
            })}
          </div>,
          document.body
        )}
    </>
  )
}
