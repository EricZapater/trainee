import React, { useState, useEffect, useCallback } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
import {
  Mountain,
  Calendar,
  MapPin,
  Users,
  Camera,
  Car,
  CheckCircle2,
  XCircle,
  Loader2,
  ArrowLeft,
  ExternalLink,
  UserPlus,
  Share2,
  Check,
  Euro,
  ClipboardList,
  ShieldCheck
} from 'lucide-react'
import {
  getClubCamp,
  getPublicClubCamp,
  getClubCampNivellGPXText,
  getPublicClubCampNivellGPXText,
  inscriureClubCampIntern,
  cancelarClubCampIntern,
  inscriurePublicClubCampExtern,
  cancelarPublicClubCampExtern,
  uploadClubCampPhotoR2,
  deleteClubCampFoto,
  deleteClubCampFotosBatch,
  type ClubTrainingCampDetailResponse
} from '../api/clubTrainingCamps'
import { useAuth } from '../context/AuthContext'
import { ClubGpxMapAndProfile } from '../components/ClubGpxMapAndProfile'
import { ClubHoffmanAlbum } from '../components/ClubHoffmanAlbum'
import { MarkdownBlock } from '../components/MarkdownContent'

export const ClubTrainingCampDetailPage: React.FC = () => {
  const { id, token } = useParams<{ id?: string; token?: string }>()
  const [searchParams] = useSearchParams()
  const { isAuthenticated, isEntrenador, isAdmin } = useAuth()

  const isPublicRoute = Boolean(token)
  const manageTokenFromURL = searchParams.get('manage_token') || searchParams.get('m') || ''
  const storedManageToken = token ? localStorage.getItem(`club_camp_mt_${token}`) || '' : ''
  const effectiveManageToken = manageTokenFromURL || storedManageToken

  const [detail, setDetail] = useState<ClubTrainingCampDetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [copiedPublic, setCopiedPublic] = useState(false)

  // Tabs
  const [activeTab, setActiveTab] = useState<'info' | 'album'>('info')

  // Formulari inscripció
  const [nivellId, setNivellId] = useState<string>('')
  const [nom, setNom] = useState('')
  const [cognoms, setCognoms] = useState('')
  const [email, setEmail] = useState('')
  const [telefon, setTelefon] = useState('')
  const [poblacio, setPoblacio] = useState('')
  const [acceptaEmails, setAcceptaEmails] = useState(false)
  const [respostes, setRespostes] = useState<Record<string, string>>({})

  const [submitting, setSubmitting] = useState(false)
  const [formMsg, setFormMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const canManageAlbum = isAuthenticated && (isEntrenador || isAdmin)

  const loadCamp = useCallback(async () => {
    setLoading(true)
    setErrorMsg('')
    try {
      const data = isPublicRoute && token
        ? await getPublicClubCamp(token, effectiveManageToken)
        : id
        ? await getClubCamp(id)
        : null
      if (!data) {
        setErrorMsg('Training camp no trobat.')
        return
      }
      setDetail(data)

      // Inicialitzar camps si ja hi ha inscripció
      if (data.meva_inscripcio) {
        setNivellId(data.meva_inscripcio.nivell_id || (data.camp.nivells?.[0]?.id || ''))
        setNom(data.meva_inscripcio.nom || '')
        setCognoms(data.meva_inscripcio.cognoms || '')
        setEmail(data.meva_inscripcio.email || '')
        setTelefon(data.meva_inscripcio.telefon || '')
        setPoblacio(data.meva_inscripcio.poblacio || '')
        setRespostes(data.meva_inscripcio.respostes || {})
      } else {
        setNivellId(prev => prev || data.camp.nivells?.[0]?.id || '')
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.error || 'No s’ha pogut carregar aquest training camp.')
    } finally {
      setLoading(false)
    }
  }, [id, token, isPublicRoute, effectiveManageToken])

  useEffect(() => {
    void loadCamp()
  }, [loadCamp])

  const camp = detail?.camp
  const questions = detail?.form_questions || []
  const isInternMode = isAuthenticated && (!isPublicRoute || Boolean(detail?.meva_inscripcio?.tipus === 'intern'))
  const isCampObert = Boolean(camp && (camp.estat === 'oberta' || camp.estat === 'obert'))

  const handleSubmitInscripcio = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!camp) return
    setFormMsg(null)

    if (!isAuthenticated || isPublicRoute) {
      if (!nom.trim()) {
        setFormMsg({ type: 'err', text: 'Cal indicar el teu nom per fer la inscripció.' })
        return
      }
      if (!email.trim() || !email.includes('@')) {
        setFormMsg({ type: 'err', text: 'Cal indicar un correu electrònic vàlid.' })
        return
      }
      if (!telefon.trim()) {
        setFormMsg({ type: 'err', text: 'Cal indicar un telèfon de contacte.' })
        return
      }
      if (!poblacio.trim()) {
        setFormMsg({ type: 'err', text: 'Cal indicar la teva població d’origen.' })
        return
      }
    }

    // Validar preguntes obligatòries del formulari del camp
    for (const q of questions) {
      if (q.obligatori && !(respostes[q.id] || '').trim()) {
        setFormMsg({ type: 'err', text: `Cal respondre la pregunta obligatòria: "${q.pregunta}"` })
        return
      }
    }

    setSubmitting(true)
    try {
      if (isAuthenticated && !isPublicRoute) {
        await inscriureClubCampIntern(camp.id, {
          nivell_id: nivellId || null,
          poblacio: poblacio.trim(),
          respostes
        })
        setFormMsg({
          type: 'ok',
          text: detail?.meva_inscripcio
            ? 'Inscripció i qüestionari mèdic actualitzats correctament!'
            : 'Inscripció confirmada al Training Camp!'
        })
      } else if (token || camp.public_token) {
        const pubToken = token || camp.public_token
        const saved = await inscriurePublicClubCampExtern(pubToken, {
          nom: nom.trim(),
          cognoms: cognoms.trim(),
          email: email.trim(),
          telefon: telefon.trim(),
          poblacio: poblacio.trim(),
          accepta_emails: acceptaEmails,
          nivell_id: nivellId || null,
          respostes,
          manage_token: effectiveManageToken
        })
        if (saved.manage_token && pubToken) {
          localStorage.setItem(`club_camp_mt_${pubToken}`, saved.manage_token)
        }
        setFormMsg({
          type: 'ok',
          text: 'Inscripció enregistrada! Rebràs un correu de confirmació amb l’enllaç de gestió.'
        })
      }
      await loadCamp()
    } catch (err: any) {
      setFormMsg({
        type: 'err',
        text: err.response?.data?.error || 'Error enviant la inscripció.'
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleCancelar = async () => {
    if (!camp) return
    if (!window.confirm('Segur que vols cancel·lar la teva inscripció al training camp?')) return
    setSubmitting(true)
    setFormMsg(null)
    try {
      if (isAuthenticated && !isPublicRoute) {
        await cancelarClubCampIntern(camp.id)
      } else if ((token || camp.public_token) && effectiveManageToken) {
        await cancelarPublicClubCampExtern(token || camp.public_token, effectiveManageToken)
      }
      setFormMsg({ type: 'ok', text: 'Inscripció cancel·lada correctament.' })
      await loadCamp()
    } catch (err: any) {
      setFormMsg({ type: 'err', text: err.response?.data?.error || 'Error cancel·lant la inscripció.' })
    } finally {
      setSubmitting(false)
    }
  }

  const handleCopyShareLink = () => {
    if (!camp) return
    const url = `${window.location.origin}/club/c/${camp.public_token}`
    void navigator.clipboard.writeText(url)
    setCopiedPublic(true)
    setTimeout(() => setCopiedPublic(false), 2200)
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center gap-3 text-text-muted">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
        <span className="text-sm font-bold">Carregant Training Camp...</span>
      </div>
    )
  }

  if (errorMsg || !camp || !detail) {
    return (
      <div className="max-w-3xl mx-auto p-6">
        <div className="glass-card p-8 text-center space-y-4">
          <Mountain className="w-12 h-12 text-rose-500 mx-auto" />
          <h1 className="text-xl font-black text-text-primary">Training Camp no disponible</h1>
          <p className="text-sm text-text-secondary">{errorMsg}</p>
          {isAuthenticated && (
            <Link
              to="/club/camps"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
            >
              <ArrowLeft className="w-4 h-4" /> Tornar als Training Camps
            </Link>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Navegació superior */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {isAuthenticated ? (
          <Link
            to="/club/camps"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft className="w-4 h-4" /> Tots els Training Camps
          </Link>
        ) : (
          <div className="inline-flex items-center gap-2 text-xs font-black text-indigo-700 uppercase tracking-wider">
            <Mountain className="w-4 h-4" /> Trainee Club · Inscripció Training Camp
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {isAuthenticated && (
            <Link
              to={`/club/cotxes?tipus=training_camp&eventId=${camp.id}`}
              className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-extrabold inline-flex items-center gap-1.5 transition"
            >
              <Car className="w-3.5 h-3.5" /> Compartir Cotxe ({camp.places_cotxe_lliures} places)
            </Link>
          )}
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="px-3.5 py-2 rounded-xl bg-bg-surface hover:bg-bg-hover border border-border text-text-primary text-xs font-extrabold inline-flex items-center gap-1.5 transition"
          >
            {copiedPublic ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
            <span>{copiedPublic ? 'Enllaç copiat!' : 'Enllaç públic'}</span>
          </button>
        </div>
      </div>

      {/* Hero Portada */}
      <div className="glass-card overflow-hidden border border-border/80">
        <div className="relative min-h-[220px] sm:min-h-[260px] bg-gradient-to-br from-indigo-950 via-slate-900 to-teal-900 flex items-end">
          {camp.portada_url && (
            <img
              src={camp.portada_url}
              alt={camp.titol}
              className="absolute inset-0 w-full h-full object-cover opacity-65"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/10" />

          <div className="relative z-10 w-full p-5 sm:p-8 text-white space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-indigo-500 text-white text-[11px] font-black uppercase">
                Training Camp ·{' '}
                {camp.estat === 'oberta'
                  ? 'Obert'
                  : camp.estat === 'tancada'
                  ? 'Tancat / Ple'
                  : camp.estat === 'realitzada'
                  ? 'Realitzat'
                  : 'Esborrany'}
              </span>
              {camp.esport && (
                <span className="px-3 py-1 rounded-full bg-white/90 text-slate-900 text-[11px] font-black uppercase">
                  {camp.esport}
                </span>
              )}
              {(() => {
                const pvp = camp.preu_final && camp.preu_final > 0
                  ? camp.preu_final
                  : Number((camp.preu_base * (1 + (camp.iva_percentatge ?? 21) / 100)).toFixed(2))
                if (pvp <= 0) return null
                return (
                  <span className="px-3 py-1 rounded-full bg-emerald-500 text-white text-[11px] font-black inline-flex items-center gap-1">
                    <Euro className="w-3.5 h-3.5" /> {pvp.toFixed(2)} € (IVA inclòs)
                  </span>
                )
              })()}
              {detail.meva_inscripcio && (
                <span className="px-3 py-1 rounded-full bg-teal-400 text-slate-950 text-[11px] font-black inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Estàs inscrit/a
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-4xl font-black tracking-tight">{camp.titol}</h1>

            <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm font-bold text-white/90">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-indigo-300" />
                {camp.data_inici} → {camp.data_fi}
              </span>
              {camp.ubicacio && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-rose-300" />
                  {camp.ubicacio}
                  {camp.google_maps_url && (
                    <a
                      href={camp.google_maps_url}
                      target="_blank"
                      rel="noreferrer"
                      className="underline inline-flex items-center gap-0.5 text-indigo-200 hover:text-white ml-1"
                    >
                      Maps <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-300" />
                {camp.total_inscrits} inscrits ({camp.inscrits_interns} trainees · {camp.inscrits_externs} externs)
                {camp.limit_places ? ` · màx. ${camp.limit_places}` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* Pestanyes Fitxa vs Àlbum */}
        <div className="px-5 py-3 bg-bg-surface border-t border-border flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('info')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition inline-flex items-center gap-1.5 ${
              activeTab === 'info'
                ? 'bg-slate-900 text-white'
                : 'text-text-secondary hover:bg-bg-hover'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" /> Fitxa, Tracks i Inscripció
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('album')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition inline-flex items-center gap-1.5 ${
              activeTab === 'album'
                ? 'bg-amber-500 text-white'
                : 'text-text-secondary hover:bg-bg-hover'
            }`}
          >
            <Camera className="w-3.5 h-3.5" /> Àlbum de Fotos ({detail.fotos.length})
          </button>
        </div>
      </div>

      {activeTab === 'album' ? (
        <ClubHoffmanAlbum
          sortidaId={camp.id}
          publicToken={camp.public_token}
          sortidaTitol={camp.titol}
          isPublicMode={isPublicRoute}
          isAuthenticated={isAuthenticated}
          canManageAlbum={canManageAlbum}
          allowUpload={isAuthenticated}
          entityLabel="training camp"
          fotos={detail.fotos}
          onFotosChanged={nextFotos =>
            setDetail(prev => (prev ? { ...prev, fotos: nextFotos } : prev))
          }
          customUploadPhoto={({ rawFile, peuFoto }) =>
            uploadClubCampPhotoR2({ rawFile, peuFoto, campId: camp.id })
          }
          customDeletePhoto={fotoId => deleteClubCampFoto(camp.id, fotoId)}
          customDeleteBatch={payload => deleteClubCampFotosBatch(camp.id, payload)}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Columna Esquerra (7 cols): Descripció + Nivells & Mapa GPX + Participants */}
          <div className="lg:col-span-7 space-y-6">
            {camp.descripcio && (
              <div className="glass-card p-5 sm:p-6 space-y-3">
                <h2 className="text-lg font-black text-text-primary">Informació del Training Camp</h2>
                <div className="text-sm text-text-secondary leading-relaxed">
                  <MarkdownBlock content={camp.descripcio} />
                </div>
                {camp.entrenadors && camp.entrenadors.length > 0 && (
                  <div className="pt-3 border-t border-border/60 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-black text-text-muted uppercase tracking-wider">Equip tècnic:</span>
                    {camp.entrenadors.map(en => (
                      <span
                        key={en.id}
                        className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold"
                      >
                        {en.entrenador_nom}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Nivells + Mapa GPX interactiu */}
            {camp.nivells && camp.nivells.length > 0 && (
              <div className="glass-card p-5 sm:p-6 space-y-4">
                <h2 className="text-lg font-black text-text-primary">Nivells i Recorreguts GPX</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {camp.nivells.map(n => (
                    <div
                      key={n.id}
                      className="p-3.5 rounded-2xl border border-border bg-bg-surface space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-black text-sm text-text-primary">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: n.color_hex || '#6366f1' }}
                          />
                          <span>{n.nom}</span>
                        </div>
                        <span className="text-[11px] font-bold text-text-muted">
                          {n.total_inscrits} inscrits
                        </span>
                      </div>
                      <div className="text-xs font-extrabold text-indigo-700">
                        {n.distancia_km > 0 ? `${n.distancia_km} km` : ''}{' '}
                        {n.desnivell_positiu > 0 ? `· +${n.desnivell_positiu} m` : ''}
                      </div>
                      {n.descripcio && <p className="text-xs text-text-secondary">{n.descripcio}</p>}
                    </div>
                  ))}
                </div>

                <ClubGpxMapAndProfile
                  modalitats={camp.nivells}
                  emptyMessage="Aquest training camp encara no té tracks GPX pujats."
                  customFetchGpx={nivId =>
                    isPublicRoute && token
                      ? getPublicClubCampNivellGPXText(token, nivId)
                      : getClubCampNivellGPXText(camp.id, nivId)
                  }
                />
              </div>
            )}

            {/* Llistat d'inscrits interns vs externs */}
            <div className="glass-card p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-black text-text-primary flex items-center gap-2">
                  <Users className="w-5 h-5 text-indigo-600" />
                  <span>Participants Inscrits ({detail.participants.length})</span>
                </h2>
                <div className="flex items-center gap-2 text-xs font-extrabold">
                  <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                    Trainees: {camp.inscrits_interns}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                    Externs: {camp.inscrits_externs}
                  </span>
                </div>
              </div>

              {detail.participants.length === 0 ? (
                <p className="text-xs text-text-muted py-4 text-center">
                  Encara no hi ha participants inscrits. Sigues el primer o la primera!
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {detail.participants.map((p, idx) => (
                    <div
                      key={`${p.nom_curt}-${idx}`}
                      className="p-3 rounded-xl border border-border bg-bg-surface flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black text-text-primary truncate">
                            {p.nom_curt}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${
                              p.tipus === 'intern'
                                ? 'bg-indigo-100 text-indigo-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {p.tipus === 'intern' ? 'Trainee' : 'Extern'}
                          </span>
                        </div>
                        {p.poblacio && (
                          <div className="text-[11px] text-text-muted truncate">{p.poblacio}</div>
                        )}
                      </div>
                      {p.nivell_nom && (
                        <span className="px-2 py-0.5 rounded-lg bg-slate-50 border border-border text-[10px] font-bold text-text-secondary shrink-0">
                          {p.nivell_nom}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Columna Dreta (5 cols): Formulari d'inscripció + qüestionari mèdic i legal */}
          <div className="lg:col-span-5">
            <div className="glass-card p-5 sm:p-6 border-t-4 border-t-indigo-600 space-y-5 sticky top-4">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-black text-text-primary flex items-center gap-2">
                    <UserPlus className="w-5 h-5 text-indigo-600" />
                    <span>
                      {detail.meva_inscripcio
                        ? 'La teva inscripció'
                        : 'Inscriure’m al Training Camp'}
                    </span>
                  </h2>
                  {detail.meva_inscripcio && (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                      Confirmada
                    </span>
                  )}
                </div>
                <p className="text-xs text-text-secondary">
                  {isInternMode
                    ? 'Com a trainee només cal escollir el nivell i completar el qüestionari de seguretat i autoritzacions.'
                    : 'Omple les teves dades de contacte i el qüestionari obligatori de seguretat per reservar plaça.'}
                </p>
              </div>

              {formMsg && (
                <div
                  className={`p-3.5 rounded-2xl text-xs font-bold border ${
                    formMsg.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {formMsg.text}
                </div>
              )}

              {!isCampObert && !detail.meva_inscripcio ? (
                <div
                  className={`p-4 rounded-2xl border text-xs font-bold space-y-3 ${
                    camp.estat === 'esborrany'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-slate-100 border-slate-200 text-slate-700'
                  }`}
                >
                  <p>
                    {camp.estat === 'esborrany'
                      ? 'Aquest Training Camp està en estat «Esborrany» — les inscripcions encara no estan obertes. Canvia l’estat a «Obert» des de Gestió de Training Camps per obrir les inscripcions.'
                      : 'Les inscripcions per a aquest Training Camp estan tancades.'}
                  </p>
                  {camp.estat === 'esborrany' && (isEntrenador || isAdmin) && (
                    <Link
                      to="/club/camps/gestio"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black transition"
                    >
                      Obrir Gestió Training Camps
                    </Link>
                  )}
                </div>
              ) : (
              <form onSubmit={handleSubmitInscripcio} noValidate className="space-y-4">
                {camp.nivells && camp.nivells.length > 0 && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-black text-text-primary">
                      Nivell / Grup *
                    </label>
                    <select
                      value={nivellId}
                      onChange={e => setNivellId(e.target.value)}
                      required
                      className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2.5 text-xs font-bold"
                    >
                      {camp.nivells.map(n => (
                        <option key={n.id} value={n.id}>
                          {n.nom}
                          {n.distancia_km > 0 ? ` (${n.distancia_km}km +${n.desnivell_positiu}m)` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {(!isAuthenticated || isPublicRoute) ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-black text-text-secondary mb-1">
                        Nom *
                      </label>
                      <input
                        type="text"
                        required
                        value={nom}
                        onChange={e => setNom(e.target.value)}
                        className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-black text-text-secondary mb-1">
                        Cognoms
                      </label>
                      <input
                        type="text"
                        value={cognoms}
                        onChange={e => setCognoms(e.target.value)}
                        className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-black text-text-secondary mb-1">
                        Correu electrònic *
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-black text-text-secondary mb-1">
                        Telèfon *
                      </label>
                      <input
                        type="tel"
                        required
                        value={telefon}
                        onChange={e => setTelefon(e.target.value)}
                        className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-black text-text-secondary mb-1">
                        Població d’origen *
                      </label>
                      <input
                        type="text"
                        required
                        value={poblacio}
                        onChange={e => setPoblacio(e.target.value)}
                        placeholder="Ex: Girona, Olot, Vic..."
                        className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                    <label className="sm:col-span-2 flex items-start gap-2 text-xs text-text-secondary cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acceptaEmails}
                        onChange={e => setAcceptaEmails(e.target.checked)}
                        className="mt-0.5 rounded border-border"
                      />
                      <span>
                        Vull rebre correus informatius del club sobre propers training camps i activitats.
                      </span>
                    </label>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] font-black text-text-secondary mb-1">
                      Població des d’on vens (opcional)
                    </label>
                    <input
                      type="text"
                      value={poblacio}
                      onChange={e => setPoblacio(e.target.value)}
                      placeholder="Ex: Girona, Barcelona..."
                      className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                )}

                {/* Preguntes del formulari associat */}
                {questions.length > 0 && (
                  <div className="pt-3 border-t border-border/70 space-y-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-black text-indigo-700 uppercase tracking-wider">
                      <ShieldCheck className="w-4 h-4" /> Qüestionari Mèdic i Condicions
                    </div>

                    {questions.map(q => {
                      const val = respostes[q.id] || ''
                      let opts: string[] = []
                      if (q.opcions) {
                        const raw = q.opcions.trim()
                        if (raw.startsWith('[')) {
                          try {
                            const parsed = JSON.parse(raw)
                            if (Array.isArray(parsed)) {
                              opts = parsed.map(x => String(x).trim()).filter(Boolean)
                            }
                          } catch {
                            opts = []
                          }
                        }
                        if (opts.length === 0) {
                          opts = raw
                            .split(',')
                            .map(s => s.trim())
                            .filter(Boolean)
                        }
                      }

                      return (
                        <div key={q.id} className="space-y-1">
                          <label className="block text-xs font-bold text-text-primary leading-snug">
                            {q.pregunta} {q.obligatori && <span className="text-rose-500">*</span>}
                          </label>
                          {q.tipus === 'select' && opts.length > 0 ? (
                            <select
                              value={val}
                              required={q.obligatori}
                              onChange={e =>
                                setRespostes(prev => ({ ...prev, [q.id]: e.target.value }))
                              }
                              className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs font-bold"
                            >
                              <option value="">Selecciona una opció...</option>
                              {opts.map(op => (
                                <option key={op} value={op}>
                                  {op}
                                </option>
                              ))}
                            </select>
                          ) : q.tipus === 'boolean' ? (
                            <div className="flex items-center gap-2 pt-0.5">
                              {['SI', 'NO'].map(opt => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() =>
                                    setRespostes(prev => ({ ...prev, [q.id]: opt }))
                                  }
                                  className={`px-4 py-1.5 rounded-xl text-xs font-bold border transition ${
                                    val === opt
                                      ? 'bg-indigo-600 border-indigo-600 text-white'
                                      : 'bg-bg-surface border-border text-text-secondary hover:bg-bg-hover'
                                  }`}
                                >
                                  {opt === 'SI' ? 'Sí' : 'No'}
                                </button>
                              ))}
                            </div>
                          ) : q.tipus === 'textarea' ? (
                            <textarea
                              rows={2}
                              value={val}
                              required={q.obligatori}
                              onChange={e =>
                                setRespostes(prev => ({ ...prev, [q.id]: e.target.value }))
                              }
                              className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                            />
                          ) : (
                            <input
                              type={q.tipus === 'number' ? 'number' : 'text'}
                              value={val}
                              required={q.obligatori}
                              onChange={e =>
                                setRespostes(prev => ({ ...prev, [q.id]: e.target.value }))
                              }
                              className="w-full bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs"
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                <div className="pt-2 flex flex-col gap-2">
                  {formMsg && (
                    <div
                      className={`p-3 rounded-xl text-xs font-bold border ${
                        formMsg.type === 'ok'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-rose-50 border-rose-200 text-rose-700'
                      }`}
                    >
                      {formMsg.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black shadow-sm transition inline-flex items-center justify-center gap-2"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>
                      {detail.meva_inscripcio
                        ? 'Actualitzar inscripció i qüestionari'
                        : 'Confirmar inscripció al Training Camp'}
                    </span>
                  </button>

                  {detail.meva_inscripcio && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleCancelar}
                      className="w-full py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <XCircle className="w-4 h-4" /> Cancel·lar la meva inscripció
                    </button>
                  )}
                </div>
              </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
