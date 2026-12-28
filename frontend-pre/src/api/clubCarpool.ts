import api from './client'

export type ClubCarpoolEventType = 'sortida' | 'cursa' | 'training_camp'
export type ClubCarpoolTransportType = 'propi' | 'ofereix_cotxe' | 'passatger' | 'pendent_cotxe'

export interface ClubCarpoolEventItem {
  tipus: ClubCarpoolEventType
  event_id: string
  titol: string
  data_hora: string
  ubicacio: string
  esport: string
  cotxes_count: number
  places_lliures: number
  pendents_count: number
  meu_transport: string
  meu_cotxe_origen: string
  estic_inscrit: boolean
}

export interface ClubCarpoolPassengerItem {
  entry_id: string
  usuari_id?: string
  nom: string
  tipus: 'intern' | 'extern'
  estat_solicitud: 'pendent' | 'acceptat' | 'rebutjat'
}

export interface ClubCarpoolCarItem {
  entry_id: string
  usuari_id?: string
  nom: string
  tipus: 'intern' | 'extern'
  cotxe_origen: string
  cotxe_hora: string
  cotxe_places_totals: number
  places_ocupades: number
  places_lliures: number
  cotxe_notes: string
  passatgers: ClubCarpoolPassengerItem[]
  solicituds_pendents: number
}

export interface ClubCarpoolPendingItem {
  entry_id: string
  usuari_id?: string
  nom: string
  tipus: 'intern' | 'extern'
  cotxe_origen: string
  cotxe_notes: string
  alerta_sense_cotxe: boolean
}

export interface ClubCarpoolMyStatus {
  entry_id: string
  transport_tipus: ClubCarpoolTransportType
  cotxe_origen: string
  cotxe_hora: string
  cotxe_places_totals: number
  cotxe_notes: string
  cotxe_entry_id?: string | null
  conductor_nom?: string
  estat_solicitud?: 'pendent' | 'acceptat' | 'rebutjat'
  alerta_sense_cotxe: boolean
}

export interface ClubCarpoolEventDetail {
  event: ClubCarpoolEventItem
  cotxes: ClubCarpoolCarItem[]
  pendents: ClubCarpoolPendingItem[]
  meu_estat?: ClubCarpoolMyStatus | null
}

export interface UpsertClubCarpoolPayload {
  transport_tipus: ClubCarpoolTransportType
  cotxe_origen?: string
  cotxe_hora?: string
  cotxe_places_totals?: number
  cotxe_notes?: string
  cotxe_entry_id?: string | null
}

export async function listClubCarpoolEvents(tipus?: ClubCarpoolEventType | ''): Promise<ClubCarpoolEventItem[]> {
  const res = await api.get<ClubCarpoolEventItem[]>('/club/carpool/events', {
    params: tipus ? { tipus } : undefined
  })
  return res.data || []
}

export async function getClubCarpoolEventDetail(
  tipus: ClubCarpoolEventType,
  eventId: string
): Promise<ClubCarpoolEventDetail> {
  const res = await api.get<ClubCarpoolEventDetail>(`/club/carpool/${tipus}/${eventId}`)
  return res.data
}

export async function upsertMyClubCarpool(
  tipus: ClubCarpoolEventType,
  eventId: string,
  payload: UpsertClubCarpoolPayload
): Promise<ClubCarpoolEventDetail> {
  const res = await api.put<ClubCarpoolEventDetail>(`/club/carpool/${tipus}/${eventId}/me`, payload)
  return res.data
}

export async function deleteMyClubCarpool(
  tipus: ClubCarpoolEventType,
  eventId: string
): Promise<void> {
  await api.delete(`/club/carpool/${tipus}/${eventId}/me`)
}

export async function assignClubCarpoolManual(
  tipus: ClubCarpoolEventType,
  eventId: string,
  entryId: string,
  cotxeEntryId: string | null
): Promise<void> {
  await api.patch(`/club/gestio/carpool/${tipus}/${eventId}/assignar/${entryId}`, {
    cotxe_entry_id: cotxeEntryId
  })
}
