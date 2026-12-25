import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { Link, useSearchParams, Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useDialog } from '../context/DialogContext'
import { getDateLocale } from '../i18n'
import { getApiErrorMessage } from '../utils/errors'
import {
  GraduationCap,
  Plus,
  Pencil,
  Trash2,
  BarChart3,
  Link2,
  RefreshCw,
  Check,
  Search,
  Video,
  Image as ImageIcon,
  FileText,
  Globe,
  Lock,
  Eye,
  ArrowLeft,
  Upload,
  Loader2,
  X,
  CheckCircle2,
  Clock,
  Users,
  FolderPlus,
  Bold,
  Italic,
  Heading2,
  List,
  ListChecks,
  ChevronUp,
  ChevronDown,
  Quote,
  ExternalLink
} from 'lucide-react'
import {
  listAcademiaCategories,
  createAcademiaCategoria,
  deleteAcademiaCategoria,
  listAcademiaLlicons,
  getAcademiaLlico,
  createAcademiaLlico,
  updateAcademiaLlico,
  deleteAcademiaLlico,
  regenerarAcademiaMagicToken,
  getAcademiaLlicoAnalitica,
  uploadAcademiaAsset,
  uploadAcademiaVideoDirectR2,
  type AcademiaCategoria,
  type AcademiaLlico,
  type AcademiaImatgeItem,
  type AcademiaDocumentItem,
  type AcademiaChecklistItem,
  type UpsertAcademiaVideoInput,
  type AcademiaLlicoAnaliticaResponse
} from '../api/academia'
import { listForms, type FormWithQuestions } from '../api/forms'
import { useAuth } from '../context/AuthContext'
import { FormTagsInput } from '../components/FormTagsInput'
import { InlineMarkdown, MarkdownBlock } from '../components/MarkdownContent'
import { formatDurationSeconds, formatBytesSize } from '../components/AcademiaLessonContent'

export const AcademiaManagerPage: React.FC = () => {
  const { t, i18n } = useTranslation()
  const { confirm, alert: showAlert } = useDialog()
  const { hasAcademiaEditAccess } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const [categories, setCategories] = useState<AcademiaCategoria[]>([])
  const [llicons, setLlicons] = useState<AcademiaLlico[]>([])
  const [forms, setForms] = useState<FormWithQuestions[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  // Filtres Backoffice
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [showCategoriesModal, setShowCategoriesModal] = useState(false)
  const [newCatModalName, setNewCatModalName] = useState('')
  const [creatingCatModal, setCreatingCatModal] = useState(false)

  // Estat Editor de Lliçó
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [savingLlico, setSavingLlico] = useState(false)
  const [editorError, setEditorError] = useState('')
  const [mdTab, setMdTab] = useState<'WRITE' | 'PREVIEW'>('WRITE')

  // Camps del formulari de Lliçó
  const [titol, setTitol] = useState('')
  const [descripcio, setDescripcio] = useState('')
  const [categoriaId, setCategoriaId] = useState<string>('')
  const [showInlineNewCat, setShowInlineNewCat] = useState(false)
  const [inlineNewCatName, setInlineNewCatName] = useState('')
  const [creatingInlineCat, setCreatingInlineCat] = useState(false)
  const [tags, setTags] = useState<string[]>([])
  const [ordre, setOrdre] = useState<number>(1)
  const [publicada, setPublicada] = useState<boolean>(false)
  const [esPublica, setEsPublica] = useState<boolean>(false)
  const [portadaR2Key, setPortadaR2Key] = useState('')
  const [portadaUrl, setPortadaUrl] = useState('')
  const [imatges, setImatges] = useState<AcademiaImatgeItem[]>([])
  const [documents, setDocuments] = useState<AcademiaDocumentItem[]>([])
  const [checklist, setChecklist] = useState<AcademiaChecklistItem[]>([])
  const [newChecklistText, setNewChecklistText] = useState('')
  const [formId, setFormId] = useState<string>('')
  const [videos, setVideos] = useState<UpsertAcademiaVideoInput[]>([])

  // Estats de pujada R2
  const [uploadingCover, setUploadingCover] = useState(false)
  const [uploadingGallery, setUploadingGallery] = useState(false)
  const [uploadingDoc, setUploadingDoc] = useState(false)
  const [uploadingVideo, setUploadingVideo] = useState(false)
  const [videoUploadPct, setVideoUploadPct] = useState(0)

  // Modal d'Analítica Detallada
  const [analyticsOpen, setAnalyticsOpen] = useState(false)
  const [analyticsLoading, setAnalyticsLoading] = useState(false)
  const [analyticsData, setAnalyticsData] = useState<AcademiaLlicoAnaliticaResponse | null>(null)
  const [analyticsTab, setAnalyticsTab] = useState<'VISTOS' | 'PENDENTS' | 'MAGIC'>('VISTOS')
  const [analyticsSearch, setAnalyticsSearch] = useState('')

  const reloadAll = useCallback(async () => {
    setLoading(true)
    setErrorMsg('')
    try {
      const [cats, items, fList] = await Promise.all([
        listAcademiaCategories(),
        listAcademiaLlicons(true),
        listForms().catch(() => [] as FormWithQuestions[])
      ])
      setCategories(cats || [])
      setLlicons(items || [])
      setForms(fList || [])
    } catch (err: unknown) {
      setErrorMsg(getApiErrorMessage(err, t('academiaManager.loadError')))
    } finally {
      setLoading(false)
    }
  }, [t])

  const openCreateModal = useCallback(() => {
    const defaultCatId = categories[0]?.id || ''
    const maxOrdre = llicons
      .filter(x => (x.categoria_id || '') === (defaultCatId || ''))
      .reduce((acc, x) => Math.max(acc, x.ordre || 0), 0)
    setEditingId(null)
    setTitol('')
    setDescripcio('')
    setCategoriaId(defaultCatId)
    setShowInlineNewCat(false)
    setInlineNewCatName('')
    setTags([])
    setOrdre(maxOrdre + 1)
    setPublicada(false)
    setEsPublica(false)
    setPortadaR2Key('')
    setPortadaUrl('')
    setImatges([])
    setDocuments([])
    setChecklist([])
    setNewChecklistText('')
    setFormId('')
    setVideos([])
    setMdTab('WRITE')
    setEditorError('')
    setEditorOpen(true)
  }, [categories, llicons])

  const openEditModal = useCallback(async (item: AcademiaLlico) => {
    setEditorError('')
    setMdTab('WRITE')
    try {
      // Carreguem detall complet (sense sumar visita d'analítica) per tindre tots els vídeos i claus R2
      const full = await getAcademiaLlico(item.id, true)
      setEditingId(full.id)
      setTitol(full.titol || '')
      setDescripcio(full.descripcio || '')
      setCategoriaId(full.categoria_id || '')
      setShowInlineNewCat(false)
      setInlineNewCatName('')
      setTags(full.tags || [])
      setOrdre(full.ordre || 1)
      setPublicada(Boolean(full.publicada))
      setEsPublica(Boolean(full.es_publica))
      setPortadaR2Key(full.portada_r2_key || '')
      setPortadaUrl(full.portada_url || '')
      setImatges(full.imatges || [])
      setDocuments(full.documents || [])
      setChecklist(full.checklist || [])
      setNewChecklistText('')
      setFormId(full.form_id || '')
      setVideos(
        (full.videos || []).map((v, idx) => ({
          id: v.id,
          titol: v.titol,
          r2_key: v.r2_key,
          fallback_url: v.fallback_url || '',
          content_type: v.content_type || 'video/mp4',
          mida_bytes: v.mida_bytes || 0,
          durada_segons: v.durada_segons || 0,
          ordre: v.ordre || idx + 1
        }))
      )
      setEditorOpen(true)
    } catch (err: unknown) {
      await showAlert(getApiErrorMessage(err, t('academiaManager.loadLessonError')))
    }
  }, [t, showAlert])

  useEffect(() => {
    if (!hasAcademiaEditAccess) return
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return reloadAll()
    })
    return () => {
      cancelled = true
    }
  }, [hasAcademiaEditAccess, reloadAll])

  // Obrir automàticament si ve de ?new=1 o ?edit=UUID
  useEffect(() => {
    if (loading) return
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
  }, [loading, searchParams, llicons, openCreateModal, openEditModal, setSearchParams])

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

  const nextOrderForCategory = (catId: string) => {
    const maxOrdre = llicons
      .filter(x => (x.categoria_id || '') === (catId || ''))
      .reduce((acc, x) => Math.max(acc, x.ordre || 0), 0)
    return maxOrdre + 1
  }

  const handleCreateInlineCategory = async () => {
    const clean = inlineNewCatName.trim()
    if (!clean) return
    setCreatingInlineCat(true)
    try {
      const cat = await createAcademiaCategoria(clean, categories.length + 1)
      const updatedCats = await listAcademiaCategories()
      setCategories(updatedCats || [])
      setCategoriaId(cat.id)
      setInlineNewCatName('')
      setShowInlineNewCat(false)
    } catch (err: unknown) {
      setEditorError(getApiErrorMessage(err, t('academiaManager.createCategoryError')))
    } finally {
      setCreatingInlineCat(false)
    }
  }

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadingCover(true)
    setEditorError('')
    try {
      const res = await uploadAcademiaAsset(file, 'academia/portades')
      setPortadaR2Key(res.r2_key)
      setPortadaUrl(res.url)
    } catch (err: unknown) {
      setEditorError(getApiErrorMessage(err, t('academiaManager.uploadCoverError')))
    } finally {
      setUploadingCover(false)
    }
  }

  const handleUploadGalleryImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return
    setUploadingGallery(true)
    setEditorError('')
    try {
      for (const file of files) {
        const res = await uploadAcademiaAsset(file, 'academia/imatges')
        setImatges(prev => [
          ...prev,
          {
            id: crypto.randomUUID(),
            titol: file.name.replace(/\.[^/.]+$/, ''),
            r2_key: res.r2_key,
            url: res.url
          }
        ])
      }
    } catch (err: unknown) {
      setEditorError(getApiErrorMessage(err, t('academiaManager.uploadImageError')))
    } finally {
      setUploadingGallery(false)
    }
  }

  const handleUploadDocument = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return
    setUploadingDoc(true)
    setEditorError('')
    try {
      for (const file of files) {
        const res = await uploadAcademiaAsset(file, 'academia/documents')
        setDocuments(prev => [
          ...prev,
          {
            id: crypto.randomUUID(),
            nom: file.name,
            mida_bytes: res.mida_bytes || file.size,
            r2_key: res.r2_key,
            url: res.url
          }
        ])
      }
    } catch (err: unknown) {
      setEditorError(getApiErrorMessage(err, t('academiaManager.uploadDocError')))
    } finally {
      setUploadingDoc(false)
    }
  }

  const handleUploadVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadingVideo(true)
    setVideoUploadPct(1)
    setEditorError('')
    try {
      const uploaded = await uploadAcademiaVideoDirectR2(file, pct => setVideoUploadPct(pct))
      const defaultTitle = file.name.replace(/\.[^/.]+$/, '')
      setVideos(prev => [
        ...prev,
        {
          titol: defaultTitle,
          r2_key: uploaded.r2_key,
          fallback_url: uploaded.fallback_url,
          content_type: uploaded.content_type,
          mida_bytes: uploaded.mida_bytes,
          durada_segons: uploaded.durada_segons,
          ordre: prev.length + 1
        }
      ])
    } catch (err: unknown) {
      setEditorError(getApiErrorMessage(err, t('academiaManager.uploadVideoError')))
    } finally {
      setUploadingVideo(false)
      setVideoUploadPct(0)
    }
  }

  const appendMarkdownSnippet = (snippet: string) => {
    setDescripcio(prev => (prev ? `${prev}\n${snippet}` : snippet))
  }

  const handleSaveLlico = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!titol.trim()) {
      setEditorError(t('academiaManager.titleRequired'))
      return
    }
    setSavingLlico(true)
    setEditorError('')
    try {
      const payload = {
        titol: titol.trim(),
        descripcio,
        categoria_id: categoriaId || null,
        nova_categoria_nom: showInlineNewCat && inlineNewCatName.trim() ? inlineNewCatName.trim() : undefined,
        tags,
        ordre: Number(ordre) || 0,
        publicada,
        es_publica: esPublica,
        portada_r2_key: portadaR2Key,
        portada_url: portadaUrl,
        imatges,
        documents,
        checklist: checklist
          .map(item => ({ id: item.id, text: item.text.trim() }))
          .filter(item => item.text !== ''),
        form_id: formId || null,
        videos: videos.map((v, idx) => ({ ...v, ordre: idx + 1 }))
      }

      if (editingId) {
        await updateAcademiaLlico(editingId, payload)
      } else {
        await createAcademiaLlico(payload)
      }
      setEditorOpen(false)
      await reloadAll()
    } catch (err: unknown) {
      setEditorError(getApiErrorMessage(err, t('academiaManager.saveLessonError')))
    } finally {
      setSavingLlico(false)
    }
  }

  const handleDeleteLlico = async (l: AcademiaLlico) => {
    if (!(await confirm({ message: t('academiaManager.confirmDeleteLesson', { title: l.titol }), variant: 'danger' }))) {
      return
    }
    try {
      await deleteAcademiaLlico(l.id)
      await reloadAll()
    } catch (err: unknown) {
      await showAlert(getApiErrorMessage(err, t('academiaManager.deleteLessonError')))
    }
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
    try {
      const res = await regenerarAcademiaMagicToken(l.id)
      setLlicons(prev => prev.map(x => (x.id === l.id ? { ...x, magic_token: res.magic_token } : x)))
    } catch (err: unknown) {
      await showAlert(getApiErrorMessage(err, t('academiaManager.regenerateMagicError')))
    }
  }

  const openAnalytics = async (l: AcademiaLlico) => {
    setAnalyticsOpen(true)
    setAnalyticsLoading(true)
    setAnalyticsData(null)
    setAnalyticsTab('VISTOS')
    setAnalyticsSearch('')
    try {
      const data = await getAcademiaLlicoAnalitica(l.id)
      setAnalyticsData(data)
    } catch (err: unknown) {
      await showAlert(getApiErrorMessage(err, t('academiaManager.loadAnalyticsError')))
      setAnalyticsOpen(false)
    } finally {
      setAnalyticsLoading(false)
    }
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
          <p className="text-xs sm:text-sm text-text-secondary">
            {t('academiaManager.subtitle')}
          </p>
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

                  {/* Booleà 1: Publicada vs Esborrany */}
                  {l.publicada ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-extrabold">
                      {t('academiaManager.badgePublished')}
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-extrabold">
                      {t('academiaManager.badgeDraft')}
                    </span>
                  )}

                  {/* Booleà 2: Pública (Magic Link) vs Privada */}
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
                      onClick={() => handleRegenerateMagic(l)}
                      className="px-2 py-2 text-emerald-700 hover:bg-emerald-100 border-l border-emerald-200"
                      title={t('academiaManager.regenerateMagicTitle')}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => openAnalytics(l)}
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
                  onClick={() => openEditModal(l)}
                  className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{t('academiaManager.editBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteLlico(l)}
                  className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition"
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

      {/* =================================================================
          MODAL EDITOR DE LLIÇÓ (CREAR / EDITAR + R2 UPLOAD + MARKDOWN)
         ================================================================= */}
      {editorOpen && (
        <div className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-4xl my-4 overflow-hidden">
            {/* Capçalera Modal */}
            <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-slate-50/70">
              <div>
                <h2 className="text-base sm:text-lg font-black text-text-primary">
                  {editingId ? t('academiaManager.editorEditTitle') : t('academiaManager.editorNewTitle')}
                </h2>
                <p className="text-xs text-text-muted">
                  {t('academiaManager.editorSubtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label={t('common.close')}
                className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-hover"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveLlico} className="p-5 sm:p-6 space-y-6">
              {editorError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                  {editorError}
                </div>
              )}

              {/* Els 2 Booleans d'Estat i Visibilitat */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label
                  className={`p-3.5 rounded-2xl border-2 cursor-pointer flex items-start gap-3 transition ${
                    publicada ? 'border-emerald-500 bg-emerald-50/50' : 'border-amber-300 bg-amber-50/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={publicada}
                    onChange={e => setPublicada(e.target.checked)}
                    className="mt-1 w-4 h-4 accent-emerald-600"
                  />
                  <div>
                    <p className="text-xs sm:text-sm font-black text-text-primary">
                      {publicada ? t('academiaManager.togglePublishedTitle') : t('academiaManager.toggleDraftTitle')}
                    </p>
                    <p className="text-[11px] text-text-secondary mt-0.5">
                      {t('academiaManager.togglePublishedDesc')}
                    </p>
                  </div>
                </label>

                <label
                  className={`p-3.5 rounded-2xl border-2 cursor-pointer flex items-start gap-3 transition ${
                    esPublica ? 'border-sky-500 bg-sky-50/50' : 'border-border bg-bg-surface'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={esPublica}
                    onChange={e => setEsPublica(e.target.checked)}
                    className="mt-1 w-4 h-4 accent-sky-600"
                  />
                  <div>
                    <p className="text-xs sm:text-sm font-black text-text-primary">
                      {esPublica ? t('academiaManager.togglePublicTitle') : t('academiaManager.togglePrivateTitle')}
                    </p>
                    <p className="text-[11px] text-text-secondary mt-0.5">
                      {t('academiaManager.togglePublicDesc')}
                    </p>
                  </div>
                </label>
              </div>

              {/* Ordre + Categoria Normalitzada (amb creació al vol) */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-4">
                  <label className="block text-xs font-extrabold text-text-secondary mb-1">
                    {t('academiaManager.fieldOrder')}
                  </label>
                  <input
                    type="number"
                    value={ordre}
                    onChange={e => setOrdre(Number(e.target.value))}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3.5 py-2.5 text-sm font-black"
                  />
                  <p className="text-[11px] text-text-muted mt-1">{t('academiaManager.fieldOrderHelp')}</p>
                </div>

                <div className="sm:col-span-8">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-extrabold text-text-secondary">
                      {t('academiaManager.fieldCategory')}
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowInlineNewCat(v => !v)}
                      className="text-xs font-extrabold text-brand-600 hover:underline inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{showInlineNewCat ? t('academiaManager.selectExistingCat') : t('academiaManager.createInlineCat')}</span>
                    </button>
                  </div>

                  {showInlineNewCat ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={inlineNewCatName}
                        onChange={e => setInlineNewCatName(e.target.value)}
                        placeholder={t('academiaManager.inlineCatPlaceholder')}
                        className="flex-1 bg-bg-surface border border-brand-400 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm"
                      />
                      <button
                        type="button"
                        disabled={creatingInlineCat || !inlineNewCatName.trim()}
                        onClick={handleCreateInlineCategory}
                        className="px-4 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-extrabold disabled:opacity-50"
                      >
                        {creatingInlineCat ? t('academiaManager.saving') : t('academiaManager.createAndAssign')}
                      </button>
                    </div>
                  ) : (
                    <select
                      value={categoriaId}
                      onChange={e => {
                        const nextCat = e.target.value
                        setCategoriaId(nextCat)
                        if (!editingId) {
                          setOrdre(nextOrderForCategory(nextCat))
                        }
                      }}
                      className="w-full bg-bg-surface border border-border rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold"
                    >
                      <option value="">{t('academiaManager.noCategory')}</option>
                      {categories.map(c => (
                        <option key={c.id} value={c.id}>
                          {t('academiaManager.categoryKeyOption', { name: c.nom, key: c.nom_normalitzat })}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Títol (Markdown en línia) */}
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-text-secondary">
                  {t('academiaManager.fieldTitle')}
                </label>
                <input
                  type="text"
                  required
                  value={titol}
                  onChange={e => setTitol(e.target.value)}
                  placeholder={t('academiaManager.fieldTitlePlaceholder')}
                  className="w-full bg-bg-surface border border-border rounded-xl px-4 py-2.5 text-sm font-bold focus:outline-none focus:border-brand-500"
                />
                {titol.trim() && (
                  <p className="text-xs text-text-muted pl-1">
                    {t('academiaManager.titlePreviewPrefix')}{' '}
                    <span className="text-text-primary font-bold">
                      <InlineMarkdown text={titol} />
                    </span>
                  </p>
                )}
              </div>

              {/* Descripció Markdown amb pestanya Escriure / Vista Prèvia */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-text-secondary">
                    {t('academiaManager.fieldBody')}
                  </label>
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setMdTab('WRITE')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold ${
                        mdTab === 'WRITE' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {t('academiaManager.tabWrite')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMdTab('PREVIEW')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold ${
                        mdTab === 'PREVIEW' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {t('academiaManager.tabPreview')}
                    </button>
                  </div>
                </div>

                {mdTab === 'WRITE' ? (
                  <div className="border border-border rounded-2xl overflow-hidden bg-bg-surface">
                    <div className="px-3 py-1.5 bg-slate-50 border-b border-border flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => appendMarkdownSnippet(t('academiaManager.mdHeadingSnippet'))}
                        className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-700"
                        title={t('academiaManager.mdHeadingTitle')}
                      >
                        <Heading2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDescripcio(p => `${p} ${t('academiaManager.mdBoldSnippet')}`)}
                        className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-700"
                        title={t('academiaManager.mdBoldTitle')}
                      >
                        <Bold className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDescripcio(p => `${p} ${t('academiaManager.mdItalicSnippet')}`)}
                        className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-700"
                        title={t('academiaManager.mdItalicTitle')}
                      >
                        <Italic className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => appendMarkdownSnippet(t('academiaManager.mdListSnippet'))}
                        className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-700"
                        title={t('academiaManager.mdListTitle')}
                      >
                        <List className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => appendMarkdownSnippet(t('academiaManager.mdQuoteSnippet'))}
                        className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-700"
                        title={t('academiaManager.mdQuoteTitle')}
                      >
                        <Quote className="w-4 h-4" />
                      </button>
                    </div>
                    <textarea
                      rows={7}
                      value={descripcio}
                      onChange={e => setDescripcio(e.target.value)}
                      placeholder={t('academiaManager.mdPlaceholder')}
                      className="w-full p-4 text-xs sm:text-sm font-mono text-text-primary bg-transparent focus:outline-none"
                    />
                  </div>
                ) : (
                  <div className="p-5 rounded-2xl border border-border bg-slate-50/60 min-h-[180px]">
                    {descripcio.trim() ? (
                      <MarkdownBlock content={descripcio} />
                    ) : (
                      <p className="text-xs text-text-muted italic">{t('academiaManager.mdPreviewEmpty')}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Tags + Formulari Dinàmic Vinculat */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-text-secondary mb-1.5">
                    {t('academiaManager.fieldTags')}
                  </label>
                  <FormTagsInput
                    tags={tags}
                    onChange={setTags}
                    existingTags={existingTagsPool}
                    placeholder={t('academiaManager.tagsPlaceholder')}
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-text-secondary mb-1.5">
                    {t('academiaManager.fieldLinkedForm')}
                  </label>
                  <select
                    value={formId}
                    onChange={e => setFormId(e.target.value)}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold"
                  >
                    <option value="">{t('academiaManager.noLinkedForm')}</option>
                    {forms.map(f => (
                      <option key={f.id} value={f.id}>
                        {f.titol} {!f.actiu ? t('academiaManager.inactiveTag') : ''}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-text-muted mt-1">
                    {t('academiaManager.linkedFormHelp')}
                  </p>
                </div>
              </div>

              {/* Gestor de Vídeos Cloudflare R2 */}
              <div className="p-4 sm:p-5 rounded-2xl border border-indigo-200 bg-indigo-50/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-text-primary flex items-center gap-1.5">
                      <Video className="w-4 h-4 text-indigo-600" />
                      {t('academiaManager.videosTitle', { count: videos.length })}
                    </h3>
                    <p className="text-[11px] text-text-muted">
                      {t('academiaManager.videosHelp')}
                    </p>
                  </div>

                  <label className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs">
                    {uploadingVideo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    <span>{uploadingVideo ? t('academiaManager.uploadingVideoBtn', { pct: videoUploadPct }) : t('academiaManager.uploadVideoBtn')}</span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      disabled={uploadingVideo}
                      onChange={handleUploadVideo}
                      className="hidden"
                    />
                  </label>
                </div>

                {uploadingVideo && (
                  <div className="space-y-1">
                    <div className="w-full h-2.5 bg-indigo-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 transition-all duration-200"
                        style={{ width: `${videoUploadPct}%` }}
                      />
                    </div>
                    <p className="text-[11px] font-bold text-indigo-800">
                      {t('academiaManager.uploadingVideoBar', { pct: videoUploadPct })}
                    </p>
                  </div>
                )}

                {videos.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {videos.map((v, idx) => (
                      <div
                        key={v.id || v.r2_key}
                        className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 bg-white p-3 rounded-xl border border-border"
                      >
                        <span className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-800 text-xs font-black flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={v.titol}
                          onChange={e =>
                            setVideos(prev =>
                              prev.map((item, i) => (i === idx ? { ...item, titol: e.target.value } : item))
                            )
                          }
                          placeholder={t('academiaManager.videoTitlePlaceholder')}
                          className="flex-1 bg-slate-50 border border-border rounded-lg px-3 py-1.5 text-xs sm:text-sm font-bold"
                        />
                        <span className="text-[11px] text-text-muted font-mono shrink-0">
                          {formatDurationSeconds(v.durada_segons)} · {formatBytesSize(v.mida_bytes)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setVideos(prev => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                          title={t('academiaManager.removeVideoTitle')}
                          aria-label={t('academiaManager.removeVideoTitle')}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Portada, Galeria d'Imatges i Documents PDF */}
              <div className="p-4 sm:p-5 rounded-2xl border border-emerald-200 bg-emerald-50/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-text-primary flex items-center gap-1.5">
                      <ListChecks className="w-4 h-4 text-emerald-600" />
                      {t('academiaManager.checklistTitle', { count: checklist.length })}
                    </h3>
                    <p className="text-[11px] text-text-muted">
                      {t('academiaManager.checklistHelp')}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newChecklistText}
                    onChange={e => setNewChecklistText(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        const txt = newChecklistText.trim()
                        if (!txt) return
                        setChecklist(prev => [...prev, { id: `chk_${crypto.randomUUID().slice(0, 8)}`, text: txt }])
                        setNewChecklistText('')
                      }
                    }}
                    placeholder={t('academiaManager.checklistPlaceholder')}
                    className="flex-1 bg-white border border-border rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const txt = newChecklistText.trim()
                      if (!txt) return
                      setChecklist(prev => [...prev, { id: `chk_${crypto.randomUUID().slice(0, 8)}`, text: txt }])
                      setNewChecklistText('')
                    }}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('academiaManager.addChecklistItem')}</span>
                  </button>
                </div>

                {checklist.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {checklist.map((item, idx) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-2 bg-white p-2.5 rounded-xl border border-border"
                      >
                        <span className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-black flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={item.text}
                          onChange={e =>
                            setChecklist(prev =>
                              prev.map((x, i) => (i === idx ? { ...x, text: e.target.value } : x))
                            )
                          }
                          className="flex-1 bg-slate-50 border border-border rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold"
                        />
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              setChecklist(prev => {
                                if (idx === 0) return prev
                                const next = [...prev]
                                ;[next[idx - 1], next[idx]] = [next[idx], next[idx - 1]]
                                return next
                              })
                            }
                            className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                            title={t('academiaManager.moveUpTitle')}
                          >
                            <ChevronUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === checklist.length - 1}
                            onClick={() =>
                              setChecklist(prev => {
                                if (idx >= prev.length - 1) return prev
                                const next = [...prev]
                                ;[next[idx], next[idx + 1]] = [next[idx + 1], next[idx]]
                                return next
                              })
                            }
                            className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                            title={t('academiaManager.moveDownTitle')}
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setChecklist(prev => prev.filter((_, i) => i !== idx))}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                            title={t('academiaManager.deleteChecklistItemTitle')}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Portada, Galeria d'Imatges i Documents PDF a R2 */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Portada */}
                <div className="p-4 rounded-2xl border border-border space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-text-secondary flex items-center gap-1">
                      <ImageIcon className="w-3.5 h-3.5 text-brand-500" /> {t('academiaManager.coverCardTitle')}
                    </span>
                    <label className="text-xs font-extrabold text-brand-600 hover:underline cursor-pointer">
                      {uploadingCover ? t('academiaManager.uploading') : portadaUrl ? t('academiaManager.changeShort') : t('academiaManager.uploadShort')}
                      <input type="file" accept="image/*" onChange={handleUploadCover} className="hidden" />
                    </label>
                  </div>
                  {portadaUrl ? (
                    <div className="relative">
                      <img src={portadaUrl} alt={t('academiaManager.coverAlt')} className="w-full h-28 object-cover rounded-xl" />
                      <button
                        type="button"
                        onClick={() => {
                          setPortadaUrl('')
                          setPortadaR2Key('')
                        }}
                        aria-label={t('common.delete')}
                        className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/70 text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="h-28 rounded-xl bg-slate-50 border border-dashed border-border flex items-center justify-center text-[11px] text-text-muted">
                      {t('academiaManager.noCover')}
                    </div>
                  )}
                </div>

                {/* Galeria d'Imatges */}
                <div className="p-4 rounded-2xl border border-border space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-text-secondary flex items-center gap-1">
                      <ImageIcon className="w-3.5 h-3.5 text-emerald-600" /> {t('academiaManager.imagesTitle', { count: imatges.length })}
                    </span>
                    <label className="text-xs font-extrabold text-emerald-700 hover:underline cursor-pointer">
                      {uploadingGallery ? t('academiaManager.uploading') : t('academiaManager.addShort')}
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleUploadGalleryImage}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <div className="space-y-1.5 max-h-28 overflow-y-auto">
                    {imatges.map((img, i) => (
                      <div key={img.id || i} className="flex items-center justify-between gap-2 text-xs bg-slate-50 p-1.5 rounded-lg">
                        <img src={img.url} alt="" className="w-7 h-7 rounded object-cover shrink-0" />
                        <input
                          type="text"
                          value={img.titol}
                          onChange={e =>
                            setImatges(prev =>
                              prev.map((x, idx) => (idx === i ? { ...x, titol: e.target.value } : x))
                            )
                          }
                          className="flex-1 bg-transparent text-xs font-semibold truncate outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setImatges(prev => prev.filter((_, idx) => idx !== i))}
                          aria-label={t('common.delete')}
                          className="text-rose-500 p-0.5"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    {imatges.length === 0 && (
                      <p className="text-[11px] text-text-muted py-4 text-center">{t('academiaManager.noImages')}</p>
                    )}
                  </div>
                </div>

                {/* Documents PDF */}
                <div className="p-4 rounded-2xl border border-border space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-text-secondary flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5 text-indigo-600" /> {t('academiaManager.docsTitle', { count: documents.length })}
                    </span>
                    <label className="text-xs font-extrabold text-indigo-700 hover:underline cursor-pointer">
                      {uploadingDoc ? t('academiaManager.uploading') : t('academiaManager.addPdfShort')}
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.zip,image/*"
                        multiple
                        onChange={handleUploadDocument}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <div className="space-y-1.5 max-h-28 overflow-y-auto">
                    {documents.map((doc, i) => (
                      <div key={doc.id || i} className="flex items-center justify-between gap-2 text-xs bg-slate-50 p-1.5 rounded-lg">
                        <FileText className="w-4 h-4 text-indigo-500 shrink-0" />
                        <span className="flex-1 truncate font-semibold">{doc.nom}</span>
                        <button
                          type="button"
                          onClick={() => setDocuments(prev => prev.filter((_, idx) => idx !== i))}
                          aria-label={t('common.delete')}
                          className="text-rose-500 p-0.5"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    {documents.length === 0 && (
                      <p className="text-[11px] text-text-muted py-4 text-center">{t('academiaManager.noDocs')}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Botons Desar / Cancel·lar */}
              <div className="pt-4 border-t border-border flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-border text-xs font-extrabold text-text-secondary hover:bg-bg-hover"
                >
                  {t('academiaManager.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingLlico || uploadingVideo}
                  className="btn-primary px-6 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-md disabled:opacity-50"
                >
                  {savingLlico && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingId ? t('academiaManager.saveLessonChanges') : t('academiaManager.createLessonBtn')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================
          MODAL D'ANALÍTICA PER LLIÇÓ I PER VÍDEO
         ================================================================= */}
      {analyticsOpen && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-5xl my-4 overflow-hidden">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-indigo-950 text-white">
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-indigo-300">
                  {t('academiaManager.analyticsKicker')}
                </span>
                <h2 className="text-base sm:text-lg font-black">
                  {analyticsData ? <InlineMarkdown text={analyticsData.titol} /> : t('academiaManager.analyticsLoadingTitle')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAnalyticsOpen(false)}
                aria-label={t('common.close')}
                className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {analyticsLoading || !analyticsData ? (
              <div className="p-12 flex flex-col items-center justify-center gap-3 text-text-muted">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                <p className="text-xs font-bold">{t('academiaManager.analyticsLoadingBody')}</p>
              </div>
            ) : (
              <div className="p-5 sm:p-6 space-y-5">
                {/* KPIs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200">
                    <p className="text-[11px] font-bold text-indigo-700">{t('academiaManager.kpiOpened')}</p>
                    <p className="text-xl font-black text-indigo-950 mt-0.5">
                      {analyticsData.trainees_vistos}{' '}
                      <span className="text-xs font-bold text-indigo-600">
                        / {analyticsData.total_trainees_actius}
                      </span>
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                    <p className="text-[11px] font-bold text-emerald-700">{t('academiaManager.kpiCompleted')}</p>
                    <p className="text-xl font-black text-emerald-950 mt-0.5">{analyticsData.trainees_completats}</p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200">
                    <p className="text-[11px] font-bold text-amber-800">{t('academiaManager.kpiPending')}</p>
                    <p className="text-xl font-black text-amber-950 mt-0.5">{analyticsData.trainees_pendents}</p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200">
                    <p className="text-[11px] font-bold text-sky-700">{t('academiaManager.kpiMagic')}</p>
                    <p className="text-xl font-black text-sky-950 mt-0.5">{analyticsData.visitants_magic_link}</p>
                  </div>
                </div>

                {/* Pestanyes + Cerca */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setAnalyticsTab('VISTOS')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                        analyticsTab === 'VISTOS' ? 'bg-white text-indigo-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {t('academiaManager.tabViewed', { count: analyticsData.vistos_interns.length })}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnalyticsTab('PENDENTS')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                        analyticsTab === 'PENDENTS' ? 'bg-white text-amber-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {t('academiaManager.tabPending', { count: analyticsData.pendents_interns.length })}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnalyticsTab('MAGIC')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                        analyticsTab === 'MAGIC' ? 'bg-white text-sky-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {t('academiaManager.tabMagic', { count: analyticsData.visitants_externs.length })}
                    </button>
                  </div>

                  <input
                    type="text"
                    value={analyticsSearch}
                    onChange={e => setAnalyticsSearch(e.target.value)}
                    placeholder={t('academiaManager.analyticsSearchPlaceholder')}
                    className="bg-bg-surface border border-border rounded-xl px-3.5 py-1.5 text-xs w-full sm:w-64"
                  />
                </div>

                {/* Contingut de la pestanya d'analítica */}
                {analyticsTab === 'PENDENTS' ? (
                  <div className="border border-border rounded-2xl overflow-hidden max-h-96 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-border text-text-secondary font-black">
                        <tr>
                          <th className="px-4 py-2.5">{t('academiaManager.colActiveAthlete')}</th>
                          <th className="px-4 py-2.5">{t('academiaManager.colEmail')}</th>
                          <th className="px-4 py-2.5">{t('academiaManager.colAssignedCoach')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {analyticsData.pendents_interns
                          .filter(p =>
                            `${p.nom} ${p.email} ${p.entrenador_nom}`
                              .toLowerCase()
                              .includes(analyticsSearch.trim().toLowerCase())
                          )
                          .map(p => (
                            <tr key={p.usuari_id} className="hover:bg-bg-hover">
                              <td className="px-4 py-2.5 font-bold text-text-primary">{p.nom}</td>
                              <td className="px-4 py-2.5 text-text-muted">{p.email}</td>
                              <td className="px-4 py-2.5 font-semibold text-text-secondary">
                                {p.entrenador_nom || '—'}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="border border-border rounded-2xl overflow-x-auto max-h-96 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-border text-text-secondary font-black">
                        <tr>
                          <th className="px-4 py-2.5">{t('academiaManager.colPerson')}</th>
                          <th className="px-3 py-2.5">{t('academiaManager.colOpens')}</th>
                          <th className="px-3 py-2.5">{t('academiaManager.colLastVisit')}</th>
                          {analyticsData.videos.map((v, i) => (
                            <th key={v.id} className="px-3 py-2.5 whitespace-nowrap" title={v.titol}>
                              🎬 V{i + 1}: {v.titol.slice(0, 18)}
                              {v.titol.length > 18 ? '…' : ''}
                            </th>
                          ))}
                          {analyticsData.videos.length > 0 && <th className="px-3 py-2.5">{t('academiaManager.colAvg')}</th>}
                          {analyticsTab === 'VISTOS' && (analyticsData.checklist?.length || 0) > 0 && (
                            <th className="px-3 py-2.5 whitespace-nowrap">{t('academiaManager.colChecklist')}</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {(analyticsTab === 'VISTOS'
                          ? analyticsData.vistos_interns
                          : analyticsData.visitants_externs
                        )
                          .filter(r =>
                            `${r.nom} ${r.email}`.toLowerCase().includes(analyticsSearch.trim().toLowerCase())
                          )
                          .map((row, idx) => (
                            <tr key={`${row.email}-${idx}`} className="hover:bg-bg-hover">
                              <td className="px-4 py-2.5">
                                <p className="font-bold text-text-primary">{row.nom}</p>
                                <p className="text-[11px] text-text-muted">{row.email}</p>
                              </td>
                              <td className="px-3 py-2.5 font-bold">{row.num_obertures}x</td>
                              <td className="px-3 py-2.5 text-text-muted whitespace-nowrap">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {new Date(row.ultima_visita_at).toLocaleDateString(getDateLocale(i18n.language), {
                                    day: '2-digit',
                                    month: '2-digit',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })}
                                </span>
                              </td>
                              {analyticsData.videos.map(v => {
                                const cell = row.progres_per_video?.[v.id]
                                const pct = cell?.percentatge || 0
                                const done = cell?.completat || pct >= 85
                                return (
                                  <td key={v.id} className="px-3 py-2.5">
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-extrabold ${
                                        done
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : pct > 0
                                          ? 'bg-sky-100 text-sky-800'
                                          : 'bg-slate-100 text-slate-500'
                                      }`}
                                    >
                                      {done && <CheckCircle2 className="w-3 h-3" />}
                                      {pct}%
                                    </span>
                                  </td>
                                )
                              })}
                              {analyticsData.videos.length > 0 && (
                                <td className="px-3 py-2.5 font-black text-indigo-700">{row.mitjana_pct}%</td>
                              )}
                              {analyticsTab === 'VISTOS' && (analyticsData.checklist?.length || 0) > 0 && (() => {
                                const totalChk = analyticsData.checklist?.length || 0
                                const doneChk = row.checklist_completats?.length || 0
                                return (
                                  <td className="px-3 py-2.5 whitespace-nowrap">
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-extrabold ${
                                        doneChk >= totalChk
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : doneChk > 0
                                          ? 'bg-amber-100 text-amber-800'
                                          : 'bg-slate-100 text-slate-500'
                                      }`}
                                    >
                                      {doneChk}/{totalChk}
                                    </span>
                                  </td>
                                )
                              })()}
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================
          MODAL DE GESTIÓ DE CATEGORIES NORMALITZADES
         ================================================================= */}
      {showCategoriesModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <h3 className="text-base font-black text-text-primary">{t('academiaManager.categoriesModalTitle')}</h3>
              <button
                type="button"
                onClick={() => setShowCategoriesModal(false)}
                aria-label={t('common.close')}
                className="p-1.5 rounded-xl hover:bg-bg-hover text-text-muted"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <form
                onSubmit={async e => {
                  e.preventDefault()
                  if (!newCatModalName.trim()) return
                  setCreatingCatModal(true)
                  try {
                    await createAcademiaCategoria(newCatModalName.trim(), categories.length + 1)
                    setNewCatModalName('')
                    setCategories(await listAcademiaCategories())
                  } finally {
                    setCreatingCatModal(false)
                  }
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={newCatModalName}
                  onChange={e => setNewCatModalName(e.target.value)}
                  placeholder={t('academiaManager.newCategoryPlaceholder')}
                  className="flex-1 bg-bg-surface border border-border rounded-xl px-3.5 py-2 text-xs sm:text-sm"
                />
                <button
                  type="submit"
                  disabled={creatingCatModal || !newCatModalName.trim()}
                  className="btn-primary px-4 py-2 rounded-xl text-xs font-extrabold disabled:opacity-50"
                >
                  {t('academiaManager.addBtn')}
                </button>
              </form>

              <div className="divide-y divide-border max-h-72 overflow-y-auto border border-border rounded-2xl">
                {categories.map(c => (
                  <div key={c.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-bold text-text-primary">{c.nom}</p>
                      <p className="text-[11px] text-text-muted font-mono">
                        {t('academiaManager.categoryMeta', { key: c.nom_normalitzat, count: c.num_llicons })}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!(await confirm({ message: t('academiaManager.confirmDeleteCategory', { name: c.nom }), variant: 'danger' })))
                          return
                        await deleteAcademiaCategoria(c.id)
                        setCategories(await listAcademiaCategories())
                      }}
                      aria-label={t('common.delete')}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {categories.length === 0 && (
                  <p className="p-4 text-center text-xs text-text-muted">{t('academiaManager.noCategories')}</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
