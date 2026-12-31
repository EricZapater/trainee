import React, { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { getApiErrorMessage } from '../utils/errors'
import { 
  Calendar, 
  ChevronLeft, 
  ChevronRight, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Search, 
  HeartPulse, 
  Users, 
  Send,
  ExternalLink,
  X,
  Eye,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  MessageSquareText
} from 'lucide-react'
import { WellnessDetailModal } from '../components/WellnessDetailModal'
import {
  AthleteCommentsModal,
  collectAthleteComments,
  getSlotCommentId
} from '../components/AthleteCommentsModal'
import { 
  getEntrenadorWeeks, 
  getEntrenadorSubmissions, 
  toggleSubmissionGestionat, 
  sendManualReminder, 
  toggleAtletaAbsent,
  getEntrenadorWellnessOverview,
  type ManagedWeekWithCount, 
  type AtletaSubmissionSummary,
  type AthleteWellnessSummary
} from '../api/entrenador'

export const CoachSubmissionsMatrixPage: React.FC = () => {
  const { t } = useTranslation()
  const daysShort = [0, 1, 2, 3, 4, 5, 6].map(i => t(`coachSubmissions.daysShort.${i}`))
  const [weeks, setWeeks] = useState<ManagedWeekWithCount[]>([])
  const [selectedWeek, setSelectedWeek] = useState<string>('')
  const [atletes, setAtletes] = useState<AtletaSubmissionSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'tots' | 'unplanned' | 'planned' | 'absent'>('tots')
  const [sortField, setSortField] = useState<'nom' | 'estat' | 'wellness' | 'gestionat'>('nom')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  
  // Selected athlete for drawer/modal
  const [selectedAthlete, setSelectedAthlete] = useState<AtletaSubmissionSummary | null>(null)
  
  // Wellness Detail Modal state
  const [wellnessModalAthlete, setWellnessModalAthlete] = useState<AtletaSubmissionSummary | null>(null)
  const [isWellnessModalOpen, setIsWellnessModalOpen] = useState(false)

  // Athlete Comments Modal state
  const [commentsModalState, setCommentsModalState] = useState<{
    athlete: AtletaSubmissionSummary
    highlightedCommentId?: string
  } | null>(null)

  const handleSort = (field: 'nom' | 'estat' | 'wellness' | 'gestionat') => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection(field === 'wellness' ? 'desc' : 'asc')
    }
  }

  const showNotification = useCallback((type: 'success' | 'error', text: string) => {
    setFeedback({ type, text })
    setTimeout(() => setFeedback(null), 4000)
  }, [])

  const loadWeeks = useCallback(async () => {
    setLoading(true)
    try {
      const allWeeks = await getEntrenadorWeeks()
      const sortedWeeks = [...allWeeks].sort((a, b) => a.week_start.localeCompare(b.week_start))
      setWeeks(sortedWeeks)
      
      const d = new Date()
      const day = d.getDay()
      const diff = d.getDate() - day + (day === 0 ? -6 : 1)
      const todayMonday = new Date(d.setDate(diff)).toISOString().split('T')[0]

      const matchingWeek = sortedWeeks.find(w => w.week_start === todayMonday)
      const openWeek = sortedWeeks.find(w => w.estat === 'oberta')
      const defaultWeek = matchingWeek || openWeek || sortedWeeks[sortedWeeks.length - 1]
      if (defaultWeek) {
        setSelectedWeek(defaultWeek.week_start)
      }
    } catch (err) {
      console.error('Error carregant setmanes:', err)
      showNotification('error', t('coachSubmissions.errorLoadingWeeks'))
    } finally {
      setLoading(false)
    }
  }, [showNotification, t])

  const loadSubmissionsAndWellness = useCallback(async (weekStart: string) => {
    setLoading(true)
    try {
      const [submissionsRes, wellnessRes] = await Promise.all([
        getEntrenadorSubmissions(weekStart),
        getEntrenadorWellnessOverview(weekStart).catch((err) => {
          console.error('Error carregant overview wellness:', err)
          return { week_start: weekStart, atletes: [] }
        })
      ])

      const wellnessMap: Record<string, AthleteWellnessSummary> = {}
      if (wellnessRes.atletes) {
        wellnessRes.atletes.forEach(w => {
          wellnessMap[w.atleta_id] = w
        })
      }

      const mergedAtletes: AtletaSubmissionSummary[] = (submissionsRes.atletes || [])
        .filter(ath => ath.actiu !== false)
        .map(ath => {
        const wel = wellnessMap[ath.atleta_id]
        return {
          ...ath,
          wellness: wel ? {
            score: wel.score,
            alerta: wel.alerta,
            ha_respost: wel.ha_respost,
            fatiga: wel.fatiga,
            son_qualitat: wel.son_qualitat,
            dolor_muscular: wel.dolor_muscular,
            estres: wel.estres,
            humor: wel.humor,
            rpe_setmanal: wel.rpe_setmanal,
            zones_dolor: wel.zones_dolor,
            notes: wel.notes,
            submitted_at: wel.submitted_at
          } : undefined
        }
      })

      setAtletes(mergedAtletes)
    } catch (err) {
      console.error('Error carregant submissions:', err)
      showNotification('error', t('coachSubmissions.errorLoadingSubmissions'))
    } finally {
      setLoading(false)
    }
  }, [showNotification, t])

  useEffect(() => {
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return loadWeeks()
    })
    return () => {
      cancelled = true
    }
  }, [loadWeeks])

  useEffect(() => {
    if (!selectedWeek) return
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return loadSubmissionsAndWellness(selectedWeek)
    })
    return () => {
      cancelled = true
    }
  }, [selectedWeek, loadSubmissionsAndWellness])

  const handleToggleGestionat = async (athlete: AtletaSubmissionSummary) => {
    if (!athlete.submission_id) return
    const nouEstat = !athlete.gestionat

    // Optimistic update
    setAtletes(prev => prev.map(a => a.atleta_id === athlete.atleta_id ? { ...a, gestionat: nouEstat } : a))

    try {
      await toggleSubmissionGestionat(athlete.submission_id, nouEstat)
      showNotification(
        'success',
        nouEstat
          ? t('coachSubmissions.toastManaged', { name: athlete.nom })
          : t('coachSubmissions.toastUnmanaged', { name: athlete.nom })
      )
    } catch (err) {
      console.error('Error toggle gestionat:', err)
      showNotification('error', t('coachSubmissions.errorToggleManaged'))
      // Rollback
      setAtletes(prev => prev.map(a => a.atleta_id === athlete.atleta_id ? { ...a, gestionat: !nouEstat } : a))
    }
  }

  const handleSendReminder = async (athlete: AtletaSubmissionSummary) => {
    try {
      await sendManualReminder(athlete.atleta_id, selectedWeek)
      showNotification('success', t('coachSubmissions.toastReminderSent', { name: athlete.nom, email: athlete.email }))
      setAtletes(prev => prev.map(a => a.atleta_id === athlete.atleta_id ? {
        ...a,
        reminders_manual: (a.reminders_manual || 0) + 1
      } : a))
    } catch (err: unknown) {
      console.error('Error enviant recordatori:', err)
      showNotification('error', getApiErrorMessage(err, t('coachSubmissions.errorSendReminder')))
    }
  }

  const handleToggleAbsent = async (athlete: AtletaSubmissionSummary) => {
    const nouAbsent = !athlete.absent
    try {
      await toggleAtletaAbsent(athlete.atleta_id, selectedWeek, nouAbsent)
      showNotification(
        'success',
        nouAbsent
          ? t('coachSubmissions.toastAbsent', { name: athlete.nom })
          : t('coachSubmissions.toastAvailable', { name: athlete.nom })
      )
      setAtletes(prev => prev.map(a => a.atleta_id === athlete.atleta_id ? { ...a, absent: nouAbsent } : a))
    } catch (err) {
      console.error('Error canviant absència:', err)
      showNotification('error', t('coachSubmissions.errorToggleAbsent'))
    }
  }

  // Calculate stats
  const totalAtletes = atletes.length
  const atletesResposts = atletes.filter(a => a.ha_respost).length
  const atletesGestionats = atletes.filter(a => a.gestionat).length
  const atletesPendentsPlanificar = atletes.filter(a => a.ha_respost && !a.gestionat).length

  // Filters
  const filteredAtletes = atletes.filter(a => {
    const matchesSearch = 
      a.nom.toLowerCase().includes(search.toLowerCase()) ||
      (a.cognoms && a.cognoms.toLowerCase().includes(search.toLowerCase())) ||
      a.email.toLowerCase().includes(search.toLowerCase())

    if (!matchesSearch) return false

    if (statusFilter === 'unplanned') return a.ha_respost && !a.gestionat
    if (statusFilter === 'planned') return a.gestionat
    if (statusFilter === 'absent') return a.absent
    return true
  })

  // Sorting
  const sortedAndFilteredAtletes = [...filteredAtletes].sort((a, b) => {
    let comparison: number

    if (sortField === 'estat') {
      const getEstatRank = (ath: AtletaSubmissionSummary) => {
        if (!ath.ha_respost && !ath.absent) return 1 // Pendent
        if (ath.ha_respost && ath.estat === 'esborrany') return 2 // Esborrany
        if (ath.ha_respost && ath.estat === 'completada') return 3 // Enviat
        return 4 // Absent
      }
      comparison = getEstatRank(a) - getEstatRank(b)
    } else if (sortField === 'wellness') {
      const getWellnessRank = (ath: AtletaSubmissionSummary) => {
        if (!ath.wellness?.ha_respost) return 1 // Pendent
        if (ath.wellness.alerta === 'verd') return 2 // Òptim
        if (ath.wellness.alerta === 'groc') return 3 // Alerta
        if (ath.wellness.alerta === 'vermell') return 4 // Risc Alt
        return 1
      }
      comparison = getWellnessRank(a) - getWellnessRank(b)
      if (comparison === 0 && a.wellness?.score && b.wellness?.score) {
        comparison = a.wellness.score - b.wellness.score
      }
    } else if (sortField === 'gestionat') {
      const aVal = a.gestionat ? 1 : 0
      const bVal = b.gestionat ? 1 : 0
      comparison = aVal - bVal
    } else {
      const aNom = `${a.nom} ${a.cognoms || ''}`.trim().toLowerCase()
      const bNom = `${b.nom} ${b.cognoms || ''}`.trim().toLowerCase()
      comparison = aNom.localeCompare(bNom)
    }

    if (comparison === 0) {
      const aNom = `${a.nom} ${a.cognoms || ''}`.trim().toLowerCase()
      const bNom = `${b.nom} ${b.cognoms || ''}`.trim().toLowerCase()
      return aNom.localeCompare(bNom)
    }

    return sortDirection === 'asc' ? comparison : -comparison
  })

  const formatDate = (dateStr: string, offsetDays: number = 0) => {
    if (!dateStr) return ''
    const d = new Date(dateStr + 'T00:00:00')
    d.setDate(d.getDate() + offsetDays)
    return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}`
  }

  const getDaySlots = (slots: AtletaSubmissionSummary['slots'], dia: number) => {
    return (slots || [])
      .filter(s => s.dia === dia)
      .sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0))
  }

  const getTotalHours = (slots: AtletaSubmissionSummary['slots']) => {
    return (slots || []).reduce((acc, s) => acc + (s.durada_hores || 0), 0)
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

      {/* Header & Week Selector */}
      <div className="glass-card p-4 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
              {t('coachSubmissions.badge')}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-text-primary flex items-center gap-2.5 mt-1">
            <Calendar className="w-6 h-6 text-brand-500" /> {t('coachSubmissions.title')}
          </h2>
          <p className="text-xs sm:text-sm text-text-muted mt-0.5">
            {t('coachSubmissions.subtitle')}
          </p>
        </div>

        {/* Week Selector Controls */}
        <div className="flex items-center gap-2 w-full md:w-auto justify-between md:justify-end">
          <button 
            onClick={() => {
              const idx = weeks.findIndex(w => w.week_start === selectedWeek)
              if (idx > 0) setSelectedWeek(weeks[idx - 1].week_start)
            }}
            disabled={weeks.findIndex(w => w.week_start === selectedWeek) <= 0}
            className="p-2 rounded-xl bg-white/70 hover:bg-white text-text-primary border border-border-light shadow-sm disabled:opacity-40 transition-colors"
            title={t('coachSubmissions.prevWeekTitle')}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <select
            value={selectedWeek}
            onChange={(e) => setSelectedWeek(e.target.value)}
            className="px-3 py-2 text-xs sm:text-sm font-bold rounded-xl bg-white border border-border-light text-text-primary shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 cursor-pointer"
          >
            {weeks.map(w => (
              <option key={w.id} value={w.week_start}>
                {t('coachSubmissions.weekOption', {
                  start: formatDate(w.week_start),
                  end: formatDate(w.week_start, 6),
                  status: w.estat === 'oberta' ? t('coachSubmissions.weekStatusOpen') : t('coachSubmissions.weekStatusClosed')
                })}
              </option>
            ))}
          </select>

          <button 
            onClick={() => {
              const idx = weeks.findIndex(w => w.week_start === selectedWeek)
              if (idx >= 0 && idx < weeks.length - 1) setSelectedWeek(weeks[idx + 1].week_start)
            }}
            disabled={weeks.findIndex(w => w.week_start === selectedWeek) >= weeks.length - 1}
            className="p-2 rounded-xl bg-white/70 hover:bg-white text-text-primary border border-border-light shadow-sm disabled:opacity-40 transition-colors"
            title={t('coachSubmissions.nextWeekTitle')}
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          <Link
            to="/weeks"
            className="btn-primary text-xs py-2 px-3 shrink-0 ml-1 flex items-center gap-1.5"
            title={t('coachSubmissions.manageWeeksTitle')}
          >
            <Clock className="w-4 h-4" /> <span className="hidden sm:inline">{t('coachSubmissions.weeksBtn')}</span>
          </Link>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="glass-card p-4 text-center space-y-1">
          <span className="text-xs font-semibold text-text-muted">{t('coachSubmissions.kpiTotalAthletes')}</span>
          <p className="text-2xl font-extrabold text-text-primary">{totalAtletes}</p>
        </div>
        <div className="glass-card p-4 text-center space-y-1 border-b-2 border-b-blue-500">
          <span className="text-xs font-semibold text-text-muted">{t('coachSubmissions.kpiResponsesReceived')}</span>
          <p className="text-2xl font-extrabold text-blue-600">{atletesResposts} / {totalAtletes}</p>
        </div>
        <div className="glass-card p-4 text-center space-y-1 border-b-2 border-b-amber-500">
          <span className="text-xs font-semibold text-text-muted">{t('coachSubmissions.kpiPendingPlan')}</span>
          <p className="text-2xl font-extrabold text-amber-600">{atletesPendentsPlanificar}</p>
        </div>
        <div className="glass-card p-4 text-center space-y-1 border-b-2 border-b-emerald-500">
          <span className="text-xs font-semibold text-text-muted">{t('coachSubmissions.kpiManagedTP')}</span>
          <p className="text-2xl font-extrabold text-emerald-600">{atletesGestionats}</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="glass-card p-3 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-text-muted absolute left-3 top-3" />
            <input
              type="text"
              placeholder={t('coachSubmissions.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full text-xs sm:text-sm pl-9 pr-3 py-2 rounded-xl bg-white/80 border border-border-light focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            <button
              onClick={() => setStatusFilter('tots')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors shrink-0 ${
                statusFilter === 'tots' ? 'bg-brand-500 text-white shadow-sm' : 'bg-white/60 text-text-secondary hover:text-text-primary'
              }`}
            >
              {t('coachSubmissions.filterAll', { count: atletes.length })}
            </button>
            <button
              onClick={() => setStatusFilter('unplanned')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors shrink-0 ${
                statusFilter === 'unplanned' ? 'bg-amber-500 text-white shadow-sm' : 'bg-white/60 text-text-secondary hover:text-text-primary'
              }`}
            >
              {t('coachSubmissions.filterUnplanned', { count: atletesPendentsPlanificar })}
            </button>
            <button
              onClick={() => setStatusFilter('planned')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors shrink-0 ${
                statusFilter === 'planned' ? 'bg-emerald-600 text-white shadow-sm' : 'bg-white/60 text-text-secondary hover:text-text-primary'
              }`}
            >
              {t('coachSubmissions.filterPlanned', { count: atletesGestionats })}
            </button>
            <button
              onClick={() => setStatusFilter('absent')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors shrink-0 ${
                statusFilter === 'absent' ? 'bg-slate-700 text-white shadow-sm' : 'bg-white/60 text-text-secondary hover:text-text-primary'
              }`}
            >
              {t('coachSubmissions.filterAbsent', { count: atletes.filter(a => a.absent).length })}
            </button>
          </div>
        </div>

        {/* Sort Controls Bar */}
        <div className="pt-2 border-t border-border-light flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-bold text-text-muted flex items-center gap-1 mr-1">
              <SlidersHorizontal className="w-3.5 h-3.5 text-brand-500" /> {t('coachSubmissions.sortBy')}
            </span>
            <button
              type="button"
              onClick={() => handleSort('nom')}
              className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition-colors ${
                sortField === 'nom'
                  ? 'bg-brand-50 text-brand-600 border border-brand-200 shadow-2xs'
                  : 'bg-white/50 text-text-secondary hover:text-text-primary border border-transparent'
              }`}
            >
              <span>{t('coachSubmissions.sortName')}</span>
              {sortField === 'nom' ? (
                sortDirection === 'asc' ? <ArrowUp className="w-3 h-3 text-brand-500" /> : <ArrowDown className="w-3 h-3 text-brand-500" />
              ) : (
                <ArrowUpDown className="w-3 h-3 opacity-40" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSort('estat')}
              className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition-colors ${
                sortField === 'estat'
                  ? 'bg-brand-50 text-brand-600 border border-brand-200 shadow-2xs'
                  : 'bg-white/50 text-text-secondary hover:text-text-primary border border-transparent'
              }`}
            >
              <span>{t('coachSubmissions.sortStatus')}</span>
              {sortField === 'estat' ? (
                sortDirection === 'asc' ? <ArrowUp className="w-3 h-3 text-brand-500" /> : <ArrowDown className="w-3 h-3 text-brand-500" />
              ) : (
                <ArrowUpDown className="w-3 h-3 opacity-40" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSort('wellness')}
              className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition-colors ${
                sortField === 'wellness'
                  ? 'bg-brand-50 text-brand-600 border border-brand-200 shadow-2xs'
                  : 'bg-white/50 text-text-secondary hover:text-text-primary border border-transparent'
              }`}
            >
              <HeartPulse className="w-3 h-3 text-emerald-500" />
              <span>{t('coachSubmissions.sortWellness')}</span>
              {sortField === 'wellness' ? (
                sortDirection === 'asc' ? <ArrowUp className="w-3 h-3 text-brand-500" /> : <ArrowDown className="w-3 h-3 text-brand-500" />
              ) : (
                <ArrowUpDown className="w-3 h-3 opacity-40" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSort('gestionat')}
              className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition-colors ${
                sortField === 'gestionat'
                  ? 'bg-brand-50 text-brand-600 border border-brand-200 shadow-2xs'
                  : 'bg-white/50 text-text-secondary hover:text-text-primary border border-transparent'
              }`}
            >
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              <span>{t('coachSubmissions.sortManaged')}</span>
              {sortField === 'gestionat' ? (
                sortDirection === 'asc' ? <ArrowUp className="w-3 h-3 text-brand-500" /> : <ArrowDown className="w-3 h-3 text-brand-500" />
              ) : (
                <ArrowUpDown className="w-3 h-3 opacity-40" />
              )}
            </button>
          </div>

          <div className="text-[11px] text-text-muted">
            {t('coachSubmissions.showingCount', { shown: sortedAndFilteredAtletes.length, total: atletes.length })}
          </div>
        </div>
      </div>

      {/* Main Submissions Matrix */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <div className="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-text-muted text-sm font-medium">{t('coachSubmissions.loadingMatrix')}</p>
        </div>
      ) : sortedAndFilteredAtletes.length === 0 ? (
        <div className="glass-card p-12 text-center text-text-muted">
          <Users className="w-10 h-10 mx-auto text-slate-300 mb-2" />
          <p className="font-semibold text-sm">{t('coachSubmissions.emptyFiltered')}</p>
        </div>
      ) : (
        <>
          {/* ============================================================ */}
          {/* DESKTOP MATRIX TABLE (>= 768px)                              */}
          {/* ============================================================ */}
          <div
            tabIndex={0}
            role="region"
            aria-label={t('coachSubmissions.title')}
            className="hidden lg:block glass-card overflow-auto max-h-[calc(100vh-14rem)] scroll-pt-14"
          >
            <table className="w-full text-left text-xs border-separate border-spacing-0">
              <thead className="sticky top-0 z-20 shadow-xs [&_th]:sticky [&_th]:top-0 [&_th]:z-20 [&_th]:bg-slate-50/95 [&_th]:backdrop-blur-sm [&_th]:border-b [&_th]:border-border-light">
                <tr className="text-text-muted font-bold uppercase text-[11px]">
                  <th 
                    onClick={() => handleSort('nom')}
                    className="py-3 px-3 w-48 cursor-pointer hover:text-text-primary transition-colors select-none"
                    title={t('coachSubmissions.thAthleteTitle')}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>{t('coachSubmissions.thAthlete')}</span>
                      {sortField === 'nom' ? (
                        sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-brand-500" /> : <ArrowDown className="w-3.5 h-3.5 text-brand-500" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 opacity-40 hover:opacity-100" />
                      )}
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort('estat')}
                    className="py-3 px-2 text-center w-24 cursor-pointer hover:text-text-primary transition-colors select-none"
                    title={t('coachSubmissions.thStatusTitle')}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span>{t('coachSubmissions.thStatus')}</span>
                      {sortField === 'estat' ? (
                        sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-brand-500" /> : <ArrowDown className="w-3.5 h-3.5 text-brand-500" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 opacity-40 hover:opacity-100" />
                      )}
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort('wellness')}
                    className="py-3 px-2 text-center w-28 cursor-pointer hover:text-text-primary transition-colors select-none"
                    title={t('coachSubmissions.thWellnessTitle')}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span>{t('coachSubmissions.thWellness')}</span>
                      {sortField === 'wellness' ? (
                        sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-brand-500" /> : <ArrowDown className="w-3.5 h-3.5 text-brand-500" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 opacity-40 hover:opacity-100" />
                      )}
                    </div>
                  </th>
                  {daysShort.map((diaNom, idx) => (
                    <th key={idx} className="py-3 px-1 text-center w-28">
                      <div>{diaNom}</div>
                      <div className="text-[10px] text-text-muted font-normal">{formatDate(selectedWeek, idx)}</div>
                    </th>
                  ))}
                  <th 
                    onClick={() => handleSort('gestionat')}
                    className="py-3 px-3 text-center w-28 cursor-pointer hover:text-text-primary transition-colors select-none"
                    title={t('coachSubmissions.thManagedTitle')}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span>{t('coachSubmissions.thManaged')}</span>
                      {sortField === 'gestionat' ? (
                        sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-brand-500" /> : <ArrowDown className="w-3.5 h-3.5 text-brand-500" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 opacity-40 hover:opacity-100" />
                      )}
                    </div>
                  </th>
                  <th className="py-3 px-2 text-right w-16">{t('coachSubmissions.thAction')}</th>
                </tr>
              </thead>
              <tbody className="[&_td]:border-b [&_td]:border-border-light/70 [&_tr:last-child_td]:border-b-0">
                {sortedAndFilteredAtletes.map(ath => {
                  const totalHores = getTotalHours(ath.slots)
                  const isGestionat = ath.gestionat
                  const athleteComments = collectAthleteComments(ath, selectedWeek, daysShort, formatDate, t)
                  const athleteFullName = `${ath.nom} ${ath.cognoms || ''}`.trim()

                  return (
                    <tr 
                      key={ath.atleta_id} 
                      className={`transition-colors hover:bg-bg-hover/60 ${
                        isGestionat ? 'bg-emerald-50/20' : ath.absent ? 'bg-slate-50 opacity-60' : ''
                      }`}
                    >
                      {/* Athlete info */}
                      <td className="py-3 px-3">
                        <div className="flex flex-col gap-1">
                          <div 
                            onClick={() => setSelectedAthlete(ath)}
                            className="font-bold text-text-primary hover:text-brand-600 cursor-pointer flex items-center gap-2"
                          >
                            <div className="w-7 h-7 rounded-full bg-brand-50 text-brand-600 font-bold text-xs flex items-center justify-center shrink-0 border border-brand-200">
                              {ath.nom.charAt(0)}
                            </div>
                            <div className="min-w-0">
                              <div className="truncate max-w-[120px]">{ath.nom} {ath.cognoms}</div>
                              <div className="text-[10px] text-text-muted font-normal">
                                {t('coachSubmissions.totalLabel')} <strong className="text-brand-600">{totalHores}h</strong>
                              </div>
                            </div>
                          </div>
                          {athleteComments.length > 0 && (
                            <div className="pl-9">
                              <button
                                type="button"
                                onClick={() => setCommentsModalState({ athlete: ath })}
                                title={t('coachSubmissions.commentsBadgeTooltip', { count: athleteComments.length })}
                                aria-label={t('coachSubmissions.commentsOpenAria', { name: athleteFullName, count: athleteComments.length })}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 shadow-2xs transition-colors cursor-pointer"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                                <MessageSquareText className="w-3 h-3 shrink-0 text-amber-700" />
                                <span>{athleteComments.length}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Submission Status */}
                      <td className="py-3 px-2 text-center">
                        {ath.absent ? (
                          <span className="bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded-full">{t('coachSubmissions.statusAbsent')}</span>
                        ) : ath.ha_respost ? (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            ath.estat === 'completada' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {ath.estat === 'completada' ? t('coachSubmissions.statusSent') : t('coachSubmissions.statusDraft')}
                          </span>
                        ) : (
                          <span className="bg-rose-100 text-rose-800 text-[10px] font-bold px-2 py-0.5 rounded-full">{t('coachSubmissions.statusPending')}</span>
                        )}
                      </td>

                      {/* Wellness Semaphore Column */}
                      <td className="py-3 px-2 text-center">
                        {!ath.wellness ? (
                          <span className="text-xs text-text-muted" title={t('coachSubmissions.wellnessNoCommitment')}>—</span>
                        ) : ath.wellness.ha_respost ? (
                          <button
                            type="button"
                            onClick={() => {
                              setWellnessModalAthlete(ath)
                              setIsWellnessModalOpen(true)
                            }}
                            title={t('coachSubmissions.wellnessTooltip', { score: ath.wellness.score || 0, rpe: ath.wellness.rpe_setmanal || 0 })}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all hover:scale-105 shadow-2xs cursor-pointer"
                            style={{
                              backgroundColor: ath.wellness.alerta === 'vermell' ? '#fee2e2' : ath.wellness.alerta === 'groc' ? '#fef3c7' : '#d1fae5',
                              borderColor: ath.wellness.alerta === 'vermell' ? '#fca5a5' : ath.wellness.alerta === 'groc' ? '#fde047' : '#86efac',
                              color: ath.wellness.alerta === 'vermell' ? '#991b1b' : ath.wellness.alerta === 'groc' ? '#854d0e' : '#065f46',
                            }}
                          >
                            <span className={`w-2 h-2 rounded-full ${
                              ath.wellness.alerta === 'vermell' ? 'bg-rose-600 animate-pulse' : ath.wellness.alerta === 'groc' ? 'bg-amber-500' : 'bg-emerald-500'
                            }`} />
                            <span>
                              {ath.wellness.alerta === 'vermell'
                                ? t('coachSubmissions.wellnessHighRisk')
                                : ath.wellness.alerta === 'groc'
                                ? t('coachSubmissions.wellnessAlert')
                                : t('coachSubmissions.wellnessOptimal')}
                            </span>
                            <Eye className="w-3 h-3 opacity-60 ml-0.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setWellnessModalAthlete(ath)
                              setIsWellnessModalOpen(true)
                            }}
                            title={t('coachSubmissions.wellnessPendingTooltip')}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium text-slate-500 bg-slate-100 border border-slate-200 hover:bg-slate-200 transition-colors cursor-pointer"
                          >
                            <span>{t('coachSubmissions.statusPending')}</span>
                          </button>
                        )}
                      </td>

                      {/* 7 Days Columns */}
                      {daysShort.map((_, diaIdx) => {
                        const daySlots = getDaySlots(ath.slots, diaIdx)

                        return (
                          <td key={diaIdx} className="py-2 px-1 text-center align-top">
                            {daySlots.length === 0 ? (
                              <span className="text-[11px] text-slate-300">-</span>
                            ) : (
                              <div className="space-y-1">
                                {daySlots.map((slot, sIdx) => {
                                  const slotHasNotes = Boolean(slot.notes && slot.notes.trim())
                                  const slotCommentId = getSlotCommentId(slot, sIdx)
                                  const pillStyle = {
                                    backgroundColor: `${slot.activitat_color || '#e3001b'}15`,
                                    borderColor: `${slot.activitat_color || '#e3001b'}40`,
                                    color: slot.activitat_color || '#1e293b'
                                  }

                                  if (slotHasNotes) {
                                    return (
                                      <button
                                        key={sIdx}
                                        type="button"
                                        onClick={() => setCommentsModalState({ athlete: ath, highlightedCommentId: slotCommentId })}
                                        title={`${slot.activitat_nom} (${slot.durada_hores}h): ${slot.notes}`}
                                        aria-label={t('coachSubmissions.commentsSlotAria', {
                                          hours: slot.durada_hores,
                                          activity: slot.activitat_nom || t('coachSubmissions.commentsDefaultActivity'),
                                          day: daysShort[diaIdx]
                                        })}
                                        className="w-full p-1 rounded-lg text-[10px] font-bold border max-w-[104px] mx-auto text-left flex items-center gap-1 shadow-2xs ring-1 ring-amber-400/90 hover:brightness-95 cursor-pointer transition-all"
                                        style={pillStyle}
                                      >
                                        <span
                                          className="w-1.5 h-1.5 rounded-full shrink-0"
                                          style={{ backgroundColor: slot.activitat_color || '#e3001b' }}
                                        />
                                        <span className="truncate">{slot.durada_hores}h {slot.activitat_nom}</span>
                                        <span className="ml-auto shrink-0 inline-flex items-center justify-center w-4 h-4 rounded bg-amber-200 text-amber-900">
                                          <MessageSquareText className="w-2.5 h-2.5" />
                                        </span>
                                      </button>
                                    )
                                  }

                                  return (
                                    <div 
                                      key={sIdx}
                                      title={`${slot.activitat_nom} (${slot.durada_hores}h)`}
                                      className="p-1 rounded-lg text-[10px] font-bold border truncate max-w-[104px] mx-auto text-left flex items-center gap-1 shadow-2xs"
                                      style={pillStyle}
                                    >
                                      <span 
                                        className="w-1.5 h-1.5 rounded-full shrink-0" 
                                        style={{ backgroundColor: slot.activitat_color || '#e3001b' }}
                                      />
                                      <span className="truncate">{slot.durada_hores}h {slot.activitat_nom}</span>
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </td>
                        )
                      })}

                      {/* Gestionat Checkbox Toggle */}
                      <td className="py-3 px-3 text-center">
                        {ath.ha_respost ? (
                          <button
                            onClick={() => handleToggleGestionat(ath)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 mx-auto transition-all shadow-sm ${
                              isGestionat
                                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                : 'bg-white border border-border-light text-text-muted hover:text-emerald-700 hover:border-emerald-300'
                            }`}
                          >
                            <CheckCircle2 className={`w-3.5 h-3.5 ${isGestionat ? 'text-white' : 'text-slate-400'}`} />
                            <span>{isGestionat ? t('coachSubmissions.managedDone') : t('coachSubmissions.managedPending')}</span>
                          </button>
                        ) : (
                          <span className="text-[10px] text-text-muted italic">-</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {!ath.ha_respost && !ath.absent && (
                            <button
                              onClick={() => handleSendReminder(ath)}
                              className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 transition-colors"
                              title={t('coachSubmissions.sendReminderTitle')}
                            >
                              <Send className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => setSelectedAthlete(ath)}
                            className="p-1.5 rounded-lg bg-bg-surface hover:bg-white text-text-muted hover:text-text-primary transition-colors"
                            title={t('coachSubmissions.viewFullDetailTitle')}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* ============================================================ */}
          {/* MOBILE RESPONSIVE CARDS VIEW (< 1024px)                      */}
          {/* ============================================================ */}
          <div className="block lg:hidden space-y-3">
            {sortedAndFilteredAtletes.map(ath => {
              const totalHores = getTotalHours(ath.slots)
              const isGestionat = ath.gestionat
              const athleteComments = collectAthleteComments(ath, selectedWeek, daysShort, formatDate, t)
              const athleteFullName = `${ath.nom} ${ath.cognoms || ''}`.trim()
              const commentsCountLabel = athleteComments.length === 1
                ? t('coachSubmissions.commentsCountOne')
                : t('coachSubmissions.commentsCountMany', { count: athleteComments.length })

              return (
                <div 
                  key={ath.atleta_id}
                  className={`glass-card p-4 space-y-3 border transition-all ${
                    isGestionat ? 'border-emerald-300 bg-emerald-50/10' : 'border-border-light'
                  }`}
                >
                  {/* Athlete Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-brand-50 text-brand-600 font-bold text-sm flex items-center justify-center shrink-0 border border-brand-200">
                        {ath.nom.charAt(0)}
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-text-primary">{ath.nom} {ath.cognoms}</h4>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className="text-xs text-brand-600 font-semibold">{t('coachSubmissions.totalHoursMobile', { hours: totalHores })}</span>
                          {ath.absent ? (
                            <span className="bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded-full">{t('coachSubmissions.statusAbsent')}</span>
                          ) : ath.ha_respost ? (
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              ath.estat === 'completada' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {ath.estat === 'completada' ? t('coachSubmissions.statusSent') : t('coachSubmissions.statusDraft')}
                            </span>
                          ) : (
                            <span className="bg-rose-100 text-rose-800 text-[10px] font-bold px-2 py-0.5 rounded-full">{t('coachSubmissions.statusPending')}</span>
                          )}
                          {athleteComments.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setCommentsModalState({ athlete: ath })}
                              title={t('coachSubmissions.commentsBadgeTooltip', { count: athleteComments.length })}
                              aria-label={t('coachSubmissions.commentsOpenAria', { name: athleteFullName, count: athleteComments.length })}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 shadow-2xs transition-colors cursor-pointer"
                            >
                              <MessageSquareText className="w-3 h-3 shrink-0 text-amber-700" />
                              <span>{commentsCountLabel}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Wellness Badge */}
                    {!ath.wellness ? null : ath.wellness.ha_respost ? (
                      <button
                        type="button"
                        onClick={() => {
                          setWellnessModalAthlete(ath)
                          setIsWellnessModalOpen(true)
                        }}
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 transition-transform active:scale-95 ${
                          ath.wellness.alerta === 'vermell' ? 'bg-rose-100 text-rose-800 border-rose-300' :
                          ath.wellness.alerta === 'groc' ? 'bg-amber-100 text-amber-800 border-amber-300' :
                          'bg-emerald-100 text-emerald-800 border-emerald-300'
                        }`}
                      >
                        <HeartPulse className="w-3 h-3" />
                        {t('coachSubmissions.wellnessBadgeLabel', {
                          label: ath.wellness.alerta === 'vermell'
                            ? t('coachSubmissions.wellnessHighRisk')
                            : ath.wellness.alerta === 'groc'
                            ? t('coachSubmissions.wellnessAlert')
                            : t('coachSubmissions.wellnessOptimal')
                        })}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setWellnessModalAthlete(ath)
                          setIsWellnessModalOpen(true)
                        }}
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-slate-100 text-slate-500 border-slate-200 flex items-center gap-1"
                      >
                        <HeartPulse className="w-3 h-3 text-slate-400" /> {t('coachSubmissions.wellnessBadgeLabel', { label: t('coachSubmissions.statusPending') })}
                      </button>
                    )}
                  </div>

                  {/* 7 Days Preview Pills */}
                  <div className="grid grid-cols-7 gap-1 pt-1">
                    {daysShort.map((diaNom, diaIdx) => {
                      const daySlots = getDaySlots(ath.slots, diaIdx)
                      const hasSlots = daySlots.length > 0
                      const dayComment = athleteComments.find(c => c.sourceType === 'activity' && c.dayIndex === diaIdx)
                      const firstCommentSlot = daySlots.find(s => Boolean(s.notes && s.notes.trim()))

                      if (dayComment && firstCommentSlot) {
                        return (
                          <button
                            key={diaIdx}
                            type="button"
                            onClick={() => setCommentsModalState({ athlete: ath, highlightedCommentId: dayComment.id })}
                            aria-label={t('coachSubmissions.commentsSlotAria', {
                              hours: firstCommentSlot.durada_hores,
                              activity: firstCommentSlot.activitat_nom || t('coachSubmissions.commentsDefaultActivity'),
                              day: diaNom
                            })}
                            className="p-1 text-center rounded-lg border text-[10px] bg-brand-50 border-brand-200 text-brand-800 font-bold ring-1 ring-amber-400 cursor-pointer"
                          >
                            <div>{diaNom}</div>
                            <div>{hasSlots ? `${daySlots.reduce((a, b) => a + (b.durada_hores || 0), 0)}h` : '-'}</div>
                            <MessageSquareText className="w-2.5 h-2.5 text-amber-700 mx-auto mt-0.5" />
                          </button>
                        )
                      }

                      return (
                        <div 
                          key={diaIdx}
                          className={`p-1 text-center rounded-lg border text-[10px] ${
                            hasSlots ? 'bg-brand-50 border-brand-200 text-brand-800 font-bold' : 'bg-bg-surface/50 border-border-light text-slate-400'
                          }`}
                        >
                          <div>{diaNom}</div>
                          <div>{hasSlots ? `${daySlots.reduce((a, b) => a + (b.durada_hores || 0), 0)}h` : '-'}</div>
                        </div>
                      )
                    })}
                  </div>

                  {/* Notes summary if any */}
                  {ath.notes_setmana?.trim() && (
                    <button
                      type="button"
                      onClick={() => setCommentsModalState({ athlete: ath, highlightedCommentId: 'week' })}
                      className="w-full text-left text-xs text-text-muted bg-amber-50/60 hover:bg-amber-50 border border-amber-200 p-2 rounded-lg italic flex items-start gap-2 cursor-pointer transition-colors"
                    >
                      <MessageSquareText className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                      <span className="line-clamp-2">"{ath.notes_setmana}"</span>
                    </button>
                  )}

                  {/* Mobile Actions Bar */}
                  <div className="pt-2 border-t border-border-light flex items-center justify-between gap-2">
                    <button
                      onClick={() => handleToggleAbsent(ath)}
                      className="text-xs text-text-muted hover:text-slate-700 font-medium"
                    >
                      {ath.absent ? t('coachSubmissions.unmarkAbsent') : t('coachSubmissions.markAbsent')}
                    </button>

                    <div className="flex items-center gap-2">
                      {!ath.ha_respost && !ath.absent && (
                        <button
                          onClick={() => handleSendReminder(ath)}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-50 text-amber-700 text-xs font-bold border border-amber-200 flex items-center gap-1"
                        >
                          <Send className="w-3 h-3" /> {t('coachSubmissions.remindBtn')}
                        </button>
                      )}

                      {ath.ha_respost && (
                        <button
                          onClick={() => handleToggleGestionat(ath)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm ${
                            isGestionat 
                              ? 'bg-emerald-600 text-white' 
                              : 'bg-white border border-border-light text-text-primary'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isGestionat ? t('coachSubmissions.sortManaged') : t('coachSubmissions.markManagedBtn')}</span>
                        </button>
                      )}

                      <button
                        onClick={() => setSelectedAthlete(ath)}
                        className="p-1.5 rounded-xl bg-bg-surface border border-border-light text-text-secondary"
                        title={t('coachSubmissions.detailsTitle')}
                      >
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}

      {/* Drawer / Modal: Athlete Full Week Details */}
      {selectedAthlete && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 p-5 sm:p-7 rounded-2xl max-w-xl w-full shadow-2xl space-y-4 my-8 animate-scale-up">
            <div className="flex items-start justify-between pb-3 border-b border-border-light">
              <div>
                <h3 className="font-bold text-lg text-text-primary">
                  {selectedAthlete.nom} {selectedAthlete.cognoms}
                </h3>
                <p className="text-xs text-text-muted">{selectedAthlete.email}</p>
              </div>
              <button 
                onClick={() => setSelectedAthlete(null)}
                aria-label={t('common.close')}
                className="text-text-muted hover:text-text-primary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Wellness Details in Modal */}
            {selectedAthlete.wellness && (
              <div className={`p-4 rounded-xl border space-y-2.5 text-xs ${
                !selectedAthlete.wellness.ha_respost
                  ? 'bg-slate-50 border-slate-200'
                  : selectedAthlete.wellness.alerta === 'vermell'
                  ? 'bg-rose-50 border-rose-200'
                  : selectedAthlete.wellness.alerta === 'groc'
                  ? 'bg-amber-50 border-amber-200'
                  : 'bg-emerald-50 border-emerald-200'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-1.5 text-text-primary">
                    <HeartPulse className={`w-4 h-4 ${
                      !selectedAthlete.wellness.ha_respost
                        ? 'text-slate-400'
                        : selectedAthlete.wellness.alerta === 'vermell'
                        ? 'text-rose-600'
                        : selectedAthlete.wellness.alerta === 'groc'
                        ? 'text-amber-600'
                        : 'text-emerald-600'
                    }`} />
                    {t('coachSubmissions.wellnessBadgeLabel', {
                      label: !selectedAthlete.wellness.ha_respost
                        ? t('coachSubmissions.wellnessModalPending')
                        : selectedAthlete.wellness.alerta === 'vermell'
                        ? t('coachSubmissions.wellnessModalHighRisk')
                        : selectedAthlete.wellness.alerta === 'groc'
                        ? t('coachSubmissions.wellnessModalAlert')
                        : t('coachSubmissions.wellnessModalOptimal')
                    })}
                  </span>
                  {selectedAthlete.wellness.ha_respost && (
                    <span className="font-extrabold text-text-primary">
                      RPE: {selectedAthlete.wellness.rpe_setmanal || '-'}/10
                    </span>
                  )}
                </div>

                {selectedAthlete.wellness.ha_respost && selectedAthlete.wellness.notes && (
                  <p className="italic text-text-secondary pt-1 border-t border-border/60">
                    "{selectedAthlete.wellness.notes}"
                  </p>
                )}

                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setWellnessModalAthlete(selectedAthlete)
                      setIsWellnessModalOpen(true)
                    }}
                    className="text-[11px] font-bold text-brand-600 hover:text-brand-700 bg-white/80 hover:bg-white px-2.5 py-1 rounded-lg border border-brand-200 shadow-2xs flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" /> {t('coachSubmissions.viewFullCheck')}
                  </button>
                </div>
              </div>
            )}

            {/* Daily Schedule */}
            <div className="space-y-2">
              <h4 className="font-bold text-xs uppercase tracking-wider text-text-muted">{t('coachSubmissions.weeklyScheduleTitle')}</h4>
              <div className="space-y-1.5">
                {daysShort.map((diaNom, diaIdx) => {
                  const daySlots = getDaySlots(selectedAthlete.slots, diaIdx)

                  return (
                    <div key={diaIdx} className="p-2.5 rounded-xl bg-bg-surface flex items-start justify-between gap-3 text-xs">
                      <span className="font-bold text-text-primary w-12 shrink-0">{diaNom} {formatDate(selectedWeek, diaIdx)}</span>
                      <div className="flex-1 space-y-1">
                        {daySlots.length === 0 ? (
                          <span className="text-text-muted italic">{t('coachSubmissions.noActivity')}</span>
                        ) : (
                          daySlots.map((s, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                              <span className="font-bold" style={{ color: s.activitat_color || '#e3001b' }}>
                                {s.durada_hores}h {s.activitat_nom}
                              </span>
                              {s.notes && <span className="text-text-muted italic text-[11px] whitespace-pre-line">- {s.notes}</span>}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* General Athlete Notes */}
            {selectedAthlete.notes_setmana && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <span className="font-bold text-text-primary">{t('coachSubmissions.generalNotesLabel')}</span>
                <p className="italic text-slate-700">"{selectedAthlete.notes_setmana}"</p>
              </div>
            )}

            <div className="flex justify-between items-center pt-2 border-t border-border-light">
              <button
                onClick={() => handleToggleGestionat(selectedAthlete)}
                className={`btn-primary text-xs py-2 px-4 flex items-center gap-1.5 ${
                  selectedAthlete.gestionat ? 'bg-emerald-600 hover:bg-emerald-700' : ''
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                {selectedAthlete.gestionat ? t('coachSubmissions.modalMarkedManaged') : t('coachSubmissions.modalMarkManagedTP')}
              </button>

              <button
                onClick={() => setSelectedAthlete(null)}
                className="px-4 py-2 text-xs font-bold text-text-secondary hover:text-text-primary rounded-xl"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Dedicated Wellness Detail Modal */}
      <WellnessDetailModal
        isOpen={isWellnessModalOpen}
        onClose={() => {
          setIsWellnessModalOpen(false)
          setWellnessModalAthlete(null)
        }}
        atletaNom={wellnessModalAthlete ? `${wellnessModalAthlete.nom} ${wellnessModalAthlete.cognoms || ''}`.trim() : ''}
        weekStart={selectedWeek}
        wellness={wellnessModalAthlete?.wellness}
      />

      {/* Dedicated Athlete Comments Modal */}
      <AthleteCommentsModal
        isOpen={Boolean(commentsModalState)}
        onClose={() => setCommentsModalState(null)}
        atletaNom={
          commentsModalState
            ? `${commentsModalState.athlete.nom} ${commentsModalState.athlete.cognoms || ''}`.trim()
            : ''
        }
        weekRangeLabel={t('coachSubmissions.commentsOriginWeek', {
          start: formatDate(selectedWeek, 0),
          end: formatDate(selectedWeek, 6),
        })}
        comments={
          commentsModalState
            ? collectAthleteComments(commentsModalState.athlete, selectedWeek, daysShort, formatDate, t)
            : []
        }
        highlightedCommentId={commentsModalState?.highlightedCommentId}
        onOpenFullDetail={
          commentsModalState
            ? () => {
                const athlete = commentsModalState.athlete
                setCommentsModalState(null)
                setSelectedAthlete(athlete)
              }
            : undefined
        }
      />
    </div>
  )
}
