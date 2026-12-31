import React, { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  BookmarkCheck,
  Building2,
  CheckCircle2,
  FileCheck2,
  FileMinus2,
  RefreshCw,
  RotateCcw,
  UserPlus,
  Users,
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
  pendingCreditCompres?: FinCompra[]
  pendingCompres: FinCompra[]
  pendingDespeses: FinDespesa[]
  pendingAbonaments?: FinFacturaVenda[]
  emittedOriginFactures?: FinFacturaVenda[]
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

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100
}

function computeSequentialAllocations(
  targetAmount: number,
  facturaIds: string[],
  pendingFactures: FinFacturaVenda[],
): Record<string, number> {
  let rem = round2(targetAmount)
  const map: Record<string, number> = {}
  for (const fid of facturaIds) {
    const inv = pendingFactures.find(f => f.id === fid)
    if (!inv) {
      map[fid] = 0
      continue
    }
    if (rem <= 0.009) {
      map[fid] = 0
      continue
    }
    const take = round2(Math.min(rem, inv.import_pendent))
    map[fid] = take
    rem = round2(rem - take)
  }
  return map
}

function buildInitialModalState(
  m: FinMovimentBancari,
  pendingFactures: FinFacturaVenda[],
  pendingCreditCompres: FinCompra[],
  pendingCompres: FinCompra[],
  pendingDespeses: FinDespesa[],
  pendingAbonaments: FinFacturaVenda[],
  emittedOriginFactures: FinFacturaVenda[],
  clients: FinClient[],
  proveidors: FinProveidor[],
  articles: FinArticle[],
  unitats: FinUnitatNegoci[],
  entrenadors: EntrenadorOption[],
  defaultSportsService: string,
  defaultPurchaseConcept: string,
  defaultExpenseConcept: string,
  defaultCreditReason: string,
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

  let inflowTab: 'vincular' | 'crear_venda' | 'abonament_proveidor' = 'vincular'
  let linkSubtab: 'per_atleta' | 'totes' = 'per_atleta'
  let selectedClientFilter = ''
  let selectedFacturaIds: string[] = []
  let vendaClientId = clients[0]?.id || ''
  let crearNouAtleta = false
  let provCreditMode: 'vincular' | 'crear' = pendingCreditCompres.length > 0 ? 'vincular' : 'crear'
  let selectedCreditCompraId = pendingCreditCompres[0]?.id || ''

  if (m.import > 0) {
    if (top && top.tipus === 'abonament_compra') {
      inflowTab = 'abonament_proveidor'
      provCreditMode = 'vincular'
      selectedCreditCompraId = top.document_id
    } else if (top && (top.tipus === 'factura_venda' || top.tipus === 'factures_multiples')) {
      inflowTab = 'vincular'
      selectedFacturaIds = top.document_ids && top.document_ids.length > 0 ? top.document_ids : [top.document_id]
      const distinctClients = new Set(
        selectedFacturaIds
          .map(fid => pendingFactures.find(f => f.id === fid)?.client_id)
          .filter((cid): cid is string => Boolean(cid)),
      )
      if (distinctClients.size > 1) {
        linkSubtab = 'totes'
        selectedClientFilter = ''
      } else {
        linkSubtab = 'per_atleta'
        selectedClientFilter = top.tercer_id || ''
      }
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
        linkSubtab = 'totes'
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

  let outflowTab: 'vincular' | 'crear_compra' | 'crear_despesa' | 'crear_abonament' = 'crear_compra'
  let vincularOutflowType: 'compra' | 'despesa' | 'abonament' = 'compra'
  let selectedCompraId = ''
  let selectedDespesaId = ''
  let selectedAbonamentId = pendingAbonaments[0]?.id || ''
  let abonamentClientId = ''
  let facturaOrigenId = ''

  if (m.import <= 0) {
    if (top && top.tipus === 'abonament_venda') {
      outflowTab = 'vincular'
      vincularOutflowType = 'abonament'
      selectedAbonamentId = top.document_id
    } else if (top && top.tipus === 'plantilla_abonament') {
      outflowTab = 'crear_abonament'
      abonamentClientId = top.tercer_id || ''
      facturaOrigenId = top.document_id || ''
    } else if (top && top.tipus === 'compra') {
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
    } else if (pendingCompres.length > 0 || pendingDespeses.length > 0 || pendingAbonaments.length > 0) {
      outflowTab = 'vincular'
      if (pendingCompres.length > 0) {
        vincularOutflowType = 'compra'
        selectedCompraId = pendingCompres[0].id
      } else if (pendingAbonaments.length > 0) {
        vincularOutflowType = 'abonament'
        selectedAbonamentId = pendingAbonaments[0].id
      } else {
        vincularOutflowType = 'despesa'
        selectedDespesaId = pendingDespeses[0].id
      }
    } else {
      outflowTab = 'crear_compra'
    }
    if (!facturaOrigenId && emittedOriginFactures.length > 0) {
      const absImp = Math.abs(m.import)
      const matchingOrigin = emittedOriginFactures.find(f => Math.abs(f.total_factura - absImp) <= 0.02)
      if (matchingOrigin) {
        facturaOrigenId = matchingOrigin.id
        abonamentClientId = matchingOrigin.client_id
      }
    }
  }

  const initialAllocations =
    m.import > 0 ? computeSequentialAllocations(m.import, selectedFacturaIds, pendingFactures) : {}

  const compraArts = articles.filter(a => a.actiu && (a.tipus === 'compra' || a.tipus === 'ambdos'))
  const isPartialCamp = Boolean(matchedArt && matchedArt.preu_final > m.import + 0.05 && matchedArt.categoria === 'training_camp')
  const obsTrim = (m.observacions || m.concepte || '').trim()

  return {
    inflowTab,
    linkSubtab,
    outflowTab,
    selectedClientFilter,
    selectedFacturaIds,
    initialAllocations,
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
    provCreditMode,
    selectedCreditCompraId,
    vincularOutflowType,
    selectedCompraId,
    selectedDespesaId,
    selectedAbonamentId,
    abonamentClientId,
    facturaOrigenId,
    motiuRectificacio: obsTrim ? `${defaultCreditReason}: ${obsTrim}` : defaultCreditReason,
    crearNouProveidor: proveidors.length === 0,
    compraProveidorId: top?.tercer_id || proveidors[0]?.id || '',
    nouProveidorNom: m.observacions || '',
    compraNumFactura: (m.import > 0 ? 'AB-BBVA-' : 'BBVA-') + m.data_valor.replace(/-/g, ''),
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
  pendingCreditCompres = [],
  pendingCompres,
  pendingDespeses,
  pendingAbonaments = [],
  emittedOriginFactures = [],
  clients,
  proveidors,
  articles,
  unitats,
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
      pendingCreditCompres,
      pendingCompres,
      pendingDespeses,
      pendingAbonaments,
      emittedOriginFactures,
      clients,
      proveidors,
      articles,
      unitats,
      entrenadors,
      t('bankReconciliation.defaultSportsService'),
      t('bankReconciliation.defaultPurchaseConcept'),
      t('bankReconciliation.defaultExpenseConcept'),
      t('bankReconciliation.creditNoteReasonDefault'),
    ),
  )

  const [inflowTab, setInflowTab] = useState<'vincular' | 'crear_venda' | 'abonament_proveidor'>(init.inflowTab)
  const [linkSubtab, setLinkSubtab] = useState<'per_atleta' | 'totes'>(init.linkSubtab)
  const [outflowTab, setOutflowTab] = useState<'vincular' | 'crear_compra' | 'crear_despesa' | 'crear_abonament'>(init.outflowTab)

  // Inflow -> Vincular (1 or N invoices, single or multiple clients, editable amounts)
  const [selectedClientFilter, setSelectedClientFilter] = useState<string>(init.selectedClientFilter)
  const [invoiceSearch, setInvoiceSearch] = useState<string>('')
  const [selectedFacturaIds, setSelectedFacturaIds] = useState<string[]>(init.selectedFacturaIds)
  const [allocatedAmounts, setAllocatedAmounts] = useState<Record<string, number>>(init.initialAllocations)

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

  // Inflow -> Abonament proveïdor
  const [provCreditMode, setProvCreditMode] = useState<'vincular' | 'crear'>(init.provCreditMode)
  const [selectedCreditCompraId, setSelectedCreditCompraId] = useState(init.selectedCreditCompraId)

  // Outflow -> Vincular compra, despesa o abonament R1 pendent
  const [vincularOutflowType, setVincularOutflowType] = useState<'compra' | 'despesa' | 'abonament'>(init.vincularOutflowType)
  const [selectedCompraId, setSelectedCompraId] = useState(init.selectedCompraId)
  const [selectedDespesaId, setSelectedDespesaId] = useState(init.selectedDespesaId)
  const [selectedAbonamentId, setSelectedAbonamentId] = useState(init.selectedAbonamentId)

  // Outflow -> Crear abonament R1 al vol
  const [abonamentClientId, setAbonamentClientId] = useState(init.abonamentClientId)
  const [facturaOrigenId, setFacturaOrigenId] = useState(init.facturaOrigenId)
  const [motiuRectificacio, setMotiuRectificacio] = useState(init.motiuRectificacio)

  // Shared Compra fields (used for both outflow crear_compra & inflow crear_abonament_compra)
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

  // Clients ordered with those having pending invoices first
  const clientPendingStats = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>()
    for (const f of pendingFactures) {
      const prev = map.get(f.client_id) || { count: 0, total: 0 }
      map.set(f.client_id, { count: prev.count + 1, total: round2(prev.total + f.import_pendent) })
    }
    return map
  }, [pendingFactures])

  const orderedClients = useMemo(() => {
    return [...clients].sort((a, b) => {
      const sa = clientPendingStats.get(a.id)?.count || 0
      const sb = clientPendingStats.get(b.id)?.count || 0
      if (sa > 0 && sb === 0) return -1
      if (sb > 0 && sa === 0) return 1
      return a.nom_fiscal.localeCompare(b.nom_fiscal)
    })
  }, [clients, clientPendingStats])

  const filteredModalFactures = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase()
    return pendingFactures
      .filter(f => {
        if (linkSubtab === 'per_atleta') {
          if (!selectedClientFilter) return false
          if (f.client_id !== selectedClientFilter) return false
        }
        if (q) {
          const hay = `${f.numero_complet || ''} ${f.client_nom || ''} ${f.concepte || ''} ${f.import_pendent}`.toLowerCase()
          if (!hay.includes(q)) return false
        }
        return true
      })
      .sort((a, b) => a.data_emissio.localeCompare(b.data_emissio))
  }, [pendingFactures, linkSubtab, selectedClientFilter, invoiceSearch])

  const selectedInvoiceObjs = useMemo(() => {
    return selectedFacturaIds
      .map(id => pendingFactures.find(f => f.id === id))
      .filter((f): f is FinFacturaVenda => Boolean(f))
  }, [selectedFacturaIds, pendingFactures])

  const totalAllocated = useMemo(() => {
    return round2(selectedFacturaIds.reduce((sum, fid) => sum + (Number(allocatedAmounts[fid]) || 0), 0))
  }, [selectedFacturaIds, allocatedAmounts])

  const allocationDiff = useMemo(() => {
    return round2(activeMov.import - totalAllocated)
  }, [activeMov.import, totalAllocated])

  const handleToggleFacturaSelection = (inv: FinFacturaVenda) => {
    setSelectedFacturaIds(prev => {
      if (prev.includes(inv.id)) {
        const nextIds = prev.filter(x => x !== inv.id)
        setAllocatedAmounts(curr => {
          const copy = { ...curr }
          delete copy[inv.id]
          return copy
        })
        return nextIds
      }
      const nextIds = [...prev, inv.id]
      setAllocatedAmounts(curr => {
        const currentSum = round2(prev.reduce((sum, id) => sum + (Number(curr[id]) || 0), 0))
        const rem = round2(Math.max(0, activeMov.import - currentSum))
        const suggested = round2(Math.min(rem > 0 ? rem : inv.import_pendent, inv.import_pendent))
        return { ...curr, [inv.id]: suggested }
      })
      return nextIds
    })
  }

  const handleAppendAllClientPending = () => {
    setSelectedFacturaIds(prev => {
      const merged = [...prev]
      const nextAllocs = { ...allocatedAmounts }
      let currentSum = round2(prev.reduce((sum, id) => sum + (Number(nextAllocs[id]) || 0), 0))
      for (const inv of filteredModalFactures) {
        if (!merged.includes(inv.id)) {
          merged.push(inv.id)
          const rem = round2(Math.max(0, activeMov.import - currentSum))
          const take = round2(Math.min(rem, inv.import_pendent))
          nextAllocs[inv.id] = take
          currentSum = round2(currentSum + take)
        }
      }
      setAllocatedAmounts(nextAllocs)
      return merged
    })
  }

  const handleAutoDistribute = () => {
    setAllocatedAmounts(computeSequentialAllocations(activeMov.import, selectedFacturaIds, pendingFactures))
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

  const filteredOriginFactures = useMemo(() => {
    return emittedOriginFactures
      .filter(f => (!abonamentClientId ? true : f.client_id === abonamentClientId))
      .sort((a, b) => b.data_emissio.localeCompare(a.data_emissio))
  }, [emittedOriginFactures, abonamentClientId])

  const selectedOriginFactura = useMemo(() => {
    return emittedOriginFactures.find(f => f.id === facturaOrigenId) || null
  }, [emittedOriginFactures, facturaOrigenId])

  const renderSupplierForm = (prefixId: string) => (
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
          <label htmlFor={`${prefixId}-existing-sup`} className="block text-[11px] font-bold text-slate-700 mb-1">
            {t('bankReconciliation.existingSupplierLabel')}
          </label>
          <select
            id={`${prefixId}-existing-sup`}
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
            <label htmlFor={`${prefixId}-new-sup-nom`} className="block text-[11px] font-bold text-slate-700 mb-1">
              {t('bankReconciliation.newSupplierFiscalName')}
            </label>
            <input
              id={`${prefixId}-new-sup-nom`}
              type="text"
              value={nouProveidorNom}
              onChange={e => setNouProveidorNom(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
              required
            />
          </div>
          <div>
            <label htmlFor={`${prefixId}-new-sup-nif`} className="block text-[11px] font-bold text-slate-700 mb-1">
              {t('bankReconciliation.newSupplierNif')}
            </label>
            <input
              id={`${prefixId}-new-sup-nif`}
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
          <label htmlFor={`${prefixId}-inv-num`} className="block text-[11px] font-bold text-slate-700 mb-1">
            {t('bankReconciliation.purchaseInvNum')}
          </label>
          <input
            id={`${prefixId}-inv-num`}
            type="text"
            value={compraNumFactura}
            onChange={e => setCompraNumFactura(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
            required
          />
        </div>
        <div>
          <label htmlFor={`${prefixId}-vat`} className="block text-[11px] font-bold text-slate-700 mb-1">
            {t('bankReconciliation.purchaseVatIncluded')}
          </label>
          <input
            id={`${prefixId}-vat`}
            type="number"
            step="0.01"
            value={compraIvaPct}
            onChange={e => setCompraIvaPct(Number(e.target.value))}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
          />
        </div>
        <div>
          <label htmlFor={`${prefixId}-irpf`} className="block text-[11px] font-bold text-slate-700 mb-1">
            {t('bankReconciliation.purchaseIrpf')}
          </label>
          <input
            id={`${prefixId}-irpf`}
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
          <label htmlFor={`${prefixId}-une`} className="block text-[11px] font-bold text-slate-700 mb-1">
            {t('bankReconciliation.fieldBusinessUnit')}
          </label>
          <select
            id={`${prefixId}-une`}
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
          <label htmlFor={`${prefixId}-coach`} className="block text-[11px] font-bold text-slate-700 mb-1">
            {t('bankReconciliation.assignCoachOptional')}
          </label>
          <select
            id={`${prefixId}-coach`}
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
        <label htmlFor={`${prefixId}-concept`} className="block text-[11px] font-bold text-slate-700 mb-1">
          {t('bankReconciliation.purchaseConcept')}
        </label>
        <input
          id={`${prefixId}-concept`}
          type="text"
          value={compraConcepte}
          onChange={e => setCompraConcepte(e.target.value)}
          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
          required
        />
      </div>
    </div>
  )

  const handleSubmitModal = (e: React.FormEvent) => {
    e.preventDefault()

    let payload: ConciliarMovimentBancariPayload

    if (activeMov.import > 0) {
      if (inflowTab === 'vincular') {
        if (selectedFacturaIds.length === 0) {
          onNotify('error', t('bankReconciliation.errSelectInvoice'))
          return
        }
        if (Math.abs(allocationDiff) > 0.05) {
          onNotify('error', t('bankReconciliation.errAllocationMismatch', { amount: fmtEur(allocationDiff) }))
          return
        }
        payload = {
          mode: 'factures_venda',
          factura_ids: selectedFacturaIds,
          imputacions: selectedFacturaIds.map(fid => ({
            factura_id: fid,
            import: round2(Number(allocatedAmounts[fid]) || 0),
          })),
          guardar_alies: guardarAlies,
          patro_alies: patroAlies,
          notes: conciliacioNotes,
        }
      } else if (inflowTab === 'abonament_proveidor') {
        if (provCreditMode === 'vincular') {
          if (!selectedCreditCompraId) {
            onNotify('error', t('bankReconciliation.errSelectSupplierCredit'))
            return
          }
          payload = {
            mode: 'abonament_compra',
            compra_id: selectedCreditCompraId,
            guardar_alies: guardarAlies,
            patro_alies: patroAlies,
            notes: conciliacioNotes,
          }
        } else {
          if (crearNouProveidor && !nouProveidorNom.trim()) {
            onNotify('error', t('bankReconciliation.errNewSupplierName'))
            return
          }
          if (!crearNouProveidor && !compraProveidorId) {
            onNotify('error', t('bankReconciliation.errSelectSupplier'))
            return
          }
          payload = {
            mode: 'crear_abonament_compra',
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
          serie_id: null,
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
      } else if (vincularOutflowType === 'abonament') {
        if (!selectedAbonamentId) {
          onNotify('error', t('bankReconciliation.errSelectCreditNote'))
          return
        }
        payload = {
          mode: 'abonament_venda',
          abonament_id: selectedAbonamentId,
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
    } else if (outflowTab === 'crear_abonament') {
      if (!facturaOrigenId || !selectedOriginFactura) {
        onNotify('error', t('bankReconciliation.errSelectOriginInvoice'))
        return
      }
      const absImp = round2(Math.abs(activeMov.import))
      if (absImp > selectedOriginFactura.total_factura + 0.02) {
        onNotify('error', t('bankReconciliation.errRefundExceedsInvoice', { amount: fmtEur(selectedOriginFactura.total_factura) }))
        return
      }
      payload = {
        mode: 'crear_abonament',
        factura_origen_id: facturaOrigenId,
        motiu_rectificacio: motiuRectificacio.trim() || t('bankReconciliation.creditNoteReasonDefault'),
        guardar_alies: guardarAlies,
        patro_alies: patroAlies,
        notes: conciliacioNotes,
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
  const absOutflowImp = round2(Math.abs(activeMov.import))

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
              <div className="grid grid-cols-3 gap-2 bg-slate-100 p-1 rounded-xl text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setInflowTab('vincular')}
                  className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                    inflowTab === 'vincular' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileCheck2 className="w-4 h-4" />
                  <span>{t('bankReconciliation.inflowTabLink')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInflowTab('crear_venda')}
                  className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                    inflowTab === 'crear_venda' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{t('bankReconciliation.inflowTabCreate')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInflowTab('abonament_proveidor')}
                  className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                    inflowTab === 'abonament_proveidor' ? 'bg-white text-indigo-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileMinus2 className="w-4 h-4" />
                  <span>{t('bankReconciliation.inflowTabSupplierCredit')}</span>
                </button>
              </div>

              {inflowTab === 'vincular' ? (
                <div className="space-y-4">
                  {/* Sub-pestanyes: Per atleta vs Totes les factures */}
                  <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setLinkSubtab('per_atleta')}
                      className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all ${
                        linkSubtab === 'per_atleta' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>{t('bankReconciliation.linkSubtabByAthlete')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLinkSubtab('totes')}
                      className={`px-3 py-1.5 rounded-lg transition-all ${
                        linkSubtab === 'totes' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      {t('bankReconciliation.linkSubtabAllInvoices')}
                    </button>
                  </div>

                  {linkSubtab === 'per_atleta' ? (
                    <div>
                      <label htmlFor="recon-pick-athlete" className="block text-[11px] font-bold text-slate-600 mb-1">
                        {t('bankReconciliation.pickAthleteLabel')}
                      </label>
                      <select
                        id="recon-pick-athlete"
                        value={selectedClientFilter}
                        onChange={e => setSelectedClientFilter(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                      >
                        <option value="">{t('bankReconciliation.pickAthletePlaceholder')}</option>
                        {orderedClients.map(c => {
                          const st = clientPendingStats.get(c.id)
                          const suffix = st ? ` (${st.count} · ${fmtEur(st.total)})` : ''
                          return (
                            <option key={c.id} value={c.id}>
                              {c.nom_fiscal}{suffix}
                            </option>
                          )
                        })}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="recon-search-all-inv" className="block text-[11px] font-bold text-slate-600 mb-1">
                        {t('bankReconciliation.searchInvoiceLabel')}
                      </label>
                      <input
                        id="recon-search-all-inv"
                        type="text"
                        value={invoiceSearch}
                        onChange={e => setInvoiceSearch(e.target.value)}
                        placeholder={t('bankReconciliation.searchInvoicePlaceholder')}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      />
                    </div>
                  )}

                  {linkSubtab === 'per_atleta' && selectedClientFilter && filteredModalFactures.length > 0 && (
                    <div className="flex items-center justify-between bg-indigo-50/70 border border-indigo-200 px-3 py-2 rounded-xl text-xs">
                      <span className="font-semibold text-indigo-900">
                        {t('bankReconciliation.clientHasPending', { count: filteredModalFactures.length })}
                      </span>
                      <button
                        type="button"
                        onClick={handleAppendAllClientPending}
                        className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-[11px]"
                      >
                        {t('bankReconciliation.linkAllPendingBtn')}
                      </button>
                    </div>
                  )}

                  <div className="border border-slate-200 rounded-xl max-h-48 overflow-y-auto divide-y divide-slate-100">
                    {filteredModalFactures.length === 0 ? (
                      <div className="p-5 text-center text-xs text-slate-500">
                        {linkSubtab === 'per_atleta' && !selectedClientFilter ? (
                          t('bankReconciliation.pickAthletePlaceholder')
                        ) : (
                          <>
                            {t('bankReconciliation.noPendingInvoices')}{' '}
                            <button
                              type="button"
                              onClick={() => setInflowTab('crear_venda')}
                              className="text-emerald-700 font-bold underline"
                            >
                              {t('bankReconciliation.noPendingInvoicesLink')}
                            </button>
                            .
                          </>
                        )}
                      </div>
                    ) : (
                      filteredModalFactures.map(inv => {
                        const checked = selectedFacturaIds.includes(inv.id)
                        const inputId = `recon-inv-cb-${inv.id}`
                        return (
                          <label
                            key={inv.id}
                            htmlFor={inputId}
                            className={`flex items-center justify-between gap-3 p-3 cursor-pointer text-xs transition-colors ${
                              checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <input
                                id={inputId}
                                type="checkbox"
                                checked={checked}
                                onChange={() => handleToggleFacturaSelection(inv)}
                                className="mt-0.5 rounded text-emerald-600"
                              />
                              <div>
                                <div className="font-bold text-slate-900 flex items-center gap-2 flex-wrap">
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
                            </div>
                          </label>
                        )
                      })
                    )}
                  </div>

                  {/* Caixa persistent de factures seleccionades amb imports editables */}
                  {selectedInvoiceObjs.length > 0 && (
                    <div className="border border-emerald-200 bg-emerald-50/40 rounded-xl p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-emerald-950">
                          {t('bankReconciliation.selectedInvoicesTitle', { count: selectedInvoiceObjs.length })}
                        </span>
                        <button
                          type="button"
                          onClick={handleAutoDistribute}
                          className="text-[11px] font-bold text-emerald-800 hover:text-emerald-950 flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-emerald-200"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{t('bankReconciliation.autoDistributeBtn')}</span>
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        {selectedInvoiceObjs.map(inv => {
                          const invNum = inv.numero_complet || inv.id.slice(0, 8)
                          const amtInputId = `recon-alloc-${inv.id}`
                          const val = allocatedAmounts[inv.id] ?? 0
                          return (
                            <div
                              key={inv.id}
                              className="flex items-center justify-between gap-2 bg-white border border-emerald-200/80 rounded-lg px-2.5 py-2 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="font-bold text-slate-900 truncate">
                                  {inv.client_nom} · <span className="font-mono text-[11px]">{invNum}</span>
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {inv.concepte} ({fmtEur(inv.import_pendent)})
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <label htmlFor={amtInputId} className="sr-only">
                                  {t('bankReconciliation.allocatedInputLabel', { num: invNum })}
                                </label>
                                <input
                                  id={amtInputId}
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  max={round2(inv.import_pendent + 0.03)}
                                  value={val}
                                  onChange={e =>
                                    setAllocatedAmounts(curr => ({
                                      ...curr,
                                      [inv.id]: Number(e.target.value),
                                    }))
                                  }
                                  className="w-24 px-2 py-1 text-right bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-xs"
                                />
                                <span className="text-slate-500 font-bold">€</span>
                                <button
                                  type="button"
                                  onClick={() => handleToggleFacturaSelection(inv)}
                                  aria-label={t('bankReconciliation.removeSelectedInvoice')}
                                  title={t('bankReconciliation.removeSelectedInvoice')}
                                  className="p-1 text-slate-400 hover:text-rose-600 rounded"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                    <span>
                      {t('bankReconciliation.movAmountLabel')} <strong>{fmtEur(activeMov.import)}</strong> ·{' '}
                      {t('bankReconciliation.appliedInvoicesLabel')}{' '}
                      <strong className={Math.abs(allocationDiff) <= 0.05 ? 'text-emerald-700' : 'text-rose-600'}>
                        {fmtEur(totalAllocated)}
                      </strong>
                    </span>
                    {selectedFacturaIds.length > 0 && (
                      Math.abs(allocationDiff) <= 0.05 ? (
                        <span className="text-emerald-700 font-black">
                          {t('bankReconciliation.allocationBalanced')}
                        </span>
                      ) : (
                        <span className="text-rose-600 font-bold">
                          {t('bankReconciliation.allocationDiffWarning', { amount: fmtEur(allocationDiff) })}
                        </span>
                      )
                    )}
                  </div>
                </div>
              ) : inflowTab === 'abonament_proveidor' ? (
                <div className="space-y-4">
                  <div className="flex gap-4 text-xs font-bold">
                    <label htmlFor="recon-sup-credit-link" className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        id="recon-sup-credit-link"
                        type="radio"
                        checked={provCreditMode === 'vincular'}
                        onChange={() => setProvCreditMode('vincular')}
                      />
                      <span>{t('bankReconciliation.supplierCreditLinkRadio', { count: pendingCreditCompres.length })}</span>
                    </label>
                    <label htmlFor="recon-sup-credit-create" className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        id="recon-sup-credit-create"
                        type="radio"
                        checked={provCreditMode === 'crear'}
                        onChange={() => setProvCreditMode('crear')}
                      />
                      <span>{t('bankReconciliation.supplierCreditCreateRadio')}</span>
                    </label>
                  </div>

                  {provCreditMode === 'vincular' ? (
                    <div>
                      <label htmlFor="recon-sup-credit-select" className="sr-only">
                        {t('bankReconciliation.selectPendingSupplierCredit')}
                      </label>
                      <select
                        id="recon-sup-credit-select"
                        value={selectedCreditCompraId}
                        onChange={e => setSelectedCreditCompraId(e.target.value)}
                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                      >
                        <option value="">{t('bankReconciliation.selectPendingSupplierCredit')}</option>
                        {pendingCreditCompres.map(c => (
                          <option key={c.id} value={c.id}>
                            {c.proveidor_nom} · {c.num_factura_proveidor} · {c.concepte} ({fmtEur(c.total_pagar)})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    renderSupplierForm('recon-sup-credit')
                  )}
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
                      <label htmlFor="recon-existing-client" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.existingClientLabel')}
                      </label>
                      <select
                        id="recon-existing-client"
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
                          <label htmlFor="recon-new-ath-nom" className="block text-[11px] font-bold text-slate-700 mb-1">
                            {t('bankReconciliation.fieldFirstName')}
                          </label>
                          <input
                            id="recon-new-ath-nom"
                            type="text"
                            value={nouAtletaNom}
                            onChange={e => setNouAtletaNom(e.target.value)}
                            placeholder={t('bankReconciliation.fieldFirstNamePlaceholder')}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                            required
                          />
                        </div>
                        <div>
                          <label htmlFor="recon-new-ath-cog" className="block text-[11px] font-bold text-slate-700 mb-1">
                            {t('bankReconciliation.fieldLastName')}
                          </label>
                          <input
                            id="recon-new-ath-cog"
                            type="text"
                            value={nouAtletaCognoms}
                            onChange={e => setNouAtletaCognoms(e.target.value)}
                            placeholder={t('bankReconciliation.fieldLastNamePlaceholder')}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                          />
                        </div>
                        <div>
                          <label htmlFor="recon-new-ath-email" className="block text-[11px] font-bold text-emerald-800 mb-1">
                            {t('bankReconciliation.fieldAthleteEmail')}
                          </label>
                          <input
                            id="recon-new-ath-email"
                            type="email"
                            value={nouAtletaEmail}
                            onChange={e => setNouAtletaEmail(e.target.value)}
                            placeholder={t('bankReconciliation.fieldAthleteEmailPlaceholder')}
                            className="w-full px-3 py-2 bg-white border border-emerald-400 rounded-xl text-xs font-semibold"
                            required
                          />
                        </div>
                        <div>
                          <label htmlFor="recon-new-ath-nif" className="block text-[11px] font-bold text-slate-700 mb-1">
                            {t('bankReconciliation.fieldOptionalNif')}
                          </label>
                          <input
                            id="recon-new-ath-nif"
                            type="text"
                            value={nouAtletaNif}
                            onChange={e => setNouAtletaNif(e.target.value)}
                            placeholder="12345678A"
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                          />
                        </div>
                      </div>
                      <label htmlFor="recon-new-ath-welcome" className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          id="recon-new-ath-welcome"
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
                      <label htmlFor="recon-venda-art" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.fieldInvoicedArticle')}
                      </label>
                      <select
                        id="recon-venda-art"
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
                      <label htmlFor="recon-venda-coach" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.fieldAssignedCoach')} {crearNouAtleta ? '*' : ''}
                      </label>
                      <select
                        id="recon-venda-coach"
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
                      <label htmlFor="recon-venda-une" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.fieldBusinessUnit')}
                      </label>
                      <select
                        id="recon-venda-une"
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
                    <label htmlFor="recon-venda-concept" className="block text-[11px] font-bold text-slate-700 mb-1">
                      {t('bankReconciliation.fieldInvoiceConcept')}
                    </label>
                    <input
                      id="recon-venda-concept"
                      type="text"
                      value={vendaConcepte}
                      onChange={e => setVendaConcepte(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      required
                    />
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                    <p className="font-bold text-slate-800">{t('bankReconciliation.amountModeQuestion')}</p>
                    <label htmlFor="recon-mod-full" className="flex items-center gap-2 cursor-pointer">
                      <input
                        id="recon-mod-full"
                        type="radio"
                        name="modalitat_import"
                        checked={modalitatImportVenda === 'import_moviment'}
                        onChange={() => setModalitatImportVenda('import_moviment')}
                      />
                      <span>{t('bankReconciliation.amountModeFull', { amount: fmtEur(activeMov.import) })}</span>
                    </label>
                    <div className="flex items-center gap-2 flex-wrap">
                      <label htmlFor="recon-mod-partial" className="flex items-center gap-2 cursor-pointer">
                        <input
                          id="recon-mod-partial"
                          type="radio"
                          name="modalitat_import"
                          checked={modalitatImportVenda === 'pvp_article_parcial'}
                          onChange={() => setModalitatImportVenda('pvp_article_parcial')}
                        />
                        <span>{t('bankReconciliation.amountModePartial')}</span>
                      </label>
                      <label htmlFor="recon-mod-partial-val" className="sr-only">
                        {t('bankReconciliation.amountModePartial')}
                      </label>
                      <input
                        id="recon-mod-partial-val"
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
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-100 p-1 rounded-xl text-xs font-bold">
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
                <button
                  type="button"
                  onClick={() => setOutflowTab('crear_abonament')}
                  className={`py-2 px-2 rounded-lg transition-all ${
                    outflowTab === 'crear_abonament' ? 'bg-white text-amber-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {t('bankReconciliation.outflowTabCreateCreditNote')}
                </button>
              </div>

              {outflowTab === 'vincular' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-3 text-xs font-bold">
                    <label htmlFor="recon-out-radio-compra" className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        id="recon-out-radio-compra"
                        type="radio"
                        checked={vincularOutflowType === 'compra'}
                        onChange={() => setVincularOutflowType('compra')}
                      />
                      <span>{t('bankReconciliation.pendingPurchaseRadio', { count: pendingCompres.length })}</span>
                    </label>
                    <label htmlFor="recon-out-radio-despesa" className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        id="recon-out-radio-despesa"
                        type="radio"
                        checked={vincularOutflowType === 'despesa'}
                        onChange={() => setVincularOutflowType('despesa')}
                      />
                      <span>{t('bankReconciliation.pendingExpenseRadio', { count: pendingDespeses.length })}</span>
                    </label>
                    <label htmlFor="recon-out-radio-abonament" className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        id="recon-out-radio-abonament"
                        type="radio"
                        checked={vincularOutflowType === 'abonament'}
                        onChange={() => setVincularOutflowType('abonament')}
                      />
                      <span>{t('bankReconciliation.pendingCreditNoteRadio', { count: pendingAbonaments.length })}</span>
                    </label>
                  </div>

                  {vincularOutflowType === 'compra' ? (
                    <div>
                      <label htmlFor="recon-out-select-compra" className="sr-only">
                        {t('bankReconciliation.selectPendingPurchase')}
                      </label>
                      <select
                        id="recon-out-select-compra"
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
                    </div>
                  ) : vincularOutflowType === 'abonament' ? (
                    <div>
                      <label htmlFor="recon-out-select-ab" className="sr-only">
                        {t('bankReconciliation.selectPendingCreditNote')}
                      </label>
                      <select
                        id="recon-out-select-ab"
                        value={selectedAbonamentId}
                        onChange={e => setSelectedAbonamentId(e.target.value)}
                        className="w-full px-3 py-2.5 bg-amber-50/40 border border-amber-200 rounded-xl text-xs font-semibold"
                      >
                        <option value="">{t('bankReconciliation.selectPendingCreditNote')}</option>
                        {pendingAbonaments.map(ab => (
                          <option key={ab.id} value={ab.id}>
                            {ab.numero_complet || ab.id.slice(0, 8)} · {ab.client_nom} · {ab.concepte} ({fmtEur(ab.total_factura)})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="recon-out-select-despesa" className="sr-only">
                        {t('bankReconciliation.selectPendingExpense')}
                      </label>
                      <select
                        id="recon-out-select-despesa"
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
                    </div>
                  )}
                </div>
              )}

              {outflowTab === 'crear_compra' && renderSupplierForm('recon-compra')}

              {outflowTab === 'crear_abonament' && (
                <div className="space-y-4">
                  <div>
                    <label htmlFor="recon-ab-client" className="block text-[11px] font-bold text-slate-700 mb-1">
                      {t('bankReconciliation.creditNoteClientLabel')}
                    </label>
                    <select
                      id="recon-ab-client"
                      value={abonamentClientId}
                      onChange={e => {
                        setAbonamentClientId(e.target.value)
                        setFacturaOrigenId('')
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                    >
                      <option value="">{t('bankReconciliation.creditNoteAllClients')}</option>
                      {clients.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.nom_fiscal} {c.email ? `(${c.email})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="recon-ab-origin" className="block text-[11px] font-bold text-slate-700 mb-1">
                      {t('bankReconciliation.creditNoteOriginInvoiceLabel')}
                    </label>
                    <select
                      id="recon-ab-origin"
                      value={facturaOrigenId}
                      onChange={e => setFacturaOrigenId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                      required
                    >
                      <option value="">{t('bankReconciliation.creditNoteSelectOriginPlaceholder')}</option>
                      {filteredOriginFactures.map(f => (
                        <option key={f.id} value={f.id}>
                          {f.numero_complet || f.id.slice(0, 8)} · {f.data_emissio} · {f.client_nom} · {f.concepte} ({fmtEur(f.total_factura)})
                        </option>
                      ))}
                    </select>
                    {filteredOriginFactures.length === 0 && (
                      <p className="text-[11px] text-amber-700 mt-1">{t('bankReconciliation.creditNoteNoOriginInvoices')}</p>
                    )}
                  </div>

                  {selectedOriginFactura && (
                    <div className="p-3 rounded-xl border text-xs flex items-center justify-between gap-2 bg-amber-50/70 border-amber-200">
                      <span className="font-bold text-amber-950">
                        {Math.abs(absOutflowImp - selectedOriginFactura.total_factura) <= 0.02
                          ? t('bankReconciliation.creditNoteTotalBadge', { amount: fmtEur(absOutflowImp) })
                          : absOutflowImp > selectedOriginFactura.total_factura + 0.02
                          ? t('bankReconciliation.errRefundExceedsInvoice', { amount: fmtEur(selectedOriginFactura.total_factura) })
                          : t('bankReconciliation.creditNotePartialBadge', {
                              amount: fmtEur(absOutflowImp),
                              total: fmtEur(selectedOriginFactura.total_factura),
                            })}
                      </span>
                      <span className="font-mono text-[11px] text-amber-900">
                        {selectedOriginFactura.numero_complet || selectedOriginFactura.id.slice(0, 8)}
                      </span>
                    </div>
                  )}

                  <div>
                    <label htmlFor="recon-ab-reason" className="block text-[11px] font-bold text-slate-700 mb-1">
                      {t('bankReconciliation.creditNoteReasonLabel')}
                    </label>
                    <input
                      id="recon-ab-reason"
                      type="text"
                      value={motiuRectificacio}
                      onChange={e => setMotiuRectificacio(e.target.value)}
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
                      <label htmlFor="recon-desp-cat" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.expenseCategory')}
                      </label>
                      <select
                        id="recon-desp-cat"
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
                      <label htmlFor="recon-desp-ben" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.expenseBeneficiary')}
                      </label>
                      <input
                        id="recon-desp-ben"
                        type="text"
                        value={despesaBeneficiari}
                        onChange={e => setDespesaBeneficiari(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="recon-desp-une" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.fieldBusinessUnit')}
                      </label>
                      <select
                        id="recon-desp-une"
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
                      <label htmlFor="recon-desp-coach" className="block text-[11px] font-bold text-slate-700 mb-1">
                        {t('bankReconciliation.assignCoachOptional')}
                      </label>
                      <select
                        id="recon-desp-coach"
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
                    <label htmlFor="recon-desp-concept" className="block text-[11px] font-bold text-slate-700 mb-1">
                      {t('bankReconciliation.expenseConcept')}
                    </label>
                    <input
                      id="recon-desp-concept"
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
            <label htmlFor="recon-remember-alias" className="flex items-center gap-2 text-xs font-bold text-indigo-950 cursor-pointer">
              <input
                id="recon-remember-alias"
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
                <label htmlFor="recon-alias-pattern" className="block text-[10px] font-bold text-indigo-800 mb-1">
                  {t('bankReconciliation.aliasPatternLabel')}
                </label>
                <input
                  id="recon-alias-pattern"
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
