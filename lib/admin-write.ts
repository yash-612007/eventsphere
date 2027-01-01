import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { CATEGORIES, CITIES } from '@/lib/constants'
import { safeImageUrl } from '@/lib/images'

function problem(message:string,code='VALIDATION_ERROR') {
  return {message,code}
}

const required = (max:number) => z.string().trim().min(1).max(max)
const image = z.string().trim().max(2048).refine(value => {
  return !value || safeImageUrl(value) !== null
}, 'Use an HTTPS image URL.').transform(value => value || null)

const date = z.iso.datetime({local:true}).refine(v => !v.endsWith('Z'))
  .transform(v => new Date(v + '+05:30').toISOString())
const eventSchema = z.object({
  title: required(180), category: z.enum(CATEGORIES), description: required(10000),
  image_url: image, start_time: date, end_time: date, venue: required(250),
  city: z.enum(CITIES), organizer: required(160),
  price: z.string().regex(/^\d{1,8}(\.\d{1,2})?$/, 'Enter up to eight digits and two decimals.').transform(Number),
  capacity: z.string().regex(/^[1-9]\d{0,8}$/, 'Enter a positive whole number.').transform(Number),
  registration_deadline: date,
  highlights: z.string().max(5000).transform(s=>s.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)),
  is_featured: z.boolean(),
})
const speakerSchema = z.object({
  name: required(120), designation: z.string().trim().max(150),
  organization: z.string().trim().max(150), biography: z.string().trim().max(3000),
  image_url: image.refine(v=>!v || v.startsWith('https://'),'Use an HTTPS image URL.'),
})

export async function saveRecord(db:SupabaseClient, kind:'events'|'speakers', id:string|null, input:Record<string,unknown>, speakers:unknown) {
  if (id !== null && !z.uuid().safeParse(id).success) return problem('Invalid record.')
  if (kind === 'events') {
    const result = eventSchema.safeParse(input)
    if (!result.success) {
      const issue = result.error.issues[0]
      return problem('Check ' + String(issue.path[0]).replaceAll('_',' ') + '. ' + issue.message)
    }
    const fields = result.data
    if (Date.parse(fields.start_time)>=Date.parse(fields.end_time)) return problem('End time must be after start time.')
    if (fields.registration_deadline && Date.parse(fields.registration_deadline)>Date.parse(fields.start_time))
      return problem('Registration must close by the start time.')
    const ids = z.array(z.uuid()).safeParse(speakers)
    if (!ids.success) return problem('Check the speaker selection.')
    const { data,error } = await db.rpc('admin_save_event',{target:id, fields, speakers_list:ids.data})
    if (error?.message==='EVENT_NOT_FOUND') return problem('Record not found.','NOT_FOUND')
    if (error) return error.message === 'BELOW_BOOKINGS'
      ? problem('Capacity cannot be lower than the number of confirmed registrations.','BELOW_BOOKINGS')
      : problem('Unable to save. Check event details and assigned speakers, then retry.',error.code?.startsWith('23')?'VALIDATION_ERROR':'UNAVAILABLE')
    return {id:data as string}
  } else if (kind === 'speakers') {
    const result = speakerSchema.safeParse(input)
    if (!result.success) return problem('Check ' + result.error.issues[0].path[0].toString().replaceAll('_',' ') + '. ' + result.error.issues[0].message)
    const query = db.from('speakers')
    const {data,error} = await (id ? query.update(result.data).eq('id',id) : query.insert(result.data)).select('id').single()
    if (error?.code==='PGRST116') return problem('Record not found.','NOT_FOUND')
    if (error) return problem('Unable to save the speaker. Refresh and try again.','UNAVAILABLE')
    return {id:data.id as string}
  } else return problem('Invalid operation.')
}

export async function changeArchive(db:SupabaseClient,id:string,archived:boolean) {
  if (!z.uuid().safeParse(id).success || typeof archived !== 'boolean') return problem('Invalid event.')
  const {error} = await db.rpc('admin_archive_event',{target:id,archived})
  if (error?.message==='EVENT_NOT_FOUND') return problem('Record not found.','NOT_FOUND')
  if (error) return problem('Unable to change visibility. Please try again.','UNAVAILABLE')
}
