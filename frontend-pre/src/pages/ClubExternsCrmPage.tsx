import React, { useState, useEffect, useMemo } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  Flame,
  ArrowLeft,
  Download,
  Search,
  Mail,
  CheckCircle2,
  XCircle,
  Loader2,
  Users
} from 'lucide-react'
import {
  listClubExterns,
  updateClubExtern,
  exportClubExternsCSV,
  type ClubContacteExtern
} from '../api/clubSortides'
import { useAuth } from '../context/AuthContext'

export const ClubExternsCrmPage: React.FC = () => {
  const { isEntrenador, isAdmin } = useAuth()
  const canManage = isEntrenador || isAdmin

  const [externs, setExterns] = useState<ClubContacteExtern[]>([])
  const [loading, setLoading] = useState(true)
  const [onlyOptIn, setOnlyOptIn] = useState(false)
  const [captatFilter, setCaptatFilter] = useState<'' | 'true' | 'false'>('')
  const [query, setQuery] = useState('')
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null)
  const [notesDraft, setNotesDraft] = useState('')

  const reload = async () => {
    setLoading(true)
    try {
      const list = await listClubExterns()
      setExterns(list || [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (canManage) void reload()
  }, [canManage])

  const filtered = useMemo(() => {
    return externs.filter(x => {
      if (onlyOptIn && !x.accepta_emails) return false
      if (captatFilter === 'true' && !x.captat_per_la_secta) return false
      if (captatFilter === 'false' && x.captat_per_la_secta) return false
      if (query.trim()) {
        const q = query.trim().toLowerCase()
        const hay = `${x.nom} ${x.cognoms} ${x.email} ${x.poblacio} ${x.telefon} ${x.notes}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [externs, onlyOptIn, captatFilter, query])

  const stats = useMemo(() => {
    const total = externs.length
    const optin = externs.filter(x => x.accepta_emails).length
    const captats = externs.filter(x => x.captat_per_la_secta).length
    const pct = total > 0 ? Math.round((captats / total) * 100) : 0
    return { total, optin, captats, pct }
  }, [externs])

  if (!canManage) return <Navigate to="/club/sortides" replace />

  const handleToggleCaptat = async (item: ClubContacteExtern) => {
    setTogglingId(item.id)
    try {
      const updated = await updateClubExtern(item.id, { captat_per_la_secta: !item.captat_per_la_secta })
      setExterns(prev => prev.map(x => (x.id === item.id ? updated : x)))
    } finally {
      setTogglingId(null)
    }
  }

  const handleSaveNotes = async (item: ClubContacteExtern) => {
    const updated = await updateClubExtern(item.id, { notes: notesDraft })
    setExterns(prev => prev.map(x => (x.id === item.id ? updated : x)))
    setEditingNotesId(null)
  }

  return (
    <div className="space-y-6">
      <div className="glass-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-l-4 border-l-rose-500">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs">
            <Link to="/club/sortides" className="font-extrabold text-brand-600 hover:underline inline-flex items-center gap-1">
              <ArrowLeft className="w-3.5 h-3.5" /> Sortides del Club
            </Link>
            <span className="text-text-muted">·</span>
            <span className="font-black uppercase tracking-wider text-rose-600">Captació &amp; CRM Externs</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-text-primary flex items-center gap-2">
            <Flame className="w-6 h-6 text-rose-500" />
            Directori d’Externs · «Captat per la Secta»
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary">
            Tots els participants externs consolidats per email, estat de consentiment RGPD per enviar correus i control de conversió a atletes de TrainEE.
          </p>
        </div>

        <button
          type="button"
          onClick={() => exportClubExternsCSV({ only_optin: onlyOptIn, captat: captatFilter, q: query })}
          className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-sm shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>Exportar CSV {onlyOptIn ? '(Només Opt-In)' : ''}</span>
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-card p-4">
          <p className="text-xs font-bold text-text-muted flex items-center gap-1.5">
            <Users className="w-4 h-4 text-slate-500" /> Externs Únics Registrats
          </p>
          <p className="text-2xl font-black text-text-primary mt-1">{stats.total}</p>
        </div>
        <div className="glass-card p-4">
          <p className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
            <Mail className="w-4 h-4" /> Accepten Correus (RGPD ✓)
          </p>
          <p className="text-2xl font-black text-emerald-800 mt-1">{stats.optin}</p>
        </div>
        <div className="glass-card p-4 bg-gradient-to-br from-orange-50 to-rose-50 border-orange-200">
          <p className="text-xs font-bold text-orange-800 flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-rose-600" /> Captats per la Secta 🔥
          </p>
          <p className="text-2xl font-black text-rose-700 mt-1">
            {stats.captats} <span className="text-xs font-bold">({stats.pct}%)</span>
          </p>
        </div>
      </div>

      {/* Filtres */}
      <div className="glass-card p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Cerca per nom, email, telèfon, població o notes..."
            className="w-full bg-bg-surface border border-border rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm"
          />
        </div>

        <button
          type="button"
          onClick={() => setOnlyOptIn(v => !v)}
          className={`px-3.5 py-2 rounded-xl border text-xs font-extrabold transition ${
            onlyOptIn
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-bg-surface text-text-secondary border-border hover:bg-bg-hover'
          }`}
        >
          ✉️ Només Accepta Emails: {onlyOptIn ? 'SÍ' : 'TOTS'}
        </button>

        <select
          value={captatFilter}
          onChange={e => setCaptatFilter(e.target.value as any)}
          className="bg-bg-surface border border-border rounded-xl px-3.5 py-2 text-xs font-bold"
        >
          <option value="">Tots (Captats i Pendents)</option>
          <option value="true">🔥 Només Captats</option>
          <option value="false">⏳ Encara No Captats</option>
        </select>
      </div>

      {/* Taula CRM */}
      {loading ? (
        <div className="glass-card p-12 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-rose-500" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card p-12 text-center text-sm font-bold text-text-muted">
          No hi ha contactes externs que coincideixin amb aquests filtres.
        </div>
      ) : (
        <div className="glass-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-border text-text-secondary font-black uppercase text-[11px]">
                <tr>
                  <th className="px-5 py-3.5">Nom i Contacte</th>
                  <th className="px-4 py-3.5">Població</th>
                  <th className="px-4 py-3.5">Sortides</th>
                  <th className="px-4 py-3.5">Correus Club (RGPD)</th>
                  <th className="px-4 py-3.5">Notes</th>
                  <th className="px-5 py-3.5 text-right">Captat per la Secta 🔥</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map(item => (
                  <tr key={item.id} className="hover:bg-bg-hover/50">
                    <td className="px-5 py-3.5">
                      <p className="font-extrabold text-text-primary">
                        {item.nom} {item.cognoms}
                      </p>
                      <p className="text-[11px] text-text-muted">
                        {item.email} · {item.telefon}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-semibold">{item.poblacio || '—'}</td>
                    <td className="px-4 py-3.5 font-extrabold text-indigo-700">{item.num_sortides} sortides</td>
                    <td className="px-4 py-3.5">
                      {item.accepta_emails ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-extrabold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Accepta emails
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 font-bold">
                          <XCircle className="w-3.5 h-3.5" /> No vol emails
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 max-w-[220px]">
                      {editingNotesId === item.id ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={notesDraft}
                            onChange={e => setNotesDraft(e.target.value)}
                            className="border border-border rounded-lg px-2 py-1 text-xs w-full"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveNotes(item)}
                            className="px-2 py-1 rounded-lg bg-slate-900 text-white font-bold"
                          >
                            OK
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNotesId(item.id)
                            setNotesDraft(item.notes || '')
                          }}
                          className="text-left text-text-muted hover:text-text-primary underline-offset-2 hover:underline truncate block w-full"
                        >
                          {item.notes || '+ Afegir nota...'}
                        </button>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={togglingId === item.id}
                        onClick={() => handleToggleCaptat(item)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black border transition ${
                          item.captat_per_la_secta
                            ? 'bg-gradient-to-r from-orange-500 to-rose-600 text-white border-rose-600 shadow-xs'
                            : 'bg-bg-surface text-text-secondary border-border hover:border-orange-400'
                        }`}
                      >
                        {item.captat_per_la_secta ? '🔥 Captat per la Secta ✓' : 'Marcar com a Captat'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
