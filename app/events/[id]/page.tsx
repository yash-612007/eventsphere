import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, CalendarDays, CheckCircle2, Clock, MapPin, Ticket, UserRound, Users } from 'lucide-react'
import { EventImage } from '@/components/events/event-image'
import { EventGrid } from '@/components/events/event-grid'
import { Speakers } from '@/components/events/speakers'
import { CategoryIcon } from '@/components/events/category-icon'
import { DatabaseError } from '@/components/site/database-error'
import {
  DatabaseUnavailableError,
  getConfirmedCounts,
  getEventById,
  getRelatedEvents,
  registrationState,
} from '@/lib/events'
import { formatDateTime, formatDuration, formatPrice, formatTime } from '@/lib/format'
import { eventStatus, type EventRecord } from '@/lib/constants'

type Params = Promise<{ id: string }>

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params
  try {
    const event = await getEventById(id)
    if (!event) return { title: 'Event not found' }
    return { title: event.title, description: event.description.slice(0, 160) }
  } catch {
    return { title: 'Event' }
  }
}

export default async function EventDetailsPage({ params }: { params: Params }) {
  const { id } = await params

  let event: EventRecord | null
  try {
    event = await getEventById(id)
  } catch (error) {
    if (error instanceof DatabaseUnavailableError) {
      return (
        <div className="mx-auto max-w-7xl px-4 pt-16 md:px-6">
          <DatabaseError message={error.message} code={error.code} />
        </div>
      )
    }
    throw error
  }
  if (!event) notFound()

  const [counts, related] = await Promise.all([
    getConfirmedCounts([event.id]),
    getRelatedEvents(event).catch(() => [] as EventRecord[]),
  ])
  const registered = counts?.get(event.id) ?? (counts ? 0 : null)
  const seatsLeft =
    event.capacity != null && registered != null ? Math.max(event.capacity - registered, 0) : null
  const state = registrationState(event, seatsLeft)
  const duration = formatDuration(event.start_time, event.end_time)
  const highlights = (event.highlights ?? []).filter(Boolean)

  return (
    <div className="pb-24 md:pb-0">
      <div className="relative h-72 overflow-hidden md:h-[26rem]">
        <EventImage src={event.image_url} category={event.category} alt={`${event.title} event artwork`} priority />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />
      </div>

      <div className="relative mx-auto -mt-32 flex max-w-7xl flex-col gap-10 px-4 md:px-6 lg:flex-row lg:items-start">
        <article className="flex min-w-0 flex-1 flex-col gap-8">
          <Link href="/events" className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to events
          </Link>

          <header className="flex flex-col gap-4">
            <Link
              href={`/events?category=${encodeURIComponent(event.category)}`}
              className="flex w-fit items-center gap-2 rounded-full bg-secondary px-3 py-1 text-sm font-medium hover:bg-secondary/70"
            >
              <CategoryIcon category={event.category} className="size-4 text-primary" />
              {event.category} · {eventStatus(event)}
            </Link>
            <h1 className="font-display text-4xl leading-tight font-bold tracking-tight text-balance md:text-5xl">
              {event.title}
            </h1>
            <p className="flex items-center gap-2 text-muted-foreground">
              <UserRound className="size-4" aria-hidden="true" />
              Organized by <span className="font-medium text-foreground">{event.organizer}</span>
            </p>
          </header>

          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail icon={CalendarDays} label="Starts" value={formatDateTime(event.start_time)} />
            <Detail
              icon={Clock}
              label="Ends"
              value={`${formatTime(event.end_time)} IST${duration ? ` · ${duration}` : ''}`}
            />
            <Detail icon={MapPin} label="Venue" value={`${event.venue}, ${event.city}`} />
            <Detail icon={Ticket} label="Entry" value={formatPrice(event.price)} />
          </dl>

          <section aria-labelledby="about-heading" className="flex flex-col gap-3">
            <h2 id="about-heading" className="font-display text-2xl font-semibold">
              About this event
            </h2>
            <p className="leading-relaxed whitespace-pre-line text-pretty text-muted-foreground">{event.description}</p>
          </section>

          {highlights.length > 0 && (
            <section aria-labelledby="highlights-heading" className="flex flex-col gap-3">
              <h2 id="highlights-heading" className="font-display text-2xl font-semibold">
                Highlights
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {highlights.map((h) => (
                  <li key={h} className="flex items-start gap-3 rounded-xl border border-border bg-card p-4">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                    <span className="leading-relaxed">{h}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Speakers eventId={event.id} />
        </article>

        <aside className="lg:sticky lg:top-24 lg:w-96" aria-label="Registration">
          <div className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6 shadow-2xl shadow-background/50">
            <div className="flex items-baseline justify-between">
              <span className="font-display text-3xl font-bold">{formatPrice(event.price)}</span>
              <span className="text-sm text-muted-foreground">per person</span>
            </div>

            {event.capacity != null && (
              <SeatMeter capacity={event.capacity} registered={registered} seatsLeft={seatsLeft} />
            )}

            {event.registration_deadline && state.open && (
              <p className="text-sm text-muted-foreground">
                Registration closes {formatDateTime(event.registration_deadline)}
              </p>
            )}

            {state.open ? (
              <Link
                href={`/events/${event.id}/register`}
                className="hidden h-12 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground hover:bg-primary/85 md:flex"
              >
                Register
              </Link>
            ) : (
              <p role="status" className="rounded-xl bg-secondary px-4 py-3 text-center text-sm font-medium">
                {state.reason}
              </p>
            )}
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related-heading" className="mx-auto mt-20 flex max-w-7xl flex-col gap-8 px-4 md:px-6">
          <h2 id="related-heading" className="font-display text-2xl font-bold md:text-3xl">
            You might also like
          </h2>
          <EventGrid events={related.slice(0, 3)} />
        </section>
      )}

      {state.open && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 p-4 backdrop-blur md:hidden">
          <Link
            href={`/events/${event.id}/register`}
            className="flex h-12 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground"
          >
            Register
          </Link>
        </div>
      )}
    </div>
  )
}

function Detail({ icon: Icon, label, value }: { icon: typeof CalendarDays; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-border bg-card p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="flex flex-col gap-0.5">
        <dt className="text-xs tracking-wider text-muted-foreground uppercase">{label}</dt>
        <dd className="leading-snug font-medium">{value}</dd>
      </div>
    </div>
  )
}

function SeatMeter({
  capacity,
  registered,
  seatsLeft,
}: {
  capacity: number
  registered: number | null
  seatsLeft: number | null
}) {
  if (registered == null || seatsLeft == null) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Users className="size-4" aria-hidden="true" />
        Capacity: {capacity.toLocaleString('en-IN')} attendees
      </p>
    )
  }
  const pct = capacity > 0 ? Math.min(100, Math.round((registered / capacity) * 100)) : 100
  const low = seatsLeft > 0 && seatsLeft <= Math.max(10, capacity * 0.1)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-sm">
        <span className={low ? 'font-semibold text-accent' : 'font-medium'}>
          {seatsLeft > 0 ? `${seatsLeft.toLocaleString('en-IN')} seats left` : 'Fully booked'}
        </span>
        <span className="text-muted-foreground">of {capacity.toLocaleString('en-IN')}</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-secondary"
        role="progressbar"
        aria-label="Seats filled"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div className={low || seatsLeft === 0 ? 'h-full bg-accent' : 'h-full bg-primary'} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
