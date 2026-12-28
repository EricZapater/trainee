import React, { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ShieldCheck, FileText, User, Target, Scale, Users, Gavel, ArrowRight, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { getApiErrorMessage } from '../utils/errors'

const POLICY_VERSION = 'v1.0'

function resolveSafeRedirect(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw === '/legal-consent') {
    return '/'
  }
  return raw
}

export const LegalConsentPage: React.FC = () => {
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  const [accepted, setAccepted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!accepted || loading) return
    setLoading(true)
    setErrorMsg('')
    try {
      await api.post('/legal/consent', { version: POLICY_VERSION })
      window.location.href = resolveSafeRedirect(searchParams.get('redirect'))
    } catch (err: unknown) {
      setErrorMsg(getApiErrorMessage(err, t('legal.saveError')))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white max-w-3xl w-full p-6 sm:p-8 shadow-lg rounded-2xl border border-slate-200 space-y-6"
      >
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">{t('legal.title')}</h1>
          <p className="text-slate-600 text-sm sm:text-base">
            {t('legal.subtitle')}
          </p>
        </div>

        <div className="space-y-4">
          <h2 className="font-bold text-base sm:text-lg text-slate-900 border-b border-slate-200 pb-2 flex items-center gap-2">
            <FileText className="w-5 h-5 text-brand-600" />
            {t('legal.sectionTitle')}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <User className="w-4 h-4 text-brand-600" /> {t('legal.controllerTitle')}
              </div>
              <p className="text-slate-600 text-xs leading-relaxed">{t('legal.controllerBody')}</p>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Target className="w-4 h-4 text-brand-600" /> {t('legal.purposeTitle')}
              </div>
              <p className="text-slate-600 text-xs leading-relaxed">{t('legal.purposeBody')}</p>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Scale className="w-4 h-4 text-brand-600" /> {t('legal.basisTitle')}
              </div>
              <p className="text-slate-600 text-xs leading-relaxed">{t('legal.basisBody')}</p>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Users className="w-4 h-4 text-brand-600" /> {t('legal.recipientsTitle')}
              </div>
              <p className="text-slate-600 text-xs leading-relaxed">{t('legal.recipientsBody')}</p>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1 md:col-span-2">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Gavel className="w-4 h-4 text-brand-600" /> {t('legal.rightsTitle')}
              </div>
              <p className="text-slate-600 text-xs leading-relaxed">{t('legal.rightsBody')}</p>
            </div>
          </div>
        </div>

        <label
          htmlFor="acceptPolicy"
          className="flex items-start gap-3 p-4 bg-brand-50 rounded-xl border border-brand-200 cursor-pointer select-none"
        >
          <input
            id="acceptPolicy"
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          />
          <span className="text-slate-800 font-medium text-xs sm:text-sm leading-relaxed">
            {t('legal.acceptLabel')}
          </span>
        </label>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!accepted || loading}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm transition-colors disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>{t('common.continue')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  )
}
