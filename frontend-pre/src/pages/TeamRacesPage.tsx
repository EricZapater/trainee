import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useDialog } from '../context/DialogContext'
import { getDateLocale } from '../i18n'
import { getApiErrorMessage } from '../utils/errors'
import { useAuth } from '../context/AuthContext'
import { safeExternalUrl } from '../utils/url'
import api from '../api/client'
import {
  getClubCarpoolEventDetail,
  type ClubCarpoolEventDetail,
  type ClubCarpoolTransportType
} from '../api/clubCarpool'
import { ClubCarpoolSelector } from '../components/ClubCarpoolSelector'
import { ClubGpxMapAndProfile } from '../components/ClubGpxMapAndProfile'
import {
  Trophy,
  MapPin,
  Calendar,
  Users,
  Car,
  Lock,
  Eye,
  EyeOff,
  Plus,
  X,
  Mountain,
  Search,
  CheckCircle2,
  Check,
  AlertTriangle,
  Loader2,
  ExternalLink,
  Trash2,
  UserMinus,
  Edit2,
  Upload,
  Map as MapIcon,
  ChevronUp
} from 'lucide-react'
import type { EsdevenimentEquip } from '../types'

interface RaceModalitatDraft {
  id: string
  nom: string
  color_hex: string
  distancia_km: number | ''
  desnivell_positiu: number | ''
  gpx_r2_key: string
  gpx_url: string
  enllac_extern: string
}

const MODALITY_COLORS = ['#ea580c', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899']

function makeBlankModality(idx: number, defaultName: string): RaceModalitatDraft {
  return {
    id: '',
    nom: defaultName,
    color_hex: MODALITY_COLORS[idx % MODALITY_COLORS.length],
    distancia_km: '',
    desnivell_positiu: '',
    gpx_r2_key: '',
    gpx_url: '',
    enllac_extern: ''
  }
}

export const TeamRacesPage: React.FC = () => {
  const { t, i18n } = useTranslation()
  const { confirm } = useDialog()
  const dateLocale = getDateLocale(i18n.language)
  const { user, isEntrenador, isAdmin } = useAuth()
  const canManage = isEntrenador || isAdmin

  const [races, setRaces] = useState<EsdevenimentEquip[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [expandedMapRaceIds, setExpandedMapRaceIds] = useState<Record<string, boolean>>({})

  // Join modal state
  const [selectedRaceForJoin, setSelectedRaceForJoin] = useState<EsdevenimentEquip | null>(null)
  const [tipusObjectiu, setTipusObjectiu] = useState<'A' | 'B' | 'C'>('A')
  const [selectedModalitatId, setSelectedModalitatId] = useState<string>('')
  const [kms, setKms] = useState<number>(0)
  const [visibilitatEquip, setVisibilitatEquip] = useState<boolean>(true)
  const [submittingJoin, setSubmittingJoin] = useState<boolean>(false)

  // Unified carpool state inside Join Modal
  const [joinCarpoolDetail, setJoinCarpoolDetail] = useState<ClubCarpoolEventDetail | null>(null)
  const [loadingJoinCarpool, setLoadingJoinCarpool] = useState<boolean>(false)
  const [transportTipus, setTransportTipus] = useState<ClubCarpoolTransportType>('propi')
  const [cotxeOrigen, setCotxeOrigen] = useState<string>('')
  const [cotxeHora, setCotxeHora] = useState<string>('')
  const [cotxePlacesTotals, setCotxePlacesTotals] = useState<number>(3)
  const [cotxeNotes, setCotxeNotes] = useState<string>('')
  const [cotxeEntryId, setCotxeEntryId] = useState<string | null>(null)

  // Create / Edit Race Modal
  const [raceModalOpen, setRaceModalOpen] = useState(false)
  const [editingRaceId, setEditingRaceId] = useState<string | null>(null)
  const [submittingCreate, setSubmittingCreate] = useState(false)
  const [uploadingGpxIdx, setUploadingGpxIdx] = useState<number | null>(null)
  const [raceForm, setRaceForm] = useState({
    nom: '',
    data: '',
    poblacio: '',
    enllac_oficial: '',
    notes_equip: ''
  })
  const [modalitatsDraft, setModalitatsDraft] = useState<RaceModalitatDraft[]>(() => [
    makeBlankModality(0, t('teamRaces.defaultModalityPrimary'))
  ])

  const showToast = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type })
    setTimeout(() => setToastMessage(null), 3500)
  }, [])

  const loadTeamRaces = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get<EsdevenimentEquip[]>('/competicions/equip')
      setRaces(res.data || [])
    } catch (e: unknown) {
      showToast(getApiErrorMessage(e, t('teamRaces.errorLoadingRaces')), 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast, t])

  useEffect(() => {
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return loadTeamRaces()
    })
    return () => {
      cancelled = true
    }
  }, [loadTeamRaces])

  const filteredRaces = useMemo(() => {
    return races.filter(r => {
      const q = searchQuery.toLowerCase().trim()
      if (!q) return true
      const nom = r.nom || ''
      const loc = r.poblacio || r.localitzacio || ''
      const notes = r.notes_equip || ''
      const modMatch = (r.modalitats || []).some(m => m.nom.toLowerCase().includes(q))
      return (
        nom.toLowerCase().includes(q) ||
        loc.toLowerCase().includes(q) ||
        notes.toLowerCase().includes(q) ||
        modMatch
      )
    })
  }, [races, searchQuery])

  const getUserParticipation = (race: EsdevenimentEquip) => {
    if (race.user_participant) return race.user_participant
    const list = race.atletes || race.participants || []
    return list.find(a => (a.atleta_id || a.usuari_id) === user?.id)
  }

  const openJoinModal = async (race: EsdevenimentEquip) => {
    setSelectedRaceForJoin(race)
    const existing = getUserParticipation(race)
    const mods = race.modalitats || []

    if (existing) {
      const obj = (existing.tipus_objectiu || existing.objectiu || 'A') as 'A' | 'B' | 'C'
      setTipusObjectiu(['A', 'B', 'C'].includes(obj) ? obj : 'A')
      const initModId = existing.modalitat_id || mods[0]?.id || ''
      setSelectedModalitatId(initModId)
      const matchedMod = mods.find(m => m.id === initModId)
      setKms(existing.kms || matchedMod?.distancia_km || race.kms || race.distancia_km || 0)
      setVisibilitatEquip(existing.privacitat ? existing.privacitat === 'equip' : !existing.es_privada)
    } else {
      const firstMod = mods[0]
      setSelectedModalitatId(firstMod?.id || '')
      setKms(firstMod?.distancia_km || race.kms || race.distancia_km || 0)
      setTipusObjectiu('A')
      setVisibilitatEquip(true)
    }

    // Carregar detall unificat del carpooling per aquesta cursa
    setJoinCarpoolDetail(null)
    setLoadingJoinCarpool(true)
    try {
      const detail = await getClubCarpoolEventDetail('cursa', race.id)
      setJoinCarpoolDetail(detail)
      if (detail.meu_estat) {
        setTransportTipus(detail.meu_estat.transport_tipus || 'propi')
        setCotxeOrigen(detail.meu_estat.cotxe_origen || '')
        setCotxeHora(detail.meu_estat.cotxe_hora || '')
        setCotxePlacesTotals(detail.meu_estat.cotxe_places_totals || 3)
        setCotxeNotes(detail.meu_estat.cotxe_notes || '')
        setCotxeEntryId(detail.meu_estat.cotxe_entry_id || null)
      } else {
        setTransportTipus('propi')
        setCotxeOrigen('')
        setCotxeHora('')
        setCotxePlacesTotals(3)
        setCotxeNotes('')
        setCotxeEntryId(null)
      }
    } catch {
      setTransportTipus('propi')
      setCotxeOrigen('')
      setCotxeHora('')
      setCotxePlacesTotals(3)
      setCotxeNotes('')
      setCotxeEntryId(null)
    } finally {
      setLoadingJoinCarpool(false)
    }
  }

  const handleJoinRace = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedRaceForJoin) return

    if ((transportTipus === 'ofereix_cotxe' || transportTipus === 'pendent_cotxe') && !cotxeOrigen.trim()) {
      showToast(t('teamRaces.errorMissingOrigin'), 'error')
      return
    }

    setSubmittingJoin(true)
    try {
      const mods = selectedRaceForJoin.modalitats || []
      const chosenMod = mods.find(m => m.id === selectedModalitatId)
      const resolvedKms = chosenMod ? chosenMod.distancia_km : kms

      const payload = {
        estat: 'inscrit',
        objectiu: tipusObjectiu,
        tipus_objectiu: tipusObjectiu,
        modalitat_id: selectedModalitatId || null,
        kms: resolvedKms,
        privacitat: visibilitatEquip ? 'equip' : 'privat',
        visibilitat_equip: visibilitatEquip,
        transport_tipus: transportTipus,
        cotxe_origen: cotxeOrigen.trim(),
        cotxe_hora: cotxeHora.trim(),
        cotxe_places_totals: cotxePlacesTotals,
        cotxe_notes: cotxeNotes.trim(),
        cotxe_entry_id: cotxeEntryId,
        disposa_cotxe: transportTipus === 'ofereix_cotxe',
        places_lliures: transportTipus === 'ofereix_cotxe' ? cotxePlacesTotals : 0,
        ciutat_origen: cotxeOrigen.trim() || undefined
      }
      await api.post(`/competicions/equip/${selectedRaceForJoin.id}/join`, payload)
      showToast(t('teamRaces.toastJoinSaved'))
      setSelectedRaceForJoin(null)
      await loadTeamRaces()
    } catch (e: unknown) {
      showToast(getApiErrorMessage(e, t('teamRaces.errorJoinRace')), 'error')
    } finally {
      setSubmittingJoin(false)
    }
  }

  const handleLeaveRace = async (raceId: string, nom: string) => {
    if (!(await confirm({ message: t('teamRaces.confirmLeaveRace', { name: nom }), variant: 'warning' }))) return
    try {
      await api.delete(`/competicions/equip/${raceId}/leave`)
      showToast(t('teamRaces.toastLeftRace'))
      await loadTeamRaces()
    } catch (e: unknown) {
      showToast(getApiErrorMessage(e, t('teamRaces.errorLeaveRace')), 'error')
    }
  }

  const handleDeleteRace = async (raceId: string, nom: string) => {
    if (!(await confirm({ message: t('teamRaces.confirmDeleteRace', { name: nom }), variant: 'danger' }))) return
    try {
      await api.delete(`/competicions/equip/${raceId}`)
      showToast(t('teamRaces.toastRaceDeleted'))
      await loadTeamRaces()
    } catch (e: unknown) {
      showToast(getApiErrorMessage(e, t('teamRaces.errorDeleteRace')), 'error')
    }
  }

  const openCreateModal = () => {
    setEditingRaceId(null)
    setRaceForm({
      nom: '',
      data: '',
      poblacio: '',
      enllac_oficial: '',
      notes_equip: ''
    })
    setModalitatsDraft([
      {
        id: '',
        nom: t('teamRaces.defaultModalityLong'),
        color_hex: '#ea580c',
        distancia_km: 42,
        desnivell_positiu: 1800,
        gpx_r2_key: '',
        gpx_url: '',
        enllac_extern: ''
      }
    ])
    setRaceModalOpen(true)
  }

  const openEditModal = (race: EsdevenimentEquip) => {
    setEditingRaceId(race.id)
    setRaceForm({
      nom: race.nom || '',
      data: race.data || race.data_inici || '',
      poblacio: race.poblacio || race.localitzacio || '',
      enllac_oficial: race.enllac_oficial || race.web_oficial || '',
      notes_equip: race.notes_equip || ''
    })
    if (race.modalitats && race.modalitats.length > 0) {
      setModalitatsDraft(
        race.modalitats.map(m => ({
          id: m.id,
          nom: m.nom,
          color_hex: m.color_hex || '#ea580c',
          distancia_km: m.distancia_km ?? '',
          desnivell_positiu: m.desnivell_positiu ?? '',
          gpx_r2_key: m.gpx_r2_key || '',
          gpx_url: m.gpx_url || '',
          enllac_extern: m.enllac_extern || ''
        }))
      )
    } else {
      setModalitatsDraft([
        {
          id: '',
          nom: t('teamRaces.defaultModalityMainRoute'),
          color_hex: '#ea580c',
          distancia_km: race.kms ?? race.distancia_km ?? '',
          desnivell_positiu: race.desnivell ?? race.desnivell_positiu ?? '',
          gpx_r2_key: '',
          gpx_url: race.gpx_url || race.fitxer_gpx || '',
          enllac_extern: ''
        }
      ])
    }
    setRaceModalOpen(true)
  }

  const handleUploadModalityGpx = async (idx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadingGpxIdx(idx)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await api.post<{ url: string; r2_key: string; filename: string }>(
        '/competicions/equip/upload-gpx',
        fd,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      )
      setModalitatsDraft(prev =>
        prev.map((m, i) =>
          i === idx ? { ...m, gpx_r2_key: res.data.r2_key || '', gpx_url: res.data.url || '' } : m
        )
      )
      showToast(t('teamRaces.toastGpxUploaded'))
    } catch (err: unknown) {
      showToast(getApiErrorMessage(err, t('teamRaces.errorUploadGpx')), 'error')
    } finally {
      setUploadingGpxIdx(null)
    }
  }

  const handleSaveRaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!raceForm.nom.trim() || !raceForm.data) {
      showToast(t('teamRaces.errorRaceRequiredFields'), 'error')
      return
    }

    const cleanedModalitats = modalitatsDraft
      .filter(m => m.nom.trim() !== '')
      .map((m, i) => ({
        id: m.id || undefined,
        nom: m.nom.trim(),
        color_hex: m.color_hex || MODALITY_COLORS[i % MODALITY_COLORS.length],
        distancia_km: Number(m.distancia_km) || 0,
        desnivell_positiu: Number(m.desnivell_positiu) || 0,
        gpx_r2_key: m.gpx_r2_key,
        gpx_url: m.gpx_url,
        enllac_extern: m.enllac_extern.trim(),
        ordre: i + 1
      }))

    if (cleanedModalitats.length === 0) {
      showToast(t('teamRaces.errorMinOneModality'), 'error')
      return
    }

    setSubmittingCreate(true)
    try {
      const payload = {
        nom: raceForm.nom.trim(),
        data_inici: raceForm.data,
        data: raceForm.data,
        localitzacio: raceForm.poblacio.trim() || undefined,
        poblacio: raceForm.poblacio.trim() || undefined,
        web_oficial: raceForm.enllac_oficial.trim() || undefined,
        enllac_oficial: raceForm.enllac_oficial.trim() || undefined,
        notes_equip: raceForm.notes_equip.trim() || undefined,
        modalitats: cleanedModalitats
      }

      if (editingRaceId) {
        await api.put(`/competicions/equip/${editingRaceId}`, payload)
        showToast(t('teamRaces.toastRaceUpdated'))
      } else {
        await api.post('/competicions/equip', payload)
        showToast(t('teamRaces.toastRacePublished'))
      }
      setRaceModalOpen(false)
      await loadTeamRaces()
    } catch (e: unknown) {
      showToast(getApiErrorMessage(e, t('teamRaces.errorSaveRace')), 'error')
    } finally {
      setSubmittingCreate(false)
    }
  }

  const joinSelectorCars = useMemo(() => {
    if (!joinCarpoolDetail) return []
    return joinCarpoolDetail.cotxes.map(c => ({
      inscripcio_id: c.entry_id,
      nom_curt: c.nom,
      cotxe_origen: c.cotxe_origen,
      cotxe_hora: c.cotxe_hora,
      cotxe_places_totals: c.cotxe_places_totals,
      places_lliures: c.places_lliures,
      cotxe_notes: c.cotxe_notes
    }))
  }, [joinCarpoolDetail])

  return (
    <div className="space-y-6 pb-12">
      {/* Toast */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-lg border text-sm font-semibold flex items-center gap-2 animate-fade-in ${
            toastMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="glass-card p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold mb-2">
            <Trophy className="w-3.5 h-3.5" /> {t('teamRaces.badge')}
          </div>
          <h1 className="text-xl sm:text-2xl md:text-3xl font-black text-text-primary tracking-tight">{t('teamRaces.title')}</h1>
          <p className="text-text-secondary text-xs sm:text-sm mt-1 max-w-2xl">
            {t('teamRaces.subtitle')}
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-brand-500 hover:bg-brand-600 text-white shadow-sm flex items-center justify-center gap-2 transition-all shrink-0 self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          {t('teamRaces.proposeRaceBtn')}
        </button>
      </div>

      {/* Search Bar */}
      <div className="glass-card p-4 flex items-center justify-between gap-3">
        <div className="relative w-full max-w-md">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={t('teamRaces.searchPlaceholder')}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-8 py-2 bg-bg-surface border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <span className="text-xs text-text-muted font-bold hidden sm:inline-block">
          {filteredRaces.length === 1
            ? t('teamRaces.raceFoundOne', { count: filteredRaces.length })
            : t('teamRaces.raceFoundMany', { count: filteredRaces.length })}
        </span>
      </div>

      {/* Race Cards List */}
      {loading ? (
        <div className="glass-card p-12 text-center text-text-muted">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-brand-500 mb-3" />
          <p className="text-sm font-semibold">{t('teamRaces.loadingRaces')}</p>
        </div>
      ) : filteredRaces.length === 0 ? (
        <div className="glass-card p-12 text-center text-text-muted">
          <Trophy className="w-12 h-12 mx-auto text-text-muted/40 mb-3" />
          <h3 className="text-base font-bold text-text-primary">{t('teamRaces.emptyTitle')}</h3>
          <p className="text-xs text-text-muted mt-1 max-w-sm mx-auto">
            {searchQuery ? t('teamRaces.emptySearch') : t('teamRaces.emptySeason')}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredRaces.map(race => {
            const raceDate = race.data || race.data_inici || ''
            const raceLoc = race.poblacio || race.localitzacio || ''
            const raceWeb = race.enllac_oficial || race.web_oficial
            const mods = race.modalitats || []
            const athletes = race.atletes || race.participants || []
            const totalInscrits = race.total_inscrits ?? race.participants_count ?? athletes.length
            const userPart = getUserParticipation(race)
            const canEditOrDelete = canManage || (Boolean(user?.id) && race.creat_per === user?.id)
            const hasTracksOrLinks = mods.some(m => Boolean(m.gpx_r2_key || m.gpx_url || m.enllac_extern))
            const isMapOpen = Boolean(expandedMapRaceIds[race.id])

            return (
              <div key={race.id} className="glass-card p-4 sm:p-6 space-y-5 hover:shadow-lg transition-all">
                {/* Top Bar */}
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-border">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-lg sm:text-xl font-bold text-text-primary">{race.nom}</h2>
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                        <Users className="w-3.5 h-3.5" /> {t('teamRaces.clubAthletesCount', { count: totalInscrits })}
                      </span>
                      {userPart && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <Check className="w-3.5 h-3.5" /> {t('teamRaces.participatingBadge')}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs text-text-muted">
                      {raceDate && (
                        <span className="flex items-center gap-1 font-semibold text-text-secondary">
                          <Calendar className="w-3.5 h-3.5 text-brand-500" />
                          {new Date(raceDate + 'T00:00:00').toLocaleDateString(dateLocale, {
                            weekday: 'short',
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric'
                          })}
                        </span>
                      )}
                      {raceLoc && (
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-text-secondary" /> {raceLoc}
                        </span>
                      )}
                    </div>

                    {/* Modalitats pills */}
                    {mods.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {mods.map((m, i) => {
                          const color = m.color_hex || MODALITY_COLORS[i % MODALITY_COLORS.length]
                          return (
                            <span
                              key={m.id}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-border bg-bg-surface text-[11px] font-bold text-text-primary"
                            >
                              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                              <span>{m.nom}</span>
                              {(m.distancia_km > 0 || m.desnivell_positiu > 0) && (
                                <span className="text-text-muted font-semibold">
                                  · {m.distancia_km > 0 ? `${m.distancia_km} km` : ''}
                                  {m.desnivell_positiu > 0 ? ` +${m.desnivell_positiu}m` : ''}
                                </span>
                              )}
                              {m.total_inscrits > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-700 text-[10px]">
                                  {m.total_inscrits}
                                </span>
                              )}
                            </span>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {/* Action buttons */}
                  <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
                    {safeExternalUrl(raceWeb) && (
                      <a
                        href={safeExternalUrl(raceWeb)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-bg-surface hover:bg-bg-hover text-text-secondary border border-border flex items-center gap-1.5 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> {t('teamRaces.officialWebsite')}
                      </a>
                    )}

                    {hasTracksOrLinks && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedMapRaceIds(prev => ({ ...prev, [race.id]: !prev[race.id] }))
                        }
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-bg-hover hover:bg-border text-text-primary transition-colors flex items-center gap-1.5 border border-border"
                      >
                        {isMapOpen ? (
                          <ChevronUp className="w-3.5 h-3.5 text-brand-500" />
                        ) : (
                          <MapIcon className="w-3.5 h-3.5 text-brand-500" />
                        )}
                        <span>{isMapOpen ? t('teamRaces.hideMapGpx') : t('teamRaces.showMapGpx')}</span>
                      </button>
                    )}

                    <Link
                      to={`/club/cotxes?tipus=cursa&eventId=${race.id}`}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 flex items-center gap-1.5 transition-colors"
                    >
                      <Car className="w-3.5 h-3.5" />
                      <span>{t('teamRaces.carpoolBtn')}</span>
                      {(race.carpool_places_lliures ?? 0) > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                          {race.carpool_places_lliures}
                        </span>
                      )}
                    </Link>

                    {userPart ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => void openJoinModal(race)}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-sm flex items-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5" /> {t('teamRaces.modifyBtn')}
                        </button>
                        <button
                          onClick={() => handleLeaveRace(race.id, race.nom)}
                          title={t('teamRaces.leaveTitle')}
                          className="p-1.5 rounded-xl text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors"
                        >
                          <UserMinus className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => void openJoinModal(race)}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-brand-500 hover:bg-brand-600 text-white transition-all shadow-sm flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" /> {t('teamRaces.joinBtn')}
                      </button>
                    )}

                    {canEditOrDelete && (
                      <>
                        <button
                          onClick={() => openEditModal(race)}
                          title={t('teamRaces.editRaceTitle')}
                          className="p-1.5 rounded-xl text-xs font-semibold bg-bg-surface hover:bg-bg-hover text-text-muted hover:text-brand-600 border border-border transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteRace(race.id, race.nom)}
                          title={t('teamRaces.deleteRaceTitle')}
                          className="p-1.5 rounded-xl text-xs font-semibold bg-bg-surface hover:bg-rose-50 text-text-muted hover:text-rose-600 border border-border transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Expandable GPX Map & Elevation Profile */}
                {isMapOpen && mods.length > 0 && (
                  <ClubGpxMapAndProfile
                    modalitats={mods}
                    customFetchGpx={modId =>
                      api
                        .get(`/competicions/equip/${race.id}/modalitats/${modId}/gpx`, { responseType: 'text' })
                        .then(r => r.data)
                    }
                    emptyMessage={t('teamRaces.emptyGpx')}
                  />
                )}

                {/* Carpool summary strip if active */}
                {((race.carpool_places_lliures ?? 0) > 0 || (race.carpool_pendents_count ?? 0) > 0) && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {(race.carpool_places_lliures ?? 0) > 0 && (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                        {t('teamRaces.carpoolSeatsAvailable', { count: race.carpool_places_lliures })}
                      </span>
                    )}
                    {(race.carpool_pendents_count ?? 0) > 0 && (
                      <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold">
                        {t('teamRaces.carpoolSeeking', { count: race.carpool_pendents_count })}
                      </span>
                    )}
                  </div>
                )}

                {/* Coach notes */}
                {race.notes_equip && (
                  <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                    <Trophy className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-amber-950">{t('teamRaces.teamNotesTitle')}</p>
                      <p className="mt-0.5 leading-relaxed">{race.notes_equip}</p>
                    </div>
                  </div>
                )}

                {/* Athletes in race */}
                <div>
                  <h3 className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-2.5">
                    {t('teamRaces.registeredTeammatesTitle')}
                  </h3>
                  {athletes.length === 0 ? (
                    <p className="text-xs text-text-muted italic">{t('teamRaces.noRegistrations')}</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {athletes.map((atl, idx) => {
                        const isPrivada = atl.es_privada ?? (atl.privacitat === 'privat')
                        if (isPrivada && !canManage && (atl.atleta_id || atl.usuari_id) !== user?.id) return null

                        const nomComplet = atl.nom || t('teamRaces.athleteFallback')
                        const atlKms = atl.kms ?? race.kms ?? race.distancia_km
                        const obj = atl.tipus_objectiu || atl.objectiu || 'A'
                        const transp = atl.transport_tipus || (atl.comparteix_transport || atl.disposa_cotxe ? 'ofereix_cotxe' : 'propi')
                        const origen = atl.cotxe_origen || atl.ciutat_origen_transport || atl.ciutat_origen || ''

                        return (
                          <div
                            key={idx}
                            className={`p-3 rounded-xl border flex items-center justify-between gap-2.5 ${
                              isPrivada ? 'bg-rose-50/40 border-rose-200' : 'bg-bg-surface border-border'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-full bg-brand-50 text-brand-600 font-bold text-xs flex items-center justify-center shrink-0">
                                {nomComplet.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-text-primary truncate flex items-center gap-1">
                                  {nomComplet}
                                  {isPrivada && (
                                    <span title={t('teamRaces.privateInscriptionTitle')}>
                                      <Lock className="w-3 h-3 text-rose-500" />
                                    </span>
                                  )}
                                </p>
                                <p className="text-[11px] text-text-muted truncate">
                                  {atl.modalitat_nom ? (
                                    <span className="font-semibold" style={{ color: atl.modalitat_color || undefined }}>
                                      {atl.modalitat_nom}
                                    </span>
                                  ) : atlKms ? (
                                    `${atlKms} km`
                                  ) : (
                                    t('teamRaces.raceFallback')
                                  )}{' '}
                                  • {t('teamRaces.objectiveShort', { obj })}
                                </p>
                              </div>
                            </div>

                            {transp === 'ofereix_cotxe' && (
                              <span
                                className="flex items-center gap-1 text-[11px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-md border border-emerald-200 shrink-0 max-w-[125px]"
                                title={origen ? t('teamRaces.offersCarFrom', { origin: origen }) : t('teamRaces.offersCar')}
                              >
                                <Car className="w-3 h-3 shrink-0" />
                                <span className="font-semibold truncate">{origen || t('teamRaces.carShort')}</span>
                              </span>
                            )}
                            {transp === 'passatger' && (
                              <span
                                className="flex items-center gap-1 text-[11px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md border border-indigo-200 shrink-0 max-w-[125px]"
                                title={atl.conductor_nom ? t('teamRaces.withDriver', { name: atl.conductor_nom }) : t('teamRaces.passenger')}
                              >
                                <Car className="w-3 h-3 shrink-0" />
                                <span className="font-semibold truncate">{atl.conductor_nom || t('teamRaces.passenger')}</span>
                              </span>
                            )}
                            {transp === 'pendent_cotxe' && (
                              <span
                                className="flex items-center gap-1 text-[11px] bg-amber-50 text-amber-800 px-2 py-0.5 rounded-md border border-amber-200 shrink-0 max-w-[130px]"
                                title={origen ? t('teamRaces.seeksCarFrom', { origin: origen }) : t('teamRaces.seeksCar')}
                              >
                                <span className="font-semibold truncate">🔍 {origen || t('teamRaces.seeksCar')}</span>
                              </span>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal: Inscriure'm a la Cursa */}
      {selectedRaceForJoin && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white w-full max-w-lg max-h-[92vh] overflow-y-auto p-6 rounded-2xl shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-base sm:text-lg font-black text-text-primary">
                  {t('teamRaces.joinModalTitle', { name: selectedRaceForJoin.nom })}
                </h3>
                <p className="text-xs text-text-muted">
                  {t('teamRaces.dateLabel', { date: selectedRaceForJoin.data || selectedRaceForJoin.data_inici })}
                </p>
              </div>
              <button
                onClick={() => setSelectedRaceForJoin(null)}
                aria-label={t('common.close')}
                className="p-1 text-text-muted hover:text-text-primary rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleJoinRace} className="space-y-4 pt-1">
              {/* Selecció de modalitat */}
              {(selectedRaceForJoin.modalitats || []).length > 0 ? (
                <div>
                  <span className="block text-xs font-bold text-text-secondary uppercase mb-1.5">
                    {t('teamRaces.fieldModalityDistance')}
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedRaceForJoin.modalitats!.map((m, idx) => {
                      const active = selectedModalitatId === m.id
                      const color = m.color_hex || MODALITY_COLORS[idx % MODALITY_COLORS.length]
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setSelectedModalitatId(m.id)
                            if (m.distancia_km > 0) setKms(m.distancia_km)
                          }}
                          className={`p-2.5 rounded-xl border-2 text-left text-xs transition ${
                            active ? 'bg-bg-surface shadow-xs' : 'border-border bg-bg-base opacity-80 hover:opacity-100'
                          }`}
                          style={active ? { borderColor: color } : undefined}
                        >
                          <p className="font-black text-text-primary flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                            <span>{m.nom}</span>
                          </p>
                          <p className="text-[11px] text-text-muted mt-0.5">
                            {m.distancia_km > 0 ? `${m.distancia_km} km` : ''}
                            {m.desnivell_positiu > 0 ? ` · +${m.desnivell_positiu}m D+` : ''}
                          </p>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <div>
                  <label htmlFor="team-races-page-team-races-field-planned-distanc" className="block text-xs font-bold text-text-secondary uppercase mb-1">
                    {t('teamRaces.fieldPlannedDistance')}
                  </label>
                  <input id="team-races-page-team-races-field-planned-distanc"
                    type="number"
                    value={kms}
                    onChange={e => setKms(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-bg-base border border-border rounded-xl text-sm focus:outline-none"
                  />
                </div>
              )}

              <div>
                <span className="block text-xs font-bold text-text-secondary uppercase mb-1">
                  {t('teamRaces.fieldPersonalObjective')}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['A', 'B', 'C'] as const).map(obj => (
                    <button
                      key={obj}
                      type="button"
                      onClick={() => setTipusObjectiu(obj)}
                      className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                        tipusObjectiu === obj
                          ? 'bg-brand-500 text-white border-brand-500 shadow-sm'
                          : 'bg-bg-base text-text-secondary border-border hover:border-text-muted'
                      }`}
                    >
                      {t('teamRaces.objectiveBtn', { obj })}
                    </button>
                  ))}
                </div>
              </div>

              {/* Privacy Setting */}
              <div className="p-3.5 rounded-xl border border-border bg-bg-base space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {visibilitatEquip ? (
                      <Eye className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <EyeOff className="w-4 h-4 text-rose-500" />
                    )}
                    <span className="text-xs font-bold text-text-primary">
                      {visibilitatEquip ? t('teamRaces.privacyVisibleTitle') : t('teamRaces.privacyPrivateTitle')}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={visibilitatEquip}
                    onChange={e => setVisibilitatEquip(e.target.checked)}
                    className="w-4 h-4 accent-brand-500 rounded"
                  />
                </div>
                <p className="text-[11px] text-text-muted leading-relaxed">
                  {visibilitatEquip ? t('teamRaces.privacyVisibleDesc') : t('teamRaces.privacyPrivateDesc')}
                </p>
              </div>

              {/* Unified Carpooling Selector */}
              {loadingJoinCarpool ? (
                <div className="p-4 rounded-xl border border-border bg-bg-base text-xs text-text-muted flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-brand-500" />
                  <span>{t('teamRaces.loadingCarpool')}</span>
                </div>
              ) : (
                <ClubCarpoolSelector
                  cotxes={joinSelectorCars}
                  myInscripcioId={joinCarpoolDetail?.meu_estat?.entry_id}
                  eventLabel={t('clubCarpool.eventLabelRace')}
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
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setSelectedRaceForJoin(null)}
                  className="px-4 py-2 text-xs font-semibold text-text-secondary hover:bg-bg-hover rounded-xl"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submittingJoin}
                  className="px-5 py-2 text-xs font-bold bg-brand-500 hover:bg-brand-600 text-white rounded-xl shadow-sm flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {submittingJoin ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  {t('teamRaces.confirmParticipationBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Crear / Editar Cursa d'Equip amb N Modalitats */}
      {raceModalOpen && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6 rounded-2xl shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="text-base sm:text-lg font-black text-text-primary flex items-center gap-2">
                <Trophy className="w-4 h-4 text-brand-500" />
                {editingRaceId ? t('teamRaces.modalEditRaceTitle') : t('teamRaces.modalCreateRaceTitle')}
              </h3>
              <button
                onClick={() => setRaceModalOpen(false)}
                aria-label={t('common.close')}
                className="p-1 text-text-muted hover:text-text-primary rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRaceSubmit} className="space-y-4 pt-1">
              <div>
                <label htmlFor="team-races-page-team-races-field-race-name" className="block text-xs font-bold text-text-secondary uppercase mb-1">
                  {t('teamRaces.fieldRaceName')} <span className="text-rose-500">*</span>
                </label>
                <input id="team-races-page-team-races-field-race-name"
                  type="text"
                  required
                  placeholder={t('teamRaces.fieldRaceNamePlaceholder')}
                  value={raceForm.nom}
                  onChange={e => setRaceForm(prev => ({ ...prev, nom: e.target.value }))}
                  className="w-full px-3 py-2 bg-bg-base border border-border rounded-xl text-sm focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="team-races-page-team-races-field-date" className="block text-xs font-bold text-text-secondary uppercase mb-1">
                    {t('teamRaces.fieldDate')} <span className="text-rose-500">*</span>
                  </label>
                  <input id="team-races-page-team-races-field-date"
                    type="date"
                    required
                    value={raceForm.data}
                    onChange={e => setRaceForm(prev => ({ ...prev, data: e.target.value }))}
                    className="w-full px-3 py-2 bg-bg-base border border-border rounded-xl text-sm focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="team-races-page-team-races-field-location" className="block text-xs font-bold text-text-secondary uppercase mb-1">
                    {t('teamRaces.fieldLocation')}
                  </label>
                  <input id="team-races-page-team-races-field-location"
                    type="text"
                    placeholder={t('teamRaces.fieldLocationPlaceholder')}
                    value={raceForm.poblacio}
                    onChange={e => setRaceForm(prev => ({ ...prev, poblacio: e.target.value }))}
                    className="w-full px-3 py-2 bg-bg-base border border-border rounded-xl text-sm focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="team-races-page-team-races-field-official-url" className="block text-xs font-bold text-text-secondary uppercase mb-1">
                  {t('teamRaces.fieldOfficialUrl')}
                </label>
                <input id="team-races-page-team-races-field-official-url"
                  type="url"
                  placeholder="https://..."
                  value={raceForm.enllac_oficial}
                  onChange={e => setRaceForm(prev => ({ ...prev, enllac_oficial: e.target.value }))}
                  className="w-full px-3 py-2 bg-bg-base border border-border rounded-xl text-sm focus:outline-none"
                />
              </div>

              {/* Modalitats N */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-text-primary uppercase flex items-center gap-1.5">
                    <Mountain className="w-4 h-4 text-brand-500" />
                    {t('teamRaces.modalitiesHeader', { count: modalitatsDraft.length })}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setModalitatsDraft(prev => [
                        ...prev,
                        makeBlankModality(
                          prev.length,
                          prev.length === 0
                            ? t('teamRaces.defaultModalityPrimary')
                            : t('teamRaces.defaultModalityIndex', { num: prev.length + 1 })
                        )
                      ])
                    }
                    className="px-2.5 py-1 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-extrabold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> {t('teamRaces.addModalityBtn')}
                  </button>
                </div>

                <div className="space-y-3">
                  {modalitatsDraft.map((m, idx) => (
                    <div key={idx} className="p-3.5 rounded-2xl border border-border bg-bg-base space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {MODALITY_COLORS.map(col => (
                            <button
                              key={col}
                              type="button"
                              onClick={() =>
                                setModalitatsDraft(prev =>
                                  prev.map((x, i) => (i === idx ? { ...x, color_hex: col } : x))
                                )
                              }
                              className={`w-4 h-4 rounded-full border-2 ${
                                m.color_hex === col ? 'border-slate-900 scale-110' : 'border-transparent opacity-60'
                              }`}
                              style={{ backgroundColor: col }}
                            />
                          ))}
                          <span className="font-extrabold text-text-muted ml-1">{t('teamRaces.modalityNumber', { num: idx + 1 })}</span>
                        </div>
                        {modalitatsDraft.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setModalitatsDraft(prev => prev.filter((_, i) => i !== idx))}
                            className="p-1 text-text-muted hover:text-rose-600 rounded-lg"
                            title={t('teamRaces.deleteModalityTitle')}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label htmlFor="team-races-page-team-races-field-modality-name" className="block text-[11px] font-bold text-text-secondary mb-1">{t('teamRaces.fieldModalityName')}</label>
                          <input id="team-races-page-team-races-field-modality-name"
                            type="text"
                            required
                            placeholder={t('teamRaces.fieldModalityNamePlaceholder')}
                            value={m.nom}
                            onChange={e =>
                              setModalitatsDraft(prev =>
                                prev.map((x, i) => (i === idx ? { ...x, nom: e.target.value } : x))
                              )
                            }
                            className="w-full px-2.5 py-1.5 bg-bg-surface border border-border rounded-xl font-semibold"
                          />
                        </div>
                        <div>
                          <label htmlFor="team-races-page-team-races-field-distance-km" className="block text-[11px] font-bold text-text-secondary mb-1">{t('teamRaces.fieldDistanceKm')}</label>
                          <input id="team-races-page-team-races-field-distance-km"
                            type="number"
                            step="0.1"
                            min="0"
                            value={m.distancia_km}
                            onChange={e =>
                              setModalitatsDraft(prev =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, distancia_km: e.target.value === '' ? '' : Number(e.target.value) } : x
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 bg-bg-surface border border-border rounded-xl"
                          />
                        </div>
                        <div>
                          <label htmlFor="team-races-page-team-races-field-elevation-gain" className="block text-[11px] font-bold text-text-secondary mb-1">{t('teamRaces.fieldElevationGain')}</label>
                          <input id="team-races-page-team-races-field-elevation-gain"
                            type="number"
                            min="0"
                            value={m.desnivell_positiu}
                            onChange={e =>
                              setModalitatsDraft(prev =>
                                prev.map((x, i) =>
                                  i === idx
                                    ? { ...x, desnivell_positiu: e.target.value === '' ? '' : Number(e.target.value) }
                                    : x
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 bg-bg-surface border border-border rounded-xl"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center pt-0.5">
                        <label className="px-3 py-1.5 rounded-xl border border-dashed border-border bg-bg-surface hover:bg-bg-hover cursor-pointer flex items-center justify-center gap-1.5 font-bold text-text-primary">
                          {uploadingGpxIdx === idx ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-500" />
                          ) : (
                            <Upload className="w-3.5 h-3.5 text-brand-500" />
                          )}
                          <span>{m.gpx_url ? t('teamRaces.changeGpx') : t('teamRaces.uploadGpx')}</span>
                          <input
                            type="file"
                            accept=".gpx"
                            className="hidden"
                            onChange={e => void handleUploadModalityGpx(idx, e)}
                          />
                        </label>

                        <input
                          type="url"
                          placeholder={t('teamRaces.externalTrackPlaceholder')}
                          value={m.enllac_extern}
                          onChange={e =>
                            setModalitatsDraft(prev =>
                              prev.map((x, i) => (i === idx ? { ...x, enllac_extern: e.target.value } : x))
                            )
                          }
                          className="w-full px-2.5 py-1.5 bg-bg-surface border border-border rounded-xl"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="team-races-page-team-races-field-team-logistics" className="block text-xs font-bold text-text-secondary uppercase mb-1">
                  {t('teamRaces.fieldTeamLogistics')}
                </label>
                <textarea id="team-races-page-team-races-field-team-logistics"
                  rows={3}
                  placeholder={t('teamRaces.fieldTeamLogisticsPlaceholder')}
                  value={raceForm.notes_equip}
                  onChange={e => setRaceForm(prev => ({ ...prev, notes_equip: e.target.value }))}
                  className="w-full px-3 py-2 bg-bg-base border border-border rounded-xl text-sm focus:outline-none resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setRaceModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-text-secondary hover:bg-bg-hover rounded-xl"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submittingCreate}
                  className="px-5 py-2 text-xs font-bold bg-brand-500 hover:bg-brand-600 text-white rounded-xl shadow-sm flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {submittingCreate ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  {editingRaceId ? t('teamRaces.saveChangesBtn') : t('teamRaces.publishRaceBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
