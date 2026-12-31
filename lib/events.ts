import 'server-only'
import type { PostgrestError } from '@supabase/supabase-js'
import {
  DatabaseUnavailableError,
  getAdminClient,
  getPublicClient,
} from '@/lib/supabase/server-clients'
import type { DateFilter, EventRecord, SortOption } from '@/lib/constants'
import { addDays, istDayStart, istWeekday } from '@/lib/format'

const EVENT_COLUMNS =
  'id,title,category,description,image_url,start_time,end_time,venue,city,organizer,price,capacity,registration_deadline,highlights,is_featured,created_at'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface EventFilters {
  q?: string
  category?: string
  city?: string
  date?: DateFilter
  sort?: SortOption
  limit?: number
}

function toDatabaseError(error: PostgrestError | Error): DatabaseUnavailableError {
  const code = 'code' in error ? error.code : undefined
  console.error('[EventSphere] Supabase query failed:', code, error.message)
  if (code === 'PGRST205' || code === '42P01') {
    return new DatabaseUnavailableError(
      'The events table was not found in the connected Supabase project.',
      code,
    )
  }
  return new DatabaseUnavailableError('We could not reach the event database.', code)
}

function dateRange(filter: DateFilter, now: Date): [Date, Date] {
  const today = istDayStart(now)
  switch (filter) {
    case 'today':
      return [today, addDays(today, 1)]
    case 'tomorrow':
      return [addDays(today, 1), addDays(today, 2)]
    case 'weekend': {
      const weekday = istWeekday(now)
      const saturday =
        weekday === 6 ? today : weekday === 0 ? addDays(today, -1) : addDays(today, 6 - weekday)
      return [saturday, addDays(saturday, 2)]
    }
    case 'week':
      return [now, addDays(now, 7)]
    case 'month':
      return [now, addDays(now, 30)]
  }
}

/** Strips characters that carry meaning in PostgREST filter syntax. */
function sanitizeSearch(q: string) {
  return q.replace(/[,()*%\\:"'.]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
}

export async function getEvents(filters: EventFilters = {}): Promise<EventRecord[]> {
  const supabase = getPublicClient()
  const now = new Date()
  let query = supabase.from('events').select(EVENT_COLUMNS).gte('end_time', now.toISOString())

  const q = filters.q ? sanitizeSearch(filters.q) : ''
  if (q) {
    const pattern = `%${q}%`
    query = query.or(
      `title.ilike.${pattern},description.ilike.${pattern},venue.ilike.${pattern},organizer.ilike.${pattern},category.ilike.${pattern}`,
    )
  }
  if (filters.category) query = query.ilike('category', filters.category)
  if (filters.city) query = query.ilike('city', filters.city)
  if (filters.date) {
    const [from, to] = dateRange(filters.date, now)
    query = query.gte('start_time', from.toISOString()).lt('start_time', to.toISOString())
  }

  query =
    filters.sort === 'latest'
      ? query.order('created_at', { ascending: false })
      : query.order('start_time', { ascending: true })

  if (filters.limit) query = query.limit(filters.limit)

  const { data, error } = await query
  if (error) throw toDatabaseError(error)
  return (data ?? []) as EventRecord[]
}

export async function getEventById(id: string): Promise<EventRecord | null> {
  if (!UUID.test(id)) return null
  const { data, error } = await getPublicClient()
    .from('events')
    .select(EVENT_COLUMNS)
    .eq('id', id)
    .maybeSingle()
  if (error) throw toDatabaseError(error)
  return (data as EventRecord | null) ?? null
}

export async function getRelatedEvents(event: EventRecord, limit = 4): Promise<EventRecord[]> {
  const sameCategory = await getEvents({ category: event.category, limit: limit + 1 })
  const related = sameCategory.filter((e) => e.id !== event.id)
  if (related.length >= limit) return related.slice(0, limit)

  const sameCity = await getEvents({ city: event.city, limit: limit * 2 })
  for (const e of sameCity) {
    if (related.length >= limit) break
    if (e.id !== event.id && !related.some((r) => r.id === e.id)) related.push(e)
  }
  return related
}

/**
 * Confirmed-registration counts per event, read with the secret key on the server.
 * Exact HEAD counts avoid row limits and never download attendee records.
 * Returns null when counts are unavailable so the UI can omit seat numbers.
 */
export async function getConfirmedCounts(eventIds: string[]): Promise<Map<string, number> | null> {
  if (eventIds.length === 0) return new Map()
  try {
    const client = getAdminClient()
    const entries = await Promise.all([...new Set(eventIds)].map(async (id) => {
      const { count, error } = await client.from('registrations')
        .select('event_id', { count: 'exact', head: true })
        .eq('event_id', id)
        .eq('status', 'confirmed')
      if (error || count == null) throw new Error('Count unavailable')
      return [id, count] as const
    }))
    return new Map(entries)
  } catch {
    console.error('[EventSphere] Seat counts unavailable')
    return null
  }
}

export function registrationState(event: EventRecord, seatsLeft: number | null, now = new Date()) {
  if (new Date(event.start_time) <= now) return { open: false, reason: 'This event has already started.' }
  if (event.registration_deadline && new Date(event.registration_deadline) < now) {
    return { open: false, reason: 'Registration for this event has closed.' }
  }
  if (seatsLeft !== null && seatsLeft <= 0) return { open: false, reason: 'This event is fully booked.' }
  return { open: true, reason: null }
}

export { DatabaseUnavailableError }
