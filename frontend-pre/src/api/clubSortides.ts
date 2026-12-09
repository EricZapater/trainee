import api from './client'

export interface ClubSortidaModalitat {
  id: string
  sortida_id: string
  nom: string
  etiqueta: string
  color_hex: string
  distancia_km: number
  desnivell_positiu: number
  nivell: string
  gpx_r2_key: string
  gpx_url: string
  enllac_extern: string
  ordre: number
  total_inscrits: number
}

export interface ClubSortida {
  id: string
  titol: string
  descripcio: string
  esport: string
  data_hora: string
  punt_trobada: string
  google_maps_url: string
  limit_places?: number | null
  estat: 'esborrany' | 'oberta' | 'tancada' | 'realitzada'
  public_token: string
  portada_r2_key: string
  portada_url: string
  creat_per?: string | null
  modalitats: ClubSortidaModalitat[]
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

export interface ClubCarPublicSummary {
  inscripcio_id: string
  nom_curt: string
  tipus: 'intern' | 'extern'
  cotxe_origen: string
  cotxe_hora: string
  cotxe_places_totals: number
  places_ocupades: number
  places_lliures: number
  cotxe_notes: string
}

export interface ClubParticipantPublicSummary {
  nom_curt: string
  tipus: 'intern' | 'extern'
  modalitat_id?: string | null
  modalitat_nom: string
  transport_tipus: 'propi' | 'ofereix_cotxe' | 'passatger' | 'pendent_cotxe'
  poblacio: string
  cotxe_origen?: string
  cotxe_notes?: string
}

export interface ClubSortidaInscripcio {
  id: string
  sortida_id: string
  tipus: 'intern' | 'extern'
  usuari_id?: string | null
  extern_id?: string | null
  nom: string
  cognoms: string
  email: string
  telefon: string
  poblacio: string
  modalitat_id?: string | null
  modalitat_nom: string
  transport_tipus: 'propi' | 'ofereix_cotxe' | 'passatger' | 'pendent_cotxe'
  cotxe_origen: string
  cotxe_hora: string
  cotxe_places_totals: number
  cotxe_notes: string
  cotxe_inscripcio_id?: string | null
  manage_token?: string
  alerta_sense_cotxe: boolean
  estat: 'confirmat' | 'cancel_lat'
  created_at: string
  updated_at: string
}

export interface ClubSortidaFoto {
  id: string
  sortida_id: string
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

export interface ClubSortidaDetailResponse {
  sortida: ClubSortida
  cotxes: ClubCarPublicSummary[]
  participants: ClubParticipantPublicSummary[]
  meva_inscripcio?: ClubSortidaInscripcio | null
  fotos: ClubSortidaFoto[]
}

export interface ClubCarCoordGroup {
  conductor: ClubSortidaInscripcio
  passatgers: ClubSortidaInscripcio[]
  lliures: number
}

export interface ClubSortidaCoordinacioResponse {
  sortida: ClubSortida
  cotxes: ClubCarCoordGroup[]
  pendents_cotxe: ClubSortidaInscripcio[]
  propis: ClubSortidaInscripcio[]
  inscrits: ClubSortidaInscripcio[]
}

export interface ClubContacteExtern {
  id: string
  nom: string
  cognoms: string
  email: string
  telefon: string
  poblacio: string
  accepta_emails: boolean
  data_consentiment_emails?: string | null
  captat_per_la_secta: boolean
  captat_at?: string | null
  atleta_id?: string | null
  notes: string
  num_sortides: number
  ultima_sortida_at?: string | null
  created_at: string
  updated_at: string
}

export interface UpsertClubModalitatInput {
  id?: string
  nom: string
  etiqueta: string
  color_hex: string
  distancia_km: number
  desnivell_positiu: number
  nivell: string
  gpx_r2_key: string
  gpx_url: string
  enllac_extern: string
  ordre: number
}

export interface UpsertClubSortidaPayload {
  titol: string
  descripcio: string
  esport: string
  data_hora: string
  punt_trobada: string
  google_maps_url: string
  limit_places?: number | null
  estat: 'esborrany' | 'oberta' | 'tancada' | 'realitzada'
  portada_r2_key: string
  portada_url: string
  modalitats: UpsertClubModalitatInput[]
}

export interface InscriureInternPayload {
  modalitat_id?: string | null
  transport_tipus: 'propi' | 'ofereix_cotxe' | 'passatger' | 'pendent_cotxe'
  cotxe_origen?: string
  cotxe_hora?: string
  cotxe_places_totals?: number
  cotxe_notes?: string
  cotxe_inscripcio_id?: string | null
  poblacio?: string
}

export interface InscriureExternPayload extends InscriureInternPayload {
  nom: string
  cognoms: string
  email: string
  telefon: string
  poblacio: string
  accepta_emails: boolean
  manage_token?: string
}

// ============================================================
// API Interns & Backoffice
// ============================================================

export const listClubSortides = () => api.get<ClubSortida[]>('/club/sortides').then(r => r.data)

export const getClubSortida = (id: string) =>
  api.get<ClubSortidaDetailResponse>(`/club/sortides/${id}`).then(r => r.data)

export const getClubModalitatGPXText = (id: string, modalitatId: string) =>
  api.get<string>(`/club/sortides/${id}/modalitats/${modalitatId}/gpx`, { responseType: 'text' }).then(r => r.data)

export const inscriureClubIntern = (id: string, payload: InscriureInternPayload) =>
  api.post<ClubSortidaInscripcio>(`/club/sortides/${id}/inscriure`, payload).then(r => r.data)

export const cancelarClubIntern = (id: string) =>
  api.delete(`/club/sortides/${id}/inscriure`).then(r => r.data)

export const deleteClubFotoIntern = (sortidaId: string, fotoId: string) =>
  api.delete(`/club/sortides/${sortidaId}/fotos/${fotoId}`).then(r => r.data)

export const deleteClubFotosBatch = (
  sortidaId: string,
  opts: { fotoIds?: string[]; deleteAll?: boolean }
) =>
  api
    .delete<{ status: string; count: number }>(`/club/gestio/sortides/${sortidaId}/fotos`, {
      data: {
        foto_ids: opts.fotoIds || [],
        delete_all: Boolean(opts.deleteAll)
      }
    })
    .then(r => r.data)

export const createClubSortida = (payload: UpsertClubSortidaPayload) =>
  api.post<ClubSortida>('/club/gestio/sortides', payload).then(r => r.data)

export const updateClubSortida = (id: string, payload: UpsertClubSortidaPayload) =>
  api.put<ClubSortida>(`/club/gestio/sortides/${id}`, payload).then(r => r.data)

export const deleteClubSortida = (id: string) =>
  api.delete(`/club/gestio/sortides/${id}`).then(r => r.data)

export const uploadClubGestioAssetR2 = (file: File, folder = 'club/assets') => {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('folder', folder)
  return api
    .post<{ r2_key: string; url: string; filename: string; mida_bytes: number }>('/club/gestio/upload-r2', fd, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    .then(r => r.data)
}

export const getClubCoordinacio = (id: string) =>
  api.get<ClubSortidaCoordinacioResponse>(`/club/gestio/sortides/${id}/coordinacio`).then(r => r.data)

export const assignarClubCotxeManual = (inscripcioId: string, cotxeInscripcioId: string | null) =>
  api.patch(`/club/gestio/inscripcions/${inscripcioId}/assignar-cotxe`, {
    cotxe_inscripcio_id: cotxeInscripcioId
  }).then(r => r.data)

export const listClubExterns = (params?: { only_optin?: boolean; captat?: 'true' | 'false' | ''; q?: string }) =>
  api
    .get<ClubContacteExtern[]>('/club/gestio/externs', {
      params: {
        only_optin: params?.only_optin ? 'true' : undefined,
        captat: params?.captat || undefined,
        q: params?.q || undefined
      }
    })
    .then(r => r.data)

export const updateClubExtern = (
  externId: string,
  payload: { captat_per_la_secta?: boolean; accepta_emails?: boolean; notes?: string; atleta_id?: string | null }
) => api.patch<ClubContacteExtern>(`/club/gestio/externs/${externId}`, payload).then(r => r.data)

export const exportClubExternsCSV = async (params?: { only_optin?: boolean; captat?: 'true' | 'false' | ''; q?: string }) => {
  const res = await api.get<Blob>('/club/gestio/externs/export-csv', {
    responseType: 'blob',
    params: {
      only_optin: params?.only_optin ? 'true' : undefined,
      captat: params?.captat || undefined,
      q: params?.q || undefined
    }
  })
  const url = URL.createObjectURL(res.data)
  const a = document.createElement('a')
  a.href = url
  a.download = 'club_externs.csv'
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

// ============================================================
// API Públic Sense Login (/public/club/sortides/:token)
// ============================================================

export const getPublicClubSortida = (token: string, manageToken?: string, email?: string) =>
  api
    .get<ClubSortidaDetailResponse>(`/public/club/sortides/${token}`, {
      params: {
        m: manageToken || undefined,
        email: email || undefined
      }
    })
    .then(r => r.data)

export const getPublicClubModalitatGPXText = (token: string, modalitatId: string) =>
  api
    .get<string>(`/public/club/sortides/${token}/modalitats/${modalitatId}/gpx`, { responseType: 'text' })
    .then(r => r.data)

export const inscriurePublicClubExtern = (token: string, payload: InscriureExternPayload) =>
  api.post<ClubSortidaInscripcio>(`/public/club/sortides/${token}/inscriure`, payload).then(r => r.data)

export const cancelarPublicClubExtern = (token: string, manage_token: string) =>
  api.post(`/public/club/sortides/${token}/cancelar`, { manage_token }).then(r => r.data)

export const deletePublicClubFoto = (token: string, fotoId: string, opts: { email?: string; manageToken?: string }) =>
  api
    .delete(`/public/club/sortides/${token}/fotos/${fotoId}`, {
      params: {
        email: opts.email || undefined,
        m: opts.manageToken || undefined
      }
    })
    .then(r => r.data)

// ============================================================
// Compressió Client-Side + Pujada Directa a Cloudflare R2 (Àlbum Hoffman)
// ============================================================

export async function compressPhotoClientSide(
  rawFile: File,
  maxDimension = 1920,
  quality = 0.84
): Promise<{ file: File; width: number; height: number }> {
  return new Promise(resolve => {
    const img = new Image()
    const objURL = URL.createObjectURL(rawFile)
    img.onload = () => {
      URL.revokeObjectURL(objURL)
      let w = img.naturalWidth || img.width
      let h = img.naturalHeight || img.height
      if (w > maxDimension || h > maxDimension) {
        if (w >= h) {
          h = Math.round((h * maxDimension) / w)
          w = maxDimension
        } else {
          w = Math.round((w * maxDimension) / h)
          h = maxDimension
        }
      }
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve({ file: rawFile, width: w, height: h })
        return
      }
      ctx.drawImage(img, 0, 0, w, h)
      canvas.toBlob(
        blob => {
          if (!blob || blob.size >= rawFile.size) {
            resolve({ file: rawFile, width: w, height: h })
            return
          }
          const cleanName = rawFile.name.replace(/\.[^/.]+$/, '') + '.jpg'
          const compressed = new File([blob], cleanName, { type: 'image/jpeg' })
          resolve({ file: compressed, width: w, height: h })
        },
        'image/jpeg',
        quality
      )
    }
    img.onerror = () => {
      URL.revokeObjectURL(objURL)
      resolve({ file: rawFile, width: 0, height: 0 })
    }
    img.src = objURL
  })
}

export async function uploadClubPhotoDirectR2(params: {
  rawFile: File
  peuFoto?: string
  isPublicMode: boolean
  sortidaId?: string
  publicToken?: string
  email?: string
  manageToken?: string
}): Promise<ClubSortidaFoto> {
  const { rawFile, peuFoto = '', isPublicMode, sortidaId, publicToken, email, manageToken } = params
  const { file, width, height } = await compressPhotoClientSide(rawFile, 1920, 0.84)

  const presignPath = isPublicMode
    ? `/public/club/sortides/${publicToken}/fotos/presign`
    : `/club/sortides/${sortidaId}/fotos/presign`
  const registerPath = isPublicMode
    ? `/public/club/sortides/${publicToken}/fotos`
    : `/club/sortides/${sortidaId}/fotos`
  const fallbackUploadPath = isPublicMode
    ? `/public/club/sortides/${publicToken}/fotos/upload`
    : `/club/sortides/${sortidaId}/fotos/upload`

  const presign = await api
    .post<{ use_r2: boolean; upload_url?: string; r2_key?: string; public_url?: string; content_type?: string }>(
      presignPath,
      {
        filename: file.name,
        content_type: file.type || 'image/jpeg',
        email: email || '',
        manage_token: manageToken || ''
      }
    )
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

      const created = await api
        .post<ClubSortidaFoto>(registerPath, {
          r2_key: presign.r2_key,
          url: presign.public_url,
          peu_foto: peuFoto,
          amplada: width,
          alcada: height,
          mida_bytes: file.size,
          email: email || '',
          manage_token: manageToken || ''
        })
        .then(r => r.data)
      return created
    } catch {
      // Fallback net via stream backend cap a R2 sense disc local
    }
  }

  const fd = new FormData()
  fd.append('file', file)
  fd.append('peu_foto', peuFoto)
  fd.append('amplada', String(width))
  fd.append('alcada', String(height))
  if (email) fd.append('email', email)
  if (manageToken) fd.append('manage_token', manageToken)

  return api
    .post<ClubSortidaFoto>(fallbackUploadPath, fd, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    .then(r => r.data)
}
