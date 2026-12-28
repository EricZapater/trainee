import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { getDateLocale } from '../i18n'
import { getApiErrorMessage } from '../utils/errors'
import {
  AlertTriangle,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  MessageSquare,
  Mountain,
  Search,
  Trash2,
  Trophy,
  UserCheck,
  Users,
  X
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { respondClubCarpoolRequest } from '../api/missatges'
import {
  assignClubCarpoolManual,
  deleteMyClubCarpool,
  getClubCarpoolEventDetail,
  listClubCarpoolEvents,
  upsertMyClubCarpool,
  type ClubCarpoolEventDetail,
  type ClubCarpoolEventItem,
  type ClubCarpoolEventType,
  type ClubCarpoolTransportType
} from '../api/clubCarpool'
import { ClubCarpoolSelector } from '../components/ClubCarpoolSelector'

const EVENT_TYPE_BADGE_CLASS: Record<ClubCarpoolEventType, string> = {
  sortida: 'bg-brand-50 text-brand-700 border-brand-200',
  cursa: 'bg-amber-50 text-amber-800 border-amber-200',
  training_camp: 'bg-indigo-50 text-indigo-800 border-indigo-200'
}

export const ClubCarpoolHubPage: React.FC = () => {
  const { t, i18n } = useTranslation()
  const { user, isEntrenador, isAdmin } = useAuth()
  const canManage = isEntrenador || isAdmin
  const [searchParams, setSearchParams] = useSearchParams()

  const [events, setEvents] = useState<ClubCarpoolEventItem[]>([])
  const [loadingEvents, setLoadingEvents] = useState(true)
  const [filterTipus, setFilterTipus] = useState<ClubCarpoolEventType | ''>('')
  const [searchQuery, setSearchQuery] = useState('')

  const [selectedRef, setSelectedRef] = useState<{ tipus: ClubCarpoolEventType; eventId: string } | null>(null)
  const [detail, setDetail] = useState<ClubCarpoolEventDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  // Form state for ClubCarpoolSelector
  const [transportTipus, setTransportTipus] = useState<ClubCarpoolTransportType>('propi')
  const [cotxeOrigen, setCotxeOrigen] = useState('')
  const [cotxeHora, setCotxeHora] = useState('')
  const [cotxePlacesTotals, setCotxePlacesTotals] = useState(3)
  const [cotxeNotes, setCotxeNotes] = useState('')
  const [cotxeEntryId, setCotxeEntryId] = useState<string | null>(null)

  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null)

  const selectedRefValue = useRef(selectedRef)
  useEffect(() => {
    selectedRefValue.current = selectedRef
  }, [selectedRef])

  const showFeedback = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    setFeedback({ text, type })
    setTimeout(() => setFeedback(null), 4000)
  }, [])

  const syncFormFromDetail = useCallback((d: ClubCarpoolEventDetail) => {
    if (d.meu_estat) {
      setTransportTipus(d.meu_estat.transport_tipus || 'propi')
      setCotxeOrigen(d.meu_estat.cotxe_origen || '')
      setCotxeHora(d.meu_estat.cotxe_hora || '')
      setCotxePlacesTotals(d.meu_estat.cotxe_places_totals || 3)
      setCotxeNotes(d.meu_estat.cotxe_notes || '')
      setCotxeEntryId(d.meu_estat.cotxe_entry_id || null)
    } else {
      setTransportTipus('propi')
      setCotxeOrigen('')
      setCotxeHora('')
      setCotxePlacesTotals(3)
      setCotxeNotes('')
      setCotxeEntryId(null)
    }
  }, [])

  const loadEvents = useCallback(async (tipusFilter = filterTipus, preserveSelection = true) => {
    setLoadingEvents(true)
    try {
      const list = await listClubCarpoolEvents(tipusFilter)
      setEvents(list)

      const qTipus = searchParams.get('tipus') as ClubCarpoolEventType | null
      const qEventId = searchParams.get('eventId')
      const currentSelected = selectedRefValue.current
      if (qTipus && qEventId && list.some(e => e.tipus === qTipus && e.event_id === qEventId)) {
        setSelectedRef({ tipus: qTipus, eventId: qEventId })
      } else if (preserveSelection && currentSelected && list.some(e => e.tipus === currentSelected.tipus && e.event_id === currentSelected.eventId)) {
        // Keep current
      } else if (list.length > 0) {
        setSelectedRef({ tipus: list[0].tipus, eventId: list[0].event_id })
      } else {
        setSelectedRef(null)
        setDetail(null)
      }
    } catch (err: unknown) {
      showFeedback(getApiErrorMessage(err, t('clubCarpool.loadEventsError')), 'error')
    } finally {
      setLoadingEvents(false)
    }
  }, [filterTipus, searchParams, showFeedback, t])

  const loadDetail = useCallback(async (tipus: ClubCarpoolEventType, eventId: string) => {
    setLoadingDetail(true)
    try {
      const d = await getClubCarpoolEventDetail(tipus, eventId)
      setDetail(d)
      syncFormFromDetail(d)
    } catch (err: unknown) {
      showFeedback(getApiErrorMessage(err, t('clubCarpool.loadDetailError')), 'error')
    } finally {
      setLoadingDetail(false)
    }
  }, [showFeedback, syncFormFromDetail, t])

  useEffect(() => {
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return loadEvents(filterTipus, false)
    })
    return () => {
      cancelled = true
    }
  }, [filterTipus, loadEvents])

  const selectedTipus = selectedRef?.tipus
  const selectedEventId = selectedRef?.eventId
  useEffect(() => {
    if (!selectedTipus || !selectedEventId) return
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return loadDetail(selectedTipus, selectedEventId)
    })
    return () => {
      cancelled = true
    }
  }, [selectedTipus, selectedEventId, loadDetail])

  const filteredEvents = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    if (!q) return events
    return events.filter(
      e =>
        e.titol.toLowerCase().includes(q) ||
        e.ubicacio.toLowerCase().includes(q) ||
        e.esport.toLowerCase().includes(q)
    )
  }, [events, searchQuery])

  const selectEvent = (ev: ClubCarpoolEventItem) => {
    setSelectedRef({ tipus: ev.tipus, eventId: ev.event_id })
    setSearchParams({ tipus: ev.tipus, eventId: ev.event_id }, { replace: true })
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedRef) return
    if ((transportTipus === 'ofereix_cotxe' || transportTipus === 'pendent_cotxe') && !cotxeOrigen.trim()) {
      showFeedback(t('clubCarpool.originRequired'), 'error')
      return
    }
    setSaving(true)
    try {
      const updated = await upsertMyClubCarpool(selectedRef.tipus, selectedRef.eventId, {
        transport_tipus: transportTipus,
        cotxe_origen: cotxeOrigen.trim(),
        cotxe_hora: cotxeHora.trim(),
        cotxe_places_totals: cotxePlacesTotals,
        cotxe_notes: cotxeNotes.trim(),
        cotxe_entry_id: cotxeEntryId
      })
      setDetail(updated)
      syncFormFromDetail(updated)
      await loadEvents(filterTipus, true)
      showFeedback(t('clubCarpool.savedSuccess'))
    } catch (err: unknown) {
      showFeedback(getApiErrorMessage(err, t('clubCarpool.saveError')), 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleQuickJoinCar = async (carEntryId: string) => {
    if (!selectedRef) return
    setSaving(true)
    try {
      const updated = await upsertMyClubCarpool(selectedRef.tipus, selectedRef.eventId, {
        transport_tipus: 'passatger',
        cotxe_entry_id: carEntryId
      })
      setDetail(updated)
      syncFormFromDetail(updated)
      await loadEvents(filterTipus, true)
      showFeedback(t('clubCarpool.joinedCarSuccess'))
    } catch (err: unknown) {
      showFeedback(getApiErrorMessage(err, t('clubCarpool.joinCarError')), 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleRemoveCarpool = async () => {
    if (!selectedRef) return
    setSaving(true)
    try {
      await deleteMyClubCarpool(selectedRef.tipus, selectedRef.eventId)
      await loadDetail(selectedRef.tipus, selectedRef.eventId)
      await loadEvents(filterTipus, true)
      showFeedback(t('clubCarpool.resetSuccess'))
    } catch (err: unknown) {
      showFeedback(getApiErrorMessage(err, t('clubCarpool.resetError')), 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleManualAssign = async (entryId: string, driverEntryId: string) => {
    if (!selectedRef || !driverEntryId) return
    try {
      await assignClubCarpoolManual(selectedRef.tipus, selectedRef.eventId, entryId, driverEntryId)
      await loadDetail(selectedRef.tipus, selectedRef.eventId)
      await loadEvents(filterTipus, true)
      showFeedback(t('clubCarpool.assignedSuccess'))
    } catch (err: unknown) {
      showFeedback(getApiErrorMessage(err, t('clubCarpool.assignError')), 'error')
    }
  }

  const handleRespondRequest = async (entryId: string, accio: 'acceptar' | 'rebutjar') => {
    if (!selectedRef) return
    setSaving(true)
    try {
      await respondClubCarpoolRequest(selectedRef.tipus, selectedRef.eventId, entryId, accio)
      await loadDetail(selectedRef.tipus, selectedRef.eventId)
      await loadEvents(filterTipus, true)
      showFeedback(accio === 'acceptar' ? t('clubCarpool.acceptedSuccess') : t('clubCarpool.rejectedSuccess'))
    } catch (err: unknown) {
      showFeedback(getApiErrorMessage(err, t('clubCarpool.respondError')), 'error')
    } finally {
      setSaving(false)
    }
  }

  const selectorCars = useMemo(() => {
    if (!detail) return []
    return detail.cotxes.map(c => ({
      inscripcio_id: c.entry_id,
      nom_curt: c.nom,
      cotxe_origen: c.cotxe_origen,
      cotxe_hora: c.cotxe_hora,
      cotxe_places_totals: c.cotxe_places_totals,
      places_lliures: c.places_lliures,
      cotxe_notes: c.cotxe_notes
    }))
  }, [detail])

  return (
    <div className="space-y-6 pb-12">
      {/* Toast */}
      {feedback && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-lg border text-sm font-bold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 text-rose-600" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="glass-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-extrabold mb-2">
            <Car className="w-3.5 h-3.5" /> {t('clubCarpool.badge')}
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-text-primary tracking-tight">{t('clubCarpool.title')}</h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1 max-w-2xl">
            {t('clubCarpool.subtitle')}
          </p>
        </div>

        {/* Filter pills */}
        <div className="flex flex-wrap items-center gap-1.5 bg-bg-surface p-1 rounded-2xl border border-border self-start md:self-auto">
          {(
            [
              { id: '', label: t('clubCarpool.filterAll') },
              { id: 'sortida', label: t('clubCarpool.filterSortides') },
              { id: 'cursa', label: t('clubCarpool.filterCurses') },
              { id: 'training_camp', label: t('clubCarpool.filterCamps') }
            ] as const
          ).map(tab => (
            <button
              key={tab.id || 'all'}
              type="button"
              onClick={() => setFilterTipus(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                filterTipus === tab.id
                  ? 'bg-brand-500 text-white shadow-xs'
                  : 'text-text-secondary hover:bg-bg-hover'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Events List */}
        <div className="lg:col-span-4 space-y-3">
          <div className="glass-card p-3">
            <div className="relative">
              <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={t('clubCarpool.searchPlaceholder')}
                className="w-full pl-9 pr-3 py-2 bg-bg-surface border border-border rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
          </div>

          {loadingEvents ? (
            <div className="glass-card p-8 text-center text-text-muted text-xs">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-brand-500" />
              {t('clubCarpool.loadingEvents')}
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="glass-card p-8 text-center text-text-muted space-y-2">
              <Car className="w-10 h-10 mx-auto text-text-muted/40" />
              <p className="text-xs font-bold text-text-primary">
                {filterTipus === 'training_camp'
                  ? t('clubCarpool.emptyCampsTitle')
                  : t('clubCarpool.emptyEventsTitle')}
              </p>
              <p className="text-[11px] text-text-muted">
                {filterTipus === 'training_camp'
                  ? t('clubCarpool.emptyCampsDesc')
                  : t('clubCarpool.emptyEventsDesc')}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredEvents.map(ev => {
                const selected = selectedRef?.tipus === ev.tipus && selectedRef?.eventId === ev.event_id
                const badgeClass = EVENT_TYPE_BADGE_CLASS[ev.tipus]
                return (
                  <button
                    key={`${ev.tipus}-${ev.event_id}`}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => selectEvent(ev)}
                    className={`w-full text-left rounded-2xl p-3.5 transition-all space-y-2 relative ${
                      selected
                        ? 'bg-brand-50 border-2 border-brand-500 border-l-[5px] border-l-brand-600 shadow-md ring-2 ring-brand-500/20'
                        : 'bg-white/85 hover:bg-white border border-border hover:border-slate-300 shadow-xs opacity-90 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${badgeClass}`}>
                        {t(`clubCarpool.eventTypes.${ev.tipus}`)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {selected && (
                          <span className="bg-brand-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                            {t('clubCarpool.activePill')}
                          </span>
                        )}
                        <span className="text-[11px] font-bold text-text-muted">
                          {new Date(ev.data_hora).toLocaleDateString(getDateLocale(i18n.language), { day: 'numeric', month: 'short' })}
                        </span>
                      </div>
                    </div>

                    <p className={`text-sm font-black leading-snug ${selected ? 'text-brand-900' : 'text-text-primary'}`}>
                      {ev.titol}
                    </p>
                    {ev.ubicacio && (
                      <p className="text-[11px] text-text-muted flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 shrink-0" /> {ev.ubicacio}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] font-extrabold">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {t('clubCarpool.freeSeatsPill', { count: ev.places_lliures })}
                      </span>
                      {ev.pendents_count > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                          {t('clubCarpool.seekingPill', { count: ev.pendents_count })}
                        </span>
                      )}
                      {ev.meu_transport && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                          {t(`clubCarpool.myTransport.${ev.meu_transport}`)}
                        </span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Right: Event Detail & Carpool Board */}
        <div className="lg:col-span-8 space-y-5">
          {loadingDetail ? (
            <div className="glass-card p-12 text-center text-text-muted">
              <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-brand-500" />
              <p className="text-xs font-semibold">{t('clubCarpool.loadingDetail')}</p>
            </div>
          ) : !detail ? (
            <div className="glass-card p-12 text-center text-text-muted text-xs">
              {t('clubCarpool.selectEventPrompt')}
            </div>
          ) : (
            <>
              {/* Event Header Card */}
              <div className="glass-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${EVENT_TYPE_BADGE_CLASS[detail.event.tipus]}`}>
                      {t(`clubCarpool.eventTypes.${detail.event.tipus}`)}
                    </span>
                    <span className="text-xs font-bold text-text-muted flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-brand-500" />
                      {new Date(detail.event.data_hora).toLocaleDateString(getDateLocale(i18n.language), {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric'
                      })}
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-black text-text-primary">{detail.event.titol}</h2>
                  {detail.event.ubicacio && (
                    <p className="text-xs text-text-muted flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" /> {detail.event.ubicacio}
                    </p>
                  )}
                </div>

                {detail.event.tipus === 'sortida' ? (
                  <Link
                    to={`/club/sortides/${detail.event.event_id}`}
                    className="px-3.5 py-2 rounded-xl border border-border bg-bg-surface hover:bg-bg-hover text-xs font-extrabold text-text-primary inline-flex items-center gap-1.5 self-start sm:self-auto"
                  >
                    <Compass className="w-4 h-4 text-brand-500" />
                    <span>{t('clubCarpool.viewSortida')}</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                ) : detail.event.tipus === 'cursa' ? (
                  <Link
                    to="/team-races"
                    className="px-3.5 py-2 rounded-xl border border-border bg-bg-surface hover:bg-bg-hover text-xs font-extrabold text-text-primary inline-flex items-center gap-1.5 self-start sm:self-auto"
                  >
                    <Trophy className="w-4 h-4 text-amber-500" />
                    <span>{t('clubCarpool.viewRace')}</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                ) : detail.event.tipus === 'training_camp' ? (
                  <Link
                    to={`/club/camps/${detail.event.event_id}`}
                    className="px-3.5 py-2 rounded-xl border border-border bg-bg-surface hover:bg-bg-hover text-xs font-extrabold text-text-primary inline-flex items-center gap-1.5 self-start sm:self-auto"
                  >
                    <Mountain className="w-4 h-4 text-indigo-500" />
                    <span>{t('clubCarpool.viewCamp')}</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                ) : null}
              </div>

              {/* My Transport Selector Card */}
              <form onSubmit={handleSave} className="glass-card p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-text-primary flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-brand-500" />
                      {t('clubCarpool.myTransportTitle')}
                    </h3>
                    <p className="text-xs text-text-muted">
                      {detail.meu_estat?.alerta_sense_cotxe
                        ? t('clubCarpool.statusDriverCancelled')
                        : detail.meu_estat?.conductor_nom && detail.meu_estat?.estat_solicitud === 'pendent'
                        ? t('clubCarpool.statusPendingApproval', { name: detail.meu_estat.conductor_nom })
                        : detail.meu_estat?.conductor_nom
                        ? t('clubCarpool.statusAccepted', { name: detail.meu_estat.conductor_nom })
                        : t('clubCarpool.statusDefault')}
                    </p>
                  </div>
                  {detail.meu_estat && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleRemoveCarpool}
                      title={t('clubCarpool.resetBtnTitle')}
                      className="px-2.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t('clubCarpool.resetBtn')}</span>
                    </button>
                  )}
                </div>

                <ClubCarpoolSelector
                  cotxes={selectorCars}
                  myInscripcioId={detail.meu_estat?.entry_id}
                  eventLabel={
                    detail.event.tipus === 'cursa'
                      ? t('clubCarpool.eventLabelRace')
                      : detail.event.tipus === 'training_camp'
                      ? t('clubCarpool.eventLabelCamp')
                      : t('clubCarpool.eventLabelOuting')
                  }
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
                  cotxeInscripcioId={cotxeEntryId}
                  onChangeCotxeInscripcioId={setCotxeEntryId}
                />

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn-primary px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-sm disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    <span>{t('clubCarpool.saveBtn')}</span>
                  </button>
                </div>
              </form>

              {/* Available Cars & Pending People */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Drivers */}
                <div className="glass-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-emerald-900 flex items-center gap-1.5">
                      <Car className="w-4 h-4 text-emerald-600" />
                      {t('clubCarpool.offeredCarsTitle', { count: detail.cotxes.length })}
                    </h3>
                    <span className="text-[11px] font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      {t('clubCarpool.totalFreeSeats', { count: detail.event.places_lliures })}
                    </span>
                  </div>

                  {detail.cotxes.length === 0 ? (
                    <p className="text-xs text-text-muted italic py-2">
                      {t('clubCarpool.noCarsOffered')}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {detail.cotxes.map(car => {
                        const isMine = detail.meu_estat?.entry_id === car.entry_id
                        const isPassengerHere = detail.meu_estat?.cotxe_entry_id === car.entry_id
                        return (
                          <div key={car.entry_id} className="p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-2 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="font-black text-slate-900 flex items-center gap-1.5">
                                  <span>{car.nom}</span>
                                  {car.tipus === 'extern' && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-black uppercase">
                                      {t('clubCarpool.externBadge')}
                                    </span>
                                  )}
                                </p>
                                <p className="text-[11px] font-bold text-emerald-800 mt-0.5">
                                  {t('clubCarpool.departsFrom', { origin: car.cotxe_origen || t('clubCarpool.unspecified') })}
                                  {car.cotxe_hora ? ` · 🕒 ${car.cotxe_hora}` : ''}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {car.usuari_id && !isMine && (
                                  <Link
                                    to={`/missatges?to=${car.usuari_id}`}
                                    title={t('clubCarpool.messageUserTitle', { name: car.nom })}
                                    className="px-2 py-0.5 rounded-lg bg-white hover:bg-indigo-50 border border-emerald-200 text-indigo-700 font-bold text-[11px] inline-flex items-center gap-1"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                  </Link>
                                )}
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                                    car.places_lliures > 0
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {t('clubCarpool.carFreeSeats', { free: car.places_lliures, total: car.cotxe_places_totals })}
                                </span>
                              </div>
                            </div>

                            {car.solicituds_pendents > 0 && (
                              <div className="px-2.5 py-1 rounded-xl bg-amber-100/80 border border-amber-300 text-amber-950 text-[11px] font-extrabold">
                                {car.solicituds_pendents === 1
                                  ? t('clubCarpool.pendingRequestsOne', { count: car.solicituds_pendents })
                                  : t('clubCarpool.pendingRequestsMany', { count: car.solicituds_pendents })}
                              </div>
                            )}

                            {car.cotxe_notes && (
                              <p className="text-[11px] text-slate-600 bg-white/80 px-2.5 py-1.5 rounded-xl border border-emerald-100">
                                📝 {car.cotxe_notes}
                              </p>
                            )}

                            {/* Passengers */}
                            <div className="space-y-1.5">
                              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                                <Users className="w-3 h-3" /> {t('clubCarpool.passengersTitle', { count: car.passatgers.length })}
                              </p>
                              {car.passatgers.length === 0 ? (
                                <p className="text-[11px] text-slate-400 italic">{t('clubCarpool.noPassengers')}</p>
                              ) : (
                                <div className="space-y-1.5">
                                  {car.passatgers.map(p => {
                                    const isPending = p.estat_solicitud === 'pendent'
                                    const canApprove = isMine || canManage
                                    return (
                                      <div
                                        key={p.entry_id}
                                        className={`px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-2 ${
                                          isPending
                                            ? 'bg-amber-50 border-amber-300 text-amber-950'
                                            : 'bg-white border-emerald-200 text-slate-800'
                                        }`}
                                      >
                                        <span className="text-[11px] font-bold truncate">
                                          {isPending ? '⏳ ' : '✓ '}
                                          {p.nom}
                                          {isPending && <span className="text-[10px] font-normal ml-1">{t('clubCarpool.pendingTag')}</span>}
                                        </span>

                                        <div className="flex items-center gap-1 shrink-0">
                                          {isPending && canApprove && (
                                            <>
                                              <button
                                                type="button"
                                                disabled={saving}
                                                onClick={() => void handleRespondRequest(p.entry_id, 'acceptar')}
                                                title={t('clubCarpool.acceptTitle')}
                                                className="px-2 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black inline-flex items-center gap-0.5"
                                              >
                                                <Check className="w-3 h-3" /> {t('clubCarpool.acceptBtn')}
                                              </button>
                                              <button
                                                type="button"
                                                disabled={saving}
                                                onClick={() => void handleRespondRequest(p.entry_id, 'rebutjar')}
                                                title={t('clubCarpool.rejectTitle')}
                                                className="px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-black inline-flex items-center gap-0.5"
                                              >
                                                <X className="w-3 h-3" /> {t('clubCarpool.rejectBtn')}
                                              </button>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                              )}
                            </div>

                            {!isMine && !isPassengerHere && car.places_lliures > 0 && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleQuickJoinCar(car.entry_id)}
                                className="w-full py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black transition disabled:opacity-50"
                              >
                                {t('clubCarpool.requestSeatBtn')}
                              </button>
                            )}
                            {isPassengerHere && (
                              <p className={`text-[11px] font-black ${detail.meu_estat?.estat_solicitud === 'pendent' ? 'text-amber-700' : 'text-indigo-700'}`}>
                                {detail.meu_estat?.estat_solicitud === 'pendent'
                                  ? t('clubCarpool.passengerPending')
                                  : t('clubCarpool.passengerConfirmed')}
                              </p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                {/* People looking for a car */}
                <div className="glass-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-amber-950 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-amber-600" />
                      {t('clubCarpool.seekingCarsTitle', { count: detail.pendents.length })}
                    </h3>
                  </div>

                  {detail.pendents.length === 0 ? (
                    <p className="text-xs text-text-muted italic py-2">
                      {t('clubCarpool.nobodySeeking')}
                    </p>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      {detail.pendents.map(p => (
                        <div key={p.entry_id} className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-black text-slate-900 flex items-center gap-1.5">
                              <span>{p.nom}</span>
                              {p.tipus === 'extern' && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-200 text-amber-900 text-[9px] font-black uppercase">
                                  {t('clubCarpool.externBadge')}
                                </span>
                              )}
                            </p>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {p.usuari_id && p.usuari_id !== user?.id && (
                                <Link
                                  to={`/missatges?to=${p.usuari_id}`}
                                  title={t('clubCarpool.messageUserTitle', { name: p.nom })}
                                  className="px-2 py-0.5 rounded-lg bg-white hover:bg-indigo-50 border border-amber-300 text-indigo-700 text-[11px] font-bold inline-flex items-center gap-1"
                                >
                                  <MessageSquare className="w-3 h-3" />
                                </Link>
                              )}
                              {p.alerta_sense_cotxe && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-black">
                                  {t('clubCarpool.driverDroppedBadge')}
                                </span>
                              )}
                            </div>
                          </div>

                          <p className="text-[11px] font-extrabold text-amber-900">
                            {t('clubCarpool.seekingFrom', { origin: p.cotxe_origen || t('clubCarpool.unspecified') })}
                          </p>
                          {p.cotxe_notes && (
                            <p className="text-[11px] text-amber-800 bg-white/80 px-2.5 py-1 rounded-lg border border-amber-200">
                              {p.cotxe_notes}
                            </p>
                          )}

                          {canManage && detail.cotxes.some(c => c.places_lliures > 0) && (
                            <select
                              defaultValue=""
                              onChange={e => {
                                if (e.target.value) void handleManualAssign(p.entry_id, e.target.value)
                              }}
                              className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold text-slate-800 mt-1"
                            >
                              <option value="">{t('clubCarpool.manualAssignPlaceholder')}</option>
                              {detail.cotxes
                                .filter(c => c.places_lliures > 0)
                                .map(c => (
                                  <option key={c.entry_id} value={c.entry_id}>
                                    {t('clubCarpool.manualAssignOption', {
                                      name: c.nom,
                                      origin: c.cotxe_origen,
                                      free: c.places_lliures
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
            </>
          )}
        </div>
      </div>
    </div>
  )
}
