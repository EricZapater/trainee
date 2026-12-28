import React, { useState, useEffect, useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { getDateLocale } from '../i18n'
import { getApiErrorMessage } from '../utils/errors'
import api from '../api/client'
import { getOpenWeeks, getMySubmission } from '../api/calendar'
import type { Week } from '../types'
import type { AthleteWellnessSummary } from '../api/entrenador'
import { 
  HeartPulse, 
  Moon, 
  Zap, 
  Activity, 
  Smile, 
  Flame, 
  AlertTriangle, 
  CheckCircle2, 
  Save, 
  Users,
  Calendar,
  Eye
} from 'lucide-react'
import { WellnessDetailModal } from '../components/WellnessDetailModal'

export const WellnessPage: React.FC = () => {
  const { t, i18n } = useTranslation()
  const dateLocale = getDateLocale(i18n.language)
  const [searchParams] = useSearchParams()
  const weekParam = searchParams.get('week')

  const { isEntrenador, isAdmin, user } = useAuth()
  const canSeeTeamOverview = isEntrenador || isAdmin

  // Active view: admin and athletes default to their personal check-in
  const [activeTab, setActiveTab] = useState<'my_checkin' | 'team_overview'>(
    user?.rol === 'entrenador' ? 'team_overview' : 'my_checkin'
  )

  // Weeks state
  const [weeks, setWeeks] = useState<Week[]>([])
  const [currentWeekStart, setCurrentWeekStart] = useState<string>('')
  const [availabilityData, setAvailabilityData] = useState<{ estat?: string } | null>(null)

  // Form states for Athlete (Hooper & Foster protocol 1-5)
  const [fatiga, setFatiga] = useState<number>(2)
  const [son, setSon] = useState<number>(4)
  const [estres, setEstres] = useState<number>(2)
  const [humor, setHumor] = useState<number>(4)
  const [rpe, setRpe] = useState<number>(6)
  const [notes, setNotes] = useState<string>('')
  
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isSaving, setIsSaving] = useState<boolean>(false)
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false)
  const [feedbackError, setFeedbackError] = useState<string | null>(null)

  // Coach state: athletes wellness overview
  const [athletesWellness, setAthletesWellness] = useState<AthleteWellnessSummary[]>([])
  const [selectedAthleteDetail, setSelectedAthleteDetail] = useState<AthleteWellnessSummary | null>(null)
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false)

  const loadWeeksAndData = useCallback(async () => {
    setIsLoading(true)
    try {
      const openWeeks = await getOpenWeeks()
      const sortedWeeks = [...openWeeks].sort((a, b) => b.week_start.localeCompare(a.week_start))
      setWeeks(sortedWeeks)
      if (sortedWeeks.length > 0) {
        if (weekParam && sortedWeeks.some(w => w.week_start === weekParam)) {
          setCurrentWeekStart(weekParam)
        } else {
          const d = new Date()
          const day = d.getDay()
          const diff = d.getDate() - day + (day === 0 ? -6 : 1)
          const todayMonday = new Date(d.setDate(diff)).toISOString().split('T')[0]

          const matchingWeek = sortedWeeks.find(w => w.week_start === todayMonday)
          const openWeek = sortedWeeks.find(w => w.estat === 'oberta')
          const defaultWeek = matchingWeek || openWeek || sortedWeeks[0]
          setCurrentWeekStart(defaultWeek.week_start)
        }
      } else {
        const d = new Date()
        const day = d.getDay()
        const diff = d.getDate() - day + (day === 0 ? -6 : 1)
        const monday = new Date(d.setDate(diff)).toISOString().split('T')[0]
        setCurrentWeekStart(weekParam || monday)
      }
    } catch (err) {
      console.error('Error carregant setmanes:', err)
    } finally {
      setIsLoading(false)
    }
  }, [weekParam])

  const loadMyWellness = useCallback(async (weekStart: string) => {
    try {
      const [res, avail] = await Promise.all([
        api.get(`/submissions/wellness/me?week_start=${weekStart}`).catch(() => null),
        getMySubmission(weekStart).catch(() => null)
      ])
      if (res && res.data) {
        setFatiga(res.data.fatiga || 2)
        setSon(res.data.son_qualitat || 4)
        setEstres(res.data.estres || 2)
        setHumor(res.data.humor || 4)
        setRpe(res.data.rpe_setmanal || 6)
        setNotes(res.data.notes || '')
      } else {
        setFatiga(2)
        setSon(4)
        setEstres(2)
        setHumor(4)
        setRpe(6)
        setNotes('')
      }
      setAvailabilityData(avail)
    } catch (err) {
      console.error('No hi ha dades prèvies de wellness per aquesta setmana:', err)
    }
  }, [])

  const loadCoachData = useCallback(async (weekStart: string) => {
    try {
      const res = await api.get(`/entrenador/wellness/overview?week_start=${weekStart}`)
      setAthletesWellness(res.data?.atletes || [])
    } catch (e) {
      console.error('Error carregant overview entrenador:', e)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return loadWeeksAndData()
    })
    return () => {
      cancelled = true
    }
  }, [loadWeeksAndData])

  useEffect(() => {
    if (!currentWeekStart) return
    let cancelled = false
    void Promise.resolve().then(() => {
      if (cancelled) return
      if (activeTab === 'my_checkin') {
        return loadMyWellness(currentWeekStart)
      }
      return loadCoachData(currentWeekStart)
    })
    return () => {
      cancelled = true
    }
  }, [currentWeekStart, activeTab, loadMyWellness, loadCoachData])

  // Càlcul Hooper de 4 ítems (fatiga, son invertit, estrès, humor invertit): rang 4 a 20 (sense agulletes)
  const hooperScore = fatiga + (6 - son) + estres + (6 - humor)
  // Normalitzat 0-100 on 100 és la millor recuperació
  const recoveryScore = Math.max(0, Math.min(100, Math.round(((20 - hooperScore) / 16) * 100)))

  const getStatus = (rScore: number, rpeVal: number) => {
    if (rScore < 45 || rpeVal >= 9) {
      return {
        label: t('wellness.statusAlertLabel'),
        color: 'text-rose-600 bg-rose-50 border-rose-200',
        dot: 'bg-rose-500',
        recommendation: t('wellness.statusAlertRec')
      }
    }
    if (rScore < 70 || rpeVal >= 7) {
      return {
        label: t('wellness.statusModLabel'),
        color: 'text-amber-600 bg-amber-50 border-amber-200',
        dot: 'bg-amber-500',
        recommendation: t('wellness.statusModRec')
      }
    }
    return {
      label: t('wellness.statusOptLabel'),
      color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
      dot: 'bg-emerald-500',
      recommendation: t('wellness.statusOptRec')
    }
  }

  const currentStatus = getStatus(recoveryScore, rpe)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSaving(true)
    setSaveSuccess(false)
    setFeedbackError(null)

    try {
      await api.post('/submissions/wellness', {
        week_start: currentWeekStart,
        fatiga,
        son_qualitat: son,
        dolor_muscular: 0,
        estres,
        humor,
        rpe_setmanal: rpe,
        zones_dolor: [],
        notes
      })
      setSaveSuccess(true)
      setTimeout(() => setSaveSuccess(false), 5000)
    } catch (err: unknown) {
      console.error('Error guardant wellness:', err)
      setFeedbackError(getApiErrorMessage(err, t('wellness.saveError')))
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <div className="w-10 h-10 border-4 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-text-muted font-medium">{t('wellness.loading')}</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-20">
      {/* Floating Toast Notification */}
      {saveSuccess && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 border bg-emerald-50 border-emerald-300 text-emerald-900 ring-2 ring-emerald-500/20 animate-fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="text-sm font-bold">{t('wellness.saveSuccess')}</span>
        </div>
      )}
      {feedbackError && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 border bg-rose-50 border-rose-300 text-rose-900 ring-2 ring-rose-500/20 animate-fade-in">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
          <span className="text-sm font-bold">{feedbackError}</span>
        </div>
      )}

      {/* Header */}
      <div className="glass-card p-4 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-600 bg-brand-50 px-2.5 py-0.5 rounded-full border border-brand-200">
              {t('wellness.badge')}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-text-primary flex items-center gap-2.5 mt-1">
            <HeartPulse className="w-6 h-6 text-brand-500" />
            {activeTab === 'my_checkin' ? t('wellness.titleAthlete') : t('wellness.titleCoach')}
          </h2>
          <p className="text-xs sm:text-sm text-text-muted mt-0.5">
            {t('wellness.subtitle')}
          </p>
        </div>

        {/* Week Selector */}
        {weeks.length > 0 && (
          <div className="flex items-center gap-2 bg-white/70 px-3 py-1.5 rounded-xl border border-border shadow-sm">
            <Calendar className="w-4 h-4 text-brand-500" />
            <select
              value={currentWeekStart}
              onChange={(e) => setCurrentWeekStart(e.target.value)}
              className="text-xs font-bold bg-transparent text-text-primary focus:outline-none cursor-pointer"
            >
              {weeks.map(w => (
                <option key={w.id} value={w.week_start}>
                  {t('wellness.weekOption', { week: w.week_start, status: t(`weeksManager.statusNames.${w.estat}`, { defaultValue: w.estat }) })}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Availability Status Banner for Athletes */}
      {activeTab === 'my_checkin' && (
        <div className={`glass-card p-4 border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 transition-all ${
          availabilityData?.estat === 'completada'
            ? 'bg-gradient-to-r from-emerald-500/15 via-emerald-500/5 to-transparent border-emerald-500/30'
            : 'bg-gradient-to-r from-amber-500/15 via-brand-500/5 to-transparent border-amber-500/40'
        }`}>
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              availabilityData?.estat === 'completada' ? 'bg-emerald-500/20 text-emerald-600' : 'bg-amber-500/20 text-amber-600'
            }`}>
              {availabilityData?.estat === 'completada' ? <CheckCircle2 className="w-6 h-6" /> : <Calendar className="w-6 h-6" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-bold text-sm sm:text-base text-text-primary">
                  {t('wellness.availabilityTitle')}
                </h4>
                <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                  availabilityData?.estat === 'completada' 
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' 
                    : 'bg-amber-100 text-amber-800 border border-amber-300'
                }`}>
                  {availabilityData?.estat === 'completada' ? t('wellness.availabilityCompleted') : t('wellness.availabilityPending')}
                </span>
              </div>
              <p className="text-xs text-text-muted mt-0.5">
                {availabilityData?.estat === 'completada'
                  ? t('wellness.availabilityCompletedDesc')
                  : t('wellness.availabilityPendingDesc')}
              </p>
            </div>
          </div>
          <Link
            to={`/calendar?week=${currentWeekStart}`}
            className={`text-xs sm:text-sm py-2 px-4 rounded-xl font-bold shrink-0 flex items-center gap-1.5 self-end sm:self-center transition-all shadow-sm ${
              availabilityData?.estat === 'completada'
                ? 'bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300'
                : 'bg-brand-500 hover:bg-brand-600 text-white'
            }`}
          >
            <Calendar className="w-4 h-4" />
            {availabilityData?.estat === 'completada' ? t('wellness.availabilityBackBtn') : t('wellness.availabilityFillBtn')}
          </Link>
        </div>
      )}

      {/* Role Navigation Tabs (if Coach or Admin) */}
      {canSeeTeamOverview && (
        <div className="glass-card p-1.5 flex items-center gap-2 max-w-md">
          <button
            onClick={() => setActiveTab('my_checkin')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
              activeTab === 'my_checkin'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-text-secondary hover:text-text-primary hover:bg-bg-hover'
            }`}
          >
            <HeartPulse className="w-4 h-4" />
            <span>{t('wellness.tabMyCheckin')}</span>
          </button>

          <button
            onClick={() => setActiveTab('team_overview')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
              activeTab === 'team_overview'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-text-secondary hover:text-text-primary hover:bg-bg-hover'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>{t('wellness.tabTeamOverview')}</span>
          </button>
        </div>
      )}

      {activeTab === 'team_overview' ? (
        /* ============================================================ */
        /* COACH VIEW: TRAFFIC LIGHT OVERVIEW FOR ATHLETES              */
        /* ============================================================ */
        <div className="space-y-6">
          <div className="glass-card p-4 sm:p-6">
            <h3 className="text-base sm:text-lg font-bold text-text-primary flex items-center gap-2 mb-4">
              <Users className="w-5 h-5 text-brand-500" />
              {t('wellness.teamTitle', { week: currentWeekStart })}
            </h3>

            {athletesWellness.length === 0 ? (
              <p className="text-sm text-text-muted italic py-6 text-center">
                {t('wellness.teamEmpty')}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-border text-text-muted font-bold uppercase text-[11px]">
                      <th className="py-3 px-3">{t('wellness.colAthlete')}</th>
                      <th className="py-3 px-3">{t('wellness.colStatus')}</th>
                      <th className="py-3 px-3">{t('wellness.colScore')}</th>
                      <th className="py-3 px-3">{t('wellness.colFatigue')}</th>
                      <th className="py-3 px-3">{t('wellness.colSleep')}</th>
                      <th className="py-3 px-3">{t('wellness.colRpe')}</th>
                      <th className="py-3 px-3">{t('wellness.colSubmittedAt')}</th>
                      <th className="py-3 px-3 text-right">{t('wellness.colDetail')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {athletesWellness.map((item, idx) => {
                      const nomAtleta = item.atleta_nom || `${item.nom || ''} ${item.cognoms || ''}`.trim() || t('wellness.defaultAthlete')
                      const hasRespost = item.ha_respost

                      let badge = { label: t('wellness.pending'), class: 'bg-slate-100 text-slate-600 border-slate-300' }
                      if (hasRespost) {
                        if (item.alerta === 'vermell') {
                          badge = { label: t('wellness.badgeHighRisk'), class: 'bg-rose-100 text-rose-800 border-rose-300' }
                        } else if (item.alerta === 'groc') {
                          badge = { label: t('wellness.badgeAlert'), class: 'bg-amber-100 text-amber-800 border-amber-300' }
                        } else {
                          badge = { label: t('wellness.badgeOptimal'), class: 'bg-emerald-100 text-emerald-800 border-emerald-300' }
                        }
                      }

                      return (
                        <tr 
                          key={idx} 
                          className="hover:bg-bg-hover/50 transition-colors cursor-pointer"
                          onClick={() => {
                            setSelectedAthleteDetail(item)
                            setIsDetailModalOpen(true)
                          }}
                        >
                          <td className="py-3 px-3 font-bold text-text-primary whitespace-nowrap">
                            {nomAtleta}
                          </td>
                          <td className="py-3 px-3">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.class}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-semibold text-text-primary">
                            {hasRespost && item.score !== undefined ? `${item.score} / 20` : '-'}
                          </td>
                          <td className="py-3 px-3">{hasRespost && item.fatiga !== undefined ? `${item.fatiga}/5` : '-'}</td>
                          <td className="py-3 px-3">{hasRespost && item.son_qualitat !== undefined ? `${item.son_qualitat}/5` : '-'}</td>
                          <td className="py-3 px-3 font-semibold">{hasRespost && item.rpe_setmanal !== undefined ? `${item.rpe_setmanal} / 10` : '-'}</td>
                          <td className="py-3 px-3 text-text-muted text-xs whitespace-nowrap">
                            {item.submitted_at ? new Date(item.submitted_at).toLocaleDateString(dateLocale) : (hasRespost ? t('wellness.completed') : t('wellness.pending'))}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                setSelectedAthleteDetail(item)
                                setIsDetailModalOpen(true)
                              }}
                              className="text-xs font-bold text-brand-600 hover:text-brand-700 bg-white border border-brand-200 hover:border-brand-300 px-2.5 py-1 rounded-lg shadow-2xs inline-flex items-center gap-1 transition-all"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{t('wellness.detailBtn')}</span>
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
      ) : (
        /* ============================================================ */
        /* ATHLETE VIEW: HOOPER & FOSTER WEEKLY CHECK-IN FORM           */
        /* ============================================================ */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Assessment Form */}
          <div className="lg:col-span-2 space-y-6">
            {feedbackError && (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 shrink-0 text-rose-600" />
                <span>{feedbackError}</span>
              </div>
            )}

            {saveSuccess && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
                <span className="font-semibold">{t('wellness.saveSuccess')}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Hooper Scale Cards */}
              <div className="glass-card p-4 sm:p-6 space-y-5">
                <div className="border-b border-border pb-3">
                  <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
                    <Activity className="w-5 h-5 text-brand-500" />
                    {t('wellness.hooperTitle')}
                  </h3>
                  <p className="text-xs text-text-muted mt-0.5">
                    {t('wellness.hooperHint')}
                  </p>
                </div>

                {/* 1. Fatiga General */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-text-primary flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-amber-500" /> {t('wellness.fatigueLabel')}
                    </span>
                    <span className="font-extrabold text-brand-600">{fatiga} / 5</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    step="1"
                    value={fatiga}
                    onChange={(e) => setFatiga(Number(e.target.value))}
                    className="w-full accent-brand-500 h-2 bg-slate-200 rounded-lg cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-text-muted">
                    <span>{t('wellness.fatigueLow')}</span>
                    <span>{t('wellness.fatigueMid')}</span>
                    <span>{t('wellness.fatigueHigh')}</span>
                  </div>
                </div>

                {/* 2. Qualitat del Son */}
                <div className="space-y-2 pt-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-text-primary flex items-center gap-1.5">
                      <Moon className="w-4 h-4 text-indigo-500" /> {t('wellness.sleepLabel')}
                    </span>
                    <span className="font-extrabold text-brand-600">{son} / 5</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    step="1"
                    value={son}
                    onChange={(e) => setSon(Number(e.target.value))}
                    className="w-full accent-brand-500 h-2 bg-slate-200 rounded-lg cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-text-muted">
                    <span>{t('wellness.sleepLow')}</span>
                    <span>{t('wellness.sleepMid')}</span>
                    <span>{t('wellness.sleepHigh')}</span>
                  </div>
                </div>

                {/* 3. Estrès Psicològic */}
                <div className="space-y-2 pt-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-text-primary flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-orange-500" /> {t('wellness.stressLabel')}
                    </span>
                    <span className="font-extrabold text-brand-600">{estres} / 5</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    step="1"
                    value={estres}
                    onChange={(e) => setEstres(Number(e.target.value))}
                    className="w-full accent-brand-500 h-2 bg-slate-200 rounded-lg cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-text-muted">
                    <span>{t('wellness.stressLow')}</span>
                    <span>{t('wellness.stressMid')}</span>
                    <span>{t('wellness.stressHigh')}</span>
                  </div>
                </div>

                {/* 5. Estat d'Ànim */}
                <div className="space-y-2 pt-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-text-primary flex items-center gap-1.5">
                      <Smile className="w-4 h-4 text-emerald-500" /> {t('wellness.moodLabel')}
                    </span>
                    <span className="font-extrabold text-brand-600">{humor} / 5</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    step="1"
                    value={humor}
                    onChange={(e) => setHumor(Number(e.target.value))}
                    className="w-full accent-brand-500 h-2 bg-slate-200 rounded-lg cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-text-muted">
                    <span>{t('wellness.moodLow')}</span>
                    <span>{t('wellness.moodMid')}</span>
                    <span>{t('wellness.moodHigh')}</span>
                  </div>
                </div>
              </div>

              {/* RPE Borg Section */}
              <div className="glass-card p-4 sm:p-6 space-y-4">
                <div className="border-b border-border pb-3">
                  <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
                    <Flame className="w-5 h-5 text-brand-500" />
                    {t('wellness.rpeTitle')}
                  </h3>
                  <p className="text-xs text-text-muted mt-0.5">
                    {t('wellness.rpeSubtitle')}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-text-primary">{t('wellness.rpeLabel')}</span>
                    <span className="text-base font-black text-brand-600">{rpe} / 10</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="10"
                    step="1"
                    value={rpe}
                    onChange={(e) => setRpe(Number(e.target.value))}
                    className="w-full accent-brand-500 h-2 bg-slate-200 rounded-lg cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-text-muted">
                    <span>{t('wellness.rpeLow')}</span>
                    <span>{t('wellness.rpeMid')}</span>
                    <span>{t('wellness.rpeHigh')}</span>
                  </div>
                </div>
              </div>

              {/* Free notes */}
              <div className="glass-card p-4 sm:p-6 space-y-3">
                <label htmlFor="wellness-page-wellness-notes-label" className="block text-xs font-bold text-text-secondary uppercase tracking-wider">
                  {t('wellness.notesLabel')}
                </label>
                <textarea id="wellness-page-wellness-notes-label"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('wellness.notesPlaceholder')}
                  className="w-full bg-bg-surface border border-border rounded-xl p-3 text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-brand-500"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-primary text-sm py-3 px-8 font-bold flex items-center gap-2 shadow-md disabled:opacity-50"
                >
                  {isSaving ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span>{t('common.saving')}</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>{t('wellness.saveBtn')}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Right Sidebar: Dynamic Recovery Traffic Light */}
          <div className="space-y-6">
            <div className="glass-card p-5 sm:p-6 space-y-5 sticky top-24">
              <div className="border-b border-border pb-3">
                <h4 className="text-sm font-bold text-text-primary uppercase tracking-wider flex items-center gap-2">
                  <HeartPulse className="w-4 h-4 text-brand-500" />
                  {t('wellness.sidebarTitle')}
                </h4>
                <p className="text-xs text-text-muted mt-0.5">{t('wellness.sidebarSubtitle')}</p>
              </div>

              {/* Status Pill Card */}
              <div className={`p-4 rounded-2xl border flex flex-col items-center text-center gap-2 ${currentStatus.color}`}>
                <div className={`w-3.5 h-3.5 rounded-full ${currentStatus.dot} animate-pulse`}></div>
                <div className="text-base font-black tracking-tight">{currentStatus.label}</div>
                <div className="text-3xl font-black">{recoveryScore} <span className="text-xs font-normal opacity-70">/ 100</span></div>
              </div>

              <div className="text-xs text-text-secondary leading-relaxed bg-bg-hover/60 p-3.5 rounded-xl border border-border">
                <strong>{t('wellness.clinicalRec')}</strong> {currentStatus.recommendation}
              </div>

              <div className="space-y-2 pt-2 border-t border-border text-xs">
                <div className="flex justify-between text-text-muted">
                  <span>{t('wellness.hooperIndex')}</span>
                  <span className="font-bold text-text-primary">{hooperScore} / 20</span>
                </div>
                <div className="flex justify-between text-text-muted">
                  <span>{t('wellness.weeklyRpe')}</span>
                  <span className="font-bold text-text-primary">{rpe} / 10</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Wellness Detail Modal for Coach */}
      <WellnessDetailModal
        isOpen={isDetailModalOpen}
        onClose={() => {
          setIsDetailModalOpen(false)
          setSelectedAthleteDetail(null)
        }}
        atletaNom={selectedAthleteDetail ? (selectedAthleteDetail.atleta_nom || `${selectedAthleteDetail.nom || ''} ${selectedAthleteDetail.cognoms || ''}`.trim() || t('wellness.defaultAthlete')) : ''}
        weekStart={currentWeekStart}
        wellness={selectedAthleteDetail}
      />
    </div>
  )
}
