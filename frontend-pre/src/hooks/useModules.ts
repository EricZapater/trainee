import { useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../context/AuthContext'
import { queryKeys } from '../lib/queryKeys'
import {
  canAccessActiveModule,
  getActiveModules,
  isActiveModuleEnabled,
  type ActiveModulesMap,
  type ModuleKey
} from '../api/modules'

export function useModules() {
  const { user, isAuthenticated } = useAuth()
  const scope = user ? `${user.id}:${user.rol}` : undefined

  const query = useQuery<ActiveModulesMap>({
    queryKey: queryKeys.modules.active(scope),
    queryFn: getActiveModules,
    enabled: isAuthenticated && Boolean(scope),
    staleTime: 60_000
  })

  const modules = query.data

  const checkEnabled = useCallback(
    (key: ModuleKey) => isActiveModuleEnabled(modules, key),
    [modules]
  )

  const checkAccess = useCallback(
    (key: ModuleKey) => canAccessActiveModule(modules, key),
    [modules]
  )

  return {
    modules,
    isLoading: isAuthenticated && Boolean(scope) && query.isLoading,
    isError: query.isError,
    isModuleEnabled: checkEnabled,
    canAccessModule: checkAccess
  }
}
