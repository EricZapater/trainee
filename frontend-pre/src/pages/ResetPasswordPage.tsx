import React, { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Lock, Loader2, CheckCircle2, ArrowLeft } from 'lucide-react'
import api from '../api/client'
import { getApiErrorMessage } from '../utils/errors'
import { LanguageSwitcher } from '../components/LanguageSwitcher'

export const ResetPasswordPage: React.FC = () => {
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  const token = (searchParams.get('token') || '').trim()

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!token) {
      setError(t('auth.resetMissingToken'))
      return
    }
    if (newPassword.length < 6) {
      setError(t('auth.passwordMinLength'))
      return
    }
    if (newPassword !== confirmPassword) {
      setError(t('auth.passwordsMismatch'))
      return
    }
    setLoading(true)
    try {
      await api.post('/auth/reset-password', { token, new_password: newPassword })
      setSuccess(true)
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, t('errors.unexpected')))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-bg-base">
      <div className="glass-card w-full max-w-md p-8 relative overflow-hidden space-y-6">
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-brand-500 to-rose-600" />
        <div className="flex justify-end">
          <LanguageSwitcher compact />
        </div>

        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-text-primary">{t('auth.resetTitle')}</h1>
          <p className="text-text-secondary text-sm">{t('auth.resetSubtitle')}</p>
        </div>

        {success ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{t('auth.resetSuccess')}</span>
            </div>
            <Link
              to="/login"
              className="w-full py-2.5 px-4 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-xl flex items-center justify-center gap-2 text-sm"
            >
              <ArrowLeft className="w-4 h-4" />
              {t('auth.backToLogin')}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {(!token || error) && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {error || t('auth.resetMissingToken')}
              </div>
            )}

            <div>
              <label htmlFor="reset-new-password" className="block text-xs font-bold text-text-secondary uppercase tracking-wider mb-1.5">
                {t('auth.newPassword')}
              </label>
              <input
                id="reset-new-password"
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-2.5 bg-white border border-border rounded-xl text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 text-sm"
              />
            </div>

            <div>
              <label htmlFor="reset-confirm-password" className="block text-xs font-bold text-text-secondary uppercase tracking-wider mb-1.5">
                {t('auth.confirmPassword')}
              </label>
              <input
                id="reset-confirm-password"
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-2.5 bg-white border border-border rounded-xl text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !token}
              className="w-full py-3 px-4 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-xl disabled:opacity-50 flex items-center justify-center gap-2 text-sm"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t('auth.resetSubmit')}</span>
            </button>

            <div className="text-center pt-1">
              <Link to="/login" className="text-xs font-semibold text-brand-600 hover:underline inline-flex items-center gap-1">
                <ArrowLeft className="w-3.5 h-3.5" /> {t('auth.backToLogin')}
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
