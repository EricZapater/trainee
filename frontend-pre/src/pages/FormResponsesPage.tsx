import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { 
  ArrowLeft, 
  Search, 
  UserCheck, 
  Phone, 
  Mail, 
  MessageCircle, 
  MessageSquare,
  Star, 
  Calendar, 
  Loader2, 
  AlertCircle, 
  CheckCircle2, 
  FileText, 
  Eye, 
  Check, 
  X,
  XCircle,
  UserPlus
} from 'lucide-react'
import { 
  getFormResponses, 
  getFormDetails, 
  updateResponseStatus, 
  updateFormResponseDetails, 
  updateFormAnswer,
  assignFormResponse, 
  createUserFromFormResponse,
  type FormAnswer,
  type FormResponseWithAnswers, 
  type FormWithQuestions 
} from '../api/forms'
import { getEntrenadorsList } from '../api/entrenador'
import { useAuth } from '../context/AuthContext'
import { getDateLocale } from '../i18n'
import { getApiErrorMessage } from '../utils/errors'

export const FormResponsesPage: React.FC = () => {
  const { t, i18n } = useTranslation()
  const dateLocale = getDateLocale(i18n.language)
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()

  const [form, setForm] = useState<FormWithQuestions | null>(null)
  const [responses, setResponses] = useState<FormResponseWithAnswers[]>([])
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)

  // Filters
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'pendent' | 'contactat' | 'acceptat' | 'descartat'>('all')
  const [assignFilter, setAssignFilter] = useState<'all' | 'mine' | 'unassigned'>('all')

  // Selected response for modal
  const [selectedResponse, setSelectedResponse] = useState<FormResponseWithAnswers | null>(null)
  const [commentText, setCommentText] = useState('')
  const [savingComment, setSavingComment] = useState(false)
  const [answerComments, setAnswerComments] = useState<Record<string, string>>({})
  const [savingAnswerId, setSavingAnswerId] = useState<string | null>(null)
  const [togglingAnswerId, setTogglingAnswerId] = useState<string | null>(null)

  // Coaches list + Create User on Accept modal
  const [coaches, setCoaches] = useState<{ id: string; nom: string }[]>([])
  const [acceptModalResp, setAcceptModalResp] = useState<FormResponseWithAnswers | null>(null)
  const [wantCreateUser, setWantCreateUser] = useState<'si' | 'no'>('si')
  const [newUserNom, setNewUserNom] = useState('')
  const [newUserCognoms, setNewUserCognoms] = useState('')
  const [newUserEmail, setNewUserEmail] = useState('')
  const [newUserCoachId, setNewUserCoachId] = useState('')
  const [newUserIdioma, setNewUserIdioma] = useState<'CAT' | 'ESP' | 'ENG'>('CAT')
  const [newUserWellness, setNewUserWellness] = useState(false)
  const [creatingUser, setCreatingUser] = useState(false)
  const [createUserError, setCreateUserError] = useState('')

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3500)
  }, [])

  const loadData = useCallback(async () => {
    if (!id) return
    setLoading(true)
    try {
      const [formData, responsesData, coachesData] = await Promise.all([
        getFormDetails(id),
        getFormResponses(id),
        getEntrenadorsList().catch(() => [])
      ])
      setForm(formData)
      setResponses(responsesData)
      setCoaches(coachesData)
    } catch {
      showToast(t('formResponses.loadError'), 'error')
    } finally {
      setLoading(false)
    }
  }, [id, showToast, t])

  useEffect(() => {
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return loadData()
    })
    return () => {
      cancelled = true
    }
  }, [loadData])

  const openAcceptCreateUserModal = (r: FormResponseWithAnswers) => {
    const parts = (r.nom_candidat || '').trim().split(/\s+/)
    const first = parts[0] || ''
    const rest = parts.slice(1).join(' ')
    setAcceptModalResp(r)
    setWantCreateUser('si')
    setNewUserNom(first)
    setNewUserCognoms(rest)
    setNewUserEmail(r.email_candidat || '')
    setNewUserCoachId(r.entrenador_id || coaches[0]?.id || '')
    setNewUserIdioma('CAT')
    setNewUserWellness(false)
    setCreateUserError('')
  }

  const handleStatusChange = async (responseId: string, newStatus: string) => {
    try {
      await updateResponseStatus(responseId, newStatus)
      const target = responses.find(r => r.id === responseId)
      const nextEstat = newStatus as FormResponseWithAnswers['estat']
      setResponses(prev => prev.map(r => r.id === responseId ? { ...r, estat: nextEstat } : r))
      if (selectedResponse?.id === responseId) {
        setSelectedResponse(prev => prev ? { ...prev, estat: nextEstat } : null)
      }
      showToast(t('formResponses.statusUpdated'))

      if (newStatus === 'acceptat' && target && !target.atleta_id) {
        openAcceptCreateUserModal({ ...target, estat: 'acceptat' })
      }
    } catch {
      showToast(t('formResponses.statusError'), 'error')
    }
  }

  const handleSubmitCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!acceptModalResp) return
    if (wantCreateUser === 'no') {
      setAcceptModalResp(null)
      return
    }
    if (!newUserNom.trim() || !newUserEmail.trim() || !newUserCoachId) {
      setCreateUserError(t('formResponses.missingCreateUserFields'))
      return
    }

    setCreatingUser(true)
    setCreateUserError('')
    try {
      const res = await createUserFromFormResponse(acceptModalResp.id, {
        nom: newUserNom.trim(),
        cognoms: newUserCognoms.trim(),
        email: newUserEmail.trim().toLowerCase(),
        entrenador_id: newUserCoachId,
        idioma: newUserIdioma,
        compromis_wellness: newUserWellness
      })
      setResponses(prev =>
        prev.map(item =>
          item.id === acceptModalResp.id
            ? {
                ...item,
                estat: 'acceptat',
                atleta_id: res.atleta_id,
                atleta_nom: `${newUserNom.trim()} ${newUserCognoms.trim()}`.trim(),
                entrenador_id: res.entrenador_id,
                entrenador_nom: res.entrenador_nom || item.entrenador_nom
              }
            : item
        )
      )
      if (selectedResponse?.id === acceptModalResp.id) {
        setSelectedResponse(prev =>
          prev
            ? {
                ...prev,
                estat: 'acceptat',
                atleta_id: res.atleta_id,
                atleta_nom: `${newUserNom.trim()} ${newUserCognoms.trim()}`.trim(),
                entrenador_id: res.entrenador_id,
                entrenador_nom: res.entrenador_nom || prev.entrenador_nom
              }
            : null
        )
      }
      setAcceptModalResp(null)
      showToast(t('formResponses.userCreated', { email: res.email }))
    } catch (err: unknown) {
      setCreateUserError(getApiErrorMessage(err, t('formResponses.userCreateError')))
    } finally {
      setCreatingUser(false)
    }
  }

  const handleToggleInteresting = async (r: FormResponseWithAnswers) => {
    const newVal = !r.is_interesting
    try {
      await updateFormResponseDetails(r.id, { is_interesting: newVal })
      setResponses(prev => prev.map(item => item.id === r.id ? { ...item, is_interesting: newVal } : item))
      if (selectedResponse?.id === r.id) {
        setSelectedResponse(prev => prev ? { ...prev, is_interesting: newVal } : null)
      }
    } catch {
      showToast(t('formResponses.interestingError'), 'error')
    }
  }

  const handleAssign = async (r: FormResponseWithAnswers, assign: boolean) => {
    try {
      const res = await assignFormResponse(r.id, assign)
      setResponses(prev => prev.map(item => item.id === r.id ? {
        ...item,
        entrenador_id: res.entrenador_id,
        entrenador_nom: res.entrenador_nom
      } : item))
      if (selectedResponse?.id === r.id) {
        setSelectedResponse(prev => prev ? {
          ...prev,
          entrenador_id: res.entrenador_id,
          entrenador_nom: res.entrenador_nom
        } : null)
      }
      showToast(assign ? t('formResponses.assignedToMe') : t('formResponses.unassignedSuccess'))
    } catch {
      showToast(t('formResponses.assignError'), 'error')
    }
  }

  const handleSaveComment = async () => {
    if (!selectedResponse) return
    const trimmed = commentText.trim()
    setSavingComment(true)
    try {
      await updateFormResponseDetails(selectedResponse.id, { comentari: trimmed })
      const stored = trimmed || null
      setResponses(prev => prev.map(item => item.id === selectedResponse.id ? { ...item, comentari: stored } : item))
      setSelectedResponse(prev => prev ? { ...prev, comentari: stored } : null)
      setCommentText(trimmed)
      showToast(t('formResponses.notesSaved'))
    } catch {
      showToast(t('formResponses.notesError'), 'error')
    } finally {
      setSavingComment(false)
    }
  }

  const handleToggleAnswerInteresting = async (responseId: string, ans: FormAnswer) => {
    const newVal = !ans.is_interesting
    setTogglingAnswerId(ans.id)
    try {
      await updateFormAnswer(ans.id, { is_interesting: newVal })
      setResponses(prev =>
        prev.map(item =>
          item.id === responseId
            ? {
                ...item,
                answers: (item.answers || []).map(a =>
                  a.id === ans.id ? { ...a, is_interesting: newVal } : a
                )
              }
            : item
        )
      )
      setSelectedResponse(prev =>
        prev && prev.id === responseId
          ? {
              ...prev,
              answers: (prev.answers || []).map(a =>
                a.id === ans.id ? { ...a, is_interesting: newVal } : a
              )
            }
          : prev
      )
      showToast(newVal ? t('formResponses.answerMarkedInteresting') : t('formResponses.answerUnmarkedInteresting'))
    } catch {
      showToast(t('formResponses.answerInterestingError'), 'error')
    } finally {
      setTogglingAnswerId(null)
    }
  }

  const handleSaveAnswerComment = async (responseId: string, ans: FormAnswer) => {
    const trimmed = (answerComments[ans.id] ?? ans.comentari ?? '').trim()
    setSavingAnswerId(ans.id)
    try {
      await updateFormAnswer(ans.id, { comentari: trimmed })
      const stored = trimmed || null
      setResponses(prev =>
        prev.map(item =>
          item.id === responseId
            ? {
                ...item,
                answers: (item.answers || []).map(a =>
                  a.id === ans.id ? { ...a, comentari: stored } : a
                )
              }
            : item
        )
      )
      setSelectedResponse(prev =>
        prev && prev.id === responseId
          ? {
              ...prev,
              answers: (prev.answers || []).map(a =>
                a.id === ans.id ? { ...a, comentari: stored } : a
              )
            }
          : prev
      )
      setAnswerComments(prev => ({ ...prev, [ans.id]: trimmed }))
      showToast(t('formResponses.answerCommentSaved'))
    } catch {
      showToast(t('formResponses.answerCommentError'), 'error')
    } finally {
      setSavingAnswerId(null)
    }
  }

  const openDetailModal = (r: FormResponseWithAnswers) => {
    setSelectedResponse(r)
    setCommentText(r.comentari || '')
    const initialAnswerComments: Record<string, string> = {}
    ;(r.answers || []).forEach(a => {
      initialAnswerComments[a.id] = a.comentari || ''
    })
    setAnswerComments(initialAnswerComments)
  }

  // Filtered responses
  const filteredResponses = useMemo(() => {
    return responses.filter(r => {
      // Status filter
      if (statusFilter !== 'all' && r.estat !== statusFilter) return false

      // Assign filter
      if (assignFilter === 'mine') {
        if (r.entrenador_id !== user?.id) return false
      } else if (assignFilter === 'unassigned') {
        if (r.entrenador_id) return false
      }

      // Search query
      if (search.trim()) {
        const q = search.toLowerCase()
        const matchName = r.nom_candidat.toLowerCase().includes(q)
        const matchEmail = r.email_candidat.toLowerCase().includes(q)
        const matchPhone = (r.telefon_candidat || '').toLowerCase().includes(q)
        if (!matchName && !matchEmail && !matchPhone) return false
      }

      return true
    })
  }, [responses, statusFilter, assignFilter, search, user?.id])

  // Stat counts
  const stats = useMemo(() => {
    return {
      total: responses.length,
      pendent: responses.filter(r => r.estat === 'pendent').length,
      contactat: responses.filter(r => r.estat === 'contactat').length,
      acceptat: responses.filter(r => r.estat === 'acceptat').length,
      descartat: responses.filter(r => r.estat === 'descartat').length,
    }
  }, [responses])

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Toast Feedback */}
      {toast && (
        <div className={`fixed top-20 right-4 z-50 px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 border animate-fade-in ${
          toast.type === 'success' 
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800' 
            : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          {toast.type === 'success' ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <AlertCircle className="w-5 h-5 text-rose-600" />}
          <span className="text-sm font-semibold">{toast.message}</span>
        </div>
      )}

      {/* Top Header */}
      <div className="glass-card p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            to="/entrenador/forms"
            className="inline-flex items-center gap-1.5 text-xs text-text-muted hover:text-text-primary transition mb-1 font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t('formResponses.backToForms')}</span>
          </Link>
          <h1 className="text-xl sm:text-2xl font-bold text-text-primary tracking-tight">
            {t('formResponses.titlePrefix')} {form?.titol || t('formResponses.defaultFormTitle')}
          </h1>
          <p className="text-xs sm:text-sm text-text-muted mt-0.5">
            {t('formResponses.subtitle')}
          </p>
        </div>

        <Link
          to={`/entrenador/forms/${id}/edit`}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-bg-surface hover:bg-bg-hover text-text-primary border border-border rounded-xl text-xs font-bold transition shadow-sm self-start sm:self-auto"
        >
          <FileText className="w-4 h-4 text-brand-500" />
          <span>{t('formResponses.editQuestionsBtn')}</span>
        </Link>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <button
          onClick={() => setStatusFilter('all')}
          className={`p-3.5 rounded-2xl border text-left transition-all ${
            statusFilter === 'all' 
              ? 'bg-brand-50 border-brand-300 shadow-sm' 
              : 'glass-card hover:border-slate-300'
          }`}
        >
          <span className="text-xs uppercase tracking-wider font-semibold block text-text-muted">{t('formResponses.kpiAll')}</span>
          <span className="text-2xl font-black text-text-primary mt-1 block">{stats.total}</span>
        </button>

        <button
          onClick={() => setStatusFilter('pendent')}
          className={`p-3.5 rounded-2xl border text-left transition-all ${
            statusFilter === 'pendent' 
              ? 'bg-amber-50 border-amber-300 shadow-sm' 
              : 'glass-card hover:border-slate-300'
          }`}
        >
          <span className="text-xs uppercase tracking-wider font-semibold block text-amber-700">{t('formResponses.kpiPending')}</span>
          <span className="text-2xl font-black text-amber-700 mt-1 block">{stats.pendent}</span>
        </button>

        <button
          onClick={() => setStatusFilter('contactat')}
          className={`p-3.5 rounded-2xl border text-left transition-all ${
            statusFilter === 'contactat' 
              ? 'bg-blue-50 border-blue-300 shadow-sm' 
              : 'glass-card hover:border-slate-300'
          }`}
        >
          <span className="text-xs uppercase tracking-wider font-semibold block text-blue-700">{t('formResponses.kpiContacted')}</span>
          <span className="text-2xl font-black text-blue-700 mt-1 block">{stats.contactat}</span>
        </button>

        <button
          onClick={() => setStatusFilter('acceptat')}
          className={`p-3.5 rounded-2xl border text-left transition-all ${
            statusFilter === 'acceptat' 
              ? 'bg-emerald-50 border-emerald-300 shadow-sm' 
              : 'glass-card hover:border-slate-300'
          }`}
        >
          <span className="text-xs uppercase tracking-wider font-semibold block text-emerald-700">{t('formResponses.kpiAccepted')}</span>
          <span className="text-2xl font-black text-emerald-700 mt-1 block">{stats.acceptat}</span>
        </button>

        <button
          onClick={() => setStatusFilter('descartat')}
          className={`p-3.5 rounded-2xl border text-left transition-all ${
            statusFilter === 'descartat' 
              ? 'bg-rose-50 border-rose-300 shadow-sm' 
              : 'glass-card hover:border-slate-300'
          }`}
        >
          <span className="text-xs uppercase tracking-wider font-semibold block text-rose-700">{t('formResponses.kpiRejected')}</span>
          <span className="text-2xl font-black text-rose-700 mt-1 block">{stats.descartat}</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="glass-card p-4 flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={t('formResponses.searchPlaceholder')}
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-bg-surface border border-border rounded-xl pl-9 pr-3 py-2 text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-brand-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto">
          <button
            onClick={() => setAssignFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
              assignFilter === 'all' ? 'bg-brand-500 text-white shadow-sm' : 'bg-bg-surface text-text-secondary border border-border hover:bg-bg-hover'
            }`}
          >
            {t('formResponses.filterAllResponses')}
          </button>
          <button
            onClick={() => setAssignFilter('mine')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
              assignFilter === 'mine' ? 'bg-brand-500 text-white shadow-sm' : 'bg-bg-surface text-text-secondary border border-border hover:bg-bg-hover'
            }`}
          >
            {t('formResponses.filterMine')}
          </button>
          <button
            onClick={() => setAssignFilter('unassigned')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
              assignFilter === 'unassigned' ? 'bg-brand-500 text-white shadow-sm' : 'bg-bg-surface text-text-secondary border border-border hover:bg-bg-hover'
            }`}
          >
            {t('formResponses.filterUnassigned')}
          </button>
        </div>
      </div>

      {/* Responses Table */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <Loader2 className="w-8 h-8 text-brand-500 animate-spin" />
          <p className="text-text-muted text-sm font-medium">{t('formResponses.loading')}</p>
        </div>
      ) : filteredResponses.length === 0 ? (
        <div className="glass-card p-12 text-center text-text-muted space-y-2">
          <p className="text-base font-bold text-text-primary">{t('formResponses.emptyTitle')}</p>
          <p className="text-xs">{t('formResponses.emptyDesc')}</p>
        </div>
      ) : (
        <div className="glass-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border text-text-muted font-bold uppercase text-[11px] bg-bg-surface/50">
                  <th className="py-3 px-3 w-10 text-center">★</th>
                  <th className="py-3 px-4">{t('formResponses.colCandidate')}</th>
                  <th className="py-3 px-4">{t('formResponses.colContact')}</th>
                  <th className="py-3 px-4">{t('formResponses.colSubmittedAt')}</th>
                  <th className="py-3 px-4">{t('formResponses.colAssignedCoach')}</th>
                  <th className="py-3 px-4">{t('formResponses.colStatus')}</th>
                  <th className="py-3 px-4 text-right">{t('formResponses.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredResponses.map(r => {
                  const starredAnswersCount = (r.answers || []).filter(a => a.is_interesting).length
                  const commentedAnswersCount = (r.answers || []).filter(a => Boolean(a.comentari?.trim())).length
                  const hasAnyInteresting = Boolean(r.is_interesting || starredAnswersCount > 0)
                  return (
                  <tr
                    key={r.id}
                    className={
                      hasAnyInteresting
                        ? 'bg-amber-50/40 hover:bg-amber-50/70 transition-colors'
                        : 'hover:bg-bg-hover/50 transition-colors'
                    }
                  >
                    <td className="py-3 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleInteresting(r)}
                        className={`p-1 rounded-md transition ${
                          r.is_interesting 
                            ? 'text-amber-500 hover:text-amber-600' 
                            : 'text-slate-300 hover:text-slate-500'
                        }`}
                        title={r.is_interesting ? t('formResponses.unmarkInterestingTitle') : t('formResponses.toggleInterestingTitle')}
                        aria-label={r.is_interesting ? t('formResponses.unmarkInterestingTitle') : t('formResponses.toggleInterestingTitle')}
                      >
                        <Star className={`w-4 h-4 ${r.is_interesting ? 'fill-current' : ''}`} />
                      </button>
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-text-primary">{r.nom_candidat}</span>
                        {r.atleta_id && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold">
                            <CheckCircle2 className="w-3 h-3" /> {t('formResponses.userCreatedBadge')}
                          </span>
                        )}
                        {starredAnswersCount > 0 && (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-extrabold"
                            title={t('formResponses.starredAnswersBadge', { count: starredAnswersCount })}
                          >
                            <Star className="w-2.5 h-2.5 fill-current" /> {starredAnswersCount}
                          </span>
                        )}
                        {commentedAnswersCount > 0 && (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-extrabold"
                            title={t('formResponses.commentedAnswersBadge', { count: commentedAnswersCount })}
                          >
                            <MessageSquare className="w-2.5 h-2.5" /> {commentedAnswersCount}
                          </span>
                        )}
                      </div>
                      {r.comentari && (
                        <div className="text-[11px] text-brand-600 italic mt-0.5 line-clamp-1">
                          {t('formResponses.notePrefix', { note: r.comentari })}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex flex-col gap-0.5 text-xs">
                        <a 
                          href={`mailto:${r.email_candidat}`} 
                          className="text-text-secondary hover:text-brand-600 transition flex items-center gap-1.5"
                        >
                          <Mail className="w-3.5 h-3.5 text-text-muted" />
                          <span>{r.email_candidat}</span>
                        </a>
                        {r.telefon_candidat && (
                          <div className="flex items-center gap-2">
                            <a 
                              href={`tel:${r.telefon_candidat}`} 
                              className="text-text-secondary hover:text-brand-600 transition flex items-center gap-1.5"
                            >
                              <Phone className="w-3.5 h-3.5 text-text-muted" />
                              <span>{r.telefon_candidat}</span>
                            </a>
                            <a
                              href={`https://wa.me/${r.telefon_candidat.replace(/[^0-9]/g, '')}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-emerald-600 hover:text-emerald-700"
                              title={t('formResponses.openWhatsappTitle')}
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-4 text-xs text-text-muted whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-text-muted" />
                        <span>{new Date(r.created_at).toLocaleDateString(dateLocale, { day: '2-digit', month: '2-digit', year: 'numeric' })}</span>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {r.entrenador_nom ? (
                        <span className="inline-flex items-center gap-1 text-text-primary font-bold">
                          <UserCheck className="w-3.5 h-3.5 text-brand-500" />
                          <span>{r.entrenador_nom}</span>
                        </span>
                      ) : (
                        <span className="text-text-muted italic">{t('formResponses.unassigned')}</span>
                      )}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <select
                        value={r.estat}
                        onChange={e => handleStatusChange(r.id, e.target.value)}
                        className={`text-xs font-bold px-2.5 py-1 rounded-lg border focus:outline-none cursor-pointer ${
                          r.estat === 'pendent' ? 'bg-amber-50 text-amber-800 border-amber-300' :
                          r.estat === 'contactat' ? 'bg-blue-50 text-blue-800 border-blue-300' :
                          r.estat === 'acceptat' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' :
                          'bg-rose-50 text-rose-800 border-rose-300'
                        }`}
                      >
                        <option value="pendent">{t('formResponses.statuses.pendent')}</option>
                        <option value="contactat">{t('formResponses.statuses.contactat')}</option>
                        <option value="acceptat">{t('formResponses.statuses.acceptat')}</option>
                        <option value="descartat">{t('formResponses.statuses.descartat')}</option>
                      </select>
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {r.entrenador_id === user?.id ? (
                          <button
                            onClick={() => handleAssign(r, false)}
                            className="px-2.5 py-1 text-xs text-rose-600 hover:bg-rose-50 rounded-lg transition font-semibold"
                          >
                            {t('formResponses.unassignBtn')}
                          </button>
                        ) : (
                          <button
                            onClick={() => handleAssign(r, true)}
                            className="px-2.5 py-1 text-xs text-brand-600 hover:bg-brand-50 rounded-lg transition font-semibold"
                          >
                            {t('formResponses.assignMeBtn')}
                          </button>
                        )}

                        {r.estat === 'acceptat' && !r.atleta_id && (
                          <button
                            onClick={() => openAcceptCreateUserModal(r)}
                            className="px-2.5 py-1 text-xs bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition font-bold inline-flex items-center gap-1"
                            title={t('formResponses.createUserTitle')}
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>{t('formResponses.createUserBtn')}</span>
                          </button>
                        )}

                        <button
                          onClick={() => openDetailModal(r)}
                          className="btn-primary flex items-center gap-1 text-xs py-1 px-3 font-bold"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{t('formResponses.viewBtn')}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedResponse && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-border flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-text-primary">{selectedResponse.nom_candidat}</h3>
                  <button
                    type="button"
                    onClick={() => handleToggleInteresting(selectedResponse)}
                    title={selectedResponse.is_interesting ? t('formResponses.unmarkInterestingTitle') : t('formResponses.toggleInterestingTitle')}
                    aria-label={selectedResponse.is_interesting ? t('formResponses.unmarkInterestingTitle') : t('formResponses.toggleInterestingTitle')}
                    className={`p-1 rounded-md transition ${
                      selectedResponse.is_interesting 
                        ? 'text-amber-500 hover:text-amber-600' 
                        : 'text-slate-300 hover:text-slate-500'
                    }`}
                  >
                    <Star className={`w-4 h-4 ${selectedResponse.is_interesting ? 'fill-current' : ''}`} />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted mt-0.5">
                  <span>{t('formResponses.sentAt', { date: new Date(selectedResponse.created_at).toLocaleString(dateLocale) })}</span>
                  <span>•</span>
                  <span>{t('formResponses.assignedTo', { name: selectedResponse.entrenador_nom || t('formResponses.unassigned') })}</span>
                </div>
              </div>

              <button
                onClick={() => setSelectedResponse(null)}
                aria-label={t('common.close')}
                className="text-text-muted hover:text-text-primary p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-5 divide-y divide-border">
              {/* Contact info bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-[11px] text-text-muted uppercase font-bold">{t('formResponses.contactLabel')}</span>
                  <div className="flex items-center gap-3 text-xs">
                    <a href={`mailto:${selectedResponse.email_candidat}`} className="text-brand-600 font-semibold hover:underline flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5" />
                      <span>{selectedResponse.email_candidat}</span>
                    </a>
                    {selectedResponse.telefon_candidat && (
                      <a href={`tel:${selectedResponse.telefon_candidat}`} className="text-text-secondary font-semibold hover:underline flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5" />
                        <span>{selectedResponse.telefon_candidat}</span>
                      </a>
                    )}
                  </div>
                </div>

                {selectedResponse.telefon_candidat && (
                  <a
                    href={`https://wa.me/${selectedResponse.telefon_candidat.replace(/[^0-9]/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow-sm"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                )}
              </div>

              {/* Questions & Answers */}
              <div className="pt-4 space-y-3">
                <h4 className="text-xs font-bold text-text-primary uppercase tracking-wider">
                  {t('formResponses.answersSectionTitle')}
                </h4>

                {form?.questions?.map((q, idx) => {
                  const ans = selectedResponse.answers?.find(a => a.question_id === q.id)
                  const draftComment = ans ? (answerComments[ans.id] ?? '') : ''
                  const isCommentDirty = ans ? draftComment.trim() !== (ans.comentari ?? '').trim() : false
                  return (
                    <div
                      key={q.id}
                      className={
                        ans?.is_interesting
                          ? 'p-3.5 rounded-xl bg-amber-50/70 border border-amber-300 shadow-sm space-y-2 transition-colors'
                          : 'p-3.5 rounded-xl bg-bg-surface border border-border space-y-2 transition-colors'
                      }
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <span className="text-xs font-bold text-brand-600 shrink-0">{t('formResponses.questionPrefix', { num: idx + 1 })}</span>
                          <span className="text-xs font-bold text-text-primary">{q.pregunta}</span>
                        </div>
                        {ans && (
                          <button
                            type="button"
                            disabled={togglingAnswerId === ans.id}
                            onClick={() => handleToggleAnswerInteresting(selectedResponse.id, ans)}
                            title={ans.is_interesting ? t('formResponses.unmarkAnswerInterestingTitle') : t('formResponses.toggleAnswerInterestingTitle')}
                            aria-label={ans.is_interesting ? t('formResponses.unmarkAnswerInterestingTitle') : t('formResponses.toggleAnswerInterestingTitle')}
                            className={`p-1 rounded-md shrink-0 transition disabled:opacity-50 ${
                              ans.is_interesting
                                ? 'text-amber-500 hover:text-amber-600'
                                : 'text-slate-300 hover:text-amber-500'
                            }`}
                          >
                            <Star className={`w-4 h-4 ${ans.is_interesting ? 'fill-current' : ''}`} />
                          </button>
                        )}
                      </div>

                      <div className="pl-4 text-xs font-medium text-text-secondary">
                        {ans?.valor ? (
                          q.tipus === 'boolean' ? (
                            ans.valor === 'true' || ans.valor === '1' ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                                <Check className="w-3.5 h-3.5" /> {t('formResponses.yes')}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-rose-700 font-bold">
                                <XCircle className="w-3.5 h-3.5" /> {t('formResponses.no')}
                              </span>
                            )
                          ) : q.tipus === 'multiselect' ? (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {ans.valor
                                .split(',')
                                .map(s => s.trim())
                                .filter(Boolean)
                                .map((tag, i) => (
                                  <span
                                    key={i}
                                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                      tag.toLowerCase().startsWith('altres:')
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-brand-50 text-brand-700 border-brand-200'
                                    }`}
                                  >
                                    {tag}
                                  </span>
                                ))}
                            </div>
                          ) : (
                            <span className="whitespace-pre-line text-text-primary">{ans.valor}</span>
                          )
                        ) : (
                          <span className="text-text-muted italic text-[11px]">{t('formResponses.noAnswer')}</span>
                        )}
                      </div>

                      {ans && (
                        <div className="pt-2.5 border-t border-dashed border-border/80 space-y-1.5">
                          <label
                            htmlFor={`answer-comment-${ans.id}`}
                            className="flex items-center gap-1.5 text-[11px] font-semibold text-text-muted"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>{t('formResponses.answerCommentLabel')}</span>
                          </label>
                          <div className="flex items-start gap-2">
                            <textarea
                              id={`answer-comment-${ans.id}`}
                              rows={1}
                              value={draftComment}
                              onChange={e => setAnswerComments(prev => ({ ...prev, [ans.id]: e.target.value }))}
                              onKeyDown={e => {
                                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                  e.preventDefault()
                                  void handleSaveAnswerComment(selectedResponse.id, ans)
                                }
                              }}
                              placeholder={t('formResponses.answerCommentPlaceholder')}
                              className="flex-1 bg-white border border-border rounded-lg px-2.5 py-1.5 text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-brand-500 resize-y"
                            />
                            <button
                              type="button"
                              disabled={savingAnswerId === ans.id}
                              onClick={() => handleSaveAnswerComment(selectedResponse.id, ans)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition shrink-0 disabled:opacity-50 ${
                                isCommentDirty
                                  ? 'bg-brand-500 hover:bg-brand-600 text-white border-brand-500 shadow-sm'
                                  : 'bg-white hover:bg-bg-hover text-text-secondary border-border'
                              }`}
                            >
                              {savingAnswerId === ans.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>{t('formResponses.saveAnswerCommentBtn')}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {/* Coach Observations */}
              <div className="pt-4 space-y-2">
                <label htmlFor="form-responses-page-form-responses-coach-notes-label" className="block text-xs font-bold text-text-secondary uppercase tracking-wider">
                  {t('formResponses.coachNotesLabel')}
                </label>
                <textarea id="form-responses-page-form-responses-coach-notes-label"
                  rows={3}
                  value={commentText}
                  onChange={e => setCommentText(e.target.value)}
                  placeholder={t('formResponses.coachNotesPlaceholder')}
                  className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-text-primary placeholder-text-muted focus:outline-none focus:border-brand-500 text-xs"
                />
                <div className="flex justify-end">
                  <button
                    onClick={handleSaveComment}
                    disabled={savingComment}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-bg-surface hover:bg-bg-hover text-text-primary border border-border rounded-xl text-xs font-bold transition shadow-sm"
                  >
                    {savingComment && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{t('formResponses.saveNotesBtn')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-bg-surface border-t border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs text-text-muted font-medium">{t('formResponses.statusLabel')}</span>
                <select
                  value={selectedResponse.estat}
                  onChange={e => handleStatusChange(selectedResponse.id, e.target.value)}
                  className="text-xs font-bold px-3 py-1.5 rounded-xl border border-border bg-bg-surface text-text-primary focus:outline-none"
                >
                  <option value="pendent">{t('formResponses.statuses.pendent')}</option>
                  <option value="contactat">{t('formResponses.statuses.contactat')}</option>
                  <option value="acceptat">{t('formResponses.statuses.acceptat')}</option>
                  <option value="descartat">{t('formResponses.statuses.descartat')}</option>
                </select>
              </div>

              <button
                onClick={() => setSelectedResponse(null)}
                className="px-4 py-2 bg-bg-hover hover:bg-slate-200 text-text-primary rounded-xl text-xs font-bold transition border border-border"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Acceptat -> Crear usuari nou a TrainEE */}
      {acceptModalResp && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">{t('formResponses.acceptModalTitle')}</h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {t('formResponses.acceptModalDescPrefix')} <strong>{acceptModalResp.nom_candidat}</strong> {t('formResponses.acceptModalDescSuffix')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label={t('common.close')}
                onClick={() => setAcceptModalResp(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitCreateUser} className="p-5 space-y-4">
              {createUserError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{createUserError}</span>
                </div>
              )}

              <div>
                <label htmlFor="form-responses-page-form-responses-want-create-user-" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {t('formResponses.wantCreateUserLabel')}
                </label>
                <select id="form-responses-page-form-responses-want-create-user-"
                  value={wantCreateUser}
                  onChange={e => setWantCreateUser(e.target.value as 'si' | 'no')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:border-brand-500"
                >
                  <option value="si">{t('formResponses.wantCreateYes')}</option>
                  <option value="no">{t('formResponses.wantCreateNo')}</option>
                </select>
              </div>

              {wantCreateUser === 'si' && (
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="form-responses-page-form-responses-first-name-label" className="block text-xs font-bold text-slate-600 mb-1">{t('formResponses.firstNameLabel')}</label>
                      <input id="form-responses-page-form-responses-first-name-label"
                        type="text"
                        required
                        value={newUserNom}
                        onChange={e => setNewUserNom(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-brand-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="form-responses-page-form-responses-last-name-label" className="block text-xs font-bold text-slate-600 mb-1">{t('formResponses.lastNameLabel')}</label>
                      <input id="form-responses-page-form-responses-last-name-label"
                        type="text"
                        value={newUserCognoms}
                        onChange={e => setNewUserCognoms(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-brand-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="form-responses-page-form-responses-email-label" className="block text-xs font-bold text-slate-600 mb-1">{t('formResponses.emailLabel')}</label>
                    <input id="form-responses-page-form-responses-email-label"
                      type="email"
                      required
                      value={newUserEmail}
                      onChange={e => setNewUserEmail(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-brand-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="form-responses-page-form-responses-assigned-coach-la" className="block text-xs font-bold text-slate-600 mb-1">{t('formResponses.assignedCoachLabel')}</label>
                      <select id="form-responses-page-form-responses-assigned-coach-la"
                        required
                        value={newUserCoachId}
                        onChange={e => setNewUserCoachId(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-semibold focus:outline-none focus:border-brand-500"
                      >
                        <option value="">{t('formResponses.selectCoachPlaceholder')}</option>
                        {coaches.map(c => (
                          <option key={c.id} value={c.id}>
                            {c.nom}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="form-responses-page-form-responses-email-language-la" className="block text-xs font-bold text-slate-600 mb-1">{t('formResponses.emailLanguageLabel')}</label>
                      <select id="form-responses-page-form-responses-email-language-la"
                        value={newUserIdioma}
                        onChange={e => setNewUserIdioma(e.target.value as 'CAT' | 'ESP' | 'ENG')}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-semibold focus:outline-none focus:border-brand-500"
                      >
                        <option value="CAT">Català (CAT)</option>
                        <option value="ESP">Castellano (ESP)</option>
                        <option value="ENG">English (ENG)</option>
                      </select>
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={newUserWellness}
                      onChange={e => setNewUserWellness(e.target.checked)}
                      className="w-4 h-4 text-brand-500 rounded border-slate-300"
                    />
                    <span className="text-xs font-bold text-slate-700">{t('formResponses.wellnessCommitmentLabel')}</span>
                  </label>

                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5 leading-snug">
                    {t('formResponses.tempPasswordNotice')}
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setAcceptModalResp(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="px-5 py-2 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1.5 shadow-sm transition"
                >
                  {creatingUser && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{wantCreateUser === 'si' ? t('formResponses.createAndSendBtn') : t('formResponses.saveAndCloseBtn')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
