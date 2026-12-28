import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import api from '../api/client'
import { getApiErrorMessage } from '../utils/errors'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { Lock, Mail, Loader2, CheckCircle2, ArrowLeft } from 'lucide-react'

export const LoginPage: React.FC = () => {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [forgotMode, setForgotMode] = useState(false)
  const [resetSent, setResetSent] = useState(false)

  const { login } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (forgotMode) {
      if (!email) {
        setError(t('auth.missingFields'))
        return
      }
      setLoading(true)
      setError(null)
      try {
        await api.post('/auth/recover-password', { email })
        setResetSent(true)
      } catch (err: unknown) {
        setError(getApiErrorMessage(err, t('errors.unexpected')))
      } finally {
        setLoading(false)
      }
      return
    }

    if (!email || !password) {
      setError(t('auth.missingFields'))
      return
    }

    setLoading(true)
    setError(null)

    try {
      const res = await api.post('/auth/login', { email, password })
      if (res.data.usuari) {
        login(res.data.token || 'cookie', res.data.usuari)
        if (res.data.usuari.rol === 'entrenador' || res.data.usuari.rol === 'admin') {
          navigate('/dashboard')
        } else {
          navigate('/calendar')
        }
      }
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, t('auth.invalidCredentials')))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-bg-base">
      <div className="glass-card w-full max-w-md p-8 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-brand-500 to-rose-600" />
        <div className="flex justify-end mb-2">
          <LanguageSwitcher compact />
        </div>

        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center mb-4">
            <img src="/logo.png" alt="TrainEE" className="h-14 w-auto drop-shadow-sm" />
          </div>
          <h1 className="text-2xl font-bold text-text-primary tracking-tight">TrainEE</h1>
          <p className="text-text-secondary text-sm mt-2">
            {forgotMode ? t('auth.resetLinkSent') : t('auth.loginSubtitle')}
          </p>
        </div>

        {error && (
          <div className="mb-6 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-rose-500 flex-shrink-0" />
            {error}
          </div>
        )}

        {forgotMode && resetSent ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{t('auth.resetLinkSent')}</span>
            </div>
            <button
              type="button"
              onClick={() => { setForgotMode(false); setResetSent(false); setError(null) }}
              className="w-full py-2.5 px-4 border border-border rounded-xl text-sm font-semibold text-text-primary hover:bg-bg-hover flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              {t('auth.backToLogin')}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-bold text-text-secondary uppercase tracking-wider mb-1.5">
                {t('auth.email')}
              </label>
              <div className="relative">
                <Mail className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('auth.emailPlaceholder')}
                  required
                  className="w-full pl-10 pr-4 py-2.5 bg-white border border-border rounded-xl text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all text-sm"
                />
              </div>
            </div>

            {!forgotMode && (
              <div>
                <label htmlFor="login-password" className="block text-xs font-bold text-text-secondary uppercase tracking-wider mb-1.5">
                  {t('auth.password')}
                </label>
                <div className="relative">
                  <Lock className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
                  <input
                    id="login-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-border rounded-xl text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all text-sm"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-3 px-4 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-xl transition-all shadow-md hover:shadow-lg active:scale-[0.99] disabled:opacity-50 flex items-center justify-center gap-2 text-sm uppercase tracking-wider"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> {t('auth.verifying')}
                </>
              ) : (
                forgotMode ? t('auth.sendResetLink') : t('auth.enter')
              )}
            </button>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => { setForgotMode((v) => !v); setResetSent(false); setError(null) }}
                className="text-xs font-semibold text-brand-600 hover:underline"
              >
                {forgotMode ? t('auth.backToLogin') : t('auth.forgotPassword')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
