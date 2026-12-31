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
await exec(read('008_registration_ownership'))
await exec(read('010_advanced_event_search'))
const rows = async sql => (await db.query(sql)).rows
const search = async (args='') => (await rows('select public.search_events('+args+') as result'))[0].result
const total = async (args,n) => assert.equal((await search(args)).total,n,args)
await exec(`begin;
 insert into public.events(id,title,category,city,price,start_time,end_time,archived_at)
 values
 ('${id}','Alpha 100%_Lab','Music','Mumbai',25,'2035-01-01 18:29Z','2035-01-03 18:31Z',null),
 (gen_random_uuid(),'Beta','Music','Mumbai',0,'2035-01-01 17:30Z','2035-01-01 18:30Z',null),
 (gen_random_uuid(),'Gamma','Music','Mumbai',null,'2035-01-02 18:30Z','2035-01-02 19:30Z',null),
 (gen_random_uuid(),'Hidden','Sports','Mumbai',0,now()+interval '1 day',now()+interval '2 days',now()),
 (gen_random_uuid(),'Starts now','Sports','Mumbai',0,now(),now()+interval '1 day',null),
 (gen_random_uuid(),'Ends now','Sports','Mumbai',0,now()-interval '1 day',now(),null);
 insert into public.speakers(name) values ('Sam Lee'),('Sam Patel');
 insert into public.event_speakers select '${id}',id from public.speakers;
 set role anon;`)
await total('',5)
await total("p_title=>'ALPHA 100%_LAB'",1)
await total("p_title=>'%_'",1)
await total("p_title=>'hidden'",0)
await total("p_speaker=>'sAm'",1)
await total("p_title=>'beta',p_speaker=>'sam'",0)
await total("p_title=>'lPh',p_speaker=>'PAT',p_city=>'mumbai',p_category=>'MUSIC',p_price=>'paid',p_from=>'2035-01-02',p_to=>'2035-01-02'",1)
await total("p_price=>'free'",4)
await total("p_from=>'2035-01-02',p_to=>'2035-01-02',p_category=>'Music'",1)
await total("p_from=>'2035-01-02',p_to=>'2035-01-03',p_category=>'Music'",2)
await total("p_from=>'2035-01-04',p_to=>'2035-01-03'",0)
await total("p_status=>'ongoing',p_title=>'Starts now'",1)
await total("p_status=>'finished',p_title=>'Ends now'",1)
await total("p_status=>'upcoming',p_title=>'Starts now'",0)
assert.deepEqual(Object.keys((await search()).events[0]).sort(),['category','city','end_time','id','image_url','price','start_time','title','venue'])
await exec('commit')
await deny('select * from public.trending_events()')
await deny('select * from public.registrations')
await deny('select * from public.profiles')
await exec(`reset role;update public.profiles set role='admin';set test.account='${id}';set role authenticated`)
await total("p_title=>'Hidden'",0)
assert.equal((await rows('select public.admin_stats() stats'))[0].stats.archived,1)
await exec(`reset role;
 update auth.users set email='admin@example.invalid',email_confirmed_at=now();
 insert into public.events(id,title,start_time,end_time,capacity)
 values('00000000-0000-0000-0000-000000000002','Booking check',now()+interval '1 day',now()+interval '2 days',2);
 set role authenticated;
 select public.register_for_event('00000000-0000-0000-0000-000000000002','Test User',
 'admin@example.invalid','+919000000000',null,null,null,true)`)
assert.equal((await rows("select * from public.my_registrations('upcoming',1)")).length,1)
await exec('set role service_role')
assert.equal((await rows('select * from public.trending_events()'))[0].title,'Booking check')
await exec("set role authenticated;select public.admin_archive_event('00000000-0000-0000-0000-000000000002',true);set role service_role")
assert.equal((await rows('select * from public.trending_events()')).length,0)
await exec('reset role')
const verification = (await exec(read('011_verify_advanced_event_search'))).find(r=>r.rows.length).rows[0]
console.log(verification)
for(const [key,value] of Object.entries(verification)) if(key!=='public_total') assert.equal(value,true,key)

await exec(`insert into public.events(id,title,category,city,price,start_time,end_time)
 select gen_random_uuid(), 'Session '||lpad((i%200)::text,3,'0'), 'Technology','Hyderabad',i%8,
 now()+interval '1 day'*(i%20+1),now()+interval '1 day'*(i%20+2)
 from generate_series(1,1500) i;
 insert into public.event_speakers select e.id,s.id from public.events e cross join public.speakers s
 where e.category='Technology';
 analyze public.events;analyze public.event_speakers;analyze public.speakers;set role anon`)
const args="p_title=>'Session',p_speaker=>'sam'"
await total(args,1500)
assert.equal((await search(args+',p_page=>999')).page,125)
assert.equal((await search(args+',p_page=>0')).page,1)
assert.equal((await search(args+',p_size=>100')).events.length,48)
for(const sort of ['earliest','latest','az','za','low','high']){
 const pages = []
 for(let page=1;page<=2;page++) {
   const result=await search(args+",p_sort=>'"+sort+"',p_page=>"+page)
   assert.equal(result.events.length,12)
   pages.push(...result.events)
 }
 assert.equal(new Set(pages.map(e=>e.id)).size,24)
 const value=e=>['az','za'].includes(sort)?e.title:['low','high'].includes(sort)?e.price:Date.parse(e.start_time)
 for(let i=1;i<pages.length;i++){
   const a=value(pages[i-1]),b=value(pages[i])
   assert.ok(a===b ? pages[i-1].id<pages[i].id : ['latest','za','high'].includes(sort)?a>b:a<b,sort)
 }
}
for(const query of ['',args,"p_title=>'Session 077',p_speaker=>'Lee'"]){
 const times=[]
 for(let i=0;i<11;i++){
   const start=performance.now()
   await search(query)
   if(i) times.push(performance.now()-start)
 }
 times.sort((a,b)=>a-b)
 console.log(query||'all','median ms',((times[4]+times[5])/2).toFixed(2))
}
// Inspect the actual SQL body with fixed test arguments. EXPLAIN on the wrapper hides its plan.
const body = (await rows("select prosrc from pg_proc where proname='search_events'"))[0].prosrc
const params = {p_title:"'Session 077'",p_speaker:"'Lee'",p_status:"'all'",p_sort:"'earliest'",
 p_from:'null::date',p_to:'null::date',p_price:"''",p_category:"''",p_city:"''",p_page:'1',p_size:'12'}
const plan=await rows("explain (analyze, costs off) "+body.replace(/\bp_\w+\b/g,key=>params[key]))
console.log(plan.map(r=>r['QUERY PLAN']).filter(line=>/Scan on (events|speakers)|trgm|Execution Time|Planning Time/.test(line)).join('\n'))
console.log('PASS: search, visibility, deduplication, dates, filters, sorting, pagination')
}
test().catch(e=>{console.error(e.message,e.where,e.position);process.exitCode=1}).finally(()=>db.close())
