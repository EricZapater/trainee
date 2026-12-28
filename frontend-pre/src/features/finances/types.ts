import type { BillingEmailPreviewResponse } from '../../api/finances'

export type ConfigSubtabKey =
  | 'empresa'
  | 'unitats'
  | 'series'
  | 'impostos'
  | 'articles'
  | 'comissions'
  | 'clients'
  | 'proveidors'

export interface CoachOption {
  id: string
  nom: string
}

export type FinanceNotifyFn = (type: 'success' | 'error', text: string) => void

export interface ConfirmDialogState {
  isOpen: boolean
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  variant?: 'danger' | 'warning' | 'info' | 'success'
  onConfirm: () => void | Promise<void>
}

export interface NewUnitatForm {
  codi: string
  nom: string
  descripcio: string
  serie_defecte_id: string
  comissionable: boolean
  activa: boolean
  ordre: number
}

export interface NewSerieForm {
  codi: string
  descripcio: string
  tipus: 'ordinaria' | 'rectificativa'
  any_fiscal: number
  prefix: string
  ultim_numero: number
  activa: boolean
}

export interface NewImpostForm {
  nom: string
  tipus: 'iva' | 'irpf'
  percentatge: number
  causa_exempcio: string
  per_defecte: boolean
  actiu: boolean
}

export interface NewArticleForm {
  codi: string
  nom: string
  descripcio: string
  tipus: 'venda' | 'compra' | 'ambdos'
  categoria: string
  es_recurrent: boolean
  periodicitat_mesos: 1 | 3 | 6 | 12
  unitat_negoci_id: string
  preu_base: number
  preu_final: number
  iva_percentatge: number
  irpf_percentatge: number
  causa_exempcio: string
  comissionable: boolean
  actiu: boolean
}

export interface NewComissioForm {
  entrenador_origen_id: string
  tipus_beneficiari: 'entrenador' | 'estructura'
  entrenador_beneficiari_id: string
  percentatge: number
  base_calcul: 'ambdues' | 'total' | 'base'
  ambit: 'tot_comissionable' | 'unitat_negoci' | 'article'
  unitat_negoci_id: string
  article_id: string
  mes_inici: string
  mes_fi: string
  actiu: boolean
  notes: string
}

export interface NewClientForm {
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

export interface NewProveidorForm {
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
  unitat_negoci_defecte_id: string
  notes: string
  actiu: boolean
}

export interface NewFacturaForm {
  client_id: string
  unitat_negoci_id: string
  entrenador_id: string
  article_id: string
  training_camp_id: string
  concepte: string
  descripcio_detall: string
  base_imposable: number
  total_pvp: number
  iva_percentatge: number
  irpf_percentatge: number
  data_emissio: string
  data_venciment: string
  periode_inici: string
  periode_fi: string
  emetre_directe: boolean
}

export interface NewCompraForm {
  proveidor_id: string
  num_factura_proveidor: string
  unitat_negoci_id: string
  entrenador_id: string
  article_id: string
  training_camp_id: string
  concepte: string
  base_imposable: number
  preu_amb_iva: number
  iva_percentatge: number
  irpf_percentatge: number
  data_emissio: string
  data_venciment: string
  periode_inici: string
  periode_fi: string
  estat_pagament: 'pendent' | 'pagada'
  fitxer_adjunt_path: string
  notes: string
}

export interface NewDespesaForm {
  categoria: string
  beneficiari_nom: string
  concepte: string
  unitat_negoci_id: string
  entrenador_id: string
  training_camp_id: string
  import_total: number
  es_recurrent: boolean
  dia_mes_generacio: number
  data_devengo: string
  data_venciment: string
  periode_inici: string
  periode_fi: string
  estat_pagament: 'pendent' | 'pagada'
  fitxer_adjunt_path: string
  notes: string
}

export interface NewCobramentForm {
  data_cobrament: string
  import: number
  metode_pagament: string
  notes: string
}

export interface ConciliarModalState {
  isOpen: boolean
  facturaId: string
  numeroFactura?: string
  dataConciliacio: string
}

export interface ImpagatModalState {
  isOpen: boolean
  facturaId: string
  numeroFactura?: string
  motiu: string
}

export interface EmailPreviewModalState {
  isOpen: boolean
  mode: 'entrenadors' | 'atletes'
  idioma: 'CAT' | 'ESP' | 'ENG'
  selectedIndex: number
  loading: boolean
  data: BillingEmailPreviewResponse | null
}

export interface TancarLiquidacioModalState {
  entrenadorId: string
  entrenadorNom: string
  importFinal: number
  dataLiquidacio: string
  notes: string
  saving?: boolean
}
