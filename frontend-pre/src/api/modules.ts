import api from './client'

export type ModuleRole = 'atleta' | 'entrenador' | 'admin'
export type ModuleKey = 'academia'

export const MODULE_ROLES: readonly ModuleRole[] = ['atleta', 'entrenador', 'admin'] as const
export const REGISTERED_MODULES: readonly ModuleKey[] = ['academia'] as const

export interface ActiveModuleState {
  enabled: boolean
  accessible: boolean
}

export type ActiveModulesMap = Record<ModuleKey, ActiveModuleState>

export interface ModuleConfig {
  enabled: boolean
  allowed_roles: ModuleRole[]
}

export type ModulesMap = Record<ModuleKey, ModuleConfig>

export interface UpdateModuleConfigPayload {
  enabled: boolean
  allowed_roles: ModuleRole[]
}

export function isActiveModuleEnabled(
  modules: Partial<ActiveModulesMap> | undefined,
  key: ModuleKey
): boolean {
  return Boolean(modules?.[key]?.enabled)
}

export function canAccessActiveModule(
  modules: Partial<ActiveModulesMap> | undefined,
  key: ModuleKey
): boolean {
  return Boolean(modules?.[key]?.enabled && modules?.[key]?.accessible)
}

export async function getActiveModules(): Promise<ActiveModulesMap> {
  const res = await api.get<ActiveModulesMap>('/modules')
  return res.data
}

export async function listAdminModules(): Promise<ModulesMap> {
  const res = await api.get<ModulesMap>('/admin/modules')
  return res.data
}

export async function updateAdminModule(
  key: ModuleKey,
  payload: UpdateModuleConfigPayload
): Promise<ModuleConfig> {
  const res = await api.put<ModuleConfig>(`/admin/modules/${key}`, payload)
  return res.data
}
