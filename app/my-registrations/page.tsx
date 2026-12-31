import Link from 'next/link'
import { redirect } from 'next/navigation'
import { CalendarDays, MapPin, Ticket, ArrowUpRight } from 'lucide-react'
import { authClient, currentAccount } from '@/lib/auth'
import { EventImage } from '@/components/events/event-image'
import { formatDateTime } from '@/lib/format'

export const metadata = { title: 'My Registrations', robots: { index: false } }

const filters = ['all', 'upcoming', 'ongoing', 'finished', 'archived']
const button = 'inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/85'
type Booking = {
  event_id: string
  title: string
  category: string
  image_url: string | null
  start_time: string
  venue: string
  city: string
  registered_at: string
  event_status: string
}

export default async function Registrations({ searchParams }: {
  searchParams: Promise<{ status?: string; page?: string }>
}) {
  if (!await currentAccount()) redirect('/login?next=%2Fmy-registrations')
  const params = await searchParams
  const status = filters.find(value => value === params.status) ?? 'all'
  const page = Math.max(1, Math.min(100000, parseInt(params.page ?? '', 10) || 1))
  const href = (p: number) => '/my-registrations?status=' + status + '&page=' + p
  const db = await authClient()
  const { data, error } = await db.rpc('my_registrations', { p_filter: status, p_page: page })
  const bookings: Booking[] = data ?? []

  return (
    <section className="mx-auto max-w-5xl px-4 py-12 md:px-6">
      <h1 className="font-display text-4xl font-bold tracking-tight">My Registrations</h1>
      <p className="mt-2 text-muted-foreground">Events you registered for with this account.</p>
      <nav aria-label="Event status" className="my-7 flex flex-wrap gap-2">
        {filters.map(value => (
          <Link key={value} href={'/my-registrations?status=' + value}
            aria-current={value === status ? 'page' : undefined}
            className={'rounded-full px-4 py-2 text-sm font-medium capitalize ' +
              (value === status ? 'bg-primary text-primary-foreground' : 'bg-secondary hover:bg-muted')}>
            {value}
          </Link>
        ))}
      </nav>
      {error ? (
        <p role="alert" className="rounded-2xl border border-border bg-card p-6">
          We couldn’t load your registrations. <Link href={href(page)} className="underline">Try again</Link>
        </p>
      ) : !bookings.length ? (
        <div className="flex flex-col items-center gap-4 rounded-3xl border border-border bg-gradient-to-b from-primary/10 to-card px-6 py-16 text-center">
          <span className="rounded-full bg-primary/15 p-5 text-primary"><Ticket size={36} /></span>
          <h2 className="font-display text-2xl font-semibold">
            {page > 1 ? 'No more registrations' : status === 'all' ? 'Your first event awaits' : 'No ' + status + ' events'}
          </h2>
          <p className="max-w-sm text-muted-foreground">Once you save a seat while signed in, your event details will appear here.</p>
          {status === 'all' && page === 1 ? <Link href="/events" className={button}>Explore events</Link>
            : <Link href="/my-registrations" className={button}>Show all registrations</Link>}
        </div>
      ) : (
        <div className="grid gap-5">
          {bookings.slice(0, 10).map(event => (
            <article key={event.event_id} className="overflow-hidden rounded-2xl border border-border bg-card sm:flex">
              <div className="aspect-video sm:relative sm:w-56 sm:shrink-0">
                <EventImage src={event.image_url} category={event.category} alt="" className="sm:absolute sm:inset-0" />
              </div>
              <div className="grid min-w-0 flex-1 gap-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="rounded-full bg-secondary px-3 py-1 font-semibold capitalize">{event.event_status}</span>
                  <span className="text-muted-foreground">Registered {formatDateTime(event.registered_at)}</span>
                </div>
                <h2 className="break-words font-display text-xl font-bold">{event.title}</h2>
                <p className="flex items-center gap-2 text-sm"><CalendarDays size={16} className="text-primary"/>{formatDateTime(event.start_time)}</p>
                <p className="flex items-center gap-2 text-sm"><MapPin size={16} className="shrink-0 text-primary"/>{event.venue}, {event.city}</p>
                {event.event_status === 'archived'
                  ? <p className="text-sm text-muted-foreground">This event is no longer listed.</p>
                  : <Link href={'/events/' + event.event_id} className="flex w-fit items-center gap-1 text-sm font-semibold text-primary hover:underline">View event <ArrowUpRight size={16}/></Link>}
              </div>
            </article>
          ))}
          <nav aria-label="Registration pages" className="flex items-center justify-center gap-4">
            {page > 1 && <Link href={href(page - 1)} className={button}>Previous</Link>}
            <span className="text-sm">Page {page}</span>
            {bookings.length > 10 && <Link href={href(page + 1)} className={button}>Next</Link>}
          </nav>
        </div>
      )}
    </section>
  )
}
