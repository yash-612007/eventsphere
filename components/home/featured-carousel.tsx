'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, MapPin, Pause, Play } from 'lucide-react'
import { EventImage } from '@/components/events/event-image'
import type { EventRecord } from '@/lib/constants'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'

const INTERVAL_MS = 6000
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)')
function subscribeMotion(update: () => void) {
  const media = reducedMotion()
  media.addEventListener('change', update)
  return () => media.removeEventListener('change', update)
}

export function FeaturedCarousel({ events }: { events: EventRecord[] }) {
  const [index, setIndex] = useState(0)
  const reduced = useSyncExternalStore(subscribeMotion, () => reducedMotion().matches, () => true)
  const [override, setOverride] = useState<boolean>()
  const playing = override ?? !reduced
  const [hovered, setHovered] = useState(false)
  const count = events.length

  const go = useCallback((next: number) => setIndex(((next % count) + count) % count), [count])

  useEffect(() => {
    if (!playing || hovered || count < 2) return
    const id = window.setInterval(() => setIndex((i) => (i + 1) % count), INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [playing, hovered, count])

  if (count === 0) return null

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured events"
      className="relative overflow-hidden rounded-3xl border border-border"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setHovered(true)}
      onBlurCapture={() => setHovered(false)}
    >
      <div className="relative w-full min-h-[30rem] sm:aspect-[16/9] sm:min-h-[26rem] lg:aspect-[21/9]">
        {events.map((event, i) => (
          <div
            key={event.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            aria-hidden={i !== index}
            inert={i !== index}
            className={cn(
              'absolute inset-0 transition-opacity duration-700',
              i === index ? 'opacity-100' : 'pointer-events-none opacity-0',
            )}
          >
            <EventImage src={event.image_url} category={event.category} alt="" priority={i === 0} />
            <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex flex-col gap-4 p-6 pb-16 md:max-w-3xl md:p-10 md:pb-16">
              <span className="w-fit rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
                Featured · {event.category}
              </span>
              <h3 className="line-clamp-4 font-display text-2xl leading-tight font-bold break-words text-balance sm:text-3xl lg:text-5xl">{event.title}</h3>
              <div className="flex flex-col gap-1 text-sm text-foreground/85 md:flex-row md:gap-4">
                <span>{formatDateTime(event.start_time)}</span>
                <span className="flex items-center gap-1">
                  <MapPin className="size-4" aria-hidden="true" />
                  {event.venue}, {event.city}
                </span>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href={`/events/${event.id}/register`}
                  className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/85"
                >
                  Register
                </Link>
                <Link
                  href={`/events/${event.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-foreground/25 bg-background/40 px-5 py-2.5 text-sm font-semibold backdrop-blur hover:bg-background/70"
                >
                  View details
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        ))}
      </div>

      {count > 1 && (
        <div className="absolute right-4 bottom-4 left-4 flex items-center justify-between gap-4 md:left-10">
          <div className="flex items-center gap-2">
            {events.map((event, i) => (
              <button
                key={event.id}
                type="button"
                onClick={() => go(i)}
                aria-label={`Show slide ${i + 1}: ${event.title}`}
                aria-current={i === index}
                className={cn(
                  'h-2 rounded-full transition-all',
                  i === index ? 'w-8 bg-primary' : 'w-2 bg-foreground/40 hover:bg-foreground/70',
                )}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <CarouselButton label={playing ? 'Pause slideshow' : 'Play slideshow'} onClick={() => setOverride(!playing)}>
              {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
            </CarouselButton>
            <CarouselButton label="Previous slide" onClick={() => go(index - 1)}>
              <ChevronLeft className="size-5" />
            </CarouselButton>
            <CarouselButton label="Next slide" onClick={() => go(index + 1)}>
              <ChevronRight className="size-5" />
            </CarouselButton>
          </div>
        </div>
      )}
    </section>
  )
}

function CarouselButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex size-10 items-center justify-center rounded-full border border-foreground/20 bg-background/60 backdrop-blur hover:bg-background/90 focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none"
    >
      {children}
    </button>
  )
}
