import Link from 'next/link'
import { ArrowRight, Flame } from 'lucide-react'
import { FeaturedCarousel } from '@/components/home/featured-carousel'
import { HeroSearch } from '@/components/home/hero-search'
import { CategoryGrid } from '@/components/home/category-grid'
import { EventGrid } from '@/components/events/event-grid'
import { SectionHeader } from '@/components/site/section-header'
import { DatabaseError } from '@/components/site/database-error'
import { DatabaseUnavailableError, getConfirmedCounts, getEvents } from '@/lib/events'
import type { EventRecord } from '@/lib/constants'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  let events: EventRecord[] = []
  let dbError: DatabaseUnavailableError | null = null
  try {
    events = await getEvents()
  } catch (error) {
    if (error instanceof DatabaseUnavailableError) dbError = error
    else throw error
  }

  const featured = events.filter((e) => e.is_featured).slice(0, 5)
  const carouselEvents = featured.length > 0 ? featured : events.slice(0, 4)
  const upcoming = events.slice(0, 6)

  const counts = dbError ? null : await getConfirmedCounts(events.map((e) => e.id))
  const trending =
    counts && [...counts.values()].some((n) => n > 0)
      ? [...events]
          .filter((e) => (counts.get(e.id) ?? 0) > 0)
          .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))
          .slice(0, 3)
      : []

  const categoryCounts = new Map<string, number>()
  for (const e of events) {
    const key = e.category.toLowerCase()
    categoryCounts.set(key, (categoryCounts.get(key) ?? 0) + 1)
  }

  return (
    <>
      <section aria-labelledby="hero-heading" className="relative overflow-hidden">
        <div className="hero-grid absolute inset-0 opacity-60" aria-hidden="true" />
        <div className="relative mx-auto flex max-w-7xl flex-col items-center gap-8 px-4 pt-16 pb-12 text-center md:px-6 md:pt-24">
          <span className="flex items-center gap-2 rounded-full border border-border bg-card/80 px-4 py-1.5 text-xs font-medium text-muted-foreground">
            <span className="size-2 rounded-full bg-accent" aria-hidden="true" />
            Hyderabad · Bengaluru · Mumbai
          </span>
          <h1
            id="hero-heading"
            className="max-w-4xl font-display text-5xl leading-[1.05] font-bold tracking-tight text-balance md:text-7xl"
          >
            Discover. Register. <span className="text-primary">Experience.</span>
          </h1>
          <p className="max-w-2xl text-lg leading-relaxed text-pretty text-muted-foreground">
            Tech talks, live music, comedy nights, workshops and more. Find what&apos;s on near you and save your seat for
            free in under a minute.
          </p>
          <HeroSearch />
        </div>
      </section>

      <div className="mx-auto flex max-w-7xl flex-col gap-20 px-4 md:px-6">
        {dbError ? (
          <DatabaseError message={dbError.message} code={dbError.code} />
        ) : events.length === 0 ? (
          <EmptyUpcoming />
        ) : (
          <>
            <FeaturedCarousel events={carouselEvents} />

            <section aria-labelledby="upcoming-heading" className="flex flex-col gap-8">
              <SectionHeader
                id="upcoming-heading"
                title="Upcoming events"
                description="The next things happening across our cities, soonest first."
                href="/events"
              />
              <EventGrid events={upcoming} />
            </section>

            {trending.length > 0 && (
              <section aria-labelledby="trending-heading" className="flex flex-col gap-8">
                <SectionHeader
                  id="trending-heading"
                  title="Trending now"
                  description="Events filling up fastest this week."
                  href="/events"
                  linkLabel="Explore more"
                />
                <ol className="grid gap-4 md:grid-cols-3">
                  {trending.map((event, i) => (
                    <li key={event.id}>
                      <Link
                        href={`/events/${event.id}`}
                        className="group flex h-full items-center gap-4 rounded-2xl border border-border bg-card p-5 transition-colors hover:border-accent/60"
                      >
                        <span className="font-display text-5xl font-bold text-accent/80" aria-hidden="true">
                          {i + 1}
                        </span>
                        <span className="flex min-w-0 flex-col gap-1">
                          <span className="font-display font-semibold text-balance group-hover:text-primary">
                            {event.title}
                          </span>
                          <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                            <Flame className="size-3.5 text-accent" aria-hidden="true" />
                            {event.category} · {event.city}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </>
        )}

        <section aria-labelledby="categories-heading" className="flex flex-col gap-8">
          <SectionHeader
            id="categories-heading"
            title="Browse by category"
            description="Pick a vibe and see everything that's coming up."
            href="/categories"
            linkLabel="All categories"
          />
          <CategoryGrid counts={dbError ? undefined : categoryCounts} />
        </section>

        <section
          aria-labelledby="cta-heading"
          className="flex flex-col items-start gap-6 rounded-3xl border border-primary/30 bg-primary/10 p-8 md:flex-row md:items-center md:justify-between md:p-12"
        >
          <div className="flex flex-col gap-2">
            <h2 id="cta-heading" className="font-display text-2xl font-bold text-balance md:text-3xl">
              Every registration is free.
            </h2>
            <p className="max-w-xl leading-relaxed text-muted-foreground">
              No accounts, no fees. Just pick an event, tell us who you are, and get your registration ID instantly.
            </p>
          </div>
          <Link
            href="/events"
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground hover:bg-primary/85"
          >
            Explore all events
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </section>
      </div>
    </>
  )
}

function EmptyUpcoming() {
  return (
    <div className="rounded-2xl border border-dashed border-border px-6 py-16 text-center">
      <h2 className="font-display text-xl font-semibold">No upcoming events yet</h2>
      <p className="mt-2 text-muted-foreground">New events are added regularly. Check back soon.</p>
    </div>
  )
}
