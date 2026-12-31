import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export class DatabaseUnavailableError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
  ) {
    super(message)
    this.name = 'DatabaseUnavailableError'
  }
}

let publicClient: SupabaseClient | null = null
let adminClient: SupabaseClient | null = null

const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
}

// Deliberately reads only the EVENTSPHERE_* variables. The auto-generated
// Supabase integration variables point to a different, empty project.
export function getEventSphereUrl() {
  const url = process.env.NEXT_PUBLIC_EVENTSPHERE_SUPABASE_URL?.trim().replace(/\/$/, '')
  if (url && url !== 'https://zjbhaeogmbopjpupdyfy.supabase.co') {
    throw new DatabaseUnavailableError('Unexpected EventSphere project.', 'CONFIG_INVALID')
  }
  return url
}

/** Publishable-key client: reads public event data under RLS. */
export function getPublicClient() {
  if (publicClient) return publicClient
  const url = getEventSphereUrl()
  const key = process.env.NEXT_PUBLIC_EVENTSPHERE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) {
    throw new DatabaseUnavailableError(
      'Supabase is not configured. NEXT_PUBLIC_EVENTSPHERE_SUPABASE_URL and NEXT_PUBLIC_EVENTSPHERE_SUPABASE_PUBLISHABLE_KEY are required.',
      'CONFIG_MISSING',
    )
  }
  publicClient = createClient(url, key, clientOptions)
  return publicClient
}

/** Secret-key client. Server-only: never import this from a client component. */
export function getAdminClient() {
  if (adminClient) return adminClient
  const url = getEventSphereUrl()
  const key = process.env.EVENTSPHERE_SUPABASE_SECRET_KEY
  if (!url || !key) {
    throw new DatabaseUnavailableError(
      'Registration is not configured. EVENTSPHERE_SUPABASE_SECRET_KEY is required on the server.',
      'CONFIG_MISSING',
    )
  }
  adminClient = createClient(url, key, clientOptions)
  return adminClient
}
