import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useDialog } from '../context/DialogContext'
import { useAuth } from '../context/AuthContext'
import { RowActionsMenu } from '../components/RowActionsMenu'
import { getApiErrorMessage } from '../utils/errors'
import { 
  ShieldCheck, 
  Search, 
  UserCheck, 
  KeyRound, 
  CheckCircle2, 
  AlertCircle, 
  Mail, 
  Filter,
  UserX,
  Users,
  HeartPulse
} from 'lucide-react'
import { getUsuaris, impersonateUser, resetUserPassword, toggleUserAdministracio, toggleUserEditorAcademia, toggleUserEstadistiques, toggleUserCompromisWellness, type AdminUser } from '../api/admin'

export const AdminDashboardPage: React.FC = () => {
  const { t } = useTranslation()
  const { confirm } = useDialog()
  const { user, impersonate } = useAuth()
  const navigate = useNavigate()

  const [usuaris, setUsuaris] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'tots' | 'atleta' | 'entrenador' | 'admin'>('tots')
  const [impersonatingId, setImpersonatingId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const showNotification = useCallback((type: 'success' | 'error', text: string) => {
    setFeedback({ type, text })
    setTimeout(() => setFeedback(null), 4000)
  }, [])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const data = await getUsuaris()
      setUsuaris(data)
    } catch (err: unknown) {
      console.error('Error carregant usuaris admin:', err)
      showNotification('error', getApiErrorMessage(err, t('adminUsers.loadError')))
    } finally {
      setLoading(false)
    }
  }, [showNotification, t])

  useEffect(() => {
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return loadData()
    })
    return () => {
      cancelled = true
    }
  }, [loadData])

  const handleImpersonate = async (targetUser: AdminUser) => {
    setImpersonatingId(targetUser.id)
    try {
      const res = await impersonateUser(targetUser.id)
      
      impersonate(res.token, {
        id: res.user.id,
        nom: res.user.nom,
        cognoms: res.user.cognoms || '',
        email: res.user.email,
        rol: res.user.rol,
        actiu: res.user.actiu,
        idioma: res.user.idioma,
        es_administracio: res.user.es_administracio ?? targetUser.es_administracio,
        es_editor_academia: res.user.es_editor_academia ?? targetUser.es_editor_academia,
        es_estadistiques: res.user.es_estadistiques ?? targetUser.es_estadistiques,
        must_change_password: res.user.must_change_password ?? false
      })

      showNotification('success', t('adminUsers.impersonateSuccess', { name: res.user.nom, role: t(`adminUsers.roles.${res.user.rol}`, { defaultValue: res.user.rol }) }))
      
      // Navigate to target role's main screen
      if (res.user.rol === 'atleta') {
        navigate('/calendar')
      } else {
        navigate('/dashboard')
      }
    } catch (err: unknown) {
      console.error('Error impersonant usuari:', err)
      showNotification('error', getApiErrorMessage(err, t('adminUsers.impersonateError')))
    } finally {
      setImpersonatingId(null)
    }
  }

  const handleResetPassword = async (targetUser: AdminUser) => {
    if (!(await confirm({ message: t('adminUsers.resetPasswordConfirm', { email: targetUser.email }), variant: 'warning' }))) {
      return
    }

    try {
      const res = await resetUserPassword(targetUser.id)
      showNotification('success', res.message || t('adminUsers.resetPasswordSent'))
    } catch (err: unknown) {
      console.error('Error reset password:', err)
      showNotification('error', getApiErrorMessage(err, t('adminUsers.resetPasswordError')))
    }
  }

  const handleToggleAdministracio = async (targetUser: AdminUser) => {
    const nextVal = !targetUser.es_administracio
    try {
      await toggleUserAdministracio(targetUser.id, nextVal)
      setUsuaris(prev => prev.map(u => u.id === targetUser.id ? { ...u, es_administracio: nextVal } : u))
      showNotification('success', t(nextVal ? 'adminUsers.adminEnabled' : 'adminUsers.adminDisabled', { name: targetUser.nom }))
    } catch (err: unknown) {
      console.error('Error toggle administracio:', err)
      showNotification('error', getApiErrorMessage(err, t('adminUsers.adminToggleError')))
    }
  }

  const handleToggleEditorAcademia = async (targetUser: AdminUser) => {
    const nextVal = !targetUser.es_editor_academia
    try {
      await toggleUserEditorAcademia(targetUser.id, nextVal)
      setUsuaris(prev => prev.map(u => u.id === targetUser.id ? { ...u, es_editor_academia: nextVal } : u))
      showNotification('success', t(nextVal ? 'adminUsers.academiaEnabled' : 'adminUsers.academiaDisabled', { name: targetUser.nom }))
    } catch (err: unknown) {
      console.error('Error toggle editor academia:', err)
      showNotification('error', getApiErrorMessage(err, t('adminUsers.academiaToggleError')))
    }
  }

  const handleToggleEstadistiques = async (targetUser: AdminUser) => {
    const nextVal = !targetUser.es_estadistiques
    try {
      await toggleUserEstadistiques(targetUser.id, nextVal)
      setUsuaris(prev => prev.map(u => u.id === targetUser.id ? { ...u, es_estadistiques: nextVal } : u))
      showNotification('success', t(nextVal ? 'adminUsers.statsEnabled' : 'adminUsers.statsDisabled', { name: targetUser.nom }))
    } catch (err: unknown) {
      console.error('Error toggle estadistiques:', err)
      showNotification('error', getApiErrorMessage(err, t('adminUsers.statsToggleError')))
    }
  }

  const handleToggleCompromisWellness = async (targetUser: AdminUser) => {
    const nextVal = !targetUser.compromis_wellness
    try {
      await toggleUserCompromisWellness(targetUser.id, nextVal)
      setUsuaris(prev => prev.map(u => u.id === targetUser.id ? { ...u, compromis_wellness: nextVal } : u))
      showNotification('success', t(nextVal ? 'adminUsers.wellnessEnabled' : 'adminUsers.wellnessDisabled', { name: targetUser.nom }))
    } catch (err: unknown) {
      console.error('Error toggle compromis wellness:', err)
      showNotification('error', getApiErrorMessage(err, t('adminUsers.wellnessToggleError')))
    }
  }

  const filteredUsers = usuaris.filter(u => {
    const matchesSearch = 
      u.nom.toLowerCase().includes(search.toLowerCase()) ||
      (u.cognoms && u.cognoms.toLowerCase().includes(search.toLowerCase())) ||
      u.email.toLowerCase().includes(search.toLowerCase())
    
    const matchesRole = roleFilter === 'tots' ? true : u.rol === roleFilter
    return matchesSearch && matchesRole
  })

  const getRoleBadge = (rol: string) => {
    switch (rol) {
      case 'admin':
        return <span className="bg-purple-100 text-purple-800 border border-purple-300 text-[11px] font-bold px-2 py-0.5 rounded-full">{t('adminUsers.roles.admin')}</span>
      case 'entrenador':
        return <span className="bg-blue-100 text-blue-800 border border-blue-300 text-[11px] font-bold px-2 py-0.5 rounded-full">{t('adminUsers.roles.entrenador')}</span>
      case 'atleta':
        return <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-bold px-2 py-0.5 rounded-full">{t('adminUsers.roles.atleta')}</span>
      default:
        return <span className="bg-slate-100 text-slate-700 text-[11px] font-bold px-2 py-0.5 rounded-full">{rol}</span>
    }
  }

  return (
    <div className="space-y-6 pb-20">
      {/* Toast Feedback */}
      {feedback && (
        <div className={`fixed top-20 right-4 z-50 px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 border animate-fade-in ${
          feedback.type === 'success' 
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800' 
            : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <AlertCircle className="w-5 h-5 text-rose-600" />}
          <span className="text-sm font-semibold">{feedback.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="glass-card p-4 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-purple-700 bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-200">
              {t('adminUsers.badge')}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-text-primary flex items-center gap-2.5 mt-1">
            <ShieldCheck className="w-6 h-6 text-purple-600" />
            {t('adminUsers.title')}
          </h2>
          <p className="text-xs sm:text-sm text-text-muted mt-0.5">
            {t('adminUsers.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2 bg-purple-50 border border-purple-200 px-3 py-1.5 rounded-xl text-xs font-bold text-purple-700">
          <Users className="w-4 h-4" />
          <span>{t('adminUsers.totalUsers', { count: usuaris.length })}</span>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="glass-card p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-3" />
          <input
            type="text"
            placeholder={t('adminUsers.searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full text-xs sm:text-sm pl-9 pr-3 py-2 rounded-xl bg-white/80 border border-border-light focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          <Filter className="w-4 h-4 text-text-muted mr-1 shrink-0 hidden sm:inline" />
          {(['tots', 'atleta', 'entrenador', 'admin'] as const).map(role => (
            <button
              key={role}
              onClick={() => setRoleFilter(role)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors shrink-0 ${
                roleFilter === role
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'bg-white/60 text-text-secondary hover:text-text-primary'
              }`}
            >
              {t(`adminUsers.roles.${role}`)}
            </button>
          ))}
        </div>
      </div>

      {/* Users List */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <div className="w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-text-muted text-sm font-medium">{t('adminUsers.loading')}</p>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="glass-card p-12 text-center text-text-muted">
          <UserX className="w-10 h-10 mx-auto text-slate-300 mb-2" />
          <p className="font-semibold text-sm">{t('adminUsers.empty')}</p>
        </div>
      ) : (
        <>
          {/* Desktop Table View (>= 768px) */}
          <div className="hidden md:block glass-card overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border-light text-text-muted font-bold uppercase text-[11px] bg-bg-surface/50">
                  <th className="py-3 px-3">{t('adminUsers.colUser')}</th>
                  <th className="py-3 px-3">{t('adminUsers.colEmail')}</th>
                  <th className="py-3 px-3">{t('adminUsers.colRole')}</th>
                  <th className="py-3 px-3">{t('adminUsers.colAdmin')}</th>
                  <th className="py-3 px-3">{t('adminUsers.colAcademiaEditor')}</th>
                  <th className="py-3 px-3">{t('adminUsers.colStatistics')}</th>
                  <th className="py-3 px-3">{t('adminUsers.colWellnessCommitment')}</th>
                  <th className="py-3 px-3">{t('adminUsers.colStatus')}</th>
                  <th className="py-3 px-3 text-right">{t('adminUsers.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light">
                {filteredUsers.map(u => (
                  <tr key={u.id} className="hover:bg-bg-hover/50 transition-colors">
                    <td className="py-3 px-3 font-bold text-text-primary flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-purple-50 text-purple-700 font-bold text-xs flex items-center justify-center border border-purple-200 shrink-0">
                        {u.nom.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate max-w-[160px]" title={`${u.nom} ${u.cognoms}`}>{u.nom} {u.cognoms}</div>
                        <div className="text-[11px] text-text-muted font-normal">ID: {u.id.substring(0, 8)}...</div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-text-secondary text-xs max-w-[180px] truncate" title={u.email}>
                      {u.email}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {getRoleBadge(u.rol)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {u.rol === 'admin' ? (
                        <span className="text-[11px] font-bold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-full">
                          {t('adminUsers.fullAccessAdmin')}
                        </span>
                      ) : u.rol === 'entrenador' ? (
                        <button
                          onClick={() => handleToggleAdministracio(u)}
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full border transition-all flex items-center gap-1.5 ${
                            u.es_administracio
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                              : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                          }`}
                          title={t('adminUsers.toggleFinanceTitle')}
                        >
                          <span className={`w-2 h-2 rounded-full ${u.es_administracio ? 'bg-emerald-500' : 'bg-slate-300'}`}></span>
                          {u.es_administracio ? t('adminUsers.authorized') : t('adminUsers.noPermission')}
                        </button>
                      ) : (
                        <span className="text-[11px] text-text-muted">-</span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {u.rol === 'admin' ? (
                        <span className="text-[11px] font-bold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-full">
                          {t('adminUsers.fullAccessAdmin')}
                        </span>
                      ) : u.rol === 'entrenador' ? (
                        <button
                          onClick={() => handleToggleEditorAcademia(u)}
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full border transition-all flex items-center gap-1.5 ${
                            u.es_editor_academia
                              ? 'bg-indigo-50 text-indigo-800 border-indigo-300 hover:bg-indigo-100'
                              : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                          }`}
                          title={t('adminUsers.toggleAcademiaTitle')}
                        >
                          <span className={`w-2 h-2 rounded-full ${u.es_editor_academia ? 'bg-indigo-500' : 'bg-slate-300'}`}></span>
                          {u.es_editor_academia ? t('adminUsers.canEdit') : t('adminUsers.readOnly')}
                        </button>
                      ) : (
                        <span className="text-[11px] text-text-muted">-</span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {u.rol === 'admin' ? (
                        <span className="text-[11px] font-bold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-full">
                          {t('adminUsers.fullAccessAdmin')}
                        </span>
                      ) : (
                        <button
                          onClick={() => handleToggleEstadistiques(u)}
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full border transition-all flex items-center gap-1.5 ${
                            u.es_estadistiques
                              ? 'bg-sky-50 text-sky-800 border-sky-300 hover:bg-sky-100'
                              : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                          }`}
                          title={t('adminUsers.toggleStatsTitle')}
                        >
                          <span className={`w-2 h-2 rounded-full ${u.es_estadistiques ? 'bg-sky-500' : 'bg-slate-300'}`}></span>
                          {u.es_estadistiques ? t('adminUsers.authorized') : t('adminUsers.noPermission')}
                        </button>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {u.rol === 'atleta' ? (
                        <button
                          onClick={() => handleToggleCompromisWellness(u)}
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full border transition-all flex items-center gap-1.5 ${
                            u.compromis_wellness
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                              : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                          }`}
                          title={t('adminUsers.toggleWellnessTitle')}
                        >
                          <HeartPulse className={`w-3.5 h-3.5 ${u.compromis_wellness ? 'text-emerald-600' : 'text-slate-400'}`} />
                          {u.compromis_wellness ? t('adminUsers.active') : t('adminUsers.notActive')}
                        </button>
                      ) : (
                        <span className="text-[11px] text-text-muted">-</span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        u.actiu ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                      }`}>
                        {u.actiu ? t('adminUsers.active') : t('adminUsers.inactive')}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {u.id !== user?.id && (
                          <button
                            onClick={() => handleImpersonate(u)}
                            disabled={impersonatingId === u.id}
                            className="btn-primary text-xs py-1 px-2.5 inline-flex items-center gap-1.5 shadow-sm bg-purple-600 hover:bg-purple-700"
                            title={t('adminUsers.impersonateTitle')}
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            {impersonatingId === u.id ? t('adminUsers.entering') : t('adminUsers.impersonate')}
                          </button>
                        )}
                        <RowActionsMenu
                          ariaLabel={t('adminUsers.rowActionsAria', { name: u.nom })}
                          items={[
                            {
                              key: 'reset_pwd',
                              label: t('adminUsers.resetPassword'),
                              icon: <KeyRound className="w-3.5 h-3.5" />,
                              tone: 'amber',
                              onClick: () => handleResetPassword(u)
                            }
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card View (< 768px) */}
          <div className="block md:hidden space-y-3">
            {filteredUsers.map(u => (
              <div 
                key={u.id}
                className="glass-card p-4 space-y-3 border border-border-light"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-purple-50 text-purple-700 font-bold text-sm flex items-center justify-center border border-purple-200 shrink-0">
                      {u.nom.charAt(0)}
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-text-primary">{u.nom} {u.cognoms}</h4>
                      <p className="text-xs text-text-muted flex items-center gap-1">
                        <Mail className="w-3 h-3" /> {u.email}
                      </p>
                    </div>
                  </div>
                  {getRoleBadge(u.rol)}
                </div>

                {u.rol === 'atleta' && (
                  <div className="flex items-center justify-between bg-slate-50 p-2 rounded-xl border border-slate-200">
                    <span className="text-xs font-semibold text-slate-700">{t('adminUsers.wellnessCommitmentLabel')}</span>
                    <button
                      onClick={() => handleToggleCompromisWellness(u)}
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border transition-all flex items-center gap-1.5 ${
                        u.compromis_wellness
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : 'bg-white text-slate-500 border-slate-300'
                      }`}
                    >
                      <HeartPulse className={`w-3.5 h-3.5 ${u.compromis_wellness ? 'text-emerald-600' : 'text-slate-400'}`} />
                      {u.compromis_wellness ? t('adminUsers.active') : t('adminUsers.notActive')}
                    </button>
                  </div>
                )}

                {u.rol === 'entrenador' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between bg-slate-50 p-2 rounded-xl border border-slate-200">
                      <span className="text-xs font-semibold text-slate-700">{t('adminUsers.adminModuleLabel')}</span>
                      <button
                        onClick={() => handleToggleAdministracio(u)}
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border transition-all flex items-center gap-1.5 ${
                          u.es_administracio
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : 'bg-white text-slate-500 border-slate-300'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${u.es_administracio ? 'bg-emerald-500' : 'bg-slate-300'}`}></span>
                        {u.es_administracio ? t('adminUsers.authorized') : t('adminUsers.noPermission')}
                      </button>
                    </div>
                    <div className="flex items-center justify-between bg-slate-50 p-2 rounded-xl border border-slate-200">
                      <span className="text-xs font-semibold text-slate-700">{t('adminUsers.academiaEditorLabel')}</span>
                      <button
                        onClick={() => handleToggleEditorAcademia(u)}
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border transition-all flex items-center gap-1.5 ${
                          u.es_editor_academia
                            ? 'bg-indigo-50 text-indigo-800 border-indigo-300'
                            : 'bg-white text-slate-500 border-slate-300'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${u.es_editor_academia ? 'bg-indigo-500' : 'bg-slate-300'}`}></span>
                        {u.es_editor_academia ? t('adminUsers.canEdit') : t('adminUsers.readOnly')}
                      </button>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-border-light flex items-center justify-between gap-2">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    u.actiu ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                  }`}>
                    {u.actiu ? t('adminUsers.accountActive') : t('adminUsers.inactive')}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleResetPassword(u)}
                      className="p-2 rounded-xl bg-white border border-border-light text-text-muted hover:text-amber-600 shadow-sm"
                      title={t('adminUsers.resetPassword')}
                    >
                      <KeyRound className="w-4 h-4" />
                    </button>
                    {u.id !== user?.id && (
                      <button
                        onClick={() => handleImpersonate(u)}
                        disabled={impersonatingId === u.id}
                        className="btn-primary text-xs py-2 px-3.5 flex items-center gap-1.5 shadow-sm bg-purple-600 hover:bg-purple-700"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        {impersonatingId === u.id ? t('adminUsers.entering') : t('adminUsers.impersonate')}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
