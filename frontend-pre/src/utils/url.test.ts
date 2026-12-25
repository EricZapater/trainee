import { describe, expect, it } from 'vitest'
import { safeExternalUrl } from './url'

describe('safeExternalUrl', () => {
  it('blocks dangerous schemes', () => {
    expect(safeExternalUrl('javascript:alert(1)')).toBeUndefined()
    expect(safeExternalUrl('JAVASCRIPT:void(0)')).toBeUndefined()
    expect(safeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeUndefined()
    expect(safeExternalUrl('vbscript:msgbox(1)')).toBeUndefined()
  })

  it('allows http, https, mailto, tel and relative paths', () => {
    expect(safeExternalUrl('https://example.com/path')).toBe('https://example.com/path')
    expect(safeExternalUrl('http://example.com')).toBe('http://example.com/')
    expect(safeExternalUrl('mailto:hola@trainee.cat')).toBe('mailto:hola@trainee.cat')
    expect(safeExternalUrl('tel:+34600000000')).toBe('tel:+34600000000')
    expect(safeExternalUrl('/club/sortides/1')).toBe('/club/sortides/1')
  })

  it('returns undefined for empty or null inputs', () => {
    expect(safeExternalUrl('')).toBeUndefined()
    expect(safeExternalUrl(null)).toBeUndefined()
    expect(safeExternalUrl(undefined)).toBeUndefined()
  })
})
