import React, { useState, useEffect, useCallback } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useDialog } from '../context/DialogContext'
import { getDateLocale } from '../i18n'
import { safeExternalUrl } from '../utils/url'
import { getApiErrorMessage } from '../utils/errors'
import {
  ArrowLeft,
  Calendar,
  MapPin,
  ExternalLink,
  Users,
  Car,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Link2,
  Check,
  Settings2,
  Compass,
  Mail
} from 'lucide-react'
import {
  getClubSortida,
  getPublicClubSortida,
  inscriureClubIntern,
  cancelarClubIntern,
  inscriurePublicClubExtern,
  cancelarPublicClubExtern,
  type ClubSortidaDetailResponse
} from '../api/clubSortides'
import { useAuth } from '../context/AuthContext'
import { MarkdownBlock } from '../components/MarkdownContent'
import { ClubGpxMapAndProfile } from '../components/ClubGpxMapAndProfile'
import { ClubCarpoolSelector } from '../components/ClubCarpoolSelector'
import { ClubHoffmanAlbum } from '../components/ClubHoffmanAlbum'
import { LanguageSwitcher } from '../components/LanguageSwitcher'

const CLUB_EXTERN_STORAGE_PREFIX = 'trainee_club_extern_'

export const ClubSortidaDetailPage: React.FC<{ isPublicMode?: boolean }> = ({ isPublicMode = false }) => {
  const { t, i18n } = useTranslation()
  const { confirm } = useDialog()
  const { id, token } = useParams<{ id?: string; token?: string }>()
  const [searchParams] = useSearchParams()
  const { user, isAuthenticated, isEntrenador, isAdmin } = useAuth()
  const canManage = isEntrenador || isAdmin

  const [detail, setDetail] = useState<ClubSortidaDetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [copiedLink, setCopiedLink] = useState(false)

  // Dades del formulari d'inscripció
  const [modalitatId, setModalitatId] = useState<string>('')
  const [transportTipus, setTransportTipus] = useState<'propi' | 'ofereix_cotxe' | 'passatger' | 'pendent_cotxe'>('propi')
  const [cotxeOrigen, setCotxeOrigen] = useState('')
  const [cotxeHora, setCotxeHora] = useState('')
  const [cotxePlacesTotals, setCotxePlacesTotals] = useState(3)
  const [cotxeNotes, setCotxeNotes] = useState('')
  const [cotxeInscripcioId, setCotxeInscripcioId] = useState<string | null>(null)

  // Dades exclusives d'extern (enllaç públic)
  const [extNom, setExtNom] = useState('')
  const [extCognoms, setExtCognoms] = useState('')
  const [extTelefon, setExtTelefon] = useState('')
  const [extPoblacio, setExtPoblacio] = useState('')
  const [extEmail, setExtEmail] = useState('')
  const [extAcceptaEmails, setExtAcceptaEmails] = useState(true)
  const [manageToken, setManageToken] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [submitMsg, setSubmitMsg] = useState('')
  const [submitErr, setSubmitErr] = useState('')

  const effectivePublic = isPublicMode && !isAuthenticated

  const loadDetail = useCallback(async () => {
    setLoading(true)
    setErrorMsg('')
    try {
      const mFromUrl = searchParams.get('m') || ''
      const savedRaw = token ? localStorage.getItem(CLUB_EXTERN_STORAGE_PREFIX + token) : null
      let savedManage = mFromUrl
      let savedEmail = ''
      if (savedRaw) {
        try {
          const parsed = JSON.parse(savedRaw)
          if (!savedManage && parsed?.manage_token) savedManage = parsed.manage_token
          if (parsed?.email) savedEmail = parsed.email
          if (parsed?.nom) setExtNom(prev => prev || parsed.nom)
          if (parsed?.cognoms) setExtCognoms(prev => prev || parsed.cognoms)
          if (parsed?.telefon) setExtTelefon(prev => prev || parsed.telefon)
          if (parsed?.poblacio) setExtPoblacio(prev => prev || parsed.poblacio)
          if (parsed?.email) setExtEmail(prev => prev || parsed.email)
        } catch {
          // ignore
        }
      }

      const data =
        isPublicMode && token
          ? await getPublicClubSortida(token, savedManage, savedEmail)
          : id
          ? await getClubSortida(id)
          : null

      if (!data) throw new Error(t('clubSortidaDetail.notFound'))
      setDetail(data)

      // Preomplir estat si ja hi ha inscripció pròpia
      if (data.meva_inscripcio) {
        const m = data.meva_inscripcio
        setModalitatId(m.modalitat_id || data.sortida.modalitats?.[0]?.id || '')
        setTransportTipus(m.transport_tipus)
        setCotxeOrigen(m.cotxe_origen || '')
        setCotxeHora(m.cotxe_hora || '')
        setCotxePlacesTotals(m.cotxe_places_totals || 3)
        setCotxeNotes(m.cotxe_notes || '')
        setCotxeInscripcioId(m.cotxe_inscripcio_id || null)
        if (m.manage_token) setManageToken(m.manage_token)
        if (m.nom) setExtNom(m.nom)
        if (m.cognoms) setExtCognoms(m.cognoms)
        if (m.telefon) setExtTelefon(m.telefon)
        if (m.poblacio) setExtPoblacio(m.poblacio)
        if (m.email) setExtEmail(m.email)
      } else {
        setModalitatId(data.sortida.modalitats?.[0]?.id || '')
      }
    } catch (err: unknown) {
      setErrorMsg(getApiErrorMessage(err, t('clubSortidaDetail.loadError')))
    } finally {
      setLoading(false)
    }
  }, [id, isPublicMode, searchParams, t, token])

  useEffect(() => {
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return loadDetail()
    })
    return () => {
      cancelled = true
    }
  }, [loadDetail])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!detail) return
    if ((transportTipus === 'ofereix_cotxe' || transportTipus === 'pendent_cotxe') && !cotxeOrigen.trim()) {
      setSubmitErr(t('clubSortidaDetail.originRequired'))
      return
    }
    setSubmitting(true)
    setSubmitErr('')
    setSubmitMsg('')
    try {
      if (!effectivePublic) {
        await inscriureClubIntern(detail.sortida.id, {
          modalitat_id: modalitatId || null,
          transport_tipus: transportTipus,
          cotxe_origen: cotxeOrigen,
          cotxe_hora: cotxeHora,
          cotxe_places_totals: cotxePlacesTotals,
          cotxe_notes: cotxeNotes,
          cotxe_inscripcio_id: cotxeInscripcioId
        })
        setSubmitMsg(
          detail.meva_inscripcio
            ? t('clubSortidaDetail.updatedSuccess')
            : t('clubSortidaDetail.joinedSuccess')
        )
      } else if (token) {
        const res = await inscriurePublicClubExtern(token, {
          nom: extNom.trim(),
          cognoms: extCognoms.trim(),
          telefon: extTelefon.trim(),
          poblacio: extPoblacio.trim(),
          email: extEmail.trim(),
          accepta_emails: extAcceptaEmails,
          modalitat_id: modalitatId || null,
          transport_tipus: transportTipus,
          cotxe_origen: cotxeOrigen,
          cotxe_hora: cotxeHora,
          cotxe_places_totals: cotxePlacesTotals,
          cotxe_notes: cotxeNotes,
          cotxe_inscripcio_id: cotxeInscripcioId,
          manage_token: manageToken || undefined
        })
        if (res.manage_token) setManageToken(res.manage_token)
        localStorage.setItem(
          CLUB_EXTERN_STORAGE_PREFIX + token,
          JSON.stringify({
            nom: res.nom,
            cognoms: res.cognoms,
            telefon: res.telefon,
            poblacio: res.poblacio,
            email: res.email,
            manage_token: res.manage_token || manageToken
          })
        )
        setSubmitMsg(t('clubSortidaDetail.publicJoinedSuccess'))
      }
      await loadDetail()
    } catch (err: unknown) {
      setSubmitErr(getApiErrorMessage(err, t('clubSortidaDetail.submitError')))
    } finally {
      setSubmitting(false)
    }
  }

  const handleCancel = async () => {
    if (!detail) return
    if (!(await confirm({ message: t('clubSortidaDetail.confirmCancel'), variant: 'danger' }))) return
    setSubmitting(true)
    setSubmitErr('')
    setSubmitMsg('')
    try {
      if (!effectivePublic) {
        await cancelarClubIntern(detail.sortida.id)
      } else if (token && manageToken) {
        await cancelarPublicClubExtern(token, manageToken)
        localStorage.removeItem(CLUB_EXTERN_STORAGE_PREFIX + token)
        setManageToken('')
      }
      setTransportTipus('propi')
      setCotxeInscripcioId(null)
      setSubmitMsg(t('clubSortidaDetail.cancelledSuccess'))
      await loadDetail()
    } catch (err: unknown) {
      setSubmitErr(getApiErrorMessage(err, t('clubSortidaDetail.cancelError')))
    } finally {
      setSubmitting(false)
    }
  }

  const handleCopyPublic = () => {
    if (!detail) return
    const url = `${window.location.origin}/club/s/${detail.sortida.public_token}`
    void navigator.clipboard.writeText(url)
    setCopiedLink(true)
    setTimeout(() => setCopiedLink(false), 2200)
  }

  const content = loading ? (
    <div className="glass-card p-12 flex flex-col items-center justify-center gap-3 text-text-muted">
      <Loader2 className="w-9 h-9 animate-spin text-brand-500" />
      <p className="text-sm font-semibold">{t('clubSortidaDetail.loading')}</p>
    </div>
  ) : errorMsg || !detail ? (
    <div className="max-w-lg mx-auto glass-card p-8 text-center space-y-4">
      <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
      <h2 className="text-lg font-black text-text-primary">{t('clubSortidaDetail.unavailableTitle')}</h2>
      <p className="text-xs sm:text-sm text-text-muted">{errorMsg || t('clubSortidaDetail.invalidLink')}</p>
    </div>
  ) : (
    <div className="space-y-6">
      {/* Barra superior si és intern */}
      {!isPublicMode && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/club/sortides"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-surface border border-border hover:bg-bg-hover text-xs font-extrabold text-text-secondary"
          >
            <ArrowLeft className="w-4 h-4" /> {t('clubSortidaDetail.backToList')}
          </Link>

          {canManage && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyPublic}
                className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                <span>{copiedLink ? t('clubSortidaDetail.publicLinkCopied') : t('clubSortidaDetail.copyPublicLink')}</span>
              </button>
              <Link
                to={`/club/sortides/gestio?coord=${detail.sortida.id}`}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <Settings2 className="w-3.5 h-3.5" /> {t('clubSortidaDetail.coordEditBtn')}
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Hero de la Sortida */}
      <div className="glass-card overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5 relative min-h-[240px] bg-gradient-to-br from-slate-900 via-slate-800 to-orange-950">
          {detail.sortida.portada_url ? (
            <img
              src={detail.sortida.portada_url}
              alt={detail.sortida.titol}
              className="w-full h-full object-cover opacity-85"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Compass className="w-16 h-16 text-white/20" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent p-6 flex flex-col justify-between">
            <div className="flex flex-wrap gap-2">
              <span className="px-3 py-1 rounded-full bg-white/95 text-slate-900 text-[11px] font-black">
                {detail.sortida.esport}
              </span>
              <span
                className={`px-3 py-1 rounded-full text-[11px] font-black uppercase ${
                  detail.sortida.estat === 'oberta'
                    ? 'bg-emerald-500 text-white'
                    : detail.sortida.estat === 'realitzada'
                    ? 'bg-indigo-500 text-white'
                    : 'bg-rose-500 text-white'
                }`}
              >
                {detail.sortida.estat === 'oberta'
                  ? t('clubSortidaDetail.status.oberta')
                  : detail.sortida.estat === 'realitzada'
                  ? t('clubSortidaDetail.status.realitzada')
                  : detail.sortida.estat === 'tancada'
                  ? t('clubSortidaDetail.status.tancada')
                  : t('clubSortidaDetail.status.esborrany')}
              </span>
            </div>

            <div className="text-white space-y-1.5">
              <p className="text-xs font-bold text-orange-300 flex items-center gap-1.5">
                <Calendar className="w-4 h-4" />
                {new Date(detail.sortida.data_hora).toLocaleDateString(getDateLocale(i18n.language), {
                  weekday: 'long',
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </p>
              <h1 className="text-2xl sm:text-3xl font-black leading-tight">{detail.sortida.titol}</h1>
              {detail.sortida.punt_trobada && (
                <p className="text-xs text-slate-200 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-orange-300" /> {detail.sortida.punt_trobada}
                  </span>
                  {safeExternalUrl(detail.sortida.google_maps_url) && (
                    <a
                      href={safeExternalUrl(detail.sortida.google_maps_url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline text-orange-300 font-bold inline-flex items-center gap-0.5"
                    >
                      {t('clubSortidaDetail.googleMaps')} <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-text-muted">{t('clubSortidaDetail.infoModalities')}</span>
              <span className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-extrabold inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                {t('clubSortidaDetail.registeredSummary', {
                  total: detail.sortida.total_inscrits,
                  interns: detail.sortida.inscrits_interns,
                  externs: detail.sortida.inscrits_externs
                })}
              </span>
            </div>
            {detail.sortida.descripcio && <MarkdownBlock content={detail.sortida.descripcio} />}
          </div>

          {detail.sortida.modalitats && detail.sortida.modalitats.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {detail.sortida.modalitats.map((m, idx) => {
                const color = m.color_hex || (idx === 0 ? '#ea580c' : '#10b981')
                return (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-2xl border-2 bg-bg-surface/80 space-y-1"
                    style={{ borderColor: color }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px] font-black text-white"
                        style={{ backgroundColor: color }}
                      >
                        {m.etiqueta || t('clubSortidaDetail.modalityFallback', { num: idx + 1 })}
                      </span>
                      {m.nivell && <span className="text-[11px] font-bold text-text-muted">{m.nivell}</span>}
                    </div>
                    <p className="text-sm font-black text-text-primary">{m.nom}</p>
                    <p className="text-xs font-bold text-text-secondary">
                      {m.distancia_km > 0 ? `${m.distancia_km} km` : t('clubSortidaDetail.distancePending')} ·{' '}
                      {m.desnivell_positiu > 0 ? `+${m.desnivell_positiu} m D+` : ''} · {t('clubSortidaDetail.modalityRegistered', { count: m.total_inscrits })}
                    </p>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Grid: Mapa Dual GPX + Formulari d'Inscripció / Cotxe */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          <ClubGpxMapAndProfile
            sortidaId={detail.sortida.id}
            publicToken={detail.sortida.public_token}
            isPublicMode={isPublicMode}
            isAuthenticated={isAuthenticated}
            modalitats={detail.sortida.modalitats || []}
          />

          {/* Llista pública anònima d'assistents i cotxes */}
          <div className="glass-card p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-text-primary flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" />
                {t('clubSortidaDetail.participantsTitle', { count: detail.participants.length })}
              </h3>
              <span className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1">
                <Car className="w-3.5 h-3.5" /> {t('clubSortidaDetail.carsOfferedCount', { count: detail.cotxes.length })}
              </span>
            </div>

            {detail.participants.length === 0 ? (
              <p className="text-xs text-text-muted italic">{t('clubSortidaDetail.noParticipants')}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {detail.participants.map((p, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 rounded-full bg-bg-surface border border-border text-xs font-bold text-text-primary inline-flex items-center gap-1.5"
                  >
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wide ${
                        p.tipus === 'intern'
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {p.tipus === 'intern' ? t('clubSortidaDetail.badgeTrainee') : t('clubSortidaDetail.badgeExtern')}
                    </span>
                    <span>{p.nom_curt}</span>
                    {p.modalitat_nom && <span className="text-[10px] text-text-muted">({p.modalitat_nom})</span>}
                    {p.transport_tipus === 'ofereix_cotxe' && <span title={t('clubSortidaDetail.offersCarTitle')}>🚗</span>}
                    {p.transport_tipus === 'pendent_cotxe' && (
                      <span
                        title={
                          p.cotxe_origen
                            ? t('clubSortidaDetail.seeksCarFromTitle', { origin: p.cotxe_origen })
                            : t('clubSortidaDetail.seeksCarTitle')
                        }
                        className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold"
                      >
                        🔍 {p.cotxe_origen || t('clubSortidaDetail.seeksCarTitle')}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Columna Dreta: Formulari Inscripció + Cotxes */}
        <div className="lg:col-span-5 glass-card p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <h3 className="text-base font-black text-text-primary">
                {detail.meva_inscripcio
                  ? t('clubSortidaDetail.alreadyJoinedTitle')
                  : effectivePublic
                  ? t('clubSortidaDetail.publicSignupTitle')
                  : t('clubSortidaDetail.oneClickTitle')}
              </h3>
              <p className="text-xs text-text-muted">
                {effectivePublic
                  ? t('clubSortidaDetail.publicSignupSubtitle')
                  : t('clubSortidaDetail.sessionSubtitle', { name: `${user?.nom ?? ''} ${user?.cognoms ?? ''}`.trim() })}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!effectivePublic && (
                <Link
                  to={`/club/cotxes?tipus=sortida&eventId=${detail.sortida.id}`}
                  className="px-2.5 py-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-extrabold inline-flex items-center gap-1"
                >
                  <Car className="w-3.5 h-3.5" /> {t('clubSortidaDetail.carsShortcut')}
                </Link>
              )}
              {detail.meva_inscripcio?.alerta_sense_cotxe && (
                <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-black">
                  {t('clubSortidaDetail.carPendingBadge')}
                </span>
              )}
            </div>
          </div>

          {detail.meva_inscripcio?.alerta_sense_cotxe && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold">
              {t('clubSortidaDetail.carAlertDesc')}
            </div>
          )}

          {submitErr && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {submitErr}
            </div>
          )}
          {submitMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitMsg}</span>
            </div>
          )}

          {detail.sortida.estat !== 'oberta' && !detail.meva_inscripcio ? (
            <div className="p-4 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold text-center">
              {t('clubSortidaDetail.closedNotice')}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Camps personals si és Extern sense sessió */}
              {effectivePublic && (
                <div className="space-y-2.5 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                  <p className="text-[11px] font-black uppercase tracking-wider text-indigo-700">
                    {t('clubSortidaDetail.privateDataHeading')}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      value={extNom}
                      onChange={e => setExtNom(e.target.value)}
                      placeholder={t('clubSortidaDetail.firstNamePlaceholder')}
                      className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                    <input
                      type="text"
                      required
                      value={extCognoms}
                      onChange={e => setExtCognoms(e.target.value)}
                      placeholder={t('clubSortidaDetail.lastNamePlaceholder')}
                      className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="tel"
                      required
                      value={extTelefon}
                      onChange={e => setExtTelefon(e.target.value)}
                      placeholder={t('clubSortidaDetail.phonePlaceholder')}
                      className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                    <input
                      type="text"
                      required
                      value={extPoblacio}
                      onChange={e => setExtPoblacio(e.target.value)}
                      placeholder={t('clubSortidaDetail.townPlaceholder')}
                      className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                  </div>
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={extEmail}
                      onChange={e => setExtEmail(e.target.value)}
                      placeholder={t('clubSortidaDetail.emailPlaceholder')}
                      className="w-full bg-white border border-slate-300 rounded-xl pl-8 pr-3 py-2 text-xs font-semibold text-slate-900"
                    />
                  </div>
                  <label className="flex items-start gap-2 text-[11px] text-slate-700 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={extAcceptaEmails}
                      onChange={e => setExtAcceptaEmails(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-brand-500 rounded"
                    />
                    <span>
                      <strong>{t('clubSortidaDetail.marketingOptInStrong')}</strong>
                      {t('clubSortidaDetail.marketingOptInRest')}
                    </span>
                  </label>
                </div>
              )}

              {/* Selecció de Modalitat */}
              {detail.sortida.modalitats && detail.sortida.modalitats.length > 0 && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-extrabold text-text-secondary">{t('clubSortidaDetail.chooseModality')}</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {detail.sortida.modalitats.map((m, idx) => {
                      const active = modalitatId === m.id
                      const color = m.color_hex || (idx === 0 ? '#ea580c' : '#10b981')
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setModalitatId(m.id)}
                          className={`p-2.5 rounded-xl border-2 text-left text-xs transition ${
                            active ? 'bg-bg-surface shadow-xs' : 'border-border bg-bg-surface/50 opacity-80'
                          }`}
                          style={active ? { borderColor: color } : undefined}
                        >
                          <p className="font-black text-text-primary">{m.nom}</p>
                          <p className="text-[11px] text-text-muted">
                            {m.distancia_km > 0 ? `${m.distancia_km} km` : ''}{' '}
                            {m.desnivell_positiu > 0 ? `· +${m.desnivell_positiu}m` : ''}
                          </p>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Selector de Cotxes */}
              <ClubCarpoolSelector
                cotxes={detail.cotxes}
                myInscripcioId={detail.meva_inscripcio?.id}
                transportTipus={transportTipus}
                onChangeTransportTipus={setTransportTipus}
                cotxeOrigen={cotxeOrigen}
                onChangeCotxeOrigen={setCotxeOrigen}
                cotxeHora={cotxeHora}
                onChangeCotxeHora={setCotxeHora}
                cotxePlacesTotals={cotxePlacesTotals}
                onChangeCotxePlacesTotals={setCotxePlacesTotals}
                cotxeNotes={cotxeNotes}
                onChangeCotxeNotes={setCotxeNotes}
                cotxeInscripcioId={cotxeInscripcioId}
                onChangeCotxeInscripcioId={setCotxeInscripcioId}
              />

              <div className="space-y-2 pt-1">
                <button
                  type="submit"
                  disabled={submitting || detail.sortida.estat !== 'oberta'}
                  className="btn-primary w-full py-3 rounded-xl text-sm font-black flex items-center justify-center gap-2 shadow-md disabled:opacity-50"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {detail.meva_inscripcio ? t('clubSortidaDetail.updateBtn') : t('clubSortidaDetail.confirmBtn')}
                  </span>
                </button>

                {detail.meva_inscripcio && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleCancel}
                    className="w-full py-2 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 text-xs font-extrabold transition"
                  >
                    {t('clubSortidaDetail.leaveBtn')}
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Àlbum de Fotos de la Sortida (accessible i editable per tothom qui hagi anat) */}
      <ClubHoffmanAlbum
        sortidaId={detail.sortida.id}
        publicToken={detail.sortida.public_token}
        sortidaTitol={detail.sortida.titol}
        isPublicMode={isPublicMode}
        isAuthenticated={isAuthenticated}
        canManageAlbum={canManage}
        fotos={detail.fotos || []}
        savedEmail={extEmail || detail.meva_inscripcio?.email || ''}
        manageToken={manageToken}
        onFotosChanged={nextFotos =>
          setDetail(prev => (prev ? { ...prev, fotos: nextFotos as typeof prev.fotos } : prev))
        }
      />
    </div>
  )

  if (isPublicMode && !isAuthenticated) {
    return (
      <div className="min-h-screen bg-bg-base text-text-primary flex flex-col">
        <header className="px-4 py-3 max-w-6xl mx-auto w-full">
          <div className="glass-card px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <img src="/logo.png" alt="TrainEE" className="h-8 w-auto" />
              <div>
                <span className="font-black text-sm sm:text-base text-text-primary tracking-tight">Club TrainEE</span>
                <span className="ml-2 px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200 text-[10px] font-black uppercase">
                  {t('clubSortidaDetail.publicBadge')}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <LanguageSwitcher compact />
              <Link
                to="/login"
                className="px-3 py-1.5 rounded-xl bg-bg-hover text-text-secondary hover:text-text-primary text-xs font-bold"
              >
                {t('clubSortidaDetail.athleteAccess')}
              </Link>
            </div>
          </div>
        </header>
        <main className="flex-1 max-w-6xl mx-auto px-4 py-4 sm:py-6 w-full">{content}</main>
      </div>
    )
  }

  return <div className="max-w-6xl mx-auto">{content}</div>
}
