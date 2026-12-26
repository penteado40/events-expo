import { ApiError } from '@/shared/lib/api-error'

import { isEmail } from './email'
import { nameProblem } from './person-name'
import { PHONE_INVALID, phoneProblem } from './phone'

/** Who to add to a Group, by email. Name and phone are used only when it has no User yet. */
export type NewPerson = { name: string; email: string; phone: string }

/** The fields of whoever is added to a Group, as typed: the person to add, before checking. */
export type PersonForm = NewPerson

export const EMPTY_PERSON_FORM: PersonForm = { name: '', email: '', phone: '' }

/** What is wrong with each field, or with the adding as a whole (`form`). */
export type PersonErrors = { name?: string; email?: string; phone?: string; form?: string }

const NAME_MISSING = 'Informe o nome.'
const EMAIL_MISSING = 'Informe o e-mail.'
const EMAIL_INVALID = 'E-mail inválido.'

/** Codes about who the email is: shown on the email field, with the API's message. */
const EMAIL_CODES = ['ALREADY_A_GROUP_MEMBER', 'SUPER_ADMIN_NOT_A_GROUP_MEMBER']

/**
 * Checks the fields before sending: the errors, or the person to add, trimmed. All three are
 * required, as by the API, though name and phone count only for an email with no User yet.
 */
export function checkPersonForm(form: PersonForm): {
  errors: PersonErrors
  person: NewPerson | null
} {
  const name = form.name.trim()
  const email = form.email.trim()
  const phone = form.phone.trim()
  const errors: PersonErrors = {}
  const nameError = nameProblem(name, NAME_MISSING)
  if (nameError) errors.name = nameError
  if (email === '') errors.email = EMAIL_MISSING
  else if (!isEmail(email)) errors.email = EMAIL_INVALID
  const problem = phoneProblem(phone)
  if (problem) errors.phone = problem

  if (Object.keys(errors).length > 0) return { errors, person: null }
  return { errors, person: { name, email, phone } }
}

/**
 * A refused adding on the field it is about: who the email is (already in the Group, the Super
 * admin), a field the API's `VALIDATION_ERROR` names, or the phone when it names none (its E.164
 * check has no details). Anything else, a Viewer's `FORBIDDEN` included, is the form's.
 */
export function personErrorsFromApi(error: unknown): PersonErrors {
  if (!(error instanceof ApiError)) return { form: 'Não foi possível adicionar. Tente de novo.' }
  if (EMAIL_CODES.includes(error.code)) return { email: error.message }
  if (error.code !== 'VALIDATION_ERROR') return { form: error.message }
  const details = Array.isArray(error.details) ? (error.details as { path?: unknown }[]) : []
  const paths = new Set(details.map((detail) => detail.path))
  if (details.length === 0) return { phone: PHONE_INVALID }
  const errors: PersonErrors = {}
  if (paths.has('name')) errors.name = NAME_MISSING
  if (paths.has('email')) errors.email = EMAIL_INVALID
  if (paths.has('phone')) errors.phone = PHONE_INVALID
  return Object.keys(errors).length > 0 ? errors : { form: error.message }
}
