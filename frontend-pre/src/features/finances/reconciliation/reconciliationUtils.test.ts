import { describe, expect, it } from 'vitest'
import { guessCleanPersonName } from './reconciliationUtils'

describe('guessCleanPersonName', () => {
  it('returns empty strings when input is empty or only noise words', () => {
    expect(guessCleanPersonName('')).toEqual({ nom: '', cognoms: '' })
    expect(guessCleanPersonName('TC Camp Training Zegama Quota Mensual')).toEqual({
      nom: '',
      cognoms: '',
    })
  })

  it('extracts a single capitalized first name', () => {
    expect(guessCleanPersonName('quota mensual MARIA')).toEqual({
      nom: 'Maria',
      cognoms: '',
    })
  })

  it('strips noise tokens, digits and punctuation while preserving accents and surnames', () => {
    expect(guessCleanPersonName('Transferencia 2025/04 JOAN MARTÍ-SALA training camp')).toEqual({
      nom: 'Joan',
      cognoms: 'Martí-sala',
    })
  })

  it('ignores single-character tokens', () => {
    expect(guessCleanPersonName('A B anna puig')).toEqual({
      nom: 'Anna',
      cognoms: 'Puig',
    })
  })
})
