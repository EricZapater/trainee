import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

export type AppLang = 'ca' | 'es' | 'en'
export type BackendIdioma = 'CAT' | 'ESP' | 'ENG'

export const LANG_STORAGE_KEY = 'trainee_lang'

const LOCALE_LOADERS: Record<AppLang, () => Promise<{ default: Record<string, unknown> }>> = {
  ca: () => import('./ca.json'),
  es: () => import('./es.json'),
  en: () => import('./en.json'),
}

const inFlightLoads = new Map<AppLang, Promise<void>>()
let initPromise: Promise<void> | null = null

export function backendIdiomaToLang(idioma?: string | null): AppLang {
  const norm = (idioma || '').toUpperCase().trim()
  if (norm === 'ESP' || norm === 'ES') return 'es'
  if (norm === 'ENG' || norm === 'EN') return 'en'
  return 'ca'
}

export function langToBackendIdioma(lang: AppLang): BackendIdioma {
  if (lang === 'es') return 'ESP'
  if (lang === 'en') return 'ENG'
  return 'CAT'
}

export function getDateLocale(lang?: string): string {
  const code = (lang || i18n.language || 'ca').slice(0, 2).toLowerCase()
  if (code === 'en') return 'en-GB'
  if (code === 'es') return 'es-ES'
  return 'ca-ES'
}

function getInitialLang(): AppLang {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY)
    if (saved === 'ca' || saved === 'es' || saved === 'en') return saved
  } catch {
    // Ignore storage errors in non-browser/restricted contexts
  }
  return 'ca'
}

void i18n.use(initReactI18next).init({
  resources: {},
  lng: getInitialLang(),
  fallbackLng: 'ca',
  interpolation: {
    escapeValue: false,
  },
  initAsync: false,
})

export async function ensureLanguageLoaded(lang: AppLang): Promise<void> {
  if (i18n.hasResourceBundle(lang, 'translation')) return
  const existing = inFlightLoads.get(lang)
  if (existing) return existing

  const promise = LOCALE_LOADERS[lang]()
    .then((mod) => {
      i18n.addResourceBundle(lang, 'translation', mod.default, true, true)
    })
    .finally(() => {
      inFlightLoads.delete(lang)
    })

  inFlightLoads.set(lang, promise)
  return promise
}

export async function initI18n(): Promise<void> {
  if (!initPromise) {
    const initialLang = getInitialLang()
    initPromise = ensureLanguageLoaded(initialLang).then(async () => {
      if ((i18n.language || '').slice(0, 2) !== initialLang) {
        await i18n.changeLanguage(initialLang)
      }
    })
  }
  return initPromise
}

export async function changeAppLanguage(lang: AppLang): Promise<void> {
  await ensureLanguageLoaded(lang)
  await i18n.changeLanguage(lang)
}

export default i18n
