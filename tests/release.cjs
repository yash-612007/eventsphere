// Isolated in-memory PostgreSQL only. Run from the repository root.
const assert = require('node:assert/strict')
const {PGlite}=require('@electric-sql/pglite')
const db=new PGlite()
const exec=q=>db.exec(q)
const read=name=>require('fs').readFileSync('scripts/'+name+'.sql','utf8')
const id='00000000-0000-0000-0000-000000000001'
const {returnPath}=require('../lib/return-path.ts')
const {safeImageUrl}=require('../lib/images.ts')
const registration='/events/08ac3e79-78d6-4cd6-bc92-cedeae5b72de/register'
for(const path of [registration,'/my-registrations']) assert.equal(returnPath(path),path)
for(const path of [null,'//example.org','/admin',registration+'?next=//example.org','/events/../register'])
  assert.equal(returnPath(path),'')
for(const path of ['javascript:void(0)','//example.org','https://user@example.org','/images/../admin','http://example.org'])
  assert.equal(safeImageUrl(path),null)
for(const path of ['/images/a.png','https://example.org/a.png']) assert.equal(safeImageUrl(path),path)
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
 update auth.users set email='first@example.invalid';
 insert into auth.users(id,email,raw_user_meta_data) values ('${other}','second@example.invalid','{"role":"admin"}');
`)
for(const name of ['008_registration_ownership','010_advanced_event_search','012_synthetic_dataset_schema']) await exec(read(name))
const rows=async sql=>(await db.query(sql)).rows
const as=account=>exec("reset role;set test.account='"+account+"';set role authenticated")
const browse="select public.admin_sample_profiles('',1) result"
const save="select public.admin_save_event(null,"+
  "'{\"title\":\"Release check\",\"description\":\"Test\",\"category\":\"Music\",\"city\":\"Mumbai\",\"venue\":\"Hall\",\"organizer\":\"Test\",\"start_time\":\"2099-01-01\",\"end_time\":\"2099-01-02\",\"capacity\":5,\"price\":10}',"+
  "array(select id from public.speakers)) as event_id"
await exec('set role anon')
await deny(browse)
await deny('select * from public.sample_profiles')
await as(other)
assert.deepEqual(await rows('select role from public.profiles'),[{role:'user'}])
await deny("update public.profiles set role='admin'")
await deny(save)
await deny(browse)
await deny("insert into public.speakers(name) values('Presenter')")
await exec("reset role;update public.profiles set role='admin'")
for(const account of [id,other]){
 await as(account)
 assert.equal((await rows('select public.eventsphere_admin() ok'))[0].ok,true)
 assert.equal((await rows(browse))[0].result.total,0)
 await deny('select * from public.sample_profiles')
}
await exec("insert into public.speakers(name) values('Presenter A'),('Presenter B');update public.speakers set designation='Host'")
const target=(await rows(save))[0].event_id
assert.equal((await rows('select count(*) n from public.event_speakers'))[0].n,2)
await exec(save.replace('(null,',"('"+target+"',").replace('Release check','Edited'))
assert.equal((await rows('select title from public.events'))[0].title,'Edited')
await exec("select public.admin_archive_event('"+target+"',true);set role anon")
assert.deepEqual(await rows('select * from public.events'),[])
assert.deepEqual(await rows('select * from public.speakers'),[])
await as(other)
await exec("select public.admin_archive_event('"+target+"',false);reset role;update public.profiles set role='user' where id='"+other+"'")
await as(other)
await deny(browse)
await deny(save)
await deny("select public.admin_archive_event('"+target+"',true)")
assert.equal((await rows('select count(*) n from public.speakers'))[0].n,2)
await as(id)
assert.equal((await rows('select public.admin_stats() result'))[0].result.assignments,2)
console.log('PASS: default roles, concurrent administrators, demotion, sample authorization, event and speaker management')
}
test().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>db.close())
