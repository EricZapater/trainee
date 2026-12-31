import React, { useState, useCallback, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { getDateLocale } from '../i18n'
import { queryKeys } from '../lib/queryKeys'
import { getApiErrorMessage } from '../utils/errors'
import { calcReverseVat } from '../features/finances/financeUtils'
import { ConfirmModal } from '../components/ConfirmModal'
import { BankReconciliationTab } from '../components/BankReconciliationTab'
import { FinanceGraellaTab } from '../features/finances/tabs/FinanceGraellaTab'
import { FinanceResumTab } from '../features/finances/tabs/FinanceResumTab'
import { FinanceTresoreriaTab } from '../features/finances/tabs/FinanceTresoreriaTab'
import { FinanceVendesTab, type VendesStatusFilter } from '../features/finances/tabs/FinanceVendesTab'
import { FinanceCompresTab } from '../features/finances/tabs/FinanceCompresTab'
import { FinanceDespesesTab } from '../features/finances/tabs/FinanceDespesesTab'
import { FinanceLiquidacioTab } from '../features/finances/tabs/FinanceLiquidacioTab'
import { FinanceConfigTab } from '../features/finances/tabs/FinanceConfigTab'
import { FinanceOperationsModals } from '../features/finances/modals/FinanceOperationsModals'
import { FinanceMastersModals } from '../features/finances/modals/FinanceMastersModals'
import { FinanceWorkflowModals } from '../features/finances/modals/FinanceWorkflowModals'
import type {
  ConfigSubtabKey,
  ConfirmDialogState,
  ConciliarModalState,
  EmailPreviewModalState,
  ImpagatModalState,
  TancarLiquidacioModalState
} from '../features/finances/types'
import {
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ChevronRight
} from 'lucide-react'
import { getEntrenadorsList } from '../api/entrenador'
import { listClubCamps, type ClubTrainingCamp } from '../api/clubTrainingCamps'
import {
  getFinConfiguracio,
  listFinImpostos,
  createFinImpost,
  updateFinImpost,
  deleteFinImpost,
  listFinSeries,
  createFinSerie,
  updateFinSerie,
  rolloverFinSeriesAny,
  listFinUnitatsNegoci,
  createFinUnitatNegoci,
  updateFinUnitatNegoci,
  listFinClients,
  createFinClient,
  updateFinClient,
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
  type FinLiquidacioEntrenadorsResponse
} from '../api/finances'

type TabKey = 'graella' | 'conciliacio' | 'vendes' | 'compres' | 'despeses' | 'liquidacio' | 'resum' | 'tresoreria' | 'config'

interface FinanceMastersData {
  config: FinConfiguracioEmpresa | null
  impostos: FinImpost[]
  series: FinSerie[]
  unitats: FinUnitatNegoci[]
  clients: FinClient[]
  proveidors: FinProveidor[]
  articles: FinArticle[]
  entrenadors: { id: string; nom: string }[]
  comissions: FinEntrenadorComissio[]
  camps: ClubTrainingCamp[]
}

interface GraellaOverrides {
  mes: string
  selected: Record<string, boolean>
  amounts: Record<string, number>
  concepts: Record<string, string>
}

const EMPTY_UNITATS: FinUnitatNegoci[] = []
const EMPTY_SERIES: FinSerie[] = []
const EMPTY_IMPOSTOS: FinImpost[] = []
const EMPTY_ARTICLES: FinArticle[] = []
const EMPTY_CLIENTS: FinClient[] = []
const EMPTY_PROVEIDORS: FinProveidor[] = []
const EMPTY_COMISSIONS: FinEntrenadorComissio[] = []
const EMPTY_ENTRENADORS: { id: string; nom: string }[] = []
const EMPTY_CAMPS: ClubTrainingCamp[] = []
const EMPTY_FACTURES: FinFacturaVenda[] = []
const EMPTY_COMPRES: FinCompra[] = []
const EMPTY_DESPESES: FinDespesa[] = []

export const FinanceAdminPage: React.FC = () => {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const dateLocale = getDateLocale(i18n.language)
  const TAB_TITLES: Record<TabKey, string> = {
    graella: t('financeAdmin.tabs.graellaTitle'),
    conciliacio: t('financeAdmin.tabs.conciliacioTitle'),
    vendes: t('financeAdmin.tabs.vendesTitle'),
    compres: t('financeAdmin.tabs.compresTitle'),
    despeses: t('financeAdmin.tabs.despesesTitle'),
    liquidacio: t('financeAdmin.tabs.liquidacioTitle'),
    resum: t('financeAdmin.tabs.resumTitle'),
    tresoreria: t('financeAdmin.tabs.tresoreriaTitle'),
    config: t('financeAdmin.tabs.configTitle')
  }
  const TAB_DESCRIPTIONS: Record<TabKey, string> = {
    graella: t('financeAdmin.tabs.graellaDesc'),
    conciliacio: t('financeAdmin.tabs.conciliacioDesc'),
    vendes: t('financeAdmin.tabs.vendesDesc'),
    compres: t('financeAdmin.tabs.compresDesc'),
    despeses: t('financeAdmin.tabs.despesesDesc'),
    liquidacio: t('financeAdmin.tabs.liquidacioDesc'),
    resum: t('financeAdmin.tabs.resumDesc'),
    tresoreria: t('financeAdmin.tabs.tresoreriaDesc'),
    config: t('financeAdmin.tabs.configDesc'),
  }
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const allowedTabs: TabKey[] = ['graella', 'conciliacio', 'vendes', 'compres', 'despeses', 'liquidacio', 'resum', 'tresoreria', 'config']
  const activeTab: TabKey = allowedTabs.includes(rawTab as TabKey) ? (rawTab as TabKey) : 'graella'
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Report state (Resum P&L)
  const [reportMode, setReportMode] = useState<'emissio' | 'prorratejat'>('emissio')
  const [reportStart, setReportStart] = useState(() => `${new Date().getFullYear()}-01-01`)
  const [reportEnd, setReportEnd] = useState(() => new Date().toISOString().split('T')[0])

  // Cashflow state
  const [horizonDies, setHorizonDies] = useState(90)
  const [inclouEndarrerits, setInclouEndarrerits] = useState(true)

  // Dynamic Cashflow Window state (-X a +Y mesos, màx 12 mesos)
  const [cfPastMonths, setCfPastMonths] = useState(3)
  const [cfFutureMonths, setCfFutureMonths] = useState(6)

  // Graella Facturació Periòdica del Mes state
  const [graellaMes, setGraellaMes] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
  const [graellaOverrides, setGraellaOverrides] = useState<GraellaOverrides>({
    mes: '',
    selected: {},
    amounts: {},
    concepts: {}
  })
  const [graellaEmitting, setGraellaEmitting] = useState(false)
  const [graellaSuccess, setGraellaSuccess] = useState<EmetreGraellaResponse | null>(null)

  // Subtab configuració
  const [activeConfigSubtab, setActiveConfigSubtab] = useState<ConfigSubtabKey>('empresa')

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

  // Estat del filtre de Vendes (elevat per enllaç directe des de Liquidació)
  const [vendesStatusFilter, setVendesStatusFilter] = useState<VendesStatusFilter>('all')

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
  const [tancarLiquidacioModal, setTancarLiquidacioModal] = useState<TancarLiquidacioModalState | null>(null)

  // Previsualització d'emails de cobrament state
  const [emailPreviewModal, setEmailPreviewModal] = useState<EmailPreviewModalState | null>(null)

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
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errEmailPreview')))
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
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null)

  const [conciliarModal, setConciliarModal] = useState<ConciliarModalState | null>(null)

  const [impagatModal, setImpagatModal] = useState<ImpagatModalState | null>(null)

  const showNotify = useCallback((type: 'success' | 'error', text: string) => {
    setFeedback({ type, text })
    setTimeout(() => setFeedback(null), 4000)
  }, [])

  // TanStack Query data sources
  const mastersQuery = useQuery<FinanceMastersData>({
    queryKey: queryKeys.finances.masters(),
    queryFn: async () => {
      const [cfg, impList, serList, un, cl, pr, artList, coaches, comList, campsRes] = await Promise.all([
        getFinConfiguracio(),
        listFinImpostos(),
        listFinSeries(),
        listFinUnitatsNegoci(),
        listFinClients(),
        listFinProveidors(),
        listFinArticles(),
        getEntrenadorsList().catch(() => EMPTY_ENTRENADORS),
        listFinEntrenadorComissions().catch(() => EMPTY_COMISSIONS),
        listClubCamps().catch(() => EMPTY_CAMPS)
      ])
      return {
        config: cfg,
        impostos: impList || EMPTY_IMPOSTOS,
        series: serList || EMPTY_SERIES,
        unitats: un || EMPTY_UNITATS,
        clients: cl || EMPTY_CLIENTS,
        proveidors: pr || EMPTY_PROVEIDORS,
        articles: artList || EMPTY_ARTICLES,
        entrenadors: coaches || EMPTY_ENTRENADORS,
        comissions: comList || EMPTY_COMISSIONS,
        camps: campsRes || EMPTY_CAMPS
      }
    }
  })

  const facturesQuery = useQuery<FinFacturaVenda[]>({
    queryKey: queryKeys.finances.factures(),
    queryFn: () => listFinFacturesVenda(),
    enabled: activeTab === 'vendes'
  })

  const compresQuery = useQuery<FinCompra[]>({
    queryKey: queryKeys.finances.compres(),
    queryFn: () => listFinCompres(),
    enabled: activeTab === 'compres'
  })

  const despesesQuery = useQuery<FinDespesa[]>({
    queryKey: queryKeys.finances.despeses(),
    queryFn: () => listFinDespeses(),
    enabled: activeTab === 'despeses'
  })

  const reportQuery = useQuery<FinInformeResultats>({
    queryKey: queryKeys.finances.report(reportStart, reportEnd, reportMode),
    queryFn: () => getFinInformeResultats({ data_inici: reportStart, data_fi: reportEnd, mode: reportMode }),
    enabled: activeTab === 'resum'
  })

  const cashflowQuery = useQuery<FinCashflowForecast>({
    queryKey: queryKeys.finances.cashflow(horizonDies, inclouEndarrerits),
    queryFn: () => getFinCashflowForecast({ horitzo_dies: horizonDies, inclou_endarrerits: inclouEndarrerits }),
    enabled: activeTab === 'tresoreria'
  })

  const dynamicCashflowQuery = useQuery<DynamicCashflowForecast>({
    queryKey: queryKeys.finances.dynamicCashflow(cfPastMonths, cfFutureMonths),
    queryFn: () => getDynamicCashflow(cfPastMonths, cfFutureMonths),
    enabled: activeTab === 'tresoreria' && cfPastMonths + cfFutureMonths <= 12
  })

  const liquidacioQuery = useQuery<FinLiquidacioEntrenadorsResponse>({
    queryKey: queryKeys.finances.liquidacio(liquidacioMes, liquidacioModeCalcul),
    queryFn: () => getFinLiquidacioEntrenadors(liquidacioMes, liquidacioModeCalcul),
    enabled: activeTab === 'liquidacio'
  })

  const graellaQuery = useQuery<GraellaMesResponse>({
    queryKey: queryKeys.finances.graella(graellaMes),
    queryFn: () => getGraellaMes(graellaMes),
    enabled: activeTab === 'graella'
  })

  const config = mastersQuery.data?.config ?? null
  const unitats = mastersQuery.data?.unitats ?? EMPTY_UNITATS
  const series = mastersQuery.data?.series ?? EMPTY_SERIES
  const impostos = mastersQuery.data?.impostos ?? EMPTY_IMPOSTOS
  const articles = mastersQuery.data?.articles ?? EMPTY_ARTICLES
  const clients = mastersQuery.data?.clients ?? EMPTY_CLIENTS
  const proveidors = mastersQuery.data?.proveidors ?? EMPTY_PROVEIDORS
  const comissionsEntrenadors = mastersQuery.data?.comissions ?? EMPTY_COMISSIONS
  const entrenadorsList = mastersQuery.data?.entrenadors ?? EMPTY_ENTRENADORS
  const campsList = mastersQuery.data?.camps ?? EMPTY_CAMPS

  const factures = facturesQuery.data ?? EMPTY_FACTURES
  const compres = compresQuery.data ?? EMPTY_COMPRES
  const despeses = despesesQuery.data ?? EMPTY_DESPESES
  const reportData = reportQuery.data ?? null
  const cashflowData = cashflowQuery.data ?? null
  const dynamicCfData = dynamicCashflowQuery.data ?? null
  const dynamicCfLoading = dynamicCashflowQuery.isFetching
  const liquidacioData = liquidacioQuery.data ?? null
  const liquidacioLoading = liquidacioQuery.isFetching
  const graellaData = graellaQuery.data ?? null
  const graellaLoading = graellaQuery.isFetching

  const loading =
    mastersQuery.isFetching ||
    (activeTab === 'vendes' && facturesQuery.isFetching) ||
    (activeTab === 'compres' && compresQuery.isFetching) ||
    (activeTab === 'despeses' && despesesQuery.isFetching) ||
    (activeTab === 'resum' && reportQuery.isFetching) ||
    (activeTab === 'tresoreria' && (cashflowQuery.isFetching || dynamicCashflowQuery.isFetching)) ||
    (activeTab === 'liquidacio' && liquidacioQuery.isFetching) ||
    (activeTab === 'graella' && graellaQuery.isFetching)

  const activeQueryError = useMemo(() => {
    if (mastersQuery.isError) return getApiErrorMessage(mastersQuery.error, t('financeAdmin.msg.errLoadInitial'))
    if (activeTab === 'graella' && graellaQuery.isError) return getApiErrorMessage(graellaQuery.error, t('financeAdmin.msg.errLoadGrid'))
    if (activeTab === 'resum' && reportQuery.isError) return getApiErrorMessage(reportQuery.error, t('financeAdmin.msg.errLoadReport'))
    if (activeTab === 'tresoreria' && cashflowQuery.isError) return getApiErrorMessage(cashflowQuery.error, t('financeAdmin.msg.errLoadCashflow'))
    if (activeTab === 'tresoreria' && dynamicCashflowQuery.isError) return getApiErrorMessage(dynamicCashflowQuery.error, t('financeAdmin.msg.errLoadDynamicCf'))
    if (activeTab === 'vendes' && facturesQuery.isError) return getApiErrorMessage(facturesQuery.error, t('financeAdmin.msg.errLoadInvoices'))
    if (activeTab === 'compres' && compresQuery.isError) return getApiErrorMessage(compresQuery.error, t('financeAdmin.msg.errLoadPurchases'))
    if (activeTab === 'despeses' && despesesQuery.isError) return getApiErrorMessage(despesesQuery.error, t('financeAdmin.msg.errLoadExpenses'))
    if (activeTab === 'liquidacio' && liquidacioQuery.isError) return getApiErrorMessage(liquidacioQuery.error, t('financeAdmin.msg.errLoadSettlement'))
    return null
  }, [
    activeTab,
    mastersQuery.isError,
    mastersQuery.error,
    graellaQuery.isError,
    graellaQuery.error,
    reportQuery.isError,
    reportQuery.error,
    cashflowQuery.isError,
    cashflowQuery.error,
    dynamicCashflowQuery.isError,
    dynamicCashflowQuery.error,
    facturesQuery.isError,
    facturesQuery.error,
    compresQuery.isError,
    compresQuery.error,
    despesesQuery.isError,
    despesesQuery.error,
    liquidacioQuery.isError,
    liquidacioQuery.error,
    t
  ])

  // Cache-backed setters for FinanceConfigTab compatibility
  const setConfig: React.Dispatch<React.SetStateAction<FinConfiguracioEmpresa | null>> = useCallback(
    updater => {
      queryClient.setQueryData<FinanceMastersData>(queryKeys.finances.masters(), prev => {
        if (!prev) return prev
        const next = typeof updater === 'function' ? updater(prev.config) : updater
        return { ...prev, config: next }
      })
    },
    [queryClient]
  )

  const setClients: React.Dispatch<React.SetStateAction<FinClient[]>> = useCallback(
    updater => {
      queryClient.setQueryData<FinanceMastersData>(queryKeys.finances.masters(), prev => {
        if (!prev) return prev
        const next = typeof updater === 'function' ? updater(prev.clients) : updater
        return { ...prev, clients: next }
      })
    },
    [queryClient]
  )

  // Derived Graella selection/edits merged with local overrides
  const graellaSelected = useMemo(() => {
    const base: Record<string, boolean> = {}
    if (graellaData) {
      for (const it of graellaData.items) {
        base[it.id] = !it.pausat && !it.ja_emesa
      }
    }
    return graellaOverrides.mes === graellaMes ? { ...base, ...graellaOverrides.selected } : base
  }, [graellaData, graellaOverrides, graellaMes])

  const graellaCustomAmounts = useMemo(() => {
    const base: Record<string, number> = {}
    if (graellaData) {
      for (const it of graellaData.items) {
        base[it.id] = it.total_pvp
      }
    }
    return graellaOverrides.mes === graellaMes ? { ...base, ...graellaOverrides.amounts } : base
  }, [graellaData, graellaOverrides, graellaMes])

  const graellaCustomConcepts = useMemo(() => {
    const base: Record<string, string> = {}
    if (graellaData) {
      for (const it of graellaData.items) {
        base[it.id] = it.concepte
      }
    }
    return graellaOverrides.mes === graellaMes ? { ...base, ...graellaOverrides.concepts } : base
  }, [graellaData, graellaOverrides, graellaMes])

  const setGraellaSelected: React.Dispatch<React.SetStateAction<Record<string, boolean>>> = useCallback(
    updater => {
      setGraellaOverrides(prev => {
        const currentBase: Record<string, boolean> = {}
        if (graellaData) {
          for (const it of graellaData.items) {
            currentBase[it.id] = !it.pausat && !it.ja_emesa
          }
        }
        const current = prev.mes === graellaMes ? { ...currentBase, ...prev.selected } : currentBase
        const nextSelected = typeof updater === 'function' ? updater(current) : updater
        return prev.mes === graellaMes
          ? { ...prev, selected: nextSelected }
          : { mes: graellaMes, selected: nextSelected, amounts: {}, concepts: {} }
      })
    },
    [graellaData, graellaMes]
  )

  const setGraellaCustomAmounts: React.Dispatch<React.SetStateAction<Record<string, number>>> = useCallback(
    updater => {
      setGraellaOverrides(prev => {
        const currentBase: Record<string, number> = {}
        if (graellaData) {
          for (const it of graellaData.items) {
            currentBase[it.id] = it.total_pvp
          }
        }
        const current = prev.mes === graellaMes ? { ...currentBase, ...prev.amounts } : currentBase
        const nextAmounts = typeof updater === 'function' ? updater(current) : updater
        return prev.mes === graellaMes
          ? { ...prev, amounts: nextAmounts }
          : { mes: graellaMes, selected: {}, amounts: nextAmounts, concepts: {} }
      })
    },
    [graellaData, graellaMes]
  )

  const setGraellaCustomConcepts: React.Dispatch<React.SetStateAction<Record<string, string>>> = useCallback(
    updater => {
      setGraellaOverrides(prev => {
        const currentBase: Record<string, string> = {}
        if (graellaData) {
          for (const it of graellaData.items) {
            currentBase[it.id] = it.concepte
          }
        }
        const current = prev.mes === graellaMes ? { ...currentBase, ...prev.concepts } : currentBase
        const nextConcepts = typeof updater === 'function' ? updater(current) : updater
        return prev.mes === graellaMes
          ? { ...prev, concepts: nextConcepts }
          : { mes: graellaMes, selected: {}, amounts: {}, concepts: nextConcepts }
      })
    },
    [graellaData, graellaMes]
  )

  // Cache invalidation helpers
  const invalidateMasters = useCallback(
    () => queryClient.invalidateQueries({ queryKey: queryKeys.finances.masters() }),
    [queryClient]
  )
  const invalidateFactures = useCallback(
    () => queryClient.invalidateQueries({ queryKey: queryKeys.finances.factures() }),
    [queryClient]
  )
  const invalidateCompres = useCallback(
    () => queryClient.invalidateQueries({ queryKey: queryKeys.finances.compres() }),
    [queryClient]
  )
  const invalidateDespeses = useCallback(
    () => queryClient.invalidateQueries({ queryKey: queryKeys.finances.despeses() }),
    [queryClient]
  )
  const invalidateGraella = useCallback(
    (mes?: string) =>
      queryClient.invalidateQueries({
        queryKey: mes ? queryKeys.finances.graella(mes) : [...queryKeys.finances.all, 'graella']
      }),
    [queryClient]
  )
  const invalidateLiquidacio = useCallback(
    (mes?: string, mode?: string) =>
      queryClient.invalidateQueries({
        queryKey: mes && mode ? queryKeys.finances.liquidacio(mes, mode) : [...queryKeys.finances.all, 'liquidacio']
      }),
    [queryClient]
  )
  const invalidateDynamicCashflow = useCallback(
    () => queryClient.invalidateQueries({ queryKey: [...queryKeys.finances.all, 'dynamic-cashflow'] }),
    [queryClient]
  )

  const handleChangeFacturaEntrenador = async (facturaId: string, entrenadorId: string) => {
    try {
      const updated = await updateFinFacturaVendaEntrenador(facturaId, entrenadorId || null)
      queryClient.setQueryData<FinFacturaVenda[]>(queryKeys.finances.factures(), prev =>
        (prev ?? EMPTY_FACTURES).map(f => (f.id === facturaId ? updated : f))
      )
      showNotify('success', t('financeAdmin.msg.toastInvoiceCoachUpdated'))
      if (liquidacioData) void invalidateLiquidacio(liquidacioMes, liquidacioModeCalcul)
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errInvoiceCoachUpdate')))
    }
  }

  const handleToggleFacturaLiquidada = async (f: FinFacturaVenda) => {
    try {
      const nextVal = !f.liquidada
      const updated = await toggleFinFacturaVendaLiquidada(f.id, nextVal)
      queryClient.setQueryData<FinFacturaVenda[]>(queryKeys.finances.factures(), prev =>
        (prev ?? EMPTY_FACTURES).map(it => (it.id === f.id ? updated : it))
      )
      showNotify('success', nextVal ? t('financeAdmin.msg.toastInvoiceSettled') : t('financeAdmin.msg.toastInvoiceUnsettled'))
      if (liquidacioData) void invalidateLiquidacio(liquidacioMes, liquidacioModeCalcul)
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errInvoiceSettledUpdate')))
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
      showNotify('success', t('financeAdmin.msg.toastSettlementClosed'))
      setTancarLiquidacioModal(null)
      await Promise.all([invalidateLiquidacio(liquidacioMes, liquidacioModeCalcul), invalidateFactures()])
    } catch (err: unknown) {
      setTancarLiquidacioModal(prev => (prev ? { ...prev, saving: false } : null))
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errSettlementClose')))
    }
  }

  const handleReobrirLiquidacio = (liqId: string, coachNom: string, mes: string) => {
    setConfirmDialog({
      isOpen: true,
      title: t('financeAdmin.msg.reopenSettlementTitle'),
      message: t('financeAdmin.msg.reopenSettlementMsg', { coach: coachNom, month: mes }),
      confirmText: t('financeAdmin.msg.reopenSettlementConfirm'),
      cancelText: t('common.cancel'),
      variant: 'warning',
      onConfirm: async () => {
        try {
          await reobrirFinLiquidacioEntrenador(liqId)
          showNotify('success', t('financeAdmin.msg.toastSettlementReopened'))
          await Promise.all([invalidateLiquidacio(liquidacioMes, liquidacioModeCalcul), invalidateFactures()])
        } catch (err: unknown) {
          showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errSettlementReopen')))
        } finally {
          setConfirmDialog(null)
        }
      }
    })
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
          article_id: it.article_id || null,
          atleta_quota_id: it.atleta_quota_id || null
        }
      })

    if (selectedItems.length === 0) {
      showNotify('error', t('financeAdmin.msg.errGridNoSelection'))
      return
    }

    setConfirmDialog({
      isOpen: true,
      title: t('financeAdmin.msg.emitGridTitle'),
      message: t('financeAdmin.msg.emitGridMsg', { count: selectedItems.length, month: graellaMes }),
      confirmText: t('financeAdmin.msg.emitGridConfirm', { count: selectedItems.length }),
      cancelText: t('common.cancel'),
      variant: 'warning',
      onConfirm: async () => {
        try {
          setGraellaEmitting(true)
          const res = await emetreGraella({
            mes: graellaMes,
            items: selectedItems
          })
          setGraellaSuccess(res)
          setGraellaOverrides({ mes: '', selected: {}, amounts: {}, concepts: {} })
          showNotify('success', t('financeAdmin.msg.toastGridEmitted', { count: res.factures_creades, total: res.total_facturat.toFixed(2) }))
          await Promise.all([invalidateGraella(graellaMes), invalidateFactures()])
        } catch (err: unknown) {
          showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errEmitGrid')))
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
      showNotify('success', t('financeAdmin.msg.toastRecurringGenerated', { count: res.despeses_creades, month: graellaMes }))
      void invalidateDespeses()
      if (activeTab === 'tresoreria') void invalidateDynamicCashflow()
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errGenerateRecurring')))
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
      showNotify('error', t('financeAdmin.msg.errSelectInvoiceArticle'))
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
      showNotify('success', newFactura.emetre_directe ? t('financeAdmin.msg.toastInvoiceIssued') : t('financeAdmin.msg.toastInvoiceDraftCreated'))
      setShowFacturaModal(false)
      void invalidateFactures()
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errCreateInvoice')))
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
    } catch {
      showNotify('error', t('financeAdmin.msg.errLoadPayments'))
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
      showNotify('success', updated.estat_cobrament === 'pagada' ? t('financeAdmin.msg.toastInvoicePaidFull') : t('financeAdmin.msg.toastPartialPaymentSaved'))
      void invalidateFactures()
      if (activeTab === 'liquidacio') void invalidateLiquidacio(liquidacioMes, liquidacioModeCalcul)
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errRegisterPayment')))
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
      showNotify('success', t('financeAdmin.msg.toastPaymentDeleted'))
      void invalidateFactures()
      if (activeTab === 'liquidacio') void invalidateLiquidacio(liquidacioMes, liquidacioModeCalcul)
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errDeletePayment')))
    }
  }

  const handleEmetreFactura = (id: string, numeroComplet?: string) => {
    setConfirmDialog({
      isOpen: true,
      title: t('financeAdmin.msg.emitInvoiceTitle'),
      message: t('financeAdmin.msg.emitInvoiceMsg', { num: numeroComplet ? `"${numeroComplet}"` : '' }),
      confirmText: t('financeAdmin.msg.emitInvoiceConfirm'),
      cancelText: t('common.cancel'),
      variant: 'warning',
      onConfirm: async () => {
        try {
          await emetreFinFacturaVenda(id)
          showNotify('success', t('financeAdmin.msg.toastInvoiceEmitOk'))
          void invalidateFactures()
        } catch (err: unknown) {
          showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errEmitInvoice')))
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
      showNotify('success', t('financeAdmin.msg.toastReconciledCash'))
      setConciliarModal(null)
      void invalidateFactures()
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errReconcileInvoice')))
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
        motiu_impagament: impagatModal.motiu || t('financeAdmin.msg.noReasonSpecified')
      })
      showNotify('success', t('financeAdmin.msg.toastMarkedUnpaid'))
      setImpagatModal(null)
      void invalidateFactures()
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errMarkUnpaid')))
    }
  }

  const handleCrearAbonament = async () => {
    if (!showAbonamentModal || !abonamentMotiu) return
    try {
      await crearAbonamentFinFacturaVenda(showAbonamentModal, {
        motiu_rectificacio: abonamentMotiu,
        emetre_directe: true
      })
      showNotify('success', t('financeAdmin.msg.toastCreditNoteIssued'))
      setShowAbonamentModal(null)
      setAbonamentMotiu('')
      void invalidateFactures()
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errCreateCreditNote')))
    }
  }

  const handleDeleteFactura = (id: string, numeroComplet?: string) => {
    setConfirmDialog({
      isOpen: true,
      title: t('financeAdmin.msg.deleteDraftTitle'),
      message: t('financeAdmin.msg.deleteDraftMsg', { num: numeroComplet ? `"${numeroComplet}"` : '' }),
      confirmText: t('financeAdmin.msg.deleteDraftConfirm'),
      cancelText: t('common.cancel'),
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteFinFacturaVenda(id)
          showNotify('success', t('financeAdmin.msg.toastDraftDeleted'))
          void invalidateFactures()
        } catch (err: unknown) {
          showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errDeleteDraft')))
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
        showNotify('success', t('financeAdmin.msg.toastPurchaseUpdated'))
      } else {
        await createFinCompra(payload)
        showNotify('success', t('financeAdmin.msg.toastPurchaseCreated'))
      }
      setShowCompraModal(false)
      void invalidateCompres()
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errSavePurchase')))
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
      showNotify('success', nextEstat === 'pagada' ? t('financeAdmin.msg.toastPurchasePaid') : t('financeAdmin.msg.toastPurchasePending'))
      void invalidateCompres()
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errTogglePurchase')))
    }
  }

  const handleDeleteCompra = (id: string) => {
    setConfirmDialog({
      isOpen: true,
      title: t('financeAdmin.msg.deletePurchaseTitle'),
      message: t('financeAdmin.msg.deletePurchaseMsg'),
      confirmText: t('common.delete'),
      cancelText: t('common.cancel'),
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteFinCompra(id)
          showNotify('success', t('financeAdmin.msg.toastPurchaseDeleted'))
          void invalidateCompres()
        } catch (err: unknown) {
          showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errDeletePurchase')))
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
        showNotify('success', t('financeAdmin.msg.toastExpenseUpdated'))
      } else {
        await createFinDespesa(payload)
        showNotify('success', t('financeAdmin.msg.toastExpenseCreated'))
      }
      setShowDespesaModal(false)
      void invalidateDespeses()
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errSaveExpense')))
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
      showNotify('success', nextEstat === 'pagada' ? t('financeAdmin.msg.toastExpensePaid') : t('financeAdmin.msg.toastExpensePending'))
      void invalidateDespeses()
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errToggleExpense')))
    }
  }

  const handleDeleteDespesa = (id: string) => {
    setConfirmDialog({
      isOpen: true,
      title: t('financeAdmin.msg.deleteExpenseTitle'),
      message: t('financeAdmin.msg.deleteExpenseMsg'),
      confirmText: t('common.delete'),
      cancelText: t('common.cancel'),
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteFinDespesa(id)
          showNotify('success', t('financeAdmin.msg.toastExpenseDeleted'))
          void invalidateDespeses()
        } catch (err: unknown) {
          showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errDeleteExpense')))
        } finally {
          setConfirmDialog(null)
        }
      }
    })
  }

  const handleGenerarRecurrentsMesDespeses = async () => {
    try {
      const res = await generarDespesesRecurrentsMes(graellaMes)
      showNotify('success', t('financeAdmin.msg.toastRecurringGenerated', { count: res.despeses_creades, month: graellaMes }))
      void invalidateDespeses()
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errGenerateRecurring')))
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
        showNotify('success', t('financeAdmin.msg.toastUnitUpdated'))
      } else {
        await createFinUnitatNegoci(payload)
        showNotify('success', t('financeAdmin.msg.toastUnitCreated'))
      }
      setShowUnitatModal(false)
      await invalidateMasters()
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errSaveUnit')))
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
        showNotify('success', t('financeAdmin.msg.toastSeriesUpdated'))
      } else {
        await createFinSerie(newSerie)
        showNotify('success', t('financeAdmin.msg.toastSeriesCreated'))
      }
      setShowSerieModal(false)
      await invalidateMasters()
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errSaveSeries')))
    }
  }

  const handleRolloverSeries = (targetYear: number) => {
    setConfirmDialog({
      isOpen: true,
      title: t('financeAdmin.config.series.rolloverConfirmTitle', { year: targetYear }),
      message: t('financeAdmin.config.series.rolloverConfirmMsg', { year: targetYear }),
      confirmText: t('financeAdmin.config.series.rolloverConfirmBtn', { year: targetYear }),
      cancelText: t('common.cancel'),
      variant: 'info',
      onConfirm: async () => {
        try {
          const res = await rolloverFinSeriesAny(targetYear)
          if (res.series_creades.length > 0 || res.unitats_actualitzades > 0) {
            showNotify('success', t('financeAdmin.config.series.rolloverToastOk', {
              year: targetYear,
              created: res.series_creades.length,
              updated: res.unitats_actualitzades,
              open: res.series_anteriors_obertes,
              source: res.source_year
            }))
          } else {
            showNotify('success', t('financeAdmin.config.series.rolloverToastAlready', { year: targetYear }))
          }
          await invalidateMasters()
        } catch (err: unknown) {
          showNotify('error', getApiErrorMessage(err, t('financeAdmin.config.series.rolloverErr')))
        } finally {
          setConfirmDialog(null)
        }
      }
    })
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
        showNotify('success', t('financeAdmin.msg.toastTaxUpdated'))
      } else {
        await createFinImpost(newImpost)
        showNotify('success', t('financeAdmin.msg.toastTaxCreated'))
      }
      setShowImpostModal(false)
      await invalidateMasters()
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errSaveTax')))
    }
  }

  const handleDeleteImpost = (id: string, nom?: string) => {
    setConfirmDialog({
      isOpen: true,
      title: t('financeAdmin.msg.deleteTaxTitle'),
      message: t('financeAdmin.msg.deleteTaxMsg', { name: nom ? `"${nom}"` : '' }),
      confirmText: t('common.delete'),
      cancelText: t('common.cancel'),
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteFinImpost(id)
          showNotify('success', t('financeAdmin.msg.toastTaxDeleted'))
          await invalidateMasters()
        } catch (err: unknown) {
          showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errDeleteTax')))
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
        showNotify('success', t('financeAdmin.msg.toastArticleUpdated'))
      } else {
        await createFinArticle(payload)
        showNotify('success', t('financeAdmin.msg.toastArticleCreated'))
      }
      setShowArticleModal(false)
      await invalidateMasters()
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errSaveArticle')))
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
      showNotify('error', t('financeAdmin.msg.errSelectOriginCoach'))
      return
    }
    if (newComissio.tipus_beneficiari === 'entrenador') {
      if (!newComissio.entrenador_beneficiari_id) {
        showNotify('error', t('financeAdmin.msg.errSelectTargetCoach'))
        return
      }
      if (newComissio.entrenador_beneficiari_id === newComissio.entrenador_origen_id) {
        showNotify('error', t('financeAdmin.msg.errSameCoach'))
        return
      }
    }
    if (newComissio.ambit === 'unitat_negoci' && !newComissio.unitat_negoci_id) {
      showNotify('error', t('financeAdmin.msg.errSelectCommissionUnit'))
      return
    }
    if (newComissio.ambit === 'article' && !newComissio.article_id) {
      showNotify('error', t('financeAdmin.msg.errSelectCommissionArticle'))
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
        showNotify('success', t('financeAdmin.msg.toastCommissionUpdated'))
      } else {
        await createFinEntrenadorComissio(payload)
        showNotify('success', t('financeAdmin.msg.toastCommissionCreated'))
      }
      setShowComissioModal(false)
      await invalidateMasters()
      if (liquidacioData) void invalidateLiquidacio(liquidacioMes, liquidacioModeCalcul)
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errSaveCommission')))
    }
  }

  const handleDeleteComissio = (c: FinEntrenadorComissio) => {
    const desti = c.tipus_beneficiari === 'estructura' ? t('financeAdmin.msg.structureCompany') : (c.entrenador_beneficiari_nom || t('financeAdmin.msg.coachFallback'))
    setConfirmDialog({
      isOpen: true,
      title: t('financeAdmin.msg.deleteCommissionTitle'),
      message: t('financeAdmin.msg.deleteCommissionMsg', {
        pct: c.percentatge,
        origin: c.entrenador_origen_nom || t('financeAdmin.msg.coachFallback'),
        target: desti
      }),
      confirmText: t('financeAdmin.msg.deleteCommissionConfirm'),
      cancelText: t('common.cancel'),
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteFinEntrenadorComissio(c.id)
          showNotify('success', t('financeAdmin.msg.toastCommissionDeleted'))
          await invalidateMasters()
          if (liquidacioData) void invalidateLiquidacio(liquidacioMes, liquidacioModeCalcul)
        } catch (err: unknown) {
          showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errDeleteCommission')))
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
        showNotify('success', t('financeAdmin.msg.toastClientUpdated'))
      } else {
        await createFinClient(newClient)
        showNotify('success', t('financeAdmin.msg.toastClientCreated'))
      }
      setShowClientModal(false)
      await invalidateMasters()
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errSaveClient')))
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
        showNotify('success', t('financeAdmin.msg.toastSupplierUpdated'))
      } else {
        await createFinProveidor(newProveidor)
        showNotify('success', t('financeAdmin.msg.toastSupplierCreated'))
      }
      setShowProveidorModal(false)
      await invalidateMasters()
    } catch (err: unknown) {
      showNotify('error', getApiErrorMessage(err, t('financeAdmin.msg.errSaveSupplier')))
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
      showNotify('success', t('financeAdmin.msg.toastFileAttached'))
    } catch {
      showNotify('error', t('financeAdmin.msg.errUploadFile'))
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
            <span className="text-text-secondary font-semibold">{t('financeAdmin.header.breadcrumbAdmin')}</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md font-bold border border-emerald-200/60">
              {TAB_TITLES[activeTab]}
            </span>
            {loading && (
              <span className="text-xs text-slate-400 flex items-center gap-1 ml-2">
                <RefreshCw className="w-3 h-3 animate-spin text-emerald-600" /> {t('financeAdmin.header.loading')}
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
              { k: 'graella', label: t('financeAdmin.tabs.pillGraella') },
              { k: 'conciliacio', label: t('financeAdmin.tabs.pillConciliacio') },
              { k: 'vendes', label: t('financeAdmin.tabs.pillVendes') },
              { k: 'compres', label: t('financeAdmin.tabs.pillCompres') },
              { k: 'despeses', label: t('financeAdmin.tabs.pillDespeses') },
              { k: 'liquidacio', label: t('financeAdmin.tabs.pillLiquidacio') }
            ] as Array<{ k: TabKey; label: string }>
          ).map(tabItem => (
            <button
              key={tabItem.k}
              type="button"
              onClick={() => setSearchParams({ tab: tabItem.k })}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === tabItem.k
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tabItem.label}
            </button>
          ))}
        </div>
      </div>

      {/* Query Error Banner */}
      {activeQueryError && (
        <div className="glass-card p-3.5 border-rose-200 bg-rose-50 text-rose-800 text-xs font-bold flex items-center justify-between gap-3">
          <span>{activeQueryError}</span>
          <button
            type="button"
            onClick={() => void queryClient.invalidateQueries({ queryKey: queryKeys.finances.all })}
            aria-label={t('common.retry', { defaultValue: 'Retry' })}
            className="p-1.5 bg-white border border-rose-200 rounded-lg text-rose-700 hover:bg-rose-100"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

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
          onRefreshMasters={invalidateMasters}
        />
      )}

      {/* TAB 0: ⚡ GRAELLA DE FACTURACIÓ PERIÒDICA DEL MES */}
      {activeTab === 'graella' && (
        <FinanceGraellaTab
          graellaMes={graellaMes}
          onChangeMes={mes => {
            setGraellaMes(mes)
            setGraellaSuccess(null)
            setGraellaOverrides({ mes: '', selected: {}, amounts: {}, concepts: {} })
          }}
          onRefresh={() => void invalidateGraella(graellaMes)}
          onGenerarDespesesRecurrents={handleGenerarDespesesRecurrents}
          graellaData={graellaData}
          graellaLoading={graellaLoading}
          graellaEmitting={graellaEmitting}
          graellaSuccess={graellaSuccess}
          graellaSelected={graellaSelected}
          setGraellaSelected={setGraellaSelected}
          graellaCustomAmounts={graellaCustomAmounts}
          setGraellaCustomAmounts={setGraellaCustomAmounts}
          graellaCustomConcepts={graellaCustomConcepts}
          setGraellaCustomConcepts={setGraellaCustomConcepts}
          onEmetreGraella={handleEmetreGraella}
          onGoToVendes={() => setSearchParams({ tab: 'vendes' })}
        />
      )}

      {/* TAB 1: RESUM ANALÍTIC (P&L) */}
      {activeTab === 'resum' && (
        <FinanceResumTab
          reportMode={reportMode}
          setReportMode={setReportMode}
          reportStart={reportStart}
          setReportStart={setReportStart}
          reportEnd={reportEnd}
          setReportEnd={setReportEnd}
          reportData={reportData}
        />
      )}

      {/* TAB 2: PREVISIÓ DE CAIXA (CASHFLOW) */}
      {activeTab === 'tresoreria' && (
        <FinanceTresoreriaTab
          dateLocale={dateLocale}
          cfPastMonths={cfPastMonths}
          cfFutureMonths={cfFutureMonths}
          onChangePastMonths={val => {
            if (val + cfFutureMonths > 12) {
              showNotify('error', t('financeAdmin.msg.errCashflowWindow'))
              return
            }
            setCfPastMonths(val)
          }}
          onChangeFutureMonths={val => {
            if (cfPastMonths + val > 12) {
              showNotify('error', t('financeAdmin.msg.errCashflowWindow'))
              return
            }
            setCfFutureMonths(val)
          }}
          dynamicCfData={dynamicCfData}
          dynamicCfLoading={dynamicCfLoading}
          cashflowData={cashflowData}
          horizonDies={horizonDies}
          setHorizonDies={setHorizonDies}
          inclouEndarrerits={inclouEndarrerits}
          setInclouEndarrerits={setInclouEndarrerits}
        />
      )}

      {/* TAB 3: VENDES & FACTURES */}
      {activeTab === 'vendes' && (
        <FinanceVendesTab
          factures={factures}
          clients={clients}
          entrenadorsList={entrenadorsList}
          articles={articles}
          statusFilter={vendesStatusFilter}
          setStatusFilter={setVendesStatusFilter}
          onOpenCreateModal={openCreateFacturaModal}
          onDeleteFactura={handleDeleteFactura}
          onConciliarFactura={handleConciliarFactura}
          onMarcarImpagada={handleMarcarImpagada}
          onOpenAbonamentModal={(facturaId, defaultMotiu) => {
            setShowAbonamentModal(facturaId)
            setAbonamentMotiu(defaultMotiu)
          }}
          onChangeFacturaEntrenador={handleChangeFacturaEntrenador}
          onToggleFacturaLiquidada={handleToggleFacturaLiquidada}
          onEmetreFactura={handleEmetreFactura}
          onOpenCobramentsModal={openCobramentsModal}
          onNotify={showNotify}
        />
      )}

      {/* TAB 4: COMPRES & PROVEÏDORS */}
      {activeTab === 'compres' && (
        <FinanceCompresTab
          compres={compres}
          proveidors={proveidors}
          articles={articles}
          onOpenCreateCompra={openCreateCompra}
          onOpenEditCompra={openEditCompra}
          onTogglePagamentCompra={handleTogglePagamentCompra}
          onDeleteCompra={handleDeleteCompra}
        />
      )}

      {/* TAB 5: DESPESES OPERATIVES */}
      {activeTab === 'despeses' && (
        <FinanceDespesesTab
          despeses={despeses}
          graellaMes={graellaMes}
          onGenerarRecurrentsMes={handleGenerarRecurrentsMesDespeses}
          onOpenCreateDespesa={openCreateDespesa}
          onOpenEditDespesa={openEditDespesa}
          onTogglePagamentDespesa={handleTogglePagamentDespesa}
          onDeleteDespesa={handleDeleteDespesa}
        />
      )}

      {/* TAB 6: LIQUIDACIÓ PER ENTRENADOR */}
      {activeTab === 'liquidacio' && (
        <FinanceLiquidacioTab
          liquidacioMes={liquidacioMes}
          liquidacioModeCalcul={liquidacioModeCalcul}
          liquidacioData={liquidacioData}
          liquidacioLoading={liquidacioLoading}
          comissionsEntrenadors={comissionsEntrenadors}
          onChangeMode={mode => {
            setLiquidacioModeCalcul(mode)
          }}
          onChangeMes={mes => {
            setLiquidacioMes(mes)
          }}
          onRefresh={() => void invalidateLiquidacio(liquidacioMes, liquidacioModeCalcul)}
          onOpenCreateComissio={openCreateComissio}
          onOpenEditComissio={openEditComissio}
          onOpenTancarLiquidacio={setTancarLiquidacioModal}
          onReobrirLiquidacio={handleReobrirLiquidacio}
          onGoToVendesDrafts={() => {
            setVendesStatusFilter('esborrany')
            setSearchParams({ tab: 'vendes' })
          }}
          onGoToConfigComissions={() => {
            setSearchParams({ tab: 'config' })
            setActiveConfigSubtab('comissions')
          }}
        />
      )}

      {/* TAB 8: CONFIGURACIÓ & MESTRES */}
      {activeTab === 'config' && (
        <FinanceConfigTab
          activeConfigSubtab={activeConfigSubtab}
          setActiveConfigSubtab={setActiveConfigSubtab}
          config={config}
          setConfig={setConfig}
          unitats={unitats}
          series={series}
          impostos={impostos}
          articles={articles}
          clients={clients}
          setClients={setClients}
          proveidors={proveidors}
          comissionsEntrenadors={comissionsEntrenadors}
          entrenadorsList={entrenadorsList}
          onNotify={showNotify}
          onRequestConfirm={setConfirmDialog}
          onOpenEmailPreview={openEmailPreview}
          onOpenCreateUnitat={openCreateUnitat}
          onOpenEditUnitat={openEditUnitat}
          onOpenCreateSerie={openCreateSerie}
          onOpenEditSerie={openEditSerie}
          onRolloverSeries={handleRolloverSeries}
          onOpenCreateImpost={openCreateImpost}
          onOpenEditImpost={openEditImpost}
          onDeleteImpost={handleDeleteImpost}
          onOpenCreateArticle={openCreateArticle}
          onOpenEditArticle={openEditArticle}
          onOpenCreateComissio={openCreateComissio}
          onOpenEditComissio={openEditComissio}
          onDeleteComissio={handleDeleteComissio}
          onOpenCreateClient={openCreateClient}
          onOpenEditClient={openEditClient}
          onOpenCreateProveidor={openCreateProveidor}
          onOpenEditProveidor={openEditProveidor}
        />
      )}

      <FinanceOperationsModals
        clients={clients}
        proveidors={proveidors}
        articles={articles}
        unitats={unitats}
        entrenadorsList={entrenadorsList}
        campsList={campsList}
        uploadingFile={uploadingFile}
        onFileUpload={handleFileUpload}
        showFacturaModal={showFacturaModal}
        setShowFacturaModal={setShowFacturaModal}
        newFactura={newFactura}
        setNewFactura={setNewFactura}
        onSelectFacturaArticle={handleSelectFacturaArticle}
        onCreateFactura={handleCreateFactura}
        showAbonamentModal={showAbonamentModal}
        setShowAbonamentModal={setShowAbonamentModal}
        abonamentMotiu={abonamentMotiu}
        setAbonamentMotiu={setAbonamentMotiu}
        onCrearAbonament={handleCrearAbonament}
        showCompraModal={showCompraModal}
        setShowCompraModal={setShowCompraModal}
        editingCompraId={editingCompraId}
        newCompra={newCompra}
        setNewCompra={setNewCompra}
        onSelectCompraArticle={handleSelectCompraArticle}
        onSaveCompra={handleSaveCompra}
        showDespesaModal={showDespesaModal}
        setShowDespesaModal={setShowDespesaModal}
        editingDespesaId={editingDespesaId}
        newDespesa={newDespesa}
        setNewDespesa={setNewDespesa}
        onSaveDespesa={handleSaveDespesa}
      />

      <FinanceMastersModals
        series={series}
        unitats={unitats}
        articles={articles}
        entrenadorsList={entrenadorsList}
        showUnitatModal={showUnitatModal}
        setShowUnitatModal={setShowUnitatModal}
        editingUnitatId={editingUnitatId}
        newUnitat={newUnitat}
        setNewUnitat={setNewUnitat}
        onSaveUnitat={handleSaveUnitat}
        showSerieModal={showSerieModal}
        setShowSerieModal={setShowSerieModal}
        editingSerieId={editingSerieId}
        newSerie={newSerie}
        setNewSerie={setNewSerie}
        onSaveSerie={handleSaveSerie}
        showImpostModal={showImpostModal}
        setShowImpostModal={setShowImpostModal}
        editingImpostId={editingImpostId}
        newImpost={newImpost}
        setNewImpost={setNewImpost}
        onSaveImpost={handleSaveImpost}
        showArticleModal={showArticleModal}
        setShowArticleModal={setShowArticleModal}
        editingArticleId={editingArticleId}
        newArticle={newArticle}
        setNewArticle={setNewArticle}
        onSaveArticle={handleSaveArticle}
        showComissioModal={showComissioModal}
        setShowComissioModal={setShowComissioModal}
        editingComissioId={editingComissioId}
        newComissio={newComissio}
        setNewComissio={setNewComissio}
        onSaveComissio={handleSaveComissio}
        showClientModal={showClientModal}
        setShowClientModal={setShowClientModal}
        editingClientId={editingClientId}
        newClient={newClient}
        setNewClient={setNewClient}
        onSaveClient={handleSaveClient}
        showProveidorModal={showProveidorModal}
        setShowProveidorModal={setShowProveidorModal}
        editingProveidorId={editingProveidorId}
        newProveidor={newProveidor}
        setNewProveidor={setNewProveidor}
        onSaveProveidor={handleSaveProveidor}
      />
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

      <FinanceWorkflowModals
        conciliarModal={conciliarModal}
        setConciliarModal={setConciliarModal}
        onSubmitConciliar={submitConciliarFactura}
        impagatModal={impagatModal}
        setImpagatModal={setImpagatModal}
        onSubmitImpagat={submitMarcarImpagada}
        cobramentsModal={cobramentsModal}
        setCobramentsModal={setCobramentsModal}
        cobramentsList={cobramentsList}
        cobramentsLoading={cobramentsLoading}
        newCobrament={newCobrament}
        setNewCobrament={setNewCobrament}
        onAddCobrament={handleAddCobrament}
        onDeleteCobrament={handleDeleteCobrament}
        emailPreviewModal={emailPreviewModal}
        setEmailPreviewModal={setEmailPreviewModal}
        onOpenEmailPreview={openEmailPreview}
        tancarLiquidacioModal={tancarLiquidacioModal}
        setTancarLiquidacioModal={setTancarLiquidacioModal}
        liquidacioMes={liquidacioMes}
        liquidacioModeCalcul={liquidacioModeCalcul}
        onConfirmTancarLiquidacio={handleConfirmTancarLiquidacio}
      />
    </div>
  )
}
