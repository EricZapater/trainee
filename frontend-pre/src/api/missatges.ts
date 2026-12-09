import api from './client'
import type { ClubCarpoolEventType } from './clubCarpool'

export interface MissatgeUserSummary {
  id: string
  nom: string
  cognoms: string
  rol: string
  email?: string
  idioma?: string
}

export interface MissatgeConversa {
  id: string
  altre_usuari_id: string
  altre_usuari_nom: string
  altre_usuari_rol: string
  ultim_missatge_cos: string
  ultim_missatge_tipus: string
  ultim_missatge_at: string
  no_llegits: number
}

export interface MissatgeItem {
  id: string
  conversa_id: string
  emissor_id: string
  emissor_nom: string
  receptor_id: string
  cos: string
  tipus: 'normal' | 'carpool_solicitud' | 'carpool_resposta'
  ref_event_tipus?: ClubCarpoolEventType | ''
  ref_event_id?: string | null
  ref_entry_id?: string | null
  ref_estat?: string
  llegit_at?: string | null
  created_at: string
}

export interface PushSubscriptionItem {
  id: string
  usuari_id: string
  endpoint: string
  user_agent: string
  created_at: string
}

export async function searchMessagingUsers(q = ''): Promise<MissatgeUserSummary[]> {
  const res = await api.get<MissatgeUserSummary[]>('/missatges/usuaris', {
    params: q ? { q } : undefined
  })
  return res.data || []
}

export async function listConverses(): Promise<MissatgeConversa[]> {
  const res = await api.get<MissatgeConversa[]>('/missatges/converses')
  return res.data || []
}

export async function getUnreadMessagesCount(): Promise<number> {
  const res = await api.get<{ unread_count: number }>('/missatges/unread-count')
  return res.data?.unread_count || 0
}

export async function createOrGetConversa(receptorId: string): Promise<MissatgeConversa> {
  const res = await api.post<MissatgeConversa>('/missatges/converses', { receptor_id: receptorId })
  return res.data
}

export async function getConversaMessages(
  conversaId: string
): Promise<{ conversa: MissatgeConversa; missatges: MissatgeItem[] }> {
  const res = await api.get<{ conversa: MissatgeConversa; missatges: MissatgeItem[] }>(
    `/missatges/converses/${conversaId}`
  )
  return res.data
}

export async function sendMissatge(conversaId: string, cos: string): Promise<MissatgeItem> {
  const res = await api.post<MissatgeItem>(`/missatges/converses/${conversaId}/missatges`, { cos })
  return res.data
}

export async function respondClubCarpoolRequest(
  tipus: ClubCarpoolEventType,
  eventId: string,
  entryId: string,
  accio: 'acceptar' | 'rebutjar',
  missatge = ''
): Promise<void> {
  await api.post(`/club/carpool/${tipus}/${eventId}/solicituds/${entryId}/respondre`, {
    accio,
    missatge
  })
}

export async function getVAPIDPublicKey(): Promise<string> {
  const res = await api.get<{ public_key: string }>('/push/vapid-public-key')
  return res.data.public_key
}

export async function listPushSubscriptions(): Promise<PushSubscriptionItem[]> {
  const res = await api.get<PushSubscriptionItem[]>('/push/subscriptions')
  return res.data || []
}

export async function savePushSubscription(payload: {
  endpoint: string
  keys: { p256dh: string; auth: string }
  user_agent?: string
}): Promise<void> {
  await api.post('/push/subscriptions', payload)
}

export async function removePushSubscription(endpoint: string): Promise<void> {
  await api.delete('/push/subscriptions', { data: { endpoint } })
}

export async function sendTestPush(): Promise<{ sent: number; failed: number }> {
  const res = await api.post<{ sent: number; failed: number }>('/push/test')
  return res.data
}
