import 'server-only'
import { z } from 'zod'
import { currentAccount } from '@/lib/auth'
import { signIn,signOut } from '@/lib/auth-service'
import { register,myRegistrations,filters } from '@/lib/registrations'
import type { RegistrationInput } from '@/lib/validation'
import { publicRead } from './public'
import { adminRequest } from './admin'
import { ok,failure,invalid,limited,unavailable,Failure,checkOrigin,jsonBody,only,query,throttle,type Body } from './http'

async function authenticate(body:Body,signup:boolean) {
  only(body,signup?'email password name confirm':'email password')
  const form=new FormData()
  for (const [key,value] of Object.entries(body)) {
    if (typeof value!=='string') throw invalid()
    form.set(key,value)
  }
  const result=await signIn(form,signup)
  if (typeof result==='string') throw new Failure(signup?422:401,signup?'SIGNUP_FAILED':'LOGIN_FAILED',result)
  if (result.limited) throw limited()
  if (result.unavailable) throw unavailable()
  return ok(result,result.confirmationRequired?202:signup?201:200)
}

async function dispatch(path:string,req:Request,id:string) {
  const url=new URL(req.url)
  const write=req.method!=='GET' && req.method!=='HEAD'
  if (write) {
    checkOrigin(req)
    query(url)
  }
  if (path.includes(':id') && !z.uuid().safeParse(id).success) throw invalid()
  if (path==='auth/signup'||path==='auth/login') {
    throttle('authentication',120)
    return authenticate(await jsonBody(req),path==='auth/signup')
  }
  if (!write && !path.startsWith('admin/') && !path.startsWith('me/') && path!=='auth/me') {
    return publicRead(path,url,id)
  }
  const account=await currentAccount()
  if (!account) throw new Failure(401,'UNAUTHENTICATED','Sign in with a confirmed account.')
  if (path.startsWith('admin/') && account.role!=='admin') throw new Failure(403,'FORBIDDEN','Admin access required.')
  if (write) throttle(account.id,60)
  if (path.startsWith('admin/')) return adminRequest(path,url,id,write?await jsonBody(req):null)
  if (path==='me/registrations') {
    const {status='all',page='1'}=query(url,'status page')
    if (!filters.includes(status)) throw invalid()
    const {data,error}=await myRegistrations(status,Number(page))
    if (error || !data) throw unavailable()
    return ok(data.slice(0,10),200,{page:Number(page),size:10,hasNext:data.length>10})
  }
  query(url)
  if (path==='auth/me') return ok(account)
  const body=await jsonBody(req)
  if (path==='auth/logout') {
    only(body,'')
    const {error}=await signOut()
    if (error) throw unavailable()
    return ok({loggedOut:true})
  }
  if (path!=='events/:id/registrations') throw invalid()
  only(body,'fullName phone city organization additionalRequirements consent')
  const result=await register({...body,eventId:id,email:account.email} as RegistrationInput,account)
  if (result.ok) return ok(result.registration,201)
  if (result.fieldErrors) throw new Failure(422,'VALIDATION_ERROR',result.message,result.fieldErrors)
  if (!result.code) throw unavailable()
  const status=result.code==='EVENT_NOT_FOUND'?404:result.code==='ACCOUNT_REQUIRED'?401:
    result.code==='CONSENT_REQUIRED'?422:409
  throw new Failure(status,result.code,result.message)
}

async function handle(path:string,req:Request,id='') {
  try { return await dispatch(path,req,id) }
  catch (error) { return failure(error) }
}
export function endpoint(path:string) {
  return (req:Request)=>handle(path,req)
}
export function resource(path:string) {
  return async (req:Request,context:{params:Promise<{id:string}>})=>handle(path,req,(await context.params).id)
}
