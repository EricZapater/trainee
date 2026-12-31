import api from './client'

export interface FinConfiguracioEmpresa {
  id: number
  rao_social: string
  nom_comercial: string
  nif_cif: string
  adreca: string
  cp: string
  poblacio: string
  provincia: string
  pais: string
  email_administracio: string
  telefon: string
  iban_principal: string
  logo_url: string
  peu_legal: string
  iva_defecte: number
  irpf_defecte_vendes: number
  irpf_defecte_compres: number
  saldo_inicial: number
  data_tall_saldo: string
  dia_limit_pagament?: number
  avisos_impagament_actius?: boolean
  updated_at?: string
}

export interface FinImpost {
  id: string
  nom: string
  tipus: 'iva' | 'irpf'
  percentatge: number
  causa_exempcio: string
  per_defecte: boolean
  actiu: boolean
}

export interface FinSerie {
  id: string
  codi: string
  descripcio: string
  tipus: 'ordinaria' | 'rectificativa'
  any_fiscal: number
  prefix: string
  ultim_numero: number
  activa: boolean
  serie_origen_id?: string | null
}

export interface FinSeriesRolloverResult {
  target_year: number
  source_year: number
  series_creades: FinSerie[]
  series_existents: number
  unitats_actualitzades: number
  series_anteriors_obertes: number
}

export interface FinUnitatNegoci {
  id: string
  codi: string
  nom: string
  descripcio: string
  serie_defecte_id?: string | null
  serie_codi?: string
  comissionable?: boolean
  activa: boolean
  ordre: number
}

export interface FinClient {
  id: string
  usuari_id?: string | null
  usuari_nom?: string
  nom_fiscal: string
  tipus_id_fiscal: string
  nif_cif: string
  adreca: string
  cp: string
  poblacio: string
  provincia: string
  pais: string
  email: string
  telefon: string
  notes: string
  actiu: boolean
}

export interface FinProveidor {
  id: string
  nom_fiscal: string
  nif_cif: string
  adreca: string
  cp: string
  poblacio: string
  provincia: string
  pais: string
  iban: string
  email: string
  telefon: string
  iva_defecte: number
  irpf_defecte: number
  unitat_negoci_defecte_id?: string | null
  entrenador_defecte_id?: string | null
  unitat_negoci_nom?: string
  entrenador_nom?: string
  notes: string
  actiu: boolean
}

export interface FinArticle {
  id: string
  codi: string
  nom: string
  descripcio: string
  tipus?: 'venda' | 'compra' | 'ambdos'
  categoria: string
  es_recurrent?: boolean
  periodicitat_mesos?: 1 | 3 | 6 | 12
  unitat_negoci_id: string
  unitat_negoci_nom?: string
  preu_base: number
  preu_final: number
  iva_percentatge: number
  irpf_percentatge: number
  causa_exempcio: string
  comissionable?: boolean
  actiu: boolean
}

export interface FinSubscripcio {
  id: string
  client_id: string
  client_nom?: string
  article_id: string
  article_nom?: string
  unitat_negoci_id: string
  unitat_negoci_nom?: string
  entrenador_id?: string | null
  entrenador_nom?: string
  periodicitat_mesos: 1 | 3 | 6 | 12
  concepte_personalitzat: string
  base_imposable: number
  iva_percentatge: number
  irpf_percentatge: number
  dies_venciment: number
  data_inici: string
  propera_data_facturacio: string
  data_fi?: string | null
  activa: boolean
}

export interface FinPlaCampFita {
  id: string
  pla_camp_id: string
  ordre: number
  concepte_fita: string
  data_prevista: string
  base_imposable: number
  iva_percentatge: number
  irpf_percentatge: number
  factura_id?: string | null
  factura_numero?: string
  factura_estat?: string
}

export interface FinPlaCamp {
  id: string
  client_id: string
  client_nom?: string
  article_id?: string | null
  article_nom?: string
  unitat_negoci_id: string
  unitat_negoci_nom?: string
  entrenador_id?: string | null
  entrenador_nom?: string
  titol_camp: string
  periode_camp_inici: string
  periode_camp_fi: string
  total_base_pactada: number
  iva_percentatge: number
  irpf_percentatge: number
  estat: string
  notes: string
  fites: FinPlaCampFita[]
}

export interface FinFacturaVenda {
  id: string
  serie_id?: string | null
  serie_codi?: string
  numero_seq?: number | null
  numero_complet?: string | null
  tipus_factura: 'F1' | 'R1'
  estat_document: 'esborrany' | 'emesa'
  client_id: string
  client_nom?: string
  client_nif?: string
  subscripcio_id?: string | null
  fita_camp_id?: string | null
  factura_origen_id?: string | null
  factura_origen_num?: string
  motiu_rectificacio: string
  unitat_negoci_id: string
  unitat_negoci_nom?: string
  entrenador_id?: string | null
  entrenador_nom?: string
  article_id?: string | null
  article_nom?: string
  concepte: string
  descripcio_detall: string
  base_imposable: number
  iva_percentatge: number
  causa_exempcio: string
  iva_import: number
  irpf_percentatge: number
  irpf_import: number
  total_factura: number
  import_cobrat: number
  import_pendent: number
  data_emissio: string
  data_venciment: string
  periode_inici: string
  periode_fi: string
  estat_cobrament: 'pendent' | 'parcial' | 'pagada' | 'impagada' | 'compensada'
  data_conciliacio?: string | null
  data_impagament?: string | null
  motiu_impagament: string
  notes_tresoreria: string
  liquidada?: boolean
  liquidacio_id?: string | null
  liquidada_at?: string | null
  emesa_at?: string
  training_camp_id?: string | null
  training_camp_titol?: string
}

export interface FinFacturaCobrament {
  id: string
  factura_id: string
  data_cobrament: string
  import: number
  metode_pagament: string
  notes: string
  created_by?: string | null
  created_at: string
}

export interface FinCompra {
  id: string
  proveidor_id: string
  proveidor_nom?: string
  proveidor_nif?: string
  num_factura_proveidor: string
  unitat_negoci_id?: string | null
  unitat_negoci_nom?: string
  entrenador_id?: string | null
  entrenador_nom?: string
  article_id?: string | null
  article_nom?: string
  concepte: string
  base_imposable: number
  iva_percentatge: number
  iva_import: number
  irpf_percentatge: number
  irpf_import: number
  total_pagar: number
  data_emissio: string
  data_venciment: string
  periode_inici: string
  periode_fi: string
  estat_pagament: 'pendent' | 'pagada' | 'impagada'
  data_conciliacio?: string | null
  fitxer_adjunt_path: string
  notes: string
  training_camp_id?: string | null
  training_camp_titol?: string
}

export interface FinDespesa {
  id: string
  categoria: string
  beneficiari_nom: string
  concepte: string
  unitat_negoci_id?: string | null
  unitat_negoci_nom?: string
  entrenador_id?: string | null
  entrenador_nom?: string
  import_total: number
  es_recurrent?: boolean
  dia_mes_generacio?: number
  data_devengo: string
  data_venciment: string
  periode_inici: string
  periode_fi: string
  estat_pagament: 'pendent' | 'pagada'
  data_conciliacio?: string | null
  fitxer_adjunt_path: string
  notes: string
  training_camp_id?: string | null
  training_camp_titol?: string
}

export interface FinRecurrentSortida {
  id: string
  tipus_desti: 'compra' | 'despesa'
  proveidor_id?: string | null
  proveidor_nom?: string
  categoria_despesa: string
  beneficiari_nom: string
  concepte: string
  unitat_negoci_id: string
  unitat_negoci_nom?: string
  entrenador_id?: string | null
  entrenador_nom?: string
  periodicitat_mesos: number
  base_o_import: number
  iva_percentatge: number
  irpf_percentatge: number
  dies_venciment: number
  propera_data: string
  data_fi?: string | null
  actiu: boolean
}

export interface FinAnalyticalRow {
  group_id: string
  group_nom: string
  sub_group_id?: string
  sub_group_nom?: string
  vendes_base: number
  compres_base: number
  despeses_import: number
  resultat_net: number
  marge_pct: number
}

export interface FinInformeResultats {
  data_inici: string
  data_fi: string
  mode: 'emissio' | 'prorratejat'
  total_vendes: number
  total_compres: number
  total_despeses: number
  resultat_global: number
  marge_global_pct: number
  iva_repercutit: number
  iva_suportat: number
  irpf_retingut_compres: number
  irpf_suportat_vendes: number
  per_unitat_negoci: FinAnalyticalRow[]
  per_entrenador: FinAnalyticalRow[]
  matriu_creuada: FinAnalyticalRow[]
}

export interface FinCashflowItem {
  data: string
  tipus: 'entrada' | 'sortida'
  origen: string
  concepte: string
  tercer: string
  unitat_negoci: string
  import_liquid: number
  endarrerit: boolean
  referencia_id?: string
}

export interface FinCashflowMonthBucket {
  mes: string
  saldo_inicial: number
  entrades: number
  sortides: number
  flux_net: number
  saldo_final: number
}

export interface FinCashflowForecast {
  data_tall_saldo: string
  saldo_inicial_tall: number
  cobraments_conciliats: number
  pagaments_conciliats: number
  saldo_actual_conciliat: number
  horitzo_dies: number
  inclou_endarrerits: boolean
  endarrerits_cobrar: number
  endarrerits_pagar: number
  total_impagats_exclosos: number
  saldo_final_projectat: number
  saldo_minim_projectat: number
  data_saldo_minim: string
  evolucio_mensual: FinCashflowMonthBucket[]
  moviments_projectats: FinCashflowItem[]
}

// ============================================================
// API Methods
// ============================================================

export const getFinConfiguracio = () => api.get<FinConfiguracioEmpresa>('/finances/configuracio').then(r => r.data)
export const updateFinConfiguracio = (data: Partial<FinConfiguracioEmpresa>) => api.put<FinConfiguracioEmpresa>('/finances/configuracio', data).then(r => r.data)

export const listFinImpostos = () => api.get<FinImpost[]>('/finances/impostos').then(r => r.data)
export const createFinImpost = (data: Partial<FinImpost>) => api.post<FinImpost>('/finances/impostos', data).then(r => r.data)
export const updateFinImpost = (id: string, data: Partial<FinImpost>) => api.put<FinImpost>(`/finances/impostos/${id}`, data).then(r => r.data)
export const deleteFinImpost = (id: string) => api.delete(`/finances/impostos/${id}`).then(r => r.data)

export const listFinSeries = () => api.get<FinSerie[]>('/finances/series').then(r => r.data)
export const createFinSerie = (data: Partial<FinSerie>) => api.post<FinSerie>('/finances/series', data).then(r => r.data)
export const updateFinSerie = (id: string, data: Partial<FinSerie>) => api.put<FinSerie>(`/finances/series/${id}`, data).then(r => r.data)
export const rolloverFinSeriesAny = (any_fiscal?: number) =>
  api.post<FinSeriesRolloverResult>('/finances/series/obrir-exercici', any_fiscal ? { any_fiscal } : {}).then(r => r.data)

export const listFinUnitatsNegoci = () => api.get<FinUnitatNegoci[]>('/finances/unitats-negoci').then(r => r.data)
export const createFinUnitatNegoci = (data: Partial<FinUnitatNegoci>) => api.post<FinUnitatNegoci>('/finances/unitats-negoci', data).then(r => r.data)
export const updateFinUnitatNegoci = (id: string, data: Partial<FinUnitatNegoci>) => api.put<FinUnitatNegoci>(`/finances/unitats-negoci/${id}`, data).then(r => r.data)

export const listFinClients = () => api.get<FinClient[]>('/finances/clients').then(r => r.data)
export const createFinClient = (data: Partial<FinClient>) => api.post<FinClient>('/finances/clients', data).then(r => r.data)
export const updateFinClient = (id: string, data: Partial<FinClient>) => api.put<FinClient>(`/finances/clients/${id}`, data).then(r => r.data)
export const syncAtletesToClients = () => api.post<{ imported_count: number }>('/finances/clients/sync-atletes').then(r => r.data)

export const listFinProveidors = () => api.get<FinProveidor[]>('/finances/proveidors').then(r => r.data)
export const createFinProveidor = (data: Partial<FinProveidor>) => api.post<FinProveidor>('/finances/proveidors', data).then(r => r.data)
export const updateFinProveidor = (id: string, data: Partial<FinProveidor>) => api.put<FinProveidor>(`/finances/proveidors/${id}`, data).then(r => r.data)

export const listFinArticles = () => api.get<FinArticle[]>('/finances/articles').then(r => r.data)
export const createFinArticle = (data: Partial<FinArticle>) => api.post<FinArticle>('/finances/articles', data).then(r => r.data)
export const updateFinArticle = (id: string, data: Partial<FinArticle>) => api.put<FinArticle>(`/finances/articles/${id}`, data).then(r => r.data)

export const listFinSubscripcions = () => api.get<FinSubscripcio[]>('/finances/subscripcions').then(r => r.data)
export const createFinSubscripcio = (data: Partial<FinSubscripcio>) => api.post<FinSubscripcio>('/finances/subscripcions', data).then(r => r.data)
export const updateFinSubscripcio = (id: string, data: Partial<FinSubscripcio>) => api.put<FinSubscripcio>(`/finances/subscripcions/${id}`, data).then(r => r.data)
export const batchGenerateSubscripcions = (cutoff_date: string) => api.post<{ drafts_created: number }>('/finances/subscripcions/generar-remesa', { cutoff_date }).then(r => r.data)

export const listFinPlansCamp = () => api.get<FinPlaCamp[]>('/finances/plans-camp').then(r => r.data)
export const createFinPlaCamp = (data: Record<string, unknown>) => api.post<FinPlaCamp>('/finances/plans-camp', data).then(r => r.data)
export const facturarCampFita = (fitaId: string) => api.post<FinFacturaVenda>(`/finances/plans-camp/fites/${fitaId}/facturar`).then(r => r.data)

export const listFinFacturesVenda = (params?: { estat_document?: string; estat_cobrament?: string; unitat_negoci_id?: string; entrenador_id?: string }) =>
  api.get<FinFacturaVenda[]>('/finances/factures', { params }).then(r => r.data)
export const getFinFacturaVenda = (id: string) => api.get<FinFacturaVenda>(`/finances/factures/${id}`).then(r => r.data)
export const createFinFacturaVenda = (data: Record<string, unknown>) => api.post<FinFacturaVenda>('/finances/factures', data).then(r => r.data)
export const updateFinFacturaVenda = (id: string, data: Record<string, unknown>) => api.put<FinFacturaVenda>(`/finances/factures/${id}`, data).then(r => r.data)
export const deleteFinFacturaVenda = (id: string) => api.delete(`/finances/factures/${id}`).then(r => r.data)
export const emetreFinFacturaVenda = (id: string, data?: { serie_id?: string; data_emissio?: string; data_venciment?: string }) =>
  api.post<FinFacturaVenda>(`/finances/factures/${id}/emetre`, data || {}).then(r => r.data)
export const conciliarFinFacturaVenda = (id: string, data: { data_conciliacio: string; notes?: string }) =>
  api.post<FinFacturaVenda>(`/finances/factures/${id}/conciliar`, data).then(r => r.data)
export const marcarImpagadaFinFacturaVenda = (id: string, data?: { data_impagament?: string; motiu_impagament?: string }) =>
  api.post<FinFacturaVenda>(`/finances/factures/${id}/marcar-impagada`, data || {}).then(r => r.data)
export const crearAbonamentFinFacturaVenda = (id: string, data: { serie_rectificativa_id?: string; motiu_rectificacio: string; base_abonar_positiva?: number; data_emissio?: string; emetre_directe?: boolean }) =>
  api.post<FinFacturaVenda>(`/finances/factures/${id}/abonament`, data).then(r => r.data)
export const updateFinFacturaVendaEntrenador = (id: string, entrenador_id: string | null) =>
  api.patch<FinFacturaVenda>(`/finances/factures/${id}/entrenador`, { entrenador_id }).then(r => r.data)
export const toggleFinFacturaVendaLiquidada = (id: string, liquidada: boolean) =>
  api.patch<FinFacturaVenda>(`/finances/factures/${id}/liquidada`, { liquidada }).then(r => r.data)

export const listFacturaCobraments = (facturaId: string) =>
  api.get<FinFacturaCobrament[]>(`/finances/factures/${facturaId}/cobraments`).then(r => r.data)
export const createFacturaCobrament = (facturaId: string, data: { data_cobrament: string; import: number; metode_pagament?: string; notes?: string }) =>
  api.post<FinFacturaVenda>(`/finances/factures/${facturaId}/cobraments`, data).then(r => r.data)
export const deleteFacturaCobrament = (facturaId: string, cobramentId: string) =>
  api.delete<FinFacturaVenda>(`/finances/factures/${facturaId}/cobraments/${cobramentId}`).then(r => r.data)

export const listFinCompres = (params?: { estat_pagament?: string; unitat_negoci_id?: string; entrenador_id?: string }) =>
  api.get<FinCompra[]>('/finances/compres', { params }).then(r => r.data)
export const createFinCompra = (data: Record<string, unknown>) => api.post<FinCompra>('/finances/compres', data).then(r => r.data)
export const updateFinCompra = (id: string, data: Record<string, unknown>) => api.put<FinCompra>(`/finances/compres/${id}`, data).then(r => r.data)
export const deleteFinCompra = (id: string) => api.delete(`/finances/compres/${id}`).then(r => r.data)
export const conciliarFinCompra = (id: string, data: { data_conciliacio: string; notes?: string }) =>
  api.post(`/finances/compres/${id}/conciliar`, data).then(r => r.data)

export const listFinDespeses = (params?: { estat_pagament?: string; unitat_negoci_id?: string; entrenador_id?: string }) =>
  api.get<FinDespesa[]>('/finances/despeses', { params }).then(r => r.data)
export const createFinDespesa = (data: Record<string, unknown>) => api.post<FinDespesa>('/finances/despeses', data).then(r => r.data)
export const updateFinDespesa = (id: string, data: Record<string, unknown>) => api.put<FinDespesa>(`/finances/despeses/${id}`, data).then(r => r.data)
export const deleteFinDespesa = (id: string) => api.delete(`/finances/despeses/${id}`).then(r => r.data)
export const conciliarFinDespesa = (id: string, data: { data_conciliacio: string; notes?: string }) =>
  api.post(`/finances/despeses/${id}/conciliar`, data).then(r => r.data)

export const listFinRecurrentsSortida = () => api.get<FinRecurrentSortida[]>('/finances/recurrents-sortida').then(r => r.data)
export const createFinRecurrentSortida = (data: Record<string, unknown>) => api.post<FinRecurrentSortida>('/finances/recurrents-sortida', data).then(r => r.data)
export const deleteFinRecurrentSortida = (id: string) => api.delete(`/finances/recurrents-sortida/${id}`).then(r => r.data)

export const getFinInformeResultats = (params: { data_inici: string; data_fi: string; mode: 'emissio' | 'prorratejat' }) =>
  api.get<FinInformeResultats>('/finances/informes/resultats', { params }).then(r => r.data)

export const getFinCashflowForecast = (params?: { horitzo_dies?: number; inclou_endarrerits?: boolean }) =>
  api.get<FinCashflowForecast>('/finances/tresoreria/cashflow', { params }).then(r => r.data)

export const listMyFactures = () => api.get<FinFacturaVenda[]>('/perfil/factures').then(r => r.data)
export const getMyFiscalProfile = () => api.get<FinClient>('/perfil/facturacio').then(r => r.data)
export const updateMyFiscalProfile = (data: Partial<FinClient>) => api.put<FinClient>('/perfil/facturacio', data).then(r => r.data)

export const uploadFinanceDocument = async (file: File) => {
  const formData = new FormData()
  formData.append('file', file)
  const res = await api.post<{ url: string }>('/finances/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  })
  return res.data.url
}

// ==========================================
// MÒDUL RENOVAT: QUOTES, GRAELLA I CASHFLOW
// ==========================================

export interface AtletaQuotaItem {
  id?: string
  article_id: string
  article_nom?: string
  preu_base?: number
  iva_percentatge?: number
  total_pvp?: number
  periodicitat_mesos?: number
  centre_cost_id?: string | null
  centre_cost_nom?: string | null
  entrenador_id?: string | null
  entrenador_nom?: string | null
  pausat: boolean
  pausat_per?: string | null
  pausat_data?: string | null
  ordre?: number
}

export interface UpsertAtletaQuotaInput {
  id?: string | null
  article_id: string
  entrenador_id?: string | null
  pausat: boolean
}

export interface AtletaEconomicaResponse {
  usuari_id: string
  nom: string
  cognoms: string
  email: string
  nom_fiscal?: string
  tipus_id_fiscal?: string
  nif_cif: string
  adreca?: string
  poblacio?: string
  provincia?: string
  pais?: string
  cp?: string
  telefon?: string
  unitat_negoci_ids?: string[]
  unitat_negoci_noms?: string[]
  disponibles_unitats_negoci?: FinUnitatNegoci[]
  entrenador_principal_id?: string | null
  entrenador_principal_nom?: string | null
  quotes: AtletaQuotaItem[]
  article_quota_id?: string | null
  article_quota_nom?: string
  article_preu_base?: number
  article_iva_pct?: number
  article_total_pvp?: number
  periodicitat_mesos?: number
  centre_cost_id?: string | null
  centre_cost_nom?: string
  forma_pagament: string
  iban: string
  pausat_facturacio: boolean
  pausat_facturacio_per?: string | null
  pausat_facturacio_data?: string | null
}

export interface AtletaEconomicaRequest {
  article_quota_id?: string | null
  quotes?: UpsertAtletaQuotaInput[]
  forma_pagament: string
  iban: string
  pausat_facturacio: boolean
  nom_fiscal?: string
  tipus_id_fiscal?: string
  nif_cif?: string
  adreca?: string
  poblacio?: string
  provincia?: string
  pais?: string
  cp?: string
  telefon?: string
  unitat_negoci_ids?: string[]
}

export interface GraellaMesItem {
  id: string
  tipus_origen: 'quota_recurrent' | 'venciment_pactat'
  usuari_id?: string
  atleta_quota_id?: string | null
  article_nom?: string | null
  client_id: string
  client_nom: string
  client_nif: string
  concepte: string
  forma_pagament: string
  iban: string
  centre_cost_id?: string | null
  centre_cost_nom?: string
  entrenador_id?: string | null
  entrenador_nom?: string
  article_id?: string | null
  base_imposable: number
  iva_percentatge: number
  iva_import: number
  total_pvp: number
  pausat: boolean
  data_venciment: string
  fita_id?: string | null
  ja_emesa?: boolean
  factura_id?: string | null
  factura_numero?: string | null
}

export interface GraellaMesResponse {
  mes: string
  items: GraellaMesItem[]
  total_pvp: number
  total_base: number
  total_iva: number
  count: number
  pendents?: number
  emeses?: number
}

export interface EmetreGraellaRequest {
  mes: string
  serie_id?: string
  items: {
    id: string
    tipus_origen: 'quota_recurrent' | 'venciment_pactat'
    client_id: string
    concepte: string
    base_imposable: number
    total_pvp?: number
    iva_percentatge: number
    fita_id?: string | null
    centre_cost_id?: string | null
    entrenador_id?: string | null
    article_id?: string | null
    atleta_quota_id?: string | null
  }[]
}

export interface EmetreGraellaResponse {
  factures_creades: number
  total_facturat: number
  factura_ids: string[]
}

export interface CashflowMonthColumn {
  month_key: string
  label: string
  tipus: 'past' | 'current' | 'future'
  saldo_inicial: number
  quotes_atletes: number
  vendes_fites: number
  compres: number
  despeses: number
  net: number
  saldo_final: number
}

export interface DynamicCashflowForecast {
  past_months: number
  future_months: number
  saldo_actual: number
  columns: CashflowMonthColumn[]
}

export const getAtletaEconomica = (id: string) =>
  api.get<AtletaEconomicaResponse>(`/finances/atletes/${id}/economica`).then(r => r.data)

export const updateAtletaEconomica = (id: string, data: AtletaEconomicaRequest) =>
  api.put<AtletaEconomicaResponse>(`/finances/atletes/${id}/economica`, data).then(r => r.data)

export const updateAtletaPausaFacturacio = (id: string, pausat: boolean) =>
  api.patch<{ message: string; pausat: boolean }>(`/finances/atletes/${id}/pausa-facturacio`, { pausat }).then(r => r.data)

export const getGraellaMes = (mes?: string) =>
  api.get<GraellaMesResponse>('/finances/graella-mes', { params: { mes } }).then(r => r.data)

export const emetreGraella = (data: EmetreGraellaRequest) =>
  api.post<EmetreGraellaResponse>('/finances/graella-mes/emetre', data).then(r => r.data)

export const generarDespesesRecurrentsMes = (mes?: string) =>
  api.post<{ despeses_creades: number }>('/finances/despeses/generar-recurrents', { mes }).then(r => r.data)

export const getDynamicCashflow = (past?: number, future?: number) =>
  api.get<DynamicCashflowForecast>('/finances/tresoreria/dynamic-cashflow', { params: { past, future } }).then(r => r.data)

export interface FinEntrenadorComissio {
  id: string
  entrenador_origen_id: string
  entrenador_origen_nom?: string
  tipus_beneficiari: 'entrenador' | 'estructura'
  entrenador_beneficiari_id?: string | null
  entrenador_beneficiari_nom?: string
  percentatge: number
  base_calcul: 'ambdues' | 'total' | 'base'
  ambit: 'tot_comissionable' | 'unitat_negoci' | 'article'
  unitat_negoci_id?: string | null
  unitat_negoci_nom?: string | null
  article_id?: string | null
  article_nom?: string | null
  mes_inici: string
  mes_fi?: string | null
  actiu: boolean
  notes: string
  created_at?: string
}

export interface FinLiquidacioArticleGroup {
  key: string
  article_nom: string
  tipus: 'venda' | 'compra' | 'despesa' | 'projecte'
  comissionable: boolean
  num_moviments: number
  venut: number
  cobrat: number
  pendent: number
  impagat: number
  comprat: number
  net_sobre_venut: number
  net_sobre_cobrat: number
}

export interface FinLiquidacioComissioDetall {
  regla_id: string
  direccio: 'cedida' | 'rebuda'
  contrapart_nom: string
  ambit_descripcio: string
  base_calcul_regla: 'ambdues' | 'total' | 'base'
  percentatge: number
  volum_venut_total: number
  volum_venut_base: number
  volum_cobrat_total: number
  volum_cobrat_base: number
  import_sobre_total: number
  import_sobre_base: number
  import_previst_venut: number
  import_aplicat: number
}

export interface FinLiquidacioTancada {
  id: string
  mes: string
  entrenador_id: string
  entrenador_nom: string
  mode_calcul: 'total' | 'base'
  num_factures_liquidades: number
  venut: number
  cobrat: number
  pendent: number
  impagat: number
  comprat: number
  net_sobre_cobrat: number
  comissio_cedida: number
  comissio_rebuda: number
  liquidacio_final: number
  data_liquidacio: string
  notes: string
  created_at?: string
}

export interface FinLiquidacioEntrenadorRow {
  entrenador_id: string
  entrenador_nom: string
  num_factures_venda: number
  num_factures_liquidades: number
  num_esborranys: number
  import_esborranys: number
  num_compres_despeses: number
  venut: number
  cobrat: number
  pendent: number
  impagat: number
  no_cobrat_total: number
  compres_factures: number
  despeses_operatives: number
  comprat: number
  net_sobre_venut: number
  net_sobre_cobrat: number
  comissio_cedida: number
  comissio_rebuda: number
  comissio_cedida_prevista: number
  comissio_rebuda_prevista: number
  liquidacio_final: number
  liquidada: boolean
  liquidacio_id?: string | null
  data_liquidacio?: string | null
  import_liquidat_tancat?: number | null
  notes_liquidacio?: string
  per_article: FinLiquidacioArticleGroup[]
  detall_comissions: FinLiquidacioComissioDetall[]
}

export interface FinLiquidacioEntrenadorsResponse {
  mes: string
  mode_calcul: 'total' | 'base'
  num_regles_actives: number
  num_esborranys_mes: number
  total_venut: number
  total_cobrat: number
  total_pendent: number
  total_impagat: number
  total_no_cobrat: number
  total_comprat: number
  total_comissions: number
  total_comissions_previstes: number
  liquidacio_sobre_venut: number
  liquidacio_sobre_cobrat: number
  liquidacio_final_global: number
  files: FinLiquidacioEntrenadorRow[]
  liquidacions_tancades: FinLiquidacioTancada[]
}

export interface BillingEmailPreviewItem {
  destinatari_nom: string
  destinatari_email: string
  idioma: string
  subject: string
  html: string
}

export interface BillingEmailPreviewResponse {
  mode: 'entrenadors' | 'atletes'
  es_exemple: boolean
  previews: BillingEmailPreviewItem[]
}

export const listFinEntrenadorComissions = () =>
  api.get<FinEntrenadorComissio[]>('/finances/comissions-entrenadors').then(r => r.data)

export const createFinEntrenadorComissio = (data: Partial<FinEntrenadorComissio>) =>
  api.post<FinEntrenadorComissio>('/finances/comissions-entrenadors', data).then(r => r.data)

export const updateFinEntrenadorComissio = (id: string, data: Partial<FinEntrenadorComissio>) =>
  api.put<FinEntrenadorComissio>(`/finances/comissions-entrenadors/${id}`, data).then(r => r.data)

export const deleteFinEntrenadorComissio = (id: string) =>
  api.delete(`/finances/comissions-entrenadors/${id}`).then(r => r.data)

export const getFinLiquidacioEntrenadors = (mes?: string, mode_calcul: 'total' | 'base' = 'total') =>
  api.get<FinLiquidacioEntrenadorsResponse>('/finances/liquidacio-entrenadors', { params: { mes, mode_calcul } }).then(r => r.data)

export const listFinLiquidacionsTancades = (mes?: string) =>
  api.get<FinLiquidacioTancada[]>('/finances/liquidacio-entrenadors/tancades', { params: mes ? { mes } : {} }).then(r => r.data)

export const tancarFinLiquidacioEntrenador = (data: { mes: string; entrenador_id: string; mode_calcul?: 'total' | 'base'; data_liquidacio?: string; notes?: string }) =>
  api.post<FinLiquidacioTancada[]>('/finances/liquidacio-entrenadors/tancar', data).then(r => r.data)

export const reobrirFinLiquidacioEntrenador = (id: string) =>
  api.delete(`/finances/liquidacio-entrenadors/${id}`).then(r => r.data)

export const previewAvisosCobrament = (mode: 'entrenadors' | 'atletes', idioma?: 'CAT' | 'ESP' | 'ENG') =>
  api.get<BillingEmailPreviewResponse>('/finances/avisos-cobrament/preview', { params: { mode, idioma } }).then(r => r.data)

export const executarAvisosCobrament = (mode: 'entrenadors' | 'atletes') =>
  api.post<{ enviats: number; mode: string }>('/finances/avisos-cobrament/executar', { mode }).then(r => r.data)

export const openFacturaDocument = async (facturaId: string) => {
  const res = await api.get<string>(`/finances/factures/${facturaId}/pdf`, {
    responseType: 'text'
  })
  const blob = new Blob([res.data], { type: 'text/html;charset=utf-8' })
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.setTimeout(() => {
    window.URL.revokeObjectURL(url)
  }, 60_000)
}

export const downloadAuthenticatedCsv = async (endpoint: string, filename: string) => {
  const res = await api.get(endpoint, { responseType: 'blob' })
  const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' })
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  window.URL.revokeObjectURL(url)
  document.body.removeChild(a)
}

// ============================================================
// Conciliació Bancària Semi-Automàtica BBVA
// ============================================================

export interface FinConciliacioAlies {
  id: string
  patro_normalitzat: string
  label_original: string
  tipus_desti: 'client' | 'proveidor' | 'despesa'
  client_id?: string | null
  client_nom?: string | null
  client_ids?: string[]
  client_noms?: string[]
  proveidor_id?: string | null
  proveidor_nom?: string | null
  beneficiari_nom: string
  categoria_despesa: string
  article_id?: string | null
  article_nom?: string | null
  unitat_negoci_id?: string | null
  unitat_negoci_nom?: string | null
  entrenador_id?: string | null
  entrenador_nom?: string | null
  created_at: string
}

export interface FinCandidatConciliacio {
  tipus:
    | 'factura_venda'
    | 'factures_multiples'
    | 'client_sense_factura'
    | 'compra'
    | 'despesa'
    | 'plantilla_proveidor'
    | 'plantilla_despesa'
    | 'abonament_venda'
    | 'plantilla_abonament'
    | 'abonament_compra'
  document_id: string
  document_ids?: string[]
  numero_document?: string
  tercer_id?: string
  tercer_nom: string
  concepte: string
  data_document?: string
  import_total: number
  import_pendent: number
  es_parcial: boolean
  score: number
  motiu_match: string
  categoria?: string
  article_id?: string | null
  unitat_negoci_id?: string | null
  entrenador_id?: string | null
}

export interface FinMovimentBancari {
  id: string
  remesa: string
  data_proces: string
  data_valor: string
  codi: string
  concepte: string
  observacions: string
  oficina: string
  import: number
  ordre_importacio: number
  estat: 'pendent' | 'conciliat' | 'ignorat'
  tipus_conciliacio: string
  resum_conciliacio: string
  detall_conciliacio?: Record<string, unknown>
  conciliat_at?: string | null
  semafor: 'verd' | 'ambar' | 'gris' | 'conciliat' | 'ignorat'
  millor_score: number
  candidats: FinCandidatConciliacio[]
  created_at: string
}

export interface FinConciliacioListResponse {
  total_moviments: number
  pendents: number
  verds: number
  ambars: number
  grisos: number
  conciliats: number
  ignorats: number
  moviments: FinMovimentBancari[]
}

export interface FinImportCSVResponse {
  files_llegides: number
  nous_inserits: number
  duplicats_omesos: number
}

export interface ConciliarMovimentBancariPayload {
  mode:
    | 'factures_venda'
    | 'crear_venda'
    | 'compra'
    | 'crear_compra'
    | 'despesa'
    | 'crear_despesa'
    | 'abonament_venda'
    | 'crear_abonament'
    | 'abonament_compra'
    | 'crear_abonament_compra'
  factura_ids?: string[]
  imputacions?: Array<{ factura_id: string; import: number }>
  abonament_id?: string
  factura_origen_id?: string
  motiu_rectificacio?: string
  client_id?: string
  crear_nou_atleta?: boolean
  nou_atleta_nom?: string
  nou_atleta_cognoms?: string
  nou_atleta_email?: string
  nou_atleta_nif?: string
  enviar_email_benvinguda?: boolean
  article_id?: string | null
  unitat_negoci_id?: string | null
  entrenador_id?: string | null
  concepte?: string
  modalitat_import_venda?: 'import_moviment' | 'pvp_article_parcial'
  total_pvp_factura?: number | null
  serie_id?: string | null
  compra_id?: string
  proveidor_id?: string
  crear_nou_proveidor?: boolean
  nou_proveidor_nom?: string
  nou_proveidor_nif?: string
  num_factura_proveidor?: string
  iva_percentatge?: number
  irpf_percentatge?: number
  despesa_id?: string
  categoria_despesa?: string
  beneficiari_nom?: string
  guardar_alies?: boolean
  patro_alies?: string
  notes?: string
}

export interface ConciliarVerdsBatchResponse {
  conciliats: number
  omesos: number
  errors?: string[]
}

export const importarMovimentsBancarisCsv = (file: File) => {
  const formData = new FormData()
  formData.append('file', file)
  return api
    .post<FinImportCSVResponse>('/finances/conciliacio-bancaria/importar-csv', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    .then(r => r.data)
}

export const listMovimentsBancaris = (estat?: string, tipus?: string) =>
  api
    .get<FinConciliacioListResponse>('/finances/conciliacio-bancaria/moviments', {
      params: { estat, tipus }
    })
    .then(r => r.data)

export const conciliarMovimentBancari = (id: string, payload: ConciliarMovimentBancariPayload) =>
  api.post<FinMovimentBancari>(`/finances/conciliacio-bancaria/moviments/${id}/conciliar`, payload).then(r => r.data)

export const conciliarMovimentsVerdsBatch = (moviment_ids?: string[]) =>
  api
    .post<ConciliarVerdsBatchResponse>('/finances/conciliacio-bancaria/conciliar-verds', {
      moviment_ids: moviment_ids || []
    })
    .then(r => r.data)

export const toggleIgnorarMovimentBancari = (id: string, ignorar: boolean) =>
  api.patch<FinMovimentBancari>(`/finances/conciliacio-bancaria/moviments/${id}/ignorar`, { ignorar }).then(r => r.data)

export const desferConciliacioMovimentBancari = (id: string) =>
  api.post<FinMovimentBancari>(`/finances/conciliacio-bancaria/moviments/${id}/desfer`).then(r => r.data)

export const listConciliacioAlies = () =>
  api.get<FinConciliacioAlies[]>('/finances/conciliacio-bancaria/alies').then(r => r.data)

export const deleteConciliacioAlies = (id: string) =>
  api.delete(`/finances/conciliacio-bancaria/alies/${id}`).then(r => r.data)

