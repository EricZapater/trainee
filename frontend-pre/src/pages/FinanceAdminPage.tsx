import React, { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ConfirmModal } from '../components/ConfirmModal'
import { BankReconciliationTab } from '../components/BankReconciliationTab'
import { RowActionsMenu, type RowActionItem } from '../components/RowActionsMenu'
import { 
  Building2, 
  RefreshCw, 
  Plus, 
  CheckCircle2, 
  AlertCircle, 
  Download, 
  Eye, 
  Trash2, 
  X,
  Users,
  Percent,
  Hash,
  Briefcase,
  Tag,
  Package,
  Pencil,
  Zap,
  ChevronRight,
  ChevronDown,
  Search,
  Filter,
  CreditCard,
  Bell,
  Send,
  ArrowRightLeft,
  Lock,
  RotateCcw
} from 'lucide-react'
import { getEntrenadorsList } from '../api/entrenador'
import { listClubCamps, type ClubTrainingCamp } from '../api/clubTrainingCamps'
import {
  getFinConfiguracio,
  updateFinConfiguracio,
  listFinImpostos,
  createFinImpost,
  updateFinImpost,
  deleteFinImpost,
  listFinSeries,
  createFinSerie,
  updateFinSerie,
  listFinUnitatsNegoci,
  createFinUnitatNegoci,
  updateFinUnitatNegoci,
  listFinClients,
  createFinClient,
  updateFinClient,
  syncAtletesToClients,
  listFinProveidors,
  createFinProveidor,
  updateFinProveidor,
  listFinArticles,
  createFinArticle,
  updateFinArticle,
  listFinFacturesVenda,
  createFinFacturaVenda,
  emetreFinFacturaVenda,
  conciliarFinFacturaVenda,
  marcarImpagadaFinFacturaVenda,
  crearAbonamentFinFacturaVenda,
  updateFinFacturaVendaEntrenador,
  toggleFinFacturaVendaLiquidada,
  deleteFinFacturaVenda,
  listFinCompres,
  createFinCompra,
  updateFinCompra,
  deleteFinCompra,
  listFinDespeses,
  createFinDespesa,
  updateFinDespesa,
  deleteFinDespesa,
  getFinInformeResultats,
  getFinCashflowForecast,
  uploadFinanceDocument,
  getGraellaMes,
  emetreGraella,
  generarDespesesRecurrentsMes,
  getDynamicCashflow,
  listFacturaCobraments,
  createFacturaCobrament,
  deleteFacturaCobrament,
  listFinEntrenadorComissions,
  createFinEntrenadorComissio,
  updateFinEntrenadorComissio,
  deleteFinEntrenadorComissio,
  getFinLiquidacioEntrenadors,
  tancarFinLiquidacioEntrenador,
  reobrirFinLiquidacioEntrenador,
  previewAvisosCobrament,
  executarAvisosCobrament,
  openFacturaDocument,
  downloadAuthenticatedCsv,
  type FinConfiguracioEmpresa,
  type FinUnitatNegoci,
  type FinSerie,
  type FinImpost,
  type FinArticle,
  type FinClient,
  type FinProveidor,
  type FinFacturaVenda,
  type FinFacturaCobrament,
  type FinCompra,
  type FinDespesa,
  type FinInformeResultats,
  type FinCashflowForecast,
  type GraellaMesResponse,
  type EmetreGraellaResponse,
  type DynamicCashflowForecast,
  type FinEntrenadorComissio,
  type FinLiquidacioEntrenadorsResponse,
  type BillingEmailPreviewResponse
} from '../api/finances'

type TabKey = 'graella' | 'conciliacio' | 'vendes' | 'compres' | 'despeses' | 'liquidacio' | 'resum' | 'tresoreria' | 'config'

const TAB_TITLES: Record<TabKey, string> = {
  graella: '⚡ Facturació del Mes',
  conciliacio: '🏦 Conciliació BBVA',
  vendes: 'Vendes & Factures',
  compres: 'Compres & Proveïdors',
  despeses: 'Despeses Operatives',
  liquidacio: '🤝 Liquidació per Entrenador',
  resum: 'Visor de Marge (P&L)',
  tresoreria: 'Previsió de Caixa (Cashflow)',
  config: 'Mestres & Configuració'
}

const TAB_DESCRIPTIONS: Record<TabKey, string> = {
  graella: 'Llançament periòdic de quotes i venciments del mes (preus IVA inclòs)',
  conciliacio: 'Importació CSV BBVA, semàfor de confiança 1-clic, vincle 1-a-N, alta al vol i memòria d’àlies',
  vendes: 'Factures amb article vinculat, cobraments parcials (Training Camps) i saldos pendents',
  compres: 'Factures de compra, proveïdors, articles i centres de cost',
  despeses: 'Nòmines, autònoms, IRPF i pagaments fixes dia 1',
  liquidacio: 'Liquidació mensual per entrenador: venut, cobrat i impagat menys comprat (IVA inclòs)',
  resum: 'Compte de resultats (P&L), marge brut i benefici net',
  tresoreria: 'Flux de caixa dinàmic mòbil i tresoreria projectada',
  config: 'Articles (preu final IVA inclòs), dia límit de pago, sèries, IVA i empresa',
}

const calcReverseVat = (pvpInput: number, ivaPct: number, irpfPct = 0) => {
  const pvp = Math.round((Number(pvpInput) || 0) * 100) / 100
  const base = Math.round((pvp / (1 + (Number(ivaPct) || 0) / 100)) * 100) / 100
  const iva = Math.round((pvp - base) * 100) / 100
  const irpf = Math.round((base * ((Number(irpfPct) || 0) / 100)) * 100) / 100
  const total = Math.round((pvp - irpf) * 100) / 100
  return { pvp, base, iva, irpf, total }
}

export const FinanceAdminPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const allowedTabs: TabKey[] = ['graella', 'conciliacio', 'vendes', 'compres', 'despeses', 'liquidacio', 'resum', 'tresoreria', 'config']
  const activeTab: TabKey = allowedTabs.includes(rawTab as TabKey) ? (rawTab as TabKey) : 'graella'
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Report state (Resum P&L)
  const [reportMode, setReportMode] = useState<'emissio' | 'prorratejat'>('emissio')
  const [reportStart, setReportStart] = useState(() => `${new Date().getFullYear()}-01-01`)
  const [reportEnd, setReportEnd] = useState(() => new Date().toISOString().split('T')[0])
  const [reportData, setReportData] = useState<FinInformeResultats | null>(null)

  // Cashflow state
  const [horizonDies, setHorizonDies] = useState(90)
  const [inclouEndarrerits, setInclouEndarrerits] = useState(true)
  const [cashflowData, setCashflowData] = useState<FinCashflowForecast | null>(null)

  // Dynamic Cashflow Window state (-X a +Y mesos, màx 12 mesos)
  const [cfPastMonths, setCfPastMonths] = useState(3)
  const [cfFutureMonths, setCfFutureMonths] = useState(6)
  const [dynamicCfData, setDynamicCfData] = useState<DynamicCashflowForecast | null>(null)
  const [dynamicCfLoading, setDynamicCfLoading] = useState(false)

  // Graella Facturació Periòdica del Mes state
  const [graellaMes, setGraellaMes] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
  const [graellaData, setGraellaData] = useState<GraellaMesResponse | null>(null)
  const [graellaSelected, setGraellaSelected] = useState<Record<string, boolean>>({})
  const [graellaCustomAmounts, setGraellaCustomAmounts] = useState<Record<string, number>>({})
  const [graellaCustomConcepts, setGraellaCustomConcepts] = useState<Record<string, string>>({})
  const [graellaLoading, setGraellaLoading] = useState(false)
  const [graellaEmitting, setGraellaEmitting] = useState(false)
  const [graellaSuccess, setGraellaSuccess] = useState<EmetreGraellaResponse | null>(null)

  // Master data state
  const [config, setConfig] = useState<FinConfiguracioEmpresa | null>(null)
  const [unitats, setUnitats] = useState<FinUnitatNegoci[]>([])
  const [series, setSeries] = useState<FinSerie[]>([])
  const [impostos, setImpostos] = useState<FinImpost[]>([])
  const [articles, setArticles] = useState<FinArticle[]>([])
  const [clients, setClients] = useState<FinClient[]>([])
  const [proveidors, setProveidors] = useState<FinProveidor[]>([])
  const [comissionsEntrenadors, setComissionsEntrenadors] = useState<FinEntrenadorComissio[]>([])
  const [activeConfigSubtab, setActiveConfigSubtab] = useState<'empresa' | 'unitats' | 'series' | 'impostos' | 'articles' | 'comissions' | 'clients' | 'proveidors'>('empresa')
  const [filterOnlySenseNif, setFilterOnlySenseNif] = useState(false)

  // Modals de mestres i edició
  const [showUnitatModal, setShowUnitatModal] = useState(false)
  const [editingUnitatId, setEditingUnitatId] = useState<string | null>(null)
  const [newUnitat, setNewUnitat] = useState({ codi: '', nom: '', descripcio: '', serie_defecte_id: '', comissionable: false, activa: true, ordre: 1 })

  const [showSerieModal, setShowSerieModal] = useState(false)
  const [editingSerieId, setEditingSerieId] = useState<string | null>(null)
  const [newSerie, setNewSerie] = useState({ codi: '', descripcio: '', tipus: 'ordinaria' as 'ordinaria' | 'rectificativa', any_fiscal: new Date().getFullYear(), prefix: '', ultim_numero: 0, activa: true })

  const [showImpostModal, setShowImpostModal] = useState(false)
  const [editingImpostId, setEditingImpostId] = useState<string | null>(null)
  const [newImpost, setNewImpost] = useState({ nom: '', tipus: 'iva' as 'iva' | 'irpf', percentatge: 21, causa_exempcio: '', per_defecte: false, actiu: true })

  const [showArticleModal, setShowArticleModal] = useState(false)
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null)
  const [newArticle, setNewArticle] = useState({ codi: '', nom: '', descripcio: '', tipus: 'venda' as 'venda' | 'compra' | 'ambdos', categoria: 'entrenament_recurrent', es_recurrent: false, periodicitat_mesos: 1 as 1 | 3 | 6 | 12, unitat_negoci_id: '', preu_base: 0, preu_final: 0, iva_percentatge: 21, irpf_percentatge: 0, causa_exempcio: '', comissionable: true, actiu: true })

  const [showComissioModal, setShowComissioModal] = useState(false)
  const [editingComissioId, setEditingComissioId] = useState<string | null>(null)
  const [newComissio, setNewComissio] = useState({
    entrenador_origen_id: '',
    tipus_beneficiari: 'entrenador' as 'entrenador' | 'estructura',
    entrenador_beneficiari_id: '',
    percentatge: 5,
    base_calcul: 'ambdues' as 'ambdues' | 'total' | 'base',
    ambit: 'tot_comissionable' as 'tot_comissionable' | 'unitat_negoci' | 'article',
    unitat_negoci_id: '',
    article_id: '',
    mes_inici: `${new Date().getFullYear()}-01`,
    mes_fi: '',
    actiu: true,
    notes: ''
  })

  const [showClientModal, setShowClientModal] = useState(false)
  const [editingClientId, setEditingClientId] = useState<string | null>(null)
  const [newClient, setNewClient] = useState({ nom_fiscal: '', tipus_id_fiscal: 'NIF', nif_cif: '', adreca: '', cp: '', poblacio: '', provincia: '', pais: 'Espanya', email: '', telefon: '', notes: '', actiu: true })

  const [showProveidorModal, setShowProveidorModal] = useState(false)
  const [editingProveidorId, setEditingProveidorId] = useState<string | null>(null)
  const [newProveidor, setNewProveidor] = useState({ nom_fiscal: '', nif_cif: '', adreca: '', cp: '', poblacio: '', provincia: '', pais: 'Espanya', iban: '', email: '', telefon: '', iva_defecte: 21, irpf_defecte: 0, unitat_negoci_defecte_id: '', notes: '', actiu: true })

  // Operations state
  const [factures, setFactures] = useState<FinFacturaVenda[]>([])
  const [compres, setCompres] = useState<FinCompra[]>([])
  const [despeses, setDespeses] = useState<FinDespesa[]>([])

  // Modals & form state
  const [showFacturaModal, setShowFacturaModal] = useState(false)
  const [newFactura, setNewFactura] = useState({
    client_id: '',
    unitat_negoci_id: '',
    entrenador_id: '',
    article_id: '',
    training_camp_id: '',
    concepte: '',
    descripcio_detall: '',
    base_imposable: 0,
    total_pvp: 0,
    iva_percentatge: 21,
    irpf_percentatge: 0,
    data_emissio: new Date().toISOString().split('T')[0],
    data_venciment: new Date().toISOString().split('T')[0],
    periode_inici: new Date().toISOString().split('T')[0],
    periode_fi: new Date().toISOString().split('T')[0],
    emetre_directe: false
  })

  const [showAbonamentModal, setShowAbonamentModal] = useState<string | null>(null)
  const [abonamentMotiu, setAbonamentMotiu] = useState('')

  const [entrenadorsList, setEntrenadorsList] = useState<{ id: string; nom: string }[]>([])
  const [campsList, setCampsList] = useState<ClubTrainingCamp[]>([])

  // Filtres avançats Vendes, Compres i Despeses
  const [graellaFilter, setGraellaFilter] = useState<'all' | 'pendent' | 'emesa' | 'pausat'>('all')

  const [vendesStatusFilter, setVendesStatusFilter] = useState<'all' | 'pendent' | 'parcial' | 'pagada' | 'impagada' | 'esborrany' | 'liquidada' | 'no_liquidada'>('all')
  const [vendesDateFrom, setVendesDateFrom] = useState('')
  const [vendesDateTo, setVendesDateTo] = useState('')
  const [vendesClientId, setVendesClientId] = useState('')
  const [vendesEntrenadorId, setVendesEntrenadorId] = useState('')
  const [vendesArticleId, setVendesArticleId] = useState('')
  const [vendesSearch, setVendesSearch] = useState('')

  const [compresFilter, setCompresFilter] = useState<'all' | 'pendent' | 'pagada'>('all')
  const [compresDateFrom, setCompresDateFrom] = useState('')
  const [compresDateTo, setCompresDateTo] = useState('')
  const [compresProveidorId, setCompresProveidorId] = useState('')
  const [compresArticleId, setCompresArticleId] = useState('')
  const [compresSearch, setCompresSearch] = useState('')

  const [despesesFilter, setDespesesFilter] = useState<'all' | 'pendent' | 'pagada' | 'recurrent'>('all')
  const [despesesDateFrom, setDespesesDateFrom] = useState('')
  const [despesesDateTo, setDespesesDateTo] = useState('')
  const [despesesBeneficiari, setDespesesBeneficiari] = useState('')
  const [despesesCategoria, setDespesesCategoria] = useState('')
  const [despesesSearch, setDespesesSearch] = useState('')

  // Cobraments parcials modal state
  const [cobramentsModal, setCobramentsModal] = useState<FinFacturaVenda | null>(null)
  const [cobramentsList, setCobramentsList] = useState<FinFacturaCobrament[]>([])
  const [cobramentsLoading, setCobramentsLoading] = useState(false)
  const [newCobrament, setNewCobrament] = useState({
    data_cobrament: new Date().toISOString().split('T')[0],
    import: 0,
    metode_pagament: 'transferencia',
    notes: ''
  })

  // Liquidació per entrenador state
  const [liquidacioMes, setLiquidacioMes] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
  const [liquidacioModeCalcul, setLiquidacioModeCalcul] = useState<'total' | 'base'>('total')
  const [liquidacioData, setLiquidacioData] = useState<FinLiquidacioEntrenadorsResponse | null>(null)
  const [liquidacioLoading, setLiquidacioLoading] = useState(false)
  const [expandedLiquidacioCoach, setExpandedLiquidacioCoach] = useState<Record<string, boolean>>({})
  const [tancarLiquidacioModal, setTancarLiquidacioModal] = useState<{
    entrenadorId: string // UUID o 'all'
    entrenadorNom: string
    importFinal: number
    dataLiquidacio: string
    notes: string
    saving?: boolean
  } | null>(null)

  // Previsualització d'emails de cobrament state
  const [emailPreviewModal, setEmailPreviewModal] = useState<{
    isOpen: boolean
    mode: 'entrenadors' | 'atletes'
    idioma: 'CAT' | 'ESP' | 'ENG'
    selectedIndex: number
    loading: boolean
    data: BillingEmailPreviewResponse | null
  } | null>(null)

  const openEmailPreview = async (mode: 'entrenadors' | 'atletes', idioma: 'CAT' | 'ESP' | 'ENG' = 'CAT') => {
    setEmailPreviewModal({
      isOpen: true,
      mode,
      idioma,
      selectedIndex: 0,
      loading: true,
      data: null
    })
    try {
      const res = await previewAvisosCobrament(mode, idioma)
      setEmailPreviewModal({
        isOpen: true,
        mode,
        idioma,
        selectedIndex: 0,
        loading: false,
        data: res
      })
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error carregant previsualització de l\'email')
      setEmailPreviewModal(null)
    }
  }

  const [showCompraModal, setShowCompraModal] = useState(false)
  const [editingCompraId, setEditingCompraId] = useState<string | null>(null)
  const [newCompra, setNewCompra] = useState({
    proveidor_id: '',
    num_factura_proveidor: '',
    unitat_negoci_id: '',
    entrenador_id: '',
    article_id: '',
    training_camp_id: '',
    concepte: '',
    base_imposable: 0,
    preu_amb_iva: 0,
    iva_percentatge: 21,
    irpf_percentatge: 0,
    data_emissio: new Date().toISOString().split('T')[0],
    data_venciment: new Date().toISOString().split('T')[0],
    periode_inici: new Date().toISOString().split('T')[0],
    periode_fi: new Date().toISOString().split('T')[0],
    estat_pagament: 'pendent' as 'pendent' | 'pagada',
    fitxer_adjunt_path: '',
    notes: ''
  })

  const [showDespesaModal, setShowDespesaModal] = useState(false)
  const [editingDespesaId, setEditingDespesaId] = useState<string | null>(null)
  const [newDespesa, setNewDespesa] = useState({
    categoria: 'banc' as string,
    beneficiari_nom: '',
    concepte: '',
    unitat_negoci_id: '',
    entrenador_id: '',
    training_camp_id: '',
    import_total: 0,
    es_recurrent: false,
    dia_mes_generacio: 1,
    data_devengo: new Date().toISOString().split('T')[0],
    data_venciment: new Date().toISOString().split('T')[0],
    periode_inici: new Date().toISOString().split('T')[0],
    periode_fi: new Date().toISOString().split('T')[0],
    estat_pagament: 'pendent' as 'pendent' | 'pagada',
    fitxer_adjunt_path: '',
    notes: ''
  })

  const [uploadingFile, setUploadingFile] = useState(false)

  // Dialogs i Pop-ups estilitzats amb React
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean
    title: string
    message: string
    confirmText?: string
    cancelText?: string
    variant?: 'danger' | 'warning' | 'info' | 'success'
    onConfirm: () => void | Promise<void>
  } | null>(null)

  const [conciliarModal, setConciliarModal] = useState<{
    isOpen: boolean
    facturaId: string
    numeroFactura?: string
    dataConciliacio: string
  } | null>(null)

  const [impagatModal, setImpagatModal] = useState<{
    isOpen: boolean
    facturaId: string
    numeroFactura?: string
    motiu: string
  } | null>(null)

  useEffect(() => {
    loadInitialData()
  }, [])

  useEffect(() => {
    if (activeTab === 'graella') loadGraella()
    if (activeTab === 'resum') loadReport()
    if (activeTab === 'tresoreria') {
      loadCashflow()
      loadDynamicCashflow()
    }
    if (activeTab === 'vendes') loadFactures()
    if (activeTab === 'compres') loadCompres()
    if (activeTab === 'despeses') loadDespeses()
    if (activeTab === 'liquidacio') loadLiquidacio()
  }, [activeTab, reportMode, reportStart, reportEnd, horizonDies, inclouEndarrerits, cfPastMonths, cfFutureMonths])

  const loadLiquidacio = async (mes?: string, mode?: 'total' | 'base') => {
    const targetMes = mes || liquidacioMes
    const targetMode = mode || liquidacioModeCalcul
    try {
      setLiquidacioLoading(true)
      const [data, coms] = await Promise.all([
        getFinLiquidacioEntrenadors(targetMes, targetMode),
        listFinEntrenadorComissions().catch(() => null)
      ])
      setLiquidacioData(data)
      if (coms) setComissionsEntrenadors(coms)
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error carregant la liquidació per entrenador')
    } finally {
      setLiquidacioLoading(false)
    }
  }

  const handleChangeFacturaEntrenador = async (facturaId: string, entrenadorId: string) => {
    try {
      const updated = await updateFinFacturaVendaEntrenador(facturaId, entrenadorId || null)
      setFactures(prev => prev.map(f => (f.id === facturaId ? updated : f)))
      showNotify('success', 'Entrenador de la factura actualitzat!')
      if (liquidacioData) loadLiquidacio(liquidacioMes, liquidacioModeCalcul)
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || "No s'ha pogut canviar l'entrenador de la factura")
    }
  }

  const handleToggleFacturaLiquidada = async (f: FinFacturaVenda) => {
    try {
      const nextVal = !f.liquidada
      const updated = await toggleFinFacturaVendaLiquidada(f.id, nextVal)
      setFactures(prev => prev.map(it => (it.id === f.id ? updated : it)))
      showNotify('success', nextVal ? 'Factura marcada com a liquidada' : 'Factura desmarcada com a liquidada')
      if (liquidacioData) loadLiquidacio(liquidacioMes, liquidacioModeCalcul)
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || "Error actualitzant l'estat de liquidació")
    }
  }

  const handleConfirmTancarLiquidacio = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tancarLiquidacioModal) return
    try {
      setTancarLiquidacioModal(prev => (prev ? { ...prev, saving: true } : null))
      await tancarFinLiquidacioEntrenador({
        mes: liquidacioMes,
        entrenador_id: tancarLiquidacioModal.entrenadorId,
        mode_calcul: liquidacioModeCalcul,
        data_liquidacio: tancarLiquidacioModal.dataLiquidacio,
        notes: tancarLiquidacioModal.notes
      })
      showNotify('success', `Liquidació marcada com a feta i factures cobrades marcades com a liquidades!`)
      setTancarLiquidacioModal(null)
      await loadLiquidacio(liquidacioMes, liquidacioModeCalcul)
      loadFactures()
    } catch (err: any) {
      setTancarLiquidacioModal(prev => (prev ? { ...prev, saving: false } : null))
      showNotify('error', err.response?.data?.error || 'Error tancant la liquidació')
    }
  }

  const handleReobrirLiquidacio = (liqId: string, coachNom: string, mes: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Reobrir Liquidació Tancada',
      message: `Vols reobrir la liquidació de ${coachNom} (${mes})? Les factures vinculades tornaran a quedar amb el flag "liquidada = No" per permetre'n modificacions o recàlculs.`,
      confirmText: 'Sí, Reobrir Liquidació',
      cancelText: 'Cancel·lar',
      variant: 'warning',
      onConfirm: async () => {
        try {
          await reobrirFinLiquidacioEntrenador(liqId)
          showNotify('success', 'Liquidació reoberta i factures desmarcades')
          await loadLiquidacio(liquidacioMes, liquidacioModeCalcul)
          loadFactures()
        } catch (err: any) {
          showNotify('error', err.response?.data?.error || 'Error reobrint la liquidació')
        } finally {
          setConfirmDialog(null)
        }
      }
    })
  }

  const applyQuickDatePreset = (
    preset: 'all' | 'this_month' | 'last_month' | 'this_year',
    setFrom: (v: string) => void,
    setTo: (v: string) => void
  ) => {
    if (preset === 'all') {
      setFrom('')
      setTo('')
      return
    }
    const now = new Date()
    if (preset === 'this_month') {
      const y = now.getFullYear()
      const m = String(now.getMonth() + 1).padStart(2, '0')
      const lastD = new Date(y, now.getMonth() + 1, 0).getDate()
      setFrom(`${y}-${m}-01`)
      setTo(`${y}-${m}-${String(lastD).padStart(2, '0')}`)
    } else if (preset === 'last_month') {
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1)
      const y = prev.getFullYear()
      const m = String(prev.getMonth() + 1).padStart(2, '0')
      const lastD = new Date(y, prev.getMonth() + 1, 0).getDate()
      setFrom(`${y}-${m}-01`)
      setTo(`${y}-${m}-${String(lastD).padStart(2, '0')}`)
    } else if (preset === 'this_year') {
      const y = now.getFullYear()
      setFrom(`${y}-01-01`)
      setTo(`${y}-12-31`)
    }
  }

  const loadGraella = async (mes?: string) => {
    const targetMes = mes || graellaMes
    try {
      setGraellaLoading(true)
      const data = await getGraellaMes(targetMes)
      setGraellaData(data)
      const initialSelected: Record<string, boolean> = {}
      const initialAmounts: Record<string, number> = {}
      const initialConcepts: Record<string, string> = {}
      data.items.forEach(it => {
        initialSelected[it.id] = !it.pausat && !it.ja_emesa
        initialAmounts[it.id] = it.total_pvp
        initialConcepts[it.id] = it.concepte
      })
      setGraellaSelected(initialSelected)
      setGraellaCustomAmounts(initialAmounts)
      setGraellaCustomConcepts(initialConcepts)
      setGraellaSuccess(null)
    } catch (err: any) {
      console.error(err)
      showNotify('error', 'Error carregant la graella de facturació del mes')
    } finally {
      setGraellaLoading(false)
    }
  }

  const loadDynamicCashflow = async (past?: number, future?: number) => {
    const p = past !== undefined ? past : cfPastMonths
    const f = future !== undefined ? future : cfFutureMonths
    if (p + f > 12) {
      showNotify('error', 'La finestra temporal no pot superar els 12 mesos (1 any).')
      return
    }
    try {
      setDynamicCfLoading(true)
      const data = await getDynamicCashflow(p, f)
      setDynamicCfData(data)
    } catch (err: any) {
      console.error(err)
      showNotify('error', 'Error carregant la previsió dinàmica de tresoreria')
    } finally {
      setDynamicCfLoading(false)
    }
  }

  const handleEmetreGraella = async () => {
    if (!graellaData) return
    const selectedItems = graellaData.items
      .filter(it => graellaSelected[it.id] && !it.ja_emesa)
      .map(it => {
        const customPvp = graellaCustomAmounts[it.id] ?? it.total_pvp
        const { base } = calcReverseVat(customPvp, it.iva_percentatge)
        return {
          id: it.id,
          tipus_origen: it.tipus_origen,
          client_id: it.client_id,
          concepte: graellaCustomConcepts[it.id] || it.concepte,
          base_imposable: base,
          total_pvp: customPvp,
          iva_percentatge: it.iva_percentatge,
          fita_id: it.fita_id || null,
          centre_cost_id: it.centre_cost_id || null,
          entrenador_id: it.entrenador_id || null,
          article_id: it.article_id || null
        }
      })

    if (selectedItems.length === 0) {
      showNotify('error', 'No hi ha cap element seleccionat per a emetre!')
      return
    }

    setConfirmDialog({
      isOpen: true,
      title: 'Emetre Factures del Mes',
      message: `Segur que vols emetre ${selectedItems.length} factures oficials del mes ${graellaMes}? S'assignarà la sèrie legal consecutiva i els documents quedaran bloquejats i registrats.`,
      confirmText: `Emetre ${selectedItems.length} Factures`,
      cancelText: 'Cancel·lar',
      variant: 'warning',
      onConfirm: async () => {
        try {
          setGraellaEmitting(true)
          const res = await emetreGraella({
            mes: graellaMes,
            items: selectedItems
          })
          setGraellaSuccess(res)
          showNotify('success', `S'han emès ${res.factures_creades} factures correctament per un total de ${res.total_facturat.toFixed(2)} €!`)
          loadGraella()
          loadFactures()
        } catch (err: any) {
          showNotify('error', err.response?.data?.error || 'Error emetent factures de la graella')
        } finally {
          setGraellaEmitting(false)
          setConfirmDialog(null)
        }
      }
    })
  }

  const handleGenerarDespesesRecurrents = async () => {
    try {
      const res = await generarDespesesRecurrentsMes(graellaMes)
      showNotify('success', `S'han generat ${res.despeses_creades} despeses recurrents del mes ${graellaMes}!`)
      loadDespeses()
      if (activeTab === 'tresoreria') loadDynamicCashflow()
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error generant despeses recurrents')
    }
  }

  const showNotify = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text })
    setTimeout(() => setFeedback(null), 4000)
  }

  const loadInitialData = async () => {
    try {
      const [cfg, impList, serList, un, cl, pr, artList, coaches, comList, campsRes] = await Promise.all([
        getFinConfiguracio(),
        listFinImpostos(),
        listFinSeries(),
        listFinUnitatsNegoci(),
        listFinClients(),
        listFinProveidors(),
        listFinArticles(),
        getEntrenadorsList().catch(() => []),
        listFinEntrenadorComissions().catch(() => []),
        listClubCamps().catch(() => [])
      ])
      setConfig(cfg)
      setImpostos(impList || [])
      setSeries(serList || [])
      setUnitats(un || [])
      setClients(cl || [])
      setProveidors(pr || [])
      setArticles(artList || [])
      setEntrenadorsList(coaches || [])
      setComissionsEntrenadors(comList || [])
      setCampsList(campsRes || [])

      if (un && un.length > 0) {
        setNewFactura(prev => ({ ...prev, unitat_negoci_id: un[0].id }))
        setNewCompra(prev => ({ ...prev, unitat_negoci_id: un[0].id }))
        setNewDespesa(prev => ({ ...prev, unitat_negoci_id: un[0].id }))
        setNewArticle(prev => ({ ...prev, unitat_negoci_id: un[0].id, comissionable: !!un[0].comissionable }))
      }
      if (cl && cl.length > 0) {
        setNewFactura(prev => ({ ...prev, client_id: cl[0].id }))
      }
      if (pr && pr.length > 0) {
        setNewCompra(prev => ({ ...prev, proveidor_id: pr[0].id }))
      }
      const firstVendaArt = (artList || []).find(a => a.actiu && a.tipus !== 'compra')
      if (firstVendaArt) {
        const pvp = firstVendaArt.preu_final || Number((firstVendaArt.preu_base * (1 + firstVendaArt.iva_percentatge / 100)).toFixed(2))
        const { base } = calcReverseVat(pvp, firstVendaArt.iva_percentatge)
        setNewFactura(prev => ({
          ...prev,
          article_id: firstVendaArt.id,
          unitat_negoci_id: firstVendaArt.unitat_negoci_id || prev.unitat_negoci_id,
          concepte: firstVendaArt.nom,
          total_pvp: pvp,
          base_imposable: base,
          iva_percentatge: firstVendaArt.iva_percentatge,
          irpf_percentatge: firstVendaArt.irpf_percentatge || 0
        }))
      }
    } catch (err: any) {
      console.error('Error carregant dades mestres:', err)
      showNotify('error', 'Error carregant dades inicials')
    }
  }

  const loadReport = async () => {
    setLoading(true)
    try {
      const rep = await getFinInformeResultats({
        data_inici: reportStart,
        data_fi: reportEnd,
        mode: reportMode
      })
      setReportData(rep)
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error carregant informe de resultats')
    } finally {
      setLoading(false)
    }
  }

  const loadCashflow = async () => {
    setLoading(true)
    try {
      const cf = await getFinCashflowForecast({
        horitzo_dies: horizonDies,
        inclou_endarrerits: inclouEndarrerits
      })
      setCashflowData(cf)
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error carregant previsió de caixa')
    } finally {
      setLoading(false)
    }
  }

  const loadFactures = async () => {
    setLoading(true)
    try {
      const f = await listFinFacturesVenda()
      setFactures(f)
    } catch (err: any) {
      showNotify('error', 'Error carregant factures de venda')
    } finally {
      setLoading(false)
    }
  }

  const loadCompres = async () => {
    setLoading(true)
    try {
      const c = await listFinCompres()
      setCompres(c)
    } catch (err: any) {
      showNotify('error', 'Error carregant compres')
    } finally {
      setLoading(false)
    }
  }

  const loadDespeses = async () => {
    setLoading(true)
    try {
      const d = await listFinDespeses()
      setDespeses(d)
    } catch (err: any) {
      showNotify('error', 'Error carregant despeses')
    } finally {
      setLoading(false)
    }
  }

  const openCreateFacturaModal = () => {
    const vendaArts = articles.filter(a => a.actiu && a.tipus !== 'compra')
    const defaultArt = vendaArts[0]
    const pvp = defaultArt ? (defaultArt.preu_final || Number((defaultArt.preu_base * (1 + defaultArt.iva_percentatge / 100)).toFixed(2))) : 0
    const ivaPct = defaultArt ? defaultArt.iva_percentatge : 21
    const irpfPct = defaultArt ? (defaultArt.irpf_percentatge || 0) : 0
    const { base } = calcReverseVat(pvp, ivaPct, irpfPct)
    const today = new Date().toISOString().split('T')[0]
    const diaLimit = config?.dia_limit_pagament || 5
    const ym = today.slice(0, 7)
    const vencDefault = `${ym}-${String(diaLimit).padStart(2, '0')}`

    const matchedCamp = defaultArt ? campsList.find(cp => cp.article_id === defaultArt.id) : undefined
    setNewFactura({
      client_id: clients[0]?.id || '',
      unitat_negoci_id: defaultArt?.unitat_negoci_id || unitats[0]?.id || '',
      entrenador_id: '',
      article_id: defaultArt?.id || '',
      training_camp_id: matchedCamp?.id || '',
      concepte: defaultArt?.nom || '',
      descripcio_detall: defaultArt?.descripcio || '',
      base_imposable: base,
      total_pvp: pvp,
      iva_percentatge: ivaPct,
      irpf_percentatge: irpfPct,
      data_emissio: today,
      data_venciment: vencDefault >= today ? vencDefault : today,
      periode_inici: today,
      periode_fi: today,
      emetre_directe: true
    })
    setShowFacturaModal(true)
  }

  const handleSelectFacturaArticle = (articleId: string) => {
    const art = articles.find(a => a.id === articleId)
    if (!art) {
      setNewFactura(prev => ({ ...prev, article_id: articleId, training_camp_id: '' }))
      return
    }
    const pvp = art.preu_final || Number((art.preu_base * (1 + art.iva_percentatge / 100)).toFixed(2))
    const { base } = calcReverseVat(pvp, art.iva_percentatge, art.irpf_percentatge || 0)
    const matchedCamp = campsList.find(cp => cp.article_id === art.id)
    setNewFactura(prev => ({
      ...prev,
      article_id: art.id,
      training_camp_id: matchedCamp?.id || '',
      unitat_negoci_id: art.unitat_negoci_id || prev.unitat_negoci_id,
      concepte: art.nom,
      descripcio_detall: art.descripcio || prev.descripcio_detall,
      total_pvp: pvp,
      base_imposable: base,
      iva_percentatge: art.iva_percentatge,
      irpf_percentatge: art.irpf_percentatge || 0
    }))
  }

  const handleCreateFactura = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newFactura.article_id) {
      showNotify('error', 'Cal seleccionar un article del catàleg vinculat a la factura.')
      return
    }
    try {
      const { base } = calcReverseVat(newFactura.total_pvp, newFactura.iva_percentatge, newFactura.irpf_percentatge)
      await createFinFacturaVenda({
        ...newFactura,
        base_imposable: base,
        total_pvp: newFactura.total_pvp,
        entrenador_id: newFactura.entrenador_id || null,
        article_id: newFactura.article_id,
        training_camp_id: newFactura.training_camp_id || null
      })
      showNotify('success', newFactura.emetre_directe ? 'Factura emesa correctament!' : 'Esborrany de factura creat!')
      setShowFacturaModal(false)
      loadFactures()
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error creant la factura')
    }
  }

  const openCobramentsModal = async (f: FinFacturaVenda) => {
    setCobramentsModal(f)
    setNewCobrament({
      data_cobrament: new Date().toISOString().split('T')[0],
      import: Number((f.import_pendent || 0).toFixed(2)),
      metode_pagament: 'transferencia',
      notes: ''
    })
    try {
      setCobramentsLoading(true)
      const list = await listFacturaCobraments(f.id)
      setCobramentsList(list || [])
    } catch (err: any) {
      showNotify('error', 'Error carregant historial de cobraments')
    } finally {
      setCobramentsLoading(false)
    }
  }

  const handleAddCobrament = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!cobramentsModal) return
    try {
      const updated = await createFacturaCobrament(cobramentsModal.id, newCobrament)
      setCobramentsModal(updated)
      const list = await listFacturaCobraments(cobramentsModal.id)
      setCobramentsList(list || [])
      setNewCobrament({
        data_cobrament: new Date().toISOString().split('T')[0],
        import: Number((updated.import_pendent || 0).toFixed(2)),
        metode_pagament: 'transferencia',
        notes: ''
      })
      showNotify('success', updated.estat_cobrament === 'pagada' ? 'Factura liquidada al 100%!' : 'Pagament parcial registrat correctament!')
      loadFactures()
      if (activeTab === 'liquidacio') loadLiquidacio()
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error registrant el pagament')
    }
  }

  const handleDeleteCobrament = async (cobramentId: string) => {
    if (!cobramentsModal) return
    try {
      const updated = await deleteFacturaCobrament(cobramentsModal.id, cobramentId)
      setCobramentsModal(updated)
      const list = await listFacturaCobraments(cobramentsModal.id)
      setCobramentsList(list || [])
      setNewCobrament(prev => ({ ...prev, import: Number((updated.import_pendent || 0).toFixed(2)) }))
      showNotify('success', 'Registre de cobrament eliminat')
      loadFactures()
      if (activeTab === 'liquidacio') loadLiquidacio()
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error eliminant el cobrament')
    }
  }

  const handleEmetreFactura = (id: string, numeroComplet?: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Emetre Factura Oficial',
      message: `Segur que vols emetre la factura ${numeroComplet ? `"${numeroComplet}"` : ''}? S'assignarà un número correlatiu definitiu de sèrie legal i el document quedarà bloquejat per a Veri*factu. No es podrà modificar ni esborrar.`,
      confirmText: 'Emetre Factura',
      cancelText: 'Cancel·lar',
      variant: 'warning',
      onConfirm: async () => {
        try {
          await emetreFinFacturaVenda(id)
          showNotify('success', 'Factura emesa amb èxit!')
          loadFactures()
        } catch (err: any) {
          showNotify('error', err.response?.data?.error || 'Error emetent la factura')
        } finally {
          setConfirmDialog(null)
        }
      }
    })
  }

  const handleConciliarFactura = (id: string, numeroComplet?: string) => {
    setConciliarModal({
      isOpen: true,
      facturaId: id,
      numeroFactura: numeroComplet,
      dataConciliacio: new Date().toISOString().split('T')[0]
    })
  }

  const submitConciliarFactura = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!conciliarModal) return
    try {
      await conciliarFinFacturaVenda(conciliarModal.facturaId, {
        data_conciliacio: conciliarModal.dataConciliacio
      })
      showNotify('success', 'Cobrament conciliat i validat a caixa!')
      setConciliarModal(null)
      loadFactures()
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error conciliant la factura')
    }
  }

  const handleMarcarImpagada = (id: string, numeroComplet?: string) => {
    setImpagatModal({
      isOpen: true,
      facturaId: id,
      numeroFactura: numeroComplet,
      motiu: ''
    })
  }

  const submitMarcarImpagada = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!impagatModal) return
    try {
      await marcarImpagadaFinFacturaVenda(impagatModal.facturaId, {
        motiu_impagament: impagatModal.motiu || 'Sense motiu especificat'
      })
      showNotify('success', 'Factura marcada com a impagada')
      setImpagatModal(null)
      loadFactures()
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error marcant impagat')
    }
  }

  const handleCrearAbonament = async () => {
    if (!showAbonamentModal || !abonamentMotiu) return
    try {
      await crearAbonamentFinFacturaVenda(showAbonamentModal, {
        motiu_rectificacio: abonamentMotiu,
        emetre_directe: true
      })
      showNotify('success', 'Factura Rectificativa (Abonament) emesa correctament!')
      setShowAbonamentModal(null)
      setAbonamentMotiu('')
      loadFactures()
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error creant l\'abonament')
    }
  }

  const handleDeleteFactura = (id: string, numeroComplet?: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Eliminar Esborrany de Factura',
      message: `Vols eliminar permanentment l'esborrany ${numeroComplet ? `"${numeroComplet}"` : ''}? Aquesta acció no es pot desfer.`,
      confirmText: 'Eliminar Esborrany',
      cancelText: 'Cancel·lar',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteFinFacturaVenda(id)
          showNotify('success', 'Esborrany eliminat')
          loadFactures()
        } catch (err: any) {
          showNotify('error', err.response?.data?.error || 'Error eliminant esborrany')
        } finally {
          setConfirmDialog(null)
        }
      }
    })
  }

  // Operacions Compres
  const openCreateCompra = () => {
    setEditingCompraId(null)
    setNewCompra({
      proveidor_id: proveidors[0]?.id || '',
      num_factura_proveidor: '',
      unitat_negoci_id: unitats[0]?.id || '',
      entrenador_id: '',
      article_id: '',
      training_camp_id: '',
      concepte: '',
      base_imposable: 0,
      preu_amb_iva: 0,
      iva_percentatge: 21,
      irpf_percentatge: 0,
      data_emissio: new Date().toISOString().split('T')[0],
      data_venciment: new Date().toISOString().split('T')[0],
      periode_inici: new Date().toISOString().split('T')[0],
      periode_fi: new Date().toISOString().split('T')[0],
      estat_pagament: 'pendent',
      fitxer_adjunt_path: '',
      notes: ''
    })
    setShowCompraModal(true)
  }

  const openEditCompra = (c: FinCompra) => {
    setEditingCompraId(c.id)
    const pvpAmbIva = Math.round((c.base_imposable + c.iva_import) * 100) / 100
    setNewCompra({
      proveidor_id: c.proveidor_id,
      num_factura_proveidor: c.num_factura_proveidor,
      unitat_negoci_id: c.unitat_negoci_id || '',
      entrenador_id: c.entrenador_id || '',
      article_id: c.article_id || '',
      training_camp_id: c.training_camp_id || '',
      concepte: c.concepte,
      base_imposable: c.base_imposable,
      preu_amb_iva: pvpAmbIva,
      iva_percentatge: c.iva_percentatge,
      irpf_percentatge: c.irpf_percentatge,
      data_emissio: c.data_emissio,
      data_venciment: c.data_venciment,
      periode_inici: c.periode_inici,
      periode_fi: c.periode_fi,
      estat_pagament: c.estat_pagament === 'pagada' ? 'pagada' : 'pendent',
      fitxer_adjunt_path: c.fitxer_adjunt_path || '',
      notes: c.notes || ''
    })
    setShowCompraModal(true)
  }

  const handleSelectCompraArticle = (articleId: string) => {
    const art = articles.find(a => a.id === articleId)
    if (!art) {
      setNewCompra(prev => ({ ...prev, article_id: '' }))
      return
    }
    const pvp = art.preu_final || Number((art.preu_base * (1 + art.iva_percentatge / 100)).toFixed(2))
    const { base } = calcReverseVat(pvp, art.iva_percentatge, art.irpf_percentatge || 0)
    const matchedCamp = campsList.find(cp => cp.article_id === art.id)
    setNewCompra(prev => ({
      ...prev,
      article_id: art.id,
      training_camp_id: matchedCamp?.id || prev.training_camp_id,
      unitat_negoci_id: art.unitat_negoci_id || prev.unitat_negoci_id,
      concepte: prev.concepte || art.nom,
      preu_amb_iva: pvp,
      base_imposable: base,
      iva_percentatge: art.iva_percentatge,
      irpf_percentatge: art.irpf_percentatge || prev.irpf_percentatge
    }))
  }

  const handleSaveCompra = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const { base } = calcReverseVat(newCompra.preu_amb_iva, newCompra.iva_percentatge, newCompra.irpf_percentatge)
      const payload = {
        ...newCompra,
        base_imposable: newCompra.preu_amb_iva > 0 ? base : newCompra.base_imposable,
        preu_amb_iva: newCompra.preu_amb_iva > 0 ? newCompra.preu_amb_iva : undefined,
        unitat_negoci_id: newCompra.unitat_negoci_id || null,
        entrenador_id: newCompra.entrenador_id || null,
        article_id: newCompra.article_id || null,
        training_camp_id: newCompra.training_camp_id || null
      }
      if (editingCompraId) {
        await updateFinCompra(editingCompraId, payload)
        showNotify('success', 'Factura de compra actualitzada correctament!')
      } else {
        await createFinCompra(payload)
        showNotify('success', 'Factura de compra registrada correctament!')
      }
      setShowCompraModal(false)
      loadCompres()
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error desant la compra')
    }
  }

  const handleTogglePagamentCompra = async (c: FinCompra) => {
    try {
      const nextEstat = c.estat_pagament === 'pagada' ? 'pendent' : 'pagada'
      const today = new Date().toISOString().split('T')[0]
      await updateFinCompra(c.id, {
        ...c,
        estat_pagament: nextEstat,
        data_conciliacio: nextEstat === 'pagada' ? today : null
      })
      showNotify('success', nextEstat === 'pagada' ? 'Compra marcada com a pagada!' : 'Compra retornada a pendent!')
      loadCompres()
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error canviant l\'estat de la compra')
    }
  }

  const handleDeleteCompra = (id: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Eliminar Factura de Compra',
      message: 'Segur que vols eliminar aquesta factura de compra? Aquesta acció no es pot desfer.',
      confirmText: 'Eliminar',
      cancelText: 'Cancel·lar',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteFinCompra(id)
          showNotify('success', 'Factura de compra eliminada')
          loadCompres()
        } catch (err: any) {
          showNotify('error', err.response?.data?.error || 'Error eliminant la compra')
        } finally {
          setConfirmDialog(null)
        }
      }
    })
  }

  // Operacions Despeses
  const openCreateDespesa = () => {
    setEditingDespesaId(null)
    setNewDespesa({
      categoria: 'banc',
      beneficiari_nom: '',
      concepte: '',
      unitat_negoci_id: unitats[0]?.id || '',
      entrenador_id: '',
      training_camp_id: '',
      import_total: 0,
      es_recurrent: false,
      dia_mes_generacio: 1,
      data_devengo: new Date().toISOString().split('T')[0],
      data_venciment: new Date().toISOString().split('T')[0],
      periode_inici: new Date().toISOString().split('T')[0],
      periode_fi: new Date().toISOString().split('T')[0],
      estat_pagament: 'pendent',
      fitxer_adjunt_path: '',
      notes: ''
    })
    setShowDespesaModal(true)
  }

  const openEditDespesa = (d: FinDespesa) => {
    setEditingDespesaId(d.id)
    setNewDespesa({
      categoria: d.categoria,
      beneficiari_nom: d.beneficiari_nom,
      concepte: d.concepte,
      unitat_negoci_id: d.unitat_negoci_id || '',
      entrenador_id: d.entrenador_id || '',
      training_camp_id: d.training_camp_id || '',
      import_total: d.import_total,
      es_recurrent: !!d.es_recurrent,
      dia_mes_generacio: d.dia_mes_generacio || 1,
      data_devengo: d.data_devengo,
      data_venciment: d.data_venciment,
      periode_inici: d.periode_inici,
      periode_fi: d.periode_fi,
      estat_pagament: d.estat_pagament === 'pagada' ? 'pagada' : 'pendent',
      fitxer_adjunt_path: d.fitxer_adjunt_path || '',
      notes: d.notes || ''
    })
    setShowDespesaModal(true)
  }

  const handleSaveDespesa = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const payload = {
        ...newDespesa,
        unitat_negoci_id: newDespesa.unitat_negoci_id || null,
        entrenador_id: newDespesa.entrenador_id || null,
        training_camp_id: newDespesa.training_camp_id || null,
        dia_mes_generacio: newDespesa.es_recurrent ? (newDespesa.dia_mes_generacio || 1) : 1
      }
      if (editingDespesaId) {
        await updateFinDespesa(editingDespesaId, payload)
        showNotify('success', 'Despesa actualitzada correctament!')
      } else {
        await createFinDespesa(payload)
        showNotify('success', 'Despesa registrada correctament!')
      }
      setShowDespesaModal(false)
      loadDespeses()
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error desant la despesa')
    }
  }

  const handleTogglePagamentDespesa = async (d: FinDespesa) => {
    try {
      const nextEstat = d.estat_pagament === 'pagada' ? 'pendent' : 'pagada'
      const today = new Date().toISOString().split('T')[0]
      await updateFinDespesa(d.id, {
        ...d,
        estat_pagament: nextEstat,
        data_conciliacio: nextEstat === 'pagada' ? today : null
      })
      showNotify('success', nextEstat === 'pagada' ? 'Despesa marcada com a pagada!' : 'Despesa retornada a pendent!')
      loadDespeses()
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error canviant l\'estat de la despesa')
    }
  }

  const handleDeleteDespesa = (id: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Eliminar Despesa',
      message: 'Segur que vols eliminar aquesta despesa? Aquesta acció no es pot desfer.',
      confirmText: 'Eliminar',
      cancelText: 'Cancel·lar',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteFinDespesa(id)
          showNotify('success', 'Despesa eliminada')
          loadDespeses()
        } catch (err: any) {
          showNotify('error', err.response?.data?.error || 'Error eliminant la despesa')
        } finally {
          setConfirmDialog(null)
        }
      }
    })
  }

  const handleGenerarRecurrentsMesDespeses = async () => {
    try {
      const res = await generarDespesesRecurrentsMes(graellaMes)
      showNotify('success', `S'han generat ${res.despeses_creades} despeses recurrents del mes ${graellaMes}!`)
      loadDespeses()
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error generant despeses recurrents')
    }
  }

  // 1. Unitats
  const openCreateUnitat = () => {
    setEditingUnitatId(null)
    setNewUnitat({ codi: '', nom: '', descripcio: '', serie_defecte_id: '', comissionable: false, activa: true, ordre: unitats.length + 1 })
    setShowUnitatModal(true)
  }
  const openEditUnitat = (u: FinUnitatNegoci) => {
    setEditingUnitatId(u.id)
    setNewUnitat({ codi: u.codi, nom: u.nom, descripcio: u.descripcio || '', serie_defecte_id: u.serie_defecte_id || '', comissionable: !!u.comissionable, activa: u.activa, ordre: u.ordre || 1 })
    setShowUnitatModal(true)
  }
  const handleSaveUnitat = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const payload = {
        ...newUnitat,
        serie_defecte_id: newUnitat.serie_defecte_id ? newUnitat.serie_defecte_id : null
      }
      if (editingUnitatId) {
        await updateFinUnitatNegoci(editingUnitatId, payload)
        showNotify('success', 'Unitat de negoci actualitzada correctament!')
      } else {
        await createFinUnitatNegoci(payload)
        showNotify('success', 'Unitat de negoci creada correctament!')
      }
      setShowUnitatModal(false)
      const un = await listFinUnitatsNegoci()
      setUnitats(un)
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error desant unitat de negoci')
    }
  }

  // 2. Sèries
  const openCreateSerie = () => {
    setEditingSerieId(null)
    setNewSerie({ codi: '', descripcio: '', tipus: 'ordinaria', any_fiscal: new Date().getFullYear(), prefix: '', ultim_numero: 0, activa: true })
    setShowSerieModal(true)
  }
  const openEditSerie = (s: FinSerie) => {
    setEditingSerieId(s.id)
    setNewSerie({ codi: s.codi, descripcio: s.descripcio || '', tipus: s.tipus, any_fiscal: s.any_fiscal, prefix: s.prefix || '', ultim_numero: s.ultim_numero || 0, activa: s.activa })
    setShowSerieModal(true)
  }
  const handleSaveSerie = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (editingSerieId) {
        await updateFinSerie(editingSerieId, newSerie)
        showNotify('success', 'Sèrie de facturació actualitzada!')
      } else {
        await createFinSerie(newSerie)
        showNotify('success', 'Sèrie de facturació creada!')
      }
      setShowSerieModal(false)
      const s = await listFinSeries()
      setSeries(s)
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error desant sèrie')
    }
  }

  // 3. Impostos
  const openCreateImpost = () => {
    setEditingImpostId(null)
    setNewImpost({ nom: '', tipus: 'iva', percentatge: 21, causa_exempcio: '', per_defecte: false, actiu: true })
    setShowImpostModal(true)
  }
  const openEditImpost = (imp: FinImpost) => {
    setEditingImpostId(imp.id)
    setNewImpost({ nom: imp.nom, tipus: imp.tipus, percentatge: imp.percentatge, causa_exempcio: imp.causa_exempcio || '', per_defecte: imp.per_defecte, actiu: imp.actiu })
    setShowImpostModal(true)
  }
  const handleSaveImpost = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (editingImpostId) {
        await updateFinImpost(editingImpostId, newImpost)
        showNotify('success', 'Tipus tributari actualitzat!')
      } else {
        await createFinImpost(newImpost)
        showNotify('success', 'Tipus tributari afegit!')
      }
      setShowImpostModal(false)
      const imp = await listFinImpostos()
      setImpostos(imp)
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error desant impost')
    }
  }

  const handleDeleteImpost = (id: string, nom?: string) => {
    setConfirmDialog({
      isOpen: true,
      title: "Eliminar Tipus d'Impost",
      message: `Segur que vols eliminar o desactivar el tipus tributari ${nom ? `"${nom}"` : ''} del catàleg?`,
      confirmText: 'Eliminar',
      cancelText: 'Cancel·lar',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteFinImpost(id)
          showNotify('success', 'Tipus d\'impost eliminat')
          const imp = await listFinImpostos()
          setImpostos(imp)
        } catch (err: any) {
          showNotify('error', err.response?.data?.error || 'Error eliminant impost')
        } finally {
          setConfirmDialog(null)
        }
      }
    })
  }

  // 4. Articles
  const openCreateArticle = () => {
    setEditingArticleId(null)
    const defaultUn = unitats[0]
    setNewArticle({ codi: '', nom: '', descripcio: '', tipus: 'venda', categoria: 'entrenament_recurrent', es_recurrent: false, periodicitat_mesos: 1 as 1 | 3 | 6 | 12, unitat_negoci_id: defaultUn?.id || '', preu_base: 0, preu_final: 0, iva_percentatge: 21, irpf_percentatge: 0, causa_exempcio: '', comissionable: defaultUn ? !!defaultUn.comissionable : true, actiu: true })
    setShowArticleModal(true)
  }
  const openEditArticle = (a: FinArticle) => {
    setEditingArticleId(a.id)
    const pvp = a.preu_final || Number((a.preu_base * (1 + a.iva_percentatge / 100)).toFixed(2))
    const { base } = calcReverseVat(pvp, a.iva_percentatge)
    setNewArticle({ codi: a.codi || '', nom: a.nom, descripcio: a.descripcio || '', tipus: (a.tipus || 'venda') as 'venda' | 'compra' | 'ambdos', categoria: a.categoria, es_recurrent: !!a.es_recurrent, periodicitat_mesos: (a.periodicitat_mesos || 1) as 1 | 3 | 6 | 12, unitat_negoci_id: a.unitat_negoci_id, preu_base: base, preu_final: pvp, iva_percentatge: a.iva_percentatge, irpf_percentatge: a.irpf_percentatge || 0, causa_exempcio: a.causa_exempcio || '', comissionable: a.comissionable !== undefined ? !!a.comissionable : false, actiu: a.actiu })
    setShowArticleModal(true)
  }
  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const { base, pvp } = calcReverseVat(newArticle.preu_final, newArticle.iva_percentatge)
      const payload = { ...newArticle, preu_final: pvp, preu_base: base }
      if (editingArticleId) {
        await updateFinArticle(editingArticleId, payload)
        showNotify('success', 'Article / Servei actualitzat correctament!')
      } else {
        await createFinArticle(payload)
        showNotify('success', 'Article / Servei creat al catàleg!')
      }
      setShowArticleModal(false)
      const arts = await listFinArticles()
      setArticles(arts)
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error desant article')
    }
  }

  // 4B. Comissions entre Entrenadors
  const openCreateComissio = (presetOrigenId?: string) => {
    setEditingComissioId(null)
    const origenId = presetOrigenId || entrenadorsList[0]?.id || ''
    const altCoach = entrenadorsList.find(e => e.id !== origenId)
    setNewComissio({
      entrenador_origen_id: origenId,
      tipus_beneficiari: altCoach ? 'entrenador' : 'estructura',
      entrenador_beneficiari_id: altCoach?.id || '',
      percentatge: 5,
      base_calcul: 'ambdues',
      ambit: 'tot_comissionable',
      unitat_negoci_id: unitats[0]?.id || '',
      article_id: articles.find(a => a.tipus !== 'compra')?.id || '',
      mes_inici: '2025-01',
      mes_fi: '',
      actiu: true,
      notes: ''
    })
    setShowComissioModal(true)
  }

  const openEditComissio = (c: FinEntrenadorComissio) => {
    setEditingComissioId(c.id)
    setNewComissio({
      entrenador_origen_id: c.entrenador_origen_id,
      tipus_beneficiari: c.tipus_beneficiari || 'entrenador',
      entrenador_beneficiari_id: c.entrenador_beneficiari_id || '',
      percentatge: c.percentatge,
      base_calcul: c.base_calcul || 'ambdues',
      ambit: c.ambit || 'tot_comissionable',
      unitat_negoci_id: c.unitat_negoci_id || unitats[0]?.id || '',
      article_id: c.article_id || articles[0]?.id || '',
      mes_inici: c.mes_inici || `${new Date().getFullYear()}-01`,
      mes_fi: c.mes_fi || '',
      actiu: c.actiu,
      notes: c.notes || ''
    })
    setShowComissioModal(true)
  }

  const handleSaveComissio = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newComissio.entrenador_origen_id) {
      showNotify('error', "Selecciona l'entrenador origen que cedeix la comissió")
      return
    }
    if (newComissio.tipus_beneficiari === 'entrenador') {
      if (!newComissio.entrenador_beneficiari_id) {
        showNotify('error', "Selecciona l'entrenador beneficiari")
        return
      }
      if (newComissio.entrenador_beneficiari_id === newComissio.entrenador_origen_id) {
        showNotify('error', "L'entrenador origen i el beneficiari no poden ser la mateixa persona")
        return
      }
    }
    if (newComissio.ambit === 'unitat_negoci' && !newComissio.unitat_negoci_id) {
      showNotify('error', 'Selecciona la unitat de negoci sobre la qual aplica la comissió')
      return
    }
    if (newComissio.ambit === 'article' && !newComissio.article_id) {
      showNotify('error', "Selecciona l'article sobre el qual aplica la comissió")
      return
    }
    try {
      const payload = {
        entrenador_origen_id: newComissio.entrenador_origen_id,
        tipus_beneficiari: newComissio.tipus_beneficiari,
        entrenador_beneficiari_id: newComissio.tipus_beneficiari === 'entrenador' ? newComissio.entrenador_beneficiari_id : null,
        percentatge: Number(newComissio.percentatge),
        base_calcul: newComissio.base_calcul,
        ambit: newComissio.ambit,
        unitat_negoci_id: newComissio.ambit === 'unitat_negoci' ? newComissio.unitat_negoci_id : null,
        article_id: newComissio.ambit === 'article' ? newComissio.article_id : null,
        mes_inici: newComissio.mes_inici,
        mes_fi: newComissio.mes_fi ? newComissio.mes_fi : null,
        actiu: newComissio.actiu,
        notes: newComissio.notes
      }
      if (editingComissioId) {
        await updateFinEntrenadorComissio(editingComissioId, payload)
        showNotify('success', 'Regla de comissió actualitzada!')
      } else {
        await createFinEntrenadorComissio(payload)
        showNotify('success', 'Regla de comissió creada!')
      }
      setShowComissioModal(false)
      const list = await listFinEntrenadorComissions()
      setComissionsEntrenadors(list || [])
      if (liquidacioData) loadLiquidacio(liquidacioMes, liquidacioModeCalcul)
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error desant la regla de comissió')
    }
  }

  const handleDeleteComissio = (c: FinEntrenadorComissio) => {
    const desti = c.tipus_beneficiari === 'estructura' ? 'Estructura / Empresa' : (c.entrenador_beneficiari_nom || 'Entrenador')
    setConfirmDialog({
      isOpen: true,
      title: 'Eliminar Regla de Comissió',
      message: `Vols eliminar la comissió del ${c.percentatge}% de ${c.entrenador_origen_nom || 'Entrenador'} cap a ${desti}? Si només vols tancar-la a partir d'un mes concret per conservar l'històric, et recomanem editar-la i informar el "Mes Fi".`,
      confirmText: 'Eliminar Regla',
      cancelText: 'Cancel·lar',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteFinEntrenadorComissio(c.id)
          showNotify('success', 'Regla de comissió eliminada')
          const list = await listFinEntrenadorComissions()
          setComissionsEntrenadors(list || [])
          if (liquidacioData) loadLiquidacio(liquidacioMes, liquidacioModeCalcul)
        } catch (err: any) {
          showNotify('error', err.response?.data?.error || 'Error eliminant la regla de comissió')
        } finally {
          setConfirmDialog(null)
        }
      }
    })
  }

  // 5. Clients
  const openCreateClient = () => {
    setEditingClientId(null)
    setNewClient({ nom_fiscal: '', tipus_id_fiscal: 'NIF', nif_cif: '', adreca: '', cp: '', poblacio: '', provincia: '', pais: 'Espanya', email: '', telefon: '', notes: '', actiu: true })
    setShowClientModal(true)
  }
  const openEditClient = (c: FinClient) => {
    setEditingClientId(c.id)
    setNewClient({ nom_fiscal: c.nom_fiscal, tipus_id_fiscal: c.tipus_id_fiscal || 'NIF', nif_cif: c.nif_cif || '', adreca: c.adreca || '', cp: c.cp || '', poblacio: c.poblacio || '', provincia: c.provincia || '', pais: c.pais || 'Espanya', email: c.email || '', telefon: c.telefon || '', notes: c.notes || '', actiu: c.actiu })
    setShowClientModal(true)
  }
  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (editingClientId) {
        await updateFinClient(editingClientId, newClient)
        showNotify('success', 'Client fiscal actualitzat!')
      } else {
        await createFinClient(newClient)
        showNotify('success', 'Client fiscal creat!')
      }
      setShowClientModal(false)
      const cl = await listFinClients()
      setClients(cl)
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error desant client')
    }
  }

  // 6. Proveïdors
  const openCreateProveidor = () => {
    setEditingProveidorId(null)
    setNewProveidor({ nom_fiscal: '', nif_cif: '', adreca: '', cp: '', poblacio: '', provincia: '', pais: 'Espanya', iban: '', email: '', telefon: '', iva_defecte: 21, irpf_defecte: 0, unitat_negoci_defecte_id: '', notes: '', actiu: true })
    setShowProveidorModal(true)
  }
  const openEditProveidor = (p: FinProveidor) => {
    setEditingProveidorId(p.id)
    setNewProveidor({ nom_fiscal: p.nom_fiscal, nif_cif: p.nif_cif || '', adreca: p.adreca || '', cp: p.cp || '', poblacio: p.poblacio || '', provincia: p.provincia || '', pais: p.pais || 'Espanya', iban: p.iban || '', email: p.email || '', telefon: p.telefon || '', iva_defecte: p.iva_defecte || 21, irpf_defecte: p.irpf_defecte || 0, unitat_negoci_defecte_id: p.unitat_negoci_defecte_id || '', notes: p.notes || '', actiu: p.actiu })
    setShowProveidorModal(true)
  }
  const handleSaveProveidor = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (editingProveidorId) {
        await updateFinProveidor(editingProveidorId, newProveidor)
        showNotify('success', 'Proveïdor fiscal actualitzat!')
      } else {
        await createFinProveidor(newProveidor)
        showNotify('success', 'Proveïdor fiscal registrat!')
      }
      setShowProveidorModal(false)
      const pr = await listFinProveidors()
      setProveidors(pr)
    } catch (err: any) {
      showNotify('error', err.response?.data?.error || 'Error desant proveïdor')
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: 'compra' | 'despesa') => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingFile(true)
    try {
      const url = await uploadFinanceDocument(file)
      if (target === 'compra') {
        setNewCompra(prev => ({ ...prev, fitxer_adjunt_path: url }))
      } else if (target === 'despesa') {
        setNewDespesa(prev => ({ ...prev, fitxer_adjunt_path: url }))
      }
      showNotify('success', 'Fitxer adjuntat amb èxit!')
    } catch (err: any) {
      showNotify('error', 'Error pujant document')
    } finally {
      setUploadingFile(false)
    }
  }

  return (
    <div className="space-y-6 pb-24">
      {/* Toast Notification */}
      {feedback && (
        <div className={`fixed top-20 right-4 z-50 px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 border animate-fade-in ${
          feedback.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <AlertCircle className="w-5 h-5 text-rose-600" />}
          <span className="text-sm font-semibold">{feedback.text}</span>
        </div>
      )}

      {/* Breadcrumb & Contextual Header */}
      <div className="glass-card p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
        <div>
          {/* Breadcrumb */}
          <nav className="flex items-center gap-1.5 text-xs text-text-muted font-medium mb-1.5">
            <span className="text-text-secondary font-semibold">Administració</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md font-bold border border-emerald-200/60">
              {TAB_TITLES[activeTab]}
            </span>
            {loading && (
              <span className="text-xs text-slate-400 flex items-center gap-1 ml-2">
                <RefreshCw className="w-3 h-3 animate-spin text-emerald-600" /> Carregant...
              </span>
            )}
          </nav>

          <h1 className="text-xl sm:text-2xl font-black text-text-primary tracking-tight">
            {TAB_TITLES[activeTab]}
          </h1>
          <p className="text-xs text-text-muted mt-0.5">
            {TAB_DESCRIPTIONS[activeTab]}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { k: 'graella', label: '⚡ Mes' },
              { k: 'conciliacio', label: '🏦 Conciliació BBVA' },
              { k: 'vendes', label: 'Vendes' },
              { k: 'compres', label: 'Compres' },
              { k: 'despeses', label: 'Despeses' },
              { k: 'liquidacio', label: '🤝 Liquidació' }
            ] as Array<{ k: TabKey; label: string }>
          ).map(t => (
            <button
              key={t.k}
              type="button"
              onClick={() => setSearchParams({ tab: t.k })}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === t.k
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB CONCILIACIÓ BANCÀRIA SEMI-AUTOMÀTICA BBVA */}
      {activeTab === 'conciliacio' && (
        <BankReconciliationTab
          clients={clients}
          proveidors={proveidors}
          articles={articles}
          unitats={unitats}
          series={series}
          entrenadors={entrenadorsList}
          onNotify={showNotify}
          onRefreshMasters={loadInitialData}
        />
      )}

      {/* TAB 0: ⚡ GRAELLA DE FACTURACIÓ PERIÒDICA DEL MES */}
      {activeTab === 'graella' && (
        <div className="space-y-6 animate-fade-in">
          {/* Header de la Graella */}
          <div className="glass-card p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">Llançament Periòdic de Quotes & Venciments</span>
              </div>
              <h2 className="text-xl font-black text-text-primary mt-1">Facturació Mensual en Bloc</h2>
              <p className="text-xs text-text-muted mt-0.5">
                Revisa les quotes recurrents dels atletes i les fites de vendes que vencen aquest mes abans d'emetre.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap self-start md:self-auto">
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-xs">
                <span className="font-bold text-slate-500">Mes:</span>
                <input
                  type="month"
                  value={graellaMes}
                  onChange={e => {
                    setGraellaMes(e.target.value)
                    loadGraella(e.target.value)
                  }}
                  className="bg-transparent font-bold text-slate-900 outline-none"
                />
              </div>

              <button
                onClick={() => loadGraella(graellaMes)}
                disabled={graellaLoading}
                className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
                title="Refrescar dades del mes"
              >
                <RefreshCw className={`w-4 h-4 ${graellaLoading ? 'animate-spin text-emerald-600' : ''}`} />
              </button>

              <button
                onClick={handleGenerarDespesesRecurrents}
                className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1"
                title="Generar les despeses fixes del dia 1 (autònoms, lloguer) per aquest mes"
              >
                <span>🔄 Generar Despeses Dia 1</span>
              </button>
            </div>
          </div>

          {/* Banner d'èxit després d'emetre */}
          {graellaSuccess && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-fade-in">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-lg">
                  ✓
                </div>
                <div>
                  <h4 className="font-bold text-sm text-emerald-950">
                    S'han emès {graellaSuccess.factures_creades} factures correctament!
                  </h4>
                  <p className="text-xs text-emerald-700">
                    Total facturat: <strong>{graellaSuccess.total_facturat.toFixed(2)} €</strong>. Tots els documents registrats amb número oficial correlatiu.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSearchParams({ tab: 'vendes' })}
                className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-colors self-start sm:self-auto"
              >
                Veure Factures a Vendes →
              </button>
            </div>
          )}

          {/* Taula de Preselecció de la Graella */}
          <div className="glass-card overflow-hidden">
            <div className="p-4 border-b border-border flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    if (!graellaData) return
                    const next: Record<string, boolean> = {}
                    graellaData.items.filter(it => !it.ja_emesa && !it.pausat).forEach(it => { next[it.id] = true })
                    setGraellaSelected(next)
                  }}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg transition-colors"
                >
                  Seleccionar Pendents
                </button>
                <button
                  onClick={() => setGraellaSelected({})}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg transition-colors"
                >
                  Desmarcar Tots
                </button>
                <span className="text-slate-300">|</span>
                {/* Filtres d'estat de graella */}
                <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                  {[
                    { id: 'all', label: `Tots (${graellaData?.count || 0})` },
                    { id: 'pendent', label: `Pendents (${graellaData?.items.filter(i => !i.ja_emesa && !i.pausat).length || 0})` },
                    { id: 'emesa', label: `Ja emesos (${graellaData?.items.filter(i => i.ja_emesa).length || 0})` },
                    { id: 'pausat', label: `Pausats (${graellaData?.items.filter(i => i.pausat).length || 0})` }
                  ].map(f => (
                    <button
                      key={f.id}
                      onClick={() => setGraellaFilter(f.id as any)}
                      className={`px-2 py-0.5 rounded-md transition-all ${
                        graellaFilter === f.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              <span className="text-emerald-700 font-bold text-[11px] bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                ✓ Sèrie activa per defecte assignada
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[700px]">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-border text-slate-500 font-bold text-[11px] uppercase tracking-wider">
                    <th className="p-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={
                          graellaData && graellaData.items.filter(it => !it.ja_emesa && !it.pausat).length > 0
                            ? graellaData.items.filter(it => !it.ja_emesa && !it.pausat).every(it => graellaSelected[it.id])
                            : false
                        }
                        onChange={e => {
                          if (!graellaData) return
                          const next: Record<string, boolean> = { ...graellaSelected }
                          graellaData.items.filter(it => !it.ja_emesa && !it.pausat).forEach(it => {
                            next[it.id] = e.target.checked
                          })
                          setGraellaSelected(next)
                        }}
                        className="rounded text-emerald-600"
                      />
                    </th>
                    <th className="p-3">Tipus Origen</th>
                    <th className="p-3">Atleta / Client</th>
                    <th className="p-3">Concepte Factura</th>
                    <th className="p-3">Forma de Pagament</th>
                    <th className="p-3">Centre de Cost</th>
                    <th className="p-3 text-right">Base + IVA</th>
                    <th className="p-3 text-right">Preu Final (IVA incl.)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-slate-700">
                  {graellaLoading ? (
                    <tr>
                      <td colSpan={8} className="p-12 text-center text-text-muted">
                        <RefreshCw className="w-6 h-6 animate-spin mx-auto text-emerald-600 mb-2" />
                        Carregant graella del mes {graellaMes}...
                      </td>
                    </tr>
                  ) : graellaData && graellaData.items.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-12 text-center text-text-muted">
                        No hi ha cap quota ni venciment pendent de facturar pel mes {graellaMes}.
                      </td>
                    </tr>
                  ) : graellaData && (() => {
                    const filtered = graellaData.items.filter(it => {
                      if (graellaFilter === 'pendent') return !it.ja_emesa && !it.pausat
                      if (graellaFilter === 'emesa') return it.ja_emesa
                      if (graellaFilter === 'pausat') return it.pausat
                      return true
                    })

                    if (filtered.length === 0) {
                      return (
                        <tr>
                          <td colSpan={8} className="p-8 text-center text-slate-400">
                            Cap element coincideix amb el filtre seleccionat.
                          </td>
                        </tr>
                      )
                    }

                    return filtered.map(it => {
                      const isSelected = !!graellaSelected[it.id]
                      const customPvp = graellaCustomAmounts[it.id] ?? it.total_pvp
                      const customConcept = graellaCustomConcepts[it.id] ?? it.concepte
                      const { base: calcBase, iva: calcIva } = calcReverseVat(customPvp, it.iva_percentatge)

                      return (
                        <tr
                          key={it.id}
                          className={`hover:bg-slate-50/60 transition-colors ${
                            it.ja_emesa
                              ? 'bg-emerald-50/20'
                              : !isSelected
                              ? 'opacity-40 bg-slate-50/40'
                              : ''
                          }`}
                        >
                          <td className="p-3 text-center">
                            {it.ja_emesa ? (
                              <span title="Aquesta quota ja ha estat emesa aquest mes" className="text-emerald-700 font-black text-xs">
                                🔒
                              </span>
                            ) : (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={e => setGraellaSelected({ ...graellaSelected, [it.id]: e.target.checked })}
                                className="rounded text-emerald-600"
                              />
                            )}
                          </td>
                          <td className="p-3">
                            {it.ja_emesa ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                                ✓ Emesa ({it.factura_numero || 'Emesa'})
                              </span>
                            ) : it.tipus_origen === 'quota_recurrent' ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                🔄 Quota
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                📅 Venciment Pactat
                              </span>
                            )}
                            {it.pausat && (
                              <span className="ml-1 px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                                Pausat
                              </span>
                            )}
                          </td>
                          <td className="p-3">
                            <div className="font-bold text-slate-900">{it.client_nom}</div>
                            <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1.5">
                              <span>{it.client_nif || 'Sense NIF'}</span>
                              {it.entrenador_nom && (
                                <span className="text-indigo-600 font-semibold font-sans">· Coach: {it.entrenador_nom}</span>
                              )}
                            </div>
                          </td>
                          <td className="p-3">
                            <input
                              type="text"
                              value={customConcept}
                              disabled={it.ja_emesa}
                              onChange={e => setGraellaCustomConcepts({ ...graellaCustomConcepts, [it.id]: e.target.value })}
                              className={`w-full p-1 rounded text-xs outline-none ${
                                it.ja_emesa
                                  ? 'bg-transparent text-slate-600 cursor-not-allowed'
                                  : 'bg-transparent border-b border-transparent hover:border-slate-300 focus:border-emerald-500 focus:bg-white'
                              }`}
                            />
                          </td>
                          <td className="p-3">
                            <div className="font-medium text-slate-800">{it.forma_pagament}</div>
                            {it.iban && <div className="text-[10px] text-slate-400 font-mono">{it.iban.slice(0, 10)}...</div>}
                          </td>
                          <td className="p-3">
                            <span className="text-slate-600 font-medium">{it.centre_cost_nom || 'General'}</span>
                          </td>
                          <td className="p-3 text-right text-[11px] text-slate-500 font-mono">
                            <div>Base: {calcBase.toFixed(2)} €</div>
                            <div className="text-[10px] text-slate-400">IVA ({it.iva_percentatge}%): {calcIva.toFixed(2)} €</div>
                          </td>
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <input
                                type="number"
                                step="0.01"
                                disabled={it.ja_emesa}
                                value={customPvp}
                                onChange={e => setGraellaCustomAmounts({ ...graellaCustomAmounts, [it.id]: parseFloat(e.target.value) || 0 })}
                                className={`w-24 p-1 text-right rounded text-xs font-mono font-black ${
                                  it.ja_emesa
                                    ? 'bg-slate-100 border border-slate-200 text-slate-500 cursor-not-allowed'
                                    : 'border border-emerald-300 bg-emerald-50/40 text-slate-900'
                                }`}
                              />
                              <span className="font-bold">€</span>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  })()}
                </tbody>
              </table>
            </div>

            {/* Barra d'accions totals (Sticky Footer) */}
            {graellaData && graellaData.items.length > 0 && (() => {
              const selectedCount = graellaData.items.filter(it => graellaSelected[it.id]).length
              let sumBase = 0
              let sumPvp = 0
              let sumIva = 0
              graellaData.items.filter(it => graellaSelected[it.id]).forEach(it => {
                const p = graellaCustomAmounts[it.id] ?? it.total_pvp
                const { base, iva } = calcReverseVat(p, it.iva_percentatge)
                sumBase += base
                sumIva += iva
                sumPvp += p
              })

              return (
                <div className="bg-slate-900 text-white p-4 sm:p-5 flex flex-col md:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-6 text-xs text-slate-300">
                    <div>
                      <div className="text-slate-400 text-[10px] uppercase font-bold">Seleccionats</div>
                      <div className="text-lg font-black text-white">{selectedCount} factures</div>
                    </div>
                    <div className="h-8 w-px bg-slate-700 hidden sm:block"></div>
                    <div className="hidden sm:block">
                      <div className="text-slate-400 text-[10px] uppercase font-bold">Base Imposable</div>
                      <div className="text-sm font-bold text-slate-200">{sumBase.toFixed(2)} €</div>
                    </div>
                    <div className="hidden sm:block">
                      <div className="text-slate-400 text-[10px] uppercase font-bold">IVA</div>
                      <div className="text-sm font-bold text-slate-200">{sumIva.toFixed(2)} €</div>
                    </div>
                    <div className="h-8 w-px bg-slate-700"></div>
                    <div>
                      <div className="text-emerald-400 text-[10px] uppercase font-bold">Total a Facturar</div>
                      <div className="text-xl sm:text-2xl font-black text-emerald-400">{sumPvp.toFixed(2)} €</div>
                    </div>
                  </div>

                  <button
                    onClick={handleEmetreGraella}
                    disabled={graellaEmitting || selectedCount === 0}
                    className="w-full md:w-auto px-6 py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {graellaEmitting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
                        <span>Emetent factures...</span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-4 h-4 text-slate-950" />
                        <span>Emetre Factures del Mes ({selectedCount})</span>
                      </>
                    )}
                  </button>
                </div>
              )
            })()}
          </div>
        </div>
      )}

      {/* TAB 1: RESUM ANALÍTIC (P&L) */}
      {activeTab === 'resum' && (
        <div className="space-y-6">
          {/* Filter Bar with Toggle: Emissió vs Prorratejat */}
          <div className="glass-card p-4 flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-500">Criteri d'Imputació:</span>
              <div className="bg-slate-100 p-0.5 rounded-xl flex border border-slate-200">
                <button
                  onClick={() => setReportMode('emissio')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    reportMode === 'emissio' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ingrés/Despesa Facturat (Fiscal)
                </button>
                <button
                  onClick={() => setReportMode('prorratejat')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    reportMode === 'prorratejat' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Xifra de Negoci Prorratejada (Meriteig)
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="date"
                value={reportStart}
                onChange={e => setReportStart(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-border-light text-xs font-semibold bg-white"
              />
              <span className="text-xs text-slate-400">a</span>
              <input
                type="date"
                value={reportEnd}
                onChange={e => setReportEnd(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-border-light text-xs font-semibold bg-white"
              />
              <button
                type="button"
                onClick={() => downloadAuthenticatedCsv(`/finances/informes/resultats/csv?data_inici=${reportStart}&data_fi=${reportEnd}&mode=${reportMode}`, `informe_resultats_${reportMode}_${reportStart}_${reportEnd}.csv`)}
                className="p-1.5 rounded-xl bg-white border border-border-light text-slate-700 hover:text-emerald-700 shadow-sm text-xs font-bold flex items-center gap-1"
                title="Descarregar CSV per a gestoria"
              >
                <Download className="w-4 h-4" /> CSV
              </button>
            </div>
          </div>

          {/* KPI Cards */}
          {reportData && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="glass-card p-5 border-l-4 border-l-emerald-500">
                <div className="text-xs font-bold uppercase text-slate-400">Vendes Netes (Bases)</div>
                <div className="text-2xl font-black text-slate-900 mt-1">{reportData.total_vendes.toFixed(2)} €</div>
                <div className="text-[11px] text-emerald-600 font-semibold mt-0.5">IVA rep: {reportData.iva_repercutit.toFixed(2)} €</div>
              </div>

              <div className="glass-card p-5 border-l-4 border-l-rose-500">
                <div className="text-xs font-bold uppercase text-slate-400">Compres de Proveïdors</div>
                <div className="text-2xl font-black text-slate-900 mt-1">{reportData.total_compres.toFixed(2)} €</div>
                <div className="text-[11px] text-rose-600 font-semibold mt-0.5">IVA sup: {reportData.iva_suportat.toFixed(2)} €</div>
              </div>

              <div className="glass-card p-5 border-l-4 border-l-amber-500">
                <div className="text-xs font-bold uppercase text-slate-400">Despeses No Facturables</div>
                <div className="text-2xl font-black text-slate-900 mt-1">{reportData.total_despeses.toFixed(2)} €</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Nòmines, banc, impostos</div>
              </div>

              <div className={`glass-card p-5 border-l-4 ${reportData.resultat_global >= 0 ? 'border-l-indigo-500' : 'border-l-red-600'}`}>
                <div className="text-xs font-bold uppercase text-slate-400">Resultat Net (Marge)</div>
                <div className={`text-2xl font-black mt-1 ${reportData.resultat_global >= 0 ? 'text-indigo-900' : 'text-red-600'}`}>
                  {reportData.resultat_global.toFixed(2)} €
                </div>
                <div className="text-[11px] font-bold text-slate-600 mt-0.5">
                  Rendibilitat: {reportData.marge_global_pct.toFixed(1)}%
                </div>
              </div>
            </div>
          )}

          {/* Results by Business Unit */}
          <div className="glass-card overflow-hidden">
            <div className="p-4 border-b border-border-light bg-slate-50 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-600" /> Rendibilitat per Unitat de Negoci
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border-light text-slate-400 uppercase text-[10px] font-bold">
                    <th className="py-2.5 px-4">Unitat de Negoci</th>
                    <th className="py-2.5 px-4 text-right">Vendes Base</th>
                    <th className="py-2.5 px-4 text-right">Compres Base</th>
                    <th className="py-2.5 px-4 text-right">Despeses</th>
                    <th className="py-2.5 px-4 text-right">Resultat Net</th>
                    <th className="py-2.5 px-4 text-right">Marge %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-light font-medium">
                  {reportData?.per_unitat_negoci.map(u => (
                    <tr key={u.group_id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-bold text-slate-800">{u.group_nom}</td>
                      <td className="py-3 px-4 text-right text-emerald-700 font-bold">{u.vendes_base.toFixed(2)} €</td>
                      <td className="py-3 px-4 text-right text-rose-700">{u.compres_base.toFixed(2)} €</td>
                      <td className="py-3 px-4 text-right text-amber-700">{u.despeses_import.toFixed(2)} €</td>
                      <td className={`py-3 px-4 text-right font-black ${u.resultat_net >= 0 ? 'text-indigo-900' : 'text-rose-600'}`}>
                        {u.resultat_net.toFixed(2)} €
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-700">{u.marge_pct.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Results by Coach */}
          <div className="glass-card overflow-hidden">
            <div className="p-4 border-b border-border-light bg-slate-50 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" /> Rendibilitat per Entrenador / Estructura
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border-light text-slate-400 uppercase text-[10px] font-bold">
                    <th className="py-2.5 px-4">Entrenador / Concepte</th>
                    <th className="py-2.5 px-4 text-right">Vendes Generades</th>
                    <th className="py-2.5 px-4 text-right">Factura / Nòmina Tècnic</th>
                    <th className="py-2.5 px-4 text-right">Altres Despeses</th>
                    <th className="py-2.5 px-4 text-right">Marge Net (€)</th>
                    <th className="py-2.5 px-4 text-right">Marge %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-light font-medium">
                  {reportData?.per_entrenador.map(c => (
                    <tr key={c.group_id} className={`hover:bg-slate-50/60 ${c.group_id === '__none__' ? 'bg-slate-50/40 font-semibold' : ''}`}>
                      <td className="py-3 px-4 font-bold text-slate-800">{c.group_nom}</td>
                      <td className="py-3 px-4 text-right text-emerald-700 font-bold">{c.vendes_base.toFixed(2)} €</td>
                      <td className="py-3 px-4 text-right text-rose-700">{c.compres_base.toFixed(2)} €</td>
                      <td className="py-3 px-4 text-right text-amber-700">{c.despeses_import.toFixed(2)} €</td>
                      <td className={`py-3 px-4 text-right font-black ${c.resultat_net >= 0 ? 'text-indigo-900' : 'text-rose-600'}`}>
                        {c.resultat_net.toFixed(2)} €
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-700">{c.marge_pct.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PREVISIÓ DE CAIXA (CASHFLOW) */}
      {activeTab === 'tresoreria' && (
        <div className="space-y-6">
          {/* SECCIÓ DINÀMICA: FINESTRA TEMPORAL (-X A +Y MESOS) */}
          <div className="glass-card p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-border">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-purple-600 uppercase tracking-wider">Tresoreria Dinàmica</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                    Finestra màx 12 mesos
                  </span>
                </div>
                <h3 className="text-lg font-black text-text-primary mt-0.5">Previsió de Flux de Caixa (Cashflow)</h3>
                <p className="text-xs text-text-muted">
                  Configura lliurement els mesos enrere (historial real) i mesos endavant (quotes previstes i compres).
                </p>
              </div>

              {/* Selectors dinàmics */}
              <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-xl flex items-center gap-2 text-xs">
                <div className="flex items-center gap-1">
                  <span className="text-slate-500 font-medium">Historial:</span>
                  <select
                    value={cfPastMonths}
                    onChange={e => {
                      const val = parseInt(e.target.value) || 0
                      setCfPastMonths(val)
                      loadDynamicCashflow(val, cfFutureMonths)
                    }}
                    className="p-1 bg-white border border-slate-200 rounded-lg font-bold text-slate-800"
                  >
                    <option value={0}>0 mesos (només futur)</option>
                    <option value={1}>-1 mes</option>
                    <option value={3}>-3 mesos</option>
                    <option value={6}>-6 mesos</option>
                    <option value={12}>-12 mesos</option>
                  </select>
                </div>

                <span className="text-slate-400">fins a</span>

                <div className="flex items-center gap-1">
                  <span className="text-slate-500 font-medium">Previsió:</span>
                  <select
                    value={cfFutureMonths}
                    onChange={e => {
                      const val = parseInt(e.target.value) || 0
                      setCfFutureMonths(val)
                      loadDynamicCashflow(cfPastMonths, val)
                    }}
                    className="p-1 bg-white border border-slate-200 rounded-lg font-bold text-slate-800"
                  >
                    <option value={0}>0 mesos (només passat)</option>
                    <option value={3}>+3 mesos</option>
                    <option value={6}>+6 mesos</option>
                    <option value={9}>+9 mesos</option>
                    <option value={12}>+12 mesos</option>
                  </select>
                </div>
              </div>
            </div>

            {cfPastMonths + cfFutureMonths > 12 && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>La finestra temporal total supera el límit permès de 12 mesos (1 any). Ajusta els selectors.</span>
              </div>
            )}

            {/* Taula de Cashflow Dinàmica */}
            {dynamicCfLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-text-muted text-xs">
                <RefreshCw className="w-6 h-6 animate-spin text-purple-600" />
                <span>Calculant tresoreria dinàmica...</span>
              </div>
            ) : dynamicCfData && dynamicCfData.columns.length > 0 ? (
              <div className="border border-border rounded-xl overflow-x-auto shadow-xs text-xs">
                <table className="w-full text-left border-collapse min-w-[750px]">
                  <thead className="bg-slate-50/80 border-b border-border text-slate-600 font-bold text-[11px] uppercase">
                    <tr>
                      <th className="p-2.5 bg-slate-100 text-slate-700 font-bold">Concepte / Flux</th>
                      {dynamicCfData.columns.map(col => {
                        const badgeColor = col.tipus === 'past'
                          ? 'bg-slate-200 text-slate-700'
                          : col.tipus === 'current'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-blue-100 text-blue-800'
                        return (
                          <th key={col.month_key} className="p-2.5 text-right whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded ${badgeColor} font-bold text-[11px]`}>
                              {col.label}
                            </span>
                          </th>
                        )
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    <tr className="bg-slate-50/60 font-semibold text-slate-600">
                      <td className="p-2.5 font-bold">Saldo Inicial Banc</td>
                      {dynamicCfData.columns.map(c => (
                        <td key={c.month_key} className="p-2.5 text-right font-mono font-medium">
                          {c.saldo_inicial.toLocaleString('ca-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="p-2.5 font-bold text-emerald-800">+ Quotes recurrents atletes</td>
                      {dynamicCfData.columns.map(c => (
                        <td key={c.month_key} className="p-2.5 text-right font-mono font-medium text-emerald-700">
                          {c.quotes_atletes > 0 ? `+${c.quotes_atletes.toLocaleString('ca-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : '—'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="p-2.5 font-bold text-blue-800">+ Fites de vendes (Campus / Acords)</td>
                      {dynamicCfData.columns.map(c => (
                        <td key={c.month_key} className="p-2.5 text-right font-mono font-medium text-blue-700">
                          {c.vendes_fites > 0 ? `+${c.vendes_fites.toLocaleString('ca-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : '—'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="p-2.5 font-bold text-rose-800">- Factures de compra (Proveïdors)</td>
                      {dynamicCfData.columns.map(c => (
                        <td key={c.month_key} className="p-2.5 text-right font-mono font-medium text-rose-600">
                          {c.compres > 0 ? `-${c.compres.toLocaleString('ca-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : '—'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="p-2.5 font-bold text-amber-800">- Despeses fixes dia 1 (Autònoms, lloguer)</td>
                      {dynamicCfData.columns.map(c => (
                        <td key={c.month_key} className="p-2.5 text-right font-mono font-medium text-amber-700">
                          {c.despeses > 0 ? `-${c.despeses.toLocaleString('ca-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : '—'}
                        </td>
                      ))}
                    </tr>
                    <tr className="bg-slate-100/70 font-bold border-t border-b border-slate-300">
                      <td className="p-2.5 text-slate-900">Flux Net del Mes</td>
                      {dynamicCfData.columns.map(c => (
                        <td key={c.month_key} className={`p-2.5 text-right font-mono font-black ${c.net >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {c.net >= 0 ? '+' : ''}{c.net.toLocaleString('ca-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                        </td>
                      ))}
                    </tr>
                    <tr className="bg-slate-900 text-white font-black">
                      <td className="p-2.5">Saldo Final Estimat</td>
                      {dynamicCfData.columns.map(c => (
                        <td key={c.month_key} className="p-2.5 text-right font-mono text-emerald-400 font-black">
                          {c.saldo_final.toLocaleString('ca-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>

          {/* DESGLOSSAMENT DETALLAT A CURT TERMINI (CASHFLOW ENGINE EXISTING) */}
          {cashflowData && (
            <>
          <div className="glass-card p-4 flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-slate-500">Horitzó de projecció diària:</span>
              <div className="flex items-center gap-1">
                {[30, 60, 90, 180, 365].map(d => (
                  <button
                    key={d}
                    onClick={() => setHorizonDies(d)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                      horizonDies === d ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {d} dies
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={inclouEndarrerits}
                onChange={e => setInclouEndarrerits(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>Incloure documents endarrerits pendents</span>
            </label>
          </div>

          {/* Saldo summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="glass-card p-5">
              <div className="text-xs font-bold uppercase text-slate-400">Saldo Bancari Real Conciliat</div>
              <div className="text-2xl font-black text-slate-900 mt-1">{cashflowData.saldo_actual_conciliat.toFixed(2)} €</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Saldo inicial ({cashflowData.saldo_inicial_tall.toFixed(2)} €) + Conciliats</div>
            </div>

            <div className="glass-card p-5">
              <div className="text-xs font-bold uppercase text-slate-400">Saldo Final Projectat ({horizonDies}d)</div>
              <div className={`text-2xl font-black mt-1 ${cashflowData.saldo_final_projectat >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                {cashflowData.saldo_final_projectat.toFixed(2)} €
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Inclou recurrents i impostos trimestrals</div>
            </div>

            <div className="glass-card p-5">
              <div className="text-xs font-bold uppercase text-slate-400">Punt de Màxima Tensió de Caixa</div>
              <div className={`text-2xl font-black mt-1 ${cashflowData.saldo_minim_projectat >= 0 ? 'text-indigo-900' : 'text-rose-600'}`}>
                {cashflowData.saldo_minim_projectat.toFixed(2)} €
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Data mínima prevista: {cashflowData.data_saldo_minim}</div>
            </div>
          </div>

          {/* Monthly buckets */}
          <div className="glass-card overflow-hidden">
            <div className="p-4 border-b border-border-light bg-slate-50 font-bold text-sm text-slate-800">
              Evolució Mensual de Tresoreria (Entrades vs Sortides)
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border-light text-slate-400 uppercase text-[10px] font-bold">
                  <th className="py-2.5 px-4">Mes</th>
                  <th className="py-2.5 px-4 text-right">Saldo Inicial</th>
                  <th className="py-2.5 px-4 text-right">Entrades Líquides</th>
                  <th className="py-2.5 px-4 text-right">Sortides Líquides</th>
                  <th className="py-2.5 px-4 text-right">Flux Net</th>
                  <th className="py-2.5 px-4 text-right">Saldo Final</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light font-medium">
                {cashflowData.evolucio_mensual.map(m => (
                  <tr key={m.mes} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-bold text-slate-800">{m.mes}</td>
                    <td className="py-3 px-4 text-right">{m.saldo_inicial.toFixed(2)} €</td>
                    <td className="py-3 px-4 text-right text-emerald-700 font-bold">+{m.entrades.toFixed(2)} €</td>
                    <td className="py-3 px-4 text-right text-rose-700 font-bold">-{m.sortides.toFixed(2)} €</td>
                    <td className={`py-3 px-4 text-right font-bold ${m.flux_net >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {m.flux_net.toFixed(2)} €
                    </td>
                    <td className={`py-3 px-4 text-right font-black ${m.saldo_final >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
                      {m.saldo_final.toFixed(2)} €
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
          )}
        </div>
      )}

      {/* TAB 3: VENDES & FACTURES */}
      {activeTab === 'vendes' && (() => {
        const filteredFactures = factures.filter(f => {
          if (vendesStatusFilter === 'esborrany' && f.estat_document !== 'esborrany') return false
          if (vendesStatusFilter === 'pendent' && (f.estat_document !== 'emesa' || f.estat_cobrament !== 'pendent')) return false
          if (vendesStatusFilter === 'parcial' && f.estat_cobrament !== 'parcial') return false
          if (vendesStatusFilter === 'pagada' && f.estat_cobrament !== 'pagada') return false
          if (vendesStatusFilter === 'impagada' && f.estat_cobrament !== 'impagada') return false
          if (vendesStatusFilter === 'liquidada' && !f.liquidada) return false
          if (vendesStatusFilter === 'no_liquidada' && (f.estat_document !== 'emesa' || !!f.liquidada)) return false
          if (vendesDateFrom && f.data_emissio < vendesDateFrom) return false
          if (vendesDateTo && f.data_emissio > vendesDateTo) return false
          if (vendesClientId && f.client_id !== vendesClientId) return false
          if (vendesEntrenadorId === '__none__' && f.entrenador_id) return false
          if (vendesEntrenadorId && vendesEntrenadorId !== '__none__' && f.entrenador_id !== vendesEntrenadorId) return false
          if (vendesArticleId && f.article_id !== vendesArticleId) return false
          if (vendesSearch.trim()) {
            const q = vendesSearch.toLowerCase().trim()
            const hay = `${f.numero_complet || ''} ${f.client_nom || ''} ${f.entrenador_nom || ''} ${f.article_nom || ''} ${f.concepte || ''} ${f.descripcio_detall || ''}`.toLowerCase()
            if (!hay.includes(q)) return false
          }
          return true
        })

        const sumTotalFacturat = filteredFactures.filter(f => f.estat_document === 'emesa').reduce((acc, f) => acc + (f.total_factura || 0), 0)
        const sumTotalCobrat = filteredFactures.filter(f => f.estat_document === 'emesa').reduce((acc, f) => acc + (f.import_cobrat ?? (f.estat_cobrament === 'pagada' ? f.total_factura : 0)), 0)
        const sumTotalPendent = filteredFactures.filter(f => f.estat_document === 'emesa').reduce((acc, f) => acc + (f.import_pendent ?? (f.estat_cobrament === 'pagada' || f.estat_cobrament === 'compensada' ? 0 : f.total_factura)), 0)

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-800">Llibre de Factures de Venda</h2>
                <p className="text-xs text-slate-500 mt-0.5">Factures amb article vinculat, entrenador assignat, pagaments parcials i control de factures liquidades</p>
              </div>
              <button
                onClick={openCreateFacturaModal}
                className="btn-primary text-xs py-2 px-3.5 flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700"
              >
                <Plus className="w-4 h-4" /> Nova Factura
              </button>
            </div>

            {/* Barra de Filtres Vendes */}
            <div className="glass-card p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex items-center gap-1.5 text-slate-700 font-bold">
                  <Filter className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Filtres de Vendes</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => applyQuickDatePreset('this_month', setVendesDateFrom, setVendesDateTo)} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">Mes actual</button>
                  <button type="button" onClick={() => applyQuickDatePreset('last_month', setVendesDateFrom, setVendesDateTo)} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">Mes passat</button>
                  <button type="button" onClick={() => applyQuickDatePreset('this_year', setVendesDateFrom, setVendesDateTo)} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">Any actual</button>
                  {(vendesDateFrom || vendesDateTo || vendesClientId || vendesEntrenadorId || vendesArticleId || vendesSearch || vendesStatusFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setVendesDateFrom('')
                        setVendesDateTo('')
                        setVendesClientId('')
                        setVendesEntrenadorId('')
                        setVendesArticleId('')
                        setVendesSearch('')
                        setVendesStatusFilter('all')
                      }}
                      className="px-2 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px]"
                    >
                      ✕ Netejar filtres
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">Emissió des de</label>
                  <input type="date" value={vendesDateFrom} onChange={e => setVendesDateFrom(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white" />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">Emissió fins a</label>
                  <input type="date" value={vendesDateTo} onChange={e => setVendesDateTo(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white" />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">Client / Atleta</label>
                  <select value={vendesClientId} onChange={e => setVendesClientId(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white">
                    <option value="">Tots els clients</option>
                    {clients.map(c => <option key={c.id} value={c.id}>{c.nom_fiscal}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">Entrenador</label>
                  <select value={vendesEntrenadorId} onChange={e => setVendesEntrenadorId(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white">
                    <option value="">Tots els entrenadors</option>
                    {entrenadorsList.map(en => <option key={en.id} value={en.id}>{en.nom}</option>)}
                    <option value="__none__">Sense entrenador</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">Article vinculat</label>
                  <select value={vendesArticleId} onChange={e => setVendesArticleId(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white">
                    <option value="">Tots els articles</option>
                    {articles.filter(a => a.tipus !== 'compra').map(a => <option key={a.id} value={a.id}>{a.nom}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">Concepte / Descripció</label>
                  <div className="relative mt-0.5">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      value={vendesSearch}
                      onChange={e => setVendesSearch(e.target.value)}
                      placeholder="Cerca concepte, núm..."
                      className="w-full pl-8 pr-2 py-1.5 border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                  {[
                    { id: 'all', label: `Totes (${factures.length})` },
                    { id: 'pendent', label: `Pendents (${factures.filter(f => f.estat_document === 'emesa' && f.estat_cobrament === 'pendent').length})` },
                    { id: 'parcial', label: `Parcials (${factures.filter(f => f.estat_cobrament === 'parcial').length})` },
                    { id: 'pagada', label: `Pagades (${factures.filter(f => f.estat_cobrament === 'pagada').length})` },
                    { id: 'impagada', label: `Impagades (${factures.filter(f => f.estat_cobrament === 'impagada').length})` },
                    { id: 'liquidada', label: `🔒 Liquidades (${factures.filter(f => f.liquidada).length})` },
                    { id: 'no_liquidada', label: `Pend. Liquidar (${factures.filter(f => f.estat_document === 'emesa' && !f.liquidada).length})` },
                    { id: 'esborrany', label: `Esborranys (${factures.filter(f => f.estat_document === 'esborrany').length})` }
                  ].map(st => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setVendesStatusFilter(st.id as any)}
                      className={`px-2.5 py-1 rounded-md transition-all ${
                        vendesStatusFilter === st.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <div>
                    <span className="text-slate-400 font-semibold">Total Facturat: </span>
                    <span className="font-black text-slate-900">{sumTotalFacturat.toFixed(2)} €</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-semibold">Cobrat: </span>
                    <span className="font-black text-emerald-700">{sumTotalCobrat.toFixed(2)} €</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-semibold">Pendent: </span>
                    <span className="font-black text-amber-700">{sumTotalPendent.toFixed(2)} €</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="glass-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border-light text-slate-400 uppercase text-[10px] font-bold bg-slate-50/50">
                      <th className="py-2.5 px-2.5">Núm. Factura</th>
                      <th className="py-2.5 px-2.5">Client</th>
                      <th className="py-2.5 px-2.5">Entrenador</th>
                      <th className="py-2.5 px-2.5">Article & Concepte</th>
                      <th className="py-2.5 px-2.5 text-right">Import</th>
                      <th className="py-2.5 px-2.5">Dates</th>
                      <th className="py-2.5 px-2.5">Estat & Liquidació</th>
                      <th className="py-2.5 px-2.5 text-right">Accions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-light font-medium">
                    {filteredFactures.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-400">
                          Cap factura coincideix amb els filtres seleccionats.
                        </td>
                      </tr>
                    ) : filteredFactures.map(f => {
                      const isEmesa = f.estat_document === 'emesa'
                      const isPagada = f.estat_cobrament === 'pagada'
                      const isParcial = f.estat_cobrament === 'parcial'
                      const isImpagada = f.estat_cobrament === 'impagada'
                      const isCompensada = f.estat_cobrament === 'compensada'
                      const isLiquidada = !!f.liquidada
                      const numDisplay = f.numero_complet || 'ESBORRANY'
                      const cobrat = f.import_cobrat ?? (isPagada ? f.total_factura : 0)
                      const pendent = f.import_pendent ?? (isPagada || isCompensada ? 0 : f.total_factura)

                      const menuItems: RowActionItem[] = []
                      if (!isEmesa) {
                        menuItems.push({
                          key: 'delete',
                          label: 'Eliminar esborrany',
                          icon: <Trash2 className="w-3.5 h-3.5" />,
                          tone: 'danger',
                          onClick: () => handleDeleteFactura(f.id, f.numero_complet || f.concepte)
                        })
                      }
                      if (isEmesa && !isPagada && !isCompensada) {
                        menuItems.push({
                          key: 'conciliar',
                          label: 'Conciliar 100%',
                          icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                          tone: 'emerald',
                          onClick: () => handleConciliarFactura(f.id, f.numero_complet || f.concepte)
                        })
                        if (!isImpagada) {
                          menuItems.push({
                            key: 'impagat',
                            label: 'Marcar impagada',
                            icon: <AlertCircle className="w-3.5 h-3.5" />,
                            tone: 'amber',
                            onClick: () => handleMarcarImpagada(f.id, f.numero_complet || f.concepte)
                          })
                        }
                      }
                      if (isEmesa && f.tipus_factura !== 'R1') {
                        menuItems.push({
                          key: 'abonament',
                          label: 'Fer abonament (R1)',
                          icon: <RotateCcw className="w-3.5 h-3.5" />,
                          tone: 'danger',
                          dividerBefore: menuItems.length > 0,
                          onClick: () => {
                            setShowAbonamentModal(f.id)
                            setAbonamentMotiu(`Anul·lació o devolució de la factura ${f.numero_complet || f.id.slice(0, 8)}`)
                          }
                        })
                      }

                      return (
                        <tr key={f.id} className={`hover:bg-slate-50/60 ${isLiquidada ? 'bg-indigo-50/20' : ''}`}>
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            <div className="font-bold text-slate-900 flex items-center gap-1">
                              {f.tipus_factura === 'R1' && <span className="text-[10px] bg-red-100 text-red-800 px-1.5 py-0.5 rounded font-black">R</span>}
                              {numDisplay}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate max-w-[120px]">{f.unitat_negoci_nom}</div>
                          </td>
                          <td className="py-2.5 px-2.5">
                            <div className="font-bold text-slate-800 max-w-[160px] truncate" title={f.client_nom}>{f.client_nom}</div>
                            <div className="text-[10px] text-slate-400">{f.client_nif || 'Sense NIF'}</div>
                          </td>
                          <td className="py-2.5 px-2.5">
                            {f.training_camp_id ? (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold max-w-[140px] truncate"
                                title={`Projecte Training Camp (${f.training_camp_titol || 'Training Camp'}): el repartiment entre entrenadors segueix els % del projecte`}
                              >
                                Projecte: {f.training_camp_titol || 'Training Camp'}
                              </span>
                            ) : isLiquidada ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold" title="Factura ja liquidada: l'entrenador no es pot modificar">
                                <Lock className="w-3 h-3 text-indigo-600" />
                                {f.entrenador_nom || 'Sense entrenador'}
                              </span>
                            ) : (
                              <select
                                value={f.entrenador_id || ''}
                                onChange={e => handleChangeFacturaEntrenador(f.id, e.target.value)}
                                className="p-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-800 max-w-[120px]"
                                title="Assignar o canviar entrenador d'aquesta factura"
                              >
                                <option value="">Sense entrenador</option>
                                {entrenadorsList.map(en => (
                                  <option key={en.id} value={en.id}>{en.nom}</option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5 text-slate-700 max-w-[200px]">
                            {f.article_nom && (
                              <span className="inline-block mb-0.5 px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold max-w-full truncate">
                                {f.article_nom}
                              </span>
                            )}
                            <div className="font-semibold text-slate-800 truncate" title={f.concepte}>{f.concepte}</div>
                            {f.descripcio_detall && <div className="text-[10px] text-slate-400 truncate" title={f.descripcio_detall}>{f.descripcio_detall}</div>}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono whitespace-nowrap">
                            <div className="font-black text-slate-900">{f.total_factura.toFixed(2)} €</div>
                            <div className="text-[10px] text-slate-400">Base: {f.base_imposable.toFixed(2)} €</div>
                            {pendent > 0.005 && (
                              <div className="text-[10px] font-bold text-amber-700">Pend: {pendent.toFixed(2)} €</div>
                            )}
                            {cobrat > 0.005 && pendent > 0.005 && (
                              <div className="text-[10px] font-bold text-indigo-700">Cob: {cobrat.toFixed(2)} €</div>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5 text-[11px] text-slate-500 whitespace-nowrap">
                            <div>Em. {f.data_emissio}</div>
                            <div>Vc. {f.data_venciment}</div>
                          </td>
                          <td className="py-2.5 px-2.5">
                            <div className="flex flex-col gap-1 items-start">
                              {!isEmesa ? (
                                <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full">Esborrany</span>
                              ) : isPagada ? (
                                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 w-fit">
                                  <CheckCircle2 className="w-3 h-3" /> Pagada
                                </span>
                              ) : isParcial ? (
                                <span className="bg-indigo-100 text-indigo-800 text-[10px] font-bold px-2 py-0.5 rounded-full w-fit inline-block">
                                  Parcial
                                </span>
                              ) : isCompensada ? (
                                <span className="bg-slate-200 text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-full w-fit inline-block">
                                  Compensada
                                </span>
                              ) : isImpagada ? (
                                <span className="bg-rose-100 text-rose-800 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 w-fit">
                                  <AlertCircle className="w-3 h-3" /> Impagada
                                </span>
                              ) : (
                                <span className="bg-blue-50 text-blue-800 text-[10px] font-bold px-2 py-0.5 rounded-full">Pendent</span>
                              )}

                              {isEmesa && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleFacturaLiquidada(f)}
                                  title={isLiquidada ? 'Factura marcada com a liquidada (clic per desmarcar)' : 'Marcar factura com a liquidada manualment'}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                                    isLiquidada
                                      ? 'bg-indigo-100 text-indigo-900 border-indigo-300 hover:bg-indigo-200'
                                      : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  {isLiquidada ? (
                                    <>
                                      <Lock className="w-2.5 h-2.5" /> Liquidada
                                    </>
                                  ) : (
                                    <span>No liquidada</span>
                                  )}
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await openFacturaDocument(f.id)
                                  } catch (err: any) {
                                    showNotify('error', 'Error obrint el document de la factura')
                                  }
                                }}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                                title="Veure Factura / Imprimir"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>

                              {!isEmesa && (
                                <button
                                  type="button"
                                  onClick={() => handleEmetreFactura(f.id, f.numero_complet || f.concepte)}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold"
                                >
                                  Emetre
                                </button>
                              )}

                              {isEmesa && f.tipus_factura !== 'R1' && !isCompensada && (
                                <button
                                  type="button"
                                  onClick={() => openCobramentsModal(f)}
                                  className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                                  title="Registrar pagaments parcials o veure historial de cobraments"
                                >
                                  <CreditCard className="w-3 h-3" />
                                  <span>Pagaments</span>
                                </button>
                              )}

                              <RowActionsMenu items={menuItems} ariaLabel={`Accions factura ${numDisplay}`} />
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      })()}

      {/* TAB 3: COMPRES FISCALS */}
      {/* TAB 4: COMPRES & PROVEÏDORS */}
      {activeTab === 'compres' && (() => {
        const filteredCompres = compres.filter(c => {
          if (compresFilter === 'pendent' && c.estat_pagament === 'pagada') return false
          if (compresFilter === 'pagada' && c.estat_pagament !== 'pagada') return false
          if (compresDateFrom && c.data_emissio < compresDateFrom) return false
          if (compresDateTo && c.data_emissio > compresDateTo) return false
          if (compresProveidorId && c.proveidor_id !== compresProveidorId) return false
          if (compresArticleId && c.article_id !== compresArticleId) return false
          if (compresSearch.trim()) {
            const q = compresSearch.toLowerCase().trim()
            const hay = `${c.num_factura_proveidor || ''} ${c.proveidor_nom || ''} ${c.article_nom || ''} ${c.concepte || ''} ${c.notes || ''}`.toLowerCase()
            if (!hay.includes(q)) return false
          }
          return true
        })

        const sumCompresTotal = filteredCompres.reduce((acc, c) => acc + (c.total_pagar || 0), 0)
        const sumCompresPendent = filteredCompres.filter(c => c.estat_pagament !== 'pagada').reduce((acc, c) => acc + (c.total_pagar || 0), 0)

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-800">Llibre de Factures de Compra i Proveïdors</h2>
                <p className="text-xs text-slate-500 mt-0.5">Control de factures rebudes, despeses deduïbles i assignació a unitats de negoci</p>
              </div>
              <button
                onClick={openCreateCompra}
                className="btn-primary text-xs py-2 px-3.5 bg-rose-600 hover:bg-rose-700 flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" /> Registrar Compra
              </button>
            </div>

            {/* Barra de Filtres Compres */}
            <div className="glass-card p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex items-center gap-1.5 text-slate-700 font-bold">
                  <Filter className="w-3.5 h-3.5 text-rose-600" />
                  <span>Filtres de Compres</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => applyQuickDatePreset('this_month', setCompresDateFrom, setCompresDateTo)} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">Mes actual</button>
                  <button type="button" onClick={() => applyQuickDatePreset('last_month', setCompresDateFrom, setCompresDateTo)} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">Mes passat</button>
                  <button type="button" onClick={() => applyQuickDatePreset('this_year', setCompresDateFrom, setCompresDateTo)} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">Any actual</button>
                  {(compresDateFrom || compresDateTo || compresProveidorId || compresArticleId || compresSearch || compresFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setCompresDateFrom('')
                        setCompresDateTo('')
                        setCompresProveidorId('')
                        setCompresArticleId('')
                        setCompresSearch('')
                        setCompresFilter('all')
                      }}
                      className="px-2 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px]"
                    >
                      ✕ Netejar filtres
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">Emissió des de</label>
                  <input type="date" value={compresDateFrom} onChange={e => setCompresDateFrom(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white" />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">Emissió fins a</label>
                  <input type="date" value={compresDateTo} onChange={e => setCompresDateTo(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white" />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">Proveïdor</label>
                  <select value={compresProveidorId} onChange={e => setCompresProveidorId(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white">
                    <option value="">Tots els proveïdors</option>
                    {proveidors.map(p => <option key={p.id} value={p.id}>{p.nom_fiscal}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">Article</label>
                  <select value={compresArticleId} onChange={e => setCompresArticleId(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white">
                    <option value="">Tots els articles</option>
                    {articles.filter(a => a.tipus === 'compra' || a.tipus === 'ambdos').map(a => <option key={a.id} value={a.id}>{a.nom}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">Concepte / Descripció</label>
                  <div className="relative mt-0.5">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      value={compresSearch}
                      onChange={e => setCompresSearch(e.target.value)}
                      placeholder="Cerca concepte, núm..."
                      className="w-full pl-8 pr-2 py-1.5 border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                  {[
                    { id: 'all', label: `Totes (${compres.length})` },
                    { id: 'pendent', label: `Pendents (${compres.filter(c => c.estat_pagament !== 'pagada').length})` },
                    { id: 'pagada', label: `Pagades (${compres.filter(c => c.estat_pagament === 'pagada').length})` }
                  ].map(f => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setCompresFilter(f.id as any)}
                      className={`px-2.5 py-1 rounded-md transition-all ${
                        compresFilter === f.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-4 text-xs">
                  <div>
                    <span className="text-slate-400 font-semibold">Total filtrat: </span>
                    <span className="font-black text-slate-900">{sumCompresTotal.toFixed(2)} €</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-semibold">Pendent pagar: </span>
                    <span className="font-black text-amber-700">{sumCompresPendent.toFixed(2)} €</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="glass-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border-light text-slate-400 uppercase text-[10px] font-bold bg-slate-50/50">
                      <th className="py-2.5 px-2.5">Proveïdor</th>
                      <th className="py-2.5 px-2.5">Factura & Unitat</th>
                      <th className="py-2.5 px-2.5">Article & Concepte</th>
                      <th className="py-2.5 px-2.5 text-right">Import</th>
                      <th className="py-2.5 px-2.5">Estat</th>
                      <th className="py-2.5 px-2.5 text-right">Accions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-light font-medium">
                    {filteredCompres.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400">
                          No hi ha cap factura de compra per al filtre seleccionat.
                        </td>
                      </tr>
                    ) : filteredCompres.map(c => {
                      const isPagada = c.estat_pagament === 'pagada'
                      const menuItems: RowActionItem[] = [
                        ...(isPagada
                          ? [
                              {
                                key: 'pendent',
                                label: 'Passar a pendent',
                                icon: <RotateCcw className="w-3.5 h-3.5" />,
                                tone: 'amber' as const,
                                onClick: () => handleTogglePagamentCompra(c)
                              }
                            ]
                          : [
                              {
                                key: 'edit',
                                label: 'Editar factura',
                                icon: <Pencil className="w-3.5 h-3.5" />,
                                onClick: () => openEditCompra(c)
                              }
                            ]),
                        {
                          key: 'delete',
                          label: 'Eliminar compra',
                          icon: <Trash2 className="w-3.5 h-3.5" />,
                          tone: 'danger',
                          dividerBefore: true,
                          onClick: () => handleDeleteCompra(c.id)
                        }
                      ]

                      return (
                        <tr key={c.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-2.5 px-2.5 font-bold text-slate-900">
                            <div className="max-w-[165px] truncate" title={c.proveidor_nom}>{c.proveidor_nom}</div>
                            <div className="text-[10px] text-slate-400 font-mono font-normal">{c.proveidor_nif || 'Sense NIF'}</div>
                          </td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            <div className="text-slate-800 font-mono font-bold">{c.num_factura_proveidor}</div>
                            <span className="inline-block mt-0.5 bg-slate-100 text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-full border border-slate-200">
                              {c.unitat_negoci_nom || 'General'}
                            </span>
                          </td>
                          <td className="py-2.5 px-2.5 text-slate-700 max-w-[230px]">
                            <div className="flex flex-wrap items-center gap-1 mb-0.5">
                              {c.article_nom && (
                                <span className="inline-block px-1.5 py-0.2 rounded bg-rose-50 text-rose-800 border border-rose-200 text-[10px] font-bold max-w-full truncate">
                                  {c.article_nom}
                                </span>
                              )}
                              {c.training_camp_titol && (
                                <span className="inline-block px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold max-w-full truncate">
                                  Projecte: {c.training_camp_titol}
                                </span>
                              )}
                            </div>
                            <div className="font-semibold text-slate-800 truncate" title={c.concepte}>{c.concepte}</div>
                            <div className="text-[10px] text-slate-400 truncate">
                              Em. {c.data_emissio} · Vc. {c.data_venciment}{c.entrenador_nom ? ` · ${c.entrenador_nom}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono whitespace-nowrap">
                            <div className="font-black text-slate-900">{c.total_pagar.toFixed(2)} €</div>
                            <div className="text-[10px] text-slate-400">
                              Base {c.base_imposable.toFixed(2)} € · IVA <span className="text-emerald-700">+{c.iva_import.toFixed(2)} €</span>
                            </div>
                            {c.irpf_import > 0 && (
                              <div className="text-[10px] text-rose-700 font-semibold">IRPF -{c.irpf_import.toFixed(2)} €</div>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            {isPagada ? (
                              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" /> Pagada
                              </span>
                            ) : (
                              <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                Pendent
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {c.fitxer_adjunt_path && (
                                <a
                                  href={c.fitxer_adjunt_path}
                                  target="_blank"
                                  rel="noreferrer"
                                  title="Veure document adjunt"
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </a>
                              )}
                              {!isPagada ? (
                                <button
                                  type="button"
                                  onClick={() => handleTogglePagamentCompra(c)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
                                  title="Marcar com a Pagada"
                                >
                                  ✓ Pagada
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openEditCompra(c)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors inline-flex items-center gap-1"
                                  title="Editar factura de compra"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Editar</span>
                                </button>
                              )}
                              <RowActionsMenu items={menuItems} ariaLabel={`Accions compra ${c.num_factura_proveidor}`} />
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      })()}

      {/* TAB 5: DESPESES OPERATIVES */}
      {activeTab === 'despeses' && (() => {
        const distinctBeneficiaris = Array.from(new Set(despeses.map(d => d.beneficiari_nom).filter(Boolean))).sort()
        const filteredDespeses = despeses.filter(d => {
          if (despesesFilter === 'pendent' && d.estat_pagament === 'pagada') return false
          if (despesesFilter === 'pagada' && d.estat_pagament !== 'pagada') return false
          if (despesesFilter === 'recurrent' && !d.es_recurrent) return false
          if (despesesDateFrom && d.data_devengo < despesesDateFrom) return false
          if (despesesDateTo && d.data_devengo > despesesDateTo) return false
          if (despesesBeneficiari && d.beneficiari_nom !== despesesBeneficiari) return false
          if (despesesCategoria && d.categoria !== despesesCategoria) return false
          if (despesesSearch.trim()) {
            const q = despesesSearch.toLowerCase().trim()
            const hay = `${d.beneficiari_nom || ''} ${d.categoria || ''} ${d.concepte || ''} ${d.notes || ''}`.toLowerCase()
            if (!hay.includes(q)) return false
          }
          return true
        })

        const sumDespesesTotal = filteredDespeses.reduce((acc, d) => acc + (d.import_total || 0), 0)
        const sumDespesesPendent = filteredDespeses.filter(d => d.estat_pagament !== 'pagada').reduce((acc, d) => acc + (d.import_total || 0), 0)

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-800">Despeses Operatives (Nòmines, SS, Banc, Impostos, Lloguer)</h2>
                <p className="text-xs text-slate-500 mt-0.5">Gestió de despeses fixes mensuals, plantilles recurrents i pagaments puntuals</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleGenerarRecurrentsMesDespeses}
                  title={`Generar totes les despeses fixes recurrents pel mes ${graellaMes}`}
                  className="btn-secondary text-xs py-2 px-3 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 flex items-center gap-1.5 font-bold"
                >
                  <Zap className="w-3.5 h-3.5 text-indigo-600" /> Generar Recurrents
                </button>
                <button
                  onClick={openCreateDespesa}
                  className="btn-primary text-xs py-2 px-3.5 bg-amber-600 hover:bg-amber-700 flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-4 h-4" /> Registrar Despesa
                </button>
              </div>
            </div>

            {/* Barra de Filtres Despeses */}
            <div className="glass-card p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex items-center gap-1.5 text-slate-700 font-bold">
                  <Filter className="w-3.5 h-3.5 text-amber-600" />
                  <span>Filtres de Despeses</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => applyQuickDatePreset('this_month', setDespesesDateFrom, setDespesesDateTo)} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">Mes actual</button>
                  <button type="button" onClick={() => applyQuickDatePreset('last_month', setDespesesDateFrom, setDespesesDateTo)} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">Mes passat</button>
                  <button type="button" onClick={() => applyQuickDatePreset('this_year', setDespesesDateFrom, setDespesesDateTo)} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">Any actual</button>
                  {(despesesDateFrom || despesesDateTo || despesesBeneficiari || despesesCategoria || despesesSearch || despesesFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setDespesesDateFrom('')
                        setDespesesDateTo('')
                        setDespesesBeneficiari('')
                        setDespesesCategoria('')
                        setDespesesSearch('')
                        setDespesesFilter('all')
                      }}
                      className="px-2 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px]"
                    >
                      ✕ Netejar filtres
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">Devengo des de</label>
                  <input type="date" value={despesesDateFrom} onChange={e => setDespesesDateFrom(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white" />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">Devengo fins a</label>
                  <input type="date" value={despesesDateTo} onChange={e => setDespesesDateTo(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white" />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">Beneficiari / Proveïdor</label>
                  <select value={despesesBeneficiari} onChange={e => setDespesesBeneficiari(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white">
                    <option value="">Tots els beneficiaris</option>
                    {distinctBeneficiaris.map(b => <option key={b} value={b}>{b}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">Categoria</label>
                  <select value={despesesCategoria} onChange={e => setDespesesCategoria(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white">
                    <option value="">Totes les categories</option>
                    <option value="nomina">Nòmina</option>
                    <option value="seguretat_social">Seguretat Social / Autònom</option>
                    <option value="banc">Comissió Bancària</option>
                    <option value="impostos">Impostos / Taxes</option>
                    <option value="dietes">Dietes / Desplaçaments</option>
                    <option value="altres">Altres despeses</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">Concepte / Descripció</label>
                  <div className="relative mt-0.5">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      value={despesesSearch}
                      onChange={e => setDespesesSearch(e.target.value)}
                      placeholder="Cerca concepte, notes..."
                      className="w-full pl-8 pr-2 py-1.5 border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                  {[
                    { id: 'all', label: `Totes (${despeses.length})` },
                    { id: 'recurrent', label: `🔄 Recurrents (${despeses.filter(d => d.es_recurrent).length})` },
                    { id: 'pendent', label: `Pendents (${despeses.filter(d => d.estat_pagament !== 'pagada').length})` },
                    { id: 'pagada', label: `Pagades (${despeses.filter(d => d.estat_pagament === 'pagada').length})` }
                  ].map(f => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setDespesesFilter(f.id as any)}
                      className={`px-2.5 py-1 rounded-md transition-all ${
                        despesesFilter === f.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-4 text-xs">
                  <div>
                    <span className="text-slate-400 font-semibold">Total filtrat: </span>
                    <span className="font-black text-slate-900">{sumDespesesTotal.toFixed(2)} €</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-semibold">Pendent pagar: </span>
                    <span className="font-black text-amber-700">{sumDespesesPendent.toFixed(2)} €</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="glass-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border-light text-slate-400 uppercase text-[10px] font-bold bg-slate-50/50">
                      <th className="py-2.5 px-2.5">Categoria</th>
                      <th className="py-2.5 px-2.5">Beneficiari</th>
                      <th className="py-2.5 px-2.5">Concepte</th>
                      <th className="py-2.5 px-2.5">Unitat de Negoci</th>
                      <th className="py-2.5 px-2.5 text-right">Import Total</th>
                      <th className="py-2.5 px-2.5">Data Devengo</th>
                      <th className="py-2.5 px-2.5">Estat</th>
                      <th className="py-2.5 px-2.5 text-right">Accions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-light font-medium">
                    {filteredDespeses.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-400">
                          No hi ha cap despesa per al filtre seleccionat.
                        </td>
                      </tr>
                    ) : filteredDespeses.map(d => {
                      const isPagada = d.estat_pagament === 'pagada'
                      const menuItems: RowActionItem[] = [
                        ...(isPagada
                          ? [
                              {
                                key: 'pendent',
                                label: 'Passar a pendent',
                                icon: <RotateCcw className="w-3.5 h-3.5" />,
                                tone: 'amber' as const,
                                onClick: () => handleTogglePagamentDespesa(d)
                              }
                            ]
                          : [
                              {
                                key: 'edit',
                                label: 'Editar despesa',
                                icon: <Pencil className="w-3.5 h-3.5" />,
                                onClick: () => openEditDespesa(d)
                              }
                            ]),
                        {
                          key: 'delete',
                          label: 'Eliminar despesa',
                          icon: <Trash2 className="w-3.5 h-3.5" />,
                          tone: 'danger',
                          dividerBefore: true,
                          onClick: () => handleDeleteDespesa(d.id)
                        }
                      ]

                      return (
                        <tr key={d.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-2.5 px-2.5">
                            <span className="bg-slate-100 text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-full capitalize">
                              {d.categoria.replace('_', ' ')}
                            </span>
                            <div className="mt-1">
                              {d.es_recurrent ? (
                                <span className="bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold px-1.5 py-0.5 rounded-full inline-block whitespace-nowrap">
                                  🔄 Dia {d.dia_mes_generacio || 1}
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400 font-semibold">Puntual</span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 font-bold text-slate-900 max-w-[150px] truncate" title={d.beneficiari_nom}>{d.beneficiari_nom}</td>
                          <td className="py-2.5 px-2.5 text-slate-700 max-w-[200px]">
                            <div className="truncate" title={d.concepte}>{d.concepte}</div>
                            {d.training_camp_titol && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold max-w-full truncate">
                                Projecte: {d.training_camp_titol}
                              </span>
                            )}
                            {d.entrenador_nom && <div className="text-[10px] text-indigo-600 font-semibold truncate">Coach: {d.entrenador_nom}</div>}
                          </td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            <span className="bg-slate-100 text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-full border border-slate-200">
                              {d.unitat_negoci_nom || 'General'}
                            </span>
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-black text-rose-700 whitespace-nowrap">{d.import_total.toFixed(2)} €</td>
                          <td className="py-2.5 px-2.5 text-slate-500 whitespace-nowrap">{d.data_devengo}</td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            {isPagada ? (
                              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" /> Pagada
                              </span>
                            ) : (
                              <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                Pendent
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {d.fitxer_adjunt_path && (
                                <a
                                  href={d.fitxer_adjunt_path}
                                  target="_blank"
                                  rel="noreferrer"
                                  title="Veure document adjunt"
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </a>
                              )}
                              {!isPagada ? (
                                <button
                                  type="button"
                                  onClick={() => handleTogglePagamentDespesa(d)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
                                  title="Marcar com a Pagada"
                                >
                                  ✓ Pagada
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openEditDespesa(d)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors inline-flex items-center gap-1"
                                  title="Editar despesa"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Editar</span>
                                </button>
                              )}
                              <RowActionsMenu items={menuItems} ariaLabel={`Accions despesa ${d.concepte}`} />
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      })()}

      {/* TAB 6: LIQUIDACIÓ PER ENTRENADOR */}
      {activeTab === 'liquidacio' && (
        <div className="space-y-5 animate-fade-in">
          <div className="glass-card p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${
                  liquidacioModeCalcul === 'base'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                }`}>
                  {liquidacioModeCalcul === 'base'
                    ? 'Imports sobre Base Imposable (Sense IVA)'
                    : 'Imports sobre Total Factura (IVA inclòs)'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Comissions calculades s/ Cobrat
                </span>
              </div>
              <h2 className="text-xl font-black text-slate-900 mt-1">Liquidació Mensual i Comissions per Entrenador</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Desglossament de vendes (venut, cobrat i pendent/impagat), menys compres/despeses i repartiment jeràrquic de comissions sobre el volum cobrat.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Toggle Amb IVA vs Sense IVA */}
              <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setLiquidacioModeCalcul('total')
                    loadLiquidacio(liquidacioMes, 'total')
                  }}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    liquidacioModeCalcul === 'total'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Total (Amb IVA)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLiquidacioModeCalcul('base')
                    loadLiquidacio(liquidacioMes, 'base')
                  }}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    liquidacioModeCalcul === 'base'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Base (Sense IVA)
                </button>
              </div>

              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-xs">
                <span className="font-bold text-slate-500">Mes-Any:</span>
                <input
                  type="month"
                  value={liquidacioMes}
                  onChange={e => {
                    setLiquidacioMes(e.target.value)
                    loadLiquidacio(e.target.value, liquidacioModeCalcul)
                  }}
                  className="bg-transparent font-bold text-slate-900 outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => loadLiquidacio(liquidacioMes, liquidacioModeCalcul)}
                disabled={liquidacioLoading}
                className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
                title="Refrescar liquidació"
              >
                <RefreshCw className={`w-4 h-4 ${liquidacioLoading ? 'animate-spin text-indigo-600' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => openCreateComissio()}
                className="px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white shadow-sm text-xs font-bold flex items-center gap-1.5"
                title="Afegir una regla de comissió entre entrenadors"
              >
                <Plus className="w-3.5 h-3.5" /> Nova Comissió
              </button>

              {liquidacioData && liquidacioData.files.some(r => r.entrenador_id !== '__none__' && r.entrenador_id !== '__estructura__' && !r.liquidada) && (
                <button
                  type="button"
                  onClick={() => {
                    const pendingRows = liquidacioData.files.filter(r => r.entrenador_id !== '__none__' && r.entrenador_id !== '__estructura__' && !r.liquidada)
                    const sumPending = pendingRows.reduce((acc, r) => acc + (r.liquidacio_final || 0), 0)
                    setTancarLiquidacioModal({
                      entrenadorId: 'all',
                      entrenadorNom: `Tots els entrenadors oberts (${pendingRows.length})`,
                      importFinal: sumPending,
                      dataLiquidacio: new Date().toISOString().split('T')[0],
                      notes: `Liquidació mensual ${liquidacioMes}`
                    })
                  }}
                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm text-xs font-bold flex items-center gap-1.5"
                  title="Marcar totes les liquidacions obertes d'aquest mes com a fetes i marcar factures cobrades com a liquidades"
                >
                  <Lock className="w-3.5 h-3.5" /> Marcar Mes Liquidat
                </button>
              )}

              <button
                type="button"
                onClick={() => downloadAuthenticatedCsv(`/finances/liquidacio-entrenadors/csv?mes=${liquidacioMes}&mode_calcul=${liquidacioModeCalcul}`, `liquidacio_entrenadors_${liquidacioMes}_${liquidacioModeCalcul}.csv`)}
                className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-indigo-700 shadow-sm text-xs font-bold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Exportar CSV
              </button>
            </div>
          </div>

          {liquidacioData && (liquidacioData.num_esborranys_mes || 0) > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Hi ha <strong>{liquidacioData.num_esborranys_mes} factures en esborrany (sense emetre)</strong> al mes {liquidacioMes}. Recorda emetre-les a Vendes perquè sumin a la liquidació.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setVendesStatusFilter('esborrany')
                  setSearchParams({ tab: 'vendes' })
                }}
                className="px-2.5 py-1 rounded-lg bg-amber-200 hover:bg-amber-300 text-amber-950 font-bold text-[11px]"
              >
                Veure Esborranys →
              </button>
            </div>
          )}

          {/* Panell de Jerarquia de Comissions Directament a Liquidació */}
          <div className="glass-card p-4 border border-purple-200/80 bg-purple-50/30">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                  <ArrowRightLeft className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-black text-purple-950 uppercase tracking-wide">
                    Jerarquia de Comissions entre Entrenadors ({comissionsEntrenadors.filter(r => r.actiu).length} regles actives)
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Les comissions s'apliquen sobre les factures <strong>cobrades</strong> (i es mostren com a previstes mentre estan pendents de cobrament).
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openCreateComissio()}
                  className="px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Afegir Regla
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchParams({ tab: 'config' })
                    setActiveConfigSubtab('comissions')
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-purple-50 text-purple-800 border border-purple-200 text-[11px] font-bold"
                >
                  Gestionar Taula Completa →
                </button>
              </div>
            </div>

            {comissionsEntrenadors.filter(r => r.actiu).length === 0 ? (
              <div className="mt-3 p-3 rounded-xl bg-white border border-dashed border-purple-300 text-xs text-purple-900 flex flex-wrap items-center justify-between gap-2">
                <span>
                  ⚠️ <strong>Encara no hi ha cap regla de comissió configurada.</strong> Fes clic a <strong>"+ Afegir Regla"</strong> per definir quin % paga cada entrenador als seus comissionistes (Creador, Primer Entrenador, etc.).
                </span>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {comissionsEntrenadors.filter(r => r.actiu).map(r => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => openEditComissio(r)}
                    title="Fes clic per editar aquesta regla de comissió"
                    className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-purple-50 border border-purple-200 shadow-sm text-[11px] flex items-center gap-1.5 transition-colors"
                  >
                    <span className="font-bold text-slate-900">{r.entrenador_origen_nom || 'Entrenador'}</span>
                    <span className="text-purple-600 font-black">→ {r.percentatge}%</span>
                    <span className="font-semibold text-purple-900">
                      {r.tipus_beneficiari === 'estructura' ? '🏛️ Estructura' : (r.entrenador_beneficiari_nom || 'Entrenador')}
                    </span>
                    {r.ambit !== 'tot_comissionable' && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                        {r.ambit === 'unitat_negoci' ? r.unitat_negoci_nom : r.article_nom}
                      </span>
                    )}
                    <Pencil className="w-3 h-3 text-slate-400 ml-0.5" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {liquidacioData && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="glass-card p-4 border-l-4 border-l-slate-700">
                <div className="text-[11px] font-bold uppercase text-slate-400">Total Venut ({liquidacioMes})</div>
                <div className="text-xl font-black text-slate-900 mt-1">{liquidacioData.total_venut.toFixed(2)} €</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {liquidacioModeCalcul === 'base' ? 'Base imposable emesa' : 'Factures emeses (IVA incl.)'}
                </div>
              </div>

              <div className="glass-card p-4 border-l-4 border-l-emerald-500">
                <div className="text-[11px] font-bold uppercase text-slate-400">Total Cobrat</div>
                <div className="text-xl font-black text-emerald-700 mt-1">{liquidacioData.total_cobrat.toFixed(2)} €</div>
                <div className="text-[11px] text-amber-700 font-semibold mt-0.5">
                  No cobrat: {liquidacioData.total_no_cobrat.toFixed(2)} € ({liquidacioData.total_impagat.toFixed(2)} € imp.)
                </div>
              </div>

              <div className="glass-card p-4 border-l-4 border-l-rose-500">
                <div className="text-[11px] font-bold uppercase text-slate-400">Comprat + Despeses</div>
                <div className="text-xl font-black text-rose-700 mt-1">{liquidacioData.total_comprat.toFixed(2)} €</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {liquidacioModeCalcul === 'base' ? 'Base compres + despeses' : 'Imputades al mes (IVA incl.)'}
                </div>
              </div>

              <div className="glass-card p-4 border-l-4 border-l-purple-500">
                <div className="text-[11px] font-bold uppercase text-slate-400">Comissions s/ Cobrat</div>
                <div className="text-xl font-black text-purple-800 mt-1">{(liquidacioData.total_comissions || 0).toFixed(2)} €</div>
                <div className="text-[11px] text-purple-600 font-semibold mt-0.5">
                  Previst s/ venut: {(liquidacioData.total_comissions_previstes || 0).toFixed(2)} €
                </div>
              </div>

              <div className={`glass-card p-4 border-l-4 ${(liquidacioData.liquidacio_final_global ?? liquidacioData.liquidacio_sobre_cobrat) >= 0 ? 'border-l-indigo-600' : 'border-l-rose-600'}`}>
                <div className="text-[11px] font-bold uppercase text-slate-400">Liquidació Final Global</div>
                <div className={`text-xl font-black mt-1 ${(liquidacioData.liquidacio_final_global ?? liquidacioData.liquidacio_sobre_cobrat) >= 0 ? 'text-indigo-900' : 'text-rose-600'}`}>
                  {(liquidacioData.liquidacio_final_global ?? liquidacioData.liquidacio_sobre_cobrat).toFixed(2)} €
                </div>
                <div className="text-[11px] font-bold text-slate-500 mt-0.5">
                  Operatiu pre-com.: {liquidacioData.liquidacio_sobre_cobrat.toFixed(2)} €
                </div>
              </div>
            </div>
          )}

          <div className="glass-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[1160px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-border text-slate-500 uppercase text-[10px] font-bold">
                    <th className="py-3 px-4">Entrenador / Destí</th>
                    <th className="py-3 px-3 text-right">Venut</th>
                    <th className="py-3 px-3 text-right">Cobrat</th>
                    <th className="py-3 px-3 text-right">Pendent / Impagat</th>
                    <th className="py-3 px-3 text-right">Comprat + Desp.</th>
                    <th className="py-3 px-3 text-right">Net s/ Cobrat</th>
                    <th className="py-3 px-3 text-right text-rose-700">(-) Com. Cedida</th>
                    <th className="py-3 px-3 text-right text-emerald-700">(+) Com. Rebuda</th>
                    <th className="py-3 px-3 text-right bg-indigo-50/70 text-indigo-950">Liquidació Final</th>
                    <th className="py-3 px-4 text-right">Estat Liquidació</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-medium">
                  {liquidacioLoading ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-slate-400">
                        <RefreshCw className="w-6 h-6 animate-spin mx-auto text-indigo-600 mb-2" />
                        Calculant liquidació i comissions del mes {liquidacioMes}...
                      </td>
                    </tr>
                  ) : !liquidacioData || liquidacioData.files.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-slate-400">
                        No hi ha dades per al mes seleccionat.
                      </td>
                    </tr>
                  ) : liquidacioData.files.map(row => {
                    const isExpanded = !!expandedLiquidacioCoach[row.entrenador_id]
                    const comCedida = row.comissio_cedida || 0
                    const comRebuda = row.comissio_rebuda || 0
                    const comCedidaPrev = row.comissio_cedida_prevista || 0
                    const comRebudaPrev = row.comissio_rebuda_prevista || 0
                    const hasCedidaRule = (row.detall_comissions || []).some(d => d.direccio === 'cedida')
                    const hasRebudaRule = (row.detall_comissions || []).some(d => d.direccio === 'rebuda')
                    const liqFinal = row.liquidacio_final !== undefined ? row.liquidacio_final : row.net_sobre_cobrat
                    const numComissions = row.detall_comissions?.length || 0
                    const isRealCoach = row.entrenador_id !== '__none__' && row.entrenador_id !== '__estructura__'
                    return (
                      <React.Fragment key={row.entrenador_id}>
                        <tr
                          onClick={() => setExpandedLiquidacioCoach(prev => ({ ...prev, [row.entrenador_id]: !prev[row.entrenador_id] }))}
                          className={`cursor-pointer hover:bg-slate-50/80 transition-colors ${
                            row.liquidada
                              ? 'bg-emerald-50/20'
                              : row.entrenador_id === '__estructura__'
                              ? 'bg-purple-50/30'
                              : row.entrenador_id === '__none__'
                              ? 'bg-slate-50/40'
                              : ''
                          }`}
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              {isExpanded ? <ChevronDown className="w-4 h-4 text-indigo-600 shrink-0" /> : <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />}
                              <div>
                                <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                                  <span>{row.entrenador_nom}</span>
                                  {numComissions > 0 && (
                                    <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-purple-100 text-purple-800">
                                      {numComissions} regles com.
                                    </span>
                                  )}
                                  {(row.num_esborranys || 0) > 0 && (
                                    <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                      ⚠️ {row.num_esborranys} esborrany(s) ({(row.import_esborranys || 0).toFixed(2)} €)
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {row.num_factures_venda} vendes ({row.num_factures_liquidades || 0} liq.) · {row.num_compres_despeses} compres/despeses
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono font-bold text-slate-900">{row.venut.toFixed(2)} €</td>
                          <td className="py-3.5 px-3 text-right font-mono font-bold text-emerald-700">{row.cobrat.toFixed(2)} €</td>
                          <td className="py-3.5 px-3 text-right font-mono">
                            <div className="text-amber-700 font-semibold">{row.pendent.toFixed(2)} €</div>
                            {row.impagat > 0 && (
                              <div className="text-[10px] text-rose-700 font-bold">Imp: {row.impagat.toFixed(2)} €</div>
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono text-rose-700 font-bold">
                            {row.comprat > 0 ? `-${row.comprat.toFixed(2)} €` : '0.00 €'}
                          </td>
                          <td className={`py-3.5 px-3 text-right font-mono font-bold ${row.net_sobre_cobrat >= 0 ? 'text-slate-800' : 'text-rose-600'}`}>
                            {row.net_sobre_cobrat.toFixed(2)} €
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono">
                            {comCedida > 0 ? (
                              <div className="font-bold text-rose-700">-{comCedida.toFixed(2)} €</div>
                            ) : hasCedidaRule ? (
                              <div className="font-semibold text-slate-500">0.00 €</div>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                            {!row.liquidada && comCedidaPrev > comCedida + 0.009 && (
                              <div className="text-[10px] text-amber-700 font-semibold" title="Comissió prevista quan es cobrin les factures pendents">
                                Prev: -{comCedidaPrev.toFixed(2)} €
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono">
                            {comRebuda > 0 ? (
                              <div className="font-bold text-emerald-700">+{comRebuda.toFixed(2)} €</div>
                            ) : hasRebudaRule ? (
                              <div className="font-semibold text-slate-500">0.00 €</div>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                            {!row.liquidada && comRebudaPrev > comRebuda + 0.009 && (
                              <div className="text-[10px] text-amber-700 font-semibold" title="Comissió prevista quan es cobrin les factures pendents">
                                Prev: +{comRebudaPrev.toFixed(2)} €
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-right bg-indigo-50/40">
                            <span className={`font-mono font-black text-sm px-2.5 py-1 rounded-lg ${
                              liqFinal >= 0 ? 'bg-indigo-100 text-indigo-950' : 'bg-rose-100 text-rose-900'
                            }`}>
                              {liqFinal.toFixed(2)} €
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right" onClick={e => e.stopPropagation()}>
                            {!isRealCoach ? (
                              <span className="text-[10px] text-slate-400">Estructura</span>
                            ) : row.liquidada ? (
                              <div className="inline-flex flex-col items-end gap-1">
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 inline-flex items-center gap-1">
                                  <Lock className="w-2.5 h-2.5" /> Feta ({row.data_liquidacio})
                                </span>
                                {row.liquidacio_id && (
                                  <button
                                    type="button"
                                    onClick={() => handleReobrirLiquidacio(row.liquidacio_id!, row.entrenador_nom, liquidacioMes)}
                                    className="text-[10px] font-bold text-slate-500 hover:text-rose-700 inline-flex items-center gap-0.5"
                                    title="Reobrir liquidació i desmarcar factures"
                                  >
                                    <RotateCcw className="w-2.5 h-2.5" /> Reobrir
                                  </button>
                                )}
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setTancarLiquidacioModal({
                                  entrenadorId: row.entrenador_id,
                                  entrenadorNom: row.entrenador_nom,
                                  importFinal: liqFinal,
                                  dataLiquidacio: new Date().toISOString().split('T')[0],
                                  notes: ''
                                })}
                                className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
                              >
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Marcar Feta
                              </button>
                            )}
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-slate-50/70">
                            <td colSpan={10} className="p-4 space-y-3">
                              {/* 1. Taula agrupada per Article */}
                              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                                  <h4 className="font-bold text-xs text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                                    <Package className="w-3.5 h-3.5 text-indigo-600" />
                                    Agrupació per Article i Categoria ({row.entrenador_nom})
                                  </h4>
                                  <span className="text-[11px] text-slate-400 font-medium">
                                    {row.per_article?.length || 0} grups d'article
                                  </span>
                                </div>

                                {!row.per_article || row.per_article.length === 0 ? (
                                  <p className="text-xs text-slate-400 italic p-4 text-center">Cap article facturat ni compra/despesa directa aquest mes.</p>
                                ) : (
                                  <table className="w-full text-left text-[11px]">
                                    <thead>
                                      <tr className="border-b border-slate-100 text-slate-400 uppercase text-[10px] font-bold">
                                        <th className="py-2 px-4">Article / Concepte Agrupat</th>
                                        <th className="py-2 px-3 text-center">Tipus</th>
                                        <th className="py-2 px-3 text-center">Comissiona</th>
                                        <th className="py-2 px-3 text-center">Docs</th>
                                        <th className="py-2 px-3 text-right">Venut</th>
                                        <th className="py-2 px-3 text-right">Cobrat</th>
                                        <th className="py-2 px-3 text-right">Pendent</th>
                                        <th className="py-2 px-3 text-right">Impagat</th>
                                        <th className="py-2 px-3 text-right">Comprat</th>
                                        <th className="py-2 px-4 text-right text-indigo-900">Net s/ Cobrat</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 font-medium">
                                      {row.per_article.map(ag => (
                                        <tr key={ag.key} className="hover:bg-slate-50/60">
                                          <td className="py-2.5 px-4 font-bold text-slate-800">{ag.article_nom}</td>
                                          <td className="py-2.5 px-3 text-center">
                                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                                              ag.tipus === 'projecte'
                                                ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                                                : ag.tipus === 'venda'
                                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                : ag.tipus === 'compra'
                                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                                            }`}>
                                              {ag.tipus}
                                            </span>
                                          </td>
                                          <td className="py-2.5 px-3 text-center">
                                            {ag.tipus === 'projecte' ? (
                                              <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap" title="Liquidat segons els % configurats al Training Camp (sense comissions extra)">
                                                Repartiment %
                                              </span>
                                            ) : ag.tipus === 'venda' ? (
                                              ag.comissionable ? (
                                                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                                  ⚡ Sí
                                                </span>
                                              ) : (
                                                <span className="text-[10px] text-slate-400">No</span>
                                              )
                                            ) : (
                                              <span className="text-[10px] text-slate-300">—</span>
                                            )}
                                          </td>
                                          <td className="py-2.5 px-3 text-center font-mono text-slate-500">{ag.num_moviments}</td>
                                          <td className="py-2.5 px-3 text-right font-mono text-slate-900">{ag.venut > 0 ? `${ag.venut.toFixed(2)} €` : '—'}</td>
                                          <td className="py-2.5 px-3 text-right font-mono text-emerald-700 font-bold">{ag.cobrat > 0 ? `${ag.cobrat.toFixed(2)} €` : '—'}</td>
                                          <td className="py-2.5 px-3 text-right font-mono text-amber-700">{ag.pendent > 0 ? `${ag.pendent.toFixed(2)} €` : '—'}</td>
                                          <td className="py-2.5 px-3 text-right font-mono text-rose-700">{ag.impagat > 0 ? `${ag.impagat.toFixed(2)} €` : '—'}</td>
                                          <td className="py-2.5 px-3 text-right font-mono text-rose-700">{ag.comprat > 0 ? `-${ag.comprat.toFixed(2)} €` : '—'}</td>
                                          <td className={`py-2.5 px-4 text-right font-mono font-black ${ag.net_sobre_cobrat >= 0 ? 'text-indigo-900' : 'text-rose-700'}`}>
                                            {ag.net_sobre_cobrat.toFixed(2)} €
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                )}
                              </div>

                              {/* 2. Desglossament de Comissions Cedides i Rebudes (sempre visible en expandir) */}
                              <div className="bg-white rounded-xl border border-purple-200 overflow-hidden">
                                <div className="px-4 py-2.5 bg-purple-50/70 border-b border-purple-200 flex flex-wrap items-center justify-between gap-2">
                                  <h4 className="font-bold text-xs text-purple-950 uppercase tracking-wider flex items-center gap-1.5">
                                    <ArrowRightLeft className="w-3.5 h-3.5 text-purple-700" />
                                    Comissions d'Entrenadors sobre Volum Cobrat ({row.entrenador_nom})
                                  </h4>
                                  <div className="flex items-center gap-3 text-[11px] font-mono font-bold">
                                    <span className="text-rose-700">Cedida: -{comCedida.toFixed(2)} €</span>
                                    <span className="text-emerald-700">Rebuda: +{comRebuda.toFixed(2)} €</span>
                                    <span className="text-indigo-950 bg-white px-2 py-0.5 rounded border border-purple-200">
                                      Liquidació Final: {liqFinal.toFixed(2)} €
                                    </span>
                                    {row.entrenador_id !== '__none__' && row.entrenador_id !== '__estructura__' && (
                                      <button
                                        type="button"
                                        onClick={e => {
                                          e.stopPropagation()
                                          openCreateComissio(row.entrenador_id)
                                        }}
                                        className="font-sans px-2 py-0.5 rounded bg-purple-600 hover:bg-purple-700 text-white text-[10px] font-bold flex items-center gap-1"
                                      >
                                        <Plus className="w-3 h-3" /> Afegir Comissionista
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {!row.detall_comissions || row.detall_comissions.length === 0 ? (
                                  <div className="p-4 text-center text-xs text-slate-500">
                                    Cap regla de comissió activa vinculada a <strong>{row.entrenador_nom}</strong> per al mes {liquidacioMes}.
                                  </div>
                                ) : (
                                  <table className="w-full text-left text-[11px]">
                                    <thead>
                                      <tr className="border-b border-purple-100 text-slate-400 uppercase text-[10px] font-bold">
                                        <th className="py-2 px-4">Direcció & Contrapart</th>
                                        <th className="py-2 px-3">Àmbit Aplicat</th>
                                        <th className="py-2 px-3 text-right">% Com.</th>
                                        <th className="py-2 px-3 text-right">Cobrat Base / Total</th>
                                        <th className="py-2 px-3 text-right">Com. s/ Base</th>
                                        <th className="py-2 px-3 text-right">Com. s/ Total</th>
                                        <th className="py-2 px-3 text-right text-amber-800">Previst s/ Venut</th>
                                        <th className="py-2 px-4 text-right text-purple-950">Aplicat (s/ Cobrat)</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-purple-50 font-medium">
                                      {row.detall_comissions.map((dc, idx) => (
                                        <tr key={`${dc.regla_id}-${dc.direccio}-${idx}`} className="hover:bg-purple-50/30">
                                          <td className="py-2.5 px-4">
                                            <div className="flex items-center gap-2">
                                              {dc.direccio === 'cedida' ? (
                                                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-rose-50 text-rose-700 border border-rose-200">
                                                  📤 Cedeix a
                                                </span>
                                              ) : (
                                                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                  📥 Rep de
                                                </span>
                                              )}
                                              <span className="font-bold text-slate-900">{dc.contrapart_nom}</span>
                                            </div>
                                          </td>
                                          <td className="py-2.5 px-3 text-slate-600">{dc.ambit_descripcio}</td>
                                          <td className="py-2.5 px-3 text-right font-mono font-bold text-purple-800">{dc.percentatge.toFixed(2)} %</td>
                                          <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                                            <div>{dc.volum_cobrat_base.toFixed(2)} € <span className="text-slate-400">/</span> {dc.volum_cobrat_total.toFixed(2)} €</div>
                                            {dc.volum_venut_total > dc.volum_cobrat_total + 0.009 && (
                                              <div className="text-[10px] text-amber-700">Venut: {dc.volum_venut_total.toFixed(2)} €</div>
                                            )}
                                          </td>
                                          <td className={`py-2.5 px-3 text-right font-mono ${liquidacioModeCalcul === 'base' || dc.base_calcul_regla === 'base' ? 'font-bold text-amber-800' : 'text-slate-500'}`}>
                                            {dc.import_sobre_base.toFixed(2)} €
                                          </td>
                                          <td className={`py-2.5 px-3 text-right font-mono ${liquidacioModeCalcul === 'total' || dc.base_calcul_regla === 'total' ? 'font-bold text-indigo-800' : 'text-slate-500'}`}>
                                            {dc.import_sobre_total.toFixed(2)} €
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-mono text-amber-800 font-semibold">
                                            {dc.direccio === 'cedida' ? `-${(dc.import_previst_venut || 0).toFixed(2)} €` : `+${(dc.import_previst_venut || 0).toFixed(2)} €`}
                                          </td>
                                          <td className={`py-2.5 px-4 text-right font-mono font-black ${
                                            dc.import_aplicat === 0
                                              ? 'text-slate-500'
                                              : dc.direccio === 'cedida'
                                              ? 'text-rose-700'
                                              : 'text-emerald-700'
                                          }`}>
                                            {dc.import_aplicat === 0
                                              ? '0.00 €'
                                              : dc.direccio === 'cedida'
                                              ? `-${dc.import_aplicat.toFixed(2)} €`
                                              : `+${dc.import_aplicat.toFixed(2)} €`}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Històric / Taula de Liquidacions Fetes (fin_liquidacions_entrenador) */}
          <div className="glass-card overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-border flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-emerald-600" />
                  Registre de Liquidacions Fetes ({liquidacioData?.liquidacions_tancades?.length || 0})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Històric immutable de liquidacions d'entrenadors marcades com a fetes (amb factures bloquejades com a liquidades).
                </p>
              </div>
            </div>

            {!liquidacioData?.liquidacions_tancades || liquidacioData.liquidacions_tancades.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Encara no s'ha registrat cap liquidació com a feta. Fes clic a <strong>"Marcar Feta"</strong> a qualsevol entrenador o a <strong>"Marcar Mes Liquidat"</strong>.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[900px]">
                  <thead className="bg-slate-50/60 border-b border-slate-100 text-slate-400 uppercase text-[10px] font-bold">
                    <tr>
                      <th className="py-2.5 px-4">Mes</th>
                      <th className="py-2.5 px-3">Entrenador</th>
                      <th className="py-2.5 px-3">Data Tancament</th>
                      <th className="py-2.5 px-3 text-center">Fact. Liq.</th>
                      <th className="py-2.5 px-3 text-right">Cobrat</th>
                      <th className="py-2.5 px-3 text-right">Comprat</th>
                      <th className="py-2.5 px-3 text-right">Com. Cedida / Rebuda</th>
                      <th className="py-2.5 px-3 text-right">Liquidació Final</th>
                      <th className="py-2.5 px-3">Notes</th>
                      <th className="py-2.5 px-4 text-right">Acció</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {liquidacioData.liquidacions_tancades.map(lt => (
                      <tr key={lt.id} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-4 font-mono font-bold text-indigo-800">{lt.mes}</td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">{lt.entrenador_nom}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">{lt.data_liquidacio}</td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-600">{lt.num_factures_liquidades}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-emerald-700 font-bold">{lt.cobrat.toFixed(2)} €</td>
                        <td className="py-2.5 px-3 text-right font-mono text-rose-700">{lt.comprat > 0 ? `-${lt.comprat.toFixed(2)} €` : '0.00 €'}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-[11px]">
                          <span className="text-rose-700">-{lt.comissio_cedida.toFixed(2)} €</span>
                          <span className="text-slate-400"> / </span>
                          <span className="text-emerald-700">+{lt.comissio_rebuda.toFixed(2)} €</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-black text-indigo-950">{lt.liquidacio_final.toFixed(2)} €</td>
                        <td className="py-2.5 px-3 text-slate-500 truncate max-w-[180px]">{lt.notes || '—'}</td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleReobrirLiquidacio(lt.id, lt.entrenador_nom, lt.mes)}
                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" /> Reobrir
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 8: CONFIGURACIÓ & MESTRES */}
      {activeTab === 'config' && (
        <div className="space-y-6">
          {/* Subpestanyes de Configuració */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-bold border-b border-border">
            {[
              { id: 'empresa', label: 'Empresa & Emissor', icon: Building2 },
              { id: 'unitats', label: 'Unitats de Negoci', icon: Briefcase },
              { id: 'articles', label: 'Catàleg d\'Articles', icon: Package },
              { id: 'comissions', label: 'Comissions d\'Entrenadors', icon: ArrowRightLeft, badge: comissionsEntrenadors.filter(c => c.actiu).length },
              { id: 'series', label: 'Sèries & Comptadors', icon: Hash },
              { id: 'impostos', label: 'Tipus d\'IVA & Retencions', icon: Percent },
              { id: 'clients', label: 'Xivato NIF (Atletes)', icon: Users, badge: clients.filter(c => !c.nif_cif || c.nif_cif.trim() === '').length },
              { id: 'proveidors', label: 'Proveïdors', icon: Tag },
            ].map(tab => {
              const Icon = tab.icon
              const isSelected = activeConfigSubtab === tab.id
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveConfigSubtab(tab.id as any)}
                  className={`px-3 py-2 rounded-xl flex items-center gap-2 whitespace-nowrap transition-colors ${
                    isSelected ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {tab.badge && tab.badge > 0 ? (
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                      isSelected ? 'bg-amber-200 text-amber-900' : 'bg-amber-500 text-white'
                    }`}>
                      {tab.badge}
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>

          {/* SUBTAB 1: EMPRESA */}
          {activeConfigSubtab === 'empresa' && config && (
            <div className="glass-card p-6 space-y-5">
              <div className="flex items-center justify-between border-b pb-3">
                <div>
                  <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                    <Building2 className="w-5 h-5 text-emerald-600" /> Dades Fiscals de l'Emissor (1 Sol CIF/NIF)
                  </h3>
                  <p className="text-xs text-slate-500">Aquestes dades s'imprimeixen a les capçaleres de totes les factures emeses legalment.</p>
                </div>
                <button
                  onClick={async () => {
                    await updateFinConfiguracio(config)
                    showNotify('success', 'Configuració fiscal guardada!')
                  }}
                  className="btn-primary text-xs py-2 px-4 bg-emerald-600 hover:bg-emerald-700 shadow-sm"
                >
                  Guardar Canvis
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="font-bold text-slate-700">Raó Social *</label>
                  <input
                    type="text"
                    value={config.rao_social}
                    onChange={e => setConfig({ ...config, rao_social: e.target.value })}
                    className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Nom Comercial</label>
                  <input
                    type="text"
                    value={config.nom_comercial}
                    onChange={e => setConfig({ ...config, nom_comercial: e.target.value })}
                    className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">CIF / NIF *</label>
                  <input
                    type="text"
                    value={config.nif_cif}
                    onChange={e => setConfig({ ...config, nif_cif: e.target.value })}
                    className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white uppercase font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Adreça Fiscal</label>
                  <input
                    type="text"
                    value={config.adreca}
                    onChange={e => setConfig({ ...config, adreca: e.target.value })}
                    className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Població / Província</label>
                  <input
                    type="text"
                    value={config.poblacio}
                    onChange={e => setConfig({ ...config, poblacio: e.target.value })}
                    className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Codi Postal</label>
                  <input
                    type="text"
                    value={config.cp}
                    onChange={e => setConfig({ ...config, cp: e.target.value })}
                    className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Email d'Administració</label>
                  <input
                    type="email"
                    value={config.email_administracio}
                    onChange={e => setConfig({ ...config, email_administracio: e.target.value })}
                    className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Telèfon de Contacte</label>
                  <input
                    type="text"
                    value={config.telefon}
                    onChange={e => setConfig({ ...config, telefon: e.target.value })}
                    className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">IBAN Principal de Cobrament</label>
                  <input
                    type="text"
                    value={config.iban_principal}
                    onChange={e => setConfig({ ...config, iban_principal: e.target.value })}
                    className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white font-mono"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="font-bold text-slate-700">Peu Legal de Factura (LSSI / RGPD / Veri*factu)</label>
                  <textarea
                    rows={2}
                    value={config.peu_legal}
                    onChange={e => setConfig({ ...config, peu_legal: e.target.value })}
                    className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white text-xs"
                    placeholder="Inscrita al Registre Mercantil..."
                  />
                </div>
              </div>

              {/* Cicle de Cobrament i Automatització d'Avisos (Dia Límit & Dia Límit + 1) */}
              <div className="mt-4 pt-5 border-t border-slate-200 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                      <Bell className="w-4 h-4 text-amber-600" /> Dia Límit de Pagament i Automatització d'Emails
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      El sistema revisa cada dia a les <strong>09:00h</strong> les factures emeses amb venciment complert que Administració encara no hagi conciliat.
                    </p>
                  </div>

                  <label className="flex items-center gap-2.5 bg-slate-50 border border-slate-200 px-3.5 py-2 rounded-xl cursor-pointer text-xs font-bold text-slate-800">
                    <input
                      type="checkbox"
                      checked={!!config.avisos_impagament_actius}
                      onChange={e => setConfig({ ...config, avisos_impagament_actius: e.target.checked })}
                      className="w-4 h-4 text-emerald-600 rounded"
                    />
                    <span>Enviament automàtic actiu</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <label className="font-bold text-slate-800 block">Dia Límit de Pagament Mensual (1 - 27)</label>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-slate-500 font-semibold">Dia</span>
                      <input
                        type="number"
                        min={1}
                        max={27}
                        value={config.dia_limit_pagament || 5}
                        onChange={e => {
                          const v = Math.max(1, Math.min(27, parseInt(e.target.value) || 5))
                          setConfig({ ...config, dia_limit_pagament: v })
                        }}
                        className="w-20 p-2 border border-slate-300 rounded-xl bg-white text-center font-black text-base text-emerald-700"
                      />
                      <span className="text-slate-500">de cada mes</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-2">
                      També s'utilitza com a venciment per defecte en emetre les quotes de la graella mensual.
                    </p>
                  </div>

                  <div className="bg-amber-50/60 p-4 rounded-xl border border-amber-200 flex flex-col justify-between">
                    <div>
                      <div className="font-bold text-amber-900">1️⃣ Dia {config.dia_limit_pagament || 5} del mes (09:00h) → Entrenadors</div>
                      <p className="text-[11px] text-amber-800 mt-1">
                        Envia un resum informatiu a cada entrenador amb els seus atletes que Administració encara no ha marcat com a conciliats.
                      </p>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEmailPreview('entrenadors', 'CAT')}
                        className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 rounded-lg font-bold text-[11px] flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" /> Previsualitzar Email
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDialog({
                            isOpen: true,
                            title: 'Enviar Resum Informatiu als Entrenadors',
                            message: 'Vols executar ara mateix l\'enviament del resum d\'atletes pendents de conciliar a cada entrenador?',
                            confirmText: 'Enviar a Entrenadors',
                            variant: 'info',
                            onConfirm: async () => {
                              try {
                                const res = await executarAvisosCobrament('entrenadors')
                                showNotify('success', `S'han enviat ${res.enviats} correus de resum als entrenadors!`)
                              } catch (err: any) {
                                showNotify('error', err.response?.data?.error || 'Error enviant avisos als entrenadors')
                              } finally {
                                setConfirmDialog(null)
                              }
                            }
                          })
                        }}
                        className="px-3 py-1.5 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg font-bold text-[11px] flex items-center gap-1.5"
                      >
                        <Send className="w-3 h-3" /> Enviar ara
                      </button>
                    </div>
                  </div>

                  <div className="bg-emerald-50/60 p-4 rounded-xl border border-emerald-200 flex flex-col justify-between">
                    <div>
                      <div className="font-bold text-emerald-900">2️⃣ Dia {(config.dia_limit_pagament || 5) + 1} del mes (09:00h) → Atletes</div>
                      <p className="text-[11px] text-emerald-800 mt-1">
                        Envia un email súper amable i empàtic (CAT/ESP/ENG) només als atletes que l'endemà encara continuïn amb import pendent.
                      </p>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEmailPreview('atletes', 'CAT')}
                        className="px-3 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-950 border border-emerald-300 rounded-lg font-bold text-[11px] flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" /> Previsualitzar Email
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDialog({
                            isOpen: true,
                            title: 'Enviar Recordatori Amable als Atletes Pendents',
                            message: 'Vols enviar ara el correu amable de recordatori als atletes amb factures vençudes pendents de pagar?',
                            confirmText: 'Enviar Recordatoris Polite',
                            variant: 'warning',
                            onConfirm: async () => {
                              try {
                                const res = await executarAvisosCobrament('atletes')
                                showNotify('success', `S'han enviat ${res.enviats} recordatoris amables als atletes!`)
                              } catch (err: any) {
                                showNotify('error', err.response?.data?.error || 'Error enviant recordatoris als atletes')
                              } finally {
                                setConfirmDialog(null)
                              }
                            }
                          })
                        }}
                        className="px-3 py-1.5 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-lg font-bold text-[11px] flex items-center gap-1.5"
                      >
                        <Send className="w-3 h-3" /> Enviar ara
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SUBTAB 2: UNITATS DE NEGOCI */}
          {activeConfigSubtab === 'unitats' && (
            <div className="glass-card p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b">
                <div>
                  <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                    <Briefcase className="w-5 h-5 text-emerald-600" /> Unitats de Negoci Analítiques
                  </h3>
                  <p className="text-xs text-slate-500">Centres de cost i línies d'activitat per a totalitzacions i P&L (Ex: Entrenaments, Training Camps, etc.).</p>
                </div>
                <button
                  onClick={openCreateUnitat}
                  className="btn-primary text-xs py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Nova Unitat
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b">
                    <tr>
                      <th className="p-3">Codi</th>
                      <th className="p-3">Nom de la Unitat</th>
                      <th className="p-3">Descripció</th>
                      <th className="p-3">Sèrie Defecte</th>
                      <th className="p-3 text-center">Comissiona</th>
                      <th className="p-3 text-center">Estat</th>
                      <th className="p-3 text-right">Accions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {unitats.map(u => (
                      <tr key={u.id} className="hover:bg-slate-50/50">
                        <td className="p-3 font-mono font-bold text-emerald-700">{u.codi}</td>
                        <td className="p-3 font-bold text-slate-900">{u.nom}</td>
                        <td className="p-3 text-slate-600">{u.descripcio || '—'}</td>
                        <td className="p-3 font-mono text-slate-500">{u.serie_codi || 'Per defecte'}</td>
                        <td className="p-3 text-center">
                          {u.comissionable ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">⚡ Sí</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">No</span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          {u.activa ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">Activa</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">Inactiva</span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <button
                            onClick={() => openEditUnitat(u)}
                            className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors inline-flex items-center gap-1 font-bold text-[11px]"
                            title="Editar unitat"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Editar</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUBTAB 3: SÈRIES & COMPTADORS */}
          {activeConfigSubtab === 'series' && (
            <div className="glass-card p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b">
                <div>
                  <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                    <Hash className="w-5 h-5 text-emerald-600" /> Sèries de Facturació, Any Fiscal & Comptadors
                  </h3>
                  <p className="text-xs text-slate-500">Numeració correlativa legal per a factures ordinàries i rectificatives (abonaments).</p>
                </div>
                <button
                  onClick={openCreateSerie}
                  className="btn-primary text-xs py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Nova Sèrie
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b">
                    <tr>
                      <th className="p-3">Codi Sèrie</th>
                      <th className="p-3">Descripció</th>
                      <th className="p-3">Tipus</th>
                      <th className="p-3">Exercici / Any</th>
                      <th className="p-3">Prefix</th>
                      <th className="p-3 text-right">Últim Número emès</th>
                      <th className="p-3 text-center">Estat</th>
                      <th className="p-3 text-right">Accions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {series.map(s => (
                      <tr key={s.id} className="hover:bg-slate-50/50">
                        <td className="p-3 font-mono font-bold text-emerald-700">{s.codi}</td>
                        <td className="p-3 font-semibold text-slate-900">{s.descripcio}</td>
                        <td className="p-3">
                          {s.tipus === 'rectificativa' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">Rectificativa (Abonament)</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">Ordinària</span>
                          )}
                        </td>
                        <td className="p-3 font-mono text-slate-600">{s.any_fiscal}</td>
                        <td className="p-3 font-mono text-slate-600">{s.prefix}</td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900">{s.ultim_numero}</td>
                        <td className="p-3 text-center">
                          {s.activa ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">Activa</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">Inactiva</span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <button
                            onClick={() => openEditSerie(s)}
                            className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors inline-flex items-center gap-1 font-bold text-[11px]"
                            title="Editar sèrie i comptadors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Editar</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUBTAB 4: TIPUS D'IVA & IMPOSTOS */}
          {activeConfigSubtab === 'impostos' && (
            <div className="glass-card p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b">
                <div>
                  <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                    <Percent className="w-5 h-5 text-emerald-600" /> Catàleg de Tipus d'IVA & Retencions IRPF
                  </h3>
                  <p className="text-xs text-slate-500">Configuració dinàmica dels percentatges tributaris aplicables a vendes, compres i articles (gens de hardcoded).</p>
                </div>
                <button
                  onClick={openCreateImpost}
                  className="btn-primary text-xs py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Nou Tipus d'Impost
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b">
                    <tr>
                      <th className="p-3">Nom</th>
                      <th className="p-3">Tipus Tributari</th>
                      <th className="p-3 text-right">Percentatge (%)</th>
                      <th className="p-3">Exempció</th>
                      <th className="p-3 text-center">Per Defecte</th>
                      <th className="p-3 text-center">Estat</th>
                      <th className="p-3 text-right">Accions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {impostos.map(imp => (
                      <tr key={imp.id} className="hover:bg-slate-50/50">
                        <td className="p-3 font-bold text-slate-900">{imp.nom}</td>
                        <td className="p-3 capitalize">
                          {imp.tipus === 'iva' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800 uppercase">IVA</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 uppercase">IRPF</span>
                          )}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900">{imp.percentatge.toFixed(2)} %</td>
                        <td className="p-3 text-slate-500 font-mono text-[11px]">{imp.causa_exempcio || '—'}</td>
                        <td className="p-3 text-center">
                          {imp.per_defecte && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-100 text-brand-800">Per Defecte</span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          {imp.actiu ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">Actiu</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">Inactiu</span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => openEditImpost(imp)}
                              className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors inline-flex items-center gap-1 font-bold text-[11px]"
                              title="Editar impost"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Editar</span>
                            </button>
                            <button
                              onClick={() => handleDeleteImpost(imp.id, imp.nom)}
                              className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                              title="Eliminar aquest tipus tributari"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUBTAB 5: CATÀLEG D'ARTICLES */}
          {activeConfigSubtab === 'articles' && (
            <div className="glass-card p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b">
                  <div>
                    <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                      <Package className="w-5 h-5 text-emerald-600" /> Catàleg d'Articles & Serveis Facturables
                    </h3>
                    <p className="text-xs text-slate-500">Defineix el <strong>Preu Final (IVA inclòs)</strong> i el sistema calcula automàticament la Base Imposable i la Quota d'IVA.</p>
                  </div>
                  <button
                    onClick={openCreateArticle}
                    className="btn-primary text-xs py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Nou Article
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b">
                      <tr>
                        <th className="p-3">Codi</th>
                        <th className="p-3">Nom de l'Article</th>
                        <th className="p-3">Tipus</th>
                        <th className="p-3">Categoria</th>
                        <th className="p-3">Unitat Negoci</th>
                        <th className="p-3 text-center">Comissiona</th>
                        <th className="p-3 text-right">Preu Final (IVA incl.)</th>
                        <th className="p-3 text-right">Base Imposable</th>
                        <th className="p-3 text-right">Quota IVA</th>
                        <th className="p-3 text-center">Estat</th>
                        <th className="p-3 text-right">Accions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {articles.map(art => {
                        const pvp = art.preu_final || Number((art.preu_base * (1 + art.iva_percentatge / 100)).toFixed(2))
                        const { base, iva } = calcReverseVat(pvp, art.iva_percentatge)
                        return (
                          <tr key={art.id} className="hover:bg-slate-50/50">
                            <td className="p-3 font-mono font-bold text-slate-600">{art.codi || '—'}</td>
                            <td className="p-3 font-bold text-slate-900">{art.nom}</td>
                            <td className="p-3">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                art.tipus === 'compra'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : art.tipus === 'ambdos'
                                  ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              }`}>
                                {art.tipus === 'compra' ? 'Compra' : art.tipus === 'ambdos' ? 'Venda/Compra' : 'Venda'}
                              </span>
                            </td>
                            <td className="p-3">
                              {art.es_recurrent ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  🔄 Quota ({art.periodicitat_mesos === 1 ? 'Mensual' : art.periodicitat_mesos === 3 ? 'Trimestral' : art.periodicitat_mesos === 6 ? 'Semestral' : 'Anual'})
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 capitalize">
                                  {art.categoria.replace('_', ' ')}
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-slate-600">{art.unitat_negoci_nom || '—'}</td>
                            <td className="p-3 text-center">
                              {art.comissionable ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">⚡ Sí</span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">No</span>
                              )}
                            </td>
                            <td className="p-3 text-right font-mono font-black text-emerald-700 text-sm">{pvp.toFixed(2)} €</td>
                            <td className="p-3 text-right font-mono text-slate-700">{base.toFixed(2)} €</td>
                            <td className="p-3 text-right font-mono text-slate-500">{iva.toFixed(2)} € ({art.iva_percentatge}%)</td>
                            <td className="p-3 text-center">
                              {art.actiu ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">Actiu</span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">Inactiu</span>
                              )}
                            </td>
                            <td className="p-3 text-right">
                              <button
                                onClick={() => openEditArticle(art)}
                                className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors inline-flex items-center gap-1 font-bold text-[11px]"
                                title="Editar article"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Editar</span>
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
            </div>
          )}

          {/* SUBTAB 5B: COMISSIONS D'ENTRENADORS */}
          {activeConfigSubtab === 'comissions' && (() => {
            const byCoach = new Map<string, { origenId: string; origenNom: string; rules: FinEntrenadorComissio[] }>()
            entrenadorsList.forEach(en => {
              byCoach.set(en.id, { origenId: en.id, origenNom: en.nom, rules: [] })
            })
            comissionsEntrenadors.forEach(rule => {
              const existing = byCoach.get(rule.entrenador_origen_id)
              if (existing) {
                existing.rules.push(rule)
              } else {
                byCoach.set(rule.entrenador_origen_id, {
                  origenId: rule.entrenador_origen_id,
                  origenNom: rule.entrenador_origen_nom || 'Entrenador',
                  rules: [rule]
                })
              }
            })
            const coachGroups = Array.from(byCoach.values())

            return (
              <div className="glass-card p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b">
                  <div>
                    <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                      <ArrowRightLeft className="w-5 h-5 text-purple-600" /> Jerarquia i Regles de Comissió entre Entrenadors
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Defineix <strong>0, 1 o N comissionistes</strong> per cada entrenador sobre el volum <strong>cobrat</strong> d'articles/UNEs comissionables, amb vigència per mesos perquè l'històric mai s'alteri.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCreateComissio()}
                    className="btn-primary text-xs py-2 px-3.5 bg-purple-600 hover:bg-purple-700 flex items-center gap-1.5 shrink-0"
                  >
                    <Plus className="w-4 h-4" /> Nova Regla de Comissió
                  </button>
                </div>

                {/* Resum ràpid d'articles/UNEs comissionables */}
                <div className="p-3.5 rounded-xl bg-purple-50/60 border border-purple-200 text-xs text-purple-950 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-bold">⚡ Què entra a la borsa comissionable?</span>{' '}
                    <span>
                      Només les factures <strong>cobrades</strong> (totalment o en la part cobrada dels pagos parcials) l'article o unitat de negoci de les quals estigui marcat amb <strong>Comissiona = Sí</strong> ({articles.filter(a => a.comissionable && a.actiu).length} articles actius marcats).
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveConfigSubtab('articles')}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-purple-100 text-purple-800 border border-purple-200 font-bold text-[11px]"
                  >
                    Revisar Articles →
                  </button>
                </div>

                {coachGroups.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    No hi ha entrenadors registrats al sistema.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {coachGroups.map(group => {
                      const activePctSum = group.rules
                        .filter(r => r.actiu && r.ambit === 'tot_comissionable')
                        .reduce((acc, r) => acc + (r.percentatge || 0), 0)

                      return (
                        <div key={group.origenId} className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-800 font-black text-xs flex items-center justify-center">
                                {group.origenNom.slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <div className="font-bold text-xs text-slate-900">{group.origenNom}</div>
                                <div className="text-[11px] text-slate-500">
                                  {group.rules.length === 0
                                    ? 'Cap comissió cedida (0% — p. ex. Creador / Cap jerarquia)'
                                    : `${group.rules.filter(r => r.actiu).length} regles actives${activePctSum > 0 ? ` · Cedeix ${activePctSum.toFixed(2)}% general` : ''}`}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => openCreateComissio(group.origenId)}
                              className="px-2.5 py-1 rounded-lg bg-white hover:bg-purple-50 text-purple-700 border border-purple-200 font-bold text-[11px] flex items-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" /> Afegir Comissionista
                            </button>
                          </div>

                          {group.rules.length > 0 && (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50/40 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-100">
                                  <tr>
                                    <th className="py-2 px-4">Beneficiari (Qui rep)</th>
                                    <th className="py-2 px-3 text-right">% Comissió</th>
                                    <th className="py-2 px-3">Base d'Impostos</th>
                                    <th className="py-2 px-3">Àmbit Aplicació</th>
                                    <th className="py-2 px-3">Vigència (Mesos)</th>
                                    <th className="py-2 px-3 text-center">Estat</th>
                                    <th className="py-2 px-4 text-right">Accions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {group.rules.map(r => (
                                    <tr key={r.id} className="hover:bg-slate-50/60">
                                      <td className="py-2.5 px-4">
                                        {r.tipus_beneficiari === 'estructura' ? (
                                          <span className="font-bold text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg text-[11px]">
                                            🏛️ Estructura / Empresa
                                          </span>
                                        ) : (
                                          <span className="font-bold text-slate-900">
                                            🎯 {r.entrenador_beneficiari_nom || 'Entrenador'}
                                          </span>
                                        )}
                                        {r.notes && <div className="text-[10px] text-slate-400 mt-0.5">{r.notes}</div>}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono font-black text-purple-700 text-sm">
                                        {r.percentatge.toFixed(2)} %
                                      </td>
                                      <td className="py-2.5 px-3">
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                                          {r.base_calcul === 'total'
                                            ? 'Sempre Total (amb IVA)'
                                            : r.base_calcul === 'base'
                                            ? 'Sempre Base (sense IVA)'
                                            : 'Ambdues (segons vista)'}
                                        </span>
                                      </td>
                                      <td className="py-2.5 px-3 text-slate-700 font-medium">
                                        {r.ambit === 'unitat_negoci'
                                          ? `UNE: ${r.unitat_negoci_nom || 'Unitat'}`
                                          : r.ambit === 'article'
                                          ? `Article: ${r.article_nom || 'Article'}`
                                          : 'Tot el comissionable'}
                                      </td>
                                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                                        {r.mes_inici} → {r.mes_fi || 'Actualitat'}
                                      </td>
                                      <td className="py-2.5 px-3 text-center">
                                        {r.actiu ? (
                                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">Activa</span>
                                        ) : (
                                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">Inactiva</span>
                                        )}
                                      </td>
                                      <td className="py-2.5 px-4 text-right">
                                        <div className="flex items-center justify-end gap-1">
                                          <button
                                            type="button"
                                            onClick={() => openEditComissio(r)}
                                            className="p-1.5 rounded-lg text-purple-700 hover:bg-purple-50 font-bold text-[11px] inline-flex items-center gap-1"
                                          >
                                            <Pencil className="w-3.5 h-3.5" /> Editar
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteComissio(r)}
                                            className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                                            title="Eliminar regla"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })()}

          {/* SUBTAB 6: XIVATO D'ATLETES & CONTROL DE NIF */}
          {activeConfigSubtab === 'clients' && (() => {
            const senseNifList = clients.filter(c => !c.nif_cif || c.nif_cif.trim() === '')
            const ambNifList = clients.filter(c => c.nif_cif && c.nif_cif.trim() !== '')
            const displayedClients = filterOnlySenseNif ? senseNifList : clients

            return (
              <div className="glass-card p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b gap-3">
                  <div>
                    <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                      <Users className="w-5 h-5 text-emerald-600" /> Estat Fiscal dels Atletes (Control de NIF)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Cada atleta és responsable de mantenir les seves dades fiscals des del seu perfil o la seva fitxa. Aquí pots auditar quins atletes estan pendents d'introduir el NIF.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={async () => {
                        const res = await syncAtletesToClients()
                        showNotify('success', `S'han sincronitzat ${res.imported_count} atletes!`)
                        const cl = await listFinClients()
                        setClients(cl)
                      }}
                      className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl border border-slate-300 flex items-center gap-1.5 transition-colors"
                      title="Sincronitzar atletes amb el registre fiscal"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Sincronitzar Atletes
                    </button>
                    <button
                      onClick={openCreateClient}
                      className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs rounded-xl border border-emerald-200 flex items-center gap-1.5 transition-colors"
                      title="Afegir client manual o patrocinador extern"
                    >
                      <Plus className="w-3.5 h-3.5" /> Client Extern
                    </button>
                  </div>
                </div>

                {/* KPI Cards & Filtre Ràpid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div 
                    onClick={() => setFilterOnlySenseNif(false)}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                      !filterOnlySenseNif 
                        ? 'bg-slate-900 text-white shadow-md border-slate-900' 
                        : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wider opacity-70">Total Atletes Registrats</div>
                    <div className="text-xl font-black mt-0.5">{clients.length}</div>
                    <div className="text-[10px] mt-0.5 opacity-80">Veure tots els atletes</div>
                  </div>

                  <div 
                    onClick={() => setFilterOnlySenseNif(true)}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                      filterOnlySenseNif 
                        ? 'bg-amber-600 text-white shadow-md border-amber-600' 
                        : 'bg-amber-50 hover:bg-amber-100/80 border-amber-200 text-amber-950'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="text-[11px] font-bold uppercase tracking-wider">⚠️ Pendents de NIF (Xivato)</div>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                        filterOnlySenseNif ? 'bg-white text-amber-900' : 'bg-amber-200 text-amber-900'
                      }`}>
                        {senseNifList.length}
                      </span>
                    </div>
                    <div className="text-xl font-black mt-0.5">{senseNifList.length} atletes</div>
                    <div className="text-[10px] mt-0.5 opacity-90">
                      {filterOnlySenseNif ? '✓ Filtrant només pendents' : 'Fes clic per filtrar només aquests'}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">✓ Amb NIF Informat</div>
                    <div className="text-xl font-black mt-0.5 text-emerald-900">{ambNifList.length} atletes</div>
                    <div className="text-[10px] mt-0.5 text-emerald-700">A punt per emetre factura</div>
                  </div>
                </div>

                {/* Avís si hi ha atletes pendents */}
                {senseNifList.length > 0 && !filterOnlySenseNif && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between text-xs text-amber-900">
                    <div className="flex items-center gap-2">
                      <span className="text-base">⚠️</span>
                      <span>
                        Hi ha <strong>{senseNifList.length} atletes</strong> sense NIF entrat. Quan s'emetin factures per aquests atletes, no tindran identificador fiscal legal.
                      </span>
                    </div>
                    <button
                      onClick={() => setFilterOnlySenseNif(true)}
                      className="px-2.5 py-1 bg-amber-200 hover:bg-amber-300 font-bold text-[11px] rounded-lg transition-colors whitespace-nowrap"
                    >
                      Veure qui són ({senseNifList.length})
                    </button>
                  </div>
                )}

                {/* Taula d'Auditoria */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b">
                      <tr>
                        <th className="p-3">Atleta / Nom Fiscal</th>
                        <th className="p-3">NIF / CIF</th>
                        <th className="p-3">Email & Telèfon</th>
                        <th className="p-3">Adreça & Població</th>
                        <th className="p-3 text-center">Estat Fiscal</th>
                        <th className="p-3 text-right">Accions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {displayedClients.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-8 text-center text-text-muted">
                            {filterOnlySenseNif ? '🎉 Cap atleta pendent de NIF! Tots tenen el NIF degudament informat.' : 'No s\'ha trobat cap atleta.'}
                          </td>
                        </tr>
                      ) : (
                        displayedClients.map(c => {
                          const hasNif = c.nif_cif && c.nif_cif.trim() !== ''

                          return (
                            <tr key={c.id} className={`hover:bg-slate-50/50 transition-colors ${!hasNif ? 'bg-amber-50/30' : ''}`}>
                              <td className="p-3">
                                <div className="font-bold text-slate-900">{c.nom_fiscal}</div>
                                {c.usuari_nom && c.usuari_nom !== c.nom_fiscal && (
                                  <div className="text-[10px] text-slate-400">Usuari: {c.usuari_nom}</div>
                                )}
                              </td>
                              <td className="p-3">
                                {hasNif ? (
                                  <span className="font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                    {c.nif_cif}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                    ⚠️ Pendent de NIF
                                  </span>
                                )}
                              </td>
                              <td className="p-3 text-slate-600">
                                <div>{c.email || '—'}</div>
                                {c.telefon && <div className="text-[10px] text-slate-400">{c.telefon}</div>}
                              </td>
                              <td className="p-3 text-slate-600">
                                {c.adreca ? (
                                  <span>{c.adreca}{c.poblacio ? `, ${c.poblacio}` : ''}{c.cp ? ` (${c.cp})` : ''}</span>
                                ) : (
                                  <span className="text-slate-400 italic">Sense adreça fiscal</span>
                                )}
                              </td>
                              <td className="p-3 text-center">
                                {hasNif ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                    ✓ Complet
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                                    Incomplet
                                  </span>
                                )}
                              </td>
                              <td className="p-3 text-right">
                                <button
                                  onClick={() => openEditClient(c)}
                                  className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors inline-flex items-center gap-1 font-bold text-[11px]"
                                  title="Editar dades fiscals de l'atleta"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>Editar</span>
                                </button>
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })()}

          {/* SUBTAB 7: PROVEÏDORS */}
          {activeConfigSubtab === 'proveidors' && (
            <div className="glass-card p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b">
                <div>
                  <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                    <Tag className="w-5 h-5 text-emerald-600" /> Proveïdors Fiscals de Compra
                  </h3>
                  <p className="text-xs text-slate-500">Mestres de proveïdors per a despeses i factures de compra rebudes.</p>
                </div>
                <button
                  onClick={openCreateProveidor}
                  className="btn-primary text-xs py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Nou Proveïdor
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b">
                    <tr>
                      <th className="p-3">Nom Fiscal</th>
                      <th className="p-3">NIF / CIF</th>
                      <th className="p-3">IBAN</th>
                      <th className="p-3">Email</th>
                      <th className="p-3">IVA Defecte</th>
                      <th className="p-3 text-center">Estat</th>
                      <th className="p-3 text-right">Accions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {proveidors.map(pr => (
                      <tr key={pr.id} className="hover:bg-slate-50/50">
                        <td className="p-3 font-bold text-slate-900">{pr.nom_fiscal}</td>
                        <td className="p-3 font-mono text-slate-700">{pr.nif_cif || '—'}</td>
                        <td className="p-3 font-mono text-[11px] text-slate-500">{pr.iban || '—'}</td>
                        <td className="p-3 text-slate-500">{pr.email || '—'}</td>
                        <td className="p-3 font-mono font-bold text-slate-700">{pr.iva_defecte}%</td>
                        <td className="p-3 text-center">
                          {pr.actiu ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">Actiu</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">Inactiu</span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <button
                            onClick={() => openEditProveidor(pr)}
                            className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors inline-flex items-center gap-1 font-bold text-[11px]"
                            title="Editar proveïdor"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Editar</span>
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
      )}

      {/* MODAL CREAR FACTURA VENDA */}
      {showFacturaModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-lg text-slate-900">Nova Venda / Factura</h3>
              <button onClick={() => setShowFacturaModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={handleCreateFactura} className="space-y-4 text-xs">
              <div>
                <label className="font-bold text-slate-700">Client / Atleta *</label>
                <select
                  value={newFactura.client_id}
                  onChange={e => setNewFactura({ ...newFactura, client_id: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                  required
                >
                  {clients.map(c => <option key={c.id} value={c.id}>{c.nom_fiscal} ({c.nif_cif || 'Sense NIF'})</option>)}
                </select>
              </div>

              <div>
                <label className="font-bold text-emerald-800">Article del Catàleg (Obligatori) *</label>
                <select
                  value={newFactura.article_id}
                  onChange={e => handleSelectFacturaArticle(e.target.value)}
                  className="w-full mt-1 p-2 border border-emerald-300 bg-emerald-50/40 rounded-xl font-bold text-slate-900"
                  required
                >
                  <option value="">-- Selecciona un article --</option>
                  {articles.filter(a => a.actiu && a.tipus !== 'compra').map(a => {
                    const pvp = a.preu_final || Number((a.preu_base * (1 + a.iva_percentatge / 100)).toFixed(2))
                    return (
                      <option key={a.id} value={a.id}>
                        {a.nom} — {pvp.toFixed(2)} € (IVA incl.)
                      </option>
                    )
                  })}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Unitat de Negoci *</label>
                  <select
                    value={newFactura.unitat_negoci_id}
                    onChange={e => setNewFactura({ ...newFactura, unitat_negoci_id: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                    required
                  >
                    {unitats.map(u => <option key={u.id} value={u.id}>{u.nom}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Entrenador (autodetectat si buit)</label>
                  <select
                    value={newFactura.entrenador_id}
                    disabled={!!newFactura.training_camp_id}
                    onChange={e => setNewFactura({ ...newFactura, entrenador_id: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="">{newFactura.training_camp_id ? 'Regit pels % del Projecte' : 'Automàtic segons atleta'}</option>
                    {entrenadorsList.map(en => <option key={en.id} value={en.id}>{en.nom}</option>)}
                  </select>
                </div>
              </div>

              {campsList.length > 0 && (
                <div>
                  <label className="font-bold text-indigo-800">Projecte / Training Camp (opcional)</label>
                  <select
                    value={newFactura.training_camp_id}
                    onChange={e => {
                      const cid = e.target.value
                      const cp = campsList.find(item => item.id === cid)
                      if (cp) {
                        const matchedArt = cp.article_id ? articles.find(a => a.id === cp.article_id) : undefined
                        if (matchedArt) {
                          const pvp = matchedArt.preu_final || Number((matchedArt.preu_base * (1 + matchedArt.iva_percentatge / 100)).toFixed(2))
                          const { base } = calcReverseVat(pvp, matchedArt.iva_percentatge, matchedArt.irpf_percentatge || 0)
                          setNewFactura(prev => ({
                            ...prev,
                            training_camp_id: cid,
                            entrenador_id: '',
                            article_id: matchedArt.id,
                            unitat_negoci_id: matchedArt.unitat_negoci_id || cp.unitat_negoci_id || prev.unitat_negoci_id,
                            concepte: matchedArt.nom,
                            total_pvp: pvp,
                            base_imposable: base,
                            iva_percentatge: matchedArt.iva_percentatge
                          }))
                          return
                        }
                        setNewFactura(prev => ({
                          ...prev,
                          training_camp_id: cid,
                          entrenador_id: '',
                          unitat_negoci_id: cp.unitat_negoci_id || prev.unitat_negoci_id
                        }))
                      } else {
                        setNewFactura(prev => ({ ...prev, training_camp_id: '' }))
                      }
                    }}
                    className="w-full mt-1 p-2 border border-indigo-200 bg-indigo-50/40 rounded-xl font-bold text-indigo-950"
                  >
                    <option value="">Venda normal (sense projecte Training Camp)</option>
                    {campsList.map(cp => (
                      <option key={cp.id} value={cp.id}>{cp.titol} ({cp.data_inici})</option>
                    ))}
                  </select>
                  {newFactura.training_camp_id && (
                    <p className="text-[10px] text-indigo-700 font-semibold mt-1">
                      Els imports d'aquesta factura es repartiran a la liquidació segons els % d'entrenadors configurats al Training Camp.
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="font-bold text-slate-700">Concepte Principal *</label>
                <input
                  type="text"
                  value={newFactura.concepte}
                  onChange={e => setNewFactura({ ...newFactura, concepte: e.target.value })}
                  placeholder="Ex: Training Camp Pirineus 2027"
                  className="w-full mt-1 p-2 border rounded-xl"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-slate-700">Descripció / Detall addicional</label>
                <input
                  type="text"
                  value={newFactura.descripcio_detall}
                  onChange={e => setNewFactura({ ...newFactura, descripcio_detall: e.target.value })}
                  placeholder="Ex: Estada, entrenaments guiats i allotjament..."
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-emerald-800">Preu Final IVA incl. (€) *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newFactura.total_pvp}
                    onChange={e => {
                      const pvp = parseFloat(e.target.value) || 0
                      const { base } = calcReverseVat(pvp, newFactura.iva_percentatge, newFactura.irpf_percentatge)
                      setNewFactura({ ...newFactura, total_pvp: pvp, base_imposable: base })
                    }}
                    className="w-full mt-1 p-2 border border-emerald-300 bg-emerald-50/40 rounded-xl font-black font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">% IVA</label>
                  <input
                    type="number"
                    value={newFactura.iva_percentatge}
                    onChange={e => {
                      const iva = parseFloat(e.target.value) || 0
                      const { base } = calcReverseVat(newFactura.total_pvp, iva, newFactura.irpf_percentatge)
                      setNewFactura({ ...newFactura, iva_percentatge: iva, base_imposable: base })
                    }}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">% IRPF (si s'aplica)</label>
                  <input
                    type="number"
                    value={newFactura.irpf_percentatge}
                    onChange={e => setNewFactura({ ...newFactura, irpf_percentatge: parseFloat(e.target.value) || 0 })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
              </div>

              {(() => {
                const { base, iva, irpf, total } = calcReverseVat(newFactura.total_pvp, newFactura.iva_percentatge, newFactura.irpf_percentatge)
                return (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-[11px] font-mono">
                    <span>Base: <strong>{base.toFixed(2)} €</strong></span>
                    <span>Quota IVA: <strong>+{iva.toFixed(2)} €</strong></span>
                    {irpf > 0 && <span className="text-rose-700">IRPF: <strong>-{irpf.toFixed(2)} €</strong></span>}
                    <span className="text-emerald-800 font-black">Total: {total.toFixed(2)} €</span>
                  </div>
                )
              })()}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Data d'Emissió</label>
                  <input
                    type="date"
                    value={newFactura.data_emissio}
                    onChange={e => setNewFactura({ ...newFactura, data_emissio: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Data de Venciment</label>
                  <input
                    type="date"
                    value={newFactura.data_venciment}
                    onChange={e => setNewFactura({ ...newFactura, data_venciment: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                    required
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-2 cursor-pointer font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={newFactura.emetre_directe}
                  onChange={e => setNewFactura({ ...newFactura, emetre_directe: e.target.checked })}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Emetre directament (assignar número de sèrie i bloquejar edició)</span>
              </label>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowFacturaModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  Cancel·lar
                </button>
                <button
                  type="submit"
                  className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700"
                >
                  Guardar Factura
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL ABONAMENT / RECTIFICATIVA */}
      {showAbonamentModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-lg text-slate-900">Emetre Factura Rectificativa (Abonament)</h3>
            <p className="text-xs text-slate-500">
              Es generarà una factura rectificativa en la sèrie R amb imports negatius vinculada a la factura original.
            </p>
            <div>
              <label className="text-xs font-bold text-slate-700">Motiu de la rectificació (obligatori)</label>
              <textarea
                value={abonamentMotiu}
                onChange={e => setAbonamentMotiu(e.target.value)}
                className="w-full mt-1 p-2 border rounded-xl text-xs"
                rows={3}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowAbonamentModal(null)}
                className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl text-xs"
              >
                Cancel·lar
              </button>
              <button
                onClick={handleCrearAbonament}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs"
              >
                Emetre Abonament
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR COMPRA */}
      {showCompraModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-lg text-slate-900">
                {editingCompraId ? 'Editar Factura de Compra' : 'Registrar Factura de Compra'}
              </h3>
              <button onClick={() => setShowCompraModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={handleSaveCompra} className="space-y-4 text-xs">
              <div>
                <label className="font-bold text-slate-700">Proveïdor *</label>
                <select
                  value={newCompra.proveidor_id}
                  onChange={e => setNewCompra({ ...newCompra, proveidor_id: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                  required
                >
                  {proveidors.map(p => <option key={p.id} value={p.id}>{p.nom_fiscal} ({p.nif_cif})</option>)}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Núm. Factura Proveïdor *</label>
                  <input
                    type="text"
                    value={newCompra.num_factura_proveidor}
                    onChange={e => setNewCompra({ ...newCompra, num_factura_proveidor: e.target.value })}
                    placeholder="Ex: FRA-2026-089"
                    className="w-full mt-1 p-2 border rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Estat de Pagament</label>
                  <select
                    value={newCompra.estat_pagament}
                    onChange={e => setNewCompra({ ...newCompra, estat_pagament: e.target.value as any })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold"
                  >
                    <option value="pendent">Pendent</option>
                    <option value="pagada">Pagada</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Article de Compra (Opcional)</label>
                <select
                  value={newCompra.article_id}
                  onChange={e => handleSelectCompraArticle(e.target.value)}
                  className="w-full mt-1 p-2 border rounded-xl"
                >
                  <option value="">Sense article de catàleg vinculat</option>
                  {articles.filter(a => a.tipus === 'compra' || a.tipus === 'ambdos').map(a => {
                    const pvp = a.preu_final || Number((a.preu_base * (1 + a.iva_percentatge / 100)).toFixed(2))
                    return (
                      <option key={a.id} value={a.id}>{a.nom} ({pvp.toFixed(2)} € IVA incl.)</option>
                    )
                  })}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700">Concepte *</label>
                <input
                  type="text"
                  value={newCompra.concepte}
                  onChange={e => setNewCompra({ ...newCompra, concepte: e.target.value })}
                  placeholder="Ex: Factura Entrenador Març"
                  className="w-full mt-1 p-2 border rounded-xl"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Unitat de Negoci (Centre de Cost)</label>
                  <select
                    value={newCompra.unitat_negoci_id}
                    onChange={e => setNewCompra({ ...newCompra, unitat_negoci_id: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  >
                    <option value="">Sense assignar / General</option>
                    {unitats.map(u => (
                      <option key={u.id} value={u.id}>{u.nom} ({u.codi})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Entrenador Vinculat (Opcional)</label>
                  <select
                    value={newCompra.entrenador_id}
                    disabled={!!newCompra.training_camp_id}
                    onChange={e => setNewCompra({ ...newCompra, entrenador_id: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="">{newCompra.training_camp_id ? 'Regit pels % del Projecte' : 'Sense entrenador vinculat'}</option>
                    {entrenadorsList.map(en => (
                      <option key={en.id} value={en.id}>{en.nom}</option>
                    ))}
                  </select>
                </div>
              </div>

              {campsList.length > 0 && (
                <div>
                  <label className="font-bold text-indigo-800">Projecte / Training Camp (opcional)</label>
                  <select
                    value={newCompra.training_camp_id}
                    onChange={e => {
                      const cid = e.target.value
                      const cp = campsList.find(item => item.id === cid)
                      setNewCompra(prev => ({
                        ...prev,
                        training_camp_id: cid,
                        entrenador_id: cid ? '' : prev.entrenador_id,
                        unitat_negoci_id: cp?.unitat_negoci_id || prev.unitat_negoci_id
                      }))
                    }}
                    className="w-full mt-1 p-2 border border-indigo-200 bg-indigo-50/40 rounded-xl font-bold text-indigo-950"
                  >
                    <option value="">Compra general (sense projecte Training Camp)</option>
                    {campsList.map(cp => (
                      <option key={cp.id} value={cp.id}>{cp.titol} ({cp.data_inici})</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-rose-800">Import amb IVA (€) *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newCompra.preu_amb_iva}
                    onChange={e => {
                      const pvp = parseFloat(e.target.value) || 0
                      const { base } = calcReverseVat(pvp, newCompra.iva_percentatge, newCompra.irpf_percentatge)
                      setNewCompra({ ...newCompra, preu_amb_iva: pvp, base_imposable: base })
                    }}
                    className="w-full mt-1 p-2 border border-rose-300 bg-rose-50/40 rounded-xl font-black font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">% IVA Suportat</label>
                  <input
                    type="number"
                    value={newCompra.iva_percentatge}
                    onChange={e => {
                      const iva = parseFloat(e.target.value) || 0
                      const { base } = calcReverseVat(newCompra.preu_amb_iva, iva, newCompra.irpf_percentatge)
                      setNewCompra({ ...newCompra, iva_percentatge: iva, base_imposable: base })
                    }}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">% Retenció IRPF</label>
                  <input
                    type="number"
                    value={newCompra.irpf_percentatge}
                    onChange={e => setNewCompra({ ...newCompra, irpf_percentatge: parseFloat(e.target.value) || 0 })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
              </div>

              {(() => {
                const { base, iva, irpf, total } = calcReverseVat(newCompra.preu_amb_iva, newCompra.iva_percentatge, newCompra.irpf_percentatge)
                return (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-[11px] font-mono">
                    <span>Base: <strong>{base.toFixed(2)} €</strong></span>
                    <span>Quota IVA: <strong>+{iva.toFixed(2)} €</strong></span>
                    {irpf > 0 && <span className="text-rose-700">IRPF: <strong>-{irpf.toFixed(2)} €</strong></span>}
                    <span className="text-slate-900 font-black">Líquid a Pagar: {total.toFixed(2)} €</span>
                  </div>
                )
              })()}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Data d'Emissió</label>
                  <input
                    type="date"
                    value={newCompra.data_emissio}
                    onChange={e => setNewCompra({ ...newCompra, data_emissio: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Data de Venciment</label>
                  <input
                    type="date"
                    value={newCompra.data_venciment}
                    onChange={e => setNewCompra({ ...newCompra, data_venciment: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Adjuntar PDF o Imatge de la Factura</label>
                <input
                  type="file"
                  onChange={e => handleFileUpload(e, 'compra')}
                  className="w-full mt-1 text-xs"
                />
                {uploadingFile && <div className="text-[11px] text-amber-600 font-semibold mt-1">Pujant fitxer...</div>}
                {newCompra.fitxer_adjunt_path && (
                  <div className="text-[11px] text-emerald-700 font-semibold mt-1 flex items-center gap-1">
                    ✓ Fitxer adjuntat correctament
                  </div>
                )}
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCompraModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  Cancel·lar
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-rose-600 hover:bg-rose-700">
                  {editingCompraId ? 'Actualitzar Compra' : 'Guardar Compra'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR DESPESA */}
      {showDespesaModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-lg text-slate-900">
                {editingDespesaId ? 'Editar Despesa Operativa' : 'Registrar Despesa Operativa'}
              </h3>
              <button onClick={() => setShowDespesaModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={handleSaveDespesa} className="space-y-4 text-xs">
              {/* Selector Tipus de Despesa: Puntual vs Recurrent */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                <label className="font-bold text-slate-700 block">Periodicitat de la Despesa</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewDespesa({ ...newDespesa, es_recurrent: false })}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      !newDespesa.es_recurrent
                        ? 'bg-white border-amber-500 shadow-sm text-slate-900 font-bold'
                        : 'bg-transparent border-slate-200 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <span className="w-2 h-2 rounded-full bg-slate-400" />
                      Despesa Puntual
                    </div>
                    <p className="text-[10px] text-slate-400 font-normal mt-0.5">Pagament únic (dietes, material, taxa...)</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewDespesa({ ...newDespesa, es_recurrent: true })}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      newDespesa.es_recurrent
                        ? 'bg-indigo-50 border-indigo-500 shadow-sm text-indigo-950 font-bold'
                        : 'bg-transparent border-slate-200 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-600">
                      <RefreshCw className="w-3 h-3" />
                      Recurrent Mensual
                    </div>
                    <p className="text-[10px] text-indigo-400 font-normal mt-0.5">Nòmina, autònom, lloguer, software fix...</p>
                  </button>
                </div>

                {newDespesa.es_recurrent && (
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs animate-fade-in">
                    <span className="text-slate-600 font-medium">Dia del mes per generar la despesa:</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-slate-700">Dia</span>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={newDespesa.dia_mes_generacio}
                        onChange={e => setNewDespesa({ ...newDespesa, dia_mes_generacio: parseInt(e.target.value) || 1 })}
                        className="w-16 p-1 border rounded-lg text-center font-bold text-indigo-700"
                        required
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Categoria *</label>
                  <select
                    value={newDespesa.categoria}
                    onChange={e => setNewDespesa({ ...newDespesa, categoria: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl capitalize"
                  >
                    <option value="nomina">Nòmina</option>
                    <option value="seguretat_social">Seguretat Social / Autònom</option>
                    <option value="banc">Comissió Bancària</option>
                    <option value="impostos">Impostos / Taxes</option>
                    <option value="dietes">Dietes / Desplaçaments</option>
                    <option value="altres">Altres despeses</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Estat de Pagament</label>
                  <select
                    value={newDespesa.estat_pagament}
                    onChange={e => setNewDespesa({ ...newDespesa, estat_pagament: e.target.value as any })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold"
                  >
                    <option value="pendent">Pendent</option>
                    <option value="pagada">Pagada</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Beneficiari / Proveïdor *</label>
                <input
                  type="text"
                  value={newDespesa.beneficiari_nom}
                  onChange={e => setNewDespesa({ ...newDespesa, beneficiari_nom: e.target.value })}
                  placeholder="Ex: Treballador / Banc Santander"
                  className="w-full mt-1 p-2 border rounded-xl"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-slate-700">Descripció / Concepte *</label>
                <input
                  type="text"
                  value={newDespesa.concepte}
                  onChange={e => setNewDespesa({ ...newDespesa, concepte: e.target.value })}
                  placeholder="Ex: Manteniment de compte T1"
                  className="w-full mt-1 p-2 border rounded-xl"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Unitat de Negoci (Centre de Cost)</label>
                  <select
                    value={newDespesa.unitat_negoci_id}
                    onChange={e => setNewDespesa({ ...newDespesa, unitat_negoci_id: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  >
                    <option value="">Sense assignar / General</option>
                    {unitats.map(u => (
                      <option key={u.id} value={u.id}>{u.nom} ({u.codi})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Entrenador Vinculat (Opcional)</label>
                  <select
                    value={newDespesa.entrenador_id}
                    disabled={!!newDespesa.training_camp_id}
                    onChange={e => setNewDespesa({ ...newDespesa, entrenador_id: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="">{newDespesa.training_camp_id ? 'Regit pels % del Projecte' : 'Sense entrenador vinculat'}</option>
                    {entrenadorsList.map(en => (
                      <option key={en.id} value={en.id}>{en.nom}</option>
                    ))}
                  </select>
                </div>
              </div>

              {campsList.length > 0 && (
                <div>
                  <label className="font-bold text-indigo-800">Projecte / Training Camp (opcional)</label>
                  <select
                    value={newDespesa.training_camp_id}
                    onChange={e => {
                      const cid = e.target.value
                      const cp = campsList.find(item => item.id === cid)
                      setNewDespesa(prev => ({
                        ...prev,
                        training_camp_id: cid,
                        entrenador_id: cid ? '' : prev.entrenador_id,
                        unitat_negoci_id: cp?.unitat_negoci_id || prev.unitat_negoci_id
                      }))
                    }}
                    className="w-full mt-1 p-2 border border-indigo-200 bg-indigo-50/40 rounded-xl font-bold text-indigo-950"
                  >
                    <option value="">Despesa general (sense projecte Training Camp)</option>
                    {campsList.map(cp => (
                      <option key={cp.id} value={cp.id}>{cp.titol} ({cp.data_inici})</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="font-bold text-slate-700">Import Total (€) *</label>
                <input
                  type="number"
                  step="0.01"
                  value={newDespesa.import_total}
                  onChange={e => setNewDespesa({ ...newDespesa, import_total: parseFloat(e.target.value) || 0 })}
                  className="w-full mt-1 p-2 border rounded-xl font-bold"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Data de Devengo</label>
                  <input
                    type="date"
                    value={newDespesa.data_devengo}
                    onChange={e => setNewDespesa({ ...newDespesa, data_devengo: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Data de Venciment</label>
                  <input
                    type="date"
                    value={newDespesa.data_venciment}
                    onChange={e => setNewDespesa({ ...newDespesa, data_venciment: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Adjuntar PDF o Comprovant</label>
                <input
                  type="file"
                  onChange={e => handleFileUpload(e, 'despesa')}
                  className="w-full mt-1 text-xs"
                />
                {uploadingFile && <div className="text-[11px] text-amber-600 font-semibold mt-1">Pujant fitxer...</div>}
                {newDespesa.fitxer_adjunt_path && (
                  <div className="text-[11px] text-emerald-700 font-semibold mt-1 flex items-center gap-1">
                    ✓ Fitxer adjuntat correctament
                  </div>
                )}
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDespesaModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  Cancel·lar
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-amber-600 hover:bg-amber-700">
                  {editingDespesaId ? 'Actualitzar Despesa' : 'Guardar Despesa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL UNITAT DE NEGOCI (CREAR / EDITAR) */}
      {showUnitatModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-base text-slate-900">
                {editingUnitatId ? 'Editar Unitat de Negoci' : 'Nova Unitat de Negoci Analítica'}
              </h3>
              <button onClick={() => setShowUnitatModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleSaveUnitat} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700">Codi Identificador *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: CAMP, ENT, MAT..."
                  value={newUnitat.codi}
                  onChange={e => setNewUnitat({ ...newUnitat, codi: e.target.value.toUpperCase() })}
                  className="w-full mt-1 p-2 border rounded-xl font-mono uppercase"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700">Nom de la Unitat *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Training Camps i Campus"
                  value={newUnitat.nom}
                  onChange={e => setNewUnitat({ ...newUnitat, nom: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700">Descripció</label>
                <textarea
                  rows={2}
                  placeholder="Descripció analítica del centre de cost"
                  value={newUnitat.descripcio}
                  onChange={e => setNewUnitat({ ...newUnitat, descripcio: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700">Sèrie de Facturació per Defecte</label>
                <select
                  value={newUnitat.serie_defecte_id || ''}
                  onChange={e => setNewUnitat({ ...newUnitat, serie_defecte_id: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl font-medium"
                >
                  <option value="">-- Sèrie global per defecte --</option>
                  {series.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.codi} {s.prefix ? `(${s.prefix})` : ''} — {s.descripcio || s.tipus} {!s.activa ? '(Inactiva)' : ''}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  Les noves factures i subscripcions associades a aquesta unitat faran servir aquesta sèrie de manera automàtica.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-purple-50/50 border border-purple-200 space-y-1">
                <label className="flex items-center gap-2 font-bold text-purple-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newUnitat.comissionable}
                    onChange={e => setNewUnitat({ ...newUnitat, comissionable: e.target.checked })}
                    className="w-4 h-4 text-purple-600 rounded"
                  />
                  <span>⚡ Unitat comissionable entre entrenadors per defecte</span>
                </label>
                <p className="text-[10px] text-purple-700 pl-6">
                  Els nous articles creats dins d'aquesta unitat heretaran aquesta marca per al càlcul de comissions.
                </p>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <label className="flex items-center gap-2 font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={newUnitat.activa}
                    onChange={e => setNewUnitat({ ...newUnitat, activa: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span>Unitat Activa</span>
                </label>
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowUnitatModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  Cancel·lar
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700">
                  {editingUnitatId ? 'Desar Canvis' : 'Crear Unitat'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL SÈRIE DE FACTURACIÓ (CREAR / EDITAR) */}
      {showSerieModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-base text-slate-900">
                {editingSerieId ? 'Editar Sèrie de Facturació' : 'Nova Sèrie de Facturació'}
              </h3>
              <button onClick={() => setShowSerieModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleSaveSerie} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Codi Sèrie *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: F2026, R2026"
                    value={newSerie.codi}
                    onChange={e => setNewSerie({ ...newSerie, codi: e.target.value.toUpperCase() })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Tipus de Sèrie</label>
                  <select
                    value={newSerie.tipus}
                    onChange={e => setNewSerie({ ...newSerie, tipus: e.target.value as any })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold"
                  >
                    <option value="ordinaria">Ordinària</option>
                    <option value="rectificativa">Rectificativa (Abonament)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Exercici / Any Fiscal</label>
                  <input
                    type="number"
                    required
                    value={newSerie.any_fiscal}
                    onChange={e => setNewSerie({ ...newSerie, any_fiscal: parseInt(e.target.value) || 2026 })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Prefix Número</label>
                  <input
                    type="text"
                    placeholder="Ex: F2026-"
                    value={newSerie.prefix}
                    onChange={e => setNewSerie({ ...newSerie, prefix: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Últim Número Emès</label>
                  <input
                    type="number"
                    value={newSerie.ultim_numero || 0}
                    onChange={e => setNewSerie({ ...newSerie, ultim_numero: parseInt(e.target.value) || 0 })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono"
                  />
                </div>
                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={newSerie.activa}
                      onChange={e => setNewSerie({ ...newSerie, activa: e.target.checked })}
                      className="w-4 h-4 text-emerald-600 rounded"
                    />
                    <span>Sèrie Activa</span>
                  </label>
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700">Descripció</label>
                <input
                  type="text"
                  placeholder="Ex: Facturació ordinària de vendes de serveis"
                  value={newSerie.descripcio}
                  onChange={e => setNewSerie({ ...newSerie, descripcio: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSerieModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  Cancel·lar
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700">
                  {editingSerieId ? 'Desar Canvis' : 'Crear Sèrie'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL IMPOST IVA / IRPF (CREAR / EDITAR) */}
      {showImpostModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-base text-slate-900">
                {editingImpostId ? 'Editar Tipus Tributari' : 'Nou Tipus Tributari (IVA / IRPF)'}
              </h3>
              <button onClick={() => setShowImpostModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleSaveImpost} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700">Nom descriptiu *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: IVA General (21%), IRPF Nous Professionals (7%)"
                  value={newImpost.nom}
                  onChange={e => setNewImpost({ ...newImpost, nom: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Tipus Tributari</label>
                  <select
                    value={newImpost.tipus}
                    onChange={e => setNewImpost({ ...newImpost, tipus: e.target.value as any })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold"
                  >
                    <option value="iva">IVA</option>
                    <option value="irpf">Retenció IRPF</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Percentatge (%) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newImpost.percentatge}
                    onChange={e => setNewImpost({ ...newImpost, percentatge: parseFloat(e.target.value) || 0 })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700">Causa d'Exempció (si % és 0)</label>
                <input
                  type="text"
                  placeholder="Ex: E1 - Operació exempta segons art. 20 LIVA"
                  value={newImpost.causa_exempcio}
                  onChange={e => setNewImpost({ ...newImpost, causa_exempcio: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div className="flex items-center gap-4 pt-1">
                <label className="flex items-center gap-2 font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={newImpost.per_defecte}
                    onChange={e => setNewImpost({ ...newImpost, per_defecte: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span>Per defecte</span>
                </label>
                <label className="flex items-center gap-2 font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={newImpost.actiu}
                    onChange={e => setNewImpost({ ...newImpost, actiu: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span>Actiu</span>
                </label>
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImpostModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  Cancel·lar
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700">
                  {editingImpostId ? 'Desar Canvis' : 'Desar Impost'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL ARTICLE / SERVEI (CREAR / EDITAR) */}
      {showArticleModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-base text-slate-900">
                {editingArticleId ? 'Editar Article / Servei' : 'Nou Article / Servei al Catàleg'}
              </h3>
              <button onClick={() => setShowArticleModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleSaveArticle} className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Codi Article</label>
                  <input
                    type="text"
                    placeholder="Ex: ENT-TRAIL-PRO"
                    value={newArticle.codi}
                    onChange={e => setNewArticle({ ...newArticle, codi: e.target.value.toUpperCase() })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Ús de l'Article</label>
                  <select
                    value={newArticle.tipus}
                    onChange={e => setNewArticle({ ...newArticle, tipus: e.target.value as any })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold"
                  >
                    <option value="venda">Venda (Clients)</option>
                    <option value="compra">Compra (Proveïdors)</option>
                    <option value="ambdos">Venda i Compra</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Categoria</label>
                  <select
                    value={newArticle.categoria}
                    onChange={e => setNewArticle({ ...newArticle, categoria: e.target.value as any })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold"
                  >
                    <option value="entrenament_recurrent">Entrenament / Servei</option>
                    <option value="training_camp">Training Camp</option>
                    <option value="puntual">Puntual / Altres</option>
                  </select>
                </div>
              </div>

              {/* RECURRENT & PERIODICITAT */}
              <div className="p-3 bg-emerald-50/50 border border-emerald-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newArticle.es_recurrent}
                      onChange={e => setNewArticle({ ...newArticle, es_recurrent: e.target.checked })}
                      className="w-4 h-4 text-emerald-600 rounded"
                    />
                    <span>És una Quota Recurrent (per a subscripció d'atleta)</span>
                  </label>
                  {newArticle.es_recurrent && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      Recurrent
                    </span>
                  )}
                </div>

                {newArticle.es_recurrent && (
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Periodicitat de la Quota</label>
                    <select
                      value={newArticle.periodicitat_mesos}
                      onChange={e => setNewArticle({ ...newArticle, periodicitat_mesos: (parseInt(e.target.value) || 1) as any })}
                      className="w-full p-2 border border-slate-300 rounded-xl font-bold bg-white text-slate-900"
                    >
                      <option value={1}>Mensual (Cobrament cada mes)</option>
                      <option value={3}>Trimestral (Cobrament cada 3 mesos)</option>
                      <option value={6}>Semestral (Cobrament cada 6 mesos)</option>
                      <option value={12}>Anual (Cobrament un cop a l'any)</option>
                    </select>
                  </div>
                )}
              </div>
              <div>
                <label className="font-bold text-slate-700">Nom de l'Article o Servei *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Entrenament Personalitzat Trail Running"
                  value={newArticle.nom}
                  onChange={e => setNewArticle({ ...newArticle, nom: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700">Unitat de Negoci *</label>
                <select
                  value={newArticle.unitat_negoci_id}
                  onChange={e => {
                    const nextUnId = e.target.value
                    const selUn = unitats.find(u => u.id === nextUnId)
                    setNewArticle({
                      ...newArticle,
                      unitat_negoci_id: nextUnId,
                      comissionable: !editingArticleId && selUn ? !!selUn.comissionable : newArticle.comissionable
                    })
                  }}
                  className="w-full mt-1 p-2 border rounded-xl"
                  required
                >
                  <option value="">-- Selecciona unitat de negoci --</option>
                  {unitats.map(u => (
                    <option key={u.id} value={u.id}>{u.nom} ({u.codi}){u.comissionable ? ' · ⚡ Comissiona' : ''}</option>
                  ))}
                </select>
              </div>
              <div className="p-3 rounded-xl bg-purple-50/50 border border-purple-200 flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 font-bold text-purple-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newArticle.comissionable}
                    onChange={e => setNewArticle({ ...newArticle, comissionable: e.target.checked })}
                    className="w-4 h-4 text-purple-600 rounded"
                  />
                  <span>⚡ Article comissionable en la jerarquia d'entrenadors</span>
                </label>
                {newArticle.comissionable && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">Comissiona</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-emerald-800">Preu Final (IVA inclòs) (€) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newArticle.preu_final}
                    onChange={e => {
                      const pvp = parseFloat(e.target.value) || 0
                      const { base } = calcReverseVat(pvp, newArticle.iva_percentatge)
                      setNewArticle({ ...newArticle, preu_final: pvp, preu_base: base })
                    }}
                    className="w-full mt-1 p-2 border border-emerald-300 bg-emerald-50/40 rounded-xl font-black font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">IVA (%)</label>
                  <select
                    value={newArticle.iva_percentatge}
                    onChange={e => {
                      const iva = parseFloat(e.target.value) || 0
                      const { base } = calcReverseVat(newArticle.preu_final, iva)
                      setNewArticle({ ...newArticle, iva_percentatge: iva, preu_base: base })
                    }}
                    className="w-full mt-1 p-2 border rounded-xl font-bold"
                  >
                    <option value={21}>21% (General)</option>
                    <option value={10}>10% (Reduït)</option>
                    <option value={4}>4% (Superreduït)</option>
                    <option value={0}>0% (Exempt)</option>
                  </select>
                </div>
              </div>
              {(() => {
                const { base, iva, pvp } = calcReverseVat(newArticle.preu_final, newArticle.iva_percentatge)
                return (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-[11px] font-mono">
                    <div>
                      <span className="text-slate-500">Base Imposable calculada: </span>
                      <strong className="text-slate-900">{base.toFixed(2)} €</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Quota d'IVA ({newArticle.iva_percentatge}%): </span>
                      <strong className="text-slate-900">{iva.toFixed(2)} €</strong>
                    </div>
                    <div className="text-emerald-700 font-black">
                      PVP: {pvp.toFixed(2)} €
                    </div>
                  </div>
                )
              })()}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Retenció IRPF (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newArticle.irpf_percentatge || 0}
                    onChange={e => setNewArticle({ ...newArticle, irpf_percentatge: parseFloat(e.target.value) || 0 })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono"
                  />
                </div>
                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={newArticle.actiu}
                      onChange={e => setNewArticle({ ...newArticle, actiu: e.target.checked })}
                      className="w-4 h-4 text-emerald-600 rounded"
                    />
                    <span>Article Actiu</span>
                  </label>
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700">Descripció addicional</label>
                <textarea
                  rows={2}
                  placeholder="Detalls del servei que s'inclouran a la factura"
                  value={newArticle.descripcio}
                  onChange={e => setNewArticle({ ...newArticle, descripcio: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowArticleModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  Cancel·lar
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700">
                  {editingArticleId ? 'Desar Canvis' : 'Desar Article'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL REGLA DE COMISSIÓ ENTRE ENTRENADORS (CREAR / EDITAR) */}
      {showComissioModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b">
              <div>
                <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                  <ArrowRightLeft className="w-4 h-4 text-purple-600" />
                  {editingComissioId ? 'Editar Regla de Comissió' : 'Nova Regla de Comissió entre Entrenadors'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Calculada automàticament sobre l'import cobrat de les factures del mes.
                </p>
              </div>
              <button onClick={() => setShowComissioModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={handleSaveComissio} className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-slate-700">Entrenador que cedeix la comissió (Origen) *</label>
                <select
                  value={newComissio.entrenador_origen_id}
                  onChange={e => setNewComissio({ ...newComissio, entrenador_origen_id: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl font-bold text-slate-900"
                  required
                >
                  <option value="">-- Selecciona entrenador origen --</option>
                  {entrenadorsList.map(en => (
                    <option key={en.id} value={en.id}>{en.nom}</option>
                  ))}
                </select>
              </div>

              <div className="p-3 bg-purple-50/50 border border-purple-200 rounded-xl space-y-3">
                <div>
                  <label className="font-bold text-purple-950 block mb-1.5">Tipus de Comissionista (Qui rep el %) *</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setNewComissio({ ...newComissio, tipus_beneficiari: 'entrenador' })}
                      className={`p-2 rounded-xl border font-bold text-left transition-all ${
                        newComissio.tipus_beneficiari === 'entrenador'
                          ? 'bg-white border-purple-500 text-purple-950 shadow-sm'
                          : 'bg-transparent border-slate-200 text-slate-600'
                      }`}
                    >
                      🎯 Un altre Entrenador
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewComissio({ ...newComissio, tipus_beneficiari: 'estructura' })}
                      className={`p-2 rounded-xl border font-bold text-left transition-all ${
                        newComissio.tipus_beneficiari === 'estructura'
                          ? 'bg-white border-amber-500 text-amber-950 shadow-sm'
                          : 'bg-transparent border-slate-200 text-slate-600'
                      }`}
                    >
                      🏛️ Estructura / Empresa
                    </button>
                  </div>
                </div>

                {newComissio.tipus_beneficiari === 'entrenador' && (
                  <div>
                    <label className="font-bold text-slate-700">Entrenador Beneficiari *</label>
                    <select
                      value={newComissio.entrenador_beneficiari_id}
                      onChange={e => setNewComissio({ ...newComissio, entrenador_beneficiari_id: e.target.value })}
                      className="w-full mt-1 p-2 border border-purple-300 bg-white rounded-xl font-bold text-slate-900"
                      required
                    >
                      <option value="">-- Selecciona entrenador beneficiari --</option>
                      {entrenadorsList
                        .filter(en => en.id !== newComissio.entrenador_origen_id)
                        .map(en => (
                          <option key={en.id} value={en.id}>{en.nom}</option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-purple-900">Percentatge de Comissió (%) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="100"
                    required
                    value={newComissio.percentatge}
                    onChange={e => setNewComissio({ ...newComissio, percentatge: parseFloat(e.target.value) || 0 })}
                    className="w-full mt-1 p-2 border border-purple-300 bg-purple-50/30 rounded-xl font-black font-mono text-sm text-purple-900"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Base de Càlcul (IVA)</label>
                  <select
                    value={newComissio.base_calcul}
                    onChange={e => setNewComissio({ ...newComissio, base_calcul: e.target.value as any })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold"
                  >
                    <option value="ambdues">Ambdues (segueix vista Amb/Sense IVA)</option>
                    <option value="total">Sempre s/ Total Factura (IVA inclòs)</option>
                    <option value="base">Sempre s/ Base Imposable (sense IVA)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="font-bold text-slate-700 block">Àmbit d'Aplicació de la Regla</label>
                <select
                  value={newComissio.ambit}
                  onChange={e => setNewComissio({ ...newComissio, ambit: e.target.value as any })}
                  className="w-full p-2 border rounded-xl font-bold"
                >
                  <option value="tot_comissionable">⚡ Tot el volum marcat com a Comissionable</option>
                  <option value="unitat_negoci">📁 Només una Unitat de Negoci concreta</option>
                  <option value="article">📦 Només un Article / Servei concret</option>
                </select>

                {newComissio.ambit === 'unitat_negoci' && (
                  <div>
                    <label className="font-bold text-slate-600">Unitat de Negoci *</label>
                    <select
                      value={newComissio.unitat_negoci_id}
                      onChange={e => setNewComissio({ ...newComissio, unitat_negoci_id: e.target.value })}
                      className="w-full mt-1 p-2 border rounded-xl"
                      required
                    >
                      <option value="">-- Selecciona unitat --</option>
                      {unitats.map(u => (
                        <option key={u.id} value={u.id}>{u.nom} ({u.codi})</option>
                      ))}
                    </select>
                  </div>
                )}

                {newComissio.ambit === 'article' && (
                  <div>
                    <label className="font-bold text-slate-600">Article del Catàleg *</label>
                    <select
                      value={newComissio.article_id}
                      onChange={e => setNewComissio({ ...newComissio, article_id: e.target.value })}
                      className="w-full mt-1 p-2 border rounded-xl"
                      required
                    >
                      <option value="">-- Selecciona article --</option>
                      {articles.filter(a => a.tipus !== 'compra').map(a => (
                        <option key={a.id} value={a.id}>{a.nom}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700">Mes d'Inici Vigència *</label>
                  <input
                    type="month"
                    required
                    value={newComissio.mes_inici}
                    onChange={e => setNewComissio({ ...newComissio, mes_inici: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Mes Fi Vigència (Opcional)</label>
                  <input
                    type="month"
                    value={newComissio.mes_fi}
                    onChange={e => setNewComissio({ ...newComissio, mes_fi: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono"
                  />
                  <p className="text-[10px] text-slate-400 mt-0.5">Buit = vigent indefinidament</p>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Notes o Condicions de l'Acord</label>
                <input
                  type="text"
                  placeholder="Ex: Acord incorporació 5% Creador + 5% Mentor..."
                  value={newComissio.notes}
                  onChange={e => setNewComissio({ ...newComissio, notes: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newComissio.actiu}
                    onChange={e => setNewComissio({ ...newComissio, actiu: e.target.checked })}
                    className="w-4 h-4 text-purple-600 rounded"
                  />
                  <span>Regla Activa</span>
                </label>
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowComissioModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  Cancel·lar
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-purple-600 hover:bg-purple-700">
                  {editingComissioId ? 'Desar Canvis' : 'Crear Regla'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CLIENT FISCAL (CREAR / EDITAR) */}
      {showClientModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-base text-slate-900">
                {editingClientId ? 'Editar Client Fiscal' : 'Nou Client Fiscal'}
              </h3>
              <button onClick={() => setShowClientModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleSaveClient} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700">Nom Fiscal / Raó Social *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Marta Font Gomez"
                  value={newClient.nom_fiscal}
                  onChange={e => setNewClient({ ...newClient, nom_fiscal: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Tipus ID</label>
                  <select
                    value={newClient.tipus_id_fiscal}
                    onChange={e => setNewClient({ ...newClient, tipus_id_fiscal: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  >
                    <option value="NIF">NIF/DNI</option>
                    <option value="CIF">CIF</option>
                    <option value="NIE">NIE</option>
                    <option value="Passaport">Passaport</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="font-bold text-slate-700">NIF / CIF *</label>
                  <input
                    type="text"
                    required
                    placeholder="12345678Z"
                    value={newClient.nif_cif}
                    onChange={e => setNewClient({ ...newClient, nif_cif: e.target.value.toUpperCase() })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono uppercase"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Email</label>
                  <input
                    type="email"
                    placeholder="factures@client.com"
                    value={newClient.email}
                    onChange={e => setNewClient({ ...newClient, email: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Telèfon</label>
                  <input
                    type="text"
                    placeholder="+34 600..."
                    value={newClient.telefon}
                    onChange={e => setNewClient({ ...newClient, telefon: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700">Adreça Postal</label>
                <input
                  type="text"
                  placeholder="Carrer Major 12, 1r 2a"
                  value={newClient.adreca}
                  onChange={e => setNewClient({ ...newClient, adreca: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Codi Postal</label>
                  <input
                    type="text"
                    placeholder="08001"
                    value={newClient.cp}
                    onChange={e => setNewClient({ ...newClient, cp: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Població</label>
                  <input
                    type="text"
                    placeholder="Barcelona"
                    value={newClient.poblacio}
                    onChange={e => setNewClient({ ...newClient, poblacio: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Província</label>
                  <input
                    type="text"
                    placeholder="Barcelona"
                    value={newClient.provincia}
                    onChange={e => setNewClient({ ...newClient, provincia: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <label className="flex items-center gap-2 font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={newClient.actiu}
                    onChange={e => setNewClient({ ...newClient, actiu: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span>Client Actiu</span>
                </label>
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowClientModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  Cancel·lar
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700">
                  {editingClientId ? 'Desar Canvis' : 'Desar Client'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PROVEÏDOR (CREAR / EDITAR) */}
      {showProveidorModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-base text-slate-900">
                {editingProveidorId ? 'Editar Proveïdor' : 'Nou Proveïdor de Compra'}
              </h3>
              <button onClick={() => setShowProveidorModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleSaveProveidor} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700">Nom Fiscal del Proveïdor *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Allnutrition SL / Strava Inc"
                  value={newProveidor.nom_fiscal}
                  onChange={e => setNewProveidor({ ...newProveidor, nom_fiscal: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">CIF / NIF</label>
                  <input
                    type="text"
                    placeholder="B12345678"
                    value={newProveidor.nif_cif}
                    onChange={e => setNewProveidor({ ...newProveidor, nif_cif: e.target.value.toUpperCase() })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">IVA Defecte (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newProveidor.iva_defecte}
                    onChange={e => setNewProveidor({ ...newProveidor, iva_defecte: parseFloat(e.target.value) || 21 })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Email Proveïdor</label>
                  <input
                    type="email"
                    placeholder="info@proveidor.com"
                    value={newProveidor.email}
                    onChange={e => setNewProveidor({ ...newProveidor, email: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Telèfon</label>
                  <input
                    type="text"
                    placeholder="+34 93..."
                    value={newProveidor.telefon}
                    onChange={e => setNewProveidor({ ...newProveidor, telefon: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700">IBAN del Proveïdor</label>
                <input
                  type="text"
                  placeholder="ES00 0000 0000 0000 0000 0000"
                  value={newProveidor.iban}
                  onChange={e => setNewProveidor({ ...newProveidor, iban: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700">Adreça Postal</label>
                <input
                  type="text"
                  placeholder="Polígon Industrial Nord, nau 4"
                  value={newProveidor.adreca}
                  onChange={e => setNewProveidor({ ...newProveidor, adreca: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Codi Postal</label>
                  <input
                    type="text"
                    placeholder="08220"
                    value={newProveidor.cp}
                    onChange={e => setNewProveidor({ ...newProveidor, cp: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Població</label>
                  <input
                    type="text"
                    placeholder="Terrassa"
                    value={newProveidor.poblacio}
                    onChange={e => setNewProveidor({ ...newProveidor, poblacio: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <label className="flex items-center gap-2 font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={newProveidor.actiu}
                    onChange={e => setNewProveidor({ ...newProveidor, actiu: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span>Proveïdor Actiu</span>
                </label>
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowProveidorModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  Cancel·lar
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700">
                  {editingProveidorId ? 'Desar Canvis' : 'Desar Proveïdor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* POP-UP DE CONFIRMACIÓ GENÈRIC ESTILITZAT */}
      {confirmDialog && (
        <ConfirmModal
          isOpen={confirmDialog.isOpen}
          title={confirmDialog.title}
          message={confirmDialog.message}
          confirmText={confirmDialog.confirmText}
          cancelText={confirmDialog.cancelText}
          variant={confirmDialog.variant}
          onConfirm={confirmDialog.onConfirm}
          onCancel={() => setConfirmDialog(null)}
        />
      )}

      {/* POP-UP CONCILIACIÓ BANCÀRIA DE COBRAMENT */}
      {conciliarModal?.isOpen && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Validar Cobrament i Conciliació</h3>
                  {conciliarModal.numeroFactura && (
                    <p className="text-xs text-emerald-800 font-mono font-bold">{conciliarModal.numeroFactura}</p>
                  )}
                </div>
              </div>
              <button onClick={() => setConciliarModal(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={submitConciliarFactura} className="space-y-4 text-xs">
              <div>
                <label className="font-bold text-slate-700">Data real de cobrament / apunt bancari *</label>
                <input
                  type="date"
                  required
                  value={conciliarModal.dataConciliacio}
                  onChange={e => setConciliarModal({ ...conciliarModal, dataConciliacio: e.target.value })}
                  className="w-full mt-1 p-2.5 border rounded-xl font-medium"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  La factura passarà a estat "Pagada" i es registrarà aquest dia com a data de conciliació oficial a caixa.
                </p>
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConciliarModal(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl hover:bg-slate-200 transition-colors"
                >
                  Cancel·lar
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700 font-bold">
                  Confirmar Cobrament
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POP-UP REGISTRAR IMPAGAT */}
      {impagatModal?.isOpen && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Registrar Impagat</h3>
                  {impagatModal.numeroFactura && (
                    <p className="text-xs text-rose-700 font-mono font-bold">{impagatModal.numeroFactura}</p>
                  )}
                </div>
              </div>
              <button onClick={() => setImpagatModal(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={submitMarcarImpagada} className="space-y-4 text-xs">
              <div>
                <label className="font-bold text-slate-700">Motiu de l'impagat o incidència *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Ex: Rebut retornat pel banc, client pendent de resposta a avisos..."
                  value={impagatModal.motiu}
                  onChange={e => setImpagatModal({ ...impagatModal, motiu: e.target.value })}
                  className="w-full mt-1 p-2.5 border rounded-xl"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Aquesta factura passarà a estat "Impagada" i s'inclourà al llistat de seguiment de morositat.
                </p>
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setImpagatModal(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl hover:bg-slate-200 transition-colors"
                >
                  Cancel·lar
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-rose-600 hover:bg-rose-700 font-bold">
                  Marcar com a Impagada
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL COBRAMENTS I PAGOS PARCIALS (TRAINING CAMPS & FACTURES) */}
      {cobramentsModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-100 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between pb-3 border-b">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-mono font-bold text-xs">
                    {cobramentsModal.numero_complet || 'FACTURA'}
                  </span>
                  <span className="text-xs font-bold text-slate-700">{cobramentsModal.client_nom}</span>
                </div>
                <h3 className="font-black text-base text-slate-900 mt-1">Gestió de Cobraments i Pagos Parcials</h3>
                <p className="text-xs text-slate-500">{cobramentsModal.concepte}</p>
              </div>
              <button onClick={() => setCobramentsModal(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            {/* Resum Saldos + Barra de Progrés */}
            {(() => {
              const total = cobramentsModal.total_factura || 0
              const cobrat = cobramentsModal.import_cobrat || 0
              const pendent = cobramentsModal.import_pendent || 0
              const pct = total > 0 ? Math.min(100, Math.round((cobrat / total) * 100)) : 0
              return (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Import Total</div>
                      <div className="text-base font-black text-slate-900 font-mono mt-0.5">{total.toFixed(2)} €</div>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                      <div className="text-[10px] uppercase font-bold text-emerald-700">Ja Cobrat ({pct}%)</div>
                      <div className="text-base font-black text-emerald-800 font-mono mt-0.5">{cobrat.toFixed(2)} €</div>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                      <div className="text-[10px] uppercase font-bold text-amber-700">Pendent</div>
                      <div className="text-base font-black text-amber-900 font-mono mt-0.5">{pendent.toFixed(2)} €</div>
                    </div>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })()}

            {/* Historial de pagaments registrats */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase text-slate-500 tracking-wider">
                Historial de Pagaments Registrats ({cobramentsList.length})
              </h4>
              {cobramentsLoading ? (
                <div className="py-6 text-center text-xs text-slate-400">Carregant pagaments...</div>
              ) : cobramentsList.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-400">
                  Encara no s'ha registrat cap pagament en aquesta factura.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
                  {cobramentsList.map((cob, idx) => (
                    <div key={cob.id} className="p-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-slate-800 flex items-center gap-2">
                          <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 text-[10px]">#{idx + 1}</span>
                          <span>{cob.data_cobrament}</span>
                          <span className="text-[10px] uppercase px-2 py-0.2 rounded-full bg-slate-100 text-slate-600">{cob.metode_pagament}</span>
                        </div>
                        {cob.notes && <div className="text-[11px] text-slate-500 mt-0.5">{cob.notes}</div>}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-emerald-700 text-sm">+{cob.import.toFixed(2)} €</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteCobrament(cob.id)}
                          title="Anul·lar aquest registre de cobrament"
                          className="p-1 text-slate-400 hover:text-rose-600 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Formulari nou pagament parcial o total */}
            {cobramentsModal.import_pendent > 0.009 ? (
              <form onSubmit={handleAddCobrament} className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-200 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-indigo-950">Registrar Nou Pagament (Parcial o Total)</span>
                  <div className="flex items-center gap-1">
                    {[
                      { label: '25%', val: Number((cobramentsModal.total_factura * 0.25).toFixed(2)) },
                      { label: '50%', val: Number((cobramentsModal.total_factura * 0.5).toFixed(2)) },
                      { label: '100% Pendent', val: Number(cobramentsModal.import_pendent.toFixed(2)) }
                    ].map(btn => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={() => setNewCobrament(prev => ({ ...prev, import: Math.min(Number(cobramentsModal.import_pendent.toFixed(2)), btn.val) }))}
                        className="px-2 py-0.5 rounded bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold text-[10px]"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="font-bold text-slate-700">Import pagat (€) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={Number(cobramentsModal.import_pendent.toFixed(2))}
                      required
                      value={newCobrament.import}
                      onChange={e => setNewCobrament({ ...newCobrament, import: parseFloat(e.target.value) || 0 })}
                      className="w-full mt-1 p-2 border border-indigo-300 rounded-xl bg-white font-black font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700">Data cobrament *</label>
                    <input
                      type="date"
                      required
                      value={newCobrament.data_cobrament}
                      onChange={e => setNewCobrament({ ...newCobrament, data_cobrament: e.target.value })}
                      className="w-full mt-1 p-2 border rounded-xl bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700">Mètode</label>
                    <select
                      value={newCobrament.metode_pagament}
                      onChange={e => setNewCobrament({ ...newCobrament, metode_pagament: e.target.value })}
                      className="w-full mt-1 p-2 border rounded-xl bg-white font-semibold"
                    >
                      <option value="transferencia">Transferència</option>
                      <option value="sepa">Domiciliació SEPA</option>
                      <option value="targeta">Targeta / Stripe</option>
                      <option value="bizum">Bizum</option>
                      <option value="efectiu">Efectiu</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700">Nota / Referència del pagament</label>
                  <input
                    type="text"
                    placeholder="Ex: 1r pagament reserva Training Camp / Segon termini..."
                    value={newCobrament.notes}
                    onChange={e => setNewCobrament({ ...newCobrament, notes: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl bg-white"
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <button type="submit" className="btn-primary py-2 px-4 bg-indigo-600 hover:bg-indigo-700 font-bold">
                    Registrar Cobrament ({newCobrament.import.toFixed(2)} €)
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Aquesta factura està completament pagada (pendent: 0,00 €).</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL PREVISUALITZACIÓ D'EMAILS (ENTRENADORS I ATLETES) */}
      {emailPreviewModal?.isOpen && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    emailPreviewModal.mode === 'entrenadors'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-emerald-100 text-emerald-900'
                  }`}>
                    {emailPreviewModal.mode === 'entrenadors' ? 'Dia Límit · Email a Entrenadors' : 'Dia Límit + 1 · Email Polite a Atletes'}
                  </span>
                  {emailPreviewModal.data && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      emailPreviewModal.data.es_exemple
                        ? 'bg-slate-100 text-slate-600 border border-slate-200'
                        : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                    }`}>
                      {emailPreviewModal.data.es_exemple
                        ? 'Dades d\'exemple (cap factura pendent actualment)'
                        : `${emailPreviewModal.data.previews.length} destinataris amb factures pendents reals`}
                    </span>
                  )}
                </div>
                <h3 className="font-black text-base text-slate-900 mt-1">Previsualització Exacta del Correu Electrònic</h3>
              </div>

              <div className="flex items-center gap-2">
                {/* Selector de mode ràpid */}
                <div className="flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => openEmailPreview('entrenadors', emailPreviewModal.idioma)}
                    className={`px-2.5 py-1 rounded-md ${emailPreviewModal.mode === 'entrenadors' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
                  >
                    Entrenador
                  </button>
                  <button
                    type="button"
                    onClick={() => openEmailPreview('atletes', emailPreviewModal.idioma)}
                    className={`px-2.5 py-1 rounded-md ${emailPreviewModal.mode === 'atletes' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
                  >
                    Atleta
                  </button>
                </div>

                {/* Selector d'idioma per a l'email de l'atleta */}
                {emailPreviewModal.mode === 'atletes' && (
                  <div className="flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                    {(['CAT', 'ESP', 'ENG'] as const).map(lang => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => openEmailPreview('atletes', lang)}
                        className={`px-2 py-1 rounded-md ${emailPreviewModal.idioma === lang ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600'}`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                )}

                <button onClick={() => setEmailPreviewModal(null)} className="p-1 text-slate-400 hover:text-slate-700">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {emailPreviewModal.loading ? (
              <div className="py-16 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
                <RefreshCw className="w-6 h-6 animate-spin text-emerald-600" />
                <span>Generant previsualització del correu...</span>
              </div>
            ) : emailPreviewModal.data && emailPreviewModal.data.previews.length > 0 ? (() => {
              const previews = emailPreviewModal.data.previews
              const current = previews[emailPreviewModal.selectedIndex] || previews[0]
              return (
                <>
                  {previews.length > 1 && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-slate-600">Destinatari a previsualitzar:</span>
                      <select
                        value={emailPreviewModal.selectedIndex}
                        onChange={e => setEmailPreviewModal({ ...emailPreviewModal, selectedIndex: parseInt(e.target.value) || 0 })}
                        className="p-1.5 border border-slate-200 rounded-lg bg-white font-semibold text-slate-800"
                      >
                        {previews.map((p, idx) => (
                          <option key={idx} value={idx}>
                            {p.destinatari_nom} ({p.destinatari_email})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
                    <div>
                      <span className="text-slate-400 font-bold uppercase text-[10px] mr-2">Per a:</span>
                      <span className="font-semibold text-slate-800">{current.destinatari_nom} &lt;{current.destinatari_email}&gt;</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold uppercase text-[10px] mr-2">Assumpte:</span>
                      <span className="font-bold text-slate-900">{current.subject}</span>
                    </div>
                  </div>

                  <div className="flex-1 min-h-[380px] border border-slate-200 rounded-xl overflow-hidden bg-slate-100">
                    <iframe
                      title="Email Preview"
                      srcDoc={current.html}
                      className="w-full h-[420px] bg-white border-0"
                    />
                  </div>
                </>
              )
            })() : null}

            <div className="pt-2 border-t flex justify-end">
              <button
                type="button"
                onClick={() => setEmailPreviewModal(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs"
              >
                Tancar Previsualització
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL MARCAR LIQUIDACIÓ COM A FETA */}
      {tancarLiquidacioModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Marcar Liquidació com a Feta</h3>
                  <p className="text-xs text-slate-500">Mes {liquidacioMes} · {liquidacioModeCalcul === 'base' ? 'Base sense IVA' : 'Total IVA inclòs'}</p>
                </div>
              </div>
              <button onClick={() => setTancarLiquidacioModal(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={handleConfirmTancarLiquidacio} className="space-y-4 text-xs">
              <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-600">Entrenador(s):</span>
                  <span className="font-black text-slate-900">{tancarLiquidacioModal.entrenadorNom}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-600">Import Liquidació Final:</span>
                  <span className="font-mono font-black text-base text-indigo-950">{tancarLiquidacioModal.importFinal.toFixed(2)} €</span>
                </div>
                <p className="text-[11px] text-indigo-800 pt-1 border-t border-indigo-200/60">
                  Es registrarà la liquidació a la taula de liquidacions tancades i totes les factures cobrades incloses quedaran marcades amb <strong>Liquidada = Sí</strong>.
                </p>
              </div>

              <div>
                <label className="font-bold text-slate-700">Data de liquidació / pagament *</label>
                <input
                  type="date"
                  required
                  value={tancarLiquidacioModal.dataLiquidacio}
                  onChange={e => setTancarLiquidacioModal({ ...tancarLiquidacioModal, dataLiquidacio: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl font-mono"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700">Notes o referència de pagament</label>
                <input
                  type="text"
                  placeholder="Ex: Transferència liquidació novembre..."
                  value={tancarLiquidacioModal.notes}
                  onChange={e => setTancarLiquidacioModal({ ...tancarLiquidacioModal, notes: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTancarLiquidacioModal(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  Cancel·lar
                </button>
                <button
                  type="submit"
                  disabled={tancarLiquidacioModal.saving}
                  className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700 font-bold flex items-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" />
                  {tancarLiquidacioModal.saving ? 'Guardant...' : 'Confirmar Liquidació Feta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
