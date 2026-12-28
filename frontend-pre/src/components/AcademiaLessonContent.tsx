import React, { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { safeExternalUrl } from '../utils/url'
import { getApiErrorMessage } from '../utils/errors'
import {
  Play,
  CheckCircle2,
  FileText,
  Download,
  Image as ImageIcon,
  Tag,
  Clock,
  X,
  Send,
  Loader2,
  ClipboardCheck,
  ListChecks,
  Sparkles,
  RotateCcw,
  ArrowRight,
  ArrowLeft,
  Check
} from 'lucide-react'
import type { AcademiaLlico, AcademiaVideo } from '../api/academia'
import { getPublicForm, submitFormResponse, type FormWithQuestions } from '../api/forms'
import { InlineMarkdown, MarkdownBlock } from './MarkdownContent'
import { FormChoiceField, validateChoiceQuestion } from './FormChoiceField'

export function formatDurationSeconds(sec: number): string {
  const s = Math.max(0, Math.round(sec || 0))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${String(r).padStart(2, '0')}`
}

export function formatBytesSize(bytes: number): string {
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export interface AcademiaLessonNavItem {
  id: string
  titol: string
  ordre: number
  categoria_nom: string
}

interface AcademiaLessonContentProps {
  llico: AcademiaLlico
  viewerIdentity?: { nom: string; email: string }
  prevLesson?: AcademiaLessonNavItem | null
  nextLesson?: AcademiaLessonNavItem | null
  markingCompleted?: boolean
  onMarkCompleted?: (completada: boolean, goToNext?: boolean) => Promise<void> | void
  onToggleChecklist?: (completats: string[]) => Promise<void> | void
  onVideoProgress?: (videoId: string, currentTime: number, duration: number) => Promise<void> | void
}

export const AcademiaLessonContent: React.FC<AcademiaLessonContentProps> = ({
  llico,
  viewerIdentity,
  prevLesson,
  nextLesson,
  markingCompleted = false,
  onMarkCompleted,
  onToggleChecklist,
  onVideoProgress
}) => {
  const { t } = useTranslation()
  const [videosState, setVideosState] = useState<AcademiaVideo[]>(llico.videos || [])
  const [checkedIds, setCheckedIds] = useState<string[]>(llico.meu_checklist_completats || [])
  const [activeVideoIdx, setActiveVideoIdx] = useState(0)
  const [videoEnded, setVideoEnded] = useState(false)
  const [resumedAtTime, setResumedAtTime] = useState<string | null>(null)
  const [lightboxImage, setLightboxImage] = useState<{ url: string; titol: string } | null>(null)

  // Embedded form state
  const [embeddedForm, setEmbeddedForm] = useState<FormWithQuestions | null>(null)
  const [loadingForm, setLoadingForm] = useState(false)
  const [candidatNom, setCandidatNom] = useState(viewerIdentity?.nom || '')
  const [candidatEmail, setCandidatEmail] = useState(viewerIdentity?.email || '')
  const [candidatTelefon, setCandidatTelefon] = useState('')
  const [answers, setAnswers] = useState<Record<string, string | boolean>>({})
  const [submittingForm, setSubmittingForm] = useState(false)
  const [formSubmitted, setFormSubmitted] = useState(false)
  const [formError, setFormError] = useState('')

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const lastHeartbeatAtRef = useRef<number>(0)
  const appliedResumeForVideoRef = useRef<Record<string, boolean>>({})

  const [prevLlicoId, setPrevLlicoId] = useState(llico.id)
  if (llico.id !== prevLlicoId) {
    setPrevLlicoId(llico.id)
    setVideosState(llico.videos || [])
    setCheckedIds(llico.meu_checklist_completats || [])
    setActiveVideoIdx(0)
    setVideoEnded(false)
    setResumedAtTime(null)
  }

  useEffect(() => {
    appliedResumeForVideoRef.current = {}
  }, [llico.id])

  const [prevChecklist, setPrevChecklist] = useState(llico.meu_checklist_completats)
  if (llico.meu_checklist_completats !== prevChecklist) {
    setPrevChecklist(llico.meu_checklist_completats)
    setCheckedIds(llico.meu_checklist_completats || [])
  }

  const [prevCompletada, setPrevCompletada] = useState(llico.meu_completada)
  const [prevLlicoVideos, setPrevLlicoVideos] = useState(llico.videos)
  if (llico.meu_completada !== prevCompletada || llico.videos !== prevLlicoVideos) {
    setPrevCompletada(llico.meu_completada)
    setPrevLlicoVideos(llico.videos)
    if (llico.meu_completada) {
      setVideosState(llico.videos || [])
    }
  }

  const [prevViewerNom, setPrevViewerNom] = useState(viewerIdentity?.nom)
  const [prevViewerEmail, setPrevViewerEmail] = useState(viewerIdentity?.email)
  if (viewerIdentity?.nom !== prevViewerNom || viewerIdentity?.email !== prevViewerEmail) {
    setPrevViewerNom(viewerIdentity?.nom)
    setPrevViewerEmail(viewerIdentity?.email)
    if (viewerIdentity?.nom) setCandidatNom(viewerIdentity.nom)
    if (viewerIdentity?.email) setCandidatEmail(viewerIdentity.email)
  }

  const [prevFormId, setPrevFormId] = useState(llico.form_id)
  if (llico.form_id !== prevFormId) {
    setPrevFormId(llico.form_id)
    if (!llico.form_id) {
      setEmbeddedForm(null)
      setLoadingForm(false)
    } else {
      setLoadingForm(true)
      setFormSubmitted(false)
      setFormError('')
    }
  }

  // Load linked form if present
  useEffect(() => {
    if (!llico.form_id) return
    let cancelled = false
    getPublicForm(llico.form_id)
      .then(data => {
        if (cancelled) return
        setEmbeddedForm(data)
        const init: Record<string, string | boolean> = {}
        data.questions.forEach(q => {
          init[q.id] = q.tipus === 'boolean' ? false : ''
        })
        setAnswers(init)
      })
      .catch(() => {
        if (!cancelled) setEmbeddedForm(null)
      })
      .finally(() => {
        if (!cancelled) setLoadingForm(false)
      })
    return () => {
      cancelled = true
    }
  }, [llico.form_id])

  const activeVideo = videosState[activeVideoIdx] || null

  const reportProgress = (video: AcademiaVideo, currentSec: number, durationSec: number, force = false) => {
    const now = Date.now()
    if (!force && now - lastHeartbeatAtRef.current < 10000) {
      return
    }
    lastHeartbeatAtRef.current = now

    const dur = durationSec > 0 ? durationSec : video.durada_segons || 0
    if (dur <= 0 && currentSec <= 0) return

    const pct = dur > 0 ? Math.min(100, Math.round((currentSec / dur) * 100)) : 0
    setVideosState(prev =>
      prev.map(v => {
        if (v.id !== video.id) return v
        const nextPct = Math.max(v.meu_percentatge || 0, pct)
        return {
          ...v,
          meu_ultim_segon: Math.floor(currentSec),
          meu_percentatge: nextPct,
          meu_completat: v.meu_completat || nextPct >= 85
        }
      })
    )

    if (onVideoProgress) {
      try {
        void onVideoProgress(video.id, currentSec, dur)
      } catch {
        // Silent ignore on background telemetry
      }
    }
  }

  const handleVideoLoadedMetadata = () => {
    const el = videoRef.current
    if (!el || !activeVideo) return
    if (appliedResumeForVideoRef.current[activeVideo.id]) return
    appliedResumeForVideoRef.current[activeVideo.id] = true

    const savedSec = activeVideo.meu_ultim_segon || 0
    const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : activeVideo.durada_segons || 0
    if (savedSec > 3 && (dur === 0 || savedSec < dur - 5)) {
      try {
        el.currentTime = savedSec
        setResumedAtTime(formatDurationSeconds(savedSec))
      } catch {
        // Ignore seek error if stream not ready
      }
    } else {
      setResumedAtTime(null)
    }
  }

  const handleRestartFromBeginning = () => {
    if (videoRef.current) {
      videoRef.current.currentTime = 0
      void videoRef.current.play().catch(() => {})
    }
    setResumedAtTime(null)
  }

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!embeddedForm || !llico.form_id) return

    if (!candidatNom.trim() || !candidatEmail.trim()) {
      setFormError(t('academiaContent.missingContactError'))
      return
    }

    for (const q of embeddedForm.questions) {
      if (q.tipus === 'select' || q.tipus === 'multiselect') {
        const rawAnswer = answers[q.id]
        const errChoice = validateChoiceQuestion(q, typeof rawAnswer === 'string' ? rawAnswer : undefined)
        if (errChoice) {
          setFormError(errChoice)
          return
        }
      } else if (q.obligatori) {
        const val = answers[q.id]
        if (val === undefined || val === null || val === '') {
          setFormError(t('publicForm.questionRequired', { question: q.pregunta }))
          return
        }
      }
    }

    setSubmittingForm(true)
    setFormError('')
    try {
      await submitFormResponse(llico.form_id, {
        nom_candidat: candidatNom.trim(),
        email_candidat: candidatEmail.trim(),
        telefon_candidat: candidatTelefon.trim() || undefined,
        answers: embeddedForm.questions.map(q => ({
          question_id: q.id,
          valor: answers[q.id] !== undefined ? String(answers[q.id]) : null
        }))
      })
      setFormSubmitted(true)
    } catch (err: unknown) {
      setFormError(getApiErrorMessage(err, t('academiaContent.formSubmitError')))
    } finally {
      setSubmittingForm(false)
    }
  }

  const checklistItems = llico.checklist || []
  const checklistTotal = checklistItems.length
  const checklistDoneCount = checklistItems.filter(it => checkedIds.includes(it.id)).length
  const isChecklistComplete = checklistTotal === 0 || checklistDoneCount >= checklistTotal
  const remainingChecklist = Math.max(0, checklistTotal - checklistDoneCount)

  const overallPct =
    videosState.length > 0
      ? Math.round(videosState.reduce((acc, v) => acc + (v.meu_percentatge || 0), 0) / videosState.length)
      : llico.meu_completada
      ? 100
      : checklistTotal > 0
      ? Math.round((checklistDoneCount / checklistTotal) * 100)
      : 0

  const isLessonCompleted =
    isChecklistComplete &&
    (Boolean(llico.meu_completada) || (videosState.length > 0 && overallPct >= 85))
  const canMarkComplete = isLessonCompleted || isChecklistComplete

  return (
    <div className="space-y-6">
      {/* Capçalera de la Lliçó */}
      <div className="glass-card p-5 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-black tracking-wide">
              #{llico.ordre}
            </span>
            {llico.categoria_nom && (
              <span className="px-3 py-1 rounded-full bg-brand-50 text-brand-700 border border-brand-200 text-xs font-extrabold">
                {llico.categoria_nom}
              </span>
            )}
            {!llico.publicada && (
              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-xs font-extrabold">
                {t('academiaContent.draftBadge')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs font-bold">
            {videosState.length > 0 ? (
              <span
                className={`px-2.5 py-1 rounded-full border ${
                  isLessonCompleted
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : !isChecklistComplete && overallPct >= 85
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : overallPct > 0
                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {isLessonCompleted
                  ? t('academiaContent.lessonCompletedBadge')
                  : !isChecklistComplete && overallPct >= 85
                  ? t('academiaContent.checklistPendingBadge', { done: checklistDoneCount, total: checklistTotal })
                  : t('academiaContent.videoProgressBadge', { pct: overallPct })}
              </span>
            ) : onMarkCompleted ? (
              <span
                className={`px-2.5 py-1 rounded-full border ${
                  isLessonCompleted
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {isLessonCompleted
                  ? t('academiaContent.lessonDoneBadge')
                  : !isChecklistComplete
                  ? t('academiaContent.checklistPendingBadge', { done: checklistDoneCount, total: checklistTotal })
                  : t('academiaContent.pendingMarkDoneBadge')}
              </span>
            ) : null}
          </div>
        </div>

        <h1 className="text-xl sm:text-2xl md:text-3xl font-black text-text-primary leading-tight">
          <InlineMarkdown text={llico.titol} />
        </h1>

        {llico.tags && llico.tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {llico.tags.map(tag => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200"
              >
                <Tag className="w-3 h-3 text-indigo-500" />
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* Portada gran si no hi ha cap vídeo */}
        {videosState.length === 0 && llico.portada_url && (
          <div className="pt-2">
            <img
              src={llico.portada_url}
              alt={llico.titol}
              className="w-full max-h-96 object-cover rounded-2xl border border-border shadow-sm"
            />
          </div>
        )}
      </div>

      {/* Bloc Reproductor de Vídeo Cloudflare R2 + Playlist */}
      {videosState.length > 0 && activeVideo && (
        <div className="glass-card overflow-hidden border border-border">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Player Principal */}
            <div
              className={
                videosState.length > 1 ? 'lg:col-span-8 bg-slate-950 flex flex-col' : 'lg:col-span-12 bg-slate-950 flex flex-col'
              }
            >
              <div className="relative w-full aspect-video bg-black flex items-center justify-center">
                <video
                  key={activeVideo.id}
                  ref={videoRef}
                  src={activeVideo.stream_url || activeVideo.fallback_url}
                  poster={activeVideoIdx === 0 && llico.portada_url ? llico.portada_url : undefined}
                  controls
                  playsInline
                  preload="metadata"
                  controlsList="nodownload"
                  onLoadedMetadata={handleVideoLoadedMetadata}
                  onPlay={() => setVideoEnded(false)}
                  onTimeUpdate={e => {
                    const el = e.currentTarget
                    reportProgress(activeVideo, el.currentTime, el.duration || activeVideo.durada_segons, false)
                  }}
                  onPause={e => {
                    const el = e.currentTarget
                    reportProgress(activeVideo, el.currentTime, el.duration || activeVideo.durada_segons, true)
                  }}
                  onEnded={e => {
                    const el = e.currentTarget
                    const dur = el.duration || activeVideo.durada_segons || el.currentTime
                    reportProgress(activeVideo, dur, dur, true)
                    setVideoEnded(true)
                  }}
                  className="w-full h-full max-h-[72vh] object-contain"
                />

                {/* Overlay / Acció al finalitzar el vídeo */}
                {videoEnded && (
                  <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-xs flex flex-col items-center justify-center p-5 text-center text-white space-y-4 animate-fade-in">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 flex items-center justify-center">
                      <CheckCircle2 className="w-7 h-7" />
                    </div>
                    <div className="space-y-1 max-w-md">
                      <p className="text-base sm:text-lg font-black">{t('academiaContent.videoEndedTitle')}</p>
                      <p className="text-xs text-slate-300">
                        {activeVideoIdx < videosState.length - 1
                          ? t('academiaContent.videoEndedNextVideo')
                          : nextLesson
                          ? t('academiaContent.videoEndedNextLesson', { order: nextLesson.ordre, title: nextLesson.titol })
                          : t('academiaContent.videoEndedLastVideo')}
                      </p>
                    </div>

                    {onMarkCompleted && !isChecklistComplete && (
                      <div className="max-w-md px-3.5 py-2 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-100 text-xs font-semibold">
                        {t('academiaContent.checklistRemainingAlert', { count: remainingChecklist, done: checklistDoneCount, total: checklistTotal })}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      {activeVideoIdx < videosState.length - 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setVideoEnded(false)
                            setResumedAtTime(null)
                            setActiveVideoIdx(activeVideoIdx + 1)
                          }}
                          className="px-4 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-lg transition"
                        >
                          <Play className="w-4 h-4" />
                          <span>{t('academiaContent.nextVideoBtn', { next: activeVideoIdx + 2, total: videosState.length })}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      )}

                      {onMarkCompleted && !isChecklistComplete && (
                        <button
                          type="button"
                          onClick={() => {
                            setVideoEnded(false)
                            document.getElementById('academia-checklist')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                          }}
                          className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-lg transition"
                        >
                          <ListChecks className="w-4 h-4" />
                          <span>{t('academiaContent.goToChecklistBtn', { done: checklistDoneCount, total: checklistTotal })}</span>
                        </button>
                      )}

                      {onMarkCompleted && (
                        <button
                          type="button"
                          disabled={markingCompleted || !isChecklistComplete}
                          title={!isChecklistComplete ? t('academiaContent.completeChecklistFirstTitle') : undefined}
                          onClick={() => void onMarkCompleted(true, Boolean(nextLesson))}
                          className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-lg transition"
                        >
                          {markingCompleted ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Check className="w-4 h-4" />
                          )}
                          <span>
                            {nextLesson
                              ? t('academiaContent.markWatchedAndNext')
                              : t('academiaContent.markLessonWatched')}
                          </span>
                          {nextLesson && <ArrowRight className="w-4 h-4" />}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setVideoEnded(false)
                          handleRestartFromBeginning()
                        }}
                        className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> {t('academiaContent.replayBtn')}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Barra inferior del vídeo actiu */}
              <div className="px-4 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Play className="w-4 h-4 text-brand-400 shrink-0" />
                  <span className="font-bold truncate">{activeVideo.titol || t('academiaContent.defaultVideoTitle', { num: activeVideoIdx + 1 })}</span>
                  {activeVideo.durada_segons > 0 && (
                    <span className="text-slate-400 font-mono">
                      ({formatDurationSeconds(activeVideo.durada_segons)})
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  {resumedAtTime && (
                    <button
                      type="button"
                      onClick={handleRestartFromBeginning}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-amber-300 font-semibold transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{t('academiaContent.resumedRestart', { time: resumedAtTime })}</span>
                    </button>
                  )}
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-bold ${
                      activeVideo.meu_completat || activeVideo.meu_percentatge >= 85
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-white/10 text-slate-200'
                    }`}
                  >
                    {activeVideo.meu_completat || activeVideo.meu_percentatge >= 85
                      ? t('academiaContent.watchedCompleteBadge')
                      : t('academiaContent.watchedPctBadge', { pct: activeVideo.meu_percentatge || 0 })}
                  </span>
                </div>
              </div>
            </div>

            {/* Llista de reproducció (si hi ha més d'1 vídeo) */}
            {videosState.length > 1 && (
              <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-border bg-bg-surface flex flex-col">
                <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                  <p className="text-xs font-black uppercase tracking-wider text-text-secondary">
                    {t('academiaContent.lessonVideosHeading', { count: videosState.length })}
                  </p>
                  <span className="text-[11px] font-bold text-text-muted">
                    {t('academiaContent.completedRatio', {
                      done: videosState.filter(v => v.meu_completat || v.meu_percentatge >= 85).length,
                      total: videosState.length
                    })}
                  </span>
                </div>

                <div className="divide-y divide-border overflow-y-auto max-h-[420px]">
                  {videosState.map((v, idx) => {
                    const isCurrent = idx === activeVideoIdx
                    const isDone = v.meu_completat || (v.meu_percentatge || 0) >= 85
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          setVideoEnded(false)
                          setResumedAtTime(null)
                          setActiveVideoIdx(idx)
                        }}
                        className={`w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors ${
                          isCurrent ? 'bg-brand-50/80' : 'hover:bg-bg-hover'
                        }`}
                      >
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black shrink-0 mt-0.5 ${
                            isDone
                              ? 'bg-emerald-100 text-emerald-700'
                              : isCurrent
                              ? 'bg-brand-500 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isDone ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                        </div>

                        <div className="flex-1 min-w-0">
                          <p
                            className={`text-xs sm:text-sm font-bold leading-snug ${
                              isCurrent ? 'text-brand-700' : 'text-text-primary'
                            }`}
                          >
                            {v.titol || t('academiaContent.defaultVideoTitle', { num: idx + 1 })}
                          </p>
                          <div className="flex items-center gap-2 mt-1 text-[11px] text-text-muted">
                            {v.durada_segons > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {formatDurationSeconds(v.durada_segons)}
                              </span>
                            )}
                            <span>·</span>
                            <span className={isDone ? 'text-emerald-600 font-bold' : 'font-semibold'}>
                              {isDone ? t('academiaContent.completedShort') : `${v.meu_percentatge || 0}%`}
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                            <div
                              className={`h-full rounded-full transition-all ${
                                isDone ? 'bg-emerald-500' : 'bg-brand-500'
                              }`}
                              style={{ width: `${Math.min(100, v.meu_percentatge || 0)}%` }}
                            />
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Contingut Markdown de la Lliçó */}
      {llico.descripcio && llico.descripcio.trim() !== '' && (
        <div className="glass-card p-5 sm:p-7">
          <MarkdownBlock content={llico.descripcio} />
        </div>
      )}

      {/* Galeria d'Imatges Adjuntes */}
      {llico.imatges && llico.imatges.length > 0 && (
        <div className="glass-card p-5 sm:p-6 space-y-3">
          <h2 className="text-xs font-black uppercase tracking-wider text-text-secondary flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-brand-500" />
            {t('academiaContent.imagesHeading', { count: llico.imatges.length })}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {llico.imatges.map(img => (
              <button
                key={img.id || img.url}
                type="button"
                onClick={() => setLightboxImage({ url: img.url, titol: img.titol })}
                className="group relative rounded-2xl overflow-hidden border border-border bg-bg-surface text-left shadow-xs hover:shadow-md transition-all"
              >
                <img
                  src={img.url}
                  alt={img.titol || t('academiaContent.defaultImageAlt')}
                  className="w-full h-48 object-cover group-hover:scale-[1.02] transition-transform"
                />
                {img.titol && (
                  <div className="px-3 py-2 text-xs font-bold text-text-primary truncate bg-bg-surface border-t border-border">
                    {img.titol}
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Documents i PDFs Descarregables */}
      {llico.documents && llico.documents.length > 0 && (
        <div className="glass-card p-5 sm:p-6 space-y-3">
          <h2 className="text-xs font-black uppercase tracking-wider text-text-secondary flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-600" />
            {t('academiaContent.documentsHeading', { count: llico.documents.length })}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {llico.documents.map(doc => (
              <a
                key={doc.id || doc.url}
                href={safeExternalUrl(doc.url)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-border bg-bg-surface hover:border-brand-300 hover:bg-brand-50/30 transition-all group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-text-primary truncate group-hover:text-brand-700">
                      {doc.nom}
                    </p>
                    {doc.mida_bytes > 0 && (
                      <p className="text-[11px] text-text-muted">{formatBytesSize(doc.mida_bytes)}</p>
                    )}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 group-hover:bg-brand-500 group-hover:text-white text-slate-700 text-xs font-bold transition-colors shrink-0">
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('academiaContent.openDocBtn')}</span>
                </span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Checklist de la Lliçó */}
      {llico.checklist && llico.checklist.length > 0 && (() => {
        const items = llico.checklist
        const doneCount = items.filter(it => checkedIds.includes(it.id)).length
        const pct = Math.round((doneCount / items.length) * 100)
        const allChecked = doneCount === items.length

        const handleToggleItem = (itemId: string) => {
          const exists = checkedIds.includes(itemId)
          const nextIds = exists
            ? checkedIds.filter(x => x !== itemId)
            : [...checkedIds, itemId]
          setCheckedIds(nextIds)
          void onToggleChecklist?.(nextIds)
        }

        return (
          <div id="academia-checklist" className="glass-card p-5 sm:p-7 border-2 border-emerald-200/80 bg-gradient-to-br from-white via-white to-emerald-50/30 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
                  <ListChecks className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-emerald-700">
                    {t('academiaContent.checklistBadge')}
                  </span>
                  <h2 className="text-base sm:text-lg font-black text-text-primary">
                    {t('academiaContent.checklistTitle')}
                  </h2>
                </div>
              </div>

              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
                  allChecked
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {t('academiaContent.checklistRatio', { done: doneCount, total: items.length, pct })}
              </span>
            </div>

            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-300 rounded-full"
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="space-y-2">
              {items.map(item => {
                const isChecked = checkedIds.includes(item.id)
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleToggleItem(item.id)}
                    className={`w-full text-left p-3 sm:p-3.5 rounded-2xl border transition flex items-start gap-3 ${
                      isChecked
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : 'bg-white border-border hover:border-emerald-300 hover:bg-bg-hover/40'
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center border shrink-0 transition ${
                        isChecked
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white border-slate-300 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </span>
                    <span
                      className={`text-xs sm:text-sm font-semibold leading-snug ${
                        isChecked ? 'text-emerald-900 line-through opacity-80' : 'text-text-primary'
                      }`}
                    >
                      {item.text}
                    </span>
                  </button>
                )
              })}
            </div>

            {allChecked && !isLessonCompleted && onMarkCompleted && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{t('academiaContent.checklistAllDoneMsg')}</span>
              </div>
            )}
          </div>
        )
      })()}

      {/* Formulari Dinàmic Vinculat */}
      {llico.form_id && (
        <div className="glass-card p-5 sm:p-7 border-2 border-indigo-200/80 bg-gradient-to-br from-white via-white to-indigo-50/30 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-100 text-indigo-700 border border-indigo-200 flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-indigo-700">
                <Sparkles className="w-3 h-3" /> {t('academiaContent.linkedFormBadge')}
              </span>
              <h2 className="text-base sm:text-lg font-black text-text-primary">
                {embeddedForm?.titol || llico.form_titol || t('academiaContent.linkedFormDefaultTitle')}
              </h2>
              {embeddedForm?.descripcio && (
                <p className="text-xs sm:text-sm text-text-secondary mt-1 whitespace-pre-line">
                  {embeddedForm.descripcio}
                </p>
              )}
            </div>
          </div>

          {loadingForm ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-text-muted">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span>{t('academiaContent.loadingForm')}</span>
            </div>
          ) : formSubmitted ? (
            <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <p className="text-sm font-black text-emerald-900">{t('academiaContent.formSubmittedTitle')}</p>
              <p className="text-xs text-emerald-800">
                {t('academiaContent.formSubmittedDesc')}
              </p>
            </div>
          ) : embeddedForm ? (
            <form onSubmit={handleFormSubmit} className="space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                  {formError}
                </div>
              )}

              {/* Si per algun motiu no tenim nom/email o volen revisar-lo */}
              {(!viewerIdentity?.nom || !viewerIdentity?.email) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-2 border-b border-border">
                  <div>
                    <label htmlFor="academia-lesson-content-public-form-full-name-label" className="block text-xs font-bold text-text-secondary mb-1">{t('publicForm.fullNameLabel')}</label>
                    <input id="academia-lesson-content-public-form-full-name-label"
                      type="text"
                      required
                      value={candidatNom}
                      onChange={e => setCandidatNom(e.target.value)}
                      className="w-full bg-bg-surface border border-border rounded-xl px-3.5 py-2 text-xs sm:text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="academia-lesson-content-public-form-email-label" className="block text-xs font-bold text-text-secondary mb-1">{t('publicForm.emailLabel')}</label>
                    <input id="academia-lesson-content-public-form-email-label"
                      type="email"
                      required
                      value={candidatEmail}
                      onChange={e => setCandidatEmail(e.target.value)}
                      className="w-full bg-bg-surface border border-border rounded-xl px-3.5 py-2 text-xs sm:text-sm"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-4">
                {embeddedForm.questions.map((q, idx) => {
                  return (
                    <div key={q.id} className="space-y-1.5">
                      <span className="text-xs sm:text-sm font-bold text-text-primary flex items-center gap-1.5">
                        <span className="text-indigo-600 font-black">{idx + 1}.</span>
                        <span>{q.pregunta}</span>
                        {q.obligatori && <span className="text-rose-500">*</span>}
                      </span>

                      {q.tipus === 'text' && (
                        <input
                          type="text"
                          required={q.obligatori}
                          value={String(answers[q.id] || '')}
                          onChange={e => setAnswers(prev => ({ ...prev, [q.id]: e.target.value }))}
                          placeholder={t('publicForm.textPlaceholder')}
                          className="w-full bg-bg-surface border border-border rounded-xl px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none focus:border-indigo-500"
                        />
                      )}

                      {q.tipus === 'textarea' && (
                        <textarea
                          rows={3}
                          required={q.obligatori}
                          value={String(answers[q.id] || '')}
                          onChange={e => setAnswers(prev => ({ ...prev, [q.id]: e.target.value }))}
                          placeholder={t('publicForm.textareaPlaceholder')}
                          className="w-full bg-bg-surface border border-border rounded-xl px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none focus:border-indigo-500"
                        />
                      )}

                      {q.tipus === 'number' && (
                        <input
                          type="number"
                          required={q.obligatori}
                          value={String(answers[q.id] || '')}
                          onChange={e => setAnswers(prev => ({ ...prev, [q.id]: e.target.value }))}
                          className="w-full bg-bg-surface border border-border rounded-xl px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none focus:border-indigo-500"
                        />
                      )}

                      {(q.tipus === 'select' || q.tipus === 'multiselect') && (
                        <FormChoiceField
                          question={q}
                          value={String(answers[q.id] || '')}
                          onChange={val => setAnswers(prev => ({ ...prev, [q.id]: val }))}
                          accent="indigo"
                        />
                      )}

                      {q.tipus === 'boolean' && (
                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => setAnswers(prev => ({ ...prev, [q.id]: true }))}
                            className={`px-4 py-1.5 rounded-xl text-xs font-bold border transition ${
                              answers[q.id] === true
                                ? 'bg-indigo-600 border-indigo-600 text-white'
                                : 'bg-bg-surface border-border text-text-secondary hover:bg-bg-hover'
                            }`}
                          >
                            {t('publicForm.yes')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setAnswers(prev => ({ ...prev, [q.id]: false }))}
                            className={`px-4 py-1.5 rounded-xl text-xs font-bold border transition ${
                              answers[q.id] === false
                                ? 'bg-slate-700 border-slate-700 text-white'
                                : 'bg-bg-surface border-border text-text-secondary hover:bg-bg-hover'
                            }`}
                          >
                            {t('publicForm.no')}
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                  <input
                    type="tel"
                    value={candidatTelefon}
                    onChange={e => setCandidatTelefon(e.target.value)}
                    placeholder={t('academiaContent.phonePlaceholder')}
                    className="bg-bg-surface border border-border rounded-xl px-3.5 py-2 text-xs w-full sm:w-64"
                  />
                  <button
                    type="submit"
                    disabled={submittingForm}
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-sm disabled:opacity-50"
                  >
                    {submittingForm ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>{t('academiaContent.submitAnswersBtn')}</span>
                  </button>
                </div>
              </div>
            </form>
          ) : null}
        </div>
      )}

      {/* Barra de Completar Lliçó (tant amb vídeo com sense vídeo) + Navegació següent/anterior */}
      {(onMarkCompleted || prevLesson || nextLesson) && (
        <div className="glass-card p-5 sm:p-6 border-t-4 border-t-emerald-500 space-y-4">
          {onMarkCompleted && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-sm sm:text-base font-black text-text-primary">
                  <CheckCircle2
                    className={`w-5 h-5 ${isLessonCompleted ? 'text-emerald-600' : 'text-slate-400'}`}
                  />
                  <span>
                    {isLessonCompleted
                      ? videosState.length > 0
                        ? t('academiaContent.markedWatchedTitle')
                        : t('academiaContent.markedDoneTitle')
                      : videosState.length > 0
                      ? t('academiaContent.finishedWatchingTitle')
                      : t('academiaContent.markDonePromptTitle')}
                  </span>
                </div>
                <p className="text-xs text-text-secondary">
                  {nextLesson
                    ? t('academiaContent.nextLessonInfo', {
                        categorySuffix:
                          nextLesson.categoria_nom && nextLesson.categoria_nom !== llico.categoria_nom
                            ? ` (${nextLesson.categoria_nom})`
                            : '',
                        order: nextLesson.ordre,
                        title: nextLesson.titol
                      })
                    : t('academiaContent.lastLessonInfo')}
                </p>
                {!isLessonCompleted && !isChecklistComplete && (
                  <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-1.5 inline-block">
                    {t('academiaContent.completeChecklistToFinish', { done: checklistDoneCount, total: checklistTotal })}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={markingCompleted || !canMarkComplete}
                  title={!canMarkComplete ? t('academiaContent.completeChecklistFirstTitle') : undefined}
                  onClick={() => void onMarkCompleted(!isLessonCompleted, false)}
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border transition disabled:opacity-50 disabled:cursor-not-allowed ${
                    isLessonCompleted
                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-bg-surface hover:bg-bg-hover text-text-primary border-border'
                  }`}
                >
                  {markingCompleted ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>
                    {isLessonCompleted
                      ? videosState.length > 0
                        ? t('academiaContent.watchedUnmark')
                        : t('academiaContent.doneUnmark')
                      : videosState.length > 0
                      ? t('academiaContent.markAsWatched')
                      : t('academiaContent.markAsDone')}
                  </span>
                </button>

                {nextLesson && (
                  <button
                    type="button"
                    disabled={markingCompleted || !canMarkComplete}
                    title={!canMarkComplete ? t('academiaContent.completeChecklistFirstTitle') : undefined}
                    onClick={() => void onMarkCompleted(true, true)}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-sm transition"
                  >
                    <span>
                      {isLessonCompleted
                        ? t('academiaContent.goToNextLesson')
                        : videosState.length > 0
                        ? t('academiaContent.markWatchedAndNextShort')
                        : t('academiaContent.markDoneAndNextShort')}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {(prevLesson || nextLesson) && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              {prevLesson ? (
                <Link
                  to={`/academia/${prevLesson.id}`}
                  className="px-3.5 py-2.5 rounded-xl border border-border bg-bg-surface hover:bg-bg-hover flex items-center gap-2.5 transition text-left"
                >
                  <ArrowLeft className="w-4 h-4 text-text-muted shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase text-text-muted">
                      {t('academiaContent.prevLessonLabel')} {prevLesson.categoria_nom ? `· ${prevLesson.categoria_nom}` : ''}
                    </div>
                    <div className="text-xs font-black text-text-primary truncate max-w-[260px]">
                      #{prevLesson.ordre} · {prevLesson.titol}
                    </div>
                  </div>
                </Link>
              ) : (
                <div />
              )}

              {nextLesson && (
                <Link
                  to={`/academia/${nextLesson.id}`}
                  className="px-3.5 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 flex items-center justify-end gap-2.5 transition text-right"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase text-indigo-700">
                      {t('academiaContent.nextLessonLabel')} {nextLesson.categoria_nom ? `· ${nextLesson.categoria_nom}` : ''}
                    </div>
                    <div className="text-xs font-black text-indigo-950 truncate max-w-[260px]">
                      #{nextLesson.ordre} · {nextLesson.titol}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-indigo-600 shrink-0" />
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      {/* Lightbox d'Imatge */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-5xl w-full max-h-[90vh] flex flex-col items-center"
            onClick={e => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label={t('common.close')}
              className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxImage.url}
              alt={lightboxImage.titol}
              className="max-h-[82vh] w-auto object-contain rounded-2xl shadow-2xl"
            />
            {lightboxImage.titol && (
              <p className="mt-3 text-xs sm:text-sm font-bold text-white bg-black/50 px-4 py-1.5 rounded-full">
                {lightboxImage.titol}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
