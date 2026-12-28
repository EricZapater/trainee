import React, { useState, useEffect, useCallback } from 'react'
import { Link, useSearchParams, Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useDialog } from '../context/DialogContext'
import { getDateLocale } from '../i18n'
import { getApiErrorMessage } from '../utils/errors'
import {
  Compass,
  Plus,
  Pencil,
  Trash2,
  Car,
  Link2,
  Check,
  Eye,
  ArrowLeft,
  Upload,
  Loader2,
  X,
  Users,
  Flame,
  Copy,
  MapPin
} from 'lucide-react'
import {
  listClubSortides,
  createClubSortida,
  updateClubSortida,
  deleteClubSortida,
  uploadClubGestioAssetR2,
  getClubCoordinacio,
  assignarClubCotxeManual,
  type ClubSortida,
  type UpsertClubModalitatInput,
  type ClubSortidaCoordinacioResponse
} from '../api/clubSortides'
import { useAuth } from '../context/AuthContext'
import { MarkdownBlock } from '../components/MarkdownContent'

function buildDefaultModalitats(t: (key: string) => string): UpsertClubModalitatInput[] {
  return [
    {
      nom: t('clubSortidesManager.defaultModalities.longName'),
      etiqueta: t('clubSortidesManager.defaultModalities.longTag'),
      color_hex: '#ea580c',
      distancia_km: 22,
      desnivell_positiu: 1100,
      nivell: t('clubSortidesManager.defaultModalities.longLevel'),
      gpx_r2_key: '',
      gpx_url: '',
      enllac_extern: '',
      ordre: 1
    },
    {
      nom: t('clubSortidesManager.defaultModalities.shortName'),
      etiqueta: t('clubSortidesManager.defaultModalities.shortTag'),
      color_hex: '#10b981',
      distancia_km: 12,
      desnivell_positiu: 450,
      nivell: t('clubSortidesManager.defaultModalities.shortLevel'),
      gpx_r2_key: '',
      gpx_url: '',
      enllac_extern: '',
      ordre: 2
    }
  ]
}

function toDatetimeLocalValue(iso?: string): string {
  if (!iso) {
    const d = new Date()
    d.setDate(d.getDate() + 7)
    d.setHours(8, 0, 0, 0)
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  }
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export const ClubSortidesManagerPage: React.FC = () => {
  const { t, i18n } = useTranslation()
  const { confirm, alert: showAlert } = useDialog()
  const { isEntrenador, isAdmin } = useAuth()
  const canManage = isEntrenador || isAdmin
  const [searchParams, setSearchParams] = useSearchParams()

  const [sortides, setSortides] = useState<ClubSortida[]>([])
  const [loading, setLoading] = useState(true)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Modal Editor
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [editorErr, setEditorErr] = useState('')
  const [mdPreview, setMdPreview] = useState(false)

  const [titol, setTitol] = useState('')
  const [descripcio, setDescripcio] = useState('')
  const [esport, setEsport] = useState('Trail Running')
  const [dataHoraLocal, setDataHoraLocal] = useState(toDatetimeLocalValue())
  const [puntTrobada, setPuntTrobada] = useState('')
  const [googleMapsUrl, setGoogleMapsUrl] = useState('')
  const [limitPlaces, setLimitPlaces] = useState<string>('')
  const [estat, setEstat] = useState<'esborrany' | 'oberta' | 'tancada' | 'realitzada'>('oberta')
  const [portadaR2Key, setPortadaR2Key] = useState('')
  const [portadaUrl, setPortadaUrl] = useState('')
  const [modalitats, setModalitats] = useState<UpsertClubModalitatInput[]>(() => buildDefaultModalitats(t))
  const [uploadingCover, setUploadingCover] = useState(false)
  const [uploadingGpxIdx, setUploadingGpxIdx] = useState<number | null>(null)

  // Modal Coordinació Cotxes & Inscrits
  const [coordOpen, setCoordOpen] = useState(false)
  const [coordLoading, setCoordLoading] = useState(false)
  const [coordData, setCoordData] = useState<ClubSortidaCoordinacioResponse | null>(null)
  const [copiedPhones, setCopiedPhones] = useState(false)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const list = await listClubSortides()
      setSortides(list || [])
    } finally {
      setLoading(false)
    }
  }, [])

  const openCreate = useCallback(() => {
    setEditingId(null)
    setTitol('')
    setDescripcio('')
    setEsport('Trail Running')
    setDataHoraLocal(toDatetimeLocalValue())
    setPuntTrobada('')
    setGoogleMapsUrl('')
    setLimitPlaces('')
    setEstat('oberta')
    setPortadaR2Key('')
    setPortadaUrl('')
    setModalitats(buildDefaultModalitats(t))
    setEditorErr('')
    setMdPreview(false)
    setEditorOpen(true)
  }, [t])

  const openCoord = useCallback(async (sortidaId: string) => {
    setCoordOpen(true)
    setCoordLoading(true)
    try {
      const res = await getClubCoordinacio(sortidaId)
      setCoordData(res)
    } catch (err: unknown) {
      await showAlert(getApiErrorMessage(err, t('clubSortidesManager.coordLoadError')))
      setCoordOpen(false)
    } finally {
      setCoordLoading(false)
    }
  }, [t, showAlert])

  useEffect(() => {
    if (!canManage) return
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return reload()
    })
    return () => {
      cancelled = true
    }
  }, [canManage, reload])

  useEffect(() => {
    if (loading) return
    const isNew = searchParams.get('new') === '1'
    const cid = searchParams.get('coord')
    if (!isNew && !cid) return
    let cancelled = false
    void Promise.resolve().then(() => {
      if (cancelled) return
      if (isNew) {
        openCreate()
        setSearchParams({}, { replace: true })
      } else if (cid) {
        void openCoord(cid)
        setSearchParams({}, { replace: true })
      }
    })
    return () => {
      cancelled = true
    }
  }, [loading, searchParams, openCreate, openCoord, setSearchParams])

  if (!canManage) return <Navigate to="/club/sortides" replace />

  const openEdit = (s: ClubSortida) => {
    setEditingId(s.id)
    setTitol(s.titol)
    setDescripcio(s.descripcio || '')
    setEsport(s.esport || 'Trail Running')
    setDataHoraLocal(toDatetimeLocalValue(s.data_hora))
    setPuntTrobada(s.punt_trobada || '')
    setGoogleMapsUrl(s.google_maps_url || '')
    setLimitPlaces(s.limit_places ? String(s.limit_places) : '')
    setEstat(s.estat)
    setPortadaR2Key(s.portada_r2_key || '')
    setPortadaUrl(s.portada_url || '')
    setModalitats(
      s.modalitats && s.modalitats.length > 0
        ? s.modalitats.map(m => ({ ...m }))
        : buildDefaultModalitats(t)
    )
    setEditorErr('')
    setMdPreview(false)
    setEditorOpen(true)
  }

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadingCover(true)
    try {
      const res = await uploadClubGestioAssetR2(file, 'club/portades')
      setPortadaR2Key(res.r2_key)
      setPortadaUrl(res.url)
    } catch (err: unknown) {
      setEditorErr(getApiErrorMessage(err, t('clubSortidesManager.coverUploadError')))
    } finally {
      setUploadingCover(false)
    }
  }

  const handleUploadGpx = async (idx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadingGpxIdx(idx)
    try {
      const res = await uploadClubGestioAssetR2(file, 'club/gpx')
      setModalitats(prev =>
        prev.map((m, i) => (i === idx ? { ...m, gpx_r2_key: res.r2_key, gpx_url: res.url } : m))
      )
    } catch (err: unknown) {
      setEditorErr(getApiErrorMessage(err, t('clubSortidesManager.gpxUploadError')))
    } finally {
      setUploadingGpxIdx(null)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!titol.trim()) {
      setEditorErr(t('clubSortidesManager.titleRequired'))
      return
    }
    setSaving(true)
    setEditorErr('')
    try {
      const payload = {
        titol: titol.trim(),
        descripcio,
        esport: esport.trim() || 'Trail Running',
        data_hora: new Date(dataHoraLocal).toISOString(),
        punt_trobada: puntTrobada.trim(),
        google_maps_url: googleMapsUrl.trim(),
        limit_places: limitPlaces.trim() ? Number(limitPlaces) : null,
        estat,
        portada_r2_key: portadaR2Key,
        portada_url: portadaUrl,
        modalitats: modalitats
          .filter(m => m.nom.trim() !== '')
          .map((m, i) => ({
            ...m,
            ordre: i + 1,
            distancia_km: Number(m.distancia_km) || 0,
            desnivell_positiu: Number(m.desnivell_positiu) || 0
          }))
      }
      if (editingId) await updateClubSortida(editingId, payload)
      else await createClubSortida(payload)
      setEditorOpen(false)
      await reload()
    } catch (err: unknown) {
      setEditorErr(getApiErrorMessage(err, t('clubSortidesManager.saveError')))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (s: ClubSortida) => {
    if (!(await confirm({ message: t('clubSortidesManager.confirmDelete', { title: s.titol }), variant: 'danger' }))) return
    try {
      await deleteClubSortida(s.id)
      await reload()
    } catch (err: unknown) {
      await showAlert(getApiErrorMessage(err, t('clubSortidesManager.deleteError')))
    }
  }

  const handleCopyPhones = () => {
    if (!coordData) return
    const phones = Array.from(new Set(coordData.inscrits.map(i => i.telefon).filter(Boolean))).join(', ')
    void navigator.clipboard.writeText(phones)
    setCopiedPhones(true)
    setTimeout(() => setCopiedPhones(false), 2000)
  }

  return (
    <div className="space-y-6">
      <div className="glass-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-l-4 border-l-indigo-600">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs">
            <Link to="/club/sortides" className="font-extrabold text-brand-600 hover:underline inline-flex items-center gap-1">
              <ArrowLeft className="w-3.5 h-3.5" /> {t('clubSortidesManager.backToList')}
            </Link>
            <span className="text-text-muted">·</span>
            <span className="font-black uppercase tracking-wider text-indigo-700">{t('clubSortidesManager.kicker')}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-text-primary flex items-center gap-2">
            <Compass className="w-6 h-6 text-indigo-600" />
            {t('clubSortidesManager.title')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/club/externs"
            className="px-3.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <Flame className="w-4 h-4 text-rose-600" /> {t('clubSortidesManager.crmBtn')}
          </Link>
          <button
            type="button"
            onClick={openCreate}
            className="btn-primary px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> {t('clubSortidesManager.newBtn')}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="glass-card p-12 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
        </div>
      ) : sortides.length === 0 ? (
        <div className="glass-card p-12 text-center space-y-3">
          <p className="text-base font-black">{t('clubSortidesManager.emptyTitle')}</p>
          <button type="button" onClick={openCreate} className="btn-primary px-4 py-2 rounded-xl text-xs font-extrabold">
            {t('clubSortidesManager.emptyCreateBtn')}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {sortides.map(s => (
            <div
              key={s.id}
              className="glass-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase ${
                      s.estat === 'oberta'
                        ? 'bg-emerald-100 text-emerald-800'
                        : s.estat === 'esborrany'
                        ? 'bg-amber-100 text-amber-900'
                        : s.estat === 'realitzada'
                        ? 'bg-indigo-100 text-indigo-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {t(`clubSortidesManager.status.${s.estat}`, { defaultValue: s.estat })}
                  </span>
                  <span className="text-xs font-bold text-text-muted">
                    {new Date(s.data_hora).toLocaleDateString(getDateLocale(i18n.language), {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                  {s.pendents_cotxe_count > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-extrabold">
                      {t('clubSortidesManager.pendingCarsPill', { count: s.pendents_cotxe_count })}
                    </span>
                  )}
                </div>

                <Link to={`/club/sortides/${s.id}`} className="text-base font-black text-text-primary hover:text-brand-600 block">
                  {s.titol}
                </Link>

                <div className="flex flex-wrap items-center gap-3 text-xs text-text-secondary font-semibold">
                  <span>
                    {t('clubSortidesManager.statsRegistered', {
                      total: s.total_inscrits,
                      interns: s.inscrits_interns,
                      externs: s.inscrits_externs
                    })}
                  </span>
                  <span>{t('clubSortidesManager.statsFreeSeats', { count: s.places_cotxe_lliures })}</span>
                  <span>{t('clubSortidesManager.statsPhotos', { count: s.total_fotos })}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(`${window.location.origin}/club/s/${s.public_token}`)
                    setCopiedId(s.id)
                    setTimeout(() => setCopiedId(null), 2000)
                  }}
                  className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-extrabold inline-flex items-center gap-1"
                >
                  {copiedId === s.id ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>{copiedId === s.id ? t('clubSortidesManager.copied') : t('clubSortidesManager.publicLink')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => openCoord(s.id)}
                  className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <Car className="w-3.5 h-3.5" /> {t('clubSortidesManager.carsAndListBtn')}
                </button>

                <Link
                  to={`/club/sortides/${s.id}`}
                  className="p-2 rounded-xl border border-border hover:bg-bg-hover text-text-secondary"
                  title={t('clubSortidesManager.viewCardTitle')}
                >
                  <Eye className="w-4 h-4" />
                </Link>

                <button
                  type="button"
                  onClick={() => openEdit(s)}
                  className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1"
                >
                  <Pencil className="w-3.5 h-3.5" /> {t('clubSortidesManager.editBtn')}
                </button>

                <button
                  type="button"
                  onClick={() => handleDelete(s)}
                  title={t('clubSortidesManager.deleteTitle')}
                  aria-label={t('clubSortidesManager.deleteTitle')}
                  className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL CREAR / EDITAR SORTIDA + MODALITATS GPX */}
      {editorOpen && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-4xl my-4 overflow-hidden">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-slate-50/70">
              <h2 className="text-base sm:text-lg font-black text-text-primary">
                {editingId ? t('clubSortidesManager.editorEditTitle') : t('clubSortidesManager.editorNewTitle')}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label={t('common.close')}
                className="p-2 rounded-xl hover:bg-bg-hover"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 sm:p-6 space-y-5">
              {editorErr && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                  {editorErr}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label htmlFor="club-sortides-manager-page-club-sortides-manager-field-titl" className="block text-xs font-extrabold text-text-secondary mb-1">{t('clubSortidesManager.fieldTitle')}</label>
                  <input id="club-sortides-manager-page-club-sortides-manager-field-titl"
                    type="text"
                    required
                    value={titol}
                    onChange={e => setTitol(e.target.value)}
                    placeholder={t('clubSortidesManager.fieldTitlePlaceholder')}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3.5 py-2 text-sm font-bold"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="club-sortides-manager-page-club-sortides-manager-field-date" className="block text-xs font-extrabold text-text-secondary mb-1">{t('clubSortidesManager.fieldDateTime')}</label>
                  <input id="club-sortides-manager-page-club-sortides-manager-field-date"
                    type="datetime-local"
                    required
                    value={dataHoraLocal}
                    onChange={e => setDataHoraLocal(e.target.value)}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="club-sortides-manager-page-club-sortides-manager-field-stat" className="block text-xs font-extrabold text-text-secondary mb-1">{t('clubSortidesManager.fieldStatus')}</label>
                  <select id="club-sortides-manager-page-club-sortides-manager-field-stat"
                    value={estat}
                    onChange={e => setEstat(e.target.value as 'esborrany' | 'oberta' | 'tancada' | 'realitzada')}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs font-extrabold"
                  >
                    <option value="oberta">{t('clubSortidesManager.statusOptions.oberta')}</option>
                    <option value="esborrany">{t('clubSortidesManager.statusOptions.esborrany')}</option>
                    <option value="tancada">{t('clubSortidesManager.statusOptions.tancada')}</option>
                    <option value="realitzada">{t('clubSortidesManager.statusOptions.realitzada')}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <label htmlFor="club-sortides-manager-page-club-sortides-manager-field-meet" className="block text-xs font-extrabold text-text-secondary mb-1">{t('clubSortidesManager.fieldMeetingPoint')}</label>
                  <input id="club-sortides-manager-page-club-sortides-manager-field-meet"
                    type="text"
                    value={puntTrobada}
                    onChange={e => setPuntTrobada(e.target.value)}
                    placeholder={t('clubSortidesManager.fieldMeetingPointPlaceholder')}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3.5 py-2 text-xs sm:text-sm"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label htmlFor="club-sortides-manager-page-club-sortides-manager-field-maps" className="block text-xs font-extrabold text-text-secondary mb-1">{t('clubSortidesManager.fieldMapsUrl')}</label>
                  <input id="club-sortides-manager-page-club-sortides-manager-field-maps"
                    type="url"
                    value={googleMapsUrl}
                    onChange={e => setGoogleMapsUrl(e.target.value)}
                    placeholder="https://maps.google.com/..."
                    className="w-full bg-bg-surface border border-border rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="club-sortides-manager-page-club-sortides-manager-field-spor" className="block text-xs font-extrabold text-text-secondary mb-1">{t('clubSortidesManager.fieldSport')}</label>
                  <input id="club-sortides-manager-page-club-sortides-manager-field-spor"
                    type="text"
                    value={esport}
                    onChange={e => setEsport(e.target.value)}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="club-sortides-manager-page-club-sortides-manager-field-limi" className="block text-xs font-extrabold text-text-secondary mb-1">{t('clubSortidesManager.fieldLimit')}</label>
                  <input id="club-sortides-manager-page-club-sortides-manager-field-limi"
                    type="number"
                    min="1"
                    value={limitPlaces}
                    onChange={e => setLimitPlaces(e.target.value)}
                    placeholder={t('clubSortidesManager.fieldLimitPlaceholder')}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
              </div>

              {/* Descripció Markdown + Portada R2 */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-8 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-text-secondary">{t('clubSortidesManager.fieldDescription')}</span>
                    <button
                      type="button"
                      onClick={() => setMdPreview(v => !v)}
                      className="text-xs font-bold text-indigo-600 hover:underline"
                    >
                      {mdPreview ? t('clubSortidesManager.editText') : t('clubSortidesManager.preview')}
                    </button>
                  </div>
                  {mdPreview ? (
                    <div className="p-3.5 rounded-2xl border border-border bg-slate-50 min-h-[120px]">
                      <MarkdownBlock content={descripcio} />
                    </div>
                  ) : (
                    <textarea
                      rows={4}
                      value={descripcio}
                      onChange={e => setDescripcio(e.target.value)}
                      placeholder={t('clubSortidesManager.fieldDescriptionPlaceholder')}
                      className="w-full bg-bg-surface border border-border rounded-xl p-3 text-xs sm:text-sm"
                    />
                  )}
                </div>

                <div className="md:col-span-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-text-secondary">{t('clubSortidesManager.fieldCover')}</span>
                    <label className="text-xs font-extrabold text-brand-600 hover:underline cursor-pointer">
                      {uploadingCover ? t('clubSortidesManager.uploading') : t('clubSortidesManager.uploadShort')}
                      <input type="file" accept="image/*" onChange={handleUploadCover} className="hidden" />
                    </label>
                  </div>
                  {portadaUrl ? (
                    <div className="relative h-28 rounded-xl overflow-hidden border border-border">
                      <img src={portadaUrl} alt="" className="w-full h-full object-cover" />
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
                    <div className="h-28 rounded-xl border border-dashed border-border bg-slate-50 flex items-center justify-center text-[11px] text-text-muted">
                      {t('clubSortidesManager.noCover')}
                    </div>
                  )}
                </div>
              </div>

              {/* Editor de Modalitats i Tracks GPX */}
              <div className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/30 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs sm:text-sm font-black text-text-primary">
                    {t('clubSortidesManager.modalitiesTitle', { count: modalitats.length })}
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setModalitats(prev => [
                        ...prev,
                        {
                          nom: t('clubSortidesManager.defaultModalities.newName', { num: prev.length + 1 }),
                          etiqueta: t('clubSortidesManager.defaultModalities.newTag'),
                          color_hex: '#3b82f6',
                          distancia_km: 10,
                          desnivell_positiu: 300,
                          nivell: '',
                          gpx_r2_key: '',
                          gpx_url: '',
                          enllac_extern: '',
                          ordre: prev.length + 1
                        }
                      ])
                    }
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-extrabold"
                  >
                    {t('clubSortidesManager.addModalityBtn')}
                  </button>
                </div>

                <div className="space-y-3">
                  {modalitats.map((m, idx) => (
                    <div key={idx} className="bg-white p-3.5 rounded-2xl border border-border space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <div className="sm:col-span-4">
                          <label htmlFor={`club-sortides-manager-page-club-sortides-manager-mod-name-l-${idx}`} className="block text-[10px] font-bold text-text-muted">{t('clubSortidesManager.modNameLabel')}</label>
                          <input id={`club-sortides-manager-page-club-sortides-manager-mod-name-l-${idx}`}
                            type="text"
                            value={m.nom}
                            onChange={e =>
                              setModalitats(prev => prev.map((x, i) => (i === idx ? { ...x, nom: e.target.value } : x)))
                            }
                            className="w-full border border-border rounded-lg px-2.5 py-1.5 text-xs font-bold"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label htmlFor={`club-sortides-manager-page-club-sortides-manager-mod-tag-la-${idx}`} className="block text-[10px] font-bold text-text-muted">{t('clubSortidesManager.modTagLabel')}</label>
                          <input id={`club-sortides-manager-page-club-sortides-manager-mod-tag-la-${idx}`}
                            type="text"
                            value={m.etiqueta}
                            onChange={e =>
                              setModalitats(prev =>
                                prev.map((x, i) => (i === idx ? { ...x, etiqueta: e.target.value } : x))
                              )
                            }
                            placeholder={t('clubSortidesManager.modTagPlaceholder')}
                            className="w-full border border-border rounded-lg px-2.5 py-1.5 text-xs font-bold"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label htmlFor={`club-sortides-manager-page-club-sortides-manager-mod-km-lab-${idx}`} className="block text-[10px] font-bold text-text-muted">{t('clubSortidesManager.modKmLabel')}</label>
                          <input id={`club-sortides-manager-page-club-sortides-manager-mod-km-lab-${idx}`}
                            type="number"
                            step="0.1"
                            value={m.distancia_km}
                            onChange={e =>
                              setModalitats(prev =>
                                prev.map((x, i) => (i === idx ? { ...x, distancia_km: Number(e.target.value) } : x))
                              )
                            }
                            className="w-full border border-border rounded-lg px-2.5 py-1.5 text-xs font-bold"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label htmlFor={`club-sortides-manager-page-club-sortides-manager-mod-gain-l-${idx}`} className="block text-[10px] font-bold text-text-muted">{t('clubSortidesManager.modGainLabel')}</label>
                          <input id={`club-sortides-manager-page-club-sortides-manager-mod-gain-l-${idx}`}
                            type="number"
                            value={m.desnivell_positiu}
                            onChange={e =>
                              setModalitats(prev =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, desnivell_positiu: Number(e.target.value) } : x
                                )
                              )
                            }
                            className="w-full border border-border rounded-lg px-2.5 py-1.5 text-xs font-bold"
                          />
                        </div>
                        <div className="sm:col-span-2 flex items-end gap-2">
                          <div className="flex-1">
                            <label htmlFor={`club-sortides-manager-page-club-sortides-manager-mod-color--${idx}`} className="block text-[10px] font-bold text-text-muted">{t('clubSortidesManager.modColorLabel')}</label>
                            <input id={`club-sortides-manager-page-club-sortides-manager-mod-color--${idx}`}
                              type="color"
                              value={m.color_hex || '#ea580c'}
                              onChange={e =>
                                setModalitats(prev =>
                                  prev.map((x, i) => (i === idx ? { ...x, color_hex: e.target.value } : x))
                                )
                              }
                              className="w-full h-8 rounded cursor-pointer border border-border"
                            />
                          </div>
                          {modalitats.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setModalitats(prev => prev.filter((_, i) => i !== idx))}
                              title={t('clubSortidesManager.removeModalityTitle')}
                              aria-label={t('clubSortidesManager.removeModalityTitle')}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <label className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer">
                          {uploadingGpxIdx === idx ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          <span>{m.gpx_url ? t('clubSortidesManager.changeGpx') : t('clubSortidesManager.uploadGpx')}</span>
                          <input
                            type="file"
                            accept=".gpx,application/gpx+xml"
                            onChange={e => handleUploadGpx(idx, e)}
                            className="hidden"
                          />
                        </label>
                        <input
                          type="url"
                          value={m.enllac_extern}
                          onChange={e =>
                            setModalitats(prev =>
                              prev.map((x, i) => (i === idx ? { ...x, enllac_extern: e.target.value } : x))
                            )
                          }
                          placeholder={t('clubSortidesManager.externalLinkPlaceholder')}
                          className="flex-1 border border-border rounded-lg px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border text-xs font-extrabold"
                >
                  {t('clubSortidesManager.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-primary px-6 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingId ? t('clubSortidesManager.saveChanges') : t('clubSortidesManager.publishBtn')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL COORDINACIÓ DE COTXES & LLISTAT COMPLET D'INSCRITS */}
      {coordOpen && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-5xl my-4 overflow-hidden">
            <div className="px-6 py-4 bg-indigo-950 text-white flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-indigo-300">
                  {t('clubSortidesManager.coordKicker')}
                </span>
                <h2 className="text-base sm:text-lg font-black">{coordData?.sortida.titol || t('clubSortidesManager.loading')}</h2>
              </div>
              <div className="flex items-center gap-2">
                {coordData && (
                  <button
                    type="button"
                    onClick={handleCopyPhones}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold inline-flex items-center gap-1"
                  >
                    {copiedPhones ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedPhones ? t('clubSortidesManager.phonesCopied') : t('clubSortidesManager.copyAllPhones')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCoordOpen(false)}
                  aria-label={t('common.close')}
                  className="p-2 rounded-xl hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {coordLoading || !coordData ? (
              <div className="p-12 flex justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
              </div>
            ) : (
              <div className="p-5 sm:p-6 space-y-6">
                {/* Cotxes + Pendents */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
                    {coordData.cotxes.map((grp, i) => (
                      <div key={grp.conductor.id} className="glass-card p-4 border-t-4 border-t-emerald-500 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                              {t('clubSortidesManager.carBadge', { num: i + 1, origin: grp.conductor.cotxe_origen })}
                            </span>
                            <p className="text-sm font-black mt-1">
                              {grp.conductor.nom} {grp.conductor.cognoms}{' '}
                              <span className="text-xs font-normal text-text-muted">
                                ({t(`clubSortidesManager.participantTypes.${grp.conductor.tipus}`, { defaultValue: grp.conductor.tipus })})
                              </span>
                            </p>
                            <p className="text-xs text-text-muted">
                              📞 {grp.conductor.telefon || '—'}{' '}
                              {grp.conductor.cotxe_hora ? `· ${t('clubSortidesManager.departsAt', { time: grp.conductor.cotxe_hora })}` : ''}
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-black ${
                              grp.lliures > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {grp.passatgers.length}/{grp.conductor.cotxe_places_totals}
                          </span>
                        </div>
                        <div className="space-y-1.5 pt-2 border-t border-border text-xs">
                          {grp.passatgers.map(p => (
                            <div key={p.id} className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg">
                              <span className="font-bold">
                                {p.nom} {p.cognoms} ({t(`clubSortidesManager.participantTypes.${p.tipus}`, { defaultValue: p.tipus })})
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-text-muted">{p.telefon}</span>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await assignarClubCotxeManual(p.id, null)
                                    await openCoord(coordData.sortida.id)
                                  }}
                                  title={t('clubSortidesManager.removeFromCarTitle')}
                                  className="text-rose-500 hover:underline font-bold"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                          ))}
                          {grp.lliures > 0 && (
                            <p className="text-[11px] font-bold text-emerald-700 italic">
                              {t('clubSortidesManager.extraFreeSeats', { count: grp.lliures })}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Pendents de cotxe */}
                  <div className="lg:col-span-4 glass-card p-4 border-2 border-amber-300 bg-amber-50/40 space-y-3">
                    <h4 className="text-sm font-black text-amber-950">
                      {t('clubSortidesManager.pendingCarsTitle', { count: coordData.pendents_cotxe.length })}
                    </h4>
                    {coordData.pendents_cotxe.length === 0 ? (
                      <p className="text-xs text-amber-800 italic">{t('clubSortidesManager.noPendingCars')}</p>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {coordData.pendents_cotxe.map(p => (
                          <div key={p.id} className="bg-white p-3 rounded-xl border border-amber-200 space-y-1.5">
                            <div className="flex items-center justify-between gap-1">
                              <strong>
                                {p.nom} {p.cognoms}
                              </strong>
                              {p.alerta_sense_cotxe && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-black">
                                  {t('clubSortidesManager.driverDropped')}
                                </span>
                              )}
                            </div>
                            <p className="text-text-muted">
                              <MapPin className="w-3 h-3 inline" /> {t('clubSortidesManager.seekingFrom')}{' '}
                              <strong className="text-amber-950">{p.cotxe_origen || p.poblacio || '—'}</strong> · 📞 {p.telefon || '—'}
                            </p>
                            {p.cotxe_notes && (
                              <p className="text-[11px] text-amber-800 bg-amber-50/70 px-2 py-1 rounded-lg">
                                {p.cotxe_notes}
                              </p>
                            )}
                            {coordData.cotxes.some(c => c.lliures > 0) && (
                              <select
                                defaultValue=""
                                onChange={async e => {
                                  if (!e.target.value) return
                                  await assignarClubCotxeManual(p.id, e.target.value)
                                  await openCoord(coordData.sortida.id)
                                }}
                                className="w-full bg-indigo-50 border border-indigo-200 rounded-lg px-2 py-1 text-xs font-bold text-indigo-900"
                              >
                                <option value="">{t('clubSortidesManager.assignCarPlaceholder')}</option>
                                {coordData.cotxes
                                  .filter(c => c.lliures > 0)
                                  .map(c => (
                                    <option key={c.conductor.id} value={c.conductor.id}>
                                      {t('clubSortidesManager.assignCarOption', {
                                        name: c.conductor.nom,
                                        origin: c.conductor.cotxe_origen,
                                        free: c.lliures
                                      })}
                                    </option>
                                  ))}
                              </select>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Llista completa d'inscrits */}
                <div className="space-y-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-indigo-600" /> {t('clubSortidesManager.allRegisteredTitle', { count: coordData.inscrits.length })}
                  </h4>
                  <div className="border border-border rounded-2xl overflow-x-auto max-h-72">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-border font-black">
                        <tr>
                          <th className="px-4 py-2.5">{t('clubSortidesManager.colParticipant')}</th>
                          <th className="px-3 py-2.5">{t('clubSortidesManager.colType')}</th>
                          <th className="px-3 py-2.5">{t('clubSortidesManager.colModality')}</th>
                          <th className="px-3 py-2.5">{t('clubSortidesManager.colTown')}</th>
                          <th className="px-3 py-2.5">{t('clubSortidesManager.colPhoneEmail')}</th>
                          <th className="px-3 py-2.5">{t('clubSortidesManager.colTransport')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {coordData.inscrits.map(r => (
                          <tr key={r.id}>
                            <td className="px-4 py-2 font-bold">
                              {r.nom} {r.cognoms}
                            </td>
                            <td className="px-3 py-2">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                  r.tipus === 'intern' ? 'bg-indigo-100 text-indigo-800' : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {t(`clubSortidesManager.participantTypes.${r.tipus}`, { defaultValue: r.tipus })}
                              </span>
                            </td>
                            <td className="px-3 py-2 font-semibold">{r.modalitat_nom || '—'}</td>
                            <td className="px-3 py-2">{r.poblacio || '—'}</td>
                            <td className="px-3 py-2">
                              <div>{r.telefon || '—'}</div>
                              <div className="text-[11px] text-text-muted">{r.email}</div>
                            </td>
                            <td className="px-3 py-2 font-bold">
                              {t(`clubSortidesManager.transportTypes.${r.transport_tipus}`, { defaultValue: r.transport_tipus })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
