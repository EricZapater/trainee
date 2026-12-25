import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react'
import type { Usuari, AuthState } from '../types'
import api, { isPublicAppRoute } from '../api/client'
import i18n, { backendIdiomaToLang, changeAppLanguage, LANG_STORAGE_KEY } from '../i18n'

interface AuthContextType extends AuthState {
  login: (token: string, user: Usuari) => void
  logout: () => void
  refreshUser: () => Promise<void>
  impersonate: (userToken: string, targetUser: Usuari) => void
  restoreAdminSession: () => Promise<void>
  isEntrenador: boolean
  isAtleta: boolean
  isAdmin: boolean
  hasFinanceAccess: boolean
  hasAcademiaEditAccess: boolean
  hasStatisticsAccess: boolean
  isAdminImpersonating: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

function syncLanguageFromUser(u: Usuari | null) {
  if (!u?.idioma) return
  const next = backendIdiomaToLang(u.idioma)
  if ((i18n.language || '').slice(0, 2) !== next) {
    void changeAppLanguage(next)
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next)
    } catch {
      // Ignore storage errors
    }
  }
}

function readSavedUser(): Usuari | null {
  try {
    const savedUser = localStorage.getItem('trainee_usuari')
    if (!savedUser) return null
    return JSON.parse(savedUser) as Usuari
  } catch {
    localStorage.removeItem('trainee_usuari')
    return null
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Usuari | null>(() => readSavedUser())
  const [token, setToken] = useState<string | null>(() => (readSavedUser() ? 'cookie' : null))
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    const saved = readSavedUser()
    return !(isPublicAppRoute(window.location.pathname) && !saved)
  })
  const [isAdminImpersonating, setIsAdminImpersonating] = useState<boolean>(() => {
    return Boolean(readSavedUser()) && sessionStorage.getItem('trainee_impersonating') === '1'
  })

  useEffect(() => {
    // Eliminem tokens JWT antics de localStorage ara que la sessió viatja en cookies HttpOnly
    localStorage.removeItem('trainee_token')
    localStorage.removeItem('admin_token')
    localStorage.removeItem('admin_user')

    const savedUser = readSavedUser()
    if (savedUser) {
      syncLanguageFromUser(savedUser)
    }

    if (isPublicAppRoute(window.location.pathname) && !savedUser) {
      return
    }

    api.get<Usuari>('/auth/me')
      .then((res) => {
        if (res.data) {
          setUser(res.data)
          setToken('cookie')
          localStorage.setItem('trainee_usuari', JSON.stringify(res.data))
          setIsAdminImpersonating(sessionStorage.getItem('trainee_impersonating') === '1')
          syncLanguageFromUser(res.data)
        }
      })
      .catch((err) => {
        if (err?.response?.status === 401) {
          setUser(null)
          setToken(null)
          setIsAdminImpersonating(false)
          localStorage.removeItem('trainee_usuari')
          sessionStorage.removeItem('trainee_impersonating')
        }
      })
      .finally(() => {
        setIsLoading(false)
      })
  }, [])

  const login = useCallback((_newToken: string, newUser: Usuari) => {
    setToken('cookie')
    setUser(newUser)
    localStorage.removeItem('trainee_token')
    localStorage.removeItem('admin_token')
    localStorage.removeItem('admin_user')
    localStorage.setItem('trainee_usuari', JSON.stringify(newUser))
    sessionStorage.removeItem('trainee_impersonating')
    setIsAdminImpersonating(false)
    syncLanguageFromUser(newUser)
  }, [])

  const logout = useCallback(() => {
    void api.post('/auth/logout').catch(() => {})
    setToken(null)
    setUser(null)
    setIsAdminImpersonating(false)
    localStorage.removeItem('trainee_token')
    localStorage.removeItem('trainee_usuari')
    localStorage.removeItem('admin_token')
    localStorage.removeItem('admin_user')
    sessionStorage.removeItem('trainee_impersonating')
  }, [])

  const impersonate = useCallback((_userToken: string, targetUser: Usuari) => {
    setToken('cookie')
    setUser(targetUser)
    localStorage.removeItem('trainee_token')
    localStorage.setItem('trainee_usuari', JSON.stringify(targetUser))
    sessionStorage.setItem('trainee_impersonating', '1')
    setIsAdminImpersonating(true)
    syncLanguageFromUser(targetUser)
  }, [])

  const restoreAdminSession = useCallback(async () => {
    try {
      const res = await api.post<{ user: Usuari }>('/admin/restore-session')
      if (res.data?.user) {
        setToken('cookie')
        setUser(res.data.user)
        localStorage.setItem('trainee_usuari', JSON.stringify(res.data.user))
        sessionStorage.removeItem('trainee_impersonating')
        setIsAdminImpersonating(false)
        syncLanguageFromUser(res.data.user)
      }
    } catch (e) {
      console.error('Error restoring admin user:', e)
    }
  }, [])

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.get<Usuari>('/auth/me')
      if (res.data) {
        setUser(res.data)
        setToken('cookie')
        localStorage.setItem('trainee_usuari', JSON.stringify(res.data))
        syncLanguageFromUser(res.data)
      }
    } catch (e) {
      console.error('Error refreshing user:', e)
    }
  }, [])

  const isEntrenador = user?.rol === 'entrenador' || user?.rol === 'admin'
  const isAtleta = user?.rol === 'atleta' || user?.rol === 'admin'
  const isAdmin = user?.rol === 'admin'
  const hasFinanceAccess = isAdmin || (user?.rol === 'entrenador' && Boolean(user?.es_administracio))
  const hasAcademiaEditAccess = isAdmin || Boolean(user?.es_editor_academia)
  const hasStatisticsAccess = isAdmin || Boolean(user?.es_estadistiques)

  const value = useMemo<AuthContextType>(() => ({
    user,
    token,
    isAuthenticated: !!token && !!user,
    isLoading,
    login,
    logout,
    refreshUser,
    impersonate,
    restoreAdminSession,
    isEntrenador,
    isAtleta,
    isAdmin,
    hasFinanceAccess,
    hasAcademiaEditAccess,
    hasStatisticsAccess,
    isAdminImpersonating,
  }), [
    user,
    token,
    isLoading,
    login,
    logout,
    refreshUser,
    impersonate,
    restoreAdminSession,
    isEntrenador,
    isAtleta,
    isAdmin,
    hasFinanceAccess,
    hasAcademiaEditAccess,
    hasStatisticsAccess,
    isAdminImpersonating,
  ])

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
