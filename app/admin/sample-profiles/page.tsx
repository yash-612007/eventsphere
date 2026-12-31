import Link from 'next/link'
import { adminDb } from '@/lib/admin'

type Sample = {
  seed_no: number
  full_name: string
  email: string
  city: string
  occupation: string
  organization: string
}

export default async function SampleProfiles({searchParams}: {
  searchParams: Promise<{q?:string;page?:string}>
}) {
  const db = await adminDb()
  const params = await searchParams
  const q = typeof params.q === 'string' ? params.q.trim().slice(0,80) : ''
  const requested = typeof params.page === 'string' && /^[1-9]\d{0,4}$/.test(params.page) ? Number(params.page) : 1
  const {data,error} = await db.rpc('admin_sample_profiles',{p_search:q,p_page:requested})
  if (error || !data) return <p className="panel" role="alert">Synthetic profiles are unavailable. Check the connection and migration 012.</p>
  const {rows,page,total}: {rows:Sample[];page:number;total:number} = data
  const pages = Math.max(1,Math.ceil(total/25))
  const path = '/admin/sample-profiles'
  const url = (n:number) => path+'?'+new URLSearchParams({q,page:String(n)})

  return <>
    <h1>Synthetic profiles</h1>
    <p className="hint">Fictional demonstration records only. These profiles cannot sign in or register for events.</p>
    <form action={path} className="my-6 flex flex-wrap items-center gap-3">
      <label className="min-w-0 flex-1 basis-56">
        <span className="sr-only">Search by name, email or city</span>
        <input key={q} name="q" type="search" defaultValue={q} placeholder="Search name, email or city" maxLength={80}/>
      </label>
      <button className="pill primary">Search</button>
      {q && <Link className="pill" href={path}>Clear</Link>}
    </form>
    <section className="panel">
      <p className="hint">{total.toLocaleString('en-IN')} synthetic profiles · Page {page} of {pages}</p>
      {!rows.length && <p className="pt-6">{q?'No matching profiles. Try another city or name.':'No synthetic profiles have been added.'}</p>}
      <ul className="mt-3 divide-y divide-border">
        {rows.map(row=><li key={row.seed_no} className="grid gap-2 py-4 md:grid-cols-[2fr_1fr_2fr] md:items-center">
          <div className="min-w-0"><h2 className="break-words">{row.full_name}</h2><p className="hint break-all">{row.email}</p></div>
          <span className="text-sm">{row.city}</span>
          <div><p className="text-sm font-medium">{row.occupation}</p><p className="hint">{row.organization}</p></div>
        </li>)}
      </ul>
      {pages>1 && <nav className="mt-5 flex flex-wrap justify-center gap-2" aria-label="Synthetic profile pages">
        {page>1 && <Link className="pill" href={url(1)}>First</Link>}
        {page>1 && <Link className="pill" href={url(page-1)}>Previous</Link>}
        {page<pages && <Link className="pill" href={url(page+1)}>Next</Link>}
        {page<pages && <Link className="pill" href={url(pages)}>Last</Link>}
      </nav>}
    </section>
  </>
}
