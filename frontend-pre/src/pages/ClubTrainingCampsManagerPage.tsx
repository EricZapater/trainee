import React, { useState, useEffect, useCallback } from 'react'
import { Link, Navigate } from 'react-router-dom'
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

const EMPTY_NIVELL = (ordre = 1): UpsertClubCampNivellInput => ({
  nom: ordre === 1 ? 'Nivell Iniciació / Curta' : `Nivell ${ordre}`,
  descripcio: '',
  color_hex: ordre === 1 ? '#10b981' : ordre === 2 ? '#6366f1' : '#ea580c',
  distancia_km: 15,
  desnivell_positiu: 600,
  gpx_r2_key: '',
  gpx_url: '',
  enllac_extern: '',
  ordre
})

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

const formatCampEstatLabel = (estat: string) => {
  switch (estat) {
    case 'oberta':
    case 'obert':
      return 'Obert'
    case 'tancada':
    case 'tancat':
    case 'ple':
      return 'Tancat / Ple'
    case 'realitzada':
    case 'realitzat':
      return 'Realitzat'
    case 'esborrany':
      return 'Esborrany'
    default:
      return estat
  }
}

export const ClubTrainingCampsManagerPage: React.FC = () => {
  const { isEntrenador, isAdmin } = useAuth()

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
  const [nivells, setNivells] = useState<UpsertClubCampNivellInput[]>([EMPTY_NIVELL(1)])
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
    if (isEntrenador || isAdmin) {
      void loadAll()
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
    setNivells([EMPTY_NIVELL(1), { ...EMPTY_NIVELL(2), nom: 'Nivell Mitjà / Llarg', distancia_km: 28, desnivell_positiu: 1400 }])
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
        : [EMPTY_NIVELL(1)]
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
    } catch (err: any) {
      setEditorError(err.response?.data?.error || 'Error pujant la imatge de portada.')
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
    } catch (err: any) {
      setEditorError(err.response?.data?.error || 'Error pujant el fitxer GPX.')
    } finally {
      setUploadingGpxIdx(null)
    }
  }

  const totalCoachPct = entrenadors.reduce((acc, e) => acc + (Number(e.percentatge) || 0), 0)

  const handleSaveCamp = async (e: React.FormEvent) => {
    e.preventDefault()
    setEditorError('')
    if (totalCoachPct > 100.01) {
      setEditorError('La suma de percentatges dels entrenadors no pot superar el 100%.')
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
    } catch (err: any) {
      setEditorError(err.response?.data?.error || 'No s’ha pogut desar el Training Camp.')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteCamp = async (c: ClubTrainingCamp) => {
    if (!window.confirm(`Vols eliminar el Training Camp "${c.titol}" i el seu àlbum?`)) return
    try {
      await deleteClubCamp(c.id)
      await loadAll()
    } catch (err: any) {
      alert(err.response?.data?.error || 'Error eliminant el Training Camp.')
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
    } catch (err: any) {
      alert(err.response?.data?.error || 'No s’ha pogut carregar l’estudi econòmic.')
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
    } catch (err: any) {
      alert(err.response?.data?.error || 'Error generant la factura.')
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
    } catch (err: any) {
      alert(err.response?.data?.error || 'Error desant la compra.')
    } finally {
      setSavingCompra(false)
    }
  }

  const handleUnlinkCompra = async (compraId: string) => {
    if (!estudi) return
    if (!window.confirm('Vols desvincular aquesta compra del Training Camp? (La factura continuarà existint a Finances)')) return
    try {
      await unlinkClubCampCompra(estudi.camp.id, compraId)
      const updated = await getClubCampEstudi(estudi.camp.id)
      setEstudi(updated)
    } catch (err: any) {
      alert(err.response?.data?.error || 'Error desvinculant la compra.')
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
            <ArrowLeft className="w-4 h-4" /> Veure Training Camps del Club
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black text-text-primary tracking-tight flex items-center gap-2">
            <Mountain className="w-7 h-7 text-indigo-600" />
            <span>Gestió de Training Camps i Estudis Econòmics</span>
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary">
            Configura camps com a projectes complets: nivells amb GPX, formulari mèdic automàtic, article de venda, facturació, compres i liquidació per percentatges d’entrenadors.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-2 shadow-sm transition shrink-0"
        >
          <Plus className="w-4 h-4" /> Nou Training Camp
        </button>
      </div>

      {/* Llistat */}
      {loading ? (
        <div className="glass-card p-12 flex items-center justify-center gap-3 text-text-muted">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
          <span className="text-sm font-bold">Carregant training camps...</span>
        </div>
      ) : camps.length === 0 ? (
        <div className="glass-card p-12 text-center space-y-3">
          <Mountain className="w-10 h-10 text-text-muted mx-auto opacity-40" />
          <div className="text-base font-black text-text-primary">Encara no hi ha cap Training Camp creat</div>
          <p className="text-xs text-text-secondary">
            Crea el primer training camp per generar automàticament el formulari mèdic i vincular vendes, despeses i liquidacions.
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
                      {formatEur(getCampPvp(c))} (IVA incl.)
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-text-secondary font-semibold">
                  <span>
                    {c.data_inici} → {c.data_fi}
                  </span>
                  {c.ubicacio && <span>· {c.ubicacio}</span>}
                  <span className="inline-flex items-center gap-1 font-bold text-indigo-700">
                    <Users className="w-3.5 h-3.5" /> {c.total_inscrits} inscrits ({c.inscrits_interns}T / {c.inscrits_externs}E)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" /> {c.nivells?.length || 0} nivells
                  </span>
                  {c.article_nom && <span>· Art: {c.article_nom}</span>}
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
                  <BarChart3 className="w-3.5 h-3.5" /> Estudi i Facturació
                </button>
                {c.form_id && (
                  <Link
                    to={`/forms/${c.form_id}/edit`}
                    className="px-3 py-2 rounded-xl border border-border bg-bg-surface hover:bg-bg-hover text-xs font-extrabold inline-flex items-center gap-1.5"
                    title="Editar formulari mèdic i d'autoritzacions associat"
                  >
                    <FileText className="w-3.5 h-3.5 text-indigo-600" /> Formulari
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => handleCopyPublic(c)}
                  className="px-3 py-2 rounded-xl border border-border bg-bg-surface hover:bg-bg-hover text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  {copiedId === c.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>Enllaç</span>
                </button>
                <Link
                  to={`/club/camps/${c.id}`}
                  className="px-3 py-2 rounded-xl border border-border bg-bg-surface hover:bg-bg-hover text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" /> Obrir
                </Link>
                <button
                  type="button"
                  onClick={() => openEditModal(c)}
                  className="px-3 py-2 rounded-xl border border-border bg-bg-surface hover:bg-bg-hover text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <Pencil className="w-3.5 h-3.5" /> Editar
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteCamp(c)}
                  className="p-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700"
                  title="Eliminar Training Camp"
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
                {editingId ? 'Editar Training Camp' : 'Nou Training Camp (amb formulari mèdic automàtic)'}
              </h2>
              <button
                type="button"
                onClick={() => setShowEditor(false)}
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
                  <label className="block text-xs font-black mb-1">Títol del Training Camp *</label>
                  <input
                    type="text"
                    required
                    value={titol}
                    onChange={e => setTitol(e.target.value)}
                    placeholder="Ex: Training Camp Pirineus Setmana Santa 2026"
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black mb-1">Data inici *</label>
                  <input
                    type="date"
                    required
                    value={dataInici}
                    onChange={e => setDataInici(e.target.value)}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black mb-1">Data fi *</label>
                  <input
                    type="date"
                    required
                    value={dataFi}
                    onChange={e => setDataFi(e.target.value)}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black mb-1">Esport</label>
                  <input
                    type="text"
                    value={esport}
                    onChange={e => setEsport(e.target.value)}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black mb-1">Estat *</label>
                  <select
                    value={estat}
                    onChange={e => setEstat(e.target.value)}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs font-bold"
                  >
                    <option value="esborrany">Esborrany (no visible per trainees)</option>
                    <option value="oberta">Obert (inscripcions actives)</option>
                    <option value="tancada">Tancat / Ple (inscripcions tancades)</option>
                    <option value="realitzada">Realitzat (àlbum històric)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-black mb-1">Ubicació</label>
                  <input
                    type="text"
                    value={ubicacio}
                    onChange={e => setUbicacio(e.target.value)}
                    placeholder="Ex: Camprodon / Vall de Núria"
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black mb-1">Límit de places (buit = il·limitat)</label>
                  <input
                    type="number"
                    min="1"
                    value={limitPlaces}
                    onChange={e => setLimitPlaces(e.target.value)}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-black mb-1">Enllaç Google Maps</label>
                  <input
                    type="text"
                    value={googleMapsUrl}
                    onChange={e => setGoogleMapsUrl(e.target.value)}
                    placeholder="https://maps.google.com/..."
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-black mb-1">Descripció i programa (suporta Markdown)</label>
                  <textarea
                    rows={4}
                    value={descripcio}
                    onChange={e => setDescripcio(e.target.value)}
                    className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                  />
                </div>

                <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
                  <label className="px-3.5 py-2 rounded-xl bg-bg-surface border border-border hover:bg-bg-hover text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer">
                    {uploadingPortada ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    <span>{portadaUrl ? 'Canviar imatge portada' : 'Pujar imatge de portada'}</span>
                    <input type="file" accept="image/*" onChange={handleUploadPortada} className="hidden" />
                  </label>
                  {portadaUrl && (
                    <img src={portadaUrl} alt="Portada" className="h-12 w-20 object-cover rounded-lg border border-border" />
                  )}
                </div>
              </div>

              {/* Vinculació Econòmica & Article */}
              <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-indigo-700">
                  Facturació i Unitat de Negoci (Preus IVA inclòs)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold mb-1">Article de venda (opcional)</label>
                    <select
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
                      <option value="">Creació automàtica d'article per camp</option>
                      {articles.map(a => (
                        <option key={a.id} value={a.id}>
                          {a.nom} ({getArticlePvp(a).toFixed(2)} € IVA incl.)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold mb-1">Unitat de Negoci</label>
                    <select
                      value={unitatNegociId}
                      onChange={e => setUnitatNegociId(e.target.value)}
                      className="w-full bg-white border border-border rounded-xl px-3 py-2 text-xs"
                    >
                      <option value="">Sense unitat específica</option>
                      {unitats.map(u => (
                        <option key={u.id} value={u.id}>
                          {u.codi} — {u.nom}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-emerald-800 mb-1">Preu inscripció (€ IVA inclòs)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={preuFinal}
                      onChange={e => setPreuFinal(e.target.value)}
                      className="w-full bg-white border border-emerald-300 rounded-xl px-3 py-2 text-xs font-black text-emerald-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold mb-1">IVA aplicat (%)</label>
                    <input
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
                        Base imposable calculada: <strong className="text-slate-900">{formatEur(base)}</strong>
                      </span>
                      <span className="text-slate-600">
                        IVA ({Number(ivaPercentatge) || 0}%): <strong className="text-slate-900">{formatEur(iva)}</strong>
                      </span>
                      <span className="font-black text-emerald-800">
                        PVP final: {formatEur(pvp)}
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
                      <Percent className="w-3.5 h-3.5" /> Entrenadors i Percentatge de Liquidació
                    </h3>
                    <p className="text-[11px] text-text-secondary">
                      Ex: 60% i 40% sobre el benefici (vendes - compres) a la Liquidació d’Entrenadors. Suma actual: {totalCoachPct.toFixed(0)}%.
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
                    <Plus className="w-3.5 h-3.5" /> Afegir entrenador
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
                          <option value="">Selecciona entrenador...</option>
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
                    Nivells i Recorreguts GPX ({nivells.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setNivells(prev => [...prev, EMPTY_NIVELL(prev.length + 1)])}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-[11px] font-black inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Afegir nivell
                  </button>
                </div>

                <div className="space-y-3">
                  {nivells.map((n, idx) => (
                    <div key={idx} className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-black text-text-secondary">Nivell #{idx + 1}</span>
                        {nivells.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setNivells(prev => prev.filter((_, i) => i !== idx))}
                            className="text-xs font-bold text-rose-600 hover:underline"
                          >
                            Treure nivell
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                        <input
                          type="text"
                          required
                          placeholder="Nom del nivell"
                          value={n.nom}
                          onChange={e =>
                            setNivells(prev => prev.map((r, i) => (i === idx ? { ...r, nom: e.target.value } : r)))
                          }
                          className="sm:col-span-2 bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs font-bold"
                        />
                        <input
                          type="number"
                          step="0.1"
                          placeholder="Km"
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
                            placeholder="+m"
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
                          placeholder="Descripció breu del nivell..."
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
                            <span>{n.gpx_url || n.gpx_r2_key ? 'GPX carregat ✓ (canviar)' : 'Pujar .GPX'}</span>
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
                  Cancel·lar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-2"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingId ? 'Desar canvis' : 'Crear Training Camp'}</span>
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
                  <span>Estudi Econòmic: {estudi?.camp.titol || 'Carregant...'}</span>
                </h2>
                {estudi && (
                  <p className="text-xs text-text-secondary">
                    {estudi.camp.data_inici} → {estudi.camp.data_fi} · PVP: {formatEur(getCampPvp(estudi.camp))} (IVA incl. · Base {formatEur(estudi.camp.preu_base)})
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setEstudi(null)}
                className="p-2 rounded-xl hover:bg-bg-hover"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingEstudi || !estudi ? (
              <div className="p-16 flex items-center justify-center gap-3 text-text-muted">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                <span className="text-sm font-bold">Calculant estudi econòmic i liquidació...</span>
              </div>
            ) : (
              <div className="p-6 space-y-6 max-h-[84vh] overflow-y-auto">
                {/* KPI Cards */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <div className="glass-card p-3.5 border border-border/80">
                    <div className="text-[11px] font-bold text-text-muted uppercase">Inscrits</div>
                    <div className="text-xl font-black text-text-primary mt-0.5">
                      {estudi.resum.total_inscrits}
                    </div>
                    <div className="text-[11px] text-text-secondary">
                      {estudi.resum.inscrits_interns} Trainees · {estudi.resum.inscrits_externs} Externs
                    </div>
                  </div>
                  <div className="glass-card p-3.5 border border-border/80">
                    <div className="text-[11px] font-bold text-text-muted uppercase">Facturació (Venut)</div>
                    <div className="text-xl font-black text-indigo-600 mt-0.5">
                      {formatEur(estudi.resum.total_vendes_base)}
                    </div>
                    <div className="text-[11px] text-text-secondary">
                      {estudi.resum.inscrits_facturats} facturats · Total {formatEur(estudi.resum.total_vendes_total)}
                    </div>
                  </div>
                  <div className="glass-card p-3.5 border border-border/80">
                    <div className="text-[11px] font-bold text-text-muted uppercase">Cobrat (Real)</div>
                    <div className="text-xl font-black text-emerald-600 mt-0.5">
                      {formatEur(estudi.resum.total_cobrat_base)}
                    </div>
                    <div className="text-[11px] text-text-secondary">
                      Pendent: {formatEur(estudi.resum.total_pendent_cobrar_total)}
                    </div>
                  </div>
                  <div className="glass-card p-3.5 border border-border/80">
                    <div className="text-[11px] font-bold text-text-muted uppercase">Despeses / Compres</div>
                    <div className="text-xl font-black text-rose-600 mt-0.5">
                      {formatEur(estudi.resum.total_compres_base)}
                    </div>
                    <div className="text-[11px] text-text-secondary">
                      Total pagat/pendent: {formatEur(estudi.resum.total_compres_total)}
                    </div>
                  </div>
                  <div className="glass-card p-3.5 border border-indigo-300 bg-indigo-50/40">
                    <div className="text-[11px] font-bold text-indigo-800 uppercase">Benefici Net (Base)</div>
                    <div className="text-xl font-black text-indigo-900 mt-0.5">
                      {formatEur(estudi.resum.benefici_net_base)}
                    </div>
                    <div className="text-[11px] text-indigo-700 font-bold">
                      Sobre cobrat: {formatEur(estudi.resum.benefici_net_cobrat_base)}
                    </div>
                  </div>
                </div>

                {/* Sub-tabs */}
                <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
                  {[
                    { id: 'inscrits', label: `Inscrits i Respostes (${estudi.inscrits.length})`, icon: Users },
                    { id: 'factures', label: `Factures Venda (${estudi.factures.length})`, icon: Receipt },
                    { id: 'compres', label: `Despeses / Compres (${estudi.compres.length})`, icon: ShoppingCart },
                    { id: 'liquidacio', label: `Liquidació Entrenadors (${estudi.entrenadors.length})`, icon: Percent }
                  ].map(tab => {
                    const Icon = tab.icon
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setEstudiTab(tab.id as any)}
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
                      <p className="text-xs text-text-muted py-6 text-center">Cap inscrit actiu encara.</p>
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
                                    {ins.tipus === 'intern' ? 'Trainee' : 'Extern'}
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
                                  <span>Fitxa Mèdica ({ins.respostes?.length || 0})</span>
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
                                    {ins.numero_factura || 'Factura'} · {formatEur(ins.import_total)} ({ins.estat_cobrament})
                                  </span>
                                ) : (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={facturantId === ins.inscripcio_id}
                                      onClick={() => handleFacturarInscripcio(ins.inscripcio_id, false)}
                                      className="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[11px] font-extrabold"
                                    >
                                      Esborrany Factura
                                    </button>
                                    <button
                                      type="button"
                                      disabled={facturantId === ins.inscripcio_id}
                                      onClick={() => handleFacturarInscripcio(ins.inscripcio_id, true)}
                                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black"
                                    >
                                      {facturantId === ins.inscripcio_id ? 'Facturant...' : 'Emetre Factura'}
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
                                  <p className="text-xs text-text-muted">Sense respostes registrades al formulari.</p>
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
                          <th className="py-2 pr-3">Número</th>
                          <th className="py-2 pr-3">Client</th>
                          <th className="py-2 pr-3">Concepte</th>
                          <th className="py-2 pr-3 text-right">Base</th>
                          <th className="py-2 pr-3 text-right">Total</th>
                          <th className="py-2 pr-3 text-right">Cobrat</th>
                          <th className="py-2">Estat</th>
                        </tr>
                      </thead>
                      <tbody>
                        {estudi.factures.map(f => (
                          <tr key={f.id} className="border-b border-border/60">
                            <td className="py-2.5 pr-3 font-black">{f.numero_complet || '(Esborrany)'}</td>
                            <td className="py-2.5 pr-3 font-bold">{f.client_nom}</td>
                            <td className="py-2.5 pr-3 text-text-secondary">{f.concepte}</td>
                            <td className="py-2.5 pr-3 text-right">{formatEur(f.base_imposable)}</td>
                            <td className="py-2.5 pr-3 text-right font-bold">{formatEur(f.total_factura)}</td>
                            <td className="py-2.5 pr-3 text-right text-emerald-700 font-bold">{formatEur(f.import_cobrat)}</td>
                            <td className="py-2.5 font-bold uppercase text-[10px]">
                              {f.estat_document} / {f.estat_cobrament}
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
                      <h3 className="text-sm font-black text-text-primary">Factures de Compra i Despeses del Camp</h3>
                      <button
                        type="button"
                        onClick={() => setShowNewCompra(v => !v)}
                        className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" /> Registrar Despesa / Compra
                      </button>
                    </div>

                    {showNewCompra && (
                      <form onSubmit={handleCreateCompra} className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold mb-1">Proveïdor *</label>
                          <select
                            required
                            value={compraProveidorId}
                            onChange={e => setCompraProveidorId(e.target.value)}
                            className="w-full bg-white border border-border rounded-xl px-3 py-2 text-xs"
                          >
                            <option value="">Selecciona proveïdor...</option>
                            {proveidors.map(p => (
                              <option key={p.id} value={p.id}>
                                {p.nom_fiscal}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold mb-1">Núm. factura proveïdor *</label>
                          <input
                            type="text"
                            required
                            value={compraNumFac}
                            onChange={e => setCompraNumFac(e.target.value)}
                            className="w-full bg-white border border-border rounded-xl px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold mb-1">Concepte *</label>
                          <input
                            type="text"
                            required
                            value={compraConcepte}
                            onChange={e => setCompraConcepte(e.target.value)}
                            placeholder="Allotjament, avituallaments..."
                            className="w-full bg-white border border-border rounded-xl px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-rose-800 mb-1">Import amb IVA (€) *</label>
                          <input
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
                          <label className="block text-[11px] font-bold mb-1">IVA % / IRPF %</label>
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
                          <label className="block text-[11px] font-bold mb-1">Data i estat pagament</label>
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
                              <option value="pendent">Pendent</option>
                              <option value="pagada">Pagada</option>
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
                              <span>Base: <strong>{formatEur(base)}</strong></span>
                              <span>IVA: <strong>{formatEur(iva)}</strong></span>
                              {irpf > 0 && <span>IRPF: <strong>-{formatEur(irpf)}</strong></span>}
                              <span className="font-black text-rose-800">Total a pagar: {formatEur(total)}</span>
                            </div>
                          )
                        })()}
                        <div className="sm:col-span-3 flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowNewCompra(false)}
                            className="px-3 py-2 rounded-xl border border-border text-xs font-bold"
                          >
                            Cancel·lar
                          </button>
                          <button
                            type="submit"
                            disabled={savingCompra}
                            className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-black"
                          >
                            {savingCompra ? 'Desant...' : 'Desar compra vinculada'}
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-border text-[11px] uppercase text-text-muted">
                            <th className="py-2 pr-3">Factura</th>
                            <th className="py-2 pr-3">Proveïdor</th>
                            <th className="py-2 pr-3">Concepte</th>
                            <th className="py-2 pr-3 text-right">Base</th>
                            <th className="py-2 pr-3 text-right">Total</th>
                            <th className="py-2 pr-3">Estat</th>
                            <th className="py-2 text-right">Accions</th>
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
                              <td className="py-2.5 pr-3 font-bold uppercase text-[10px]">{cp.estat_pagament}</td>
                              <td className="py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleUnlinkCompra(cp.id)}
                                  className="text-rose-600 font-bold hover:underline"
                                >
                                  Desvincular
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
                          <th className="py-2 pr-3">Entrenador</th>
                          <th className="py-2 pr-3 text-right">% Camp</th>
                          <th className="py-2 pr-3 text-right">Vendes Base</th>
                          <th className="py-2 pr-3 text-right">Cobrat Base</th>
                          <th className="py-2 pr-3 text-right">Compres Base</th>
                          <th className="py-2 pr-3 text-right">Liquidació (Venut)</th>
                          <th className="py-2 text-right">Liquidació (Cobrat)</th>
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
