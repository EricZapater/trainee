import React, { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  BookmarkCheck,
  Building2,
  CheckCircle2,
  FileCheck2,
  RefreshCw,
  UserPlus,
  X,
} from 'lucide-react'
import {
  conciliarMovimentBancari,
  type ConciliarMovimentBancariPayload,
  type FinArticle,
  type FinClient,
  type FinCompra,
  type FinDespesa,
  type FinFacturaVenda,
  type FinMovimentBancari,
  type FinProveidor,
  type FinSerie,
  type FinUnitatNegoci,
} from '../../../api/finances'
import { queryKeys } from '../../../lib/queryKeys'
import { getApiErrorMessage } from '../../../utils/errors'
import { guessCleanPersonName } from './reconciliationUtils'

interface EntrenadorOption {
  id: string
  nom: string
}

export interface ReconciliationActionModalProps {
  activeMov: FinMovimentBancari
  pendingFactures: FinFacturaVenda[]
  pendingCompres: FinCompra[]
  pendingDespeses: FinDespesesCompat[]
  clients: FinClient[]
  proveidors: FinProveidor[]
  articles: FinArticle[]
  unitats: FinUnitatNegoci[]
  series: FinSerie[]
  entrenadors: EntrenadorOption[]
  fmtEur: (n: number) => string
  onNotify: (type: 'success' | 'error', text: string) => void
  onRefreshMasters: () => Promise<void> | void
  onClose: () => void
}

type FinDespesesCompat = FinDespesa

function buildInitialModalState(
  m: FinMovimentBancari,
  pendingFactures: FinFacturaVenda[],
  pendingCompres: FinCompra[],
  pendingDespeses: FinDespesa[],
  clients: FinClient[],
  proveidors: FinProveidor[],
  articles: FinArticle[],
  unitats: FinUnitatNegoci[],
  entrenadors: EntrenadorOption[],
  defaultSportsService: string,
  defaultPurchaseConcept: string,
  defaultExpenseConcept: string,
) {
  const top = m.candidats?.[0]

  const vendaArts = articles.filter(a => a.actiu && (a.tipus === 'venda' || a.tipus === 'ambdos'))
  const obsLow = (m.observacions || '').toLowerCase()
  const matchedArt =
    (top?.article_id ? vendaArts.find(a => a.id === top.article_id) : undefined) ||
    vendaArts.find(a => {
      const words = a.nom
        .toLowerCase()
        .split(/\s+/)
        .filter(w => w.length >= 4 && w !== 'training' && w !== 'camp' && w !== 'quota')
      return words.some(w => obsLow.includes(w))
    }) ||
    vendaArts[0]

  const guessed = guessCleanPersonName(m.observacions)

  let inflowTab: 'vincular' | 'crear_venda' = 'vincular'
  let selectedClientFilter = ''
  let selectedFacturaIds: string[] = []
  let vendaClientId = clients[0]?.id || ''
  let crearNouAtleta = false

  if (m.import > 0) {
    if (top && (top.tipus === 'factura_venda' || top.tipus === 'factures_multiples')) {
      inflowTab = 'vincular'
      selectedClientFilter = top.tercer_id || ''
      selectedFacturaIds = top.document_ids && top.document_ids.length > 0 ? top.document_ids : [top.document_id]
      vendaClientId = top.tercer_id || clients[0]?.id || ''
      crearNouAtleta = false
    } else if (top && top.tipus === 'client_sense_factura') {
      inflowTab = 'crear_venda'
      vendaClientId = top.tercer_id || clients[0]?.id || ''
      crearNouAtleta = false
      selectedClientFilter = top.tercer_id || ''
      selectedFacturaIds = []
    } else {
      const exactSameImport = pendingFactures.filter(f => Math.abs(f.import_pendent - m.import) <= 0.02)
      if (exactSameImport.length > 0) {
        inflowTab = 'vincular'
        selectedClientFilter = ''
        selectedFacturaIds = [exactSameImport[0].id]
      } else {
        inflowTab = 'crear_venda'
        selectedClientFilter = ''
        selectedFacturaIds = []
      }
      vendaClientId = clients[0]?.id || ''
      crearNouAtleta = clients.length === 0
    }
  }

  let outflowTab: 'vincular' | 'crear_compra' | 'crear_despesa' = 'crear_compra'
  let vincularOutflowType: 'compra' | 'despesa' = 'compra'
  let selectedCompraId = ''
  let selectedDespesaId = ''

  if (m.import <= 0) {
    if (top && top.tipus === 'compra') {
      outflowTab = 'vincular'
      vincularOutflowType = 'compra'
      selectedCompraId = top.document_id
      selectedDespesaId = pendingDespeses[0]?.id || ''
    } else if (top && top.tipus === 'despesa') {
      outflowTab = 'vincular'
      vincularOutflowType = 'despesa'
      selectedDespesaId = top.document_id
      selectedCompraId = pendingCompres[0]?.id || ''
    } else if (top && top.tipus === 'plantilla_despesa') {
      outflowTab = 'crear_despesa'
    } else if (top && top.tipus === 'plantilla_proveidor') {
      outflowTab = 'crear_compra'
    } else if (pendingCompres.length > 0 || pendingDespeses.length > 0) {
      outflowTab = 'vincular'
      if (pendingCompres.length > 0) {
        vincularOutflowType = 'compra'
        selectedCompraId = pendingCompres[0].id
      } else {
        vincularOutflowType = 'despesa'
        selectedDespesaId = pendingDespeses[0].id
      }
    } else {
      outflowTab = 'crear_compra'
    }
  }

  const compraArts = articles.filter(a => a.actiu && (a.tipus === 'compra' || a.tipus === 'ambdos'))
  const isPartialCamp = Boolean(matchedArt && matchedArt.preu_final > m.import + 0.05 && matchedArt.categoria === 'training_camp')

  return {
    inflowTab,
    outflowTab,
    selectedClientFilter,
    selectedFacturaIds,
    crearNouAtleta,
    vendaClientId,
    nouAtletaNom: guessed.nom,
    nouAtletaCognoms: guessed.cognoms,
    vendaArticleId: matchedArt?.id || '',
    vendaUnitatId: top?.unitat_negoci_id || matchedArt?.unitat_negoci_id || unitats[0]?.id || '',
    vendaEntrenadorId: top?.entrenador_id || entrenadors[0]?.id || '',
    vendaConcepte: matchedArt
      ? `${matchedArt.nom}${m.observacions ? ` — ${m.observacions}` : ''}`
      : m.observacions || defaultSportsService,
    modalitatImportVenda: (isPartialCamp ? 'pvp_article_parcial' : 'import_moviment') as 'import_moviment' | 'pvp_article_parcial',
    totalPvpFactura: matchedArt?.preu_final && matchedArt.preu_final > m.import ? matchedArt.preu_final : m.import,
    vincularOutflowType,
    selectedCompraId,
    selectedDespesaId,
    crearNouProveidor: proveidors.length === 0,
    compraProveidorId: top?.tercer_id || proveidors[0]?.id || '',
    nouProveidorNom: m.observacions || '',
    compraNumFactura: 'BBVA-' + m.data_valor.replace(/-/g, ''),
    compraConcepte: m.observacions || m.concepte || defaultPurchaseConcept,
    compraArticleId: compraArts[0]?.id || '',
    compraUnitatId: top?.unitat_negoci_id || unitats[0]?.id || '',
    compraEntrenadorId: top?.entrenador_id || '',
    despesaCategoria: top?.categoria || 'banc',
    despesaBeneficiari: top?.tercer_nom || m.observacions || 'BBVA',
    despesaConcepte: m.observacions || m.concepte || defaultExpenseConcept,
    despesaUnitatId: top?.unitat_negoci_id || unitats[0]?.id || '',
    despesaEntrenadorId: top?.entrenador_id || '',
    guardarAlies: m.semafor === 'gris',
    patroAlies: m.observacions || m.concepte || '',
  }
}

export const ReconciliationActionModal: React.FC<ReconciliationActionModalProps> = ({
  activeMov,
  pendingFactures,
  pendingCompres,
  pendingDespeses,
  clients,
  proveidors,
  articles,
  unitats,
  series,
  entrenadors,
  fmtEur,
  onNotify,
  onRefreshMasters,
  onClose,
}) => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  const [init] = useState(() =>
    buildInitialModalState(
      activeMov,
      pendingFactures,
      pendingCompres,
      pendingDespeses,
      clients,
      proveidors,
      articles,
      unitats,
      entrenadors,
      t('bankReconciliation.defaultSportsService'),
      t('bankReconciliation.defaultPurchaseConcept'),
      t('bankReconciliation.defaultExpenseConcept'),
    ),
  )

  const [inflowTab, setInflowTab] = useState<'vincular' | 'crear_venda'>(init.inflowTab)
  const [outflowTab, setOutflowTab] = useState<'vincular' | 'crear_compra' | 'crear_despesa'>(init.outflowTab)

  // Inflow -> Vincular (1 or N invoices)
  const [selectedClientFilter, setSelectedClientFilter] = useState<string>(init.selectedClientFilter)
  const [invoiceSearch, setInvoiceSearch] = useState<string>('')
  const [selectedFacturaIds, setSelectedFacturaIds] = useState<string[]>(init.selectedFacturaIds)

  // Inflow -> Crear venda (+ Nou atleta amb email obligatori)
  const [crearNouAtleta, setCrearNouAtleta] = useState(init.crearNouAtleta)
  const [vendaClientId, setVendaClientId] = useState(init.vendaClientId)
  const [nouAtletaNom, setNouAtletaNom] = useState(init.nouAtletaNom)
  const [nouAtletaCognoms, setNouAtletaCognoms] = useState(init.nouAtletaCognoms)
  const [nouAtletaEmail, setNouAtletaEmail] = useState('')
  const [nouAtletaNif, setNouAtletaNif] = useState('')
  const [enviarEmailBenvinguda, setEnviarEmailBenvinguda] = useState(false)
  const [vendaArticleId, setVendaArticleId] = useState(init.vendaArticleId)
  const [vendaUnitatId, setVendaUnitatId] = useState(init.vendaUnitatId)
  const [vendaEntrenadorId, setVendaEntrenadorId] = useState(init.vendaEntrenadorId)
  const [vendaConcepte, setVendaConcepte] = useState(init.vendaConcepte)
  const [modalitatImportVenda, setModalitatImportVenda] = useState<'import_moviment' | 'pvp_article_parcial'>(
    init.modalitatImportVenda,
  )
  const [totalPvpFactura, setTotalPvpFactura] = useState<number>(init.totalPvpFactura)

  // Outflow -> Vincular compra o despesa
  const [vincularOutflowType, setVincularOutflowType] = useState<'compra' | 'despesa'>(init.vincularOutflowType)
  const [selectedCompraId, setSelectedCompraId] = useState(init.selectedCompraId)
  const [selectedDespesaId, setSelectedDespesaId] = useState(init.selectedDespesaId)

  // Outflow -> Crear compra (+ Nou proveïdor)
  const [crearNouProveidor, setCrearNouProveidor] = useState(init.crearNouProveidor)
  const [compraProveidorId, setCompraProveidorId] = useState(init.compraProveidorId)
  const [nouProveidorNom, setNouProveidorNom] = useState(init.nouProveidorNom)
  const [nouProveidorNif, setNouProveidorNif] = useState('')
  const [compraNumFactura, setCompraNumFactura] = useState(init.compraNumFactura)
  const [compraConcepte, setCompraConcepte] = useState(init.compraConcepte)
  const [compraArticleId] = useState(init.compraArticleId)
  const [compraUnitatId, setCompraUnitatId] = useState(init.compraUnitatId)
  const [compraEntrenadorId, setCompraEntrenadorId] = useState(init.compraEntrenadorId)
  const [compraIvaPct, setCompraIvaPct] = useState<number>(21)
  const [compraIrpfPct, setCompraIrpfPct] = useState<number>(0)

  // Outflow -> Crear despesa
  const [despesaCategoria, setDespesaCategoria] = useState(init.despesaCategoria)
  const [despesaBeneficiari, setDespesaBeneficiari] = useState(init.despesaBeneficiari)
  const [despesaConcepte, setDespesaConcepte] = useState(init.despesaConcepte)
  const [despesaUnitatId, setDespesaUnitatId] = useState(init.despesaUnitatId)
  const [despesaEntrenadorId, setDespesaEntrenadorId] = useState(init.despesaEntrenadorId)

  // Shared Alias & Notes
  const [guardarAlies, setGuardarAlies] = useState(init.guardarAlies)
  const [patroAlies, setPatroAlies] = useState(init.patroAlies)
  const conciliacioNotes = ''

  const reconcileMutation = useMutation({
    mutationFn: (payload: ConciliarMovimentBancariPayload) =>
      conciliarMovimentBancari(activeMov.id, payload),
    onSuccess: async () => {
      onNotify('success', t('bankReconciliation.toastReconciled'))
      onClose()
      await onRefreshMasters()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.finances.reconciliation() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.finances.reconciliationAlies() }),
      ])
    },
    onError: (err: unknown) => {
      onNotify('error', getApiErrorMessage(err, t('bankReconciliation.errorExecuteReconciliation')))
    },
  })

  const filteredModalFactures = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase()
    return pendingFactures
      .filter(f => {
        if (selectedClientFilter && f.client_id !== selectedClientFilter) return false
        if (q) {
          const hay = `${f.numero_complet || ''} ${f.client_nom || ''} ${f.concepte || ''} ${f.import_pendent}`.toLowerCase()
          if (!hay.includes(q)) return false
        }
        return true
      })
      .sort((a, b) => a.data_emissio.localeCompare(b.data_emissio))
  }, [pendingFactures, selectedClientFilter, invoiceSearch])

  const allocationSimulation = useMemo(() => {
    if (activeMov.import <= 0) return { map: {} as Record<string, number>, totalApplied: 0, leftover: 0 }
    let rem = Math.round(activeMov.import * 100) / 100
    const map: Record<string, number> = {}
    let totalApplied = 0
    for (const fid of selectedFacturaIds) {
      const inv = pendingFactures.find(f => f.id === fid)
      if (!inv || rem <= 0.009) continue
      const take = Math.round(Math.min(rem, inv.import_pendent) * 100) / 100
      map[fid] = take
      totalApplied = Math.round((totalApplied + take) * 100) / 100
      rem = Math.round((rem - take) * 100) / 100
    }
    return { map, totalApplied, leftover: rem }
  }, [activeMov, selectedFacturaIds, pendingFactures])

  const handleToggleFacturaSelection = (id: string) => {
    setSelectedFacturaIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]))
  }

  const handleSelectAllClientPending = () => {
    setSelectedFacturaIds(filteredModalFactures.map(f => f.id))
  }

  const handleArticleChangeOnVenda = (artId: string) => {
    setVendaArticleId(artId)
    const art = articles.find(a => a.id === artId)
    if (art) {
      setVendaUnitatId(art.unitat_negoci_id)
      setVendaConcepte(`${art.nom}${activeMov.observacions ? ` — ${activeMov.observacions}` : ''}`)
      if (art.preu_final > activeMov.import + 0.05) {
        setTotalPvpFactura(art.preu_final)
        if (art.categoria === 'training_camp') {
          setModalitatImportVenda('pvp_article_parcial')
        }
      } else {
        setModalitatImportVenda('import_moviment')
        setTotalPvpFactura(activeMov.import)
      }
    }
  }

  const handleSubmitModal = (e: React.FormEvent) => {
    e.preventDefault()

    let payload: ConciliarMovimentBancariPayload

    if (activeMov.import > 0) {
      if (inflowTab === 'vincular') {
        if (selectedFacturaIds.length === 0) {
          onNotify('error', t('bankReconciliation.errSelectInvoice'))
          return
        }
        payload = {
          mode: 'factures_venda',
          factura_ids: selectedFacturaIds,
          guardar_alies: guardarAlies,
          patro_alies: patroAlies,
          notes: conciliacioNotes,
        }
      } else {
        if (!vendaArticleId) {
          onNotify('error', t('bankReconciliation.errSelectArticle'))
          return
        }
        if (crearNouAtleta) {
          if (!nouAtletaNom.trim()) {
            onNotify('error', t('bankReconciliation.errNewAthleteName'))
            return
          }
          if (!nouAtletaEmail.trim() || !nouAtletaEmail.includes('@')) {
            onNotify('error', t('bankReconciliation.errNewAthleteEmail'))
            return
          }
          if (!vendaEntrenadorId) {
            onNotify('error', t('bankReconciliation.errNewAthleteCoach'))
            return
          }
        } else if (!vendaClientId) {
          onNotify('error', t('bankReconciliation.errSelectClient'))
          return
        }

        payload = {
          mode: 'crear_venda',
          client_id: crearNouAtleta ? undefined : vendaClientId,
          crear_nou_atleta: crearNouAtleta,
          nou_atleta_nom: nouAtletaNom.trim(),
          nou_atleta_cognoms: nouAtletaCognoms.trim(),
          nou_atleta_email: nouAtletaEmail.trim(),
          nou_atleta_nif: nouAtletaNif.trim(),
          enviar_email_benvinguda: enviarEmailBenvinguda,
          article_id: vendaArticleId,
          unitat_negoci_id: vendaUnitatId || null,
          entrenador_id: vendaEntrenadorId || null,
          concepte: vendaConcepte.trim(),
          modalitat_import_venda: modalitatImportVenda,
          total_pvp_factura: modalitatImportVenda === 'pvp_article_parcial' ? Number(totalPvpFactura) : activeMov.import,
          serie_id: series.find(s => s.tipus === 'ordinaria' && s.activa)?.id || null,
          guardar_alies: guardarAlies,
          patro_alies: patroAlies,
          notes: conciliacioNotes,
        }
      }
    } else if (outflowTab === 'vincular') {
      if (vincularOutflowType === 'compra') {
        if (!selectedCompraId) {
          onNotify('error', t('bankReconciliation.errSelectPurchase'))
          return
        }
        payload = {
          mode: 'compra',
          compra_id: selectedCompraId,
          guardar_alies: guardarAlies,
          patro_alies: patroAlies,
          notes: conciliacioNotes,
        }
      } else {
        if (!selectedDespesaId) {
          onNotify('error', t('bankReconciliation.errSelectExpense'))
          return
        }
        payload = {
          mode: 'despesa',
          despesa_id: selectedDespesaId,
          guardar_alies: guardarAlies,
          patro_alies: patroAlies,
          notes: conciliacioNotes,
        }
      }
    } else if (outflowTab === 'crear_compra') {
      if (crearNouProveidor && !nouProveidorNom.trim()) {
        onNotify('error', t('bankReconciliation.errNewSupplierName'))
        return
      }
      if (!crearNouProveidor && !compraProveidorId) {
        onNotify('error', t('bankReconciliation.errSelectSupplier'))
        return
      }
      payload = {
        mode: 'crear_compra',
        proveidor_id: crearNouProveidor ? undefined : compraProveidorId,
        crear_nou_proveidor: crearNouProveidor,
        nou_proveidor_nom: nouProveidorNom.trim(),
        nou_proveidor_nif: nouProveidorNif.trim(),
        num_factura_proveidor: compraNumFactura.trim(),
        concepte: compraConcepte.trim(),
        article_id: compraArticleId || null,
        unitat_negoci_id: compraUnitatId || null,
        entrenador_id: compraEntrenadorId || null,
        iva_percentatge: Number(compraIvaPct),
        irpf_percentatge: Number(compraIrpfPct),
        guardar_alies: guardarAlies,
        patro_alies: patroAlies,
        notes: conciliacioNotes,
      }
    } else {
      payload = {
        mode: 'crear_despesa',
        categoria_despesa: despesaCategoria,
        beneficiari_nom: despesaBeneficiari.trim(),
        concepte: despesaConcepte.trim(),
        unitat_negoci_id: despesaUnitatId || null,
        entrenador_id: despesaEntrenadorId || null,
        guardar_alies: guardarAlies,
        patro_alies: patroAlies,
        notes: conciliacioNotes,
      }
    }

    reconcileMutation.mutate(payload)
  }

  const modalSaving = reconcileMutation.isPending

  return (
    <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden animate-fade-in">
        {/* Capçalera Modal */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-black ${
                  activeMov.import >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}
              >
                {activeMov.import >= 0
                  ? t('bankReconciliation.modalInflowTag', { amount: fmtEur(activeMov.import) })
                  : t('bankReconciliation.modalOutflowTag', { amount: fmtEur(activeMov.import) })}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                {t('bankReconciliation.modalValueDate', { date: activeMov.data_valor })}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-black text-slate-900 mt-1">
              {activeMov.observacions || activeMov.concepte || t('bankReconciliation.modalMovFallback')}
            </h3>
            <p className="text-[11px] text-slate-400 font-mono">
              {t('bankReconciliation.modalRemesa', { remesa: activeMov.remesa })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmitModal} className="flex-1 overflow-y-auto p-6 space-y-5">
          {activeMov.import > 0 ? (
            <>
              <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-xl text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setInflowTab('vincular')}
                  className={`py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                    inflowTab === 'vincular' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileCheck2 className="w-4 h-4" />
                  <span>{t('bankReconciliation.inflowTabLink')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInflowTab('crear_venda')}
                  className={`py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                    inflowTab === 'crear_venda' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{t('bankReconciliation.inflowTabCreate')}</span>
                </button>
              </div>

              {inflowTab === 'vincular' ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="reconciliation-action-modal-bank-reconciliation-filter-by-cl" className="block text-[11px] font-bold text-slate-600 mb-1">
                        {t('bankReconciliation.filterByClient')}
                      </label>
                      <select id="reconciliation-action-modal-bank-reconciliation-filter-by-cl"
                        value={selectedClientFilter}
                        onChange={e => setSelectedClientFilter(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                      >
                        <option value="">{t('bankReconciliation.allClientsOption')}</option>
                        {clients.map(c => (
                          <option key={c.id} value={c.id}>
                            {c.nom_fiscal} {c.email ? `(${c.email})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="reconciliation-action-modal-bank-reconciliation-search-invoi" className="block text-[11px] font-bold text-slate-600 mb-1">
                        {t('bankReconciliation.searchInvoiceLabel')}
                      </label>
                      <input id="reconciliation-action-modal-bank-reconciliation-search-invoi"
                        type="text"
                        value={invoiceSearch}
                        onChange={e => setInvoiceSearch(e.target.value)}
                        placeholder={t('bankReconciliation.searchInvoicePlaceholder')}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      />
                    </div>
                  </div>

                  {selectedClientFilter && filteredModalFactures.length > 0 && (
                    <div className="flex items-center justify-between bg-indigo-50/70 border border-indigo-200 px-3 py-2 rounded-xl text-xs">
                      <span className="font-semibold text-indigo-900">
                        {t('bankReconciliation.clientHasPending', { count: filteredModalFactures.length })}
                      </span>
                      <button
                        type="button"
                        onClick={handleSelectAllClientPending}
                        className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-[11px]"
                      >
                        {t('bankReconciliation.linkAllPendingBtn')}
                      </button>
                    </div>
                  )}

                  <div className="border border-slate-200 rounded-xl max-h-60 overflow-y-auto divide-y divide-slate-100">
                    {filteredModalFactures.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        {t('bankReconciliation.noPendingInvoices')}{' '}
                        <button
                          type="button"
                          onClick={() => setInflowTab('crear_venda')}
                          className="text-emerald-700 font-bold underline"
                        >
                          {t('bankReconciliation.noPendingInvoicesLink')}
                        </button>
                        .
                      </div>
                    ) : (
                      filteredModalFactures.map(inv => {
                        const checked = selectedFacturaIds.includes(inv.id)
                        const assigned = allocationSimulation.map[inv.id] || 0
                        const willComplete = checked && Math.abs(assigned - inv.import_pendent) <= 0.02
                        return (
                          <label
                            key={inv.id}
                            className={`flex items-center justify-between gap-3 p-3 cursor-pointer text-xs transition-colors ${
                              checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => handleToggleFacturaSelection(inv.id)}
                                className="mt-0.5 rounded text-emerald-600"
                              />
                              <div>
                                <div className="font-bold text-slate-900 flex items-center gap-2">
                                  <span>{inv.client_nom}</span>
                                  <span className="px-1.5 py-0.5 bg-slate-100 rounded font-mono text-[10px]">
                                    {inv.numero_complet || inv.id.slice(0, 8)}
                                  </span>
                                  <span className="text-[10px] text-slate-400">{inv.data_emissio}</span>
                                </div>
                                <div className="text-slate-600">{inv.concepte}</div>
                              </div>
                            </div>

                            <div className="text-right whitespace-nowrap">
                              <div className="font-bold text-slate-800">
                                {t('bankReconciliation.pendingAmount', { amount: fmtEur(inv.import_pendent) })}
                              </div>
                              {checked && assigned > 0 && (
                                <div className={`text-[10px] font-black ${willComplete ? 'text-emerald-700' : 'text-indigo-700'}`}>
                                  {willComplete
                                    ? t('bankReconciliation.allocatedPaid', { amount: fmtEur(assigned) })
                                    : t('bankReconciliation.allocatedPartial', { amount: fmtEur(assigned) })}
                                </div>
                              )}
                            </div>
                          </label>
                        )
                      })
                    )}
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                    <span>
                      {t('bankReconciliation.movAmountLabel')} <strong>{fmtEur(activeMov.import)}</strong> ·{' '}
                      {t('bankReconciliation.appliedInvoicesLabel')}{' '}
                      <strong className="text-emerald-700">{fmtEur(allocationSimulation.totalApplied)}</strong>
                    </span>
                    {allocationSimulation.leftover > 0.05 && (
                      <span className="text-rose-600 font-bold">
                        {t('bankReconciliation.leftoverWarning', { amount: fmtEur(allocationSimulation.leftover) })}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between bg-emerald-50/70 border border-emerald-200 p-3 rounded-xl">
                    <div>
                      <p className="text-xs font-bold text-emerald-950">{t('bankReconciliation.invoiceRecipientTitle')}</p>
                      <p className="text-[11px] text-emerald-800">{t('bankReconciliation.invoiceRecipientDesc')}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCrearNouAtleta(v => !v)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
                        crearNouAtleta
                          ? 'bg-emerald-700 text-white border-emerald-800'
                          : 'bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                      }`}
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>
                        {crearNouAtleta ? t('bankReconciliation.creatingNewAthleteBtn') : t('bankReconciliation.newAthleteBtn')}
                      </span>
                    </button>
                  </div>

                  {!crearNouAtleta ? (
                    <div>
                      <label htmlFor="reconciliation-action-modal-bank-reconciliation-existing-cli" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.existingClientLabel')}
                      </label>
                      <select id="reconciliation-action-modal-bank-reconciliation-existing-cli"
                        value={vendaClientId}
                        onChange={e => setVendaClientId(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                        required={!crearNouAtleta}
                      >
                        <option value="">{t('bankReconciliation.selectClientPlaceholder')}</option>
                        {clients.map(c => (
                          <option key={c.id} value={c.id}>
                            {c.nom_fiscal} {c.email ? `— ${c.email}` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-slate-50 border border-emerald-300 space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-black text-emerald-900">
                        <UserPlus className="w-4 h-4 text-emerald-600" />
                        <span>{t('bankReconciliation.newAthleteHeader')}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="reconciliation-action-modal-bank-reconciliation-field-first-" className="block text-[11px] font-bold text-slate-700 mb-1">
                            {t('bankReconciliation.fieldFirstName')}
                          </label>
                          <input id="reconciliation-action-modal-bank-reconciliation-field-first-"
                            type="text"
                            value={nouAtletaNom}
                            onChange={e => setNouAtletaNom(e.target.value)}
                            placeholder={t('bankReconciliation.fieldFirstNamePlaceholder')}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                            required
                          />
                        </div>
                        <div>
                          <label htmlFor="reconciliation-action-modal-bank-reconciliation-field-last-n" className="block text-[11px] font-bold text-slate-700 mb-1">
                            {t('bankReconciliation.fieldLastName')}
                          </label>
                          <input id="reconciliation-action-modal-bank-reconciliation-field-last-n"
                            type="text"
                            value={nouAtletaCognoms}
                            onChange={e => setNouAtletaCognoms(e.target.value)}
                            placeholder={t('bankReconciliation.fieldLastNamePlaceholder')}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                          />
                        </div>
                        <div>
                          <label htmlFor="reconciliation-action-modal-bank-reconciliation-field-athlet" className="block text-[11px] font-bold text-emerald-800 mb-1">
                            {t('bankReconciliation.fieldAthleteEmail')}
                          </label>
                          <input id="reconciliation-action-modal-bank-reconciliation-field-athlet"
                            type="email"
                            value={nouAtletaEmail}
                            onChange={e => setNouAtletaEmail(e.target.value)}
                            placeholder={t('bankReconciliation.fieldAthleteEmailPlaceholder')}
                            className="w-full px-3 py-2 bg-white border border-emerald-400 rounded-xl text-xs font-semibold"
                            required
                          />
                        </div>
                        <div>
                          <label htmlFor="reconciliation-action-modal-bank-reconciliation-field-option" className="block text-[11px] font-bold text-slate-700 mb-1">
                            {t('bankReconciliation.fieldOptionalNif')}
                          </label>
                          <input id="reconciliation-action-modal-bank-reconciliation-field-option"
                            type="text"
                            value={nouAtletaNif}
                            onChange={e => setNouAtletaNif(e.target.value)}
                            placeholder="12345678A"
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                          />
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={enviarEmailBenvinguda}
                          onChange={e => setEnviarEmailBenvinguda(e.target.checked)}
                          className="rounded text-emerald-600"
                        />
                        <span>{t('bankReconciliation.sendWelcomeEmailLabel')}</span>
                      </label>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="reconciliation-action-modal-bank-reconciliation-field-invoic" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.fieldInvoicedArticle')}
                      </label>
                      <select id="reconciliation-action-modal-bank-reconciliation-field-invoic"
                        value={vendaArticleId}
                        onChange={e => handleArticleChangeOnVenda(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                        required
                      >
                        <option value="">{t('bankReconciliation.selectArticlePlaceholder')}</option>
                        {articles
                          .filter(a => a.actiu && (a.tipus === 'venda' || a.tipus === 'ambdos'))
                          .map(a => (
                            <option key={a.id} value={a.id}>
                              {a.nom} ({fmtEur(a.preu_final)})
                            </option>
                          ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="reconciliation-action-modal-bank-reconciliation-field-assign" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.fieldAssignedCoach')} {crearNouAtleta ? '*' : ''}
                      </label>
                      <select id="reconciliation-action-modal-bank-reconciliation-field-assign"
                        value={vendaEntrenadorId}
                        onChange={e => setVendaEntrenadorId(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                        required={crearNouAtleta}
                      >
                        <option value="">
                          {crearNouAtleta ? t('bankReconciliation.selectCoachPlaceholder') : t('bankReconciliation.autoCoachOption')}
                        </option>
                        {entrenadors.map(en => (
                          <option key={en.id} value={en.id}>
                            {en.nom}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="reconciliation-action-modal-bank-reconciliation-field-busine" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.fieldBusinessUnit')}
                      </label>
                      <select id="reconciliation-action-modal-bank-reconciliation-field-busine"
                        value={vendaUnitatId}
                        onChange={e => setVendaUnitatId(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                      >
                        {unitats.map(u => (
                          <option key={u.id} value={u.id}>
                            {u.nom}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reconciliation-action-modal-bank-reconciliation-field-invoic-2" className="block text-[11px] font-bold text-slate-700 mb-1">
                      {t('bankReconciliation.fieldInvoiceConcept')}
                    </label>
                    <input id="reconciliation-action-modal-bank-reconciliation-field-invoic-2"
                      type="text"
                      value={vendaConcepte}
                      onChange={e => setVendaConcepte(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      required
                    />
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                    <p className="font-bold text-slate-800">{t('bankReconciliation.amountModeQuestion')}</p>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="modalitat_import"
                        checked={modalitatImportVenda === 'import_moviment'}
                        onChange={() => setModalitatImportVenda('import_moviment')}
                      />
                      <span>{t('bankReconciliation.amountModeFull', { amount: fmtEur(activeMov.import) })}</span>
                    </label>
                    <div className="flex items-center gap-2 flex-wrap">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="modalitat_import"
                          checked={modalitatImportVenda === 'pvp_article_parcial'}
                          onChange={() => setModalitatImportVenda('pvp_article_parcial')}
                        />
                        <span>{t('bankReconciliation.amountModePartial')}</span>
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min={activeMov.import}
                        value={totalPvpFactura}
                        onChange={e => {
                          setModalitatImportVenda('pvp_article_parcial')
                          setTotalPvpFactura(Number(e.target.value))
                        }}
                        className="w-28 px-2.5 py-1 bg-white border border-slate-300 rounded-lg font-bold text-right"
                      />
                      <span className="text-slate-500">
                        {t('bankReconciliation.amountModePartialSuffix', { amount: fmtEur(activeMov.import) })}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 bg-slate-100 p-1 rounded-xl text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setOutflowTab('vincular')}
                  className={`py-2 px-2 rounded-lg transition-all ${
                    outflowTab === 'vincular' ? 'bg-white text-rose-800 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {t('bankReconciliation.outflowTabLink')}
                </button>
                <button
                  type="button"
                  onClick={() => setOutflowTab('crear_compra')}
                  className={`py-2 px-2 rounded-lg transition-all ${
                    outflowTab === 'crear_compra' ? 'bg-white text-rose-800 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {t('bankReconciliation.outflowTabCreatePurchase')}
                </button>
                <button
                  type="button"
                  onClick={() => setOutflowTab('crear_despesa')}
                  className={`py-2 px-2 rounded-lg transition-all ${
                    outflowTab === 'crear_despesa' ? 'bg-white text-rose-800 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {t('bankReconciliation.outflowTabCreateExpense')}
                </button>
              </div>

              {outflowTab === 'vincular' && (
                <div className="space-y-4">
                  <div className="flex gap-3 text-xs font-bold">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={vincularOutflowType === 'compra'}
                        onChange={() => setVincularOutflowType('compra')}
                      />
                      <span>{t('bankReconciliation.pendingPurchaseRadio', { count: pendingCompres.length })}</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={vincularOutflowType === 'despesa'}
                        onChange={() => setVincularOutflowType('despesa')}
                      />
                      <span>{t('bankReconciliation.pendingExpenseRadio', { count: pendingDespeses.length })}</span>
                    </label>
                  </div>

                  {vincularOutflowType === 'compra' ? (
                    <select
                      value={selectedCompraId}
                      onChange={e => setSelectedCompraId(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                    >
                      <option value="">{t('bankReconciliation.selectPendingPurchase')}</option>
                      {pendingCompres.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.proveidor_nom} · {c.num_factura_proveidor} · {c.concepte} ({fmtEur(c.total_pagar)})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      value={selectedDespesaId}
                      onChange={e => setSelectedDespesaId(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                    >
                      <option value="">{t('bankReconciliation.selectPendingExpense')}</option>
                      {pendingDespeses.map(d => (
                        <option key={d.id} value={d.id}>
                          [{d.categoria.toUpperCase()}] {d.beneficiari_nom} · {d.concepte} ({fmtEur(d.import_total)})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {outflowTab === 'crear_compra' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between bg-rose-50/60 border border-rose-200 p-3 rounded-xl">
                    <span className="text-xs font-bold text-rose-950">{t('bankReconciliation.purchaseSupplierTitle')}</span>
                    <button
                      type="button"
                      onClick={() => setCrearNouProveidor(v => !v)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${
                        crearNouProveidor ? 'bg-rose-700 text-white border-rose-800' : 'bg-white text-rose-800 border-rose-300'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>
                        {crearNouProveidor ? t('bankReconciliation.creatingNewSupplierBtn') : t('bankReconciliation.newSupplierBtn')}
                      </span>
                    </button>
                  </div>

                  {!crearNouProveidor ? (
                    <div>
                      <label htmlFor="reconciliation-action-modal-bank-reconciliation-existing-sup" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.existingSupplierLabel')}
                      </label>
                      <select id="reconciliation-action-modal-bank-reconciliation-existing-sup"
                        value={compraProveidorId}
                        onChange={e => setCompraProveidorId(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                      >
                        <option value="">{t('bankReconciliation.selectSupplierPlaceholder')}</option>
                        {proveidors.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.nom_fiscal} {p.nif_cif ? `(${p.nif_cif})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 border border-rose-200 rounded-xl">
                      <div>
                        <label htmlFor="reconciliation-action-modal-bank-reconciliation-new-supplier" className="block text-[11px] font-bold text-slate-700 mb-1">
                          {t('bankReconciliation.newSupplierFiscalName')}
                        </label>
                        <input id="reconciliation-action-modal-bank-reconciliation-new-supplier"
                          type="text"
                          value={nouProveidorNom}
                          onChange={e => setNouProveidorNom(e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                          required
                        />
                      </div>
                      <div>
                        <label htmlFor="reconciliation-action-modal-bank-reconciliation-new-supplier-2" className="block text-[11px] font-bold text-slate-700 mb-1">
                          {t('bankReconciliation.newSupplierNif')}
                        </label>
                        <input id="reconciliation-action-modal-bank-reconciliation-new-supplier-2"
                          type="text"
                          value={nouProveidorNif}
                          onChange={e => setNouProveidorNif(e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="reconciliation-action-modal-bank-reconciliation-purchase-inv" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.purchaseInvNum')}
                      </label>
                      <input id="reconciliation-action-modal-bank-reconciliation-purchase-inv"
                        type="text"
                        value={compraNumFactura}
                        onChange={e => setCompraNumFactura(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="reconciliation-action-modal-bank-reconciliation-purchase-vat" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.purchaseVatIncluded')}
                      </label>
                      <input id="reconciliation-action-modal-bank-reconciliation-purchase-vat"
                        type="number"
                        step="0.01"
                        value={compraIvaPct}
                        onChange={e => setCompraIvaPct(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="reconciliation-action-modal-bank-reconciliation-purchase-irp" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.purchaseIrpf')}
                      </label>
                      <input id="reconciliation-action-modal-bank-reconciliation-purchase-irp"
                        type="number"
                        step="0.01"
                        value={compraIrpfPct}
                        onChange={e => setCompraIrpfPct(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="reconciliation-action-modal-bank-reconciliation-field-busine-2" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.fieldBusinessUnit')}
                      </label>
                      <select id="reconciliation-action-modal-bank-reconciliation-field-busine-2"
                        value={compraUnitatId}
                        onChange={e => setCompraUnitatId(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                      >
                        {unitats.map(u => (
                          <option key={u.id} value={u.id}>
                            {u.nom}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="reconciliation-action-modal-bank-reconciliation-assign-coach" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.assignCoachOptional')}
                      </label>
                      <select id="reconciliation-action-modal-bank-reconciliation-assign-coach"
                        value={compraEntrenadorId}
                        onChange={e => setCompraEntrenadorId(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                      >
                        <option value="">{t('bankReconciliation.generalStructureOption')}</option>
                        {entrenadors.map(en => (
                          <option key={en.id} value={en.id}>
                            {en.nom}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reconciliation-action-modal-bank-reconciliation-purchase-con" className="block text-[11px] font-bold text-slate-700 mb-1">
                      {t('bankReconciliation.purchaseConcept')}
                    </label>
                    <input id="reconciliation-action-modal-bank-reconciliation-purchase-con"
                      type="text"
                      value={compraConcepte}
                      onChange={e => setCompraConcepte(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      required
                    />
                  </div>
                </div>
              )}

              {outflowTab === 'crear_despesa' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="reconciliation-action-modal-bank-reconciliation-expense-cate" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.expenseCategory')}
                      </label>
                      <select id="reconciliation-action-modal-bank-reconciliation-expense-cate"
                        value={despesaCategoria}
                        onChange={e => setDespesaCategoria(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                      >
                        <option value="banc">{t('bankReconciliation.expenseCat.banc')}</option>
                        <option value="autonoms">{t('bankReconciliation.expenseCat.autonoms')}</option>
                        <option value="impostos">{t('bankReconciliation.expenseCat.impostos')}</option>
                        <option value="nomina">{t('bankReconciliation.expenseCat.nomina')}</option>
                        <option value="seguretat_social">{t('bankReconciliation.expenseCat.seguretat_social')}</option>
                        <option value="dietes">{t('bankReconciliation.expenseCat.dietes')}</option>
                        <option value="altres">{t('bankReconciliation.expenseCat.altres')}</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="reconciliation-action-modal-bank-reconciliation-expense-bene" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.expenseBeneficiary')}
                      </label>
                      <input id="reconciliation-action-modal-bank-reconciliation-expense-bene"
                        type="text"
                        value={despesaBeneficiari}
                        onChange={e => setDespesaBeneficiari(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="reconciliation-action-modal-bank-reconciliation-field-busine-3" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.fieldBusinessUnit')}
                      </label>
                      <select id="reconciliation-action-modal-bank-reconciliation-field-busine-3"
                        value={despesaUnitatId}
                        onChange={e => setDespesaUnitatId(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                      >
                        {unitats.map(u => (
                          <option key={u.id} value={u.id}>
                            {u.nom}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="reconciliation-action-modal-bank-reconciliation-assign-coach-2" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.assignCoachOptional')}
                      </label>
                      <select id="reconciliation-action-modal-bank-reconciliation-assign-coach-2"
                        value={despesaEntrenadorId}
                        onChange={e => setDespesaEntrenadorId(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                      >
                        <option value="">{t('bankReconciliation.generalStructureOption')}</option>
                        {entrenadors.map(en => (
                          <option key={en.id} value={en.id}>
                            {en.nom}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reconciliation-action-modal-bank-reconciliation-expense-conc" className="block text-[11px] font-bold text-slate-700 mb-1">
                      {t('bankReconciliation.expenseConcept')}
                    </label>
                    <input id="reconciliation-action-modal-bank-reconciliation-expense-conc"
                      type="text"
                      value={despesaConcepte}
                      onChange={e => setDespesaConcepte(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      required
                    />
                  </div>
                </div>
              )}
            </>
          )}

          {/* Secció comuna: Memòria d'Àlies */}
          <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
            <label className="flex items-center gap-2 text-xs font-bold text-indigo-950 cursor-pointer">
              <input
                type="checkbox"
                checked={guardarAlies}
                onChange={e => setGuardarAlies(e.target.checked)}
                className="rounded text-indigo-600"
              />
              <BookmarkCheck className="w-4 h-4 text-indigo-600" />
              <span>{t('bankReconciliation.rememberAliasLabel')}</span>
            </label>
            {guardarAlies && (
              <div>
                <label htmlFor="reconciliation-action-modal-bank-reconciliation-alias-patter" className="block text-[10px] font-bold text-indigo-800 mb-1">
                  {t('bankReconciliation.aliasPatternLabel')}
                </label>
                <input id="reconciliation-action-modal-bank-reconciliation-alias-patter"
                  type="text"
                  value={patroAlies}
                  onChange={e => setPatroAlies(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-indigo-300 rounded-lg text-xs font-mono"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={modalSaving}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-black shadow-sm flex items-center gap-1.5"
            >
              {modalSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{t('bankReconciliation.confirmAndReconcileBtn')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
