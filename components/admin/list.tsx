import Link from 'next/link'
import { adminDb } from '@/lib/admin'
import { formatDateTime } from '@/lib/format'
import { ArchiveButton } from './controls'

const notices = {saved:'Changes saved.', archived:'Event archived. Registrations preserved.', restored:'Event restored.'}

export async function AdminList({kind,params}:{kind:'events'|'speakers';params:Record<string,string>}) {
  const db = await adminDb()
  const events = kind==='events'
  const base = '/admin/'+kind
  const page = Math.max(1, Math.min(100000, parseInt(params.page,10)||1))
  const q = typeof params.q==='string' ? params.q.trim().slice(0,80) : ''
  const size = 15
  const field = events?'title':'name'
  let query = events
    ? db.from('events').select('id,title,city,start_time,end_time,archived_at',{count:'exact'})
    : db.from('speakers').select('id,name,organization,designation',{count:'exact'})
  if(q) query = query.ilike(field,'%'+q.replace(/[\\%_*]/g,'\\$&')+'%')
  const {data,error,count} = await query.order(events?'start_time':'name',{ascending:!events})
    .order('id').range((page-1)*size,page*size-1)
  if(error) throw new Error('List unavailable')
  const pages = Math.max(1,Math.ceil((count??0)/size))
  const url = (p:number)=>base+'?'+new URLSearchParams({q,page:String(p)})
  const notice = typeof params.notice==='string' && Object.hasOwn(notices,params.notice)? notices[params.notice as keyof typeof notices]:null
  const now = new Date().getTime()
  return <>
    <div className="row mb-6"><h1>Manage {kind}</h1><Link href={base+'/new'} className="pill primary">+ Create {events?'event':'speaker'}</Link></div>
    {notice && <p role="status" className="mb-4 rounded-xl bg-primary/15 p-4">{notice}</p>}
    <form action={base} className="mb-5 flex items-center gap-2">
      <input key={q} type="search" name="q" maxLength={80} aria-label={'Search '+kind} defaultValue={q} placeholder={events?'Search by event title':'Search by speaker name'}/>
      <button className="pill">Search</button>{q&&<Link className="text-sm" href={base}>Clear</Link>}
    </form>
    <div className="panel">
      <p className="hint pb-3">{count} {kind} · Page {page} of {pages}</p>
      {!data.length && <p className="py-6">No {kind} here. <Link className="underline" href={base}>Reset list</Link></p>}
      <table className="block w-full text-left md:table">
        <thead className="hidden text-sm text-muted-foreground md:table-header-group"><tr>
          <th className="py-3">{events?'Event':'Speaker'}</th><th>{events?'Status':'Organization'}</th><th className="text-right">Actions</th>
        </tr></thead>
        <tbody className="block md:table-row-group">{data.map(row=>{
          const event = 'title' in row ? row : null
          const status = !event?'':event.archived_at?'Archived':Date.parse(event.start_time)>now?'Upcoming':Date.parse(event.end_time)>now?'Ongoing':'Finished'
          const edit = base+'/'+row.id+'/edit'
          return <tr key={row.id} className="grid gap-3 border-t border-border py-4 md:table-row">
            <td className="max-w-md break-words md:py-5 md:pr-4"><Link href={edit} className="font-semibold hover:underline">{'title' in row?row.title:row.name}</Link>
              <p className="hint mt-1">{'title' in row?row.city+' · '+formatDateTime(row.start_time):row.designation}</p></td>
            <td className="text-sm">{'title' in row?<span className={'rounded-full px-3 py-1 '+(status==='Ongoing'?'bg-emerald-500/15 text-emerald-300':status==='Upcoming'?'bg-primary/15 text-primary':'bg-secondary')}>{status}</span>:row.organization}</td>
            <td><div className="flex flex-wrap items-center gap-2 md:justify-end">
              {event&&!event.archived_at&&<Link className="pill" href={'/events/'+row.id}>View</Link>}
              <Link className="pill" href={edit}>Edit</Link>
              {event&&<ArchiveButton id={row.id} title={event.title} archived={!!event.archived_at}/>}
            </div></td>
          </tr>
        })}</tbody>
      </table>
      <nav aria-label="Pagination" className="mt-4 flex gap-3">
        {page>1&&<Link className="pill" href={url(Math.min(pages,page-1))}>← Previous</Link>}
        {page<pages&&<Link className="pill" href={url(page+1)}>Next →</Link>}
      </nav>
    </div>
  </>
}
