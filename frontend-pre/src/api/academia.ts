import api from './client'

export interface AcademiaCategoria {
  id: string
  nom_normalitzat: string
  nom: string
  ordre: number
  num_llicons: number
  created_at: string
}

export interface AcademiaImatgeItem {
  id: string
  titol: string
  r2_key: string
  url: string
}

export interface AcademiaDocumentItem {
  id: string
  nom: string
  mida_bytes: number
  r2_key: string
  url: string
}

export interface AcademiaChecklistItem {
  id: string
  text: string
}

export interface AcademiaVideo {
  id: string
  llico_id: string
  titol: string
  r2_key: string
  fallback_url?: string
  stream_url?: string
  content_type: string
  mida_bytes: number
  durada_segons: number
  ordre: number
  meu_ultim_segon: number
  meu_percentatge: number
  meu_completat: boolean
  created_at?: string
}

export interface UpsertAcademiaVideoInput {
  id?: string
  titol: string
  r2_key: string
  fallback_url?: string
  content_type: string
  mida_bytes: number
  durada_segons: number
  ordre: number
}

export interface AcademiaLlico {
  id: string
  titol: string
  descripcio: string
  categoria_id?: string | null
  categoria_nom: string
  tags: string[]
  ordre: number
  publicada: boolean
  es_publica: boolean
  magic_token?: string
  portada_r2_key: string
  portada_url: string
  imatges: AcademiaImatgeItem[]
  documents: AcademiaDocumentItem[]
  checklist?: AcademiaChecklistItem[]
  form_id?: string | null
  form_titol?: string | null
  autor_id?: string | null
  autor_nom?: string | null
  videos: AcademiaVideo[]
  videos_count: number
  meu_vista: boolean
  meu_completada?: boolean
  meu_checklist_completats?: string[]
  meu_percentatge: number
  total_visites_internes: number
  total_visites_externes: number
  created_at: string
  updated_at: string
}

export interface UpsertAcademiaLlicoPayload {
  titol: string
  descripcio: string
  categoria_id?: string | null
  nova_categoria_nom?: string
  tags: string[]
  ordre: number
  publicada: boolean
  es_publica: boolean
  portada_r2_key: string
  portada_url: string
  imatges: AcademiaImatgeItem[]
  documents: AcademiaDocumentItem[]
  checklist?: AcademiaChecklistItem[]
  form_id?: string | null
  videos: UpsertAcademiaVideoInput[]
}

export interface AcademiaPublicMagicResponse {
  requereix_registre: boolean
  llico_id: string
  titol: string
  categoria_nom: string
  tags: string[]
  portada_url: string
  llico_desbloquejada?: AcademiaLlico
}

export interface AcademiaVideoStatCell {
  percentatge: number
  completat: boolean
  max_segons: number
}

export interface AcademiaViewerAnalyticsRow {
  usuari_id?: string | null
  nom: string
  email: string
  rol?: string
  origen: string
  num_obertures: number
  primera_visita_at: string
  ultima_visita_at: string
  progres_per_video: Record<string, AcademiaVideoStatCell>
  checklist_completats?: string[]
  mitjana_pct: number
}

export interface AcademiaPendingTraineeRow {
  usuari_id: string
  nom: string
  email: string
  entrenador_nom: string
}

export interface AcademiaLlicoAnaliticaResponse {
  llico_id: string
  titol: string
  total_trainees_actius: number
  trainees_vistos: number
  trainees_completats: number
  trainees_pendents: number
  visitants_magic_link: number
  videos: AcademiaVideo[]
  checklist?: AcademiaChecklistItem[]
  vistos_interns: AcademiaViewerAnalyticsRow[]
  pendents_interns: AcademiaPendingTraineeRow[]
  visitants_externs: AcademiaViewerAnalyticsRow[]
}

// ============================================================
// Endpoints Interns & Backoffice
// ============================================================

export const listAcademiaCategories = () =>
  api.get<AcademiaCategoria[]>('/academia/categories').then(r => r.data)

export const createAcademiaCategoria = (nom: string, ordre = 0) =>
  api.post<AcademiaCategoria>('/academia/gestio/categories', { nom, ordre }).then(r => r.data)

export const deleteAcademiaCategoria = (id: string) =>
  api.delete(`/academia/gestio/categories/${id}`).then(r => r.data)

export const listAcademiaLlicons = (incloure_esborranys = false) =>
  api
    .get<AcademiaLlico[]>('/academia/llicons', {
      params: incloure_esborranys ? { incloure_esborranys: 'true' } : {}
    })
    .then(r => r.data)

export const getAcademiaLlico = (id: string, no_track = false) =>
  api
    .get<AcademiaLlico>(`/academia/llicons/${id}`, {
      params: no_track ? { no_track: 'true' } : {}
    })
    .then(r => r.data)

export const createAcademiaLlico = (payload: UpsertAcademiaLlicoPayload) =>
  api.post<AcademiaLlico>('/academia/gestio/llicons', payload).then(r => r.data)

export const updateAcademiaLlico = (id: string, payload: UpsertAcademiaLlicoPayload) =>
  api.put<AcademiaLlico>(`/academia/gestio/llicons/${id}`, payload).then(r => r.data)

export const deleteAcademiaLlico = (id: string) =>
  api.delete(`/academia/gestio/llicons/${id}`).then(r => r.data)

export const regenerarAcademiaMagicToken = (id: string) =>
  api.post<{ magic_token: string }>(`/academia/gestio/llicons/${id}/regenerar-magic-token`).then(r => r.data)

export const getAcademiaLlicoAnalitica = (id: string) =>
  api.get<AcademiaLlicoAnaliticaResponse>(`/academia/gestio/llicons/${id}/analitica`).then(r => r.data)

export const recordAcademiaVideoProgres = (
  llicoId: string,
  videoId: string,
  ultim_segon: number,
  durada_segons: number
) =>
  api
    .post(`/academia/llicons/${llicoId}/videos/${videoId}/progres`, {
      ultim_segon: Math.floor(ultim_segon),
      durada_segons: Math.floor(durada_segons)
    })
    .then(r => r.data)

export const markAcademiaLlicoCompletada = (llicoId: string, completada = true) =>
  api
    .post<{ completada: boolean }>(`/academia/llicons/${llicoId}/completar`, { completada })
    .then(r => r.data)

export const updateAcademiaChecklistProgress = (llicoId: string, completats: string[]) =>
  api
    .put<{ checklist_completats: string[] }>(`/academia/llicons/${llicoId}/checklist`, { completats })
    .then(r => r.data)

// ============================================================
// Endpoints Públics Magic Link (/public/academia/:token)
// ============================================================

export const getPublicMagicLlico = (token: string, visitant_nom?: string, visitant_email?: string) =>
  api
    .get<AcademiaPublicMagicResponse>(`/public/academia/${token}`, {
      params: visitant_email && visitant_nom ? { visitant_nom, visitant_email } : {}
    })
    .then(r => r.data)

export const unlockPublicMagicLlico = (token: string, nom: string, email: string) =>
  api.post<AcademiaPublicMagicResponse>(`/public/academia/${token}/desbloquejar`, { nom, email }).then(r => r.data)

export const recordPublicMagicVideoProgres = (
  token: string,
  videoId: string,
  ultim_segon: number,
  durada_segons: number,
  visitant_nom: string,
  visitant_email: string
) =>
  api
    .post(`/public/academia/${token}/videos/${videoId}/progres`, {
      ultim_segon: Math.floor(ultim_segon),
      durada_segons: Math.floor(durada_segons),
      visitant_nom,
      visitant_email
    })
    .then(r => r.data)

// ============================================================
// Pujada Multimèdia a Cloudflare R2 (Imatges, PDFs i Vídeos Directes)
// ============================================================

export const uploadAcademiaAsset = async (file: File, folder = 'academia/assets') => {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('folder', folder)
  try {
    const r = await api.post<{ r2_key: string; url: string; filename: string; mida_bytes: number }>(
      '/academia/gestio/upload-asset',
      fd,
      {
        headers: { 'Content-Type': 'multipart/form-data' }
      }
    )
    return r.data
  } catch (err: unknown) {
    const status =
      typeof err === 'object' && err !== null && 'response' in err
        ? (err as { response?: { status?: number } }).response?.status
        : undefined
    if (status === 413) {
      throw new Error('El fitxer supera el límit de mida permès pel servidor (HTTP 413).', { cause: err })
    }
    throw err
  }
}

export function inspectLocalVideoFile(file: File): Promise<{ durationSeconds: number; playable: boolean }> {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    let settled = false
    const finish = (durationSeconds: number, playable: boolean) => {
      if (settled) return
      settled = true
      URL.revokeObjectURL(url)
      resolve({ durationSeconds: Math.max(0, Math.round(durationSeconds || 0)), playable })
    }
    video.onloadedmetadata = () => {
      finish(Number.isFinite(video.duration) ? video.duration : 0, true)
    }
    video.onerror = () => {
      finish(0, false)
    }
    setTimeout(() => finish(0, true), 6000)
    video.src = url
  })
}

export async function uploadAcademiaVideoDirectR2(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ r2_key: string; fallback_url: string; content_type: string; mida_bytes: number; durada_segons: number }> {
  const contentType = file.type || 'video/mp4'
  const meta = await inspectLocalVideoFile(file)
  if (!meta.playable) {
    throw new Error(
      'Aquest fitxer de vídeo no té un còdec HTML5 estàndard (pot ser un .MOV HEVC). Exporta’l com a .MP4 (H.264) abans de pujar-lo.'
    )
  }

  const presign = await api
    .post<{ use_r2: boolean; upload_url?: string; r2_key?: string; content_type?: string }>('/academia/gestio/presign-video', {
      filename: file.name,
      content_type: contentType
    })
    .then(r => r.data)

  if (presign.use_r2 && presign.upload_url && presign.r2_key) {
    try {
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('PUT', presign.upload_url!, true)
        xhr.setRequestHeader('Content-Type', presign.content_type || contentType)
        xhr.upload.onprogress = evt => {
          if (evt.lengthComputable && onProgress) {
            onProgress(Math.round((evt.loaded * 100) / evt.total))
          }
        }
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            onProgress?.(100)
            resolve()
          } else {
            reject(new Error(`Error pujant el fitxer (HTTP ${xhr.status})`))
          }
        }
        xhr.onerror = () => reject(new Error('Error de xarxa/CORS pujant el fitxer'))
        xhr.send(file)
      })
      return {
        r2_key: presign.r2_key,
        fallback_url: '',
        content_type: presign.content_type || contentType,
        mida_bytes: file.size,
        durada_segons: meta.durationSeconds
      }
    } catch (directErr) {
      // Fallback automàtic via backend si el fitxer és menor de 95 MB i hi hagués cap bloqueig CORS a R2
      if (file.size <= 95 * 1024 * 1024) {
        const fb = await uploadAcademiaAsset(file, 'academia/videos')
        onProgress?.(100)
        return {
          r2_key: fb.r2_key,
          fallback_url: fb.url,
          content_type: contentType,
          mida_bytes: file.size,
          durada_segons: meta.durationSeconds
        }
      }
      throw directErr
    }
  }

  // Entorn local sense R2 configurat
  const fb = await uploadAcademiaAsset(file, 'academia/videos')
  onProgress?.(100)
  return {
    r2_key: fb.r2_key,
    fallback_url: fb.url,
    content_type: contentType,
    mida_bytes: file.size,
    durada_segons: meta.durationSeconds
  }
}
