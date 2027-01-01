import 'server-only'
import { revalidatePath } from 'next/cache'
import { authClient } from '@/lib/auth'
import { adminList,findRecord,listOptions,stats,samples } from '@/lib/admin'
import { changeArchive,saveRecord } from '@/lib/admin-write'
import { ok,pageOf,Failure,missing,unavailable,only,query,type Body } from './http'

function reject(problem:{code:string,message:string}):never {
  if (problem.code==='NOT_FOUND') throw missing()
  if (problem.code==='UNAVAILABLE') throw unavailable()
  throw new Failure(problem.code==='BELOW_BOOKINGS'?409:422,problem.code,problem.message)
}

export async function adminRequest(path:string,url:URL,id:string,body:Body|null) {
  const db=await authClient()
  if (path==='admin/sample-profiles') {
    const params=query(url,'q page',99999)
    const {data,error}=await samples(db,params.q?.trim()??'',Number(params.page??1))
    if (error || !data) throw unavailable()
    return pageOf(data.rows,data.page,25,data.total)
  }
  const kind=path.split('/')[1]==='events'?'events':'speakers'
  if (!body && path==='admin/'+kind) {
    const {data,count,page,size}=await adminList(db,kind,query(url,'q page'))
    return pageOf(data,page,size,count??0)
  }
  query(url)
  if (path==='admin/stats') {
    const {data,error}=await stats(db)
    if (error || !data) throw unavailable()
    return ok(data)
  }
  if (path==='admin/speakers/options') return ok(await listOptions(db))
  if (!body) {
    const record=await findRecord(db,kind,id)
    if (!record) throw missing()
    return ok(record)
  }
  if (path.endsWith('/archive') || path.endsWith('/restore')) {
    only(body,'')
    const archived=path.endsWith('/archive')
    const error=await changeArchive(db,id,archived)
    if (error) reject(error)
    revalidatePath('/','layout')
    return ok({id,archived})
  }
  only(body,kind==='events'
    ? 'title category description image_url start_time end_time venue city organizer price capacity registration_deadline highlights is_featured speakerIds'
    : 'name designation organization biography image_url')
  const result=await saveRecord(db,kind,id||null,body,body.speakerIds)
  if ('message' in result) reject(result)
  revalidatePath('/','layout')
  return ok(result,id?200:201)
}
