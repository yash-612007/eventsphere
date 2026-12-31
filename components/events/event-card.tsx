import Link from 'next/link'
import { Clock, MapPin } from 'lucide-react'
import { EventImage } from './event-image'
import { eventStatus, type CardEvent } from '@/lib/constants'
import { formatDayMonth, formatPrice, formatShortDate, formatTime } from '@/lib/format'

export function EventCard({ event, priority }: { event: CardEvent; priority?: boolean }) {
  const { day, month } = formatDayMonth(event.start_time)
  const price = formatPrice(event.price)

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-2xl hover:shadow-primary/10">
      <div className="relative aspect-[16/10] overflow-hidden">
        <EventImage
          src={event.image_url}
          category={event.category}
          alt=""
          priority={priority}
          className="transition-transform duration-500 group-hover:scale-105"
        />
        <span className="absolute top-3 left-3 rounded-full bg-background/80 px-3 py-1 text-xs font-medium backdrop-blur">
          {event.category}
        </span>
        <span className="absolute top-3 right-3 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
          {price}
        </span>
      </div>

      <div className="ticket-perforation flex h-0 items-center px-4" aria-hidden="true">
        <span className="w-full border-t-2 border-dashed border-border" />
      </div>

      <div className="flex flex-1 gap-4 p-4">
        <div
          className="flex w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-secondary py-2"
          aria-hidden="true"
        >
          <span className="text-[10px] font-semibold tracking-widest text-primary">{month}</span>
          <span className="font-display text-2xl leading-none font-bold">{day}</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h3 className="font-display text-lg leading-snug font-semibold break-words text-balance">
            <Link
              href={`/events/${event.id}`}
              className="after:absolute after:inset-0 focus-visible:outline-none after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/60"
            >
              {event.title}
            </Link>
          </h3>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock className="size-3.5 shrink-0" aria-hidden="true" />
            <span>
              <span className="sr-only">Starts </span>
              {formatShortDate(event.start_time)}, {formatTime(event.start_time)} · {eventStatus(event)}
            </span>
          </p>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {event.venue}, {event.city}
            </span>
          </p>
        </div>
      </div>
    </article>
  )
}
