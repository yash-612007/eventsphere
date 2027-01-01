import 'server-only'

import { getEventById } from '@/lib/events'
import { authClient, type currentAccount } from '@/lib/auth'
import { revalidatePath } from 'next/cache'
import { DatabaseUnavailableError } from '@/lib/supabase/server-clients'
import {
  collectFieldErrors,
  registrationSchema,
  type FieldErrors,
  type RegistrationInput,
} from '@/lib/validation'

export type RegistrationResult =
  | {
      ok: true
      registration: { id: string; registeredAt: string | null; status: string }
    }
  | { ok: false; code?: string; message: string; fieldErrors?: FieldErrors }

const BUSINESS_ERRORS: Record<string, string> = {
  ALREADY_REGISTERED: 'This account or email is already registered for this event.',
  ACCOUNT_REQUIRED: 'Confirm your email address and sign in again.',
  EVENT_FULL: 'Sorry, this event is fully booked.',
  REGISTRATION_CLOSED: 'Registration for this event has closed.',
  EVENT_STARTED: 'This event has already started.',
  EVENT_NOT_FOUND: 'This event no longer exists.',
  CONSENT_REQUIRED: 'You must accept the terms and privacy policy.',
}

export async function register(input:RegistrationInput, account:NonNullable<Awaited<ReturnType<typeof currentAccount>>>): Promise<RegistrationResult> {
  if (typeof input?.email !== 'string' || input.email.toLowerCase() !== account.email.toLowerCase()) {
    return { ok: false, message: 'Your account changed. Reload this page before registering.' }
  }
  const parsed = registrationSchema.safeParse({ ...input, email: account.email })
  if (!parsed.success) {
    return {
      ok: false,
      message: 'Please correct the highlighted fields.',
      fieldErrors: collectFieldErrors(parsed.error),
    }
  }
  const data = parsed.data

  try {
    const event = await getEventById(data.eventId)
    if (!event) return { ok: false, code: 'EVENT_NOT_FOUND', message: BUSINESS_ERRORS.EVENT_NOT_FOUND }

    const now = new Date()
    if (new Date(event.start_time) <= now) return { ok: false, code: 'EVENT_STARTED', message: BUSINESS_ERRORS.EVENT_STARTED }
    if (event.registration_deadline && new Date(event.registration_deadline) < now) {
      return { ok: false, code: 'REGISTRATION_CLOSED', message: BUSINESS_ERRORS.REGISTRATION_CLOSED }
    }

    const client = await authClient()
    const { data: rows, error } = await client.rpc('register_for_event', {
      p_event_id: data.eventId,
      p_full_name: data.fullName,
      p_email: data.email,
      p_phone: data.phone,
      p_city: data.city,
      p_organization: data.organization,
      p_additional_requirements: data.additionalRequirements,
      p_consent: data.consent,
    })

    if (error) {
      const businessMessage = BUSINESS_ERRORS[error.message]
      if (Object.hasOwn(BUSINESS_ERRORS,error.message)) return { ok: false, code:error.message, message: businessMessage }
      if (error.code === '23505') return { ok: false, code: 'ALREADY_REGISTERED', message: BUSINESS_ERRORS.ALREADY_REGISTERED }

      console.error('[EventSphere] register_for_event failed:', error.code)
      return { ok: false, message: 'We could not complete your registration. Please try again shortly.' }
    }

    const row = Array.isArray(rows) ? rows[0] : rows
    if (!row?.registration_id) {
      console.error('[EventSphere] register_for_event returned no registration id')
      return { ok: false, message: 'We could not confirm your registration. Please try again.' }
    }

    revalidatePath('/my-registrations')
    revalidatePath('/events/' + data.eventId)
    return {
      ok: true,
      registration: {
        id: row.registration_id as string,
        registeredAt: (row.registered_at as string | null) ?? null,
        status: (row.status as string | null) ?? 'confirmed',
      },
    }
  } catch (error) {
    if (error instanceof DatabaseUnavailableError) {
      return { ok: false, message: 'The registration service is unavailable right now. Please try again later.' }
    }
    console.error('[EventSphere] Unexpected registration error')
    return { ok: false, message: 'Something went wrong. Please try again.' }
  }
}

export const filters = ['all','upcoming','ongoing','finished','archived']
export async function myRegistrations(status:string,page:number) {
  const db = await authClient()
  return db.rpc('my_registrations', { p_filter: status, p_page: page })
}
