import api from './client'
import { compressPhotoClientSide, uploadClubGestioAssetR2 } from './clubSortides'
import type { FormQuestion } from './forms'

export { compressPhotoClientSide, uploadClubGestioAssetR2 }

export interface ClubTrainingCampNivell {
  id: string
  training_camp_id: string
  nom: string
  descripcio: string
  color_hex: string
  distancia_km: number
  desnivell_positiu: number
  gpx_r2_key: string
  gpx_url: string
  enllac_extern: string
  ordre: number
  total_inscrits: number
}

export interface ClubTrainingCampEntrenador {
  id: string
  training_camp_id: string
  entrenador_id: string
  entrenador_nom: string
  percentatge: number
}

export interface ClubTrainingCamp {
  id: string
  titol: string
  descripcio: string
  esport: string
  data_inici: string
  data_fi: string
  ubicacio: string
  google_maps_url: string
  limit_places: number | null
  estat: string
  public_token: string
  portada_r2_key: string
  portada_url: string
  article_id: string | null
  article_nom?: string
  unitat_negoci_id: string | null
  unitat_negoci_nom?: string
  preu_base: number
  preu_final?: number
  iva_percentatge?: number
  form_id: string | null
  creat_per?: string | null
  nivells: ClubTrainingCampNivell[]
  entrenadors: ClubTrainingCampEntrenador[]
  total_inscrits: number
  inscrits_interns: number
  inscrits_externs: number
  total_fotos: number
  places_cotxe_lliures: number
  pendents_cotxe_count: number
  meu_inscrit: boolean
  created_at: string
  updated_at: string
}

export interface ClubTrainingCampParticipantPublic {
  nom_curt: string
  tipus: 'intern' | 'extern'
  nivell_id: string | null
  nivell_nom: string
  poblacio: string
}

export interface ClubTrainingCampInscripcio {
  id: string
  training_camp_id: string
  tipus: 'intern' | 'extern'
  usuari_id?: string | null
  extern_id?: string | null
  nom: string
  cognoms: string
  email: string
  telefon: string
  poblacio: string
  nivell_id: string | null
  nivell_nom: string
  form_response_id?: string | null
  factura_venda_id?: string | null
  manage_token?: string
  estat: string
  respostes?: Record<string, string>
  created_at: string
  updated_at: string
}

export interface ClubTrainingCampFoto {
  id: string
  training_camp_id?: string
  r2_key: string
  url: string
  peu_foto: string
  amplada: number
  alcada: number
  mida_bytes: number
  pujat_per_usuari_id?: string | null
  pujat_per_nom: string
  pot_esborrar: boolean
  ordre: number
  created_at: string
}

export interface ClubTrainingCampDetailResponse {
  camp: ClubTrainingCamp
  participants: ClubTrainingCampParticipantPublic[]
  form_questions: FormQuestion[]
  meva_inscripcio?: ClubTrainingCampInscripcio | null
  fotos: ClubTrainingCampFoto[]
}

export interface UpsertClubCampNivellInput {
  id?: string
  nom: string
  descripcio: string
  color_hex: string
  distancia_km: number
  desnivell_positiu: number
  gpx_r2_key: string
  gpx_url: string
  enllac_extern: string
  ordre: number
}

export interface UpsertClubCampEntrenadorInput {
  entrenador_id: string
  percentatge: number
}

export interface UpsertClubTrainingCampPayload {
  titol: string
  descripcio: string
  esport: string
  data_inici: string
  data_fi: string
  ubicacio: string
  google_maps_url: string
  limit_places: number | null
  estat: string
  portada_r2_key: string
  portada_url: string
  article_id: string | null
  unitat_negoci_id: string | null
  preu_base: number
  preu_final: number
  iva_percentatge?: number
  nivells: UpsertClubCampNivellInput[]
  entrenadors: UpsertClubCampEntrenadorInput[]
}

export interface InscriureCampInternPayload {
  nivell_id: string | null
  poblacio: string
  respostes: Record<string, string>
}

export interface InscriureCampExternPayload {
  nom: string
  cognoms: string
  email: string
  telefon: string
  poblacio: string
  accepta_emails: boolean
  nivell_id: string | null
  respostes: Record<string, string>
  manage_token?: string
}

export interface ClubCampAnswerItem {
  question_id: string
  pregunta: string
  valor: string
}

export interface ClubCampInscripcioEstudi {
  inscripcio_id: string
  tipus: 'intern' | 'extern'
  usuari_id?: string | null
  nom_complet: string
  email: string
  telefon: string
  poblacio: string
  nivell_nom: string
  form_response_id?: string | null
  respostes: ClubCampAnswerItem[]
  factura_id?: string | null
  numero_factura?: string
  estat_document?: string
  estat_cobrament?: string
  import_base: number
  import_total: number
  import_cobrat: number
  created_at: string
}

export interface ClubCampFacturaVendaItem {
  id: string
  numero_complet: string
  client_nom: string
  concepte: string
  base_imposable: number
  total_factura: number
  import_cobrat: number
  estat_document: string
  estat_cobrament: string
  data_emissio: string
}

export interface ClubCampFacturaCompraItem {
  id: string
  num_factura_proveidor: string
  proveidor_nom: string
  concepte: string
  base_imposable: number
  total_pagar: number
  estat_pagament: string
  data_emissio: string
}

export interface ClubCampCoachSettlementRow {
  entrenador_id: string
  entrenador_nom: string
  percentatge: number
  vendes_base: number
  cobrat_base: number
  compres_base: number
  liquidacio_venut: number
  liquidacio_cobrat: number
}

export interface ClubCampResumEconomic {
  total_inscrits: number
  inscrits_interns: number
  inscrits_externs: number
  inscrits_facturats: number
  inscrits_pagats: number
  total_vendes_base: number
  total_vendes_total: number
  total_cobrat_total: number
  total_cobrat_base: number
  total_pendent_cobrar_total: number
  total_compres_base: number
  total_compres_total: number
  benefici_net_base: number
  benefici_net_cobrat_base: number
}

export interface ClubTrainingCampEstudiResponse {
  camp: ClubTrainingCamp
  resum: ClubCampResumEconomic
  inscrits: ClubCampInscripcioEstudi[]
  factures: ClubCampFacturaVendaItem[]
  compres: ClubCampFacturaCompraItem[]
  entrenadors: ClubCampCoachSettlementRow[]
}

export interface CreateClubCampCompraPayload {
  proveidor_id: string
  num_factura_proveidor: string
  concepte: string
  base_imposable: number
  import_amb_iva?: number
  iva_percentatge: number
  irpf_percentatge: number
  data_emissio: string
  data_venciment?: string
  estat_pagament?: string
  notes?: string
}

// ============================================================
// API Autenticada
// ============================================================

export const listClubCamps = () =>
  api.get<ClubTrainingCamp[]>('/club/camps').then(r => r.data)

export const getClubCamp = (campId: string) =>
  api.get<ClubTrainingCampDetailResponse>(`/club/camps/${campId}`).then(r => r.data)

export const getClubCampNivellGPXText = (campId: string, nivellId: string) =>
  api
    .get<string>(`/club/camps/${campId}/nivells/${nivellId}/gpx`, { responseType: 'text' })
    .then(r => r.data)

export const inscriureClubCampIntern = (campId: string, payload: InscriureCampInternPayload) =>
  api.post<ClubTrainingCampInscripcio>(`/club/camps/${campId}/inscriure`, payload).then(r => r.data)

export const cancelarClubCampIntern = (campId: string) =>
  api.delete(`/club/camps/${campId}/inscriure`).then(r => r.data)

export const deleteClubCampFoto = (campId: string, fotoId: string) =>
  api.delete(`/club/camps/${campId}/fotos/${fotoId}`).then(r => r.data)

// ============================================================
// API Gestió (Entrenadors / Admin)
// ============================================================

export const createClubCamp = (payload: UpsertClubTrainingCampPayload) =>
  api.post<ClubTrainingCamp>('/club/gestio/camps', payload).then(r => r.data)

export const updateClubCamp = (campId: string, payload: UpsertClubTrainingCampPayload) =>
  api.put<ClubTrainingCamp>(`/club/gestio/camps/${campId}`, payload).then(r => r.data)

export const deleteClubCamp = (campId: string) =>
  api.delete(`/club/gestio/camps/${campId}`).then(r => r.data)

export const deleteClubCampFotosBatch = (
  campId: string,
  payload: { fotoIds?: string[]; deleteAll?: boolean }
) =>
  api
    .delete<{ deleted: number }>(`/club/gestio/camps/${campId}/fotos`, {
      data: {
        foto_ids: payload.fotoIds || [],
        delete_all: Boolean(payload.deleteAll)
      }
    })
    .then(r => r.data)

export const getClubCampEstudi = (campId: string) =>
  api.get<ClubTrainingCampEstudiResponse>(`/club/gestio/camps/${campId}/estudi`).then(r => r.data)

export const facturarClubCampInscripcio = (
  campId: string,
  inscripcioId: string,
  payload: { emetre_directe: boolean; base_imposable?: number; import_total?: number }
) =>
  api
    .post(`/club/gestio/camps/${campId}/inscripcions/${inscripcioId}/facturar`, payload)
    .then(r => r.data)

export const createClubCampCompra = (campId: string, payload: CreateClubCampCompraPayload) =>
  api.post(`/club/gestio/camps/${campId}/compres`, payload).then(r => r.data)

export const unlinkClubCampCompra = (campId: string, compraId: string) =>
  api.delete(`/club/gestio/camps/${campId}/compres/${compraId}`).then(r => r.data)

// ============================================================
// API Públic Sense Login (/public/club/camps/:token)
// ============================================================

export const getPublicClubCamp = (token: string, manageToken?: string) =>
  api
    .get<ClubTrainingCampDetailResponse>(`/public/club/camps/${token}`, {
      params: { manage_token: manageToken || undefined }
    })
    .then(r => r.data)

export const getPublicClubCampNivellGPXText = (token: string, nivellId: string) =>
  api
    .get<string>(`/public/club/camps/${token}/nivells/${nivellId}/gpx`, { responseType: 'text' })
    .then(r => r.data)

export const inscriurePublicClubCampExtern = (token: string, payload: InscriureCampExternPayload) =>
  api
    .post<ClubTrainingCampInscripcio>(`/public/club/camps/${token}/inscriure`, payload)
    .then(r => r.data)

export const cancelarPublicClubCampExtern = (token: string, manage_token: string) =>
  api.post(`/public/club/camps/${token}/cancelar`, { manage_token }).then(r => r.data)

// ============================================================
// Pujada Directa d'Àlbum de Training Camp (amb compressió client)
// ============================================================

export async function uploadClubCampPhotoR2(params: {
  rawFile: File
  peuFoto?: string
  campId: string
}): Promise<ClubTrainingCampFoto> {
  const { rawFile, peuFoto = '', campId } = params
  const { file, width, height } = await compressPhotoClientSide(rawFile, 1920, 0.84)

  const presign = await api
    .post<{
      use_r2: boolean
      upload_url?: string
      r2_key?: string
      public_url?: string
      content_type?: string
    }>(`/club/camps/${campId}/fotos/presign`, {
      filename: file.name,
      content_type: file.type || 'image/jpeg'
    })
    .then(r => r.data)

  if (presign.use_r2 && presign.upload_url && presign.r2_key && presign.public_url) {
    try {
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('PUT', presign.upload_url!, true)
        xhr.setRequestHeader('Content-Type', presign.content_type || file.type || 'image/jpeg')
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve()
          else reject(new Error(`HTTP ${xhr.status}`))
        }
        xhr.onerror = () => reject(new Error('Network/CORS error'))
        xhr.send(file)
      })

      return api
        .post<ClubTrainingCampFoto>(`/club/camps/${campId}/fotos`, {
          r2_key: presign.r2_key,
          url: presign.public_url,
          peu_foto: peuFoto,
          amplada: width,
          alcada: height,
          mida_bytes: file.size
        })
        .then(r => r.data)
    } catch {
      // Fallback via backend si CORS no permet PUT directe
    }
  }

  const fd = new FormData()
  fd.append('file', file)
  fd.append('peu_foto', peuFoto)
  fd.append('amplada', String(width))
  fd.append('alcada', String(height))

  return api
    .post<ClubTrainingCampFoto>(`/club/camps/${campId}/fotos/upload`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    .then(r => r.data)
}
