import React, { useState, useEffect, useMemo } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useDialog } from '../context/DialogContext'
import {
  ArrowLeft,
  GraduationCap,
  LockOpen,
  Mail,
  User,
  Loader2,
  AlertCircle,
  Settings2,
  Link2,
  Check,
  Sparkles
} from 'lucide-react'
import {
  getAcademiaLlico,
  listAcademiaLlicons,
  markAcademiaLlicoCompletada,
  updateAcademiaChecklistProgress,
  recordAcademiaVideoProgres,
  getPublicMagicLlico,
  unlockPublicMagicLlico,
  recordPublicMagicVideoProgres,
  type AcademiaLlico,
  type AcademiaPublicMagicResponse
} from '../api/academia'
import { useAuth } from '../context/AuthContext'
import { AcademiaLessonContent } from '../components/AcademiaLessonContent'
import { InlineMarkdown } from '../components/MarkdownContent'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { getApiErrorMessage } from '../utils/errors'

const VISITOR_STORAGE_KEY = 'trainee_academia_visitor_v1'

interface SavedVisitor {
  nom: string
  email: string
}

function readSavedVisitor(): SavedVisitor | null {
  try {
    const raw = localStorage.getItem(VISITOR_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed?.nom && parsed?.email) {
      return { nom: String(parsed.nom), email: String(parsed.email) }
    }
  } catch {
    // ignore
  }
  return null
}

export const AcademiaLessonPage: React.FC<{ isPublicMagic?: boolean }> = ({ isPublicMagic = false }) => {
  const { t } = useTranslation()
  const { alert: showAlert } = useDialog()
  const { id, token } = useParams<{ id?: string; token?: string }>()
  const navigate = useNavigate()
  const { user, isAuthenticated, hasAcademiaEditAccess } = useAuth()

  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [llico, setLlico] = useState<AcademiaLlico | null>(null)
  const [orderedCatalog, setOrderedCatalog] = useState<AcademiaLlico[]>([])
  const [markingCompleted, setMarkingCompleted] = useState(false)
  const [copiedMagic, setCopiedMagic] = useState(false)

  // Public Magic Link gate state
  const [publicMeta, setPublicMeta] = useState<AcademiaPublicMagicResponse | null>(null)
  const [visitorNom, setVisitorNom] = useState(() => readSavedVisitor()?.nom || '')
  const [visitorEmail, setVisitorEmail] = useState(() => readSavedVisitor()?.email || '')
  const [unlocking, setUnlocking] = useState(false)
  const [gateError, setGateError] = useState('')

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setErrorMsg('')
      try {
        if (isPublicMagic && token) {
          const saved = readSavedVisitor()
          const res = await getPublicMagicLlico(token, saved?.nom, saved?.email)
          if (cancelled) return
          setPublicMeta(res)
          if (!res.requereix_registre && res.llico_desbloquejada) {
            setLlico(res.llico_desbloquejada)
          } else {
            setLlico(null)
          }
        } else if (id) {
          const [data, catalog] = await Promise.all([
            getAcademiaLlico(id),
            listAcademiaLlicons(hasAcademiaEditAccess).catch(() => [])
          ])
          if (cancelled) return
          setLlico(data)
          setOrderedCatalog(catalog || [])
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setErrorMsg(
            getApiErrorMessage(
              err,
              isPublicMagic ? t('academiaLesson.linkInvalidError') : t('academiaLesson.loadLessonError')
            )
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [isPublicMagic, id, token, hasAcademiaEditAccess, t])

  const { prevLesson, nextLesson } = useMemo(() => {
    if (!llico || orderedCatalog.length === 0) {
      return { prevLesson: null, nextLesson: null }
    }
    const idx = orderedCatalog.findIndex(item => item.id === llico.id)
    if (idx === -1) {
      return { prevLesson: null, nextLesson: null }
    }
    const prev = idx > 0 ? orderedCatalog[idx - 1] : null
    const next = idx < orderedCatalog.length - 1 ? orderedCatalog[idx + 1] : null
    return {
      prevLesson: prev
        ? { id: prev.id, titol: prev.titol, ordre: prev.ordre, categoria_nom: prev.categoria_nom }
        : null,
      nextLesson: next
        ? { id: next.id, titol: next.titol, ordre: next.ordre, categoria_nom: next.categoria_nom }
        : null
    }
  }, [llico, orderedCatalog])

  const handleMarkCompleted = async (completada: boolean, goToNext = false) => {
    if (!llico) return
    setMarkingCompleted(true)
    try {
      await markAcademiaLlicoCompletada(llico.id, completada)
      setLlico(prev =>
        prev
          ? {
              ...prev,
              meu_vista: true,
              meu_completada: completada,
              meu_percentatge: completada
                ? 100
                : prev.videos_count > 0
                ? prev.meu_percentatge
                : 0,
              videos: completada
                ? (prev.videos || []).map(v => ({
                    ...v,
                    meu_completat: true,
                    meu_percentatge: 100
                  }))
                : prev.videos
            }
          : prev
      )
      if (goToNext && nextLesson) {
        navigate(`/academia/${nextLesson.id}`)
      }
    } catch (err: unknown) {
      await showAlert(getApiErrorMessage(err, t('academiaLesson.statusUpdateError')))
    } finally {
      setMarkingCompleted(false)
    }
  }

  const handleToggleChecklist = async (nextIds: string[]) => {
    if (!llico) return
    setLlico(prev => {
      if (!prev) return prev
      const incomplete = (prev.checklist?.length || 0) > 0 && nextIds.length < (prev.checklist?.length || 0)
      return {
        ...prev,
        meu_checklist_completats: nextIds,
        meu_completada: incomplete ? false : prev.meu_completada
      }
    })
    try {
      const res = await updateAcademiaChecklistProgress(llico.id, nextIds)
      setLlico(prev => {
        if (!prev) return prev
        const saved = res.checklist_completats || []
        const incomplete = (prev.checklist?.length || 0) > 0 && saved.length < (prev.checklist?.length || 0)
        return {
          ...prev,
          meu_checklist_completats: saved,
          meu_completada: incomplete ? false : prev.meu_completada
        }
      })
    } catch (err: unknown) {
      await showAlert(getApiErrorMessage(err, t('academiaLesson.checklistSaveError')))
    }
  }

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!token) return
    const cleanNom = visitorNom.trim()
    const cleanEmail = visitorEmail.trim().toLowerCase()
    if (!cleanNom || !cleanEmail || !cleanEmail.includes('@')) {
      setGateError(t('academiaLesson.missingVisitorFields'))
      return
    }

    setUnlocking(true)
    setGateError('')
    try {
      const res = await unlockPublicMagicLlico(token, cleanNom, cleanEmail)
      localStorage.setItem(VISITOR_STORAGE_KEY, JSON.stringify({ nom: cleanNom, email: cleanEmail }))
      setPublicMeta(res)
      if (res.llico_desbloquejada) {
        setLlico(res.llico_desbloquejada)
      }
    } catch (err: unknown) {
      setGateError(getApiErrorMessage(err, t('academiaLesson.unlockError')))
    } finally {
      setUnlocking(false)
    }
  }

  const handleCopyMagic = () => {
    if (!llico?.magic_token) return
    const url = `${window.location.origin}/academia/p/${llico.magic_token}`
    void navigator.clipboard.writeText(url)
    setCopiedMagic(true)
    setTimeout(() => setCopiedMagic(false), 2200)
  }

  const viewerIdentity = user
    ? { nom: `${user.nom || ''} ${user.cognoms || ''}`.trim(), email: user.email || '' }
    : visitorNom && visitorEmail
    ? { nom: visitorNom, email: visitorEmail }
    : undefined

  // ==========================================================
  // MODE PÚBLIC MAGIC LINK (/academia/p/:token)
  // ==========================================================
  if (isPublicMagic) {
    return (
      <div className="min-h-screen bg-bg-base text-text-primary flex flex-col">
        {/* Capçalera lleugera TrainEE Acadèmia */}
        <header className="px-4 py-3 max-w-5xl mx-auto w-full">
          <div className="glass-card px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <img src="/logo.png" alt="TrainEE" className="h-8 w-auto" />
              <div>
                <span className="font-black text-sm sm:text-base text-text-primary tracking-tight">
                  {t('academiaLesson.brandTitle')}
                </span>
                <span className="ml-2 px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200 text-[10px] font-black uppercase">
                  {t('academiaLesson.openLessonBadge')}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <LanguageSwitcher compact />
              {isAuthenticated ? (
                <Link
                  to="/academia"
                  className="px-3 py-1.5 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-bold transition"
                >
                  {t('academiaLesson.goToAcademia')}
                </Link>
              ) : (
                <Link
                  to="/login"
                  className="px-3 py-1.5 rounded-xl bg-bg-hover text-text-secondary hover:text-text-primary text-xs font-bold transition"
                >
                  {t('academiaLesson.athleteLogin')}
                </Link>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-5xl mx-auto px-4 py-4 sm:py-6 w-full">
          {loading ? (
            <div className="glass-card p-12 flex flex-col items-center justify-center gap-3 text-text-muted">
              <Loader2 className="w-9 h-9 animate-spin text-brand-500" />
              <p className="text-sm font-semibold">{t('academiaLesson.loadingPublic')}</p>
            </div>
          ) : errorMsg ? (
            <div className="max-w-md mx-auto glass-card p-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center mx-auto">
                <AlertCircle className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-black text-text-primary">{t('academiaLesson.linkUnavailableTitle')}</h2>
              <p className="text-xs sm:text-sm text-text-muted">{errorMsg}</p>
            </div>
          ) : !llico && publicMeta?.requereix_registre ? (
            /* Gate de Nom + Email per registrar visitants externs */
            <div className="max-w-lg mx-auto glass-card overflow-hidden shadow-xl border border-border">
              {publicMeta.portada_url ? (
                <div className="h-48 bg-slate-900 relative">
                  <img
                    src={publicMeta.portada_url}
                    alt={publicMeta.titol}
                    className="w-full h-full object-cover opacity-90"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-end p-5">
                    {publicMeta.categoria_nom && (
                      <span className="px-3 py-1 rounded-full bg-white/95 text-slate-900 text-xs font-extrabold">
                        {publicMeta.categoria_nom}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-6 pb-0 flex items-center gap-2">
                  <div className="w-11 h-11 rounded-2xl bg-brand-50 text-brand-600 border border-brand-200 flex items-center justify-center">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                  {publicMeta.categoria_nom && (
                    <span className="px-3 py-1 rounded-full bg-brand-50 text-brand-700 border border-brand-200 text-xs font-extrabold">
                      {publicMeta.categoria_nom}
                    </span>
                  )}
                </div>
              )}

              <div className="p-6 sm:p-7 space-y-5">
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-brand-600">
                    <Sparkles className="w-3.5 h-3.5" /> {t('academiaLesson.openContentBadge')}
                  </span>
                  <h1 className="text-xl sm:text-2xl font-black text-text-primary leading-snug">
                    <InlineMarkdown text={publicMeta.titol} />
                  </h1>
                  <p className="text-xs sm:text-sm text-text-secondary">
                    {t('academiaLesson.unlockPrompt')}
                  </p>
                </div>

                {gateError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                    {gateError}
                  </div>
                )}

                <form onSubmit={handleUnlockSubmit} className="space-y-3.5">
                  <div>
                    <label htmlFor="academia-lesson-page-academia-lesson-full-name-label" className="block text-xs font-bold text-text-secondary mb-1">{t('academiaLesson.fullNameLabel')}</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input id="academia-lesson-page-academia-lesson-full-name-label"
                        type="text"
                        required
                        value={visitorNom}
                        onChange={e => setVisitorNom(e.target.value)}
                        placeholder={t('academiaLesson.fullNamePlaceholder')}
                        className="w-full bg-bg-surface border border-border rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-brand-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="academia-lesson-page-academia-lesson-email-label" className="block text-xs font-bold text-text-secondary mb-1">{t('academiaLesson.emailLabel')}</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input id="academia-lesson-page-academia-lesson-email-label"
                        type="email"
                        required
                        value={visitorEmail}
                        onChange={e => setVisitorEmail(e.target.value)}
                        placeholder={t('academiaLesson.emailPlaceholder')}
                        className="w-full bg-bg-surface border border-border rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-brand-500"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={unlocking}
                    className="btn-primary w-full py-3 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 shadow-md disabled:opacity-50"
                  >
                    {unlocking ? <Loader2 className="w-4 h-4 animate-spin" /> : <LockOpen className="w-4 h-4" />}
                    <span>{t('academiaLesson.accessLessonBtn')}</span>
                  </button>
                </form>
              </div>
            </div>
          ) : llico ? (
            <AcademiaLessonContent
              llico={llico}
              viewerIdentity={viewerIdentity}
              onVideoProgress={(videoId, currentTime, duration) => {
                if (!token) return
                if (isAuthenticated) {
                  return recordAcademiaVideoProgres(llico.id, videoId, currentTime, duration)
                }
                const saved = readSavedVisitor()
                const nom = saved?.nom || visitorNom
                const email = saved?.email || visitorEmail
                if (nom && email) {
                  return recordPublicMagicVideoProgres(token, videoId, currentTime, duration, nom, email)
                }
              }}
            />
          ) : null}
        </main>
      </div>
    )
  }

  // ==========================================================
  // MODE INTERN AUTENTICAT (/academia/:id)
  // ==========================================================
  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {/* Barra superior de navegació */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/academia"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-surface border border-border hover:bg-bg-hover text-xs font-extrabold text-text-secondary hover:text-text-primary transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('academiaLesson.backToAcademia')}</span>
        </Link>

        {hasAcademiaEditAccess && llico && (
          <div className="flex flex-wrap items-center gap-2">
            {llico.es_publica && llico.magic_token && (
              <button
                type="button"
                onClick={handleCopyMagic}
                className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-extrabold inline-flex items-center gap-1.5 transition"
              >
                {copiedMagic ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                <span>{copiedMagic ? t('academiaLesson.magicCopied') : t('academiaLesson.copyMagicLink')}</span>
              </button>
            )}
            <Link
              to={`/academia/gestio?edit=${llico.id}`}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{t('academiaLesson.editAnalyticsBtn')}</span>
            </Link>
          </div>
        )}
      </div>

      {loading ? (
        <div className="glass-card p-12 flex flex-col items-center justify-center gap-3 text-text-muted">
          <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
          <p className="text-xs sm:text-sm font-semibold">{t('academiaLesson.loading')}</p>
        </div>
      ) : errorMsg || !llico ? (
        <div className="glass-card p-8 text-center space-y-3 border-rose-200 bg-rose-50 text-rose-700">
          <AlertCircle className="w-8 h-8 mx-auto" />
          <p className="text-sm font-bold">{errorMsg || t('academiaLesson.notFound')}</p>
        </div>
      ) : (
        <AcademiaLessonContent
          llico={llico}
          viewerIdentity={viewerIdentity}
          prevLesson={prevLesson}
          nextLesson={nextLesson}
          markingCompleted={markingCompleted}
          onMarkCompleted={handleMarkCompleted}
          onToggleChecklist={handleToggleChecklist}
          onVideoProgress={(videoId, currentTime, duration) =>
            recordAcademiaVideoProgres(llico.id, videoId, currentTime, duration)
          }
        />
      )}
    </div>
  )
}
