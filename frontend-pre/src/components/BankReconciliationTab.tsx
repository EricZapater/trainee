import React, { useState, useEffect, useMemo, useRef } from 'react'
import { RowActionsMenu, type RowActionItem } from './RowActionsMenu'
import {
  Upload,
  RefreshCw,
  Zap,
  CheckCircle2,
  Search,
  Sparkles,
  Plus,
  X,
  RotateCcw,
  EyeOff,
  Trash2,
  BookmarkCheck,
  ArrowDownLeft,
  ArrowUpRight,
  UserPlus,
  Building2,
  FileCheck2
} from 'lucide-react'
import {
  importarMovimentsBancarisCsv,
  listMovimentsBancaris,
  conciliarMovimentBancari,
  conciliarMovimentsVerdsBatch,
  toggleIgnorarMovimentBancari,
  desferConciliacioMovimentBancari,
  listConciliacioAlies,
  deleteConciliacioAlies,
  listFinFacturesVenda,
  listFinCompres,
  listFinDespeses,
  type FinMovimentBancari,
  type FinConciliacioListResponse,
  type FinConciliacioAlies,
  type FinClient,
  type FinProveidor,
  type FinArticle,
  type FinUnitatNegoci,
  type FinSerie,
  type FinFacturaVenda,
  type FinCompra,
  type FinDespesa,
  type ConciliarMovimentBancariPayload
} from '../api/finances'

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

const fmtEur = (n: number) =>
  new Intl.NumberFormat('ca-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0) + ' €'

function guessCleanPersonName(observacions: string): { nom: string; cognoms: string } {
  const noise = new Set([
    'tc', 'camp', 'training', 'zegama', 'chamonix', 'kenia', 'pirineus',
    'eo', 'eof', 'online', 'on', 'line', 'gitraining', 'quota', 'mensual',
    'reserva', 'pago', 'pagament', 'transferencia', 'transferencias'
  ])
  const tokens = (observacions || '')
    .replace(/[^a-zA-ZÀ-ÿ\s'-]/g, ' ')
    .split(/\s+/)
    .map(t => t.trim())
    .filter(t => t.length >= 2 && !noise.has(t.toLowerCase()))

  if (tokens.length === 0) return { nom: '', cognoms: '' }
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
  if (tokens.length === 1) return { nom: cap(tokens[0]), cognoms: '' }
  return {
    nom: cap(tokens[0]),
    cognoms: tokens.slice(1).map(cap).join(' ')
  }
}

export const BankReconciliationTab: React.FC<BankReconciliationTabProps> = ({
  clients,
  proveidors,
  articles,
  unitats,
  series,
  entrenadors,
  onNotify,
  onRefreshMasters
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [data, setData] = useState<FinConciliacioListResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [importing, setImporting] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [batchProcessing, setBatchProcessing] = useState(false)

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

  // Aliases modal
  const [showAliesModal, setShowAliesModal] = useState(false)
  const [aliesList, setAliesList] = useState<FinConciliacioAlies[]>([])

  // Live pending documents for manual modal resolution
  const [pendingFactures, setPendingFactures] = useState<FinFacturaVenda[]>([])
  const [pendingCompres, setPendingCompres] = useState<FinCompra[]>([])
  const [pendingDespeses, setPendingDespeses] = useState<FinDespesa[]>([])

  // Active resolution modal state
  const [activeMov, setActiveMov] = useState<FinMovimentBancari | null>(null)
  const [modalSaving, setModalSaving] = useState(false)
  const [inflowTab, setInflowTab] = useState<'vincular' | 'crear_venda'>('vincular')
  const [outflowTab, setOutflowTab] = useState<'vincular' | 'crear_compra' | 'crear_despesa'>('vincular')

  // Inflow -> Vincular (1 or N invoices)
  const [selectedClientFilter, setSelectedClientFilter] = useState<string>('')
  const [invoiceSearch, setInvoiceSearch] = useState<string>('')
  const [selectedFacturaIds, setSelectedFacturaIds] = useState<string[]>([])

  // Inflow -> Crear venda (+ Nou atleta amb email obligatori)
  const [crearNouAtleta, setCrearNouAtleta] = useState(false)
  const [vendaClientId, setVendaClientId] = useState('')
  const [nouAtletaNom, setNouAtletaNom] = useState('')
  const [nouAtletaCognoms, setNouAtletaCognoms] = useState('')
  const [nouAtletaEmail, setNouAtletaEmail] = useState('')
  const [nouAtletaNif, setNouAtletaNif] = useState('')
  const [enviarEmailBenvinguda, setEnviarEmailBenvinguda] = useState(false)
  const [vendaArticleId, setVendaArticleId] = useState('')
  const [vendaUnitatId, setVendaUnitatId] = useState('')
  const [vendaEntrenadorId, setVendaEntrenadorId] = useState('')
  const [vendaConcepte, setVendaConcepte] = useState('')
  const [modalitatImportVenda, setModalitatImportVenda] = useState<'import_moviment' | 'pvp_article_parcial'>('import_moviment')
  const [totalPvpFactura, setTotalPvpFactura] = useState<number>(0)

  // Outflow -> Vincular compra o despesa
  const [vincularOutflowType, setVincularOutflowType] = useState<'compra' | 'despesa'>('compra')
  const [selectedCompraId, setSelectedCompraId] = useState('')
  const [selectedDespesaId, setSelectedDespesaId] = useState('')

  // Outflow -> Crear compra (+ Nou proveïdor)
  const [crearNouProveidor, setCrearNouProveidor] = useState(false)
  const [compraProveidorId, setCompraProveidorId] = useState('')
  const [nouProveidorNom, setNouProveidorNom] = useState('')
  const [nouProveidorNif, setNouProveidorNif] = useState('')
  const [compraNumFactura, setCompraNumFactura] = useState('')
  const [compraConcepte, setCompraConcepte] = useState('')
  const [compraArticleId, setCompraArticleId] = useState('')
  const [compraUnitatId, setCompraUnitatId] = useState('')
  const [compraEntrenadorId, setCompraEntrenadorId] = useState('')
  const [compraIvaPct, setCompraIvaPct] = useState<number>(21)
  const [compraIrpfPct, setCompraIrpfPct] = useState<number>(0)

  // Outflow -> Crear despesa
  const [despesaCategoria, setDespesaCategoria] = useState('banc')
  const [despesaBeneficiari, setDespesaBeneficiari] = useState('')
  const [despesaConcepte, setDespesaConcepte] = useState('')
  const [despesaUnitatId, setDespesaUnitatId] = useState('')
  const [despesaEntrenadorId, setDespesaEntrenadorId] = useState('')

  // Shared Alias & Notes
  const [guardarAlies, setGuardarAlies] = useState(false)
  const [patroAlies, setPatroAlies] = useState('')
  const [conciliacioNotes, setConciliacioNotes] = useState('')

  const loadAll = async (silent = false) => {
    try {
      if (!silent) setLoading(true)
      const [movRes, aliesRes] = await Promise.all([
        listMovimentsBancaris('tots', 'tots'),
        listConciliacioAlies().catch(() => [])
      ])
      setData(movRes)
      setAliesList(aliesRes || [])
    } catch (err: any) {
      onNotify('error', err.response?.data?.error || 'Error carregant els moviments bancaris')
    } finally {
      if (!silent) setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  const handleUploadFile = async (file?: File | null) => {
    if (!file) return
    try {
      setImporting(true)
      const res = await importarMovimentsBancarisCsv(file)
      setImportBanner(res)
      onNotify(
        'success',
        `CSV BBVA processat: ${res.nous_inserits} moviments nous importats (${res.duplicats_omesos} duplicats omesos)`
      )
      setEstatFilter('pendent')
      await loadAll(true)
    } catch (err: any) {
      onNotify('error', err.response?.data?.error || 'Error important el fitxer CSV de BBVA')
    } finally {
      setImporting(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleBatchConciliarVerds = async () => {
    if (!data || data.verds === 0) return
    try {
      setBatchProcessing(true)
      const res = await conciliarMovimentsVerdsBatch()
      onNotify(
        'success',
        `⚡ ${res.conciliats} moviments verds conciliats automàticament${res.omesos > 0 ? ` (${res.omesos} omesos)` : ''}!`
      )
      await loadAll(true)
      await onRefreshMasters()
    } catch (err: any) {
      onNotify('error', err.response?.data?.error || 'Error executant la conciliació automàtica')
    } finally {
      setBatchProcessing(false)
    }
  }

  const handleQuickConfirmTopCandidate = async (m: FinMovimentBancari) => {
    if (!m.candidats || m.candidats.length === 0) return
    const top = m.candidats[0]
    let payload: ConciliarMovimentBancariPayload | null = null

    if (top.tipus === 'factura_venda' || top.tipus === 'factures_multiples') {
      payload = {
        mode: 'factures_venda',
        factura_ids: top.document_ids && top.document_ids.length > 0 ? top.document_ids : [top.document_id]
      }
    } else if (top.tipus === 'compra') {
      payload = {
        mode: 'compra',
        compra_id: top.document_id
      }
    } else if (top.tipus === 'despesa') {
      payload = {
        mode: 'despesa',
        despesa_id: top.document_id
      }
    } else {
      // Plantilla o client sense factura -> obrim modal preomplert
      await openResolutionModal(m)
      return
    }

    try {
      await conciliarMovimentBancari(m.id, payload)
      onNotify('success', `Moviment de ${fmtEur(m.import)} conciliat amb ${top.tercer_nom}!`)
      await loadAll(true)
      await onRefreshMasters()
    } catch (err: any) {
      onNotify('error', err.response?.data?.error || 'Error conciliant el moviment')
    }
  }

  const handleToggleIgnorar = async (m: FinMovimentBancari) => {
    try {
      const nextIgnorar = m.estat !== 'ignorat'
      await toggleIgnorarMovimentBancari(m.id, nextIgnorar)
      onNotify('success', nextIgnorar ? 'Moviment marcat com a ignorat' : 'Moviment reactivat com a pendent')
      await loadAll(true)
    } catch (err: any) {
      onNotify('error', err.response?.data?.error || 'Error canviant estat del moviment')
    }
  }

  const handleDesfer = async (m: FinMovimentBancari) => {
    try {
      await desferConciliacioMovimentBancari(m.id)
      onNotify('success', 'Conciliació desfeta; moviment i saldos restaurats a pendent')
      await loadAll(true)
      await onRefreshMasters()
    } catch (err: any) {
      onNotify('error', err.response?.data?.error || 'Error desfent la conciliació')
    }
  }

  const handleDeleteAlies = async (id: string) => {
    try {
      await deleteConciliacioAlies(id)
      setAliesList(prev => prev.filter(a => a.id !== id))
      onNotify('success', 'Regla d’àlies eliminada')
      await loadAll(true)
    } catch (err: any) {
      onNotify('error', err.response?.data?.error || 'Error eliminant àlies')
    }
  }

  // Obrir modal de resolució completa (amb dades fresques de factures/compres/despeses pendents)
  const openResolutionModal = async (m: FinMovimentBancari) => {
    setActiveMov(m)
    setPatroAlies(m.observacions || m.concepte || '')
    setConciliacioNotes('')
    // Suggerim marcar guardar_alies si era un moviment sense match clar o àmbar per concepte opac
    setGuardarAlies(m.semafor === 'gris')

    const top = m.candidats?.[0]

    if (m.import > 0) {
      const allEmeses = await listFinFacturesVenda({ estat_document: 'emesa' }).catch(() => [])
      const pend = (allEmeses || []).filter(
        f => (f.estat_cobrament === 'pendent' || f.estat_cobrament === 'parcial' || f.estat_cobrament === 'impagada') && f.import_pendent > 0.009
      )
      setPendingFactures(pend)
      setInvoiceSearch('')

      // Preselecció d'article segons paraules clau d'Observacions o candidat
      const vendaArts = articles.filter(a => a.actiu && (a.tipus === 'venda' || a.tipus === 'ambdos'))
      const obsLow = (m.observacions || '').toLowerCase()
      const matchedArt =
        (top?.article_id ? vendaArts.find(a => a.id === top.article_id) : undefined) ||
        vendaArts.find(a => {
          const words = a.nom.toLowerCase().split(/\s+/).filter(w => w.length >= 4 && w !== 'training' && w !== 'camp' && w !== 'quota')
          return words.some(w => obsLow.includes(w))
        }) ||
        vendaArts[0]

      const initArtId = matchedArt?.id || ''
      setVendaArticleId(initArtId)
      setVendaUnitatId(top?.unitat_negoci_id || matchedArt?.unitat_negoci_id || unitats[0]?.id || '')
      setVendaEntrenadorId(top?.entrenador_id || entrenadors[0]?.id || '')
      setVendaConcepte(matchedArt ? `${matchedArt.nom}${m.observacions ? ` — ${m.observacions}` : ''}` : m.observacions || 'Servei esportiu')

      if (matchedArt && matchedArt.preu_final > m.import + 0.05 && matchedArt.categoria === 'training_camp') {
        setModalitatImportVenda('pvp_article_parcial')
        setTotalPvpFactura(matchedArt.preu_final)
      } else {
        setModalitatImportVenda('import_moviment')
        setTotalPvpFactura(matchedArt?.preu_final && matchedArt.preu_final > m.import ? matchedArt.preu_final : m.import)
      }

      const guessed = guessCleanPersonName(m.observacions)
      setNouAtletaNom(guessed.nom)
      setNouAtletaCognoms(guessed.cognoms)
      setNouAtletaEmail('')
      setNouAtletaNif('')
      setEnviarEmailBenvinguda(false)

      if (top && (top.tipus === 'factura_venda' || top.tipus === 'factures_multiples')) {
        setInflowTab('vincular')
        setSelectedClientFilter(top.tercer_id || '')
        setSelectedFacturaIds(top.document_ids && top.document_ids.length > 0 ? top.document_ids : [top.document_id])
        setVendaClientId(top.tercer_id || clients[0]?.id || '')
        setCrearNouAtleta(false)
      } else if (top && top.tipus === 'client_sense_factura') {
        setInflowTab('crear_venda')
        setVendaClientId(top.tercer_id || clients[0]?.id || '')
        setCrearNouAtleta(false)
        setSelectedClientFilter(top.tercer_id || '')
        setSelectedFacturaIds([])
      } else {
        // Cap candidat clar -> si hi ha factures pendents amb el mateix import exacte, mostrem Vincular; si no, obrim Crear al vol o Vincular
        const exactSameImport = pend.filter(f => Math.abs(f.import_pendent - m.import) <= 0.02)
        if (exactSameImport.length > 0) {
          setInflowTab('vincular')
          setSelectedClientFilter('')
          setSelectedFacturaIds([exactSameImport[0].id])
        } else {
          setInflowTab('crear_venda')
          setSelectedClientFilter('')
          setSelectedFacturaIds([])
        }
        setVendaClientId(clients[0]?.id || '')
        setCrearNouAtleta(clients.length === 0)
      }
    } else {
      // SORTIDA (< 0)
      const [compPend, despPend] = await Promise.all([
        listFinCompres({ estat_pagament: 'pendent' }).catch(() => []),
        listFinDespeses({ estat_pagament: 'pendent' }).catch(() => [])
      ])
      setPendingCompres(compPend || [])
      setPendingDespeses(despPend || [])

      const compraArts = articles.filter(a => a.actiu && (a.tipus === 'compra' || a.tipus === 'ambdos'))
      setCompraArticleId(compraArts[0]?.id || '')
      setCompraProveidorId(top?.tercer_id || proveidors[0]?.id || '')
      setCrearNouProveidor(proveidors.length === 0)
      setNouProveidorNom(m.observacions || '')
      setNouProveidorNif('')
      setCompraNumFactura('BBVA-' + m.data_valor.replace(/-/g, ''))
      setCompraConcepte(m.observacions || m.concepte || 'Compra conciliada BBVA')
      setCompraUnitatId(top?.unitat_negoci_id || unitats[0]?.id || '')
      setCompraEntrenadorId(top?.entrenador_id || '')
      setCompraIvaPct(21)
      setCompraIrpfPct(0)

      setDespesaCategoria(top?.categoria || 'banc')
      setDespesaBeneficiari(top?.tercer_nom || m.observacions || 'BBVA')
      setDespesaConcepte(m.observacions || m.concepte || 'Despesa operativa')
      setDespesaUnitatId(top?.unitat_negoci_id || unitats[0]?.id || '')
      setDespesaEntrenadorId(top?.entrenador_id || '')

      if (top && top.tipus === 'compra') {
        setOutflowTab('vincular')
        setVincularOutflowType('compra')
        setSelectedCompraId(top.document_id)
        setSelectedDespesaId(despPend?.[0]?.id || '')
      } else if (top && top.tipus === 'despesa') {
        setOutflowTab('vincular')
        setVincularOutflowType('despesa')
        setSelectedDespesaId(top.document_id)
        setSelectedCompraId(compPend?.[0]?.id || '')
      } else if (top && top.tipus === 'plantilla_despesa') {
        setOutflowTab('crear_despesa')
      } else if (top && top.tipus === 'plantilla_proveidor') {
        setOutflowTab('crear_compra')
      } else if ((compPend?.length || 0) > 0 || (despPend?.length || 0) > 0) {
        setOutflowTab('vincular')
        if ((compPend?.length || 0) > 0) {
          setVincularOutflowType('compra')
          setSelectedCompraId(compPend[0].id)
        } else {
          setVincularOutflowType('despesa')
          setSelectedDespesaId(despPend[0].id)
        }
      } else {
        setOutflowTab('crear_compra')
      }
    }
  }

  // Filtrar moviments visibles a la taula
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

  // Factures filtrades dins del modal d'entrada i simulació d'imputació 1-a-N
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
    if (!activeMov || activeMov.import <= 0) return { map: {} as Record<string, number>, totalApplied: 0, leftover: 0 }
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
    const ids = filteredModalFactures.map(f => f.id)
    setSelectedFacturaIds(ids)
  }

  const handleArticleChangeOnVenda = (artId: string) => {
    setVendaArticleId(artId)
    const art = articles.find(a => a.id === artId)
    if (art && activeMov) {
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

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeMov) return

    let payload: ConciliarMovimentBancariPayload

    if (activeMov.import > 0) {
      if (inflowTab === 'vincular') {
        if (selectedFacturaIds.length === 0) {
          onNotify('error', 'Selecciona almenys una factura pendent per aplicar el cobrament')
          return
        }
        payload = {
          mode: 'factures_venda',
          factura_ids: selectedFacturaIds,
          guardar_alies: guardarAlies,
          patro_alies: patroAlies,
          notes: conciliacioNotes
        }
      } else {
        if (!vendaArticleId) {
          onNotify('error', 'Selecciona un Article per a la nova factura')
          return
        }
        if (crearNouAtleta) {
          if (!nouAtletaNom.trim()) {
            onNotify('error', "El nom del nou atleta és obligatori")
            return
          }
          if (!nouAtletaEmail.trim() || !nouAtletaEmail.includes('@')) {
            onNotify('error', "L'email és obligatori per crear de cop l'usuari, atleta i client")
            return
          }
          if (!vendaEntrenadorId) {
            onNotify('error', "Selecciona l'entrenador assignat per al nou atleta")
            return
          }
        } else if (!vendaClientId) {
          onNotify('error', 'Selecciona un client/atleta o marca "Donar d’alta nou atleta"')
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
          notes: conciliacioNotes
        }
      }
    } else {
      // Sortida (< 0)
      if (outflowTab === 'vincular') {
        if (vincularOutflowType === 'compra') {
          if (!selectedCompraId) {
            onNotify('error', 'Selecciona una factura de compra pendent')
            return
          }
          payload = {
            mode: 'compra',
            compra_id: selectedCompraId,
            guardar_alies: guardarAlies,
            patro_alies: patroAlies,
            notes: conciliacioNotes
          }
        } else {
          if (!selectedDespesaId) {
            onNotify('error', 'Selecciona una despesa operativa pendent')
            return
          }
          payload = {
            mode: 'despesa',
            despesa_id: selectedDespesaId,
            guardar_alies: guardarAlies,
            patro_alies: patroAlies,
            notes: conciliacioNotes
          }
        }
      } else if (outflowTab === 'crear_compra') {
        if (crearNouProveidor && !nouProveidorNom.trim()) {
          onNotify('error', 'Indica el nom fiscal del nou proveïdor')
          return
        }
        if (!crearNouProveidor && !compraProveidorId) {
          onNotify('error', 'Selecciona un proveïdor o activa "Nou Proveïdor"')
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
          notes: conciliacioNotes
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
          notes: conciliacioNotes
        }
      }
    }

    try {
      setModalSaving(true)
      await conciliarMovimentBancari(activeMov.id, payload)
      onNotify('success', 'Moviment conciliat i registrat correctament!')
      setActiveMov(null)
      await onRefreshMasters()
      await loadAll(true)
    } catch (err: any) {
      onNotify('error', err.response?.data?.error || 'Error executant la conciliació')
    } finally {
      setModalSaving(false)
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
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
                BBVA CSV · Remesa Anti-Duplicats
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-text-primary">
              Safata Intel·ligent de Conciliació Bancària (360º)
            </h2>
            <p className="text-xs text-text-muted max-w-2xl">
              Puja o arrossega el fitxer <strong>BBVA Histórico movimientos.csv</strong>. Les línies amb <code>Remesa</code> ja importada s'ometen automàticament, i la resta es puntuen creuant atletes, camps, compres, despeses i la memòria d'àlies.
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
              <span>{importing ? 'Important CSV...' : 'Pujar CSV BBVA'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAliesModal(true)}
              className="px-3.5 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5"
            >
              <BookmarkCheck className="w-4 h-4 text-indigo-600" />
              <span>Memòria d'Àlies ({aliesList.length})</span>
            </button>

            <button
              type="button"
              onClick={() => loadAll()}
              disabled={loading}
              className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
              title="Recalcular puntuacions i refrescar"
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
                <strong>Última càrrega:</strong> {importBanner.files_llegides} moviments llegits ·{' '}
                <strong>{importBanner.nous_inserits} nous afegits</strong> · {importBanner.duplicats_omesos} duplicats ignorats per Remesa.
              </span>
            </div>
            <button onClick={() => setImportBanner(null)} className="text-emerald-700 hover:text-emerald-950 p-1">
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
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Pendents Totals</p>
          <p className="text-2xl font-black text-slate-900 mt-1">{data?.pendents ?? 0}</p>
          <p className="text-[11px] text-text-muted mt-0.5">de {data?.total_moviments ?? 0} importats</p>
        </div>

        <div
          onClick={() => setEstatFilter('verd')}
          className={`glass-card p-4 cursor-pointer border transition-all ${
            estatFilter === 'verd' ? 'border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-500/20' : 'border-emerald-200/70 hover:border-emerald-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">🟢 Verds (Unívocs)</p>
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-emerald-700 mt-1">{data?.verds ?? 0}</p>
          <p className="text-[11px] text-emerald-700/80 mt-0.5">Llestos per 1 sol clic</p>
        </div>

        <div
          onClick={() => setEstatFilter('ambar')}
          className={`glass-card p-4 cursor-pointer border transition-all ${
            estatFilter === 'ambar' ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-500/20' : 'border-amber-200/70 hover:border-amber-400'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">🟡 Dubtosos / Candidats</p>
          <p className="text-2xl font-black text-amber-700 mt-1">{data?.ambars ?? 0}</p>
          <p className="text-[11px] text-amber-700/80 mt-0.5">Proposen atleta o factures</p>
        </div>

        <div
          onClick={() => setEstatFilter('gris')}
          className={`glass-card p-4 cursor-pointer border transition-all ${
            estatFilter === 'gris' ? 'border-slate-500 bg-slate-50 ring-2 ring-slate-400/20' : 'border-slate-200 hover:border-slate-400'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">⚪ Sense Match</p>
          <p className="text-2xl font-black text-slate-700 mt-1">{data?.grisos ?? 0}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Vincular o Crear al vol</p>
        </div>

        <div
          onClick={() => setEstatFilter('conciliat')}
          className={`glass-card p-4 cursor-pointer border transition-all ${
            estatFilter === 'conciliat' ? 'border-teal-600 bg-teal-50/40 ring-2 ring-teal-500/20' : 'border-border hover:border-teal-300'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-teal-800">✓ Ja Conciliats</p>
          <p className="text-2xl font-black text-teal-700 mt-1">{data?.conciliats ?? 0}</p>
          <p className="text-[11px] text-text-muted mt-0.5">{data?.ignorats ? `${data.ignorats} ignorats` : 'Quadrat amb caixa'}</p>
        </div>
      </div>

      {/* 3. Barra d'Acció Massiva per Verds + Filtres */}
      <div className="glass-card p-4 flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'pendent', label: `Pendents (${data?.pendents ?? 0})` },
              { id: 'verd', label: `🟢 Verds (${data?.verds ?? 0})` },
              { id: 'ambar', label: `🟡 Dubtosos (${data?.ambars ?? 0})` },
              { id: 'gris', label: `⚪ Sense match (${data?.grisos ?? 0})` },
              { id: 'conciliat', label: `✓ Conciliats (${data?.conciliats ?? 0})` },
              { id: 'ignorat', label: `Ignorats (${data?.ignorats ?? 0})` },
              { id: 'tots', label: 'Tots' }
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setEstatFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                estatFilter === tab.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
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
              Tots
            </button>
            <button
              type="button"
              onClick={() => setTipusFilter('entrades')}
              className={`px-2.5 py-1 rounded-lg transition-colors ${tipusFilter === 'entrades' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600'}`}
            >
              Entrades (+)
            </button>
            <button
              type="button"
              onClick={() => setTipusFilter('sortides')}
              className={`px-2.5 py-1 rounded-lg transition-colors ${tipusFilter === 'sortides' ? 'bg-white text-rose-700 shadow-2xs' : 'text-slate-600'}`}
            >
              Sortides (-)
            </button>
          </div>

          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Cerca concepte, nom, import..."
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
              <span>Conciliar {data?.verds} Verds Automàticament</span>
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
                ? "Encara no s'ha importat cap fitxer CSV de BBVA."
                : 'Cap moviment bancari en aquest filtre.'}
            </p>
            <p className="text-xs text-text-muted">
              {(data?.total_moviments ?? 0) === 0
                ? 'Fes clic a "Pujar CSV BBVA" o arrossega el fitxer BBVA Histórico movimientos.csv a la caixa superior.'
                : 'Canvia les pestanyes del semàfor (Pendents, Conciliats, Tots) per veure la resta de moviments.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                  <th className="py-3 px-4">Data Valor</th>
                  <th className="py-3 px-4">Observacions BBVA / Remesa</th>
                  <th className="py-3 px-4 text-right">Import</th>
                  <th className="py-3 px-4">Semàfor & Proposta Intel·ligent</th>
                  <th className="py-3 px-4 text-right">Accions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleMoviments.map(m => {
                  const top = m.candidats?.[0]
                  const isDirectConfirmable =
                    top &&
                    (top.tipus === 'factura_venda' ||
                      top.tipus === 'factures_multiples' ||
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
                          <div className="text-[10px] text-slate-400">Procés: {m.data_proces}</div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top max-w-xs">
                        <div className="font-bold text-slate-900 break-words">
                          {m.observacions || <span className="italic text-slate-400">{m.concepte || 'Sense observacions'}</span>}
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
                              <CheckCircle2 className="w-3 h-3" /> Conciliat
                            </span>
                            <p className="text-xs font-semibold text-slate-700 mt-1">{m.resum_conciliacio}</p>
                          </div>
                        ) : m.estat === 'ignorat' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                            ⏭️ Moviment ignorat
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
                                {m.semafor === 'verd' ? `🟢 ${top.score}% Unívoc` : `🟡 ${top.score}% Proposta`}
                              </span>
                              <span className="font-bold text-slate-900">{top.tercer_nom}</span>
                              {top.numero_document && (
                                <span className="px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded font-mono text-[10px] font-bold">
                                  {top.numero_document}
                                </span>
                              )}
                              {top.es_parcial && (
                                <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded text-[10px] font-bold">
                                  Cobrament Parcial (Pendent: {fmtEur(top.import_pendent)})
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600">{top.concepte}</p>
                            <p className="text-[10px] text-slate-400">{top.motiu_match}</p>
                            {m.candidats.length > 1 && (
                              <p className="text-[10px] font-semibold text-amber-700">
                                + {m.candidats.length - 1} altre(s) candidat(s) disponible(s) a «Resoldre»
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 text-slate-500">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                              ⚪ Sense coincidència prèvia
                            </span>
                            <span className="text-[11px]"> Pots vincular manualment o crear de cop atleta/proveïdor + factura</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap align-top">
                        {m.estat === 'conciliat' ? (
                          <button
                            type="button"
                            onClick={() => handleDesfer(m)}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 rounded-lg text-[11px] font-bold transition-colors inline-flex items-center gap-1"
                            title="Desfer la conciliació i reobrir saldo pendent"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Desfer</span>
                          </button>
                        ) : m.estat === 'ignorat' ? (
                          <button
                            type="button"
                            onClick={() => handleToggleIgnorar(m)}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold"
                          >
                            Reactivar
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            {isDirectConfirmable ? (
                              <button
                                type="button"
                                onClick={() => handleQuickConfirmTopCandidate(m)}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors inline-flex items-center gap-1 shadow-2xs ${
                                  m.semafor === 'verd'
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                    : 'bg-amber-500 hover:bg-amber-600 text-white'
                                }`}
                                title="Confirmar directament la proposta principal"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Confirmar</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openResolutionModal(m)}
                                className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg text-[11px] font-bold transition-colors inline-flex items-center gap-1"
                              >
                                <Plus className="w-3.5 h-3.5 text-emerald-600" />
                                <span>{top ? 'Crear i Conciliar' : 'Resoldre / Crear'}</span>
                              </button>
                            )}

                            <RowActionsMenu
                              ariaLabel="Accions apunt bancari"
                              items={[
                                ...(isDirectConfirmable
                                  ? [
                                      {
                                        key: 'resolve',
                                        label: 'Resoldre / Crear manualment',
                                        icon: <Plus className="w-3.5 h-3.5 text-emerald-600" />,
                                        onClick: () => openResolutionModal(m)
                                      }
                                    ]
                                  : []),
                                {
                                  key: 'ignore',
                                  label: 'Ignorar apunt bancari',
                                  icon: <EyeOff className="w-3.5 h-3.5" />,
                                  tone: 'amber',
                                  dividerBefore: isDirectConfirmable,
                                  onClick: () => handleToggleIgnorar(m)
                                }
                              ] satisfies RowActionItem[]}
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

      {/* ============================================================
          MODAL DE RESOLUCIÓ 360º (1-a-N Factures / Alta de Cop Atleta+Factura / Compra / Despesa)
         ============================================================ */}
      {activeMov && (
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
                    {activeMov.import >= 0 ? `+${fmtEur(activeMov.import)} (Entrada)` : `${fmtEur(activeMov.import)} (Sortida)`}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">Data Valor: {activeMov.data_valor}</span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-slate-900 mt-1">
                  {activeMov.observacions || activeMov.concepte || 'Moviment BBVA'}
                </h3>
                <p className="text-[11px] text-slate-400 font-mono">Remesa: {activeMov.remesa}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveMov(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="flex-1 overflow-y-auto p-6 space-y-5">
              {activeMov.import > 0 ? (
                <>
                  {/* Tabs Entrada */}
                  <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-xl text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setInflowTab('vincular')}
                      className={`py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                        inflowTab === 'vincular' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <FileCheck2 className="w-4 h-4" />
                      <span>Vincular a Factures Pendents (1 o N)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInflowTab('crear_venda')}
                      className={`py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                        inflowTab === 'crear_venda' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>➕ Crear Factura (+ Nou Atleta si cal)</span>
                    </button>
                  </div>

                  {inflowTab === 'vincular' ? (
                    <div className="space-y-4">
                      {/* Filtres de client i cerca ràpida */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">Filtrar per Client / Atleta</label>
                          <select
                            value={selectedClientFilter}
                            onChange={e => setSelectedClientFilter(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                          >
                            <option value="">— Tots els clients amb factures pendents —</option>
                            {clients.map(c => (
                              <option key={c.id} value={c.id}>
                                {c.nom_fiscal} {c.email ? `(${c.email})` : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">Cercar factura o concepte</label>
                          <input
                            type="text"
                            value={invoiceSearch}
                            onChange={e => setInvoiceSearch(e.target.value)}
                            placeholder="Ex: Zegama, FAC-2026, 75..."
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                          />
                        </div>
                      </div>

                      {selectedClientFilter && filteredModalFactures.length > 0 && (
                        <div className="flex items-center justify-between bg-indigo-50/70 border border-indigo-200 px-3 py-2 rounded-xl text-xs">
                          <span className="font-semibold text-indigo-900">
                            Aquest atleta té <strong>{filteredModalFactures.length}</strong> factura/es pendent(s).
                          </span>
                          <button
                            type="button"
                            onClick={handleSelectAllClientPending}
                            className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-[11px]"
                          >
                            Vincular a tot el pendent de l'atleta
                          </button>
                        </div>
                      )}

                      {/* Llista de factures seleccionables */}
                      <div className="border border-slate-200 rounded-xl max-h-60 overflow-y-auto divide-y divide-slate-100">
                        {filteredModalFactures.length === 0 ? (
                          <div className="p-6 text-center text-xs text-slate-500">
                            No hi ha factures emeses pendents per a aquest filtre. Pots anar a la pestanya{' '}
                            <button
                              type="button"
                              onClick={() => setInflowTab('crear_venda')}
                              className="text-emerald-700 font-bold underline"
                            >
                              ➕ Crear Factura (+ Nou Atleta)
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
                                  <div className="font-bold text-slate-800">Pendent: {fmtEur(inv.import_pendent)}</div>
                                  {checked && assigned > 0 && (
                                    <div className={`text-[10px] font-black ${willComplete ? 'text-emerald-700' : 'text-indigo-700'}`}>
                                      S'imputen {fmtEur(assigned)} ({willComplete ? 'Queda Pagada' : 'Queda Parcial'})
                                    </div>
                                  )}
                                </div>
                              </label>
                            )
                          })
                        )}
                      </div>

                      {/* Resum de quadratura */}
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                        <span>
                          Import moviment: <strong>{fmtEur(activeMov.import)}</strong> · Aplicat a factures:{' '}
                          <strong className="text-emerald-700">{fmtEur(allocationSimulation.totalApplied)}</strong>
                        </span>
                        {allocationSimulation.leftover > 0.05 && (
                          <span className="text-rose-600 font-bold">
                            Sobren {fmtEur(allocationSimulation.leftover)} sense assignar!
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* TAB CREAR VENDA + ALTA DE COP D'ATLETA AMB EMAIL OBLIGATORI */
                    <div className="space-y-4">
                      <div className="flex items-center justify-between bg-emerald-50/70 border border-emerald-200 p-3 rounded-xl">
                        <div>
                          <p className="text-xs font-bold text-emerald-950">Destinatari de la Factura</p>
                          <p className="text-[11px] text-emerald-800">
                            Pots triar un atleta/client existent o crear de cop <strong>Usuari + Atleta + Client Fiscal</strong>.
                          </p>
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
                          <span>{crearNouAtleta ? '✓ Creant Nou Atleta de cop' : '+ Nou Atleta (Crear tot de cop)'}</span>
                        </button>
                      </div>

                      {!crearNouAtleta ? (
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Client / Atleta Existent *</label>
                          <select
                            value={vendaClientId}
                            onChange={e => setVendaClientId(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                            required={!crearNouAtleta}
                          >
                            <option value="">Selecciona un client / atleta...</option>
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
                            <span>Alta Completa de Nou Atleta (Usuari App + Fitxa Atleta + Client Fiscal)</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-700 mb-1">Nom *</label>
                              <input
                                type="text"
                                value={nouAtletaNom}
                                onChange={e => setNouAtletaNom(e.target.value)}
                                placeholder="Ex: Alfonso"
                                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                                required
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-700 mb-1">Cognoms</label>
                              <input
                                type="text"
                                value={nouAtletaCognoms}
                                onChange={e => setNouAtletaCognoms(e.target.value)}
                                placeholder="Ex: Canals"
                                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-emerald-800 mb-1">Email de l'Atleta (Obligatori) *</label>
                              <input
                                type="email"
                                value={nouAtletaEmail}
                                onChange={e => setNouAtletaEmail(e.target.value)}
                                placeholder="atleta@exemple.com"
                                className="w-full px-3 py-2 bg-white border border-emerald-400 rounded-xl text-xs font-semibold"
                                required
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-700 mb-1">NIF / DNI (Opcional)</label>
                              <input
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
                            <span>Enviar ara per email la contrasenya inicial d'accés a l'app a l'atleta</span>
                          </label>
                        </div>
                      )}

                      {/* Dades de l'Article, Entrenador i Import */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Article Facturat *</label>
                          <select
                            value={vendaArticleId}
                            onChange={e => handleArticleChangeOnVenda(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                            required
                          >
                            <option value="">Selecciona article...</option>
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
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Entrenador Assignat {crearNouAtleta ? '*' : ''}
                          </label>
                          <select
                            value={vendaEntrenadorId}
                            onChange={e => setVendaEntrenadorId(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                            required={crearNouAtleta}
                          >
                            <option value="">{crearNouAtleta ? 'Selecciona entrenador...' : '— Automàtic segons atleta —'}</option>
                            {entrenadors.map(en => (
                              <option key={en.id} value={en.id}>
                                {en.nom}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Unitat de Negoci</label>
                          <select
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
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Concepte a la Factura *</label>
                        <input
                          type="text"
                          value={vendaConcepte}
                          onChange={e => setVendaConcepte(e.target.value)}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                          required
                        />
                      </div>

                      {/* Modalitat d'import: Pagament 100% vs Bestreta / Reserva Parcial de Camp */}
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                        <p className="font-bold text-slate-800">Com s'ha d'emetre l'import d'aquesta factura?</p>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="modalitat_import"
                            checked={modalitatImportVenda === 'import_moviment'}
                            onChange={() => setModalitatImportVenda('import_moviment')}
                          />
                          <span>
                            Factura per <strong>{fmtEur(activeMov.import)}</strong> (IVA inclòs) → queda <strong>Pagada al 100%</strong>
                          </span>
                        </label>
                        <div className="flex items-center gap-2 flex-wrap">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="radio"
                              name="modalitat_import"
                              checked={modalitatImportVenda === 'pvp_article_parcial'}
                              onChange={() => setModalitatImportVenda('pvp_article_parcial')}
                            />
                            <span>Bestreta / Pagament parcial sobre una factura total de:</span>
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
                          <span className="text-slate-500">€ (registra 1r cobrament de {fmtEur(activeMov.import)})</span>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                /* ============================================================
                   SORTIDES NEGATIVES (< 0): COMPRES I DESPESES
                   ============================================================ */
                <>
                  <div className="grid grid-cols-3 gap-2 bg-slate-100 p-1 rounded-xl text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setOutflowTab('vincular')}
                      className={`py-2 px-2 rounded-lg transition-all ${
                        outflowTab === 'vincular' ? 'bg-white text-rose-800 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      Vincular Pendent
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutflowTab('crear_compra')}
                      className={`py-2 px-2 rounded-lg transition-all ${
                        outflowTab === 'crear_compra' ? 'bg-white text-rose-800 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      ➕ Nova Compra (+ Proveïdor)
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutflowTab('crear_despesa')}
                      className={`py-2 px-2 rounded-lg transition-all ${
                        outflowTab === 'crear_despesa' ? 'bg-white text-rose-800 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      ➕ Nova Despesa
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
                          <span>Factura de Compra pendent ({pendingCompres.length})</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            checked={vincularOutflowType === 'despesa'}
                            onChange={() => setVincularOutflowType('despesa')}
                          />
                          <span>Despesa Operativa pendent ({pendingDespeses.length})</span>
                        </label>
                      </div>

                      {vincularOutflowType === 'compra' ? (
                        <select
                          value={selectedCompraId}
                          onChange={e => setSelectedCompraId(e.target.value)}
                          className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                        >
                          <option value="">Selecciona la factura de compra pendent...</option>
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
                          <option value="">Selecciona la despesa operativa pendent...</option>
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
                        <span className="text-xs font-bold text-rose-950">Proveïdor de la Factura de Compra</span>
                        <button
                          type="button"
                          onClick={() => setCrearNouProveidor(v => !v)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${
                            crearNouProveidor ? 'bg-rose-700 text-white border-rose-800' : 'bg-white text-rose-800 border-rose-300'
                          }`}
                        >
                          <Building2 className="w-3.5 h-3.5" />
                          <span>{crearNouProveidor ? '✓ Creant Nou Proveïdor' : '+ Nou Proveïdor'}</span>
                        </button>
                      </div>

                      {!crearNouProveidor ? (
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Proveïdor Existent *</label>
                          <select
                            value={compraProveidorId}
                            onChange={e => setCompraProveidorId(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                          >
                            <option value="">Selecciona proveïdor...</option>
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
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">Nom Fiscal del Nou Proveïdor *</label>
                            <input
                              type="text"
                              value={nouProveidorNom}
                              onChange={e => setNouProveidorNom(e.target.value)}
                              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                              required
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">NIF / CIF (Opcional)</label>
                            <input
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
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Núm. Factura / Expedient *</label>
                          <input
                            type="text"
                            value={compraNumFactura}
                            onChange={e => setCompraNumFactura(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">% IVA inclòs en l'import</label>
                          <input
                            type="number"
                            step="0.01"
                            value={compraIvaPct}
                            onChange={e => setCompraIvaPct(Number(e.target.value))}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">% IRPF</label>
                          <input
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
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Unitat de Negoci</label>
                          <select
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
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Imputar a Entrenador (Opcional)</label>
                          <select
                            value={compraEntrenadorId}
                            onChange={e => setCompraEntrenadorId(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                          >
                            <option value="">— Estructura general —</option>
                            {entrenadors.map(en => (
                              <option key={en.id} value={en.id}>
                                {en.nom}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Concepte de Compra *</label>
                        <input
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
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Categoria de Despesa *</label>
                          <select
                            value={despesaCategoria}
                            onChange={e => setDespesaCategoria(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                          >
                            <option value="banc">Comissions Bancàries / Targetes</option>
                            <option value="autonoms">Quota d'Autònoms / RETA</option>
                            <option value="impostos">Impostos (IVA / IRPF / Taxa)</option>
                            <option value="nomina">Nòmines / Col·laboradors</option>
                            <option value="seguretat_social">Seguretat Social</option>
                            <option value="dietes">Dietes / Desplaçaments</option>
                            <option value="altres">Altres Despeses Operatives</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Beneficiari *</label>
                          <input
                            type="text"
                            value={despesaBeneficiari}
                            onChange={e => setDespesaBeneficiari(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Unitat de Negoci</label>
                          <select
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
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Imputar a Entrenador (Opcional)</label>
                          <select
                            value={despesaEntrenadorId}
                            onChange={e => setDespesaEntrenadorId(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                          >
                            <option value="">— Estructura general —</option>
                            {entrenadors.map(en => (
                              <option key={en.id} value={en.id}>
                                {en.nom}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Concepte *</label>
                        <input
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
                  <span>Recordar aquest text a la Memòria d'Àlies per a futures conciliacions automàtiques</span>
                </label>
                {guardarAlies && (
                  <div>
                    <label className="block text-[10px] font-bold text-indigo-800 mb-1">
                      Paraula o patró a reconèixer dins d'Observacions (ex: "Takenos", "EXPEDIENTE BY-108")
                    </label>
                    <input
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
                  onClick={() => setActiveMov(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel·lar
                </button>
                <button
                  type="submit"
                  disabled={modalSaving}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-black shadow-sm flex items-center gap-1.5"
                >
                  {modalSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>Confirmar i Conciliar Moviment</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================
          MODAL GESTOR DE MEMÒRIA D'ÀLIES APRESOS
         ============================================================ */}
      {showAliesModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden animate-fade-in">
            <div className="px-6 py-4 bg-indigo-50 border-b border-indigo-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookmarkCheck className="w-5 h-5 text-indigo-600" />
                <div>
                  <h3 className="text-base font-black text-indigo-950">Memòria d'Àlies Apresos</h3>
                  <p className="text-[11px] text-indigo-700">
                    Regles que identifiquen automàticament ordenants, familiars o expedients opacs al proper CSV.
                  </p>
                </div>
              </div>
              <button onClick={() => setShowAliesModal(false)} className="p-1 text-slate-500 hover:text-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {aliesList.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Encara no hi ha cap regla d'àlies desada. Quan resolguis un moviment amb un nom opac (ex. «Takenos»), marca la casella «Recordar a la Memòria d'Àlies».
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {aliesList.map(a => (
                    <div key={a.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 bg-indigo-100 text-indigo-900 rounded font-mono font-bold">
                            «{a.label_original}»
                          </span>
                          <span className="text-slate-400">→</span>
                          <span className="font-bold text-slate-900">
                            {a.tipus_desti === 'client'
                              ? `Atleta/Client: ${a.client_nom || ''}`
                              : a.tipus_desti === 'proveidor'
                              ? `Proveïdor: ${a.proveidor_nom || ''}`
                              : `Despesa [${a.categoria_despesa}]: ${a.beneficiari_nom}`}
                          </span>
                        </div>
                        {a.article_nom && <p className="text-[11px] text-slate-500 mt-0.5">Article habitual: {a.article_nom}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteAlies(a.id)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                        title="Eliminar regla d'àlies"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
