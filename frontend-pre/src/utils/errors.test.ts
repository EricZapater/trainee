import { describe, expect, it } from 'vitest'
import { AxiosError, type AxiosResponse } from 'axios'
import { getApiErrorMessage } from './errors'

describe('getApiErrorMessage', () => {
  it('extracts backend error field from AxiosError', () => {
    const err = new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
      data: { error: 'Credencials incorrectes' },
      status: 401,
      statusText: 'Unauthorized',
      headers: {},
      config: {} as never,
    } as AxiosResponse)
    expect(getApiErrorMessage(err)).toBe('Credencials incorrectes')
  })

  it('falls back gracefully for unknown values', () => {
    expect(getApiErrorMessage(null, 'Fallback msg')).toBe('Fallback msg')
    expect(getApiErrorMessage(new Error('Boom'))).toBe('Boom')
  })
})
