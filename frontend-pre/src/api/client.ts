import axios from 'axios'

const baseURL = import.meta.env.VITE_API_URL || '/api'

export function isPublicAppRoute(pathname: string): boolean {
  if (pathname === '/login' || pathname === '/reset-password') return true
  if (/^\/forms\/[^/]+$/.test(pathname) && !pathname.endsWith('/edit') && !pathname.endsWith('/responses')) {
    return true
  }
  if (/^\/academia\/p\/[^/]+$/.test(pathname)) return true
  if (/^\/club\/s\/[^/]+$/.test(pathname)) return true
  if (/^\/club\/c\/[^/]+$/.test(pathname)) return true
  return false
}

let isRedirectingToLogin = false

const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json'
  }
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const reqUrl = String(error.config?.url || '')
    const isAuthCheck = reqUrl.includes('/auth/me') || reqUrl.includes('/auth/login') || reqUrl.includes('/auth/logout') || reqUrl.includes('/admin/restore-session')
    if (error.response?.status === 401) {
      localStorage.removeItem('trainee_token')
      localStorage.removeItem('trainee_usuari')
      localStorage.removeItem('admin_token')
      localStorage.removeItem('admin_user')
      sessionStorage.removeItem('trainee_impersonating')
      if (!isPublicAppRoute(window.location.pathname) && !isAuthCheck && !isRedirectingToLogin) {
        isRedirectingToLogin = true
        window.location.href = '/login'
      }
    } else if (
      error.response?.status === 428 &&
      error.response?.data?.error === 'CONSENT_REQUIRED' &&
      window.location.pathname !== '/legal-consent'
    ) {
      const redirect = encodeURIComponent(window.location.pathname + window.location.search)
      window.location.href = `/legal-consent?redirect=${redirect}`
    }
    return Promise.reject(error)
  }
)

export default api
