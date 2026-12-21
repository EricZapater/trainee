import api from './client'

export interface AdminUser {
  id: string
  nom: string
  cognoms: string
  email: string
  rol: 'atleta' | 'entrenador' | 'admin'
  es_administracio?: boolean
  es_editor_academia?: boolean
  es_estadistiques?: boolean
  compromis_wellness?: boolean
  actiu: boolean
  idioma?: string
  brevo_sync_status?: string
  created_at: string
}

export interface ImpersonateResponse {
  token: string
  user: {
    id: string
    nom: string
    cognoms?: string
    email: string
    rol: 'atleta' | 'entrenador' | 'admin'
    es_administracio?: boolean
    es_editor_academia?: boolean
    es_estadistiques?: boolean
    must_change_password?: boolean
    idioma?: string
    actiu: boolean
  }
}

export async function getUsuaris(): Promise<AdminUser[]> {
  const res = await api.get<AdminUser[]>('/admin/usuaris')
  return res.data
}

export async function impersonateUser(id: string): Promise<ImpersonateResponse> {
  const res = await api.post<ImpersonateResponse>(`/admin/impersonate/${id}`)
  return res.data
}

export async function resetUserPassword(id: string): Promise<{ message: string }> {
  const res = await api.post<{ message: string }>(`/admin/usuaris/${id}/reset-password`)
  return res.data
}

export async function toggleUserAdministracio(id: string, es_administracio: boolean): Promise<{ message: string; es_administracio: boolean }> {
  const res = await api.patch<{ message: string; es_administracio: boolean }>(`/admin/usuaris/${id}/administracio`, { es_administracio })
  return res.data
}

export async function toggleUserEditorAcademia(id: string, es_editor_academia: boolean): Promise<{ message: string; es_editor_academia: boolean }> {
  const res = await api.patch<{ message: string; es_editor_academia: boolean }>(`/admin/usuaris/${id}/editor-academia`, { es_editor_academia })
  return res.data
}

export async function toggleUserEstadistiques(id: string, es_estadistiques: boolean): Promise<{ message: string; es_estadistiques: boolean }> {
  const res = await api.patch<{ message: string; es_estadistiques: boolean }>(`/admin/usuaris/${id}/estadistiques`, { es_estadistiques })
  return res.data
}

export async function toggleUserCompromisWellness(id: string, compromis_wellness: boolean): Promise<{ message: string; compromis_wellness: boolean }> {
  const res = await api.patch<{ message: string; compromis_wellness: boolean }>(`/admin/usuaris/${id}/compromis-wellness`, { compromis_wellness })
  return res.data
}

export async function forceBrevoSync(id: string): Promise<{ message: string }> {
  const res = await api.post<{ message: string }>(`/admin/usuaris/${id}/brevo-sync`)
  return res.data
}

// ============================================================
// Quadratura Ad-hoc Admin: DATOS FACTURACION -> Atletes & UNEs
// ============================================================

export interface AdminFormSimpleOption {
  id: string
  titol: string
  responses_count: number
}

export interface AdminAthleteCandidateOption {
  usuari_id: string
  atleta_id: string
  nom_complet: string
  email: string
  actiu: boolean
  nif_actual: string
  unitat_negoci_ids: string[]
}

export interface AdminBillingSyncRow {
  response_id: string
  created_at: string
  sincronitzat_at?: string | null
  es_duplicat_antic: boolean
  nom_candidat: string
  email_candidat: string
  telefon_candidat: string
  semafor: 'verd' | 'ambar' | 'gris' | 'sincronitzat'
  motiu_match: string
  matched_usuari_id?: string | null
  matched_nom?: string
  matched_email?: string
  nif_actual_atleta?: string
  nom_fiscal: string
  tipus_id_fiscal: string
  nif_cif: string
  adreca: string
  cp: string
  poblacio: string
  provincia: string
  pais: string
  activitat_raw: string
  suggested_une_ids: string[]
}

export interface AdminBillingSyncPreviewResponse {
  selected_form_id: string
  selected_form_nom: string
  forms: AdminFormSimpleOption[]
  unitats_negoci: Array<{ id: string; codi: string; nom: string; activa: boolean }>
  atletes: AdminAthleteCandidateOption[]
  activitats_uniques: string[]
  default_map_une: Record<string, string[]>
  total_respostes: number
  verds: number
  ambars: number
  grisos: number
  ja_sincronitzats: number
  files: AdminBillingSyncRow[]
}

export interface AdminBillingSyncApplyItem {
  response_id: string
  usuari_id: string
  nom_fiscal: string
  tipus_id_fiscal: string
  nif_cif: string
  adreca: string
  cp: string
  poblacio: string
  provincia: string
  pais: string
  telefon: string
  unitat_negoci_ids: string[]
}

export interface AdminBillingSyncApplyResponse {
  aplicats: number
  errors?: string[]
}

export async function getAdminBillingSyncPreview(form_id?: string): Promise<AdminBillingSyncPreviewResponse> {
  const res = await api.get<AdminBillingSyncPreviewResponse>('/admin/forms/facturacio-sync', {
    params: form_id ? { form_id } : {}
  })
  return res.data
}

export async function applyAdminBillingSync(items: AdminBillingSyncApplyItem[]): Promise<AdminBillingSyncApplyResponse> {
  const res = await api.post<AdminBillingSyncApplyResponse>('/admin/forms/facturacio-sync/aplicar', { items })
  return res.data
}

// ============================================================
// Monitor d'Emmagatzematge Cloudflare R2 (Admin)
// ============================================================

export interface R2FolderUsage {
  prefix: string
  label: string
  files_count: number
  total_bytes: number
  percent: number
}

export interface R2FileSummary {
  key: string
  url: string
  folder: string
  size_bytes: number
  last_modified: string
}

export interface R2StorageStats {
  use_r2: boolean
  bucket_name: string
  free_tier_limit_bytes: number
  total_bytes: number
  total_files: number
  usage_percent: number
  folders: R2FolderUsage[]
  top_files: R2FileSummary[]
  cached_at: string
  from_cache: boolean
}

export async function getR2StorageStats(refresh = false): Promise<R2StorageStats> {
  const res = await api.get<R2StorageStats>('/admin/r2-storage', {
    params: refresh ? { refresh: 'true' } : {}
  })
  return res.data
}

export async function deleteR2StorageObject(key: string): Promise<{ status: string }> {
  const res = await api.delete<{ status: string }>('/admin/r2-storage/object', {
    data: { key }
  })
  return res.data
}
