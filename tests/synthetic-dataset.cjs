// Isolated in-memory PostgreSQL only. Run from the repository root.
const assert = require('node:assert/strict')
const {PGlite}=require('@electric-sql/pglite')
const { pg_trgm } = require('@electric-sql/pglite/contrib/pg_trgm')
const db = new PGlite({extensions: {pg_trgm}})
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

await exec('alter table auth.users add column email text, add column email_confirmed_at timestamptz; create schema extensions')
const seed = read('013_seed_synthetic_dataset')
const manifest = seed.split('insert into original_manifest values')[1].split(';')[0]
await exec(`insert into public.events(id,title,category,city,start_time,end_time,capacity,price,registration_deadline)
 select key::uuid,title,(array['Workshops','Workshops','Comedy','Sports','Technology','Cultural','Business','Business','Technology','Sports','Music','Music'])[n],
 (array['Hyderabad','Hyderabad','Hyderabad','Mumbai','Bengaluru','Hyderabad','Bengaluru','Hyderabad','Hyderabad','Bengaluru','Mumbai','Hyderabad'])[n],
 now()+interval '10 days',now()+interval '10 days 4 hours',200,0,now()+interval '9 days'
 from (select *,row_number() over()::int as n from (values ${manifest}) m(key,title)) t;
 update public.events set is_featured=true where id in (select id from public.events order by id limit 5);
 insert into public.registrations(event_id,email,status) select id,id::text||'@example.invalid','confirmed' from public.events limit 4;`)
await exec(read('008_registration_ownership'))
await exec("update public.registrations set user_id='"+id+"' where event_id=(select min(event_id::text)::uuid from public.registrations)")
await exec(read('010_advanced_event_search'))

const rows = async q => (await db.query(q)).rows
const report = async sql => (await exec(sql)).find(r=>r.rows.length).rows[0]
const size = async () => (await rows("select sum(pg_total_relation_size(oid))::int bytes from pg_class where relkind='r' and relnamespace in (to_regnamespace('eventsphere_seed'),to_regnamespace('public'))"))[0].bytes
const before = await size()
const old = await rows('select * from public.registrations order by id')
const originals = await rows('select * from public.events order by id')
await exec(read('012_synthetic_dataset_schema'))
const baseline = await report(read('014_verify_synthetic_dataset'))
assert.equal(baseline.unclassified_events,12)
assert.equal(baseline.synthetic_profiles.total,0)
const preview = await report(seed)
console.log(preview)
assert.equal(preview.events_to_insert,1587)
assert.equal((await rows('select * from public.sample_profiles')).length,0)
const apply = seed.replace("eventsphere.apply_seed = 'false'","eventsphere.apply_seed = 'true'")
const start=performance.now()
const done=await report(apply)
console.log('Seed ms',Math.round(performance.now()-start),'added bytes',(await size())-before)
assert.equal(done.applied,true)
assert.deepEqual(done.resulting_schedule,{upcoming:900,ongoing:100,finished:599})
assert.deepEqual(done.resulting_categories,{Technology:350,Business:300,Workshops:250,Music:220,Sports:180,Cultural:160,Comedy:139})
const rerun=await report(apply)
assert.deepEqual([rerun.profiles_to_insert,rerun.speakers_to_insert,rerun.events_to_insert,rerun.assignments_to_insert],[0,0,0,0])
assert.deepEqual(await rows('select * from public.registrations order by id'),old)
assert.deepEqual(await rows("select * from public.events where id in (select event_id from eventsphere_seed.events where origin='original') order by id"),originals)
console.log('Rerun OK')
const checked=await report(read('014_verify_synthetic_dataset'))
console.log(checked)
assert.equal(checked.synthetic_profiles.total,20000)
assert.equal(checked.synthetic_profiles.unique_emails,20000)
assert.equal(checked.fictional_events,1599)
assert.equal(checked.speakers.synthetic,500)
assert.equal(checked.unique_generated_speaker_names,500)
assert.equal(checked.speakers.unused,0)
assert.equal(checked.total_assignments,3958)
assert.equal(checked.auth_accounts,1)
assert.equal(checked.real_profiles,1)
for(const key of ['direct_access_denied','rls_enabled','admin_gate','public_pagination_ok']) assert.equal(checked[key],true,key)
for(const key of ['invalid_generated_lineups','duplicate_assignments','orphaned_links','duplicate_seed_keys','invalid_events','profile_id_overlap']) assert.equal(checked[key],0,key)
for(const key of ['shared_surname_groups','multi_day','overnight','free_events','paid_events']) assert(checked[key]>0,key)
for (const file of ['009_verify_registration_ownership','011_verify_advanced_event_search']){
 const checks=await report(read(file))
 for(const [key,value] of Object.entries(checks)) if(typeof value!=='number')assert.equal(value,true,key)
 console.log(file,'passed')
}
const browse = (q='',p=1)=>"select public.admin_sample_profiles('"+q+"',"+p+") result"
await exec('set role anon')
await deny('select * from public.sample_profiles')
await deny(browse())
const testSearch=async args=>(await rows("select public.search_events("+args+") result"))[0].result
for(const [phase,n] of Object.entries(done.resulting_schedule)) {
  assert.equal((await testSearch("p_status=>'"+phase+"'")).total,n)
}
const shared=await rows("select split_part(s.name,' ',2) as family, count(distinct es.event_id) as n from public.speakers s join public.event_speakers es on es.speaker_id=s.id group by 1 order by n desc limit 1")
assert.equal((await testSearch("p_speaker=>'"+shared[0].family+"'")).total,shared[0].n)
assert.equal((await testSearch('p_page=>134')).events.length,3)
assert.equal((await rows('select count(*) n from public.speakers'))[0].n,500)
await exec("set test.account='"+id+"';set role authenticated")
await deny(browse())
await deny('select * from public.sample_profiles')
await deny('select * from eventsphere_seed.events')
await deny('select public.admin_stats()')
await exec("reset role;update public.profiles set role='admin';set role authenticated")
const stats=(await rows('select public.admin_stats() stats'))[0].stats
assert.equal(stats.assignments,3958)
assert.equal(stats.samples,20000)
assert.equal(stats.accounts,1)
assert.equal(stats.registrations,4)
const last=(await rows(browse('',9999)))[0].result
assert.equal(last.page,800)
assert.equal(last.rows.length,25)
assert.equal(last.rows[24].seed_no,20000)
assert.equal((await rows(browse('DEMO.00001@EXAMPLE.COM')))[0].result.total,1)
assert.equal((await rows(browse('Aarohi')))[0].result.total,400)
assert.equal((await rows(browse('mumbai')))[0].result.rows.length,25)
assert.equal((await rows(browse('%')))[0].result.total,0)
await exec('reset role;analyze public.sample_profiles;analyze public.events;analyze public.speakers;analyze public.event_speakers;set role authenticated')
for(const [label,sql] of Object.entries({
 dashboard:'select public.admin_stats()',profilePage800:browse('',800),city:browse('Mumbai'),
 profileEmail:browse('demo.00001'),publicEvents:'select public.search_events(p_page=>80)',
 speaker:"select public.search_events(p_speaker=>'Rao')",
 combined:"select public.search_events(p_speaker=>'Rao',p_category=>'Music',p_status=>'upcoming',p_sort=>'high')"
})){
 const times=[]
 for(let i=0;i<11;i++){
   const t=performance.now()
   await rows(sql)
   if(i)times.push(performance.now()-t)
 }
 times.sort((a,b)=>a-b)
 console.log(label,'median ms',((times[4]+times[5])/2).toFixed(2))
}
await exec('reset role')
const plan=await rows("explain (analyze,costs off) select seed_no from public.sample_profiles where search_text like '%demo.00001%' order by seed_no limit 25")
console.log(plan.map(r=>r['QUERY PLAN']).join('\n'))
await exec("update public.events set title='An edited event' where id=(select event_id from eventsphere_seed.events where seed_no=42)")
await report(apply)
assert.equal((await rows("select count(*) n from public.events where title='An edited event'"))[0].n,1)
await exec("insert into public.speakers(name) values ('Unclassified test')")
await assert.rejects(exec(apply),/Unclassified events/)
await exec('rollback')
assert.equal((await rows('select count(*) n from public.speakers'))[0].n,501)
console.log('PASS: full isolated seed, reruns, edits, permissions, searches, verification and ambiguity abort')


}
test().catch(e=>{console.error(e.message,e.where,e.position,e.detail);process.exitCode=1}).finally(()=>db.close())
