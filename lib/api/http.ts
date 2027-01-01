import 'server-only'
import { DatabaseUnavailableError } from '@/lib/supabase/server-clients'

export class Failure extends Error {
  constructor(readonly status:number, readonly code:string, message:string, readonly fields?:unknown) {
    super(message)
  }
}

const headers = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
export function ok(data:unknown,status=200,pagination?:unknown) {
  return Response.json({success:true,data,pagination},{status,headers})
}
export function pageOf(data:unknown,page:number,size:number,total:number) {
  return ok(data,200,{page,size,total,totalPages:Math.max(1,Math.ceil(total/size))})
}
export function failure(error:unknown) {
  const e = error instanceof Failure ? error :
    error instanceof DatabaseUnavailableError ? unavailable() :
    new Failure(500,'INTERNAL_ERROR','Unable to complete this request.')
  return Response.json({success:false,error:{code:e.code,message:e.message,fields:e.fields}},
    {status:e.status,headers})
}
export const unavailable = () => new Failure(503,'UNAVAILABLE','Service temporarily unavailable.')
export const missing = () => new Failure(404,'NOT_FOUND','Resource not found.')
export const invalid = () => new Failure(400,'INVALID_REQUEST','Check the request parameters and JSON body.')
export const limited = () => new Failure(429,'RATE_LIMITED','Too many requests. Try again later.')

// Same-origin clients only. Never derive trust from Host or forwarded headers.
export function checkOrigin(req:Request) {
  const origin = req.headers.get('origin')
  const allowed = process.env.EVENTSPHERE_API_ORIGINS?.split(',').map(s=>s.trim()) ?? []
  if (!origin || !allowed.includes(origin) || req.headers.get('x-eventsphere-csrf')!=='1' ||
      !(/^https:\/\/[a-z0-9.-]+(:\d+)?$/.test(origin) ||
        (process.env.EVENTSPHERE_ENVIRONMENT==='development' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)))) {
    throw new Failure(403,'CSRF_REJECTED','Trusted origin and CSRF header required.')
  }
}

// Bounded per-worker backstop. Deployment-wide IP limits belong at the gateway.
const buckets = new Map<string,{until:number,count:number}>()
export function throttle(key:string,max:number) {
  const now=Date.now()
  const entry=buckets.get(key)
  if (entry && entry.until>now) {
    if (++entry.count>max) throw limited()
    return
  }
  if (buckets.size>=4096) {
    for (const [id,b] of buckets) if (b.until<=now) buckets.delete(id)
    if (buckets.size>=4096) throw limited()
  }
  buckets.set(key,{until:now+60000,count:1})
}

export type Body = Record<string,unknown>
export async function jsonBody(req:Request):Promise<Body> {
  const max=65536
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get('content-type')??'') ||
      Number(req.headers.get('content-length'))>max || !req.body) throw invalid()
  const reader=req.body.getReader()
  const bytes=new Uint8Array(max)
  let n=0
  for (;;) {
    const {value,done}=await reader.read()
    if (done) break
    if (value.length>max-n) {
      await reader.cancel()
      throw invalid()
    }
    bytes.set(value,n)
    n+=value.length
  }
  try {
    const body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n)))
    if (body && typeof body==='object' && !Array.isArray(body)) return body
  } catch { /* uniform error */ }
  throw invalid()
}

export function only(input:Body,keys:string) {
  if (Object.keys(input).some(k=>!keys.split(' ').includes(k) || !k)) throw invalid()
}
export function query(url:URL,keys='',maxPage=100000) {
  const params:Record<string,string>=Object.create(null)
  for (const [key,value] of url.searchParams) {
    if (key in params || value.length>80 || value.includes('\0')) throw invalid()
    params[key]=value
  }
  only(params,keys)
  if ('page' in params && (!/^[1-9]\d{0,5}$/.test(params.page) || Number(params.page)>maxPage)) throw invalid()
  return params
}
