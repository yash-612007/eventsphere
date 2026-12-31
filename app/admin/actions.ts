'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { adminDb } from '@/lib/admin'
import { CATEGORIES, CITIES } from '@/lib/constants'
import { safeImageUrl } from '@/lib/images'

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
  price: z.string().regex(/^\d{1,9}(\.\d{1,2})?$/, 'Enter a non-negative price with up to two decimals.').transform(Number),
  capacity: z.union([z.literal('').transform(()=>null),z.string().regex(/^[1-9]\d{0,8}$/, 'Enter a positive whole number.').transform(Number)]),
  registration_deadline: z.union([z.literal('').transform(()=>null),date]),
  highlights: z.string().max(5000).transform(s=>s.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)),
  is_featured: z.boolean(),
})
const speakerSchema = z.object({
  name: required(120), designation: z.string().trim().max(150),
  organization: z.string().trim().max(150), biography: z.string().trim().max(3000),
  image_url: image.refine(v=>!v || v.startsWith('https://'),'Use an HTTPS image URL.'),
})

export async function save(kind:'events'|'speakers', id:string|null, _:string, form:FormData) {
  const db = await adminDb()
  if (!(form instanceof FormData)) return 'Invalid submission. Reload the page and try again.'
  if (id !== null && !z.uuid().safeParse(id).success) return 'Invalid record.'
  const input = Object.fromEntries(form)
  if (kind === 'events') {
    const result = eventSchema.safeParse({...input, is_featured:form.has('is_featured')})
    if (!result.success) {
      const issue = result.error.issues[0]
      return 'Check ' + String(issue.path[0]).replaceAll('_',' ') + '. ' + issue.message
    }
    const fields = result.data
    if (Date.parse(fields.start_time)>=Date.parse(fields.end_time)) return 'End time must be after start time.'
    if (fields.registration_deadline && Date.parse(fields.registration_deadline)>Date.parse(fields.start_time))
      return 'Registration must close by the start time.'
    const ids = z.array(z.uuid()).safeParse(form.getAll('speaker'))
    if (!ids.success) return 'Check the speaker selection.'
    const { error } = await db.rpc('admin_save_event',{target:id, fields, speakers_list:ids.data})
    if (error) return error.message === 'BELOW_BOOKINGS'
      ? 'Capacity cannot be lower than the number of confirmed registrations.'
      : 'Unable to save. Check event details and assigned speakers, then retry.'
  } else if (kind === 'speakers') {
    const result = speakerSchema.safeParse(input)
    if (!result.success) return 'Check ' + result.error.issues[0].path[0].toString().replaceAll('_',' ') + '. ' + result.error.issues[0].message
    const query = db.from('speakers')
    const {error} = await (id ? query.update(result.data).eq('id',id) : query.insert(result.data)).select('id').single()
    if (error) return 'Unable to save the speaker. Refresh and try again.'
  } else return 'Invalid operation.'
  revalidatePath('/', 'layout')
  redirect('/admin/'+kind+'?notice=saved')
}

export async function archive(id:string, archived:boolean) {
  const db = await adminDb()
  if (!z.uuid().safeParse(id).success || typeof archived !== 'boolean') return 'Invalid event.'
  const {error} = await db.rpc('admin_archive_event',{target:id,archived})
  if (error) return 'Unable to change visibility. Please try again.'
  revalidatePath('/', 'layout')
  redirect('/admin/events?notice='+(archived?'archived':'restored'))
}
