import React, { useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookmarkCheck,
  CheckCircle2,
  EyeOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Upload,
  X,
  Zap,
} from 'lucide-react'
import {
  conciliarMovimentBancari,
  conciliarMovimentsVerdsBatch,
  deleteConciliacioAlies,
  desferConciliacioMovimentBancari,
  importarMovimentsBancarisCsv,
  listConciliacioAlies,
  listFinCompres,
  listFinDespeses,
  listFinFacturesVenda,
  listMovimentsBancaris,
  toggleIgnorarMovimentBancari,
  type ConciliarMovimentBancariPayload,
  type FinArticle,
  type FinClient,
  type FinCompra,
  type FinConciliacioAlies,
  type FinDespesa,
  type FinFacturaVenda,
  type FinMovimentBancari,
  type FinProveidor,
  type FinSerie,
  type FinUnitatNegoci,
} from '../api/finances'
import { ReconciliationActionModal } from '../features/finances/reconciliation/ReconciliationActionModal'
import { ReconciliationAliesModal } from '../features/finances/reconciliation/ReconciliationAliesModal'
import { getDateLocale } from '../i18n'
import { queryKeys } from '../lib/queryKeys'
import { getApiErrorMessage } from '../utils/errors'
import { RowActionsMenu, type RowActionItem } from './RowActionsMenu'

interface EntrenadorOption {
  id: string
  nom: string
}

interface BankReconciliationTabProps {
  clients: FinClient[]
  proveidors: FinProveidor[]
  articles: FinArticle[]
  unitats: FinUnitatNegoci[]
  series: FinSerie[]
  entrenadors: EntrenadorOption[]
  onNotify: (type: 'success' | 'error', text: string) => void
  onRefreshMasters: () => Promise<void> | void
}

interface ModalContext {
  mov: FinMovimentBancari
  pendingFactures: FinFacturaVenda[]
  pendingCreditCompres: FinCompra[]
  pendingCompres: FinCompra[]
  pendingDespeses: FinDespesa[]
  pendingAbonaments: FinFacturaVenda[]
  emittedOriginFactures: FinFacturaVenda[]
}

const EMPTY_ALIES: FinConciliacioAlies[] = []

export const BankReconciliationTab: React.FC<BankReconciliationTabProps> = ({
  clients,
  proveidors,
  articles,
  unitats,
  series,
  entrenadors,
  onNotify,
  onRefreshMasters,
}) => {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const dateLocale = getDateLocale(i18n.language)
  const fmtEur = (n: number) =>
    new Intl.NumberFormat(dateLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0) + ' €'
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [dragOver, setDragOver] = useState(false)

  // Filters
  const [estatFilter, setEstatFilter] = useState<'pendent' | 'verd' | 'ambar' | 'gris' | 'conciliat' | 'ignorat' | 'tots'>('pendent')
  const [tipusFilter, setTipusFilter] = useState<'tots' | 'entrades' | 'sortides'>('tots')
  const [searchQuery, setSearchQuery] = useState('')

  // Last CSV import banner
  const [importBanner, setImportBanner] = useState<{
    files_llegides: number
    nous_inserits: number
    duplicats_omesos: number
  } | null>(null)

  // Modals
  const [showAliesModal, setShowAliesModal] = useState(false)
  const [modalContext, setModalContext] = useState<ModalContext | null>(null)

  const reconciliationQuery = useQuery({
    queryKey: queryKeys.finances.reconciliation(),
    queryFn: () => listMovimentsBancaris('tots', 'tots'),
  })

  const aliesQuery = useQuery({
    queryKey: queryKeys.finances.reconciliationAlies(),
    queryFn: () => listConciliacioAlies().catch(() => EMPTY_ALIES),
  })

  const data = reconciliationQuery.data ?? null
  const aliesList = aliesQuery.data ?? EMPTY_ALIES
  const loading = reconciliationQuery.isFetching || aliesQuery.isFetching

  const invalidateReconciliation = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.finances.reconciliation() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.finances.reconciliationAlies() }),
    ])

  const importCsvMutation = useMutation({
    mutationFn: (file: File) => importarMovimentsBancarisCsv(file),
    onSuccess: async res => {
      setImportBanner(res)
      onNotify(
        'success',
        t('bankReconciliation.toastCsvProcessed', {
          inserted: res.nous_inserits,
          duplicates: res.duplicats_omesos,
        }),
      )
      setEstatFilter('pendent')
      await queryClient.invalidateQueries({ queryKey: queryKeys.finances.reconciliation() })
    },
    onError: (err: unknown) => {
      onNotify('error', getApiErrorMessage(err, t('bankReconciliation.errorCsvImport')))
    },
    onSettled: () => {
      if (fileInputRef.current) fileInputRef.current.value = ''
    },
  })

  const batchVerdsMutation = useMutation({
    mutationFn: () => conciliarMovimentsVerdsBatch(),
    onSuccess: async res => {
      onNotify(
        'success',
        t('bankReconciliation.toastBatchDone', {
          count: res.conciliats,
          skippedPart: res.omesos > 0 ? t('bankReconciliation.toastBatchSkipped', { count: res.omesos }) : '',
        }),
      )
      await queryClient.invalidateQueries({ queryKey: queryKeys.finances.reconciliation() })
      await onRefreshMasters()
    },
    onError: (err: unknown) => {
      onNotify('error', getApiErrorMessage(err, t('bankReconciliation.errorBatch')))
    },
  })

  const quickConfirmMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ConciliarMovimentBancariPayload; amount: number; name: string }) =>
      conciliarMovimentBancari(id, payload),
    onSuccess: async (_res, vars) => {
      onNotify('success', t('bankReconciliation.toastQuickConfirmed', { amount: fmtEur(vars.amount), name: vars.name }))
      await invalidateReconciliation()
      await onRefreshMasters()
    },
    onError: (err: unknown) => {
      onNotify('error', getApiErrorMessage(err, t('bankReconciliation.errorConfirm')))
    },
  })

  const toggleIgnoreMutation = useMutation({
    mutationFn: ({ id, nextIgnorar }: { id: string; nextIgnorar: boolean }) =>
      toggleIgnorarMovimentBancari(id, nextIgnorar),
    onSuccess: async (_res, vars) => {
      onNotify('success', vars.nextIgnorar ? t('bankReconciliation.toastIgnored') : t('bankReconciliation.toastReactivated'))
      await queryClient.invalidateQueries({ queryKey: queryKeys.finances.reconciliation() })
    },
    onError: (err: unknown) => {
      onNotify('error', getApiErrorMessage(err, t('bankReconciliation.errorToggleIgnore')))
    },
  })

  const undoMutation = useMutation({
    mutationFn: (id: string) => desferConciliacioMovimentBancari(id),
    onSuccess: async () => {
      onNotify('success', t('bankReconciliation.toastUndone'))
      await queryClient.invalidateQueries({ queryKey: queryKeys.finances.reconciliation() })
      await onRefreshMasters()
    },
    onError: (err: unknown) => {
      onNotify('error', getApiErrorMessage(err, t('bankReconciliation.errorUndo')))
    },
  })

  const deleteAliesMutation = useMutation({
    mutationFn: (id: string) => deleteConciliacioAlies(id),
    onSuccess: async () => {
      onNotify('success', t('bankReconciliation.toastAliasDeleted'))
      await invalidateReconciliation()
    },
    onError: (err: unknown) => {
      onNotify('error', getApiErrorMessage(err, t('bankReconciliation.errorDeleteAlias')))
    },
  })

  const handleUploadFile = (file?: File | null) => {
    if (!file) return
    importCsvMutation.mutate(file)
  }

  const handleBatchConciliarVerds = () => {
    if (!data || data.verds === 0) return
    batchVerdsMutation.mutate()
  }

  const openResolutionModal = async (m: FinMovimentBancari) => {
    if (m.import > 0) {
      const [allEmeses, compPend] = await Promise.all([
        listFinFacturesVenda({ estat_document: 'emesa' }).catch(() => []),
        listFinCompres({ estat_pagament: 'pendent' }).catch(() => []),
      ])
      const pend = (allEmeses || []).filter(
        f =>
          f.tipus_factura !== 'R1' &&
          (f.estat_cobrament === 'pendent' || f.estat_cobrament === 'parcial' || f.estat_cobrament === 'impagada') &&
          f.import_pendent > 0.009,
      )
      const creditCompres = (compPend || []).filter(c => c.total_pagar < -0.009)
      setModalContext({
        mov: m,
        pendingFactures: pend,
        pendingCreditCompres: creditCompres,
        pendingCompres: [],
        pendingDespeses: [],
        pendingAbonaments: [],
        emittedOriginFactures: [],
      })
    } else {
      const [compPend, despPend, allEmeses] = await Promise.all([
        listFinCompres({ estat_pagament: 'pendent' }).catch(() => []),
        listFinDespeses({ estat_pagament: 'pendent' }).catch(() => []),
        listFinFacturesVenda({ estat_document: 'emesa' }).catch(() => []),
      ])
      const posCompres = (compPend || []).filter(c => c.total_pagar >= -0.009)
      const pendAb = (allEmeses || []).filter(
        f => f.tipus_factura === 'R1' && f.estat_cobrament === 'pendent' && f.total_factura < -0.009,
      )
      const origF1 = (allEmeses || []).filter(f => f.tipus_factura !== 'R1' && f.total_factura > 0.009)
      setModalContext({
        mov: m,
        pendingFactures: [],
        pendingCreditCompres: [],
        pendingCompres: posCompres,
        pendingDespeses: despPend || [],
        pendingAbonaments: pendAb,
        emittedOriginFactures: origF1,
      })
    }
  }

  const handleQuickConfirmTopCandidate = (m: FinMovimentBancari) => {
    if (!m.candidats || m.candidats.length === 0) return
    const top = m.candidats[0]
    let payload: ConciliarMovimentBancariPayload

    if (top.tipus === 'factura_venda' || top.tipus === 'factures_multiples') {
      payload = {
        mode: 'factures_venda',
        factura_ids: top.document_ids && top.document_ids.length > 0 ? top.document_ids : [top.document_id],
      }
    } else if (top.tipus === 'abonament_venda') {
      payload = {
        mode: 'abonament_venda',
        abonament_id: top.document_id,
      }
    } else if (top.tipus === 'abonament_compra') {
      payload = {
        mode: 'abonament_compra',
        compra_id: top.document_id,
      }
    } else if (top.tipus === 'compra') {
      payload = {
        mode: 'compra',
        compra_id: top.document_id,
      }
    } else if (top.tipus === 'despesa') {
      payload = {
        mode: 'despesa',
        despesa_id: top.document_id,
      }
    } else {
      void openResolutionModal(m)
      return
    }

    quickConfirmMutation.mutate({ id: m.id, payload, amount: m.import, name: top.tercer_nom })
  }

  const visibleMoviments = useMemo(() => {
    if (!data) return []
    const q = searchQuery.trim().toLowerCase()
    return data.moviments.filter(m => {
      if (estatFilter === 'pendent' && m.estat !== 'pendent') return false
      if ((estatFilter === 'verd' || estatFilter === 'ambar' || estatFilter === 'gris') && (m.estat !== 'pendent' || m.semafor !== estatFilter)) {
        return false
      }
      if ((estatFilter === 'conciliat' || estatFilter === 'ignorat') && m.estat !== estatFilter) return false

      if (tipusFilter === 'entrades' && m.import <= 0) return false
      if (tipusFilter === 'sortides' && m.import >= 0) return false

      if (q) {
        const hay = `${m.observacions} ${m.concepte} ${m.remesa} ${m.import} ${m.resum_conciliacio} ${m.candidats?.[0]?.tercer_nom || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [data, estatFilter, tipusFilter, searchQuery])

  const importing = importCsvMutation.isPending
  const batchProcessing = batchVerdsMutation.isPending

  return (
    <div className="space-y-6 animate-fade-in">
      {reconciliationQuery.isError && (
        <div className="glass-card p-4 border-rose-200 bg-rose-50 text-rose-800 text-xs font-bold flex items-center justify-between gap-3">
          <span>{getApiErrorMessage(reconciliationQuery.error, t('bankReconciliation.errorLoading'))}</span>
          <button
            type="button"
            onClick={() => void invalidateReconciliation()}
            className="px-3 py-1.5 bg-white border border-rose-200 rounded-lg text-rose-700 hover:bg-rose-100"
          >
            {t('bankReconciliation.refreshTitle')}
          </button>
        </div>
      )}

      {/* 1. Capçalera + Dropzone CSV BBVA */}
      <div
        onDragOver={e => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={e => {
          e.preventDefault()
          setDragOver(false)
          const f = e.dataTransfer.files?.[0]
          if (f) handleUploadFile(f)
        }}
        className={`glass-card p-5 border-2 transition-all ${
          dragOver ? 'border-emerald-500 bg-emerald-50/60' : 'border-dashed border-emerald-200/80'
        }`}
      >
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200">
                {t('bankReconciliation.badge')}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-text-primary">{t('bankReconciliation.title')}</h2>
            <p className="text-xs text-text-muted max-w-2xl">
              {t('bankReconciliation.subtitlePrefix')} <strong>BBVA Histórico movimientos.csv</strong>.{' '}
              {t('bankReconciliation.subtitleMiddle')} <code>Remesa</code> {t('bankReconciliation.subtitleSuffix')}
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={e => handleUploadFile(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-2"
            >
              {importing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              <span>{importing ? t('bankReconciliation.importingCsv') : t('bankReconciliation.uploadCsvBtn')}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAliesModal(true)}
              className="px-3.5 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5"
            >
              <BookmarkCheck className="w-4 h-4 text-indigo-600" />
              <span>{t('bankReconciliation.aliasMemoryBtn', { count: aliesList.length })}</span>
            </button>

            <button
              type="button"
              onClick={() => void invalidateReconciliation()}
              disabled={loading}
              className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
              title={t('bankReconciliation.refreshTitle')}
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
            </button>
          </div>
        </div>

        {importBanner && (
          <div className="mt-4 p-3 rounded-xl bg-emerald-50/90 border border-emerald-200 flex items-center justify-between gap-3 text-xs text-emerald-900">
            <div className="flex items-center gap-2 flex-wrap">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>
                <strong>{t('bankReconciliation.lastLoadLabel')}</strong>{' '}
                {t('bankReconciliation.lastLoadSummary', { read: importBanner.files_llegides })}{' '}
                <strong>{t('bankReconciliation.lastLoadAdded', { count: importBanner.nous_inserits })}</strong> ·{' '}
                {t('bankReconciliation.lastLoadDuplicates', { count: importBanner.duplicats_omesos })}
              </span>
            </div>
            <button onClick={() => setImportBanner(null)} aria-label={t('common.close')} className="text-emerald-700 hover:text-emerald-950 p-1">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* 2. KPI Cards de Semàfor + Acció Massiva */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div
          onClick={() => setEstatFilter('pendent')}
          className={`glass-card p-4 cursor-pointer border transition-all ${
            estatFilter === 'pendent' ? 'border-slate-800 ring-2 ring-slate-900/10' : 'border-border hover:border-slate-300'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">{t('bankReconciliation.kpiPendingTitle')}</p>
          <p className="text-2xl font-black text-slate-900 mt-1">{data?.pendents ?? 0}</p>
          <p className="text-[11px] text-text-muted mt-0.5">{t('bankReconciliation.kpiPendingSub', { total: data?.total_moviments ?? 0 })}</p>
        </div>

        <div
          onClick={() => setEstatFilter('verd')}
          className={`glass-card p-4 cursor-pointer border transition-all ${
            estatFilter === 'verd' ? 'border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-500/20' : 'border-emerald-200/70 hover:border-emerald-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">{t('bankReconciliation.kpiGreenTitle')}</p>
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-emerald-700 mt-1">{data?.verds ?? 0}</p>
          <p className="text-[11px] text-emerald-700/80 mt-0.5">{t('bankReconciliation.kpiGreenSub')}</p>
        </div>

        <div
          onClick={() => setEstatFilter('ambar')}
          className={`glass-card p-4 cursor-pointer border transition-all ${
            estatFilter === 'ambar' ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-500/20' : 'border-amber-200/70 hover:border-amber-400'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">{t('bankReconciliation.kpiAmberTitle')}</p>
          <p className="text-2xl font-black text-amber-700 mt-1">{data?.ambars ?? 0}</p>
          <p className="text-[11px] text-amber-700/80 mt-0.5">{t('bankReconciliation.kpiAmberSub')}</p>
        </div>

        <div
          onClick={() => setEstatFilter('gris')}
          className={`glass-card p-4 cursor-pointer border transition-all ${
            estatFilter === 'gris' ? 'border-slate-500 bg-slate-50 ring-2 ring-slate-400/20' : 'border-slate-200 hover:border-slate-400'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">{t('bankReconciliation.kpiGreyTitle')}</p>
          <p className="text-2xl font-black text-slate-700 mt-1">{data?.grisos ?? 0}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">{t('bankReconciliation.kpiGreySub')}</p>
        </div>

        <div
          onClick={() => setEstatFilter('conciliat')}
          className={`glass-card p-4 cursor-pointer border transition-all ${
            estatFilter === 'conciliat' ? 'border-teal-600 bg-teal-50/40 ring-2 ring-teal-500/20' : 'border-border hover:border-teal-300'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-teal-800">{t('bankReconciliation.kpiReconciledTitle')}</p>
          <p className="text-2xl font-black text-teal-700 mt-1">{data?.conciliats ?? 0}</p>
          <p className="text-[11px] text-text-muted mt-0.5">
            {data?.ignorats ? t('bankReconciliation.kpiIgnoredSub', { count: data.ignorats }) : t('bankReconciliation.kpiMatchedSub')}
          </p>
        </div>
      </div>

      {/* 3. Barra d'Acció Massiva per Verds + Filtres */}
      <div className="glass-card p-4 flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'pendent', label: t('bankReconciliation.filterPending', { count: data?.pendents ?? 0 }) },
              { id: 'verd', label: t('bankReconciliation.filterGreen', { count: data?.verds ?? 0 }) },
              { id: 'ambar', label: t('bankReconciliation.filterAmber', { count: data?.ambars ?? 0 }) },
              { id: 'gris', label: t('bankReconciliation.filterGrey', { count: data?.grisos ?? 0 }) },
              { id: 'conciliat', label: t('bankReconciliation.filterReconciled', { count: data?.conciliats ?? 0 }) },
              { id: 'ignorat', label: t('bankReconciliation.filterIgnored', { count: data?.ignorats ?? 0 }) },
              { id: 'tots', label: t('bankReconciliation.filterAll') },
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setEstatFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                estatFilter === tab.id ? 'bg-slate-900 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => setTipusFilter('tots')}
              className={`px-2.5 py-1 rounded-lg transition-colors ${tipusFilter === 'tots' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'}`}
            >
              {t('bankReconciliation.typeAll')}
            </button>
            <button
              type="button"
              onClick={() => setTipusFilter('entrades')}
              className={`px-2.5 py-1 rounded-lg transition-colors ${tipusFilter === 'entrades' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600'}`}
            >
              {t('bankReconciliation.typeInflows')}
            </button>
            <button
              type="button"
              onClick={() => setTipusFilter('sortides')}
              className={`px-2.5 py-1 rounded-lg transition-colors ${tipusFilter === 'sortides' ? 'bg-white text-rose-700 shadow-2xs' : 'text-slate-600'}`}
            >
              {t('bankReconciliation.typeOutflows')}
            </button>
          </div>

          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={t('bankReconciliation.searchPlaceholder')}
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-emerald-500"
            />
          </div>

          {(data?.verds ?? 0) > 0 && (
            <button
              type="button"
              onClick={handleBatchConciliarVerds}
              disabled={batchProcessing}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-black shadow-sm transition-all flex items-center gap-1.5"
            >
              {batchProcessing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              <span>{t('bankReconciliation.batchConfirmBtn', { count: data?.verds ?? 0 })}</span>
            </button>
          )}
        </div>
      </div>

      {/* 4. Taula de Moviments Bancaris */}
      <div className="glass-card overflow-hidden">
        {visibleMoviments.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-bold text-slate-700">
              {(data?.total_moviments ?? 0) === 0
                ? t('bankReconciliation.emptyNoCsvTitle')
                : t('bankReconciliation.emptyFilterTitle')}
            </p>
            <p className="text-xs text-text-muted">
              {(data?.total_moviments ?? 0) === 0
                ? t('bankReconciliation.emptyNoCsvSub')
                : t('bankReconciliation.emptyFilterSub')}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                  <th className="py-3 px-4">{t('bankReconciliation.thValueDate')}</th>
                  <th className="py-3 px-4">{t('bankReconciliation.thNotesRemesa')}</th>
                  <th className="py-3 px-4 text-right">{t('bankReconciliation.thAmount')}</th>
                  <th className="py-3 px-4">{t('bankReconciliation.thProposal')}</th>
                  <th className="py-3 px-4 text-right">{t('bankReconciliation.thActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleMoviments.map(m => {
                  const top = m.candidats?.[0]
                  const isDirectConfirmable =
                    top &&
                    (top.tipus === 'factura_venda' ||
                      top.tipus === 'factures_multiples' ||
                      top.tipus === 'abonament_venda' ||
                      top.tipus === 'abonament_compra' ||
                      top.tipus === 'compra' ||
                      top.tipus === 'despesa')

                  return (
                    <tr
                      key={m.id}
                      className={`transition-colors ${
                        m.semafor === 'verd'
                          ? 'bg-emerald-50/25 hover:bg-emerald-50/50'
                          : m.estat === 'conciliat'
                          ? 'bg-slate-50/40'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap align-top">
                        <div className="font-bold text-slate-900">{m.data_valor}</div>
                        {m.data_proces !== m.data_valor && (
                          <div className="text-[10px] text-slate-400">
                            {t('bankReconciliation.processDate', { date: m.data_proces })}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top max-w-xs">
                        <div className="font-bold text-slate-900 break-words">
                          {m.observacions || (
                            <span className="italic text-slate-400">{m.concepte || t('bankReconciliation.noNotes')}</span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                          <span>{m.remesa}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-right align-top">
                        <span
                          className={`inline-flex items-center gap-1 font-black text-sm ${
                            m.import >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {m.import >= 0 ? (
                            <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5 text-rose-600" />
                          )}
                          {m.import >= 0 ? `+${fmtEur(m.import)}` : fmtEur(m.import)}
                        </span>
                      </td>

                      <td className="py-3 px-4 align-top">
                        {m.estat === 'conciliat' ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800">
                              <CheckCircle2 className="w-3 h-3" /> {t('bankReconciliation.statusReconciled')}
                            </span>
                            <p className="text-xs font-semibold text-slate-700 mt-1">{m.resum_conciliacio}</p>
                          </div>
                        ) : m.estat === 'ignorat' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                            {t('bankReconciliation.statusIgnored')}
                          </span>
                        ) : top ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                  m.semafor === 'verd'
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                    : m.semafor === 'ambar'
                                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                                }`}
                              >
                                {m.semafor === 'verd'
                                  ? t('bankReconciliation.scoreUnique', { score: top.score })
                                  : t('bankReconciliation.scoreProposal', { score: top.score })}
                              </span>
                              <span className="font-bold text-slate-900">{top.tercer_nom}</span>
                              {top.numero_document && (
                                <span className="px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded font-mono text-[10px] font-bold">
                                  {top.numero_document}
                                </span>
                              )}
                              {top.es_parcial && (
                                <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded text-[10px] font-bold">
                                  {t('bankReconciliation.partialPaymentBadge', { amount: fmtEur(top.import_pendent) })}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600">{top.concepte}</p>
                            <p className="text-[10px] text-slate-400">{top.motiu_match}</p>
                            {m.candidats.length > 1 && (
                              <p className="text-[10px] font-semibold text-amber-700">
                                {t('bankReconciliation.moreCandidates', { count: m.candidats.length - 1 })}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 text-slate-500">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                              {t('bankReconciliation.noPriorMatch')}
                            </span>
                            <span className="text-[11px]"> {t('bankReconciliation.noPriorMatchHint')}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap align-top">
                        {m.estat === 'conciliat' ? (
                          <button
                            type="button"
                            onClick={() => undoMutation.mutate(m.id)}
                            disabled={undoMutation.isPending}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 rounded-lg text-[11px] font-bold transition-colors inline-flex items-center gap-1 disabled:opacity-50"
                            title={t('bankReconciliation.undoTitle')}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{t('bankReconciliation.undoBtn')}</span>
                          </button>
                        ) : m.estat === 'ignorat' ? (
                          <button
                            type="button"
                            onClick={() => toggleIgnoreMutation.mutate({ id: m.id, nextIgnorar: false })}
                            disabled={toggleIgnoreMutation.isPending}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold disabled:opacity-50"
                          >
                            {t('bankReconciliation.reactivateBtn')}
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            {isDirectConfirmable ? (
                              <button
                                type="button"
                                onClick={() => handleQuickConfirmTopCandidate(m)}
                                disabled={quickConfirmMutation.isPending}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors inline-flex items-center gap-1 shadow-2xs disabled:opacity-50 ${
                                  m.semafor === 'verd'
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                    : 'bg-amber-500 hover:bg-amber-600 text-white'
                                }`}
                                title={t('bankReconciliation.confirmTitle')}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{t('bankReconciliation.confirmBtn')}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void openResolutionModal(m)}
                                className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg text-[11px] font-bold transition-colors inline-flex items-center gap-1"
                              >
                                <Plus className="w-3.5 h-3.5 text-emerald-600" />
                                <span>
                                  {top ? t('bankReconciliation.createAndReconcile') : t('bankReconciliation.resolveOrCreate')}
                                </span>
                              </button>
                            )}

                            <RowActionsMenu
                              ariaLabel={t('bankReconciliation.rowActionsAria')}
                              items={
                                [
                                  ...(isDirectConfirmable
                                    ? [
                                        {
                                          key: 'resolve',
                                          label: t('bankReconciliation.actionResolveManual'),
                                          icon: <Plus className="w-3.5 h-3.5 text-emerald-600" />,
                                          onClick: () => void openResolutionModal(m),
                                        },
                                      ]
                                    : []),
                                  {
                                    key: 'ignore',
                                    label: t('bankReconciliation.actionIgnore'),
                                    icon: <EyeOff className="w-3.5 h-3.5" />,
                                    tone: 'amber',
                                    dividerBefore: isDirectConfirmable,
                                    onClick: () => toggleIgnoreMutation.mutate({ id: m.id, nextIgnorar: m.estat !== 'ignorat' }),
                                  },
                                ] satisfies RowActionItem[]
                              }
                            />
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalContext && (
        <ReconciliationActionModal
          key={modalContext.mov.id}
          activeMov={modalContext.mov}
          pendingFactures={modalContext.pendingFactures}
          pendingCreditCompres={modalContext.pendingCreditCompres}
          pendingCompres={modalContext.pendingCompres}
          pendingDespeses={modalContext.pendingDespeses}
          pendingAbonaments={modalContext.pendingAbonaments}
          emittedOriginFactures={modalContext.emittedOriginFactures}
          clients={clients}
          proveidors={proveidors}
          articles={articles}
          unitats={unitats}
          series={series}
          entrenadors={entrenadors}
          fmtEur={fmtEur}
          onNotify={onNotify}
          onRefreshMasters={onRefreshMasters}
          onClose={() => setModalContext(null)}
        />
      )}

      {showAliesModal && (
        <ReconciliationAliesModal
          aliesList={aliesList}
          deletingId={deleteAliesMutation.isPending ? deleteAliesMutation.variables : null}
          onClose={() => setShowAliesModal(false)}
          onDeleteAlies={id => deleteAliesMutation.mutate(id)}
        />
      )}
    </div>
  )
}
