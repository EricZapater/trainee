import React, { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useDialog } from '../context/DialogContext'
import { backendIdiomaToLang, changeAppLanguage, LANG_STORAGE_KEY } from '../i18n'
import { getApiErrorMessage } from '../utils/errors'
import { 
  Mail, 
  FileText, 
  Download, 
  Save, 
  CheckCircle2, 
  AlertCircle, 
  Building2, 
  Lock, 
  Loader2,
  Sparkles,
  Globe,
  Bell,
  Smartphone
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { listPushSubscriptions, sendTestPush, type PushSubscriptionItem } from '../api/missatges'
import {
  getPushDeviceStatus,
  subscribeCurrentDeviceToPush,
  unsubscribeCurrentDeviceFromPush,
  type PushDeviceStatus
} from '../utils/pushNotifications'
import { 
  getMyFiscalProfile, 
  updateMyFiscalProfile, 
  listMyFactures,
  openFacturaDocument,
  type FinClient, 
  type FinFacturaVenda 
} from '../api/finances'
import api from '../api/client'

export const ProfilePage: React.FC = () => {
  const { t } = useTranslation()
  const { alert: showAlert } = useDialog()
  const { user, refreshUser } = useAuth()
  const [selectedIdioma, setSelectedIdioma] = useState<'CAT' | 'ESP' | 'ENG'>(
    (user?.idioma === 'ESP' || user?.idioma === 'ENG' ? user.idioma : 'CAT')
  )
  const [savingIdioma, setSavingIdioma] = useState(false)
  const [idiomaSuccess, setIdiomaSuccess] = useState(false)

  // Estat de notificacions push al mòbil / dispositiu
  const [pushStatus, setPushStatus] = useState<PushDeviceStatus | null>(null)
  const [pushSubs, setPushSubs] = useState<PushSubscriptionItem[]>([])
  const [pushBusy, setPushBusy] = useState(false)
  const [pushFeedback, setPushFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null)

  const loadPushInfo = async () => {
    try {
      const [status, subs] = await Promise.all([
        getPushDeviceStatus(),
        listPushSubscriptions().catch(() => [])
      ])
      setPushStatus(status)
      setPushSubs(subs)
    } catch {
      // Silenciós
    }
  }

  useEffect(() => {
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return loadPushInfo()
    })
    return () => {
      cancelled = true
    }
  }, [])

  const handleTogglePush = async () => {
    setPushBusy(true)
    setPushFeedback(null)
    try {
      if (pushStatus?.subscribed) {
        const next = await unsubscribeCurrentDeviceFromPush()
        setPushStatus(next)
        setPushFeedback({ text: t('profile.pushDisabledToast'), type: 'success' })
      } else {
        const next = await subscribeCurrentDeviceToPush()
        setPushStatus(next)
        setPushFeedback({ text: t('profile.pushEnabledToast'), type: 'success' })
      }
      const subs = await listPushSubscriptions().catch(() => [])
      setPushSubs(subs)
    } catch (err: unknown) {
      setPushFeedback({ text: err instanceof Error ? err.message : t('profile.pushToggleError'), type: 'error' })
    } finally {
      setPushBusy(false)
    }
  }

  const handleSendTestPush = async () => {
    setPushBusy(true)
    setPushFeedback(null)
    try {
      const res = await sendTestPush()
      setPushFeedback({
        text: t('profile.pushTestSent', { count: res.sent }),
        type: 'success'
      })
    } catch (err: unknown) {
      setPushFeedback({
        text: getApiErrorMessage(err, t('profile.pushTestError')),
        type: 'error'
      })
    } finally {
      setPushBusy(false)
    }
  }

  const [prevUserIdioma, setPrevUserIdioma] = useState(user?.idioma)
  if (user?.idioma !== prevUserIdioma) {
    setPrevUserIdioma(user?.idioma)
    if (user?.idioma === 'CAT' || user?.idioma === 'ESP' || user?.idioma === 'ENG') {
      setSelectedIdioma(user.idioma)
    }
  }

  const handleChangeIdioma = async (lang: 'CAT' | 'ESP' | 'ENG') => {
    setSavingIdioma(true)
    setIdiomaSuccess(false)
    try {
      await api.patch('/usuaris/me/idioma', { idioma: lang })
      setSelectedIdioma(lang)
      const nextAppLang = backendIdiomaToLang(lang)
      void changeAppLanguage(nextAppLang)
      try {
        window.localStorage.setItem(LANG_STORAGE_KEY, nextAppLang)
      } catch {
        // Ignore storage errors
      }
      await refreshUser()
      setIdiomaSuccess(true)
      setTimeout(() => setIdiomaSuccess(false), 3000)
    } catch (err) {
      console.error('Error actualitzant idioma:', err)
    } finally {
      setSavingIdioma(false)
    }
  }
  
  const [fiscalData, setFiscalData] = useState<Partial<FinClient>>({
    nom_fiscal: '',
    tipus_id_fiscal: 'NIF',
    nif_cif: '',
    adreca: '',
    cp: '',
    poblacio: '',
    provincia: '',
    pais: 'Espanya',
    email: '',
    telefon: '',
    notes: ''
  })
  const [invoices, setInvoices] = useState<FinFacturaVenda[]>([])
  const [loading, setLoading] = useState(true)
  const [savingFiscal, setSavingFiscal] = useState(false)
  const [fiscalSuccess, setFiscalSuccess] = useState(false)
  const [fiscalError, setFiscalError] = useState<string | null>(null)

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)
  const [passwordSuccess, setPasswordSuccess] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      try {
        const [fData, invList] = await Promise.all([
          getMyFiscalProfile().catch(() => null),
          listMyFactures().catch(() => [])
        ])
        if (cancelled) return
        if (fData) {
          setFiscalData({
            nom_fiscal: fData.nom_fiscal || `${user?.nom || ''} ${user?.cognoms || ''}`.trim(),
            tipus_id_fiscal: fData.tipus_id_fiscal || 'NIF',
            nif_cif: fData.nif_cif || '',
            adreca: fData.adreca || '',
            cp: fData.cp || '',
            poblacio: fData.poblacio || '',
            provincia: fData.provincia || '',
            pais: fData.pais || 'Espanya',
            email: fData.email || user?.email || '',
            telefon: fData.telefon || '',
            notes: fData.notes || ''
          })
        } else {
          setFiscalData(prev => ({
            ...prev,
            nom_fiscal: `${user?.nom || ''} ${user?.cognoms || ''}`.trim(),
            email: user?.email || ''
          }))
        }
        setInvoices(invList || [])
      } catch (err) {
        console.error('Error carregant dades del perfil:', err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [user?.nom, user?.cognoms, user?.email])

  const handleSaveFiscal = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingFiscal(true)
    setFiscalSuccess(false)
    setFiscalError(null)

    try {
      await updateMyFiscalProfile(fiscalData)
      setFiscalSuccess(true)
      setTimeout(() => setFiscalSuccess(false), 4000)
    } catch (err: unknown) {
      setFiscalError(getApiErrorMessage(err, t('profile.fiscalSaveError')))
    } finally {
      setSavingFiscal(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword !== confirmPassword) {
      setPasswordError(t('profile.passwordMismatch'))
      return
    }
    if (newPassword.length < 6) {
      setPasswordError(t('profile.passwordMinLength'))
      return
    }

    setSavingPassword(true)
    setPasswordSuccess(false)
    setPasswordError(null)

    try {
      await api.post('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword
      })
      setPasswordSuccess(true)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setTimeout(() => setPasswordSuccess(false), 4000)
    } catch (err: unknown) {
      setPasswordError(getApiErrorMessage(err, t('profile.passwordChangeError')))
    } finally {
      setSavingPassword(false)
    }
  }

  const downloadPdf = async (facturaId: string) => {
    try {
      await openFacturaDocument(facturaId)
    } catch {
      await showAlert(t('profile.pdfOpenError'))
    }
  }

  return (
    <div className="space-y-8 animate-fade-in pb-16">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-brand-600 to-brand-400 text-white font-extrabold text-2xl flex items-center justify-center shadow-md">
            {user?.nom?.charAt(0) || 'U'}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-black text-text-primary">
                {user?.nom} {user?.cognoms}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold capitalize bg-brand-50 text-brand-700 border border-brand-200">
                {user?.rol}
              </span>
              {user?.es_administracio && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> {t('profile.adminBadge')}
                </span>
              )}
            </div>
            <p className="text-sm text-text-secondary mt-0.5 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-text-muted" /> {user?.email}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Language, Fiscal Data & Security */}
        <div className="lg:col-span-1 space-y-6">
          {/* Selector d'idioma per a tots els rols */}
          <div className="glass-card p-6 rounded-2xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-indigo-600" />
                <h2 className="text-base font-bold text-text-primary">{t('profile.languageTitle')}</h2>
              </div>
              {idiomaSuccess && (
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  {t('profile.languageSaved')}
                </span>
              )}
            </div>
            <p className="text-xs text-text-secondary">
              {t('profile.languageDesc')}
            </p>
            <div className="grid grid-cols-3 gap-2 pt-1">
              {([
                { code: 'CAT', label: 'Català' },
                { code: 'ESP', label: 'Español' },
                { code: 'ENG', label: 'English' }
              ] as const).map(opt => (
                <button
                  key={opt.code}
                  type="button"
                  disabled={savingIdioma}
                  onClick={() => handleChangeIdioma(opt.code)}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold border-2 transition ${
                    selectedIdioma === opt.code
                      ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                      : 'border-border bg-bg-surface text-text-secondary hover:border-indigo-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Notificacions al Mòbil (Web Push) */}
          <div className="glass-card p-6 rounded-2xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-brand-500" />
                <h2 className="text-base font-bold text-text-primary">{t('profile.pushTitle')}</h2>
              </div>
              {pushStatus && (
                <span
                  className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                    pushStatus.subscribed
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {pushStatus.subscribed ? t('profile.pushActive') : t('profile.pushInactive')}
                </span>
              )}
            </div>

            <p className="text-xs text-text-secondary">
              {t('profile.pushDesc')}
              {pushSubs.length > 0 && t('profile.pushDevices', { count: pushSubs.length })}
            </p>

            {pushStatus?.requiresIOSHomeScreen && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-1">
                <p className="font-black flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-amber-600" />
                  {t('profile.iosWarningTitle')}
                </p>
                <p>
                  {t('profile.iosWarningBody')}
                </p>
              </div>
            )}

            {pushFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-bold border ${
                  pushFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {pushFeedback.text}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={pushBusy || !pushStatus?.supported || pushStatus?.requiresIOSHomeScreen}
                onClick={() => void handleTogglePush()}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-extrabold transition disabled:opacity-50 ${
                  pushStatus?.subscribed
                    ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                    : 'bg-brand-500 hover:bg-brand-600 text-white shadow-xs'
                }`}
              >
                {pushBusy
                  ? t('common.processing')
                  : pushStatus?.subscribed
                  ? t('profile.pushDisableBtn')
                  : t('profile.pushEnableBtn')}
              </button>

              {pushSubs.length > 0 && (
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={() => void handleSendTestPush()}
                  className="py-2 px-3 rounded-xl text-xs font-extrabold border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                >
                  {t('profile.pushTestBtn')}
                </button>
              )}
            </div>
          </div>

          {/* Fiscal Profile Form */}
          <div className="glass-card p-6 rounded-2xl">
            <div className="flex items-center gap-2.5 mb-4">
              <Building2 className="w-5 h-5 text-brand-600" />
              <h2 className="text-base font-bold text-text-primary">{t('profile.fiscalTitle')}</h2>
            </div>
            <p className="text-xs text-text-secondary mb-5">
              {t('profile.fiscalDesc')}
            </p>

            {fiscalSuccess && (
              <div className="p-3 mb-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                <span>{t('profile.fiscalSaved')}</span>
              </div>
            )}
            {fiscalError && (
              <div className="p-3 mb-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{fiscalError}</span>
              </div>
            )}

            <form onSubmit={handleSaveFiscal} className="space-y-4">
              <div>
                <label htmlFor="profile-page-profile-fiscal-name" className="block text-xs font-bold text-text-secondary mb-1">
                  {t('profile.fiscalName')}
                </label>
                <input id="profile-page-profile-fiscal-name"
                  type="text"
                  required
                  value={fiscalData.nom_fiscal || ''}
                  onChange={e => setFiscalData(prev => ({ ...prev, nom_fiscal: e.target.value }))}
                  placeholder={t('profile.fiscalNamePlaceholder')}
                  className="w-full text-xs input"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-1">
                  <label htmlFor="profile-page-profile-id-type" className="block text-xs font-bold text-text-secondary mb-1">
                    {t('profile.idType')}
                  </label>
                  <select id="profile-page-profile-id-type"
                    value={fiscalData.tipus_id_fiscal || 'NIF'}
                    onChange={e => setFiscalData(prev => ({ ...prev, tipus_id_fiscal: e.target.value }))}
                    className="w-full text-xs input"
                  >
                    <option value="NIF">NIF/DNI</option>
                    <option value="CIF">CIF</option>
                    <option value="NIE">NIE</option>
                    <option value="Passaport">{t('profile.passport')}</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label htmlFor="profile-page-profile-tax-id" className="block text-xs font-bold text-text-secondary mb-1">
                    {t('profile.taxId')}
                  </label>
                  <input id="profile-page-profile-tax-id"
                    type="text"
                    required
                    value={fiscalData.nif_cif || ''}
                    onChange={e => setFiscalData(prev => ({ ...prev, nif_cif: e.target.value }))}
                    placeholder="12345678X"
                    className="w-full text-xs input uppercase font-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="profile-page-profile-address" className="block text-xs font-bold text-text-secondary mb-1">
                  {t('profile.address')}
                </label>
                <input id="profile-page-profile-address"
                  type="text"
                  value={fiscalData.adreca || ''}
                  onChange={e => setFiscalData(prev => ({ ...prev, adreca: e.target.value }))}
                  placeholder={t('profile.addressPlaceholder')}
                  className="w-full text-xs input"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="profile-page-profile-postal-code" className="block text-xs font-bold text-text-secondary mb-1">
                    {t('profile.postalCode')}
                  </label>
                  <input id="profile-page-profile-postal-code"
                    type="text"
                    value={fiscalData.cp || ''}
                    onChange={e => setFiscalData(prev => ({ ...prev, cp: e.target.value }))}
                    placeholder="08001"
                    className="w-full text-xs input font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="profile-page-profile-city" className="block text-xs font-bold text-text-secondary mb-1">
                    {t('profile.city')}
                  </label>
                  <input id="profile-page-profile-city"
                    type="text"
                    value={fiscalData.poblacio || ''}
                    onChange={e => setFiscalData(prev => ({ ...prev, poblacio: e.target.value }))}
                    placeholder="Barcelona"
                    className="w-full text-xs input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="profile-page-profile-province" className="block text-xs font-bold text-text-secondary mb-1">
                    {t('profile.province')}
                  </label>
                  <input id="profile-page-profile-province"
                    type="text"
                    value={fiscalData.provincia || ''}
                    onChange={e => setFiscalData(prev => ({ ...prev, provincia: e.target.value }))}
                    placeholder="Barcelona"
                    className="w-full text-xs input"
                  />
                </div>
                <div>
                  <label htmlFor="profile-page-profile-country" className="block text-xs font-bold text-text-secondary mb-1">
                    {t('profile.country')}
                  </label>
                  <input id="profile-page-profile-country"
                    type="text"
                    value={fiscalData.pais || 'Espanya'}
                    onChange={e => setFiscalData(prev => ({ ...prev, pais: e.target.value }))}
                    placeholder="Espanya"
                    className="w-full text-xs input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="profile-page-profile-billing-email" className="block text-xs font-bold text-text-secondary mb-1">
                    {t('profile.billingEmail')}
                  </label>
                  <input id="profile-page-profile-billing-email"
                    type="email"
                    value={fiscalData.email || ''}
                    onChange={e => setFiscalData(prev => ({ ...prev, email: e.target.value }))}
                    placeholder="factures@domini.com"
                    className="w-full text-xs input"
                  />
                </div>
                <div>
                  <label htmlFor="profile-page-profile-phone" className="block text-xs font-bold text-text-secondary mb-1">
                    {t('profile.phone')}
                  </label>
                  <input id="profile-page-profile-phone"
                    type="tel"
                    value={fiscalData.telefon || ''}
                    onChange={e => setFiscalData(prev => ({ ...prev, telefon: e.target.value }))}
                    placeholder="+34 600..."
                    className="w-full text-xs input"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingFiscal}
                className="w-full btn-primary py-2.5 text-xs font-bold flex items-center justify-center gap-2 mt-4"
              >
                {savingFiscal ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{t('profile.saveFiscalBtn')}</span>
              </button>
            </form>
          </div>

          {/* Change Password Card */}
          <div className="glass-card p-6 rounded-2xl">
            <div className="flex items-center gap-2.5 mb-4">
              <Lock className="w-5 h-5 text-brand-600" />
              <h2 className="text-base font-bold text-text-primary">{t('profile.securityTitle')}</h2>
            </div>

            {passwordSuccess && (
              <div className="p-3 mb-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                <span>{t('profile.passwordChanged')}</span>
              </div>
            )}
            {passwordError && (
              <div className="p-3 mb-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{passwordError}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label htmlFor="profile-page-profile-current-password" className="block text-xs font-bold text-text-secondary mb-1">
                  {t('profile.currentPassword')}
                </label>
                <input id="profile-page-profile-current-password"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  className="w-full text-xs input"
                />
              </div>

              <div>
                <label htmlFor="profile-page-profile-new-password" className="block text-xs font-bold text-text-secondary mb-1">
                  {t('profile.newPassword')}
                </label>
                <input id="profile-page-profile-new-password"
                  type="password"
                  required
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  className="w-full text-xs input"
                />
              </div>

              <div>
                <label htmlFor="profile-page-profile-confirm-password" className="block text-xs font-bold text-text-secondary mb-1">
                  {t('profile.confirmPassword')}
                </label>
                <input id="profile-page-profile-confirm-password"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  className="w-full text-xs input"
                />
              </div>

              <button
                type="submit"
                disabled={savingPassword}
                className="w-full btn-secondary py-2 text-xs font-bold flex items-center justify-center gap-2 mt-2"
              >
                {savingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                <span>{t('profile.updatePasswordBtn')}</span>
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Invoices History */}
        <div className="lg:col-span-2 space-y-6">
          <div className="glass-card p-6 rounded-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <FileText className="w-5 h-5 text-brand-600" />
                <h2 className="text-base font-bold text-text-primary">{t('profile.invoicesTitle')}</h2>
              </div>
              <span className="text-xs font-bold text-text-secondary bg-bg-surface px-2.5 py-1 rounded-lg border border-border">
                {t('profile.invoicesCount', { count: invoices.length })}
              </span>
            </div>
            <p className="text-xs text-text-secondary mb-5">
              {t('profile.invoicesDesc')}
            </p>

            {loading ? (
              <div className="p-12 text-center text-text-muted">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-brand-500" />
                <p className="text-xs">{t('profile.invoicesLoading')}</p>
              </div>
            ) : invoices.length === 0 ? (
              <div className="p-10 text-center rounded-2xl border-2 border-dashed border-border bg-bg-surface/50">
                <FileText className="w-10 h-10 text-text-muted mx-auto mb-2 opacity-50" />
                <p className="text-sm font-bold text-text-primary">{t('profile.invoicesEmptyTitle')}</p>
                <p className="text-xs text-text-secondary mt-1">
                  {t('profile.invoicesEmptyDesc')}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-bg-surface/60 text-text-muted uppercase text-[10px] font-bold border-b border-border">
                    <tr>
                      <th className="p-3">{t('profile.colInvoice')}</th>
                      <th className="p-3">{t('profile.colDate')}</th>
                      <th className="p-3">{t('profile.colConcept')}</th>
                      <th className="p-3">{t('profile.colUnit')}</th>
                      <th className="p-3 text-right">{t('profile.colTotal')}</th>
                      <th className="p-3 text-right">{t('profile.colPending')}</th>
                      <th className="p-3 text-center">{t('profile.colStatus')}</th>
                      <th className="p-3 text-right">PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {invoices.map(inv => {
                      const isPaid = inv.estat_cobrament === 'pagada'
                      const isPartial = inv.estat_cobrament === 'parcial'
                      const isOverdue = inv.estat_cobrament === 'impagada'
                      const pendentAmt = inv.import_pendent ?? (isPaid ? 0 : inv.total_factura)
                      return (
                        <tr key={inv.id} className="hover:bg-bg-surface/40 transition-colors">
                          <td className="p-3 font-mono font-bold text-brand-600">
                            {inv.numero_complet || `F-${inv.numero_seq}`}
                          </td>
                          <td className="p-3 text-text-secondary whitespace-nowrap">
                            {inv.data_emissio}
                          </td>
                          <td className="p-3 font-medium text-text-primary">
                            {inv.concepte || inv.descripcio_detall || t('profile.defaultConcept')}
                          </td>
                          <td className="p-3 text-text-muted text-[11px]">
                            {inv.unitat_negoci_nom || '—'}
                          </td>
                          <td className="p-3 text-right font-bold text-text-primary whitespace-nowrap">
                            {inv.total_factura.toFixed(2)} €
                          </td>
                          <td className={`p-3 text-right font-bold whitespace-nowrap ${pendentAmt > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                            {pendentAmt.toFixed(2)} €
                          </td>
                          <td className="p-3 text-center">
                            {isPaid ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                {t('profile.statusPaid')}
                              </span>
                            ) : isPartial ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">
                                {t('profile.statusPartial', { paid: inv.import_cobrat.toFixed(0), total: inv.total_factura.toFixed(0) })}
                              </span>
                            ) : isOverdue ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                                {t('profile.statusOverdue')}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                {t('profile.statusPending')}
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-right">
                            <button
                              onClick={() => downloadPdf(inv.id)}
                              className="p-1.5 rounded-lg text-brand-600 hover:text-brand-800 hover:bg-brand-50 transition-colors"
                              title={t('profile.viewPdfTitle')}
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
