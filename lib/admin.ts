import 'server-only'
import { authClient, requireAdmin } from './auth'
import { notFound } from 'next/navigation'
import { z } from 'zod'

export async function adminDb() {
  await requireAdmin()
  return authClient()
}

export type Speaker = {
  id: string
  name: string
  designation: string
  organization: string
  biography: string
  image_url: string | null
}

export async function speakerOptions() {
  const db = await adminDb()
  const rows: Pick<Speaker,'id'|'name'|'organization'>[] = []
  let total: number | null = null
  while (total === null || rows.length < total) {
    const { data, error, count } = await db.from('speakers')
      .select('id,name,organization',rows.length ? {} : {count:'exact'})
      .order('name').order('id').range(rows.length, rows.length + 199)
    if (error) throw new Error('Unable to load speakers.')
    if (count !== null) total = count
    if (!data.length) {
      if (total !== null && rows.length < total) throw new Error('Speaker list changed. Please retry.')
      break
    }
    rows.push(...data)
  }
  return rows
}

export async function editRecord(table: 'events'|'speakers', id?: string) {
  const db = await adminDb()
  if (!id) return null
  if (!z.uuid().safeParse(id).success) notFound()
  const columns = table === 'events'
    ? 'id,title,category,description,image_url,start_time,end_time,venue,city,organizer,price,capacity,registration_deadline,highlights,is_featured,archived_at,event_speakers(speaker_id)'
    : 'id,name,designation,organization,biography,image_url'
  const { data, error } = await db.from(table).select(columns).eq('id',id).maybeSingle()
  if (error) throw new Error('Unable to load record.')
  if (!data) notFound()
  return data
}
