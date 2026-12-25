import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  BarChart3,
  Check,
  ExternalLink,
  Eye,
  FolderPlus,
  Globe,
  GraduationCap,
  Link2,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  Video,
} from 'lucide-react'
import {
  deleteAcademiaLlico,
  getAcademiaLlico,
  listAcademiaCategories,
  listAcademiaLlicons,
  regenerarAcademiaMagicToken,
  type AcademiaCategoria,
  type AcademiaLlico,
} from '../api/academia'
import { listForms, type FormWithQuestions } from '../api/forms'
import { InlineMarkdown } from '../components/MarkdownContent'
import { useAuth } from '../context/AuthContext'
import { useDialog } from '../context/DialogContext'
import { AcademiaAnalyticsModal } from '../features/academia/AcademiaAnalyticsModal'
import { AcademiaCategoriesModal } from '../features/academia/AcademiaCategoriesModal'
import { AcademiaLessonEditorModal } from '../features/academia/AcademiaLessonEditorModal'
import { queryKeys } from '../lib/queryKeys'
import { getApiErrorMessage } from '../utils/errors'

const EMPTY_CATEGORIES: AcademiaCategoria[] = []
const EMPTY_LLICONS: AcademiaLlico[] = []
const EMPTY_FORMS: FormWithQuestions[] = []

type EditorTarget = { kind: 'new' } | { kind: 'edit'; lesson: AcademiaLlico } | null

export const AcademiaManagerPage: React.FC = () => {
  const { t } = useTranslation()
  const { confirm, alert: showAlert } = useDialog()
  const { hasAcademiaEditAccess } = useAuth()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [showCategoriesModal, setShowCategoriesModal] = useState(false)
  const [editorTarget, setEditorTarget] = useState<EditorTarget>(null)
  const [analyticsLessonId, setAnalyticsLessonId] = useState<string | null>(null)

  const managerQuery = useQuery({
    queryKey: queryKeys.academia.manager(),
    enabled: hasAcademiaEditAccess,
    queryFn: async () => {
      const [cats, items, fList] = await Promise.all([
        listAcademiaCategories(),
        listAcademiaLlicons(true),
        listForms().catch(() => EMPTY_FORMS),
      ])
      return {
        categories: cats || EMPTY_CATEGORIES,
        llicons: items || EMPTY_LLICONS,
        forms: fList || EMPTY_FORMS,
      }
    },
  })

  const categories = managerQuery.data?.categories ?? EMPTY_CATEGORIES
  const llicons = managerQuery.data?.llicons ?? EMPTY_LLICONS
  const forms = managerQuery.data?.forms ?? EMPTY_FORMS
  const loading = managerQuery.isPending
  const errorMsg = managerQuery.isError
    ? getApiErrorMessage(managerQuery.error, t('academiaManager.loadError'))
    : ''

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteAcademiaLlico(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.academia.all })
    },
    onError: async (err: unknown) => {
      await showAlert(getApiErrorMessage(err, t('academiaManager.deleteLessonError')))
    },
  })

  const regenerateMagicMutation = useMutation({
    mutationFn: (id: string) => regenerarAcademiaMagicToken(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.academia.all })
    },
    onError: async (err: unknown) => {
      await showAlert(getApiErrorMessage(err, t('academiaManager.regenerateMagicError')))
    },
  })

  const openCreateModal = useCallback(() => {
    setEditorTarget({ kind: 'new' })
  }, [])

  const openEditModal = useCallback(
    async (item: AcademiaLlico) => {
      try {
        const full = await getAcademiaLlico(item.id, true)
        setEditorTarget({ kind: 'edit', lesson: full })
      } catch (err: unknown) {
        await showAlert(getApiErrorMessage(err, t('academiaManager.loadLessonError')))
      }
    },
    [t, showAlert],
  )

  useEffect(() => {
    if (loading || !hasAcademiaEditAccess) return
    const isNew = searchParams.get('new') === '1'
    const editParam = searchParams.get('edit')
    if (!isNew && !editParam) return
    let cancelled = false
    void Promise.resolve().then(() => {
      if (cancelled) return
      if (isNew) {
        openCreateModal()
        setSearchParams({}, { replace: true })
      } else if (editParam) {
        const found = llicons.find(x => x.id === editParam)
        if (found) {
          void openEditModal(found)
        }
        setSearchParams({}, { replace: true })
      }
    })
    return () => {
      cancelled = true
    }
  }, [loading, hasAcademiaEditAccess, searchParams, llicons, openCreateModal, openEditModal, setSearchParams])

  const existingTagsPool = useMemo(() => {
    const s = new Set<string>()
    llicons.forEach(l => (l.tags || []).forEach(tag => s.add(tag)))
    return Array.from(s)
  }, [llicons])

  const filteredLlicons = useMemo(() => {
    return llicons.filter(l => {
      if (categoryFilter !== 'ALL' && l.categoria_id !== categoryFilter) return false
      if (searchQuery.trim() !== '') {
        const q = searchQuery.trim().toLowerCase()
        const hay = `${l.titol} ${l.categoria_nom} ${(l.tags || []).join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [llicons, categoryFilter, searchQuery])

  if (!hasAcademiaEditAccess) {
    return <Navigate to="/academia" replace />
  }

  const handleDeleteLlico = async (l: AcademiaLlico) => {
    if (!(await confirm({ message: t('academiaManager.confirmDeleteLesson', { title: l.titol }), variant: 'danger' }))) {
      return
    }
    deleteMutation.mutate(l.id)
  }

  const handleCopyMagicLink = (l: AcademiaLlico) => {
    if (!l.magic_token) return
    const url = `${window.location.origin}/academia/p/${l.magic_token}`
    void navigator.clipboard.writeText(url)
    setCopiedId(l.id)
    setTimeout(() => setCopiedId(null), 2200)
  }

  const handleRegenerateMagic = async (l: AcademiaLlico) => {
    if (!(await confirm({ message: t('academiaManager.confirmRegenerateMagic', { title: l.titol }), variant: 'warning' }))) {
      return
    }
    regenerateMagicMutation.mutate(l.id)
  }

  return (
    <div className="space-y-6">
      {/* Capçalera Backoffice */}
      <div className="glass-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-l-4 border-l-indigo-600">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link
              to="/academia"
              className="inline-flex items-center gap-1 text-xs font-extrabold text-brand-600 hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> {t('academiaManager.backToCatalog')}
            </Link>
            <span className="text-text-muted">·</span>
            <span className="text-xs font-black uppercase tracking-wider text-indigo-700">
              {t('academiaManager.kicker')}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-text-primary flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-indigo-600" />
            {t('academiaManager.title')}
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary">{t('academiaManager.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowCategoriesModal(true)}
            className="px-3.5 py-2.5 rounded-xl bg-bg-surface hover:bg-bg-hover border border-border text-xs font-extrabold text-text-primary flex items-center gap-1.5"
          >
            <FolderPlus className="w-4 h-4 text-indigo-600" />
            <span>{t('academiaManager.categoriesBtn', { count: categories.length })}</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="btn-primary px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>{t('academiaManager.newLessonBtn')}</span>
          </button>
        </div>
      </div>

      {/* Filtres ràpids */}
      <div className="glass-card p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={t('academiaManager.searchPlaceholder')}
            className="w-full bg-bg-surface border border-border rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={e => setCategoryFilter(e.target.value)}
          className="bg-bg-surface border border-border rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold text-text-primary"
        >
          <option value="ALL">{t('academiaManager.allCategories')}</option>
          {categories.map(c => (
            <option key={c.id} value={c.id}>
              {c.nom} ({c.num_llicons})
            </option>
          ))}
        </select>
      </div>

      {/* Taula / Llistat de Lliçons */}
      {loading ? (
        <div className="glass-card p-12 flex flex-col items-center justify-center gap-3 text-text-muted">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
          <p className="text-xs font-bold">{t('academiaManager.loading')}</p>
        </div>
      ) : errorMsg ? (
        <div className="glass-card p-6 border-rose-200 bg-rose-50 text-rose-700 text-sm font-bold">{errorMsg}</div>
      ) : filteredLlicons.length === 0 ? (
        <div className="glass-card p-12 text-center space-y-3">
          <GraduationCap className="w-10 h-10 text-text-muted mx-auto" />
          <p className="text-base font-black text-text-primary">{t('academiaManager.emptyTitle')}</p>
          <button
            type="button"
            onClick={openCreateModal}
            className="btn-primary px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> {t('academiaManager.emptyCreateBtn')}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredLlicons.map(l => (
            <div
              key={l.id}
              className="glass-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-indigo-300 transition-colors"
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white text-xs font-black">
                    #{l.ordre}
                  </span>

                  {l.publicada ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-extrabold">
                      {t('academiaManager.badgePublished')}
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-extrabold">
                      {t('academiaManager.badgeDraft')}
                    </span>
                  )}

                  {l.es_publica ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-300 text-[11px] font-extrabold inline-flex items-center gap-1">
                      <Globe className="w-3 h-3" /> {t('academiaManager.badgePublic')}
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-300 text-[11px] font-bold inline-flex items-center gap-1">
                      <Lock className="w-3 h-3" /> {t('academiaManager.badgePrivate')}
                    </span>
                  )}

                  {l.categoria_nom && (
                    <span className="px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200 text-[11px] font-extrabold">
                      {l.categoria_nom}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    to={`/academia/${l.id}`}
                    className="text-sm sm:text-base font-black text-text-primary hover:text-brand-600 transition-colors"
                  >
                    <InlineMarkdown text={l.titol} />
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted pt-0.5">
                  <span className="inline-flex items-center gap-1 font-semibold text-text-secondary">
                    <Video className="w-3.5 h-3.5 text-brand-500" /> {t('academiaManager.videosCount', { count: l.videos_count })}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-text-secondary">
                    <Users className="w-3.5 h-3.5 text-indigo-500" /> {t('academiaManager.traineesViewed', { count: l.total_visites_internes })}
                  </span>
                  {l.es_publica && (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <Globe className="w-3.5 h-3.5" /> {t('academiaManager.magicVisitors', { count: l.total_visites_externes })}
                    </span>
                  )}
                  {l.form_titol && (
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-bold">
                      {t('academiaManager.formBadge', { title: l.form_titol })}
                    </span>
                  )}
                </div>
              </div>

              {/* Accions ràpides */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {l.es_publica && l.magic_token && (
                  <div className="inline-flex items-center rounded-xl border border-emerald-200 bg-emerald-50/70 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => handleCopyMagicLink(l)}
                      className="px-3 py-2 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100 inline-flex items-center gap-1.5 transition"
                      title={t('academiaManager.copyMagicTitle')}
                    >
                      {copiedId === l.id ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                      <span>{copiedId === l.id ? t('academiaManager.copied') : t('academiaManager.magicLink')}</span>
                    </button>
                    <a
                      href={`/academia/p/${l.magic_token}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-2 text-emerald-700 hover:bg-emerald-100 border-l border-emerald-200"
                      title={t('academiaManager.openMagicTitle')}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleRegenerateMagic(l)}
                      disabled={regenerateMagicMutation.isPending}
                      className="px-2 py-2 text-emerald-700 hover:bg-emerald-100 border-l border-emerald-200 disabled:opacity-50"
                      title={t('academiaManager.regenerateMagicTitle')}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setAnalyticsLessonId(l.id)}
                  className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-extrabold inline-flex items-center gap-1.5 transition"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>{t('academiaManager.analyticsBtn')}</span>
                </button>

                <Link
                  to={`/academia/${l.id}`}
                  className="p-2 rounded-xl bg-bg-surface hover:bg-bg-hover border border-border text-text-secondary hover:text-text-primary transition"
                  title={t('academiaManager.previewTitle')}
                >
                  <Eye className="w-4 h-4" />
                </Link>

                <button
                  type="button"
                  onClick={() => void openEditModal(l)}
                  className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{t('academiaManager.editBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleDeleteLlico(l)}
                  disabled={deleteMutation.isPending}
                  className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition disabled:opacity-50"
                  title={t('academiaManager.deleteLessonTitle')}
                  aria-label={t('academiaManager.deleteLessonTitle')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editorTarget && (
        <AcademiaLessonEditorModal
          key={editorTarget.kind === 'edit' ? editorTarget.lesson.id : 'new'}
          initialLesson={editorTarget.kind === 'edit' ? editorTarget.lesson : null}
          categories={categories}
          llicons={llicons}
          forms={forms}
          existingTagsPool={existingTagsPool}
          onClose={() => setEditorTarget(null)}
        />
      )}

      {analyticsLessonId && (
        <AcademiaAnalyticsModal
          key={analyticsLessonId}
          lessonId={analyticsLessonId}
          onClose={() => setAnalyticsLessonId(null)}
        />
      )}

      {showCategoriesModal && (
        <AcademiaCategoriesModal
          categories={categories}
          onClose={() => setShowCategoriesModal(false)}
        />
      )}
    </div>
  )
}
