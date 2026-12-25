import React, { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  GraduationCap,
  Search,
  Tag,
  Video,
  FileText,
  CheckCircle2,
  Play,
  Settings2,
  Plus,
  Link2,
  Check,
  Loader2,
  Sparkles,
  Filter,
  Globe
} from 'lucide-react'
import {
  listAcademiaCategories,
  listAcademiaLlicons,
  type AcademiaCategoria,
  type AcademiaLlico
} from '../api/academia'
import { useAuth } from '../context/AuthContext'
import { InlineMarkdown } from '../components/MarkdownContent'
import { getApiErrorMessage } from '../utils/errors'

export const AcademiaCatalogPage: React.FC = () => {
  const { t } = useTranslation()
  const { hasAcademiaEditAccess } = useAuth()

  const [categories, setCategories] = useState<AcademiaCategoria[]>([])
  const [llicons, setLlicons] = useState<AcademiaLlico[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  // Filtres
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PUBLISHED' | 'DRAFT' | 'PENDING'>('ALL')
  const [copiedTokenId, setCopiedTokenId] = useState<string | null>(null)

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      setErrorMsg('')
      try {
        const [cats, items] = await Promise.all([
          listAcademiaCategories(),
          listAcademiaLlicons(hasAcademiaEditAccess)
        ])
        setCategories(cats || [])
        setLlicons(items || [])
      } catch (err: unknown) {
        setErrorMsg(getApiErrorMessage(err, t('academiaCatalog.loadError')))
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [hasAcademiaEditAccess, t])

  // Tags disponibles amb comptador
  const availableTags = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>()
    for (const l of llicons) {
      for (const raw of l.tags || []) {
        const key = raw.trim().toLowerCase()
        if (!key) continue
        const prev = counts.get(key)
        if (prev) prev.count += 1
        else counts.set(key, { label: raw.trim(), count: 1 })
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
  }, [llicons])

  const toggleTag = (label: string) => {
    setSelectedTags(prev => {
      const exists = prev.some(tagItem => tagItem.toLowerCase() === label.toLowerCase())
      if (exists) return prev.filter(tagItem => tagItem.toLowerCase() !== label.toLowerCase())
      return [...prev, label]
    })
  }

  const isLessonCompleted = (l: AcademiaLlico) =>
    Boolean(l.meu_completada) || (l.videos_count > 0 && l.meu_percentatge >= 85)

  const filteredLlicons = useMemo(() => {
    return llicons.filter(l => {
      if (selectedCategoryId !== 'ALL' && l.categoria_id !== selectedCategoryId) {
        return false
      }
      if (statusFilter === 'PUBLISHED' && !l.publicada) return false
      if (statusFilter === 'DRAFT' && l.publicada) return false
      if (statusFilter === 'PENDING') {
        if (isLessonCompleted(l)) return false
      }
      if (selectedTags.length > 0) {
        const lTagsLow = (l.tags || []).map(tag => tag.toLowerCase())
        const allMatch = selectedTags.every(sel => lTagsLow.includes(sel.toLowerCase()))
        if (!allMatch) return false
      }
      if (searchQuery.trim() !== '') {
        const q = searchQuery.trim().toLowerCase()
        const hay = `${l.titol} ${l.descripcio} ${l.categoria_nom} ${(l.tags || []).join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [llicons, selectedCategoryId, statusFilter, selectedTags, searchQuery])

  // Agrupació i ordenació estricta per categoria (ordre de categoria -> ordre de lliçó dins la categoria)
  const groupedByCategory = useMemo(() => {
    const catOrderMap = new Map<string, { ordre: number; nom: string }>()
    categories.forEach((c, idx) => {
      catOrderMap.set(c.id, { ordre: c.ordre ?? idx + 1, nom: c.nom })
    })

    const groups = new Map<string, { key: string; nom: string; ordre: number; items: AcademiaLlico[] }>()
    for (const l of filteredLlicons) {
      const catId = l.categoria_id || '__none__'
      const catMeta = l.categoria_id ? catOrderMap.get(l.categoria_id) : undefined
      const key = catId
      const nom = l.categoria_nom || catMeta?.nom || t('academiaCatalog.noCategory')
      const ordre = catId === '__none__' ? 999999 : catMeta?.ordre ?? 500000
      let g = groups.get(key)
      if (!g) {
        g = { key, nom, ordre, items: [] }
        groups.set(key, g)
      }
      g.items.push(l)
    }

    const result = Array.from(groups.values()).sort(
      (a, b) => a.ordre - b.ordre || a.nom.localeCompare(b.nom)
    )
    result.forEach(g => {
      g.items.sort((a, b) => (a.ordre || 0) - (b.ordre || 0) || a.created_at.localeCompare(b.created_at))
    })
    return result
  }, [filteredLlicons, categories, t])

  const handleCopyMagicLink = (e: React.MouseEvent, l: AcademiaLlico) => {
    e.preventDefault()
    e.stopPropagation()
    if (!l.magic_token) return
    const url = `${window.location.origin}/academia/p/${l.magic_token}`
    void navigator.clipboard.writeText(url)
    setCopiedTokenId(l.id)
    setTimeout(() => setCopiedTokenId(null), 2200)
  }

  const stats = useMemo(() => {
    const pub = llicons.filter(l => l.publicada)
    const completed = pub.filter(l => isLessonCompleted(l)).length
    return { total: pub.length, completed }
  }, [llicons])

  return (
    <div className="space-y-6">
      {/* Hero / Capçalera Acadèmia */}
      <div className="glass-card p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4 border-l-4 border-l-brand-500">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 border border-brand-200 text-[11px] font-black uppercase tracking-wider">
            <GraduationCap className="w-3.5 h-3.5" />
            <span>{t('academiaCatalog.badge')}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-text-primary tracking-tight">
            {t('academiaCatalog.title')}
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary max-w-2xl">
            {t('academiaCatalog.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {stats.total > 0 && (
            <div className="px-3.5 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>
                {t('academiaCatalog.completedProgress', { completed: stats.completed, total: stats.total })}
              </span>
            </div>
          )}

          {hasAcademiaEditAccess && (
            <>
              <Link
                to="/academia/gestio"
                className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <Settings2 className="w-4 h-4" />
                <span>{t('academiaCatalog.backofficeBtn')}</span>
              </Link>
              <Link
                to="/academia/gestio?new=1"
                className="btn-primary px-3.5 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>{t('academiaCatalog.newLessonBtn')}</span>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Barra de Cerca, Categoria i Tags */}
      <div className="glass-card p-4 sm:p-5 space-y-3.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Cerca lliure */}
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={t('academiaCatalog.searchPlaceholder')}
              className="w-full bg-bg-surface border border-border rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-brand-500"
            />
          </div>

          {/* Selector de Categoria Normalitzada */}
          <div className="md:col-span-3 relative">
            <Filter className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={selectedCategoryId}
              onChange={e => setSelectedCategoryId(e.target.value)}
              className="w-full bg-bg-surface border border-border rounded-xl pl-10 pr-3 py-2.5 text-xs sm:text-sm font-bold text-text-primary focus:outline-none focus:border-brand-500"
            >
              <option value="ALL">{t('academiaCatalog.allCategories')}</option>
              {categories.map(c => (
                <option key={c.id} value={c.id}>
                  {c.nom} ({c.num_llicons})
                </option>
              ))}
            </select>
          </div>

          {/* Estat */}
          <div className="md:col-span-3 flex items-center gap-1 bg-bg-surface border border-border rounded-xl p-1">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                statusFilter === 'ALL' ? 'bg-brand-500 text-white shadow-xs' : 'text-text-secondary hover:bg-bg-hover'
              }`}
            >
              {t('academiaCatalog.filterAll')}
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('PENDING')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                statusFilter === 'PENDING'
                  ? 'bg-brand-500 text-white shadow-xs'
                  : 'text-text-secondary hover:bg-bg-hover'
              }`}
            >
              {t('academiaCatalog.filterPending')}
            </button>
            {hasAcademiaEditAccess && (
              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === 'DRAFT' ? 'ALL' : 'DRAFT')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                  statusFilter === 'DRAFT'
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                {t('academiaCatalog.filterDrafts')}
              </button>
            )}
          </div>
        </div>

        {/* Filtre acumulatiu per Tags */}
        {availableTags.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-border">
            <span className="text-[11px] font-bold text-text-muted flex items-center gap-1 mr-1">
              <Tag className="w-3 h-3" /> {t('academiaCatalog.tagsLabel')}
            </span>
            {availableTags.map(tagItem => {
              const active = selectedTags.some(s => s.toLowerCase() === tagItem.label.toLowerCase())
              return (
                <button
                  key={tagItem.label}
                  type="button"
                  onClick={() => toggleTag(tagItem.label)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                    active
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-bg-surface text-text-secondary border-border hover:border-indigo-300 hover:text-indigo-700'
                  }`}
                >
                  {tagItem.label} <span className="opacity-70">({tagItem.count})</span>
                </button>
              )
            })}
            {selectedTags.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedTags([])}
                className="text-[11px] font-bold text-rose-600 hover:underline ml-1"
              >
                {t('academiaCatalog.clearTags')}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Llistat de Targetes */}
      {loading ? (
        <div className="glass-card p-12 flex flex-col items-center justify-center text-text-muted gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
          <p className="text-xs sm:text-sm font-semibold">{t('academiaCatalog.loading')}</p>
        </div>
      ) : errorMsg ? (
        <div className="glass-card p-6 border-rose-200 bg-rose-50 text-rose-700 text-sm font-bold">{errorMsg}</div>
      ) : filteredLlicons.length === 0 ? (
        <div className="glass-card p-12 text-center space-y-3">
          <GraduationCap className="w-10 h-10 text-text-muted mx-auto" />
          <p className="text-base font-extrabold text-text-primary">{t('academiaCatalog.emptyTitle')}</p>
          <p className="text-xs text-text-muted">
            {t('academiaCatalog.emptyDesc')}
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedByCategory.map(group => {
            const catCompleted = group.items.filter(l => isLessonCompleted(l)).length
            return (
              <section key={group.key} className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-6 rounded-full bg-brand-500" />
                    <h2 className="text-base sm:text-lg font-black text-text-primary tracking-tight">
                      {group.nom}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-bg-surface border border-border text-[11px] font-bold text-text-secondary">
                      {t('academiaCatalog.lessonsCount', { count: group.items.length })}
                    </span>
                  </div>
                  <span className="text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                    {t('academiaCatalog.completedProgress', { completed: catCompleted, total: group.items.length })}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {group.items.map(l => {
                    const isCompleted = isLessonCompleted(l)
                    const isInProgress = !isCompleted && (l.meu_percentatge > 0 || l.meu_vista)

                    return (
                      <Link
                        key={l.id}
                        to={`/academia/${l.id}`}
                        className="glass-card overflow-hidden flex flex-col group hover:shadow-xl hover:-translate-y-0.5 transition-all border border-border hover:border-brand-300"
                      >
                        {/* Portada / Capçalera Visual */}
                        <div className="relative h-44 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-800 overflow-hidden">
                          {l.portada_url ? (
                            <img
                              src={l.portada_url}
                              alt={l.titol}
                              className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <GraduationCap className="w-14 h-14 text-white/20 group-hover:scale-110 transition-transform" />
                            </div>
                          )}

                          {/* Badges Superiors */}
                          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-lg bg-black/75 backdrop-blur-xs text-white text-[11px] font-black">
                                #{l.ordre}
                              </span>
                              {l.categoria_nom && (
                                <span className="px-2.5 py-0.5 rounded-full bg-white/95 text-slate-900 text-[11px] font-extrabold shadow-xs truncate max-w-[160px]">
                                  {l.categoria_nom}
                                </span>
                              )}
                            </div>

                            {!l.publicada ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-amber-950 text-[11px] font-black shadow-xs">
                                {t('academiaCatalog.statusDraft')}
                              </span>
                            ) : isCompleted ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-white text-[11px] font-extrabold flex items-center gap-1 shadow-xs">
                                <CheckCircle2 className="w-3 h-3" /> {t('academiaCatalog.statusCompleted')}
                              </span>
                            ) : isInProgress ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-sky-500 text-white text-[11px] font-extrabold shadow-xs">
                                {l.videos_count > 0
                                  ? t('academiaCatalog.statusInProgress', { pct: l.meu_percentatge })
                                  : t('academiaCatalog.statusViewedPending')}
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full bg-brand-500 text-white text-[11px] font-extrabold flex items-center gap-1 shadow-xs">
                                <Sparkles className="w-3 h-3" /> {t('academiaCatalog.statusNew')}
                              </span>
                            )}
                          </div>

                          {/* Barra de progrés inferior sobre la portada */}
                          {l.videos_count > 0 && l.meu_percentatge > 0 && (
                            <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-black/40">
                              <div
                                className={`h-full ${isCompleted ? 'bg-emerald-400' : 'bg-brand-400'}`}
                                style={{ width: `${Math.min(100, l.meu_percentatge)}%` }}
                              />
                            </div>
                          )}
                        </div>

                        {/* Cos de la targeta */}
                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-4">
                          <div className="space-y-2">
                            <h3 className="text-sm sm:text-base font-black text-text-primary group-hover:text-brand-600 transition-colors line-clamp-2 leading-snug">
                              <InlineMarkdown text={l.titol} />
                            </h3>

                            {l.descripcio && (
                              <p className="text-xs text-text-muted line-clamp-2 leading-relaxed">
                                {l.descripcio.replace(/[#>*_`]/g, '')}
                              </p>
                            )}

                            {l.tags && l.tags.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-1">
                                {l.tags.slice(0, 4).map(tag => (
                                  <span
                                    key={tag}
                                    className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-100 text-[10px] font-bold"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Peu de recursos + Magic Link (si és pública i editor) */}
                          <div className="pt-3 border-t border-border flex items-center justify-between gap-2 text-[11px] font-bold text-text-secondary">
                            <div className="flex items-center gap-3">
                              {l.videos_count > 0 && (
                                <span className="inline-flex items-center gap-1 text-brand-700">
                                  <Video className="w-3.5 h-3.5" /> {t('academiaCatalog.videosCount', { count: l.videos_count })}
                                </span>
                              )}
                              {l.documents && l.documents.length > 0 && (
                                <span className="inline-flex items-center gap-1 text-indigo-700">
                                  <FileText className="w-3.5 h-3.5" /> {t('academiaCatalog.pdfCount', { count: l.documents.length })}
                                </span>
                              )}
                              {l.es_publica && (
                                <span className="inline-flex items-center gap-1 text-emerald-700" title={t('academiaCatalog.publicTooltip')}>
                                  <Globe className="w-3.5 h-3.5" /> {t('academiaCatalog.publicBadge')}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              {hasAcademiaEditAccess && l.es_publica && l.magic_token && (
                                <button
                                  type="button"
                                  onClick={e => handleCopyMagicLink(e, l)}
                                  title={t('academiaCatalog.copyMagicTitle')}
                                  className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1 transition"
                                >
                                  {copiedTokenId === l.id ? <Check className="w-3 h-3" /> : <Link2 className="w-3 h-3" />}
                                  <span>{copiedTokenId === l.id ? t('academiaCatalog.copied') : t('academiaCatalog.linkShort')}</span>
                                </button>
                              )}
                              <span className="inline-flex items-center gap-1 text-brand-600 group-hover:translate-x-0.5 transition-transform">
                                <Play className="w-3.5 h-3.5" /> {t('academiaCatalog.openBtn')}
                              </span>
                            </div>
                          </div>
                        </div>
                      </Link>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
