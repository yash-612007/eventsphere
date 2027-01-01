'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { adminDb } from '@/lib/admin'
import { saveRecord, changeArchive } from '@/lib/admin-write'

export async function save(kind:'events'|'speakers', id:string|null, _:string, form:FormData) {
  const db = await adminDb()
  if (!(form instanceof FormData)) return 'Invalid submission. Reload the page and try again.'
  const result = await saveRecord(db,kind,id,{...Object.fromEntries(form),is_featured:form.has('is_featured')},form.getAll('speaker'))
  if ('message' in result) return result.message
  revalidatePath('/', 'layout')
  redirect('/admin/'+kind+'?notice=saved')
}

export async function archive(id:string, archived:boolean) {
  const db = await adminDb()
  const error = await changeArchive(db,id,archived)
  if (error) return error.message
  revalidatePath('/', 'layout')
  redirect('/admin/events?notice='+(archived?'archived':'restored'))
}
