import React, { useState, useEffect, useCallback } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useDialog } from '../context/DialogContext'
import { getApiErrorMessage } from '../utils/errors'
import {
  Mountain,
  Plus,
  Pencil,
  Trash2,
  Link2,
  Check,
  Eye,
  ArrowLeft,
  Upload,
  Loader2,
  X,
  Users,
  BarChart3,
  Receipt,
  ShoppingCart,
  Percent,
  FileText,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Layers
} from 'lucide-react'
import {
  listClubCamps,
  createClubCamp,
  updateClubCamp,
  deleteClubCamp,
  getClubCampEstudi,
  facturarClubCampInscripcio,
  createClubCampCompra,
  unlinkClubCampCompra,
  compressPhotoClientSide,
  uploadClubGestioAssetR2,
  type ClubTrainingCamp,
  type ClubTrainingCampEstudiResponse,
  type UpsertClubCampNivellInput,
  type UpsertClubCampEntrenadorInput
} from '../api/clubTrainingCamps'
import {
  listFinArticles,
  listFinUnitatsNegoci,
  listFinProveidors,
  type FinArticle,
  type FinUnitatNegoci,
  type FinProveidor
} from '../api/finances'
import { getEntrenadorsList } from '../api/entrenador'
import { useAuth } from '../context/AuthContext'

const formatEur = (v: number) => `${(v || 0).toFixed(2)} €`

const calcReverseVat = (pvpInput: number, ivaPct: number, irpfPct = 0) => {
  const pvp = Math.round((Number(pvpInput) || 0) * 100) / 100
  const base = Math.round((pvp / (1 + (Number(ivaPct) || 0) / 100)) * 100) / 100
  const iva = Math.round((pvp - base) * 100) / 100
  const irpf = Math.round((base * ((Number(irpfPct) || 0) / 100)) * 100) / 100
  const total = Math.round((pvp - irpf) * 100) / 100
  return { pvp, base, iva, irpf, total }
}

const getArticlePvp = (a: FinArticle) =>
  a.preu_final && a.preu_final > 0
    ? a.preu_final
    : Number((a.preu_base * (1 + (a.iva_percentatge ?? 21) / 100)).toFixed(2))

const getCampPvp = (c: ClubTrainingCamp) =>
  c.preu_final && c.preu_final > 0
    ? c.preu_final
    : Number((c.preu_base * (1 + (c.iva_percentatge ?? 21) / 100)).toFixed(2))

export const ClubTrainingCampsManagerPage: React.FC = () => {
  const { t } = useTranslation()
  const { confirm, alert: showAlert } = useDialog()
  const { isEntrenador, isAdmin } = useAuth()

  const buildEmptyNivell = (ordre = 1): UpsertClubCampNivellInput => ({
    nom: ordre === 1 ? t('clubCampsManager.defaultLevelShort') : t('clubCampsManager.defaultLevelN', { num: ordre }),
    descripcio: '',
    color_hex: ordre === 1 ? '#10b981' : ordre === 2 ? '#6366f1' : '#ea580c',
    distancia_km: 15,
    desnivell_positiu: 600,
    gpx_r2_key: '',
    gpx_url: '',
    enllac_extern: '',
    ordre
  })

  const formatCampEstatLabel = (st: string) =>
    t(`clubCampsManager.status.${st}`, { defaultValue: st })

  const formatInvoiceStatus = (st?: string) =>
    st ? t(`clubCampsManager.invoiceStatus.${st.toLowerCase()}`, { defaultValue: st }) : ''

  const [camps, setCamps] = useState<ClubTrainingCamp[]>([])
  const [articles, setArticles] = useState<FinArticle[]>([])
  const [unitats, setUnitats] = useState<FinUnitatNegoci[]>([])
  const [proveidors, setProveidors] = useState<FinProveidor[]>([])
  const [coachesCatalog, setCoachesCatalog] = useState<{ id: string; nom: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Modal Crear / Editar Camp
  const [showEditor, setShowEditor] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploadingPortada, setUploadingPortada] = useState(false)
  const [uploadingGpxIdx, setUploadingGpxIdx] = useState<number | null>(null)
  const [editorError, setEditorError] = useState('')

  const [titol, setTitol] = useState('')
  const [descripcio, setDescripcio] = useState('')
  const [esport, setEsport] = useState('Trail Running')
  const [dataInici, setDataInici] = useState('')
  const [dataFi, setDataFi] = useState('')
  const [ubicacio, setUbicacio] = useState('')
  const [googleMapsUrl, setGoogleMapsUrl] = useState('')
  const [limitPlaces, setLimitPlaces] = useState('')
  const [estat, setEstat] = useState('oberta')
  const [portadaR2Key, setPortadaR2Key] = useState('')
  const [portadaUrl, setPortadaUrl] = useState('')
  const [articleId, setArticleId] = useState('')
  const [unitatNegociId, setUnitatNegociId] = useState('')
  const [preuFinal, setPreuFinal] = useState('0')
  const [ivaPercentatge, setIvaPercentatge] = useState('21')
  const [nivells, setNivells] = useState<UpsertClubCampNivellInput[]>(() => [buildEmptyNivell(1)])
  const [entrenadors, setEntrenadors] = useState<UpsertClubCampEntrenadorInput[]>([])

  // Modal Estudi Econòmic (P&L)
  const [estudi, setEstudi] = useState<ClubTrainingCampEstudiResponse | null>(null)
  const [loadingEstudi, setLoadingEstudi] = useState(false)
  const [estudiTab, setEstudiTab] = useState<'inscrits' | 'factures' | 'compres' | 'liquidacio'>('inscrits')
  const [expandedInsId, setExpandedInsId] = useState<string | null>(null)
  const [facturantId, setFacturantId] = useState<string | null>(null)

  // Formulari nova compra vinculada al camp
  const [showNewCompra, setShowNewCompra] = useState(false)
  const [savingCompra, setSavingCompra] = useState(false)
  const [compraProveidorId, setCompraProveidorId] = useState('')
  const [compraNumFac, setCompraNumFac] = useState('')
  const [compraConcepte, setCompraConcepte] = useState('')
  const [compraImportAmbIva, setCompraImportAmbIva] = useState('')
  const [compraIva, setCompraIva] = useState('21')
  const [compraIrpf, setCompraIrpf] = useState('0')
  const [compraDataEmissio, setCompraDataEmissio] = useState(new Date().toISOString().slice(0, 10))
  const [compraEstatPagament, setCompraEstatPagament] = useState('pendent')

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [campsRes, artRes, uniRes, provRes, coachesRes] = await Promise.all([
        listClubCamps(),
        listFinArticles().catch(() => []),
        listFinUnitatsNegoci().catch(() => []),
        listFinProveidors().catch(() => []),
        getEntrenadorsList().catch(() => [])
      ])
      setCamps(campsRes || [])
      setArticles(artRes || [])
      setUnitats(uniRes || [])
      setProveidors(provRes || [])
      setCoachesCatalog(coachesRes || [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isEntrenador && !isAdmin) return
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return loadAll()
    })
    return () => {
      cancelled = true
    }
  }, [isEntrenador, isAdmin, loadAll])

  if (!isEntrenador && !isAdmin) {
    return <Navigate to="/club/camps" replace />
  }

  const openCreateModal = () => {
    const today = new Date().toISOString().slice(0, 10)
    const defaultUnit = unitats.find(u => u.codi === 'CAMP') || unitats[0]
    setEditingId(null)
    setTitol('')
    setDescripcio('')
    setEsport('Trail Running')
    setDataInici(today)
    setDataFi(today)
    setUbicacio('')
    setGoogleMapsUrl('')
    setLimitPlaces('')
    setEstat('oberta')
    setPortadaR2Key('')
    setPortadaUrl('')
    setArticleId('')
    setUnitatNegociId(defaultUnit?.id || '')
    setPreuFinal('0')
    setIvaPercentatge('21')
    setNivells([
      buildEmptyNivell(1),
      { ...buildEmptyNivell(2), nom: t('clubCampsManager.defaultLevelLong'), distancia_km: 28, desnivell_positiu: 1400 }
    ])
    setEntrenadors([])
    setEditorError('')
    setShowEditor(true)
  }

  const openEditModal = (c: ClubTrainingCamp) => {
    setEditingId(c.id)
    setTitol(c.titol)
    setDescripcio(c.descripcio || '')
    setEsport(c.esport || 'Trail Running')
    setDataInici(c.data_inici)
    setDataFi(c.data_fi)
    setUbicacio(c.ubicacio || '')
    setGoogleMapsUrl(c.google_maps_url || '')
    setLimitPlaces(c.limit_places ? String(c.limit_places) : '')
    setEstat(c.estat || 'oberta')
    setPortadaR2Key(c.portada_r2_key || '')
    setPortadaUrl(c.portada_url || '')
    setArticleId(c.article_id || '')
    setUnitatNegociId(c.unitat_negoci_id || '')
    setPreuFinal(String(getCampPvp(c) || 0))
    setIvaPercentatge(String(c.iva_percentatge ?? 21))
    setNivells(
      (c.nivells || []).length > 0
        ? c.nivells.map((n, idx) => ({
            id: n.id,
            nom: n.nom,
            descripcio: n.descripcio || '',
            color_hex: n.color_hex || '#6366f1',
            distancia_km: n.distancia_km,
            desnivell_positiu: n.desnivell_positiu,
            gpx_r2_key: n.gpx_r2_key || '',
            gpx_url: n.gpx_url || '',
            enllac_extern: n.enllac_extern || '',
            ordre: n.ordre || idx + 1
          }))
        : [buildEmptyNivell(1)]
    )
    setEntrenadors(
      (c.entrenadors || []).map(e => ({
        entrenador_id: e.entrenador_id,
        percentatge: e.percentatge
      }))
    )
    setEditorError('')
    setShowEditor(true)
  }

  const handleUploadPortada = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.files?.[0]
    e.target.value = ''
    if (!raw) return
    setUploadingPortada(true)
    try {
      const { file } = await compressPhotoClientSide(raw, 1600, 0.85)
      const res = await uploadClubGestioAssetR2(file, 'club/camps/portades')
      setPortadaR2Key(res.r2_key)
      setPortadaUrl(res.url)
    } catch (err: unknown) {
      setEditorError(getApiErrorMessage(err, t('clubCampsManager.coverUploadError')))
    } finally {
      setUploadingPortada(false)
    }
  }

  const handleUploadNivellGpx = async (idx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadingGpxIdx(idx)
    try {
      const res = await uploadClubGestioAssetR2(file, 'club/camps/gpx')
      setNivells(prev =>
        prev.map((n, i) => (i === idx ? { ...n, gpx_r2_key: res.r2_key, gpx_url: res.url } : n))
      )
    } catch (err: unknown) {
      setEditorError(getApiErrorMessage(err, t('clubCampsManager.gpxUploadError')))
    } finally {
      setUploadingGpxIdx(null)
    }
  }

  const totalCoachPct = entrenadors.reduce((acc, e) => acc + (Number(e.percentatge) || 0), 0)

  const handleSaveCamp = async (e: React.FormEvent) => {
    e.preventDefault()
    setEditorError('')
    if (totalCoachPct > 100.01) {
      setEditorError(t('clubCampsManager.coachPctLimitError'))
      return
    }
    const cleanNivells = nivells
      .filter(n => n.nom.trim())
      .map((n, idx) => ({
        ...n,
        nom: n.nom.trim(),
        distancia_km: Number(n.distancia_km) || 0,
        desnivell_positiu: Number(n.desnivell_positiu) || 0,
        ordre: idx + 1
      }))
    const cleanCoaches = entrenadors
      .filter(e => e.entrenador_id && Number(e.percentatge) > 0)
      .map(e => ({ entrenador_id: e.entrenador_id, percentatge: Number(e.percentatge) }))

    const ivaPctNum = Math.max(0, Number(ivaPercentatge) || 0)
    const { base: calcBase, pvp: calcPvp } = calcReverseVat(Number(preuFinal) || 0, ivaPctNum)

    const payload = {
      titol: titol.trim(),
      descripcio,
      esport,
      data_inici: dataInici,
      data_fi: dataFi,
      ubicacio: ubicacio.trim(),
      google_maps_url: googleMapsUrl.trim(),
      limit_places: limitPlaces.trim() ? Number(limitPlaces) : null,
      estat,
      portada_r2_key: portadaR2Key,
      portada_url: portadaUrl,
      article_id: articleId || null,
      unitat_negoci_id: unitatNegociId || null,
      preu_base: calcBase,
      preu_final: calcPvp,
      iva_percentatge: ivaPctNum,
      nivells: cleanNivells,
      entrenadors: cleanCoaches
    }

    setSaving(true)
    try {
      if (editingId) {
        await updateClubCamp(editingId, payload)
      } else {
        await createClubCamp(payload)
      }
      setShowEditor(false)
      await loadAll()
    } catch (err: unknown) {
      setEditorError(getApiErrorMessage(err, t('clubCampsManager.saveCampError')))
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteCamp = async (c: ClubTrainingCamp) => {
    if (!(await confirm({ message: t('clubCampsManager.confirmDeleteCamp', { title: c.titol }), variant: 'danger' }))) return
    try {
      await deleteClubCamp(c.id)
      await loadAll()
    } catch (err: unknown) {
      await showAlert(getApiErrorMessage(err, t('clubCampsManager.deleteCampError')))
    }
  }

  const openEstudiModal = async (campId: string) => {
    setLoadingEstudi(true)
    setEstudiTab('inscrits')
    setExpandedInsId(null)
    setShowNewCompra(false)
    try {
      const data = await getClubCampEstudi(campId)
      setEstudi(data)
    } catch (err: unknown) {
      await showAlert(getApiErrorMessage(err, t('clubCampsManager.loadStudyError')))
    } finally {
      setLoadingEstudi(false)
    }
  }

  const handleFacturarInscripcio = async (inscripcioId: string, emetreDirecte: boolean) => {
    if (!estudi) return
    setFacturantId(inscripcioId)
    try {
      await facturarClubCampInscripcio(estudi.camp.id, inscripcioId, { emetre_directe: emetreDirecte })
      const updated = await getClubCampEstudi(estudi.camp.id)
      setEstudi(updated)
    } catch (err: unknown) {
      await showAlert(getApiErrorMessage(err, t('clubCampsManager.invoiceError')))
    } finally {
      setFacturantId(null)
    }
  }

  const handleCreateCompra = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!estudi) return
    setSavingCompra(true)
    const ivaNum = Number(compraIva) || 0
    const irpfNum = Number(compraIrpf) || 0
    const { base, pvp } = calcReverseVat(Number(compraImportAmbIva) || 0, ivaNum, irpfNum)
    try {
      await createClubCampCompra(estudi.camp.id, {
        proveidor_id: compraProveidorId,
        num_factura_proveidor: compraNumFac.trim(),
        concepte: compraConcepte.trim(),
        base_imposable: base,
        import_amb_iva: pvp,
        iva_percentatge: ivaNum,
        irpf_percentatge: irpfNum,
        data_emissio: compraDataEmissio,
        estat_pagament: compraEstatPagament
      })
      setShowNewCompra(false)
      setCompraNumFac('')
      setCompraConcepte('')
      setCompraImportAmbIva('')
      const updated = await getClubCampEstudi(estudi.camp.id)
      setEstudi(updated)
    } catch (err: unknown) {
      await showAlert(getApiErrorMessage(err, t('clubCampsManager.saveExpenseError')))
    } finally {
      setSavingCompra(false)
    }
  }

  const handleUnlinkCompra = async (compraId: string) => {
    if (!estudi) return
    if (!(await confirm({ message: t('clubCampsManager.confirmUnlinkExpense'), variant: 'warning' }))) return
    try {
      await unlinkClubCampCompra(estudi.camp.id, compraId)
      const updated = await getClubCampEstudi(estudi.camp.id)
      setEstudi(updated)
    } catch (err: unknown) {
      await showAlert(getApiErrorMessage(err, t('clubCampsManager.unlinkExpenseError')))
    }
  }

  const handleCopyPublic = (c: ClubTrainingCamp) => {
    void navigator.clipboard.writeText(`${window.location.origin}/club/c/${c.public_token}`)
    setCopiedId(c.id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Capçalera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            to="/club/camps"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft className="w-4 h-4" /> {t('clubCampsManager.backToCamps')}
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black text-text-primary tracking-tight flex items-center gap-2">
            <Mountain className="w-7 h-7 text-indigo-600" />
            <span>{t('clubCampsManager.title')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary">
            {t('clubCampsManager.subtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-2 shadow-sm transition shrink-0"
        >
          <Plus className="w-4 h-4" /> {t('clubCampsManager.newCampBtn')}
        </button>
      </div>

      {/* Llistat */}
      {loading ? (
        <div className="glass-card p-12 flex items-center justify-center gap-3 text-text-muted">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
          <span className="text-sm font-bold">{t('clubCampsManager.loading')}</span>
        </div>
      ) : camps.length === 0 ? (
        <div className="glass-card p-12 text-center space-y-3">
          <Mountain className="w-10 h-10 text-text-muted mx-auto opacity-40" />
          <div className="text-base font-black text-text-primary">{t('clubCampsManager.emptyTitle')}</div>
          <p className="text-xs text-text-secondary">
            {t('clubCampsManager.emptySubtitle')}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {camps.map(c => (
            <div
              key={c.id}
              className="glass-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-border/80"
            >
              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                      c.estat === 'oberta'
                        ? 'bg-emerald-100 text-emerald-800'
                        : c.estat === 'realitzada'
                        ? 'bg-amber-100 text-amber-800'
                        : c.estat === 'tancada'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {formatCampEstatLabel(c.estat)}
                  </span>
                  <h2 className="text-base sm:text-lg font-black text-text-primary truncate">
                    {c.titol}
                  </h2>
                  {getCampPvp(c) > 0 && (
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-black">
                      {formatEur(getCampPvp(c))} {t('clubCampsManager.vatInclShort')}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-text-secondary font-semibold">
                  <span>
                    {c.data_inici} → {c.data_fi}
                  </span>
                  {c.ubicacio && <span>· {c.ubicacio}</span>}
                  <span className="inline-flex items-center gap-1 font-bold text-indigo-700">
                    <Users className="w-3.5 h-3.5" />{' '}
                    {t('clubCampsManager.statsRegistered', {
                      total: c.total_inscrits,
                      interns: c.inscrits_interns,
                      externs: c.inscrits_externs
                    })}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" /> {t('clubCampsManager.statsLevels', { count: c.nivells?.length || 0 })}
                  </span>
                  {c.article_nom && <span>{t('clubCampsManager.articlePrefix', { name: c.article_nom })}</span>}
                </div>

                {c.entrenadors && c.entrenadors.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {c.entrenadors.map(e => (
                      <span
                        key={e.id}
                        className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200 text-[11px] font-extrabold"
                      >
                        {e.entrenador_nom} ({e.percentatge}%)
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openEstudiModal(c.id)}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm transition"
                >
                  <BarChart3 className="w-3.5 h-3.5" /> {t('clubCampsManager.studyBtn')}
                </button>
                {c.form_id && (
                  <Link
                    to={`/forms/${c.form_id}/edit`}
                    className="px-3 py-2 rounded-xl border border-border bg-bg-surface hover:bg-bg-hover text-xs font-extrabold inline-flex items-center gap-1.5"
                    title={t('clubCampsManager.formTitle')}
                  >
                    <FileText className="w-3.5 h-3.5 text-indigo-600" /> {t('clubCampsManager.formBtn')}
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => handleCopyPublic(c)}
                  className="px-3 py-2 rounded-xl border border-border bg-bg-surface hover:bg-bg-hover text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  {copiedId === c.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>{t('clubCampsManager.linkBtn')}</span>
                </button>
                <Link
                  to={`/club/camps/${c.id}`}
                  className="px-3 py-2 rounded-xl border border-border bg-bg-surface hover:bg-bg-hover text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" /> {t('clubCampsManager.openBtn')}
                </Link>
                <button
                  type="button"
                  onClick={() => openEditModal(c)}
                  className="px-3 py-2 rounded-xl border border-border bg-bg-surface hover:bg-bg-hover text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <Pencil className="w-3.5 h-3.5" /> {t('clubCampsManager.editBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteCamp(c)}
                  className="p-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700"
                  title={t('clubCampsManager.deleteTitle')}
                  aria-label={t('clubCampsManager.deleteTitle')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ============================================================
          MODAL CREAR / EDITAR TRAINING CAMP
      ============================================================ */}
      {showEditor && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-3 sm:p-6">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden my-4">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-black text-text-primary">
                {editingId ? t('clubCampsManager.editorEditTitle') : t('clubCampsManager.editorNewTitle')}
              </h2>
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                aria-label={t('common.close')}
                className="p-2 rounded-xl hover:bg-bg-hover"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCamp} className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
              {editorError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                  {editorError}
                </div>
              )}

              {/* Dades Bàsiques */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-title" className="block text-xs font-black mb-1">{t('clubCampsManager.fieldTitle')}</label>
                  <input id="club-training-camps-manager-page-club-camps-manager-field-title"
                    type="text"
                    required
                    value={titol}
                    onChange={e => setTitol(e.target.value)}
                    placeholder={t('clubCampsManager.fieldTitlePlaceholder')}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-start-d" className="block text-xs font-black mb-1">{t('clubCampsManager.fieldStartDate')}</label>
                  <input id="club-training-camps-manager-page-club-camps-manager-field-start-d"
                    type="date"
                    required
                    value={dataInici}
                    onChange={e => setDataInici(e.target.value)}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-end-dat" className="block text-xs font-black mb-1">{t('clubCampsManager.fieldEndDate')}</label>
                  <input id="club-training-camps-manager-page-club-camps-manager-field-end-dat"
                    type="date"
                    required
                    value={dataFi}
                    onChange={e => setDataFi(e.target.value)}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-sport" className="block text-xs font-black mb-1">{t('clubCampsManager.fieldSport')}</label>
                  <input id="club-training-camps-manager-page-club-camps-manager-field-sport"
                    type="text"
                    value={esport}
                    onChange={e => setEsport(e.target.value)}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-status" className="block text-xs font-black mb-1">{t('clubCampsManager.fieldStatus')}</label>
                  <select id="club-training-camps-manager-page-club-camps-manager-field-status"
                    value={estat}
                    onChange={e => setEstat(e.target.value)}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs font-bold"
                  >
                    <option value="esborrany">{t('clubCampsManager.statusOptions.esborrany')}</option>
                    <option value="oberta">{t('clubCampsManager.statusOptions.oberta')}</option>
                    <option value="tancada">{t('clubCampsManager.statusOptions.tancada')}</option>
                    <option value="realitzada">{t('clubCampsManager.statusOptions.realitzada')}</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-locatio" className="block text-xs font-black mb-1">{t('clubCampsManager.fieldLocation')}</label>
                  <input id="club-training-camps-manager-page-club-camps-manager-field-locatio"
                    type="text"
                    value={ubicacio}
                    onChange={e => setUbicacio(e.target.value)}
                    placeholder={t('clubCampsManager.fieldLocationPlaceholder')}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-limit" className="block text-xs font-black mb-1">{t('clubCampsManager.fieldLimit')}</label>
                  <input id="club-training-camps-manager-page-club-camps-manager-field-limit"
                    type="number"
                    min="1"
                    value={limitPlaces}
                    onChange={e => setLimitPlaces(e.target.value)}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-maps-ur" className="block text-xs font-black mb-1">{t('clubCampsManager.fieldMapsUrl')}</label>
                  <input id="club-training-camps-manager-page-club-camps-manager-field-maps-ur"
                    type="text"
                    value={googleMapsUrl}
                    onChange={e => setGoogleMapsUrl(e.target.value)}
                    placeholder="https://maps.google.com/..."
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-descrip" className="block text-xs font-black mb-1">{t('clubCampsManager.fieldDescription')}</label>
                  <textarea id="club-training-camps-manager-page-club-camps-manager-field-descrip"
                    rows={4}
                    value={descripcio}
                    onChange={e => setDescripcio(e.target.value)}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                  />
                </div>

                <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
                  <label className="px-3.5 py-2 rounded-xl bg-bg-surface border border-border hover:bg-bg-hover text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer">
                    {uploadingPortada ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    <span>{portadaUrl ? t('clubCampsManager.changeCover') : t('clubCampsManager.uploadCover')}</span>
                    <input type="file" accept="image/*" onChange={handleUploadPortada} className="hidden" />
                  </label>
                  {portadaUrl && (
                    <img src={portadaUrl} alt={t('clubCampsManager.coverAlt')} className="h-12 w-20 object-cover rounded-lg border border-border" />
                  )}
                </div>
              </div>

              {/* Vinculació Econòmica & Article */}
              <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-indigo-700">
                  {t('clubCampsManager.billingSectionTitle')}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-article" className="block text-[11px] font-bold mb-1">{t('clubCampsManager.fieldArticle')}</label>
                    <select id="club-training-camps-manager-page-club-camps-manager-field-article"
                      value={articleId}
                      onChange={e => {
                        const val = e.target.value
                        setArticleId(val)
                        const found = articles.find(a => a.id === val)
                        if (found) {
                          const artPvp = getArticlePvp(found)
                          if (Number(preuFinal) === 0 && artPvp > 0) {
                            setPreuFinal(String(artPvp))
                            setIvaPercentatge(String(found.iva_percentatge ?? 21))
                          }
                          if (!unitatNegociId && found.unitat_negoci_id) {
                            setUnitatNegociId(found.unitat_negoci_id)
                          }
                        }
                      }}
                      className="w-full bg-white border border-border rounded-xl px-3 py-2 text-xs"
                    >
                      <option value="">{t('clubCampsManager.autoArticleOption')}</option>
                      {articles.map(a => (
                        <option key={a.id} value={a.id}>
                          {t('clubCampsManager.articleVatOption', { name: a.nom, price: getArticlePvp(a).toFixed(2) })}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-busines" className="block text-[11px] font-bold mb-1">{t('clubCampsManager.fieldBusinessUnit')}</label>
                    <select id="club-training-camps-manager-page-club-camps-manager-field-busines"
                      value={unitatNegociId}
                      onChange={e => setUnitatNegociId(e.target.value)}
                      className="w-full bg-white border border-border rounded-xl px-3 py-2 text-xs"
                    >
                      <option value="">{t('clubCampsManager.noBusinessUnit')}</option>
                      {unitats.map(u => (
                        <option key={u.id} value={u.id}>
                          {u.codi} — {u.nom}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-price" className="block text-[11px] font-bold text-emerald-800 mb-1">{t('clubCampsManager.fieldPrice')}</label>
                    <input id="club-training-camps-manager-page-club-camps-manager-field-price"
                      type="number"
                      step="0.01"
                      min="0"
                      value={preuFinal}
                      onChange={e => setPreuFinal(e.target.value)}
                      className="w-full bg-white border border-emerald-300 rounded-xl px-3 py-2 text-xs font-black text-emerald-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-vat-pct" className="block text-[11px] font-bold mb-1">{t('clubCampsManager.fieldVatPct')}</label>
                    <input id="club-training-camps-manager-page-club-camps-manager-field-vat-pct"
                      type="number"
                      step="0.5"
                      min="0"
                      value={ivaPercentatge}
                      onChange={e => setIvaPercentatge(e.target.value)}
                      className="w-full bg-white border border-border rounded-xl px-3 py-2 text-xs font-bold"
                    />
                  </div>
                </div>
                {(() => {
                  const { base, iva, pvp } = calcReverseVat(Number(preuFinal) || 0, Number(ivaPercentatge) || 0)
                  return (
                    <div className="px-3 py-2 rounded-xl bg-emerald-50/80 border border-emerald-200 text-[11px] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-slate-600">
                        {t('clubCampsManager.calcBaseLabel')} <strong className="text-slate-900">{formatEur(base)}</strong>
                      </span>
                      <span className="text-slate-600">
                        {t('clubCampsManager.calcVatLabel', { pct: Number(ivaPercentatge) || 0 })} <strong className="text-slate-900">{formatEur(iva)}</strong>
                      </span>
                      <span className="font-black text-emerald-800">
                        {t('clubCampsManager.calcFinalLabel', { price: formatEur(pvp) })}
                      </span>
                    </div>
                  )
                })()}
              </div>

              {/* Repartiment Entrenadors (%) */}
              <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                      <Percent className="w-3.5 h-3.5" /> {t('clubCampsManager.coachesSectionTitle')}
                    </h3>
                    <p className="text-[11px] text-text-secondary">
                      {t('clubCampsManager.coachesSectionHelp', { pct: totalCoachPct.toFixed(0) })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEntrenadors(prev => [
                        ...prev,
                        { entrenador_id: coachesCatalog[0]?.id || '', percentatge: Math.max(0, 100 - totalCoachPct) }
                      ])
                    }
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-black inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> {t('clubCampsManager.addCoachBtn')}
                  </button>
                </div>

                {entrenadors.length > 0 && (
                  <div className="space-y-2">
                    {entrenadors.map((en, idx) => (
                      <div key={idx} className="flex flex-wrap items-center gap-2">
                        <select
                          value={en.entrenador_id}
                          onChange={e =>
                            setEntrenadors(prev =>
                              prev.map((row, i) => (i === idx ? { ...row, entrenador_id: e.target.value } : row))
                            )
                          }
                          className="flex-1 min-w-[200px] bg-white border border-border rounded-xl px-3 py-2 text-xs font-bold"
                        >
                          <option value="">{t('clubCampsManager.selectCoach')}</option>
                          {coachesCatalog.map(co => (
                            <option key={co.id} value={co.id}>
                              {co.nom}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max="100"
                            value={en.percentatge}
                            onChange={e =>
                              setEntrenadors(prev =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, percentatge: Number(e.target.value) } : row
                                )
                              )
                            }
                            className="w-24 bg-white border border-border rounded-xl px-3 py-2 text-xs font-bold text-right"
                          />
                          <span className="text-xs font-black">%</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setEntrenadors(prev => prev.filter((_, i) => i !== idx))}
                          aria-label={t('common.delete')}
                          className="p-2 rounded-xl text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Nivells i Tracks GPX */}
              <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-black uppercase tracking-wider text-indigo-700">
                    {t('clubCampsManager.levelsSectionTitle', { count: nivells.length })}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setNivells(prev => [...prev, buildEmptyNivell(prev.length + 1)])}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-[11px] font-black inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> {t('clubCampsManager.addLevelBtn')}
                  </button>
                </div>

                <div className="space-y-3">
                  {nivells.map((n, idx) => (
                    <div key={idx} className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-black text-text-secondary">{t('clubCampsManager.levelNumber', { num: idx + 1 })}</span>
                        {nivells.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setNivells(prev => prev.filter((_, i) => i !== idx))}
                            className="text-xs font-bold text-rose-600 hover:underline"
                          >
                            {t('clubCampsManager.removeLevelBtn')}
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                        <input
                          type="text"
                          required
                          placeholder={t('clubCampsManager.levelNamePlaceholder')}
                          value={n.nom}
                          onChange={e =>
                            setNivells(prev => prev.map((r, i) => (i === idx ? { ...r, nom: e.target.value } : r)))
                          }
                          className="sm:col-span-2 bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs font-bold"
                        />
                        <input
                          type="number"
                          step="0.1"
                          placeholder={t('clubCampsManager.levelKmPlaceholder')}
                          value={n.distancia_km}
                          onChange={e =>
                            setNivells(prev =>
                              prev.map((r, i) => (i === idx ? { ...r, distancia_km: Number(e.target.value) } : r))
                            )
                          }
                          className="bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                        />
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            placeholder={t('clubCampsManager.levelGainPlaceholder')}
                            value={n.desnivell_positiu}
                            onChange={e =>
                              setNivells(prev =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, desnivell_positiu: Number(e.target.value) } : r
                                )
                              )
                            }
                            className="flex-1 bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                          />
                          <input
                            type="color"
                            value={n.color_hex || '#6366f1'}
                            onChange={e =>
                              setNivells(prev =>
                                prev.map((r, i) => (i === idx ? { ...r, color_hex: e.target.value } : r))
                              )
                            }
                            className="w-9 h-9 rounded-lg cursor-pointer border border-border bg-bg-surface p-0.5"
                          />
                        </div>
                        <input
                          type="text"
                          placeholder={t('clubCampsManager.levelDescPlaceholder')}
                          value={n.descripcio}
                          onChange={e =>
                            setNivells(prev =>
                              prev.map((r, i) => (i === idx ? { ...r, descripcio: e.target.value } : r))
                            )
                          }
                          className="sm:col-span-2 bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                        />
                        <div className="sm:col-span-2 flex items-center gap-2">
                          <label className="px-3 py-2 rounded-xl border border-border bg-bg-surface hover:bg-bg-hover text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                            {uploadingGpxIdx === idx ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>{n.gpx_url || n.gpx_r2_key ? t('clubCampsManager.gpxUploaded') : t('clubCampsManager.uploadGpx')}</span>
                            <input
                              type="file"
                              accept=".gpx,application/gpx+xml"
                              onChange={e => handleUploadNivellGpx(idx, e)}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowEditor(false)}
                  className="px-4 py-2.5 rounded-xl border border-border text-xs font-bold"
                >
                  {t('clubCampsManager.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-2"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingId ? t('clubCampsManager.saveChanges') : t('clubCampsManager.createCampBtn')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================
          MODAL ESTUDI ECONÒMIC (P&L) & FACTURACIÓ DEL CAMP
      ============================================================ */}
      {(loadingEstudi || estudi) && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-3 sm:p-6">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-6xl shadow-2xl overflow-hidden my-4">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black text-text-primary flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-indigo-600" />
                  <span>{t('clubCampsManager.studyModalTitle', { title: estudi?.camp.titol || t('clubCampsManager.loadingShort') })}</span>
                </h2>
                {estudi && (
                  <p className="text-xs text-text-secondary">
                    {t('clubCampsManager.studyModalMeta', {
                      start: estudi.camp.data_inici,
                      end: estudi.camp.data_fi,
                      pvp: formatEur(getCampPvp(estudi.camp)),
                      base: formatEur(estudi.camp.preu_base)
                    })}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setEstudi(null)}
                aria-label={t('common.close')}
                className="p-2 rounded-xl hover:bg-bg-hover"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingEstudi || !estudi ? (
              <div className="p-16 flex items-center justify-center gap-3 text-text-muted">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                <span className="text-sm font-bold">{t('clubCampsManager.studyLoading')}</span>
              </div>
            ) : (
              <div className="p-6 space-y-6 max-h-[84vh] overflow-y-auto">
                {/* KPI Cards */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <div className="glass-card p-3.5 border border-border/80">
                    <div className="text-[11px] font-bold text-text-muted uppercase">{t('clubCampsManager.kpiRegistered')}</div>
                    <div className="text-xl font-black text-text-primary mt-0.5">
                      {estudi.resum.total_inscrits}
                    </div>
                    <div className="text-[11px] text-text-secondary">
                      {t('clubCampsManager.kpiRegisteredSub', {
                        interns: estudi.resum.inscrits_interns,
                        externs: estudi.resum.inscrits_externs
                      })}
                    </div>
                  </div>
                  <div className="glass-card p-3.5 border border-border/80">
                    <div className="text-[11px] font-bold text-text-muted uppercase">{t('clubCampsManager.kpiSold')}</div>
                    <div className="text-xl font-black text-indigo-600 mt-0.5">
                      {formatEur(estudi.resum.total_vendes_base)}
                    </div>
                    <div className="text-[11px] text-text-secondary">
                      {t('clubCampsManager.kpiSoldSub', {
                        count: estudi.resum.inscrits_facturats,
                        total: formatEur(estudi.resum.total_vendes_total)
                      })}
                    </div>
                  </div>
                  <div className="glass-card p-3.5 border border-border/80">
                    <div className="text-[11px] font-bold text-text-muted uppercase">{t('clubCampsManager.kpiCollected')}</div>
                    <div className="text-xl font-black text-emerald-600 mt-0.5">
                      {formatEur(estudi.resum.total_cobrat_base)}
                    </div>
                    <div className="text-[11px] text-text-secondary">
                      {t('clubCampsManager.kpiCollectedSub', { amount: formatEur(estudi.resum.total_pendent_cobrar_total) })}
                    </div>
                  </div>
                  <div className="glass-card p-3.5 border border-border/80">
                    <div className="text-[11px] font-bold text-text-muted uppercase">{t('clubCampsManager.kpiExpenses')}</div>
                    <div className="text-xl font-black text-rose-600 mt-0.5">
                      {formatEur(estudi.resum.total_compres_base)}
                    </div>
                    <div className="text-[11px] text-text-secondary">
                      {t('clubCampsManager.kpiExpensesSub', { total: formatEur(estudi.resum.total_compres_total) })}
                    </div>
                  </div>
                  <div className="glass-card p-3.5 border border-indigo-300 bg-indigo-50/40">
                    <div className="text-[11px] font-bold text-indigo-800 uppercase">{t('clubCampsManager.kpiNetProfit')}</div>
                    <div className="text-xl font-black text-indigo-900 mt-0.5">
                      {formatEur(estudi.resum.benefici_net_base)}
                    </div>
                    <div className="text-[11px] text-indigo-700 font-bold">
                      {t('clubCampsManager.kpiNetProfitSub', { amount: formatEur(estudi.resum.benefici_net_cobrat_base) })}
                    </div>
                  </div>
                </div>

                {/* Sub-tabs */}
                <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
                  {(
                    [
                      { id: 'inscrits', label: t('clubCampsManager.tabRegistered', { count: estudi.inscrits.length }), icon: Users },
                      { id: 'factures', label: t('clubCampsManager.tabInvoices', { count: estudi.factures.length }), icon: Receipt },
                      { id: 'compres', label: t('clubCampsManager.tabExpenses', { count: estudi.compres.length }), icon: ShoppingCart },
                      { id: 'liquidacio', label: t('clubCampsManager.tabSettlement', { count: estudi.entrenadors.length }), icon: Percent }
                    ] as const
                  ).map(tab => {
                    const Icon = tab.icon
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setEstudiTab(tab.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition ${
                          estudiTab === tab.id
                            ? 'bg-slate-900 text-white'
                            : 'bg-bg-surface border border-border text-text-secondary hover:bg-bg-hover'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" /> {tab.label}
                      </button>
                    )
                  })}
                </div>

                {/* TAB INSCRITS */}
                {estudiTab === 'inscrits' && (
                  <div className="space-y-2.5">
                    {estudi.inscrits.length === 0 ? (
                      <p className="text-xs text-text-muted py-6 text-center">{t('clubCampsManager.noActiveRegistered')}</p>
                    ) : (
                      estudi.inscrits.map(ins => {
                        const isExpanded = expandedInsId === ins.inscripcio_id
                        return (
                          <div key={ins.inscripcio_id} className="rounded-2xl border border-border bg-bg-surface p-3.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-black text-text-primary">{ins.nom_complet}</span>
                                  <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                      ins.tipus === 'intern'
                                        ? 'bg-indigo-100 text-indigo-700'
                                        : 'bg-amber-100 text-amber-800'
                                    }`}
                                  >
                                    {ins.tipus === 'intern' ? t('clubCampsManager.badgeTrainee') : t('clubCampsManager.badgeExtern')}
                                  </span>
                                  {ins.nivell_nom && (
                                    <span className="px-2 py-0.5 rounded bg-slate-50 border border-border text-[10px] font-bold">
                                      {ins.nivell_nom}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-text-secondary">
                                  {ins.email} {ins.telefon ? `· ${ins.telefon}` : ''} {ins.poblacio ? `· ${ins.poblacio}` : ''}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setExpandedInsId(isExpanded ? null : ins.inscripcio_id)}
                                  className="px-2.5 py-1.5 rounded-lg border border-border text-[11px] font-bold inline-flex items-center gap-1 hover:bg-bg-hover"
                                >
                                  <FileText className="w-3.5 h-3.5 text-indigo-600" />
                                  <span>{t('clubCampsManager.medicalSheetBtn', { count: ins.respostes?.length || 0 })}</span>
                                  {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                </button>

                                {ins.factura_id ? (
                                  <span
                                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black inline-flex items-center gap-1 ${
                                      ins.estat_cobrament === 'pagada' || ins.estat_cobrament === 'cobrada'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-amber-100 text-amber-800'
                                    }`}
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    {ins.numero_factura || t('clubCampsManager.invoiceFallback')} · {formatEur(ins.import_total)} ({formatInvoiceStatus(ins.estat_cobrament)})
                                  </span>
                                ) : (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={facturantId === ins.inscripcio_id}
                                      onClick={() => handleFacturarInscripcio(ins.inscripcio_id, false)}
                                      className="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[11px] font-extrabold"
                                    >
                                      {t('clubCampsManager.draftInvoiceBtn')}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={facturantId === ins.inscripcio_id}
                                      onClick={() => handleFacturarInscripcio(ins.inscripcio_id, true)}
                                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black"
                                    >
                                      {facturantId === ins.inscripcio_id ? t('clubCampsManager.invoicing') : t('clubCampsManager.issueInvoiceBtn')}
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>

                            {isExpanded && (
                              <div className="mt-2 pt-2.5 border-t border-border/70 grid grid-cols-1 md:grid-cols-2 gap-2">
                                {ins.respostes && ins.respostes.length > 0 ? (
                                  ins.respostes.map(ans => (
                                    <div key={ans.question_id} className="p-2.5 rounded-xl bg-slate-50 border border-border/60">
                                      <div className="text-[10px] font-bold text-text-muted">{ans.pregunta}</div>
                                      <div className="text-xs font-black text-text-primary mt-0.5">{ans.valor || '—'}</div>
                                    </div>
                                  ))
                                ) : (
                                  <p className="text-xs text-text-muted">{t('clubCampsManager.noAnswers')}</p>
                                )}
                              </div>
                            )}
                          </div>
                        )
                      })
                    )}
                  </div>
                )}

                {/* TAB FACTURES VENDA */}
                {estudiTab === 'factures' && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-border text-[11px] uppercase text-text-muted">
                          <th className="py-2 pr-3">{t('clubCampsManager.colNumber')}</th>
                          <th className="py-2 pr-3">{t('clubCampsManager.colClient')}</th>
                          <th className="py-2 pr-3">{t('clubCampsManager.colConcept')}</th>
                          <th className="py-2 pr-3 text-right">{t('clubCampsManager.colBase')}</th>
                          <th className="py-2 pr-3 text-right">{t('clubCampsManager.colTotal')}</th>
                          <th className="py-2 pr-3 text-right">{t('clubCampsManager.colCollected')}</th>
                          <th className="py-2">{t('clubCampsManager.colStatus')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {estudi.factures.map(f => (
                          <tr key={f.id} className="border-b border-border/60">
                            <td className="py-2.5 pr-3 font-black">{f.numero_complet || t('clubCampsManager.draftParen')}</td>
                            <td className="py-2.5 pr-3 font-bold">{f.client_nom}</td>
                            <td className="py-2.5 pr-3 text-text-secondary">{f.concepte}</td>
                            <td className="py-2.5 pr-3 text-right">{formatEur(f.base_imposable)}</td>
                            <td className="py-2.5 pr-3 text-right font-bold">{formatEur(f.total_factura)}</td>
                            <td className="py-2.5 pr-3 text-right text-emerald-700 font-bold">{formatEur(f.import_cobrat)}</td>
                            <td className="py-2.5 font-bold uppercase text-[10px]">
                              {formatInvoiceStatus(f.estat_document)} / {formatInvoiceStatus(f.estat_cobrament)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* TAB COMPRES / DESPESES */}
                {estudiTab === 'compres' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-black text-text-primary">{t('clubCampsManager.expensesHeading')}</h3>
                      <button
                        type="button"
                        onClick={() => setShowNewCompra(v => !v)}
                        className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" /> {t('clubCampsManager.newExpenseBtn')}
                      </button>
                    </div>

                    {showNewCompra && (
                      <form onSubmit={handleCreateCompra} className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-supplie" className="block text-[11px] font-bold mb-1">{t('clubCampsManager.fieldSupplier')}</label>
                          <select id="club-training-camps-manager-page-club-camps-manager-field-supplie"
                            required
                            value={compraProveidorId}
                            onChange={e => setCompraProveidorId(e.target.value)}
                            className="w-full bg-white border border-border rounded-xl px-3 py-2 text-xs"
                          >
                            <option value="">{t('clubCampsManager.selectSupplier')}</option>
                            {proveidors.map(p => (
                              <option key={p.id} value={p.id}>
                                {p.nom_fiscal}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-supplie-2" className="block text-[11px] font-bold mb-1">{t('clubCampsManager.fieldSupplierInvNum')}</label>
                          <input id="club-training-camps-manager-page-club-camps-manager-field-supplie-2"
                            type="text"
                            required
                            value={compraNumFac}
                            onChange={e => setCompraNumFac(e.target.value)}
                            className="w-full bg-white border border-border rounded-xl px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-concept" className="block text-[11px] font-bold mb-1">{t('clubCampsManager.fieldConcept')}</label>
                          <input id="club-training-camps-manager-page-club-camps-manager-field-concept"
                            type="text"
                            required
                            value={compraConcepte}
                            onChange={e => setCompraConcepte(e.target.value)}
                            placeholder={t('clubCampsManager.fieldConceptPlaceholder')}
                            className="w-full bg-white border border-border rounded-xl px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label htmlFor="club-training-camps-manager-page-club-camps-manager-field-amount-" className="block text-[11px] font-bold text-rose-800 mb-1">{t('clubCampsManager.fieldAmountVat')}</label>
                          <input id="club-training-camps-manager-page-club-camps-manager-field-amount-"
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={compraImportAmbIva}
                            onChange={e => setCompraImportAmbIva(e.target.value)}
                            className="w-full bg-white border border-rose-300 rounded-xl px-3 py-2 text-xs font-black text-rose-900"
                          />
                        </div>
                        <div>
                          <span className="block text-[11px] font-bold mb-1">{t('clubCampsManager.fieldVatIrpf')}</span>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              step="0.5"
                              value={compraIva}
                              onChange={e => setCompraIva(e.target.value)}
                              className="w-1/2 bg-white border border-border rounded-xl px-3 py-2 text-xs"
                            />
                            <input
                              type="number"
                              step="0.5"
                              value={compraIrpf}
                              onChange={e => setCompraIrpf(e.target.value)}
                              className="w-1/2 bg-white border border-border rounded-xl px-3 py-2 text-xs"
                            />
                          </div>
                        </div>
                        <div>
                          <span className="block text-[11px] font-bold mb-1">{t('clubCampsManager.fieldDatePaymentStatus')}</span>
                          <div className="flex gap-2">
                            <input
                              type="date"
                              required
                              value={compraDataEmissio}
                              onChange={e => setCompraDataEmissio(e.target.value)}
                              className="w-1/2 bg-white border border-border rounded-xl px-2 py-2 text-xs"
                            />
                            <select
                              value={compraEstatPagament}
                              onChange={e => setCompraEstatPagament(e.target.value)}
                              className="w-1/2 bg-white border border-border rounded-xl px-2 py-2 text-xs font-bold"
                            >
                              <option value="pendent">{t('clubCampsManager.paymentPending')}</option>
                              <option value="pagada">{t('clubCampsManager.paymentPaid')}</option>
                            </select>
                          </div>
                        </div>
                        {Number(compraImportAmbIva) > 0 && (() => {
                          const { base, iva, irpf, total } = calcReverseVat(
                            Number(compraImportAmbIva) || 0,
                            Number(compraIva) || 0,
                            Number(compraIrpf) || 0
                          )
                          return (
                            <div className="sm:col-span-3 px-3 py-2 rounded-xl bg-rose-50/80 border border-rose-200 text-[11px] flex flex-wrap items-center justify-between gap-2">
                              <span>{t('clubCampsManager.baseShort')} <strong>{formatEur(base)}</strong></span>
                              <span>{t('clubCampsManager.vatShort')} <strong>{formatEur(iva)}</strong></span>
                              {irpf > 0 && <span>{t('clubCampsManager.irpfShort')} <strong>-{formatEur(irpf)}</strong></span>}
                              <span className="font-black text-rose-800">{t('clubCampsManager.totalToPay', { total: formatEur(total) })}</span>
                            </div>
                          )
                        })()}
                        <div className="sm:col-span-3 flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowNewCompra(false)}
                            className="px-3 py-2 rounded-xl border border-border text-xs font-bold"
                          >
                            {t('clubCampsManager.cancel')}
                          </button>
                          <button
                            type="submit"
                            disabled={savingCompra}
                            className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-black"
                          >
                            {savingCompra ? t('clubCampsManager.saving') : t('clubCampsManager.saveLinkedExpense')}
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-border text-[11px] uppercase text-text-muted">
                            <th className="py-2 pr-3">{t('clubCampsManager.colInvoice')}</th>
                            <th className="py-2 pr-3">{t('clubCampsManager.colSupplier')}</th>
                            <th className="py-2 pr-3">{t('clubCampsManager.colConcept')}</th>
                            <th className="py-2 pr-3 text-right">{t('clubCampsManager.colBase')}</th>
                            <th className="py-2 pr-3 text-right">{t('clubCampsManager.colTotal')}</th>
                            <th className="py-2 pr-3">{t('clubCampsManager.colStatus')}</th>
                            <th className="py-2 text-right">{t('clubCampsManager.colActions')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {estudi.compres.map(cp => (
                            <tr key={cp.id} className="border-b border-border/60">
                              <td className="py-2.5 pr-3 font-black">{cp.num_factura_proveidor}</td>
                              <td className="py-2.5 pr-3 font-bold">{cp.proveidor_nom}</td>
                              <td className="py-2.5 pr-3 text-text-secondary">{cp.concepte}</td>
                              <td className="py-2.5 pr-3 text-right">{formatEur(cp.base_imposable)}</td>
                              <td className="py-2.5 pr-3 text-right font-bold">{formatEur(cp.total_pagar)}</td>
                              <td className="py-2.5 pr-3 font-bold uppercase text-[10px]">{formatInvoiceStatus(cp.estat_pagament)}</td>
                              <td className="py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleUnlinkCompra(cp.id)}
                                  className="text-rose-600 font-bold hover:underline"
                                >
                                  {t('clubCampsManager.unlinkBtn')}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* TAB LIQUIDACIÓ ENTRENADORS */}
                {estudiTab === 'liquidacio' && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-border text-[11px] uppercase text-text-muted">
                          <th className="py-2 pr-3">{t('clubCampsManager.colCoach')}</th>
                          <th className="py-2 pr-3 text-right">{t('clubCampsManager.colCampPct')}</th>
                          <th className="py-2 pr-3 text-right">{t('clubCampsManager.colSalesBase')}</th>
                          <th className="py-2 pr-3 text-right">{t('clubCampsManager.colCollectedBase')}</th>
                          <th className="py-2 pr-3 text-right">{t('clubCampsManager.colExpensesBase')}</th>
                          <th className="py-2 pr-3 text-right">{t('clubCampsManager.colSettlementSold')}</th>
                          <th className="py-2 text-right">{t('clubCampsManager.colSettlementCollected')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {estudi.entrenadors.map(row => (
                          <tr key={row.entrenador_id} className="border-b border-border/60">
                            <td className="py-3 pr-3 font-black">{row.entrenador_nom}</td>
                            <td className="py-3 pr-3 text-right font-bold">{row.percentatge}%</td>
                            <td className="py-3 pr-3 text-right">{formatEur(row.vendes_base)}</td>
                            <td className="py-3 pr-3 text-right text-emerald-700 font-bold">{formatEur(row.cobrat_base)}</td>
                            <td className="py-3 pr-3 text-right text-rose-600">{formatEur(row.compres_base)}</td>
                            <td className="py-3 pr-3 text-right font-black text-indigo-700">
                              {formatEur(row.liquidacio_venut)}
                            </td>
                            <td className="py-3 text-right font-black text-emerald-700">
                              {formatEur(row.liquidacio_cobrat)}
                            </td>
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
    </div>
  )
}
