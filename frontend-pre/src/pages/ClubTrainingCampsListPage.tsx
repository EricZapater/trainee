import React, { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { getApiErrorMessage } from '../utils/errors'
import {
  Mountain,
  Calendar,
  MapPin,
  Users,
  Camera,
  Car,
  CheckCircle2,
  Link2,
  Check,
  Settings2,
  Loader2,
  ArrowRight,
  Euro,
  Layers
} from 'lucide-react'
import { listClubCamps, type ClubTrainingCamp } from '../api/clubTrainingCamps'
import { useAuth } from '../context/AuthContext'

export const ClubTrainingCampsListPage: React.FC = () => {
  const { t } = useTranslation()
  const { isEntrenador, isAdmin } = useAuth()
  const canManage = isEntrenador || isAdmin

  const [camps, setCamps] = useState<ClubTrainingCamp[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [filterTab, setFilterTab] = useState<'UPCOMING' | 'PAST' | 'ALL'>('UPCOMING')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    listClubCamps()
      .then(data => {
        if (!cancelled) setCamps(data || [])
      })
      .catch((err: unknown) => {
        if (!cancelled) setErrorMsg(getApiErrorMessage(err, t('clubCampsList.loadError')))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [t])

  const filtered = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10)
    return camps.filter(c => {
      if (filterTab === 'UPCOMING') {
        return c.estat !== 'realitzada' && (c.data_fi >= today || c.estat === 'oberta' || c.estat === 'tancada')
      }
      if (filterTab === 'PAST') {
        return c.estat === 'realitzada' || c.data_fi < today
      }
      return true
    })
  }, [camps, filterTab])

  const handleCopyPublicLink = (e: React.MouseEvent, camp: ClubTrainingCamp) => {
    e.preventDefault()
    e.stopPropagation()
    const url = `${window.location.origin}/club/c/${camp.public_token}`
    void navigator.clipboard.writeText(url)
    setCopiedId(camp.id)
    setTimeout(() => setCopiedId(null), 2200)
  }

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Capçalera */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-black uppercase tracking-wider mb-2">
            <Mountain className="w-3.5 h-3.5" /> {t('clubCampsList.badge')}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-text-primary tracking-tight">
            {t('clubCampsList.title')}
          </h1>
          <p className="text-sm text-text-secondary mt-1 max-w-2xl">
            {t('clubCampsList.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/club/cotxes"
            className="px-4 py-2.5 rounded-xl bg-bg-surface hover:bg-bg-hover border border-border text-text-primary text-xs font-extrabold inline-flex items-center gap-2 transition"
          >
            <Car className="w-4 h-4 text-emerald-600" />
            <span>{t('clubCampsList.carpoolBtn')}</span>
          </Link>

          {canManage && (
            <Link
              to="/club/camps/gestio"
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-sm transition"
            >
              <Settings2 className="w-4 h-4" />
              <span>{t('clubCampsList.manageBtn')}</span>
            </Link>
          )}
        </div>
      </div>

      {/* Filtres */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-bg-surface p-1 rounded-2xl border border-border">
          {(
            [
              { id: 'UPCOMING', label: t('clubCampsList.tabUpcoming') },
              { id: 'PAST', label: t('clubCampsList.tabPast') },
              { id: 'ALL', label: t('clubCampsList.tabAll') }
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold transition ${
                filterTab === tab.id
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="text-xs text-text-muted font-bold">
          {filtered.length === 1
            ? t('clubCampsList.countOne', { count: filtered.length })
            : t('clubCampsList.countMany', { count: filtered.length })}
        </div>
      </div>

      {loading ? (
        <div className="glass-card p-14 flex items-center justify-center gap-3 text-text-muted">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
          <span className="text-sm font-bold">{t('clubCampsList.loading')}</span>
        </div>
      ) : errorMsg ? (
        <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-bold">
          {errorMsg}
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card p-12 text-center space-y-3">
          <Mountain className="w-10 h-10 text-text-muted mx-auto opacity-40" />
          <div className="text-base font-black text-text-primary">
            {t('clubCampsList.emptyTitle')}
          </div>
          <p className="text-xs text-text-secondary max-w-md mx-auto">
            {canManage ? t('clubCampsList.emptyCoach') : t('clubCampsList.emptyAthlete')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map(c => (
            <Link
              key={c.id}
              to={`/club/camps/${c.id}`}
              className="group glass-card overflow-hidden flex flex-col hover:shadow-lg transition-all border border-border/80 hover:border-indigo-300"
            >
              <div className="relative h-44 bg-gradient-to-br from-indigo-900 via-slate-800 to-teal-900 overflow-hidden">
                {c.portada_url ? (
                  <img
                    src={c.portada_url}
                    alt={c.titol}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center opacity-25 text-white">
                    <Mountain className="w-16 h-16" />
                  </div>
                )}

                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

                <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wide ${
                      c.estat === 'oberta'
                        ? 'bg-emerald-500 text-white'
                        : c.estat === 'realitzada'
                        ? 'bg-amber-500 text-white'
                        : c.estat === 'tancada'
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-700 text-white'
                    }`}
                  >
                    {c.estat === 'oberta'
                      ? t('clubCampsList.status.oberta')
                      : c.estat === 'tancada'
                      ? t('clubCampsList.status.tancada')
                      : c.estat === 'realitzada'
                      ? t('clubCampsList.status.realitzada')
                      : t('clubCampsList.status.esborrany')}
                  </span>
                  {c.esport && (
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-white/90 text-slate-900">
                      {c.esport}
                    </span>
                  )}
                  {c.meu_inscrit && (
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-indigo-600 text-white inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> {t('clubCampsList.joinedBadge')}
                    </span>
                  )}
                </div>

                {(() => {
                  const pvp = c.preu_final && c.preu_final > 0
                    ? c.preu_final
                    : Number((c.preu_base * (1 + (c.iva_percentatge ?? 21) / 100)).toFixed(2))
                  if (pvp <= 0) return null
                  return (
                    <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-white/95 text-slate-900 text-[11px] font-black inline-flex items-center gap-1 shadow-sm">
                      <Euro className="w-3 h-3 text-emerald-600" />
                      {pvp % 1 === 0 ? pvp.toFixed(0) : pvp.toFixed(2)} €
                    </div>
                  )
                })()}

                <div className="absolute bottom-3 left-3 right-3 text-white">
                  <div className="text-[11px] font-bold opacity-90 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>
                      {c.data_inici} → {c.data_fi}
                    </span>
                  </div>
                  <h2 className="text-lg font-black leading-snug line-clamp-2 mt-0.5">{c.titol}</h2>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  {c.ubicacio && (
                    <div className="flex items-center gap-1.5 text-xs text-text-secondary font-medium">
                      <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span className="truncate">{c.ubicacio}</span>
                    </div>
                  )}

                  {c.nivells && c.nivells.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {c.nivells.map(n => (
                        <div
                          key={n.id}
                          className="px-2.5 py-1 rounded-lg bg-slate-50 border border-border text-[11px] font-bold flex items-center gap-1.5"
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: n.color_hex || '#6366f1' }}
                          />
                          <span>{n.nom}</span>
                          {n.distancia_km > 0 && (
                            <span className="text-text-muted">
                              · {n.distancia_km}km {n.desnivell_positiu > 0 ? `+${n.desnivell_positiu}m` : ''}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-border/60 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3 text-text-secondary font-bold">
                    <span className="inline-flex items-center gap-1" title={t('clubCampsList.titleRegistered')}>
                      <Users className="w-3.5 h-3.5 text-indigo-600" /> {c.total_inscrits}
                      {c.limit_places ? `/${c.limit_places}` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1" title={t('clubCampsList.titleLevels')}>
                      <Layers className="w-3.5 h-3.5 text-slate-500" /> {c.nivells?.length || 0}
                    </span>
                    <span className="inline-flex items-center gap-1" title={t('clubCampsList.titleCarSeats')}>
                      <Car className="w-3.5 h-3.5 text-emerald-600" /> {c.places_cotxe_lliures}
                    </span>
                    <span className="inline-flex items-center gap-1" title={t('clubCampsList.titlePhotos')}>
                      <Camera className="w-3.5 h-3.5 text-amber-500" /> {c.total_fotos}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {canManage && c.public_token && (
                      <button
                        type="button"
                        onClick={e => handleCopyPublicLink(e, c)}
                        className="p-1.5 rounded-lg border border-border hover:bg-bg-hover text-text-secondary"
                        title={t('clubCampsList.copyPublicLinkTitle')}
                      >
                        {copiedId === c.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Link2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    <span className="text-indigo-600 font-black inline-flex items-center gap-1 group-hover:translate-x-0.5 transition">
                      {t('clubCampsList.view')} <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
