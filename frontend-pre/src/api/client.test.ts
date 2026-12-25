import { describe, expect, it } from 'vitest'
import { isPublicAppRoute } from './client'

describe('isPublicAppRoute', () => {
  it('identifies standalone public routes', () => {
    expect(isPublicAppRoute('/login')).toBe(true)
    expect(isPublicAppRoute('/reset-password')).toBe(true)
    expect(isPublicAppRoute('/forms/abc123')).toBe(true)
    expect(isPublicAppRoute('/academia/p/tok-1')).toBe(true)
    expect(isPublicAppRoute('/club/s/tok-2')).toBe(true)
    expect(isPublicAppRoute('/club/c/tok-3')).toBe(true)
  })

  it('keeps authenticated routes private', () => {
    expect(isPublicAppRoute('/')).toBe(false)
    expect(isPublicAppRoute('/finances')).toBe(false)
    expect(isPublicAppRoute('/forms/abc123/edit')).toBe(false)
    expect(isPublicAppRoute('/forms/abc123/responses')).toBe(false)
    expect(isPublicAppRoute('/admin')).toBe(false)
  })
})
