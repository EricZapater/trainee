import React from 'react'
import { useTranslation } from 'react-i18next'
import { Globe } from 'lucide-react'
import { changeAppLanguage, LANG_STORAGE_KEY, langToBackendIdioma, type AppLang } from '../i18n'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'

const LANGUAGES: Array<{ code: AppLang; label: string }> = [
  { code: 'ca', label: 'CA' },
  { code: 'es', label: 'ES' },
  { code: 'en', label: 'EN' },
]

export const LanguageSwitcher: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { i18n, t } = useTranslation()
  const { isAuthenticated } = useAuth()
  const current = (i18n.language || 'ca').slice(0, 2) as AppLang

  const handleChange = async (lang: AppLang) => {
    await changeAppLanguage(lang)
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang)
    } catch {
      // Ignore storage errors
    }
    if (isAuthenticated) {
      try {
        await api.patch('/usuaris/me/idioma', { idioma: langToBackendIdioma(lang) })
      } catch {
        // Non-blocking UI preference sync
      }
    }
  }

  return (
    <div
      className="inline-flex items-center gap-1 rounded-xl border border-border bg-white px-1.5 py-1"
      role="group"
      aria-label={t('common.language')}
    >
      {!compact && <Globe className="w-3.5 h-3.5 text-text-muted ml-0.5" />}
      {LANGUAGES.map((item) => {
        const active = current === item.code
        return (
          <button
            key={item.code}
            type="button"
            onClick={() => void handleChange(item.code)}
            className={`px-1.5 py-0.5 rounded-lg text-[11px] font-bold transition-colors ${
              active
                ? 'bg-brand-500 text-white'
                : 'text-text-secondary hover:bg-bg-hover'
            }`}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
