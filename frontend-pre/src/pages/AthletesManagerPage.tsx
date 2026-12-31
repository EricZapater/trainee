import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { getDateLocale } from '../i18n'
import { getApiErrorMessage } from '../utils/errors'
import { RowActionsMenu } from '../components/RowActionsMenu'
import { 
  Users, 
  Search, 
  Edit3, 
  History, 
  ArrowLeftRight, 
  X, 
  Check, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle,
  Loader2,
  RefreshCw,
  UserCheck,
  UserX,
  CreditCard,
  HeartPulse,
  Plus,
  Trash2,
  PauseCircle,
  PlayCircle
} from 'lucide-react'
import { 
  getAtletes, 
  toggleAtletaStatus, 
  toggleAtletaCompromisWellness,
  getAtletaStatusHistory, 
  getEntrenadorsList, 
  reassignAtleta, 
  updateAtletaDetails 
} from '../api/entrenador'
import {
  getAtletaEconomica,
  updateAtletaEconomica,
  listFinArticles,
  type AtletaEconomicaResponse,
  type FinArticle
} from '../api/finances'
import type { UserStatusHistory } from '../types'

interface AtletaItem {
  id: string
  usuari_id?: string
  entrenador_id?: string
  entrenador_nom?: string
  compromis_wellness?: boolean
  nom: string
  cognoms: string
  email: string
  actiu: boolean
}

const DEACTIVATION_REASONS = [
  'Econòmic',
  'Lesió / Salut',
  'Manca de temps',
  'Objectiu assolit',
  "Canvi d'entrenador / club",
  'Insatisfacció',
  'Pausa temporal',
  'Altres'
] as const

const DEACTIVATION_REASON_KEYS: Record<string, string> = {
  'Econòmic': 'athletesManager.deactivationReasons.economic',
  'Lesió / Salut': 'athletesManager.deactivationReasons.injury',
  'Manca de temps': 'athletesManager.deactivationReasons.noTime',
  'Objectiu assolit': 'athletesManager.deactivationReasons.goalAchieved',
  "Canvi d'entrenador / club": 'athletesManager.deactivationReasons.coachChange',
  'Insatisfacció': 'athletesManager.deactivationReasons.dissatisfaction',
  'Pausa temporal': 'athletesManager.deactivationReasons.tempPause',
  'Altres': 'athletesManager.deactivationReasons.other'
}

export const AthletesManagerPage: React.FC = () => {
  const { t, i18n } = useTranslation()
  const dateLocale = getDateLocale(i18n.language)
  const getDeactivationReasonLabel = (reason: string) => {
    const key = DEACTIVATION_REASON_KEYS[reason]
    return key ? t(key, { defaultValue: reason }) : reason
  }
  const [atletes, setAtletes] = useState<AtletaItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null)

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')

  // Edit details modal state
  const [editingAtleta, setEditingAtleta] = useState<AtletaItem | null>(null)
  const [editForm, setEditForm] = useState({ nom: '', cognoms: '', compromis_wellness: false })
  const [savingDetails, setSavingDetails] = useState(false)

  // History modal state
  const [historyAtleta, setHistoryAtleta] = useState<AtletaItem | null>(null)
  const [historyList, setHistoryList] = useState<UserStatusHistory[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)

  // Deactivation reason modal state
  const [deactivatingAtleta, setDeactivatingAtleta] = useState<AtletaItem | null>(null)
  const [deactivateMotiu, setDeactivateMotiu] = useState('Econòmic')
  const [deactivateObs, setDeactivateObs] = useState('')
  const [deactivateError, setDeactivateError] = useState('')
  const [deactivating, setDeactivating] = useState(false)

  // Reassign modal state
  const [reassignAtletaItem, setReassignAtletaItem] = useState<AtletaItem | null>(null)
  const [entrenadorsList, setEntrenadorsList] = useState<{ id: string; nom: string }[]>([])
  const [selectedEntrenadorId, setSelectedEntrenadorId] = useState('')
  const [reassigning, setReassigning] = useState(false)

  // Economica & Quota modal state
  const [economicaAtleta, setEconomicaAtleta] = useState<AtletaItem | null>(null)
  const [economicaData, setEconomicaData] = useState<AtletaEconomicaResponse | null>(null)
  const [articlesList, setArticlesList] = useState<FinArticle[]>([])
  const [economicaLoading, setEconomicaLoading] = useState(false)
  const [economicaSaving, setEconomicaSaving] = useState(false)

  const openEconomicaModal = async (atleta: AtletaItem) => {
    setEconomicaAtleta(atleta)
    setEconomicaLoading(true)
    try {
      const targetId = atleta.usuari_id || atleta.id
      const [eco, arts, coaches] = await Promise.all([
        getAtletaEconomica(targetId),
        listFinArticles(),
        entrenadorsList.length === 0 ? getEntrenadorsList().catch(() => []) : Promise.resolve(entrenadorsList),
      ])
      if (entrenadorsList.length === 0 && coaches && coaches.length > 0) {
        setEntrenadorsList(coaches)
      }
      setEconomicaData({
        ...eco,
        quotes: Array.isArray(eco.quotes) ? eco.quotes : [],
      })
      setArticlesList(arts.filter(a => a.actiu))
    } catch (err: unknown) {
      console.error(err)
      showToast(getApiErrorMessage(err, t('athletesManager.errorLoadingEconomica')), 'error')
    } finally {
      setEconomicaLoading(false)
    }
  }

  const handleSaveEconomica = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!economicaAtleta || !economicaData) return
    try {
      setEconomicaSaving(true)
      const targetId = economicaAtleta.usuari_id || economicaAtleta.id
      const validQuotes = (economicaData.quotes || [])
        .filter(q => q.article_id && q.article_id.trim() !== '')
        .map(q => ({
          id: q.id || undefined,
          article_id: q.article_id,
          entrenador_id: q.entrenador_id || null,
          pausat: !!q.pausat,
        }))
      await updateAtletaEconomica(targetId, {
        article_quota_id: validQuotes[0]?.article_id || null,
        quotes: validQuotes,
        forma_pagament: economicaData.forma_pagament || 'sepa_domiciliacio',
        iban: economicaData.iban || '',
        pausat_facturacio: validQuotes.length > 0 ? validQuotes.every(q => q.pausat) : !!economicaData.pausat_facturacio,
        nom_fiscal: economicaData.nom_fiscal,
        tipus_id_fiscal: economicaData.tipus_id_fiscal || 'NIF',
        nif_cif: economicaData.nif_cif,
        adreca: economicaData.adreca,
        poblacio: economicaData.poblacio,
        provincia: economicaData.provincia,
        pais: economicaData.pais || 'ES',
        cp: economicaData.cp,
        telefon: economicaData.telefon,
        unitat_negoci_ids: economicaData.unitat_negoci_ids || [],
      })
      showToast(t('athletesManager.toastEconomicaSaved'))
      setEconomicaAtleta(null)
    } catch (err: unknown) {
      console.error(err)
      showToast(getApiErrorMessage(err, t('athletesManager.errorSavingEconomica')), 'error')
    } finally {
      setEconomicaSaving(false)
    }
  }

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type })
    setTimeout(() => setToastMessage(null), 3500)
  }

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await getAtletes()
      setAtletes(data || [])
    } catch (err: unknown) {
      console.error(err)
      setError(getApiErrorMessage(err, t('athletesManager.errorLoadingAthletes')))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return loadData()
    })
    return () => {
      cancelled = true
    }
  }, [loadData])

  // Filtered athletes
  const filteredAtletes = useMemo(() => {
    return atletes.filter(a => {
      const fullName = `${a.nom || ''} ${a.cognoms || ''}`.toLowerCase()
      const email = (a.email || '').toLowerCase()
      const q = searchQuery.toLowerCase().trim()
      const matchesSearch = !q || fullName.includes(q) || email.includes(q)

      if (!matchesSearch) return false
      if (statusFilter === 'active') return a.actiu
      if (statusFilter === 'inactive') return !a.actiu
      return true
    })
  }, [atletes, searchQuery, statusFilter])

  // Count metrics
  const activeCount = useMemo(() => atletes.filter(a => a.actiu).length, [atletes])
  const inactiveCount = useMemo(() => atletes.filter(a => !a.actiu).length, [atletes])

  const handleToggleCompromisWellness = async (atleta: AtletaItem) => {
    const nextVal = !atleta.compromis_wellness
    setAtletes(prev => prev.map(a => (a.id === atleta.id ? { ...a, compromis_wellness: nextVal } : a)))
    try {
      await toggleAtletaCompromisWellness(atleta.id, nextVal)
      showToast(
        nextVal
          ? t('athletesManager.toastWellnessOn', { name: atleta.nom })
          : t('athletesManager.toastWellnessOff', { name: atleta.nom })
      )
    } catch {
      setAtletes(prev => prev.map(a => (a.id === atleta.id ? { ...a, compromis_wellness: !nextVal } : a)))
      showToast(t('athletesManager.errorToggleWellness'), 'error')
    }
  }

  // Status toggle (requires reason modal when deactivating)
  const handleToggleStatus = async (atleta: AtletaItem) => {
    const nextStatus = !atleta.actiu
    if (!nextStatus) {
      setDeactivatingAtleta(atleta)
      setDeactivateMotiu('Econòmic')
      setDeactivateObs('')
      setDeactivateError('')
      return
    }
    // Reactivate directly
    setAtletes(prev => prev.map(a => a.id === atleta.id ? { ...a, actiu: true } : a))
    try {
      await toggleAtletaStatus(atleta.id, true)
      showToast(t('athletesManager.toastActivated', { name: atleta.nom }))
    } catch (err: unknown) {
      setAtletes(prev => prev.map(a => a.id === atleta.id ? { ...a, actiu: atleta.actiu } : a))
      showToast(getApiErrorMessage(err, t('athletesManager.errorUpdateStatus')), 'error')
    }
  }

  const handleConfirmDeactivate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!deactivatingAtleta) return
    if (!deactivateMotiu.trim()) {
      setDeactivateError(t('athletesManager.errorSelectReason'))
      return
    }
    if (deactivateMotiu === 'Altres' && !deactivateObs.trim()) {
      setDeactivateError(t('athletesManager.errorOtherReasonRequired'))
      return
    }

    setDeactivating(true)
    setDeactivateError('')
    try {
      await toggleAtletaStatus(deactivatingAtleta.id, false, deactivateMotiu, deactivateObs.trim())
      setAtletes(prev => prev.map(a => a.id === deactivatingAtleta.id ? { ...a, actiu: false } : a))
      showToast(
        t('athletesManager.toastDeactivated', {
          name: deactivatingAtleta.nom,
          reason: getDeactivationReasonLabel(deactivateMotiu)
        })
      )
      setDeactivatingAtleta(null)
    } catch (err: unknown) {
      setDeactivateError(getApiErrorMessage(err, t('athletesManager.errorDeactivating')))
    } finally {
      setDeactivating(false)
    }
  }

  // Open edit modal
  const openEditModal = (atleta: AtletaItem) => {
    setEditingAtleta(atleta)
    setEditForm({
      nom: atleta.nom || '',
      cognoms: atleta.cognoms || '',
      compromis_wellness: Boolean(atleta.compromis_wellness)
    })
  }

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingAtleta || !editForm.nom.trim()) return

    setSavingDetails(true)
    try {
      await updateAtletaDetails(editingAtleta.id, {
        nom: editForm.nom.trim(),
        cognoms: editForm.cognoms.trim()
      })
      if (editForm.compromis_wellness !== Boolean(editingAtleta.compromis_wellness)) {
        await toggleAtletaCompromisWellness(editingAtleta.id, editForm.compromis_wellness)
      }
      showToast(t('athletesManager.toastDetailsUpdated'))
      setEditingAtleta(null)
      loadData()
    } catch (err: unknown) {
      showToast(getApiErrorMessage(err, t('athletesManager.errorSaveDetails')), 'error')
    } finally {
      setSavingDetails(false)
    }
  }

  // Open history modal
  const openHistoryModal = async (atleta: AtletaItem) => {
    setHistoryAtleta(atleta)
    setHistoryLoading(true)
    try {
      const data = await getAtletaStatusHistory(atleta.id)
      setHistoryList(data || [])
    } catch {
      showToast(t('athletesManager.errorLoadingHistory'), 'error')
      setHistoryAtleta(null)
    } finally {
      setHistoryLoading(false)
    }
  }

  // Open reassign modal
  const openReassignModal = async (atleta: AtletaItem) => {
    setReassignAtletaItem(atleta)
    setSelectedEntrenadorId(atleta.entrenador_id || '')
    try {
      let coaches = entrenadorsList
      if (coaches.length === 0) {
        coaches = (await getEntrenadorsList()) || []
        setEntrenadorsList(coaches)
      }
      if (atleta.entrenador_id && coaches.some(c => c.id === atleta.entrenador_id)) {
        setSelectedEntrenadorId(atleta.entrenador_id)
      } else if (atleta.entrenador_nom) {
        const matched = coaches.find(c => c.nom === atleta.entrenador_nom)
        if (matched) setSelectedEntrenadorId(matched.id)
      }
    } catch {
      showToast(t('athletesManager.errorLoadingCoaches'), 'error')
    }
  }

  const handleConfirmReassign = async () => {
    if (!reassignAtletaItem || !selectedEntrenadorId) return
    setReassigning(true)
    try {
      await reassignAtleta(reassignAtletaItem.id, selectedEntrenadorId)
      showToast(t('athletesManager.toastReassigned'))
      setReassignAtletaItem(null)
      loadData()
    } catch (err: unknown) {
      showToast(getApiErrorMessage(err, t('athletesManager.errorReassign')), 'error')
    } finally {
      setReassigning(false)
    }
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Toast message */}
      {toastMessage && (
        <div 
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-lg border text-sm font-semibold flex items-center gap-2 animate-fade-in ${
            toastMessage.type === 'success' 
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {toastMessage.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 text-rose-600" />}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Header & Stats */}
      <div className="glass-card p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-text-primary tracking-tight">{t('athletesManager.title')}</h1>
              <p className="text-xs sm:text-sm text-text-muted mt-0.5">
                {t('athletesManager.subtitle')}
              </p>
            </div>
          </div>
        </div>

        {/* Counter Pills */}
        <div className="flex items-center gap-2 bg-bg-surface/60 p-1.5 rounded-xl border border-border self-start md:self-auto">
          <button
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              statusFilter === 'all'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {t('athletesManager.filterAll', { count: atletes.length })}
          </button>
          <button
            onClick={() => setStatusFilter('active')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              statusFilter === 'active'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            {t('athletesManager.filterActive', { count: activeCount })}
          </button>
          <button
            onClick={() => setStatusFilter('inactive')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              statusFilter === 'inactive'
                ? 'bg-slate-600 text-white shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <UserX className="w-3.5 h-3.5" />
            {t('athletesManager.filterInactive', { count: inactiveCount })}
          </button>
        </div>
      </div>

      {/* Search & Actions Bar */}
      <div className="glass-card p-3 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-md">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={t('athletesManager.searchPlaceholder')}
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

        <button
          onClick={loadData}
          disabled={loading}
          className="w-full sm:w-auto px-3.5 py-2 rounded-xl text-xs font-bold text-text-secondary hover:text-text-primary hover:bg-bg-hover border border-border flex items-center justify-center gap-1.5 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {t('athletesManager.refreshBtn')}
        </button>
      </div>

      {/* Error state */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Content Area */}
      {loading ? (
        <div className="glass-card p-12 text-center text-text-muted">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-brand-500 mb-3" />
          <p className="text-sm font-semibold">{t('athletesManager.loadingAthletes')}</p>
        </div>
      ) : filteredAtletes.length === 0 ? (
        <div className="glass-card p-12 text-center text-text-muted">
          <Users className="w-12 h-12 mx-auto text-text-muted/40 mb-3" />
          <h3 className="text-base font-bold text-text-primary">{t('athletesManager.emptyTitle')}</h3>
          <p className="text-xs text-text-muted mt-1">
            {searchQuery ? t('athletesManager.emptySearch') : t('athletesManager.emptyState')}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile View: Cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredAtletes.map(atleta => (
              <div 
                key={atleta.id} 
                className={`glass-card p-4 space-y-3 transition-all ${
                  atleta.actiu ? 'border-border' : 'border-slate-200/60 opacity-80'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${
                      atleta.actiu ? 'bg-brand-50 text-brand-600' : 'bg-slate-100 text-slate-500'
                    }`}>
                      {atleta.nom?.charAt(0) || 'A'}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-text-primary truncate">
                        {atleta.nom} {atleta.cognoms}
                      </p>
                      <p className="text-xs text-text-muted truncate">{atleta.email}</p>
                      {atleta.entrenador_nom && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[10px] font-bold">
                          {t('athletesManager.coachLabel', { name: atleta.entrenador_nom })}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Status Toggle Button */}
                  <button
                    onClick={() => handleToggleStatus(atleta)}
                    className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1 transition-colors ${
                      atleta.actiu 
                        ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200' 
                        : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                    }`}
                  >
                    {atleta.actiu ? (
                      <>
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        {t('athletesManager.statusActive')}
                      </>
                    ) : (
                      <>
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                        {t('athletesManager.statusInactive')}
                      </>
                    )}
                  </button>
                </div>

                {/* Compromís Wellness Row (Mobile) */}
                <div className="flex items-center justify-between bg-slate-50/80 px-3 py-2 rounded-xl border border-border/80">
                  <span className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
                    <HeartPulse className="w-3.5 h-3.5 text-emerald-600" /> {t('athletesManager.wellnessCommitment')}
                  </span>
                  <button
                    onClick={() => handleToggleCompromisWellness(atleta)}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border transition-colors flex items-center gap-1 ${
                      atleta.compromis_wellness
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                        : 'bg-white text-text-muted border-border'
                    }`}
                    title={t('athletesManager.wellnessToggleTitle')}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${atleta.compromis_wellness ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                    {atleta.compromis_wellness ? t('athletesManager.wellnessYes') : t('athletesManager.wellnessNoMobile')}
                  </button>
                </div>

                {/* Actions row */}
                <div className="pt-2 border-t border-border flex items-center justify-between gap-1 text-xs">
                  <button
                    onClick={() => openEditModal(atleta)}
                    className="p-2 text-text-secondary hover:text-text-primary hover:bg-bg-hover rounded-lg flex items-center gap-1 font-medium transition-colors"
                    title={t('athletesManager.editTitle')}
                  >
                    <Edit3 className="w-3.5 h-3.5 text-blue-500" />
                    <span>{t('athletesManager.editBtn')}</span>
                  </button>
                  <button
                    onClick={() => openHistoryModal(atleta)}
                    className="p-2 text-text-secondary hover:text-text-primary hover:bg-bg-hover rounded-lg flex items-center gap-1 font-medium transition-colors"
                    title={t('athletesManager.historyTitle')}
                  >
                    <History className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{t('athletesManager.historyBtn')}</span>
                  </button>
                  <button
                    onClick={() => openReassignModal(atleta)}
                    className="p-2 text-text-secondary hover:text-text-primary hover:bg-bg-hover rounded-lg flex items-center gap-1 font-medium transition-colors"
                    title={t('athletesManager.reassignTitle')}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-amber-500" />
                    <span>{t('athletesManager.reassignBtn')}</span>
                  </button>
                  <button
                    onClick={() => openEconomicaModal(atleta)}
                    className="p-2 text-emerald-700 hover:bg-emerald-50 rounded-lg flex items-center gap-1 font-bold transition-colors ml-auto"
                    title={t('athletesManager.quotaTitle')}
                  >
                    <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{t('athletesManager.quotaBtn')}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop View: Clean Table */}
          <div className="hidden md:block glass-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-bg-surface/80 border-b border-border text-xs font-bold text-text-secondary uppercase tracking-wider">
                    <th className="py-3.5 px-4">{t('athletesManager.thAthlete')}</th>
                    <th className="py-3.5 px-4">{t('athletesManager.thEmail')}</th>
                    <th className="py-3.5 px-4">{t('athletesManager.thCurrentCoach')}</th>
                    <th className="py-3.5 px-4 text-center">{t('athletesManager.thStatus')}</th>
                    <th className="py-3.5 px-4 text-center">{t('athletesManager.thWellness')}</th>
                    <th className="py-3.5 px-4 text-right">{t('athletesManager.thActions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredAtletes.map(atleta => (
                    <tr 
                      key={atleta.id} 
                      className={`hover:bg-bg-hover/60 transition-colors ${
                        !atleta.actiu ? 'bg-slate-50/40 text-slate-500' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                            atleta.actiu ? 'bg-brand-50 text-brand-600 border border-brand-200' : 'bg-slate-100 text-slate-500'
                          }`}>
                            {atleta.nom?.charAt(0) || 'A'}
                          </div>
                          <div>
                            <p className="font-bold text-text-primary leading-tight">
                              {atleta.nom} {atleta.cognoms}
                            </p>
                            <span className="text-xs text-text-muted">ID: {atleta.id.slice(0, 8)}...</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-text-secondary text-xs">
                        {atleta.email}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                          {atleta.entrenador_nom || entrenadorsList.find(c => c.id === atleta.entrenador_id)?.nom || t('athletesManager.coachAssignedFallback')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => handleToggleStatus(atleta)}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              atleta.actiu ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                                atleta.actiu ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                            atleta.actiu ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                          }`}>
                            {atleta.actiu ? t('athletesManager.statusActive') : t('athletesManager.statusInactive')}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => handleToggleCompromisWellness(atleta)}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              atleta.compromis_wellness ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                            title={t('athletesManager.wellnessDesktopTitle')}
                          >
                            <span
                              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                                atleta.compromis_wellness ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                            atleta.compromis_wellness ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                          }`}>
                            <HeartPulse className="w-3 h-3" />
                            {atleta.compromis_wellness ? t('athletesManager.wellnessYes') : t('athletesManager.wellnessNo')}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEconomicaModal(atleta)}
                            className="px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors inline-flex items-center gap-1 font-bold text-xs"
                            title={t('athletesManager.quotaTitle')}
                          >
                            <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{t('athletesManager.quotaBtn')}</span>
                          </button>
                          <RowActionsMenu
                            ariaLabel={t('athletesManager.rowActionsAria', { name: atleta.nom })}
                            items={[
                              {
                                key: 'edit',
                                label: t('athletesManager.actionEdit'),
                                icon: <Edit3 className="w-3.5 h-3.5" />,
                                onClick: () => openEditModal(atleta)
                              },
                              {
                                key: 'history',
                                label: t('athletesManager.actionHistory'),
                                icon: <History className="w-3.5 h-3.5" />,
                                tone: 'indigo',
                                onClick: () => openHistoryModal(atleta)
                              },
                              {
                                key: 'reassign',
                                label: t('athletesManager.actionReassign'),
                                icon: <ArrowLeftRight className="w-3.5 h-3.5" />,
                                tone: 'amber',
                                dividerBefore: true,
                                onClick: () => openReassignModal(atleta)
                              }
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Modal: Edit Athlete Name & Surnames */}
      {editingAtleta && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white w-full max-w-md p-6 rounded-2xl shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="text-base font-black text-text-primary flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-brand-500" />
                {t('athletesManager.modalEditTitle')}
              </h3>
              <button
                onClick={() => setEditingAtleta(null)}
                aria-label={t('common.close')}
                className="text-text-muted hover:text-text-primary p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDetails} className="space-y-4 pt-1">
              <div>
                <label htmlFor="athletes-manager-page-athletes-manager-field-first-nam" className="block text-xs font-bold text-text-secondary uppercase mb-1">
                  {t('athletesManager.fieldFirstName')} <span className="text-rose-500">*</span>
                </label>
                <input id="athletes-manager-page-athletes-manager-field-first-nam"
                  type="text"
                  required
                  value={editForm.nom}
                  onChange={e => setEditForm(prev => ({ ...prev, nom: e.target.value }))}
                  className="w-full px-3 py-2 bg-bg-base border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  placeholder={t('athletesManager.fieldFirstNamePlaceholder')}
                />
              </div>

              <div>
                <label htmlFor="athletes-manager-page-athletes-manager-field-last-name" className="block text-xs font-bold text-text-secondary uppercase mb-1">
                  {t('athletesManager.fieldLastName')}
                </label>
                <input id="athletes-manager-page-athletes-manager-field-last-name"
                  type="text"
                  value={editForm.cognoms}
                  onChange={e => setEditForm(prev => ({ ...prev, cognoms: e.target.value }))}
                  className="w-full px-3 py-2 bg-bg-base border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  placeholder={t('athletesManager.fieldLastNamePlaceholder')}
                />
              </div>

              <label className="flex items-start gap-3 p-3 rounded-xl border border-border bg-bg-base/70 cursor-pointer hover:bg-bg-hover/60 transition-colors">
                <input
                  type="checkbox"
                  checked={editForm.compromis_wellness}
                  onChange={e => setEditForm(prev => ({ ...prev, compromis_wellness: e.target.checked }))}
                  className="mt-0.5 rounded border-border text-emerald-600 focus:ring-emerald-500"
                />
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                    <HeartPulse className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{t('athletesManager.wellnessCommitment')}</span>
                  </div>
                  <p className="text-[11px] text-text-muted leading-snug">
                    {t('athletesManager.wellnessHint')}
                  </p>
                </div>
              </label>

              <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingAtleta(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-text-secondary hover:bg-bg-hover transition-colors"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingDetails || !editForm.nom.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-brand-500 hover:bg-brand-600 text-white shadow-sm flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {savingDetails ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  {t('athletesManager.saveChangesBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Status History */}
      {historyAtleta && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white w-full max-w-lg p-6 rounded-2xl shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-base font-black text-text-primary flex items-center gap-2">
                  <History className="w-4 h-4 text-indigo-500" />
                  {t('athletesManager.modalHistoryTitle')}
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  {t('athletesManager.athletePrefix')} <strong>{historyAtleta.nom} {historyAtleta.cognoms}</strong>
                </p>
              </div>
              <button
                onClick={() => setHistoryAtleta(null)}
                aria-label={t('common.close')}
                className="text-text-muted hover:text-text-primary p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto space-y-2 py-1 pr-1">
              {historyLoading ? (
                <div className="py-8 text-center text-text-muted">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto text-brand-500 mb-2" />
                  <p className="text-xs">{t('athletesManager.loadingHistory')}</p>
                </div>
              ) : historyList.length === 0 ? (
                <div className="py-8 text-center text-text-muted text-xs">
                  {t('athletesManager.emptyHistory')}
                </div>
              ) : (
                historyList.map(item => (
                  <div 
                    key={item.id} 
                    className="p-3 rounded-xl bg-bg-base/80 border border-border flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      {item.accio === 'activate' ? (
                        <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                        </div>
                      ) : (
                        <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                          <XCircle className="w-4 h-4" />
                        </div>
                      )}
                      <div>
                        <p className="font-bold text-text-primary">
                          {item.accio === 'activate' ? t('athletesManager.historyActivated') : t('athletesManager.historyDeactivated')}
                        </p>
                        {item.motiu && (
                          <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-extrabold">
                            {t('athletesManager.historyReason', { reason: getDeactivationReasonLabel(item.motiu) })}
                          </span>
                        )}
                        {item.observacions && (
                          <p className="text-[11px] text-slate-600 italic mt-0.5">{item.observacions}</p>
                        )}
                        {item.changed_by && (
                          <p className="text-[11px] text-text-muted mt-0.5">{t('athletesManager.historyBy', { user: item.changed_by })}</p>
                        )}
                      </div>
                    </div>
                    <div className="text-right text-[11px] text-text-muted flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>{new Date(item.created_at).toLocaleString(dateLocale)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-border flex justify-end">
              <button
                onClick={() => setHistoryAtleta(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-text-secondary hover:bg-bg-hover transition-colors"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Reassign Coach */}
      {reassignAtletaItem && (() => {
        const currentCoachNom =
          reassignAtletaItem.entrenador_nom ||
          entrenadorsList.find(c => c.id === reassignAtletaItem.entrenador_id)?.nom ||
          t('athletesManager.unspecifiedCoach')
        const isUnchanged = !!reassignAtletaItem.entrenador_id && selectedEntrenadorId === reassignAtletaItem.entrenador_id

        return (
          <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
            <div className="bg-white w-full max-w-md p-6 rounded-2xl shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <h3 className="text-base font-black text-text-primary flex items-center gap-2">
                  <ArrowLeftRight className="w-4 h-4 text-amber-500" />
                  {t('athletesManager.modalReassignTitle')}
                </h3>
                <button
                  onClick={() => setReassignAtletaItem(null)}
                  aria-label={t('common.close')}
                  className="text-text-muted hover:text-text-primary p-1 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl flex items-center justify-between text-xs">
                <span className="font-bold text-indigo-900 uppercase tracking-wide text-[11px]">{t('athletesManager.currentCoachLabel')}</span>
                <span className="font-black text-indigo-950 bg-white px-2.5 py-1 rounded-lg border border-indigo-200">
                  {currentCoachNom}
                </span>
              </div>

              <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p>
                  {t('athletesManager.reassignWarningText', { name: `${reassignAtletaItem.nom} ${reassignAtletaItem.cognoms}`.trim() })}
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="athletes-manager-page-athletes-manager-assigned-coach-" className="block text-xs font-bold text-text-secondary uppercase">
                  {t('athletesManager.assignedCoachLabel')}
                </label>
                <select id="athletes-manager-page-athletes-manager-assigned-coach-"
                  value={selectedEntrenadorId}
                  onChange={e => setSelectedEntrenadorId(e.target.value)}
                  className="w-full px-3 py-2 bg-bg-base border border-border rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                >
                  <option value="">{t('athletesManager.selectCoachPlaceholder')}</option>
                  {entrenadorsList.map(coach => (
                    <option key={coach.id} value={coach.id}>
                      {coach.nom}{coach.id === reassignAtletaItem.entrenador_id ? ` ${t('athletesManager.currentSuffix')}` : ''}
                    </option>
                  ))}
                </select>
                {isUnchanged && (
                  <p className="text-[11px] text-slate-500">
                    {t('athletesManager.unchangedCoachHint')}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
                <button
                  onClick={() => setReassignAtletaItem(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-text-secondary hover:bg-bg-hover transition-colors"
                >
                  {t('common.cancel')}
                </button>
                <button
                  onClick={handleConfirmReassign}
                  disabled={reassigning || !selectedEntrenadorId || isUnchanged}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-sm flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {reassigning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowLeftRight className="w-3.5 h-3.5" />}
                  {t('athletesManager.confirmReassignBtn')}
                </button>
              </div>
            </div>
          </div>
        )
      })()}
      {/* MODAL CONFIGURACIÓ ECONÒMICA & QUOTA */}
      {economicaAtleta && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white w-full max-w-lg p-6 rounded-2xl shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="text-base font-black text-text-primary flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-600" />
                {t('athletesManager.modalEconomicaTitle')}
              </h3>
              <button
                onClick={() => setEconomicaAtleta(null)}
                aria-label={t('common.close')}
                className="text-text-muted hover:text-text-primary p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {economicaLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-text-muted text-xs">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                <span>{t('athletesManager.loadingEconomica')}</span>
              </div>
            ) : economicaData ? (
              <form onSubmit={handleSaveEconomica} className="space-y-4 text-xs">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-900 text-sm">{economicaData.nom} {economicaData.cognoms}</div>
                    <div className="text-[11px] text-slate-500">{economicaData.email} {economicaData.nif_cif ? `· NIF: ${economicaData.nif_cif}` : ''}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                    {t('athletesManager.athleteBadge')}
                  </span>
                </div>

                {/* QUOTES RECURRENTS DE L'ATLETA (1-a-N) */}
                {(() => {
                  const quotaArticles =
                    articlesList.filter(a => a.tipus !== 'compra' && (a.es_recurrent || a.categoria === 'entrenament_recurrent')).length > 0
                      ? articlesList.filter(a => a.tipus !== 'compra' && (a.es_recurrent || a.categoria === 'entrenament_recurrent'))
                      : articlesList.filter(a => a.tipus !== 'compra')
                  const currentQuotes = economicaData.quotes || []
                  const activeMonthlyTotal = currentQuotes
                    .filter(q => !q.pausat && q.article_id)
                    .reduce((acc, q) => {
                      const art = articlesList.find(a => a.id === q.article_id)
                      if (!art) return acc
                      const pvp = art.preu_final || Number((art.preu_base * (1 + art.iva_percentatge / 100)).toFixed(2))
                      return acc + pvp
                    }, 0)
                  const mainCoachName = economicaData.entrenador_principal_nom || ''

                  return (
                    <div className="space-y-2.5 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-900 uppercase">
                            {t('athletesManager.quotasSectionTitle')}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {t('athletesManager.quotasSectionHint')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const defaultArtId = quotaArticles[0]?.id || ''
                            setEconomicaData({
                              ...economicaData,
                              quotes: [
                                ...currentQuotes,
                                { article_id: defaultArtId, entrenador_id: null, pausat: false },
                              ],
                            })
                          }}
                          className="shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{t('athletesManager.addQuotaBtn')}</span>
                        </button>
                      </div>

                      {articlesList.length === 0 ? (
                        <p className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded-xl border border-amber-200">
                          {t('athletesManager.noArticlesWarning')}
                        </p>
                      ) : currentQuotes.length === 0 ? (
                        <p className="text-[11px] text-slate-500 italic py-2 text-center bg-white border border-dashed border-slate-300 rounded-lg">
                          {t('athletesManager.noQuotasAssigned')}
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {currentQuotes.map((q, idx) => {
                            const artSelectId = `athlete-quota-article-${idx}`
                            const coachSelectId = `athlete-quota-coach-${idx}`
                            return (
                              <div
                                key={q.id || `new-${idx}`}
                                className={`p-3 rounded-xl border space-y-2 transition-colors ${
                                  q.pausat ? 'bg-amber-50/70 border-amber-300' : 'bg-white border-slate-200'
                                }`}
                              >
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  <div>
                                    <label htmlFor={artSelectId} className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                                      {t('athletesManager.quotaRowArticleLabel')}
                                    </label>
                                    <select
                                      id={artSelectId}
                                      value={q.article_id || ''}
                                      onChange={e => {
                                        const next = [...currentQuotes]
                                        next[idx] = { ...next[idx], article_id: e.target.value }
                                        setEconomicaData({ ...economicaData, quotes: next })
                                      }}
                                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium"
                                    >
                                      <option value="">{t('athletesManager.noQuotaOption')}</option>
                                      {quotaArticles.map(art => {
                                        const pvp = art.preu_final || Number((art.preu_base * (1 + art.iva_percentatge / 100)).toFixed(2))
                                        const periodLabel = art.periodicitat_mesos === 1
                                          ? t('athletesManager.periodMonthly')
                                          : art.periodicitat_mesos === 3
                                          ? t('athletesManager.periodQuarterly')
                                          : art.periodicitat_mesos === 6
                                          ? t('athletesManager.periodSemiannual')
                                          : t('athletesManager.periodAnnual')
                                        return (
                                          <option key={art.id} value={art.id}>
                                            {art.nom} - {pvp.toFixed(2)} € ({t('athletesManager.vatIncl')}) ({periodLabel})
                                          </option>
                                        )
                                      })}
                                    </select>
                                  </div>
                                  <div>
                                    <label htmlFor={coachSelectId} className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                                      {t('athletesManager.quotaRowCoachLabel')}
                                    </label>
                                    <select
                                      id={coachSelectId}
                                      value={q.entrenador_id || ''}
                                      onChange={e => {
                                        const next = [...currentQuotes]
                                        next[idx] = { ...next[idx], entrenador_id: e.target.value || null }
                                        setEconomicaData({ ...economicaData, quotes: next })
                                      }}
                                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium"
                                    >
                                      <option value="">
                                        {mainCoachName
                                          ? t('athletesManager.quotaRowDefaultCoach', { name: mainCoachName })
                                          : t('athletesManager.quotaRowDefaultCoachGeneric')}
                                      </option>
                                      {entrenadorsList.map(coach => (
                                        <option key={coach.id} value={coach.id}>
                                          {coach.nom}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </div>

                                <div className="flex items-center justify-between pt-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = [...currentQuotes]
                                      next[idx] = { ...next[idx], pausat: !next[idx].pausat }
                                      setEconomicaData({ ...economicaData, quotes: next })
                                    }}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                                      q.pausat
                                        ? 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200'
                                        : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                    }`}
                                  >
                                    {q.pausat ? <PauseCircle className="w-3.5 h-3.5" /> : <PlayCircle className="w-3.5 h-3.5" />}
                                    <span>{q.pausat ? t('athletesManager.quotaRowPaused') : t('athletesManager.quotaRowActive')}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = currentQuotes.filter((_, i) => i !== idx)
                                      setEconomicaData({ ...economicaData, quotes: next })
                                    }}
                                    className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg"
                                    title={t('athletesManager.quotaRowRemove')}
                                    aria-label={t('athletesManager.quotaRowRemove')}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}

                      {currentQuotes.length > 0 && (
                        <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200">
                          <span className="text-slate-500">{t('athletesManager.quotasPauseAllHint')}</span>
                          <span className="font-black text-emerald-700 whitespace-nowrap">
                            {t('athletesManager.quotasActiveTotal', { amount: activeMonthlyTotal.toFixed(2) })}
                          </span>
                        </div>
                      )}
                    </div>
                  )
                })()}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="athletes-manager-page-athletes-manager-field-payment-m" className="block text-xs font-bold text-slate-700 uppercase mb-1">
                      {t('athletesManager.fieldPaymentMethod')}
                    </label>
                    <select id="athletes-manager-page-athletes-manager-field-payment-m"
                      value={economicaData.forma_pagament || 'sepa_domiciliacio'}
                      onChange={e => setEconomicaData({ ...economicaData, forma_pagament: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium"
                    >
                      <option value="sepa_domiciliacio">{t('athletesManager.paySepa')}</option>
                      <option value="transferencia">{t('athletesManager.payTransfer')}</option>
                      <option value="targeta">{t('athletesManager.payCard')}</option>
                      <option value="efectiu">{t('athletesManager.payCash')}</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="athletes-manager-page-athletes-manager-field-iban" className="block text-xs font-bold text-slate-700 uppercase mb-1">
                      {t('athletesManager.fieldIban')}
                    </label>
                    <input id="athletes-manager-page-athletes-manager-field-iban"
                      type="text"
                      value={economicaData.iban || ''}
                      onChange={e => setEconomicaData({ ...economicaData, iban: e.target.value })}
                      placeholder="ES00 0000 0000 0000 0000 0000"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                    />
                  </div>
                </div>

                {/* UNITATS DE NEGOCI DE L'ATLETA (1 o N) */}
                {economicaData.disponibles_unitats_negoci && economicaData.disponibles_unitats_negoci.length > 0 && (
                  <div className="p-3 bg-indigo-50/50 border border-indigo-200/80 rounded-xl space-y-2">
                    <span className="block text-xs font-bold text-indigo-950 uppercase">
                      {t('athletesManager.fieldBusinessUnits')}
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {economicaData.disponibles_unitats_negoci.map(une => {
                        const currentIDs = economicaData.unitat_negoci_ids || []
                        const active = currentIDs.includes(une.id)
                        return (
                          <button
                            key={une.id}
                            type="button"
                            onClick={() => {
                              const next = active
                                ? currentIDs.filter(id => id !== une.id)
                                : [...currentIDs, une.id]
                              setEconomicaData({ ...economicaData, unitat_negoci_ids: next })
                            }}
                            className={`px-2.5 py-1 rounded-full text-xs font-bold border transition-all ${
                              active
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                : 'bg-white text-slate-600 border-slate-300 hover:border-indigo-400'
                            }`}
                          >
                            {active ? '✓ ' : '+ '}
                            {une.nom}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* DADES FISCALS DE FACTURACIÓ */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                    <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                      {t('athletesManager.fiscalDataTitle')}
                    </span>
                    {!economicaData.nif_cif ? (
                      <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                        {t('athletesManager.nifPending')}
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                        {t('athletesManager.nifProvided')}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="athletes-manager-page-athletes-manager-field-tax-id" className="block text-slate-600 font-bold text-[11px] mb-1">{t('athletesManager.fieldTaxId')}</label>
                      <input id="athletes-manager-page-athletes-manager-field-tax-id"
                        type="text"
                        value={economicaData.nif_cif || ''}
                        onChange={e => setEconomicaData({ ...economicaData, nif_cif: e.target.value })}
                        placeholder="12345678X"
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label htmlFor="athletes-manager-page-athletes-manager-field-fiscal-na" className="block text-slate-600 font-bold text-[11px] mb-1">{t('athletesManager.fieldFiscalName')}</label>
                      <input id="athletes-manager-page-athletes-manager-field-fiscal-na"
                        type="text"
                        value={economicaData.nom_fiscal || ''}
                        onChange={e => setEconomicaData({ ...economicaData, nom_fiscal: e.target.value })}
                        placeholder={`${economicaData.nom} ${economicaData.cognoms}`}
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <label htmlFor="athletes-manager-page-athletes-manager-field-fiscal-ad" className="block text-slate-600 font-bold text-[11px] mb-1">{t('athletesManager.fieldFiscalAddress')}</label>
                      <input id="athletes-manager-page-athletes-manager-field-fiscal-ad"
                        type="text"
                        value={economicaData.adreca || ''}
                        onChange={e => setEconomicaData({ ...economicaData, adreca: e.target.value })}
                        placeholder={t('athletesManager.fieldFiscalAddressPlaceholder')}
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="athletes-manager-page-athletes-manager-field-postal-co" className="block text-slate-600 font-bold text-[11px] mb-1">{t('athletesManager.fieldPostalCode')}</label>
                      <input id="athletes-manager-page-athletes-manager-field-postal-co"
                        type="text"
                        value={economicaData.cp || ''}
                        onChange={e => setEconomicaData({ ...economicaData, cp: e.target.value })}
                        placeholder="08001"
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label htmlFor="athletes-manager-page-athletes-manager-field-city" className="block text-slate-600 font-bold text-[11px] mb-1">{t('athletesManager.fieldCity')}</label>
                      <input id="athletes-manager-page-athletes-manager-field-city"
                        type="text"
                        value={economicaData.poblacio || ''}
                        onChange={e => setEconomicaData({ ...economicaData, poblacio: e.target.value })}
                        placeholder="Girona"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="athletes-manager-page-athletes-manager-field-province" className="block text-slate-600 font-bold text-[11px] mb-1">{t('athletesManager.fieldProvince')}</label>
                      <input id="athletes-manager-page-athletes-manager-field-province"
                        type="text"
                        value={economicaData.provincia || ''}
                        onChange={e => setEconomicaData({ ...economicaData, provincia: e.target.value })}
                        placeholder="Girona"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="athletes-manager-page-athletes-manager-field-country" className="block text-slate-600 font-bold text-[11px] mb-1">{t('athletesManager.fieldCountry')}</label>
                      <input id="athletes-manager-page-athletes-manager-field-country"
                        type="text"
                        value={economicaData.pais || 'ES'}
                        onChange={e => setEconomicaData({ ...economicaData, pais: e.target.value })}
                        placeholder="ES"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-xs uppercase font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="athletes-manager-page-athletes-manager-field-phone" className="block text-slate-600 font-bold text-[11px] mb-1">{t('athletesManager.fieldPhone')}</label>
                      <input id="athletes-manager-page-athletes-manager-field-phone"
                        type="text"
                        value={economicaData.telefon || ''}
                        onChange={e => setEconomicaData({ ...economicaData, telefon: e.target.value })}
                        placeholder="+34 600..."
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Nota sobre pauses independents per quota */}
                {(economicaData.quotes || []).length === 0 && (
                  <div className="p-3.5 bg-amber-50/60 border border-amber-200 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-bold text-xs text-amber-950 flex items-center gap-1.5">
                          <span>{t('athletesManager.pauseBillingTitle')}</span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-200 text-amber-900 font-bold">{t('athletesManager.coachesOnlyBadge')}</span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {t('athletesManager.pauseBillingDesc')}
                        </div>
                      </div>
                      <label htmlFor="athletes-manager-page-global-pause" className="relative inline-flex items-center cursor-pointer shrink-0 ml-3">
                        <input
                          id="athletes-manager-page-global-pause"
                          type="checkbox"
                          checked={economicaData.pausat_facturacio}
                          onChange={e => setEconomicaData({ ...economicaData, pausat_facturacio: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                      </label>
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEconomicaAtleta(null)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={economicaSaving}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {economicaSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    {t('athletesManager.saveConfigBtn')}
                  </button>
                </div>
              </form>
            ) : (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-text-muted text-xs text-center">
                <AlertTriangle className="w-8 h-8 text-amber-500" />
                <span className="font-bold text-slate-800 text-sm">{t('athletesManager.economicaLoadErrorTitle')}</span>
                <p className="text-slate-500 text-xs max-w-xs">
                  {t('athletesManager.economicaLoadErrorDesc')}
                </p>
                <button
                  type="button"
                  onClick={() => economicaAtleta && openEconomicaModal(economicaAtleta)}
                  className="mt-2 px-3.5 py-2 bg-emerald-600 text-white font-bold rounded-xl text-xs hover:bg-emerald-700 transition-colors"
                >
                  {t('athletesManager.retryBtn')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Motiu de baixa / desactivació */}
      {deactivatingAtleta && (
        <div className="fixed inset-0 z-[90] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 border border-rose-200 flex items-center justify-center">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">{t('athletesManager.modalDeactivateTitle')}</h3>
                  <p className="text-xs text-slate-500">
                    {deactivatingAtleta.nom} {deactivatingAtleta.cognoms}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeactivatingAtleta(null)}
                aria-label={t('common.close')}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmDeactivate} className="p-5 space-y-4">
              {deactivateError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {deactivateError}
                </div>
              )}

              <div>
                <label htmlFor="athletes-manager-page-athletes-manager-field-deactivat" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {t('athletesManager.fieldDeactivationReason')}
                </label>
                <select id="athletes-manager-page-athletes-manager-field-deactivat"
                  required
                  value={deactivateMotiu}
                  onChange={e => setDeactivateMotiu(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:outline-none focus:border-rose-500"
                >
                  {DEACTIVATION_REASONS.map(m => (
                    <option key={m} value={m}>
                      {getDeactivationReasonLabel(m)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="athletes-manager-page-athletes-manager-field-observati" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {t('athletesManager.fieldObservations', {
                    suffix: deactivateMotiu === 'Altres' ? '*' : t('athletesManager.observationsOptional')
                  })}
                </label>
                <textarea id="athletes-manager-page-athletes-manager-field-observati"
                  rows={3}
                  required={deactivateMotiu === 'Altres'}
                  value={deactivateObs}
                  onChange={e => setDeactivateObs(e.target.value)}
                  placeholder={
                    deactivateMotiu === 'Altres'
                      ? t('athletesManager.obsPlaceholderOther')
                      : t('athletesManager.obsPlaceholderDefault')
                  }
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setDeactivatingAtleta(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={deactivating}
                  className="px-5 py-2 rounded-xl text-xs font-extrabold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 inline-flex items-center gap-1.5 shadow-sm transition"
                >
                  {deactivating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{t('athletesManager.confirmDeactivateBtn')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
