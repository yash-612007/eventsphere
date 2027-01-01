import 'server-only'
import type { Speaker } from './admin'
import { cache } from 'react'
import type { PostgrestError } from '@supabase/supabase-js'
import {
  DatabaseUnavailableError,
  getAdminClient,
  getPublicClient,
} from '@/lib/supabase/server-clients'
import type { CardEvent, EventRecord } from '@/lib/constants'
import type { SearchFilters } from '@/lib/search'

const EVENT_COLUMNS =
  'id,title,category,description,image_url,start_time,end_time,venue,city,organizer,price,capacity,registration_deadline,highlights,is_featured,created_at'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function toDatabaseError(error: PostgrestError | Error): DatabaseUnavailableError {
  const code = 'code' in error ? error.code : undefined
  console.error('[EventSphere] Supabase query failed:', code ?? 'unavailable')
  if (code === 'PGRST205' || code === '42P01') {
    return new DatabaseUnavailableError(
      'The events table was not found in the connected Supabase project.',
      code,
    )
  }
  return new DatabaseUnavailableError('We could not reach the event database.', code)
}

export async function searchEvents(filters: SearchFilters) {
  const { data, error } = await getPublicClient().rpc('search_events', {
    p_title: filters.q, p_speaker: filters.speaker, p_status: filters.status,
    p_category: filters.category, p_city: filters.city, p_price: filters.price,
    p_from: filters.from || null, p_to: filters.to || null,
    p_sort: filters.sort, p_page: filters.page, p_size: 12,
  })
  if (error) throw toDatabaseError(error)
  return data as { events: CardEvent[]; total: number; page: number; size: number }
}

export async function categoryCounts() {
  const { data, error } = await getPublicClient().rpc('upcoming_category_counts')
  if (error) throw toDatabaseError(error)
  return new Map<string,number>(data.map((r: {category_key:string;total:number}) => [r.category_key, r.total]))
}

export async function trendingEvents(): Promise<Pick<EventRecord,'id'|'title'|'city'|'category'>[]> {
  const { data, error } = await getAdminClient().rpc('trending_events')
  if (error) throw toDatabaseError(error)
  return data ?? []
}

export async function getEvents(filters: {category?: string; city?: string; featured?: boolean; upcoming?: boolean; limit:number}): Promise<EventRecord[]> {
  let query = getPublicClient().from('events').select(EVENT_COLUMNS).is('archived_at',null)
    .gt(filters.upcoming ? 'start_time' : 'end_time', new Date().toISOString())
  if (filters.category) query = query.ilike('category', filters.category)
  if (filters.city) query = query.ilike('city', filters.city)
  if (filters.featured) query = query.eq('is_featured',true)
  const { data, error } = await query.order('start_time').order('id').limit(filters.limit)
  if (error) throw toDatabaseError(error)
  return (data ?? []) as EventRecord[]
}

// Share detail/metadata reads only within this server render, never across users.
export const getEventById = cache(async (id: string): Promise<EventRecord | null> => {
  if (!UUID.test(id)) return null
  const { data, error } = await getPublicClient()
    .from('events')
    .select(EVENT_COLUMNS)
    .is('archived_at', null)
    .eq('id', id)
    .maybeSingle()
  if (error) throw toDatabaseError(error)
  return (data as EventRecord | null) ?? null
})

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


export async function getEventSpeakers(eventId:string) {
  const {data,error} = await getPublicClient().from('event_speakers')
    .select('speakers(id,name,designation,organization,biography,image_url)').eq('event_id',eventId)
  if(error) return null
  const speakers = (data??[]).flatMap(row=>row.speakers as unknown as Speaker|Speaker[]).filter(Boolean)
  return speakers.sort((a,b)=>a.name.localeCompare(b.name))
}

export async function availability(event:EventRecord) {
  const counts = await getConfirmedCounts([event.id])
  const registered = counts?.get(event.id) ?? (counts ? 0 : null)
  const seatsLeft = event.capacity != null && registered != null ? Math.max(event.capacity - registered, 0) : null
  return {registered,seatsLeft,...registrationState(event,seatsLeft)}
}
