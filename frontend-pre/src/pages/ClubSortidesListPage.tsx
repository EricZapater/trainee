import React, { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { getDateLocale } from '../i18n'
import { getApiErrorMessage } from '../utils/errors'
import {
  Compass,
  Calendar,
  MapPin,
  Users,
  Camera,
  Car,
  CheckCircle2,
  Link2,
  Check,
  Settings2,
  Flame,
  Loader2,
  ArrowRight
} from 'lucide-react'
import { listClubSortides, type ClubSortida } from '../api/clubSortides'
import { useAuth } from '../context/AuthContext'

export const ClubSortidesListPage: React.FC = () => {
  const { t, i18n } = useTranslation()
  const { isEntrenador, isAdmin } = useAuth()
  const canManage = isEntrenador || isAdmin

  const [sortides, setSortides] = useState<ClubSortida[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [filterTab, setFilterTab] = useState<'UPCOMING' | 'PAST' | 'ALL'>('UPCOMING')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [nowMs] = useState(() => Date.now())

  useEffect(() => {
    let cancelled = false
    listClubSortides()
      .then(data => {
        if (!cancelled) setSortides(data || [])
      })
      .catch((err: unknown) => {
        if (!cancelled) setErrorMsg(getApiErrorMessage(err, t('clubSortidesList.loadError')))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [t])

  const filtered = useMemo(() => {
    return sortides.filter(s => {
      const ts = new Date(s.data_hora).getTime()
      if (filterTab === 'UPCOMING') {
        return s.estat !== 'realitzada' && (ts >= nowMs - 86400000 || s.estat === 'oberta')
      }
      if (filterTab === 'PAST') {
        return s.estat === 'realitzada' || ts < nowMs - 86400000
      }
      return true
    })
  }, [sortides, filterTab, nowMs])

  const handleCopyPublicLink = (e: React.MouseEvent, s: ClubSortida) => {
    e.preventDefault()
    e.stopPropagation()
    const url = `${window.location.origin}/club/s/${s.public_token}`
    void navigator.clipboard.writeText(url)
    setCopiedId(s.id)
    setTimeout(() => setCopiedId(null), 2200)
  }

  return (
    <div className="space-y-6">
      {/* Capçalera */}
      <div className="glass-card p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4 border-l-4 border-l-brand-500">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 border border-brand-200 text-[11px] font-black uppercase tracking-wider">
            <Compass className="w-3.5 h-3.5" />
            <span>{t('clubSortidesList.badge')}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-text-primary tracking-tight">
            {t('clubSortidesList.title')}
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary max-w-2xl">
            {t('clubSortidesList.subtitle')}
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              to="/club/externs"
              className="px-3.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <Flame className="w-4 h-4 text-rose-600" />
              <span>{t('clubSortidesList.crmBtn')}</span>
            </Link>
            <Link
              to="/club/sortides/gestio"
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Settings2 className="w-4 h-4" />
              <span>{t('clubSortidesList.manageBtn')}</span>
            </Link>
          </div>
        )}
      </div>

      {/* Pestanyes properes vs realitzades */}
      <div className="flex items-center gap-1.5 bg-bg-surface border border-border rounded-2xl p-1 w-fit">
        <button
          type="button"
          onClick={() => setFilterTab('UPCOMING')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            filterTab === 'UPCOMING' ? 'bg-brand-500 text-white shadow-xs' : 'text-text-secondary hover:bg-bg-hover'
          }`}
        >
          {t('clubSortidesList.tabUpcoming')}
        </button>
        <button
          type="button"
          onClick={() => setFilterTab('PAST')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            filterTab === 'PAST' ? 'bg-brand-500 text-white shadow-xs' : 'text-text-secondary hover:bg-bg-hover'
          }`}
        >
          {t('clubSortidesList.tabPast')}
        </button>
        <button
          type="button"
          onClick={() => setFilterTab('ALL')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            filterTab === 'ALL' ? 'bg-brand-500 text-white shadow-xs' : 'text-text-secondary hover:bg-bg-hover'
          }`}
        >
          {t('clubSortidesList.tabAll', { count: sortides.length })}
        </button>
      </div>

      {/* Llistat */}
      {loading ? (
        <div className="glass-card p-12 flex flex-col items-center justify-center gap-3 text-text-muted">
          <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
          <p className="text-xs sm:text-sm font-semibold">{t('clubSortidesList.loading')}</p>
        </div>
      ) : errorMsg ? (
        <div className="glass-card p-6 border-rose-200 bg-rose-50 text-rose-700 text-sm font-bold">{errorMsg}</div>
      ) : filtered.length === 0 ? (
        <div className="glass-card p-12 text-center space-y-3">
          <Compass className="w-10 h-10 text-text-muted mx-auto opacity-60" />
          <p className="text-base font-black text-text-primary">{t('clubSortidesList.empty')}</p>
          {canManage && (
            <Link
              to="/club/sortides/gestio?new=1"
              className="btn-primary px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              {t('clubSortidesList.createBtn')}
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map(s => {
            const dt = new Date(s.data_hora)
            const dateLabel = dt.toLocaleDateString(getDateLocale(i18n.language), {
              weekday: 'short',
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            })

            return (
              <Link
                key={s.id}
                to={`/club/sortides/${s.id}`}
                className="glass-card overflow-hidden flex flex-col group hover:shadow-xl hover:-translate-y-0.5 transition-all border border-border hover:border-brand-300"
              >
                <div className="relative h-48 bg-gradient-to-br from-slate-900 via-slate-800 to-orange-950 overflow-hidden">
                  {s.portada_url ? (
                    <img
                      src={s.portada_url}
                      alt={s.titol}
                      className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Compass className="w-14 h-14 text-white/20" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent p-4 flex flex-col justify-between">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-white/95 text-slate-900 text-[11px] font-black">
                        {s.esport}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {s.meu_inscrit && (
                          <span className="px-2.5 py-1 rounded-full bg-emerald-500 text-white text-[11px] font-black inline-flex items-center gap-1 shadow-xs">
                            <CheckCircle2 className="w-3 h-3" /> {t('clubSortidesList.registeredBadge')}
                          </span>
                        )}
                        {s.estat === 'esborrany' ? (
                          <span className="px-2.5 py-1 rounded-full bg-amber-400 text-amber-950 text-[11px] font-black">
                            {t('clubSortidesList.status.esborrany')}
                          </span>
                        ) : s.estat === 'tancada' ? (
                          <span className="px-2.5 py-1 rounded-full bg-rose-500 text-white text-[11px] font-black">
                            {t('clubSortidesList.status.tancada')}
                          </span>
                        ) : s.estat === 'realitzada' ? (
                          <span className="px-2.5 py-1 rounded-full bg-indigo-500 text-white text-[11px] font-black">
                            {t('clubSortidesList.status.realitzada')}
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-black">
                            {t('clubSortidesList.status.oberta')}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-white">
                      <p className="text-[11px] font-bold text-orange-300 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" /> {dateLabel}
                      </p>
                      <h2 className="text-lg sm:text-xl font-black leading-snug line-clamp-2">{s.titol}</h2>
                    </div>
                  </div>
                </div>

                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    {s.punt_trobada && (
                      <p className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-brand-500 shrink-0" />
                        <span className="truncate">{s.punt_trobada}</span>
                      </p>
                    )}

                    {/* Modalitats (ex. Animal / Light) */}
                    {s.modalitats && s.modalitats.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {s.modalitats.map((m, idx) => (
                          <span
                            key={m.id}
                            className="px-2.5 py-1 rounded-xl text-[11px] font-extrabold border bg-bg-surface"
                            style={{
                              borderColor: m.color_hex || (idx === 0 ? '#ea580c' : '#10b981'),
                              color: m.color_hex || (idx === 0 ? '#c2410c' : '#047857')
                            }}
                          >
                            {m.etiqueta ? `${m.etiqueta} · ` : ''}
                            {m.nom}
                            {m.distancia_km > 0 ? ` (${m.distancia_km} km / +${m.desnivell_positiu}m)` : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-text-secondary">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-indigo-500" /> {t('clubSortidesList.registeredCount', { count: s.total_inscrits })}
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <Car className="w-3.5 h-3.5" /> {t('clubSortidesList.carSeatsCount', { count: s.places_cotxe_lliures })}
                      </span>
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <Camera className="w-3.5 h-3.5" /> {t('clubSortidesList.photosCount', { count: s.total_fotos })}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {canManage && (
                        <button
                          type="button"
                          onClick={e => handleCopyPublicLink(e, s)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1"
                        >
                          {copiedId === s.id ? <Check className="w-3 h-3" /> : <Link2 className="w-3 h-3" />}
                          <span>{copiedId === s.id ? t('clubSortidesList.copied') : t('clubSortidesList.publicLink')}</span>
                        </button>
                      )}
                      <span className="inline-flex items-center gap-1 text-brand-600 group-hover:translate-x-0.5 transition-transform">
                        {t('clubSortidesList.enter')} <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
