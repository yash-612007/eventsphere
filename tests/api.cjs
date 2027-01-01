// Offline route tests. Real Supabase SSR and PostgREST clients, fake HTTP transport.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const ts=require('typescript')
const Module=require('node:module')
const load=Module._load
const jar=new Map()
const cookies={
  getAll:()=>Array.from(jar.values()),
  set:(name,value,options)=>value?jar.set(name,{name,value,options}):jar.delete(name)
}
Module._load=function(name,...args){
  if(name==='server-only'||name==='next/navigation') return {}
  if(name==='next/cache') return {revalidatePath(){}}
  if(name==='next/headers') return {cookies:async()=>cookies}
  if(name.startsWith('@/')) name=path.resolve(name.slice(2))+'.ts'
  return load.call(this,name,...args)
}
require.extensions['.ts']=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText,file)

const origin='https://test.invalid'
const ref=fs.readFileSync('lib/supabase/environment.ts','utf8').match(/developmentRef = '([a-z]+)'/)[1]
Object.assign(process.env,{NODE_ENV:'production',EVENTSPHERE_ENVIRONMENT:'development',
  VERCEL_ENV:'preview',EVENTSPHERE_API_ORIGINS:origin,EVENTSPHERE_EXPECTED_PROJECT_REF:ref,
  NEXT_PUBLIC_EVENTSPHERE_SUPABASE_URL:'https://'+ref+'.supabase.co',
  NEXT_PUBLIC_EVENTSPHERE_SUPABASE_PUBLISHABLE_KEY:'fixture',EVENTSPHERE_SUPABASE_SECRET_KEY:'fixture'})
const id='12345678-1234-4234-8234-123456789abc'
const user={id,email:'test@example.invalid',email_confirmed_at:new Date().toISOString()}
let role='user',archived=false,duplicate=false,fail=false,last
const calls=[]
global.fetch=async(input,options)=>{
  const r=new Request(input,options)
  const u=new URL(r.url)
  const name=u.pathname.split('/').pop()
  const body=await r.text()
  calls.push(name)
  last=body?JSON.parse(body):null
  const json=Response.json
  if(name==='signup') return json({id,email:user.email})
  if(name==='token') return json({access_token:'fixture',refresh_token:'fixture',expires_in:3600,token_type:'bearer',user})
  if(name==='user') return json(user)
  if(name==='logout') return json({})
  if(name==='profiles') return json({role,full_name:'Tester'})
  if(name==='admin_stats') return json({total:1})
  if(name==='admin_sample_profiles') return json({rows:[],page:1,total:0})
  if(name==='registrations') return new Response(null,{headers:{'Content-Range':'0-0/1'}})
  if(name==='event_speakers') return json([{speakers:{id,name:'Example'}}])
  if(name==='trending_events') return json([{id}])
  if((name==='events'||name==='speakers') && r.method==='GET' && !u.searchParams.has('id'))
    return json([{id}],{headers:{'Content-Range':'0-0/1'}})
  if(name==='events' && u.searchParams.get('select').includes('event_speakers')) return json({id})
  if(name==='events') {
    if(u.searchParams.get('archived_at')!=='is.null') throw Error('missing visibility check')
    return json(archived?null:{id,start_time:'2099-01-01T00:00:00Z',capacity:2})
  }
  if(name==='search_events') return fail?json({message:'private SQL',code:'XX000'},{status:400}):json({events:[{id,privateColumn:'private SQL'}],total:1,page:1,size:12})
  if(name==='register_for_event') return duplicate?json({message:'ALREADY_REGISTERED'},{status:400}):json([{registration_id:id}])
  if(name==='my_registrations') return json(Array(11).fill({event_id:id}))
  if(name==='admin_save_event') return json(id)
  if(name==='admin_archive_event') return json(null)
  if(name==='speakers') return json({id})
  if(name==='upcoming_category_counts') return json([{category_key:'music',total:2}])
  throw Error('Unexpected offline request')
}
async function call(route,status,body,headers={},key=id,method=body?'POST':'GET'){
  const [p,query='']=route.split('?')
  const mod=require('../app/api/v1/'+p+'/route.ts')
  const req=new Request(origin+'/api/v1/'+p.replace('[id]',key)+'?'+query,{method,
    headers:{origin,'X-EventSphere-CSRF':'1','Content-Type':'application/json',...headers},
    body:JSON.stringify(body)})
  const res=await mod[method](req,{params:Promise.resolve({id:key})})
  const out=await res.json()
  assert.equal(res.status,status,route+' '+JSON.stringify(out))
  assert.equal(out.success,status<400)
  assert.match(res.headers.get('cache-control'),/no-store/)
  assert.doesNotMatch(JSON.stringify(out),/fixture|private SQL/)
  return out
}
async function run(){
  await call('events?q=test&city=Mumbai&price=paid&sort=low&speaker=Alex&date=week&page=2',200)
  assert.equal(last.p_size,12)
  assert.equal(last.p_city,'Mumbai')
  assert.equal(last.p_page,2)
  assert.equal(last.p_sort,'low')
  assert.ok(last.p_from && last.p_to)
  assert.equal((await call('categories',200)).data.music,2)
  await call('events?page=-1',400)
  await call('events?from=2099-12-31&to=2099-01-01',400)
  for(const route of ['filters','events/upcoming','events/featured','events/trending','events/[id]/related','events/[id]/speakers']) await call(route,200)
  assert.equal((await call('events/[id]/availability',200)).data.seatsLeft,1)
  await call('events/[id]',400,undefined,{},'invalid')
  await call('events/[id]',200)
  archived=true
  for(const suffix of ['','/speakers','/related','/availability']) {
    await call('events/[id]'+suffix,404)
    assert.equal(calls.at(-1),'events')
  }
  archived=false
  fail=true
  await call('events',503)
  fail=false
  await call('auth/me',401)
  await call('admin/events',401)
  const login={email:user.email,password:crypto.randomUUID()}
  delete process.env.EVENTSPHERE_API_ORIGINS
  await call('auth/login',403,login)
  process.env.EVENTSPHERE_API_ORIGINS='http://localhost:3000'
  process.env.EVENTSPHERE_ENVIRONMENT='production'
  await call('auth/login',403,login,{origin:'http://localhost:3000'})
  process.env.EVENTSPHERE_ENVIRONMENT='development'
  process.env.EVENTSPHERE_API_ORIGINS=origin
  await call('auth/login',403,login,{origin:'https://other.invalid','X-Forwarded-Host':'test.invalid'})
  await call('auth/signup',403,login,{'X-EventSphere-CSRF':''})
  await call('auth/login',400,{...login,password:'x'.repeat(65536)})
  await call('auth/login',401,{...login,email:'demo.00001@example.com'})
  await call('auth/signup',202,{...login,confirm:login.password,name:'Test User'})
  await call('auth/me',401)
  await call('auth/login',200,login)
  const opts=cookies.getAll()[0].options
  assert.ok(opts.httpOnly && opts.secure && opts.sameSite==='lax' && opts.path==='/')
  const confirmed=user.email_confirmed_at
  user.email_confirmed_at=null
  await call('auth/me',401)
  user.email_confirmed_at=confirmed
  assert.equal((await call('auth/me',200)).data.role,'user')
  await call('admin/stats',403)
  const reg='events/[id]/registrations'
  const details={fullName:'Test User',phone:'9876543210',consent:true}
  await call(reg,400,{...details,userId:id})
  await call(reg,422,{...details,consent:false})
  await call(reg,201,details)
  assert.equal(last.p_email,user.email)
  assert.equal(last.p_phone,'+919876543210')
  duplicate=true
  await call(reg,409,details)
  assert.equal((await call('me/registrations?status=archived',200)).data.length,10)
  role='admin'
  for(const route of ['stats','sample-profiles?q=demo','speakers/options','events?q=test','events/[id]','speakers','speakers/[id]']) {
    await call('admin/'+route,200)
  }
  const event={title:'Test',city:'Mumbai',category:'Music',description:'Test',image_url:'',
    venue:'Hall',organizer:'Test',price:'0',capacity:'2',highlights:'a\nb',is_featured:false,
    start_time:'2099-01-01T10:00',end_time:'2099-01-01T11:00',registration_deadline:'2099-01-01T09:00',speakerIds:[id]}
  await call('admin/events',422,{...event,capacity:'0'})
  await call('admin/events',201,event)
  assert.equal(last.fields.start_time,'2099-01-01T04:30:00.000Z')
  assert.deepEqual(last.speakers_list,[id])
  await call('admin/events/[id]',200,event,{},id,'PUT')
  for(const action of ['archive','restore']){
    await call('admin/events/[id]/'+action,200,{})
    assert.equal(last.archived,action==='archive')
  }
  const speaker={name:'Speaker',organization:'',designation:'',biography:'',image_url:''}
  await call('admin/speakers',201,speaker)
  await call('admin/speakers/[id]',200,speaker,{},id,'PUT')
  await call('auth/logout',200,{})
  await call('auth/me',401)
  const {throttle,failure}=require('../lib/api/http.ts')
  throttle('test',1)
  assert.throws(()=>throttle('test',1),{status:429})
  assert.doesNotMatch(await failure(Error('private SQL')).text(),/private SQL/)
  const spec=require('../docs/openapi.json')
  const collection=require('../postman/EventSphere-v1.postman_collection.json')
  let operations=0
  for(const [route,methods] of Object.entries(spec.paths)){
    const handler=require('../app/api/v1'+route.replace('{id}','[id]')+'/route.ts')
    for(const verb of Object.keys(methods)){
      const m=verb.toUpperCase()
      const protectedRoute=/^\/(admin\/|me\/|auth\/(me|logout)$|events\/\{id\}\/registrations$)/.test(route)
      assert.equal(Boolean(methods[verb].security?.length),protectedRoute,route)
      if(m!=='GET') {
        for(const header of ['Origin','X-EventSphere-CSRF']) {
          assert.ok(methods[verb].parameters.some(p=>p.in==='header' && p.name===header && p.required),route)
        }
      }
      assert.equal(typeof handler[m],'function')
      assert.ok(collection.item.some(({request:r})=>r.method===m && r.url.replace('{{baseUrl}}','').replace(/{{(speaker|event)Id}}/,'{id}')===route))
      operations++
    }
  }
  assert.equal(operations,29)
  console.log('PASS: offline REST handlers, SSR cookies, authorization, CSRF, search, registration and admin writes')
}
run().catch(e=>{console.error(e);process.exitCode=1})
