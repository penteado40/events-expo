/** Stable error codes from the events-api contract (ADR-0008), plus `NETWORK` for unreachable API. */
export type KnownApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'USER_NOT_INVITED'
  | 'USER_DEACTIVATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR'
  | 'NETWORK'

/** A known code, or any other the API sends (e.g. `USER_PENDING`), shown with the API's message. */
// `string & {}` keeps editor completion for the known codes.
export type ApiErrorCode = KnownApiErrorCode | (string & {})

/** An error in the API's `{ error: { code, message, details? } }` shape, from HTTP or the mock. */
export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/** Invalid input, as both the API and the client-side form check report it. */
export const validationError = (details?: unknown) =>
  new ApiError('VALIDATION_ERROR', 'Dados inválidos.', details)

/** The API could not be reached (fetch failure or timeout). Never names the server. */
export const networkError = (cause?: unknown) =>
  new ApiError('NETWORK', 'Não foi possível conectar. Verifique sua internet e tente de novo.', {
    cause,
  })

/** The API answered with something that is not the contract. Same message as the API's own. */
export const internalError = (details?: unknown) =>
  new ApiError('INTERNAL_ERROR', 'Erro interno. Tente novamente mais tarde.', details)

/** A refused write as a screen says it: the API's message (a Viewer's 403 too), or a generic one. */
export const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Não foi possível concluir. Tente de novo.'

/**
 * A failed load as a screen says it, with "Tentar de novo" (PROJ-231): the connection and the
 * internal errors in the app's own words, never the backend's; a refusal written for the person
 * (an Event without access, a pending invite) as the API says it; anything else, generic. Never a
 * code, never a stack or a Zod issue.
 */
export function loadErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Não foi possível carregar. Tente de novo.'
  if (error.code === 'NETWORK') return networkError().message
  if (error.code === 'INTERNAL_ERROR' || error.code === 'VALIDATION_ERROR')
    return internalError().message
  return error.message
}
