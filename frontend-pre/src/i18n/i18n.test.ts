import { describe, expect, it } from 'vitest'
import ca from './ca.json'
import es from './es.json'
import en from './en.json'
import i18n, { backendIdiomaToLang, changeAppLanguage, getDateLocale, initI18n, langToBackendIdioma } from './index'

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const path = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return collectKeys(v as Record<string, unknown>, path)
    }
    return [path]
  }).sort()
}

describe('i18n catalogs and language mapping', () => {
  it('maintains identical key parity across CA, ES and EN', () => {
    const caKeys = collectKeys(ca)
    expect(collectKeys(es)).toEqual(caKeys)
    expect(collectKeys(en)).toEqual(caKeys)
  })

  it('maps backend idioma codes bidirectionally', () => {
    expect(backendIdiomaToLang('CAT')).toBe('ca')
    expect(backendIdiomaToLang('ESP')).toBe('es')
    expect(backendIdiomaToLang('ENG')).toBe('en')
    expect(langToBackendIdioma('ca')).toBe('CAT')
    expect(langToBackendIdioma('es')).toBe('ESP')
    expect(langToBackendIdioma('en')).toBe('ENG')
  })

  it('maps app languages to BCP-47 date locales', () => {
    expect(getDateLocale('ca')).toBe('ca-ES')
    expect(getDateLocale('es-ES')).toBe('es-ES')
    expect(getDateLocale('en')).toBe('en-GB')
  })

  it('lazy-loads locale bundles on init and language change', async () => {
    await initI18n()
    await changeAppLanguage('es')
    expect(i18n.t('common.close')).toBe('Cerrar')
    await changeAppLanguage('en')
    expect(i18n.t('common.close')).toBe('Close')
    await changeAppLanguage('ca')
    expect(i18n.t('common.close')).toBe('Tancar')
  })
})
