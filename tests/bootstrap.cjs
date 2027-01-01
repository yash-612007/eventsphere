const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const { pg_trgm } = require('@electric-sql/pglite/contrib/pg_trgm')
const { approvedEndpoint } = require('../lib/supabase/environment.ts')

function config(target, ref, deployment, branch) {
  return {
    EVENTSPHERE_ENVIRONMENT: target,
    EVENTSPHERE_EXPECTED_PROJECT_REF: ref,
    NEXT_PUBLIC_EVENTSPHERE_SUPABASE_URL: 'https://' + ref + '.supabase.co',
    VERCEL_ENV: deployment,
    VERCEL_GIT_COMMIT_REF: branch,
  }
}
const devRef = 'zjbhaeogmbopjpupdyfy'
const prodRef = 'p'.repeat(20)
const dev = config('development', devRef)
const prod = config('production', prodRef, 'production', 'main')
for (const env of [dev, config('development',devRef,'production','develop'), prod]) {
  assert.equal(approvedEndpoint(env), env.NEXT_PUBLIC_EVENTSPHERE_SUPABASE_URL)
}
for (const env of [
  {}, config('production', devRef, 'production', 'main'),
  config('development', prodRef), config('production', prodRef),
  {...prod, VERCEL_ENV:'preview'}, {...prod, VERCEL_GIT_COMMIT_REF:'develop'},
  {...prod, EVENTSPHERE_EXPECTED_PROJECT_REF:undefined},
  {...prod, NEXT_PUBLIC_EVENTSPHERE_SUPABASE_URL:dev.NEXT_PUBLIC_EVENTSPHERE_SUPABASE_URL},
  {...dev, NEXT_PUBLIC_EVENTSPHERE_SUPABASE_URL:dev.NEXT_PUBLIC_EVENTSPHERE_SUPABASE_URL+'.invalid'},
  config('development', devRef, 'production', 'main'),
]) assert.equal(approvedEndpoint(env), null)
console.log('PASS: environment isolation')

const db = new PGlite({extensions:{pg_trgm}})
function script(prefix) {
  const files = fs.readdirSync('scripts').filter(f => f.startsWith(prefix+'_') && f.endsWith('.sql'))
  assert.equal(files.length,1)
  return fs.readFileSync('scripts/'+files[0],'utf8')
}
const report = async sql => (await db.exec(sql)).find(r=>r.rows.length).rows[0]
async function test() {
  // Deliberately simulate generous hosted defaults. No external connections.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema extensions;
    create schema auth;
    create table auth.users(id uuid primary key, raw_user_meta_data jsonb, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql as $$select null::uuid$$;
    alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
    alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;
  `)
  for (const n of ['000','001','002','003','004','005','006','007','008','009','010','011','012','012a']) {
    await db.exec(script(n))
  }
  const baseline = await report(script('014'))
  assert.equal(baseline.unclassified_events,12)
  assert.equal((await report('select count(*) n from public.events where is_featured')).n,5)
  assert.equal(baseline.featured_events,0) // provenance begins in 013
  const seed = script('013')
  const preview = await report(seed)
  assert.equal(preview.applied,false)
  assert.equal((await report(script('014'))).synthetic_profiles.total,0)
  assert.deepEqual([preview.profiles_to_insert,preview.events_to_insert,preview.speakers_to_insert,preview.assignments_to_insert],[20000,1587,500,3958])
  const apply = seed.replace("eventsphere.apply_seed = 'false'", "eventsphere.apply_seed = 'true'")
  assert.equal((await report(apply)).applied,true)
  const check = await report(script('014'))
  assert.deepEqual([check.auth_accounts,check.real_profiles,check.registrations,check.unclassified_events],[0,0,0,0])
  assert.deepEqual([check.synthetic_profiles.total,check.fictional_events,check.all_events,check.speakers.total,check.total_assignments],[20000,1599,1599,500,3958])
  assert.deepEqual(check.fictional_schedule,{upcoming:900,ongoing:100,finished:599})
  for (const k of ['orphaned_links','invalid_events','duplicate_assignments','invalid_generated_lineups']) assert.equal(check[k],0,k)
  for (const k of ['direct_access_denied','admin_gate','rls_enabled','public_pagination_ok']) assert.equal(check[k],true,k)
  await db.exec(script('005'))
  for (const n of ['009','011']) for (const [key,value] of Object.entries(await report(script(n)))) {
    if(typeof value !== 'number') assert.equal(value,true,key)
  }
  await db.exec('set role service_role; select * from public.trending_events();')
  for (const sql of ['select * from public.sample_profiles','select * from eventsphere_seed.events','select public.admin_stats()', 'update public.events set capacity=1 where false','truncate public.speakers']) {
    await assert.rejects(db.exec(sql),{code:'42501'})
  }
  await db.exec("reset role; update public.events set title='Edited original' where id=(select event_id from eventsphere_seed.events where origin='original' limit 1)")
  await db.exec(script('012a'))
  assert.equal((await report(apply)).events_to_insert,0)
  assert.equal((await report("select count(*) n from public.events where title='Edited original'")).n,1)
  console.log('PASS: clean bootstrap, preview, apply, counts, permissions and edit-safe rerun')
}
test().catch(e=>{console.error(e.message,e.where);process.exitCode=1}).finally(()=>db.close())
