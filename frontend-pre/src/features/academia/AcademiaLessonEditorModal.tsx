import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  Bold,
  ChevronDown,
  ChevronUp,
  FileText,
  Heading2,
  Image as ImageIcon,
  Italic,
  List,
  ListChecks,
  Loader2,
  Plus,
  Quote,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react'
import {
  createAcademiaCategoria,
  createAcademiaLlico,
  updateAcademiaLlico,
  uploadAcademiaAsset,
  uploadAcademiaVideoDirectR2,
  type AcademiaCategoria,
  type AcademiaChecklistItem,
  type AcademiaDocumentItem,
  type AcademiaImatgeItem,
  type AcademiaLlico,
  type UpsertAcademiaVideoInput,
} from '../../api/academia'
import type { FormWithQuestions } from '../../api/forms'
import { formatBytesSize, formatDurationSeconds } from '../../components/AcademiaLessonContent'
import { FormTagsInput } from '../../components/FormTagsInput'
import { InlineMarkdown, MarkdownBlock } from '../../components/MarkdownContent'
import { queryKeys } from '../../lib/queryKeys'
import { getApiErrorMessage } from '../../utils/errors'

interface AcademiaLessonEditorModalProps {
  initialLesson: AcademiaLlico | null
  categories: AcademiaCategoria[]
  llicons: AcademiaLlico[]
  forms: FormWithQuestions[]
  existingTagsPool: string[]
  onClose: () => void
}

function nextOrderForCategory(llicons: AcademiaLlico[], catId: string) {
  const maxOrdre = llicons
    .filter(x => (x.categoria_id || '') === (catId || ''))
    .reduce((acc, x) => Math.max(acc, x.ordre || 0), 0)
  return maxOrdre + 1
}

export const AcademiaLessonEditorModal: React.FC<AcademiaLessonEditorModalProps> = ({
  initialLesson,
  categories,
  llicons,
  forms,
  existingTagsPool,
  onClose,
}) => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const editingId = initialLesson?.id ?? null

  const defaultCatId = initialLesson ? (initialLesson.categoria_id || '') : (categories[0]?.id || '')

  const [editorError, setEditorError] = useState('')
  const [mdTab, setMdTab] = useState<'WRITE' | 'PREVIEW'>('WRITE')
  const [titol, setTitol] = useState(() => initialLesson?.titol || '')
  const [descripcio, setDescripcio] = useState(() => initialLesson?.descripcio || '')
  const [categoriaId, setCategoriaId] = useState<string>(defaultCatId)
  const [showInlineNewCat, setShowInlineNewCat] = useState(false)
  const [inlineNewCatName, setInlineNewCatName] = useState('')
  const [tags, setTags] = useState<string[]>(() => initialLesson?.tags || [])
  const [ordre, setOrdre] = useState<number>(() =>
    initialLesson ? (initialLesson.ordre || 1) : nextOrderForCategory(llicons, defaultCatId),
  )
  const [publicada, setPublicada] = useState<boolean>(() => Boolean(initialLesson?.publicada))
  const [esPublica, setEsPublica] = useState<boolean>(() => Boolean(initialLesson?.es_publica))
  const [portadaR2Key, setPortadaR2Key] = useState(() => initialLesson?.portada_r2_key || '')
  const [portadaUrl, setPortadaUrl] = useState(() => initialLesson?.portada_url || '')
  const [imatges, setImatges] = useState<AcademiaImatgeItem[]>(() => initialLesson?.imatges || [])
  const [documents, setDocuments] = useState<AcademiaDocumentItem[]>(() => initialLesson?.documents || [])
  const [checklist, setChecklist] = useState<AcademiaChecklistItem[]>(() => initialLesson?.checklist || [])
  const [newChecklistText, setNewChecklistText] = useState('')
  const [formId, setFormId] = useState<string>(() => initialLesson?.form_id || '')
  const [videos, setVideos] = useState<UpsertAcademiaVideoInput[]>(() =>
    (initialLesson?.videos || []).map((v, idx) => ({
      id: v.id,
      titol: v.titol,
      r2_key: v.r2_key,
      fallback_url: v.fallback_url || '',
      content_type: v.content_type || 'video/mp4',
      mida_bytes: v.mida_bytes || 0,
      durada_segons: v.durada_segons || 0,
      ordre: v.ordre || idx + 1,
    })),
  )

  const [uploadingCover, setUploadingCover] = useState(false)
  const [uploadingGallery, setUploadingGallery] = useState(false)
  const [uploadingDoc, setUploadingDoc] = useState(false)
  const [uploadingVideo, setUploadingVideo] = useState(false)
  const [videoUploadPct, setVideoUploadPct] = useState(0)

  const createInlineCatMutation = useMutation({
    mutationFn: (clean: string) => createAcademiaCategoria(clean, categories.length + 1),
    onSuccess: async cat => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.academia.all })
      setCategoriaId(cat.id)
      setInlineNewCatName('')
      setShowInlineNewCat(false)
    },
    onError: (err: unknown) => {
      setEditorError(getApiErrorMessage(err, t('academiaManager.createCategoryError')))
    },
  })

  const saveLlicoMutation = useMutation({
    mutationFn: (payload: Parameters<typeof createAcademiaLlico>[0]) =>
      editingId ? updateAcademiaLlico(editingId, payload) : createAcademiaLlico(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.academia.all })
      onClose()
    },
    onError: (err: unknown) => {
      setEditorError(getApiErrorMessage(err, t('academiaManager.saveLessonError')))
    },
  })

  const handleCreateInlineCategory = () => {
    const clean = inlineNewCatName.trim()
    if (!clean) return
    createInlineCatMutation.mutate(clean)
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
            url: res.url,
          },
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
            url: res.url,
          },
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
          ordre: prev.length + 1,
        },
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

  const handleSaveLlico = (e: React.FormEvent) => {
    e.preventDefault()
    if (!titol.trim()) {
      setEditorError(t('academiaManager.titleRequired'))
      return
    }
    setEditorError('')
    saveLlicoMutation.mutate({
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
      videos: videos.map((v, idx) => ({ ...v, ordre: idx + 1 })),
    })
  }

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-4xl my-4 overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-slate-50/70">
          <div>
            <h2 className="text-base sm:text-lg font-black text-text-primary">
              {editingId ? t('academiaManager.editorEditTitle') : t('academiaManager.editorNewTitle')}
            </h2>
            <p className="text-xs text-text-muted">{t('academiaManager.editorSubtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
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

          {/* Ordre + Categoria Normalitzada */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-4">
              <label htmlFor="academia-lesson-editor-modal-academia-manager-field-order" className="block text-xs font-extrabold text-text-secondary mb-1">
                {t('academiaManager.fieldOrder')}
              </label>
              <input id="academia-lesson-editor-modal-academia-manager-field-order"
                type="number"
                value={ordre}
                onChange={e => setOrdre(Number(e.target.value))}
                className="w-full bg-bg-surface border border-border rounded-xl px-3.5 py-2.5 text-sm font-black"
              />
              <p className="text-[11px] text-text-muted mt-1">{t('academiaManager.fieldOrderHelp')}</p>
            </div>

            <div className="sm:col-span-8">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-extrabold text-text-secondary">
                  {t('academiaManager.fieldCategory')}
                </span>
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
                    disabled={createInlineCatMutation.isPending || !inlineNewCatName.trim()}
                    onClick={handleCreateInlineCategory}
                    className="px-4 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-extrabold disabled:opacity-50"
                  >
                    {createInlineCatMutation.isPending ? t('academiaManager.saving') : t('academiaManager.createAndAssign')}
                  </button>
                </div>
              ) : (
                <select
                  value={categoriaId}
                  onChange={e => {
                    const nextCat = e.target.value
                    setCategoriaId(nextCat)
                    if (!editingId) {
                      setOrdre(nextOrderForCategory(llicons, nextCat))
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
            <label htmlFor="academia-lesson-editor-modal-academia-manager-field-title" className="block text-xs font-extrabold text-text-secondary">
              {t('academiaManager.fieldTitle')}
            </label>
            <input id="academia-lesson-editor-modal-academia-manager-field-title"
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

          {/* Descripció Markdown */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-text-secondary">
                {t('academiaManager.fieldBody')}
              </span>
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

          {/* Tags + Formulari Vinculat */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-extrabold text-text-secondary mb-1.5">
                {t('academiaManager.fieldTags')}
              </span>
              <FormTagsInput
                tags={tags}
                onChange={setTags}
                existingTags={existingTagsPool}
                placeholder={t('academiaManager.tagsPlaceholder')}
              />
            </div>

            <div>
              <label htmlFor="academia-lesson-editor-modal-academia-manager-field-linked-fo" className="block text-xs font-extrabold text-text-secondary mb-1.5">
                {t('academiaManager.fieldLinkedForm')}
              </label>
              <select id="academia-lesson-editor-modal-academia-manager-field-linked-fo"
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
              <p className="text-[11px] text-text-muted mt-1">{t('academiaManager.linkedFormHelp')}</p>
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
                <p className="text-[11px] text-text-muted">{t('academiaManager.videosHelp')}</p>
              </div>

              <label className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs">
                {uploadingVideo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>
                  {uploadingVideo
                    ? t('academiaManager.uploadingVideoBtn', { pct: videoUploadPct })
                    : t('academiaManager.uploadVideoBtn')}
                </span>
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
                          prev.map((item, i) => (i === idx ? { ...item, titol: e.target.value } : item)),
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

          {/* Checklist */}
          <div className="p-4 sm:p-5 rounded-2xl border border-emerald-200 bg-emerald-50/30 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-black text-text-primary flex items-center gap-1.5">
                  <ListChecks className="w-4 h-4 text-emerald-600" />
                  {t('academiaManager.checklistTitle', { count: checklist.length })}
                </h3>
                <p className="text-[11px] text-text-muted">{t('academiaManager.checklistHelp')}</p>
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
                  <div key={item.id} className="flex items-center gap-2 bg-white p-2.5 rounded-xl border border-border">
                    <span className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-black flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={item.text}
                      onChange={e =>
                        setChecklist(prev =>
                          prev.map((x, i) => (i === idx ? { ...x, text: e.target.value } : x)),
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
            <div className="p-4 rounded-2xl border border-border space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-text-secondary flex items-center gap-1">
                  <ImageIcon className="w-3.5 h-3.5 text-brand-500" /> {t('academiaManager.coverCardTitle')}
                </span>
                <label className="text-xs font-extrabold text-brand-600 hover:underline cursor-pointer">
                  {uploadingCover
                    ? t('academiaManager.uploading')
                    : portadaUrl
                    ? t('academiaManager.changeShort')
                    : t('academiaManager.uploadShort')}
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

            <div className="p-4 rounded-2xl border border-border space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-text-secondary flex items-center gap-1">
                  <ImageIcon className="w-3.5 h-3.5 text-emerald-600" /> {t('academiaManager.imagesTitle', { count: imatges.length })}
                </span>
                <label className="text-xs font-extrabold text-emerald-700 hover:underline cursor-pointer">
                  {uploadingGallery ? t('academiaManager.uploading') : t('academiaManager.addShort')}
                  <input type="file" accept="image/*" multiple onChange={handleUploadGalleryImage} className="hidden" />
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
                          prev.map((x, idx) => (idx === i ? { ...x, titol: e.target.value } : x)),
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

          <div className="pt-4 border-t border-border flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-border text-xs font-extrabold text-text-secondary hover:bg-bg-hover"
            >
              {t('academiaManager.cancel')}
            </button>
            <button
              type="submit"
              disabled={saveLlicoMutation.isPending || uploadingVideo}
              className="btn-primary px-6 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-md disabled:opacity-50"
            >
              {saveLlicoMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{editingId ? t('academiaManager.saveLessonChanges') : t('academiaManager.createLessonBtn')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
