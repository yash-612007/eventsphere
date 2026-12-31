'use client'

import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { CalendarDays, CheckCircle2, MapPin } from 'lucide-react'
import { formatDateTime } from '@/lib/format'

export interface SuccessDetails {
  registrationId: string
  registeredAt: string | null
  name: string
  email: string
  eventId: string
  eventTitle: string
  eventWhen: string
  eventWhere: string
}

export function RegistrationSuccess({ details }: { details: SuccessDetails }) {
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  return (
    <div className="flex flex-col gap-6" role="status">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-success/15 text-success">
          <CheckCircle2 className="size-8" aria-hidden="true" />
        </span>
        <h2 ref={headingRef} tabIndex={-1} className="font-display text-2xl font-bold focus:outline-none md:text-3xl">
          You&apos;re in, {details.name.split(' ')[0]}!
        </h2>
        <p className="max-w-md leading-relaxed text-muted-foreground">
          Your free registration is confirmed. Keep your registration ID handy for check-in.
        </p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-background">
        <div className="flex flex-col gap-3 p-5">
          <p className="font-display text-lg font-semibold">{details.eventTitle}</p>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
            {details.eventWhen}
          </p>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            {details.eventWhere}
          </p>
        </div>
        <div className="ticket-perforation flex h-0 items-center px-5" aria-hidden="true">
          <span className="w-full border-t-2 border-dashed border-border" />
        </div>
        <dl className="grid gap-4 p-5 sm:grid-cols-2">
          <div className="flex flex-col gap-1 sm:col-span-2">
            <dt className="text-xs tracking-wider text-muted-foreground uppercase">Registration ID</dt>
            <dd className="font-mono text-sm break-all">{details.registrationId}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs tracking-wider text-muted-foreground uppercase">Attendee</dt>
            <dd className="text-sm">{details.email}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs tracking-wider text-muted-foreground uppercase">Registered</dt>
            <dd className="text-sm">{details.registeredAt ? formatDateTime(details.registeredAt) : 'Just now'}</dd>
          </div>
        </dl>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Link
          href={`/events/${details.eventId}`}
          className="flex h-11 flex-1 items-center justify-center rounded-full border border-border px-5 font-semibold hover:bg-secondary"
        >
          View event
        </Link>
        <Link
          href="/my-registrations"
          className="flex h-11 flex-1 items-center justify-center rounded-full bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/85"
        >
          My Registrations
        </Link>
      </div>
    </div>
  )
}
