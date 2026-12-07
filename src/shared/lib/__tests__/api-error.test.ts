import { ApiError, internalError, loadErrorMessage, networkError } from '../api-error'

describe('loadErrorMessage', () => {
  it('says a failed connection plainly', () => {
    expect(loadErrorMessage(networkError(new TypeError('Network request failed')))).toBe(
      'Não foi possível conectar. Verifique sua internet e tente de novo.',
    )
  })

  it("does not repeat the backend's own words for an internal error", () => {
    const leaked = new ApiError('INTERNAL_ERROR', 'ECONNREFUSED 10.0.0.5:5432 at pg.Pool.query')
    expect(loadErrorMessage(leaked)).toBe(loadErrorMessage(internalError()))
    expect(loadErrorMessage(leaked)).not.toMatch(/ECONNREFUSED|pg/)
  })

  it('turns anything that is not an API error into a generic message, never its text', () => {
    expect(loadErrorMessage(new Error('Cannot read properties of undefined'))).toBe(
      'Não foi possível carregar. Tente de novo.',
    )
    expect(loadErrorMessage('boom')).toBe('Não foi possível carregar. Tente de novo.')
  })

  it("keeps the API's message for a refusal written for the person", () => {
    const refused = new ApiError('FORBIDDEN', 'Você não tem acesso a este Event.')
    expect(loadErrorMessage(refused)).toBe('Você não tem acesso a este Event.')
  })

  it('never shows a code', () => {
    expect(loadErrorMessage(new ApiError('NOT_FOUND', 'Event não encontrado.'))).not.toMatch(
      /NOT_FOUND/,
    )
  })
})
