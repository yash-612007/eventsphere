import type { Metadata } from 'next'
import Link from 'next/link'
import { currentAccount } from '@/lib/auth'
import { returnPath } from '@/lib/return-path'
import { redirect, notFound } from 'next/navigation'
import { ArrowLeft, CalendarDays, MapPin } from 'lucide-react'
import { EventImage } from '@/components/events/event-image'
import { RegisterForm } from '@/components/register/register-form'
import { DatabaseError } from '@/components/site/database-error'
import {
  DatabaseUnavailableError,
  getConfirmedCounts,
  getEventById,
  registrationState,
} from '@/lib/events'
import { formatDateTime, formatPrice } from '@/lib/format'
import type { EventRecord } from '@/lib/constants'

type Params = Promise<{ id: string }>

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params
  try {
    const event = await getEventById(id)
    return { title: event ? `Register · ${event.title}` : 'Event not found', robots: { index: false } }
  } catch {
    return { title: 'Register' }
  }
}

export default async function RegisterPage({ params }: { params: Params }) {
  const { id } = await params
  const path = returnPath('/events/' + id + '/register')
  if (!path) notFound()
  const account = await currentAccount()
  if (!account) redirect('/login?next=' + encodeURIComponent(path))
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

  const counts = await getConfirmedCounts([event.id])
  const registered = counts?.get(event.id) ?? (counts ? 0 : null)
  const seatsLeft = event.capacity != null && registered != null ? Math.max(event.capacity - registered, 0) : null
  const state = registrationState(event, seatsLeft)
  const when = formatDateTime(event.start_time)
  const where = `${event.venue}, ${event.city}`

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 pt-10 md:px-6">
      <Link
        href={`/events/${event.id}`}
        className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to event
      </Link>

      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <aside className="lg:sticky lg:top-24 lg:w-80" aria-label="Event summary">
          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="aspect-[16/9]">
              <EventImage src={event.image_url} category={event.category} alt="" priority />
            </div>
            <div className="flex flex-col gap-3 p-5">
              <span className="w-fit rounded-full bg-secondary px-3 py-1 text-xs font-medium">{event.category}</span>
              <p className="font-display text-lg leading-snug font-semibold">{event.title}</p>
              <p className="flex items-start gap-2 text-sm text-muted-foreground">
                <CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {when}
              </p>
              <p className="flex items-start gap-2 text-sm text-muted-foreground">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {where}
              </p>
              <p className="border-t border-border pt-3 text-sm">
                Entry: <span className="font-semibold text-success">{formatPrice(event.price)}</span>
                {seatsLeft != null && state.open && (
                  <span className="text-muted-foreground"> · {seatsLeft.toLocaleString('en-IN')} seats left</span>
                )}
              </p>
            </div>
          </div>
        </aside>

        <section aria-labelledby="register-heading" className="flex-1 rounded-2xl border border-border bg-card p-6 md:p-8">
          <div className="mb-6 flex flex-col gap-1">
            <h1 id="register-heading" className="font-display text-3xl font-bold tracking-tight">
              Save your seat
            </h1>
            <p className="text-muted-foreground">This is a demo registration. No payment will be collected.</p>
          </div>

          {state.open ? (
            <RegisterForm email={account.email} fullName={account.fullName} eventId={event.id} eventTitle={event.title} eventWhen={when} eventWhere={where} />
          ) : (
            <div role="status" className="flex flex-col items-start gap-4 rounded-xl bg-secondary p-6">
              <p className="font-medium">{state.reason}</p>
              <Link href="/events" className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/85">
                Find another event
              </Link>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
