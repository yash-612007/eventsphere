// Isolated in-memory PostgreSQL only. Run from the repository root.
const assert = require('node:assert/strict')
const {PGlite}=require('@electric-sql/pglite')
const db=new PGlite()
const exec=q=>db.exec(q)
const read=name=>require('fs').readFileSync('scripts/'+name+'.sql','utf8')
const id='00000000-0000-0000-0000-000000000001'
async function deny(sql,msg='42501'){
 try{await exec(sql);throw Error('unexpected success '+sql.slice(0,60))}catch(e){if(e.code!==msg&&e.message!==msg)throw e}
}
async function test(){
await exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql as $$select case when current_setting('role')='authenticated' then current_setting('test.account')::uuid end$$;
insert into auth.users values('${id}',null);
create table public.events(id uuid primary key,title text,description text,category text,image_url text,start_time timestamptz,end_time timestamptz,venue text,city text,organizer text,price numeric,capacity int,registration_deadline timestamptz,highlights text[],is_featured boolean,created_at timestamptz default now());
create table public.registrations(id uuid default gen_random_uuid(),event_id uuid references public.events(id),full_name text,email text,phone text,city text,organization text,additional_requirements text,consent boolean,status text,registered_at timestamptz);`)

for (const n of ['001_register_for_event','004_profiles_and_roles','006_admin_events']) await exec(read(n))
const other = id.replace(/1$/, '2')
await exec(`
 alter table auth.users add column email text, add column email_confirmed_at timestamptz default now();
 update auth.users set email='a@example.invalid';
 insert into auth.users(id,email) values('${other}','b@example.invalid');
 insert into public.events(id,title,start_time,end_time,capacity)
 values('${id}','First',now()+interval '1 day',now()+interval '2 days',1),
       ('${other}','Second',now()+interval '1 day',now()+interval '2 days',5);
 insert into public.registrations(event_id,email,status) values('${other}',' A@example.invalid ','confirmed');
`)
const rows = async q => (await db.query(q)).rows
const legacy = await rows('select * from public.registrations')
await exec(read('008_registration_ownership'))
const verify = async () => {
  const result = (await exec(read('009_verify_registration_ownership')))[1].rows[0]
  for (const [key,value] of Object.entries(result)) if (!['events','registrations','owned','unassigned'].includes(key)) assert.equal(value,true,key)
  assert.equal(result.unassigned,1)
}
await verify()
const as = account => exec("reset role;set test.account='"+account+"';set role authenticated")
const register = (event,mail='a') => "select * from public.register_for_event('"+event+"','Test User','"+mail+"@example.invalid','+919000000000',null,null,null,true)"
const history = "select * from public.my_registrations('all',1)"
await exec('set role anon')
for (const q of [register(id),history,'select * from public.registrations']) await deny(q)
await exec('set role service_role')
await deny(register(id))
await as(id)
await deny("select public.admin_stats()")
await deny('insert into public.registrations default values')
await deny('update public.registrations set user_id=null')
await deny('delete from public.registrations')
await deny(register(id,'b'),'ACCOUNT_REQUIRED')
await deny(register(other),'ALREADY_REGISTERED')
assert.deepEqual(await rows(history),[])
await deny(register(id).replace('true)','false)'),'CONSENT_REQUIRED')
await exec(register(id))
await deny(register(id),'ALREADY_REGISTERED')
await exec("reset role;update auth.users set email='changed@example.invalid' where id='"+id+"'")
await as(id)
await deny(register(id,'changed'),'ALREADY_REGISTERED')
assert.deepEqual(await rows('select user_id from public.registrations'),[{user_id:id}])
await as(other)
assert.deepEqual(await rows("select * from public.registrations where user_id='"+id+"'"),[])
assert.deepEqual(await rows(history),[])
await deny(register(id,'b'),'EVENT_FULL')
await exec("reset role;update public.events set capacity=3,archived_at=now() where id='"+id+"'")
await as(other)
await deny(register(id,'b'),'EVENT_NOT_FOUND')
assert.deepEqual(await rows(history),[])
await as(id)
assert.equal((await rows(history))[0].event_status,'archived')
assert.deepEqual(await rows("select * from public.events where id='"+id+"'"),[])
await exec("reset role;update public.events set registration_deadline=now()-interval '1 day' where id='"+other+"'")
await as(other)
await deny(register(other,'b'),'REGISTRATION_CLOSED')
await exec("reset role;update public.events set registration_deadline=null where id='"+other+"'")
await as(other)
await exec(register(other,'b'))
assert.equal((await rows(history))[0].event_id,other)
for(const [state,times] of [['upcoming',null],['ongoing',"start_time=now()"],['finished',"end_time=now()"]]) {
  await exec('reset role')
  if(times) await exec("update public.events set "+times+" where id='"+other+"'")
  await as(other)
  assert.equal((await rows(history.replace('all',state))).length,1)
}
await exec('reset role')
assert.deepEqual(await rows('select * from public.registrations where user_id is null'),[{...legacy[0],user_id:null}])
await verify()
// PGlite queues these calls on one connection. Check the deployed function
// body for the row lock separately from the one-seat outcome.
const fn=(await rows("select prosrc from pg_proc where proname='register_for_event'"))[0].prosrc
assert.match(fn,/where id=p_event_id for update;[^]*EVENT_FULL[^]*insert into public.registrations/i)
const last=id.replace(/1$/,'3')
await exec("insert into public.events(id,title,start_time,end_time,capacity) values('"+last+"','Last',now()+interval '1 day',now()+interval '2 days',1)")
const attempts=await Promise.allSettled([[id,'changed'],[other,'b']].map(([account,email])=>
  exec("reset role;set test.account='"+account+"';set role authenticated;"+register(last,email))))
assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1)
assert.equal(attempts.find(r=>r.status==='rejected').reason.message,'EVENT_FULL')
await exec('reset role')
assert.equal((await rows("select id from public.registrations where event_id='"+last+"'")).length,1)
console.log('PASS: last-seat submissions and lock ordering')
console.log('PASS: ownership, grants, RLS, legacy preservation, duplicates, archive, deadline, capacity and history')
}
test().catch(error=>{ console.error(error.message,error.where);process.exitCode=1 }).finally(()=>db.close())
