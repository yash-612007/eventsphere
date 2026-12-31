import Link from 'next/link'
import { CalendarDays, Clock, Radio, CheckCircle2, Users, Ticket, Mic2, Archive, Database, Link2 } from 'lucide-react'
import { adminDb } from '@/lib/admin'

const metrics = [
  ['total','Total events',CalendarDays],['upcoming','Upcoming',Clock],['ongoing','Ongoing',Radio],
  ['finished','Finished',CheckCircle2],['archived','Archived',Archive],['registrations','Real registrations',Ticket],
  ['speakers','Speakers',Mic2],['assignments','Speaker assignments',Link2],
  ['accounts','Real Auth accounts',Users],['samples','Synthetic profiles',Database],
] as const

export default async function Dashboard() {
  const db = await adminDb()
  const {data,error} = await db.rpc('admin_stats')
  if(error || !data) throw new Error('Dashboard unavailable')
  return <>
    <div className="row mb-7">
      <div><h1>Dashboard</h1><p className="hint">Live totals include archived events. Schedule counts exclude them.</p></div>
      <Link className="pill primary" href="/admin/events/new">+ Create event</Link>
    </div>
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {metrics.map(([key,label,Icon])=><div key={key} className={'panel relative '+(key==='total'?'bg-gradient-to-br from-primary/25 to-card':'')}>
        <dt className="row text-sm font-medium text-muted-foreground">{label}
          <span className="rounded-xl bg-primary/10 p-2.5 text-primary"><Icon size={20}/></span></dt>
        <dd className="mt-1 font-display text-4xl font-bold tabular-nums">
          {data[key] == null ? <span className="text-xl">Unavailable</span> : Number(data[key]).toLocaleString('en-IN')}
        </dd>
      </div>)}
    </dl>
    <p className="hint mt-5">Real registrations include legacy bookings. Synthetic profiles have no login credentials or bookings.</p>
    <Link href="/admin/sample-profiles" className="pill mt-4">Browse synthetic profiles →</Link>
  </>
}
