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
  return listOptions(await adminDb())
}

type Db = Awaited<ReturnType<typeof adminDb>>
export async function listOptions(db:Db) {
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
  const data = await findRecord(db,table,id)
  if (!data) notFound()
  return data
}

export async function findRecord(db:Db,table: 'events'|'speakers',id:string) {
  const columns = table === 'events'
    ? 'id,title,category,description,image_url,start_time,end_time,venue,city,organizer,price,capacity,registration_deadline,highlights,is_featured,archived_at,event_speakers(speaker_id)'
    : 'id,name,designation,organization,biography,image_url'
  const { data, error } = await db.from(table).select(columns).eq('id',id).maybeSingle()
  if (error) throw new Error('Unable to load record.')
  return data
}

export async function adminList(db:Db,kind:'events'|'speakers',params:Record<string,string>) {
  const events = kind==='events'
  const page = Math.max(1, Math.min(100000, parseInt(params.page,10)||1))
  const q = typeof params.q==='string' ? params.q.trim().slice(0,80) : ''
  const size = 15
  const field = events?'title':'name'
  let query = events
    ? db.from('events').select('id,title,city,start_time,end_time,archived_at',{count:'exact'})
    : db.from('speakers').select('id,name,organization,designation',{count:'exact'})
  if(q) query = query.ilike(field,'%'+q.replace(/[\\%_*]/g,'\\$&')+'%')
  const {data,error,count} = await query.order(events?'start_time':'name',{ascending:!events})
    .order('id').range((page-1)*size,page*size-1)
  if(error) throw new Error('List unavailable')
  const pages = Math.max(1,Math.ceil((count??0)/size))
  return {data,count,page,size,q,pages}
}

export function stats(db:Db) {
  return db.rpc('admin_stats')
}

export function samples(db:Db,q:string,requested:number) {
  return db.rpc('admin_sample_profiles',{p_search:q,p_page:requested})
}
