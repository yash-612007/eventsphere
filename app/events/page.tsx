import type { Metadata } from 'next'
import { Suspense } from 'react'
import { SearchX } from 'lucide-react'
import Link from 'next/link'
import { ExploreFilters } from '@/components/events/explore-filters'
import { EventGrid, EventGridSkeleton } from '@/components/events/event-grid'
import { DatabaseError } from '@/components/site/database-error'
import { DatabaseUnavailableError, getEvents, type EventFilters } from '@/lib/events'
import { CATEGORIES, CITIES, isDateFilter, isSortOption } from '@/lib/constants'

export const metadata: Metadata = {
  title: 'Explore events',
  description: 'Search and filter upcoming events by category, city and date across Hyderabad, Bengaluru and Mumbai.',
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

function parseFilters(params: Record<string, string | string[] | undefined>): EventFilters {
  const category = first(params.category)
  const city = first(params.city)
  const date = first(params.date)
  const sort = first(params.sort)
  const q = first(params.q)?.trim().slice(0, 80)
  return {
    q: q || undefined,
    category: CATEGORIES.find((c) => c.toLowerCase() === category?.toLowerCase()),
    city: CITIES.find((c) => c.toLowerCase() === city?.toLowerCase()),
    date: isDateFilter(date) ? date : undefined,
    sort: isSortOption(sort) ? sort : 'upcoming',
  }
}

export default async function ExplorePage({ searchParams }: { searchParams: SearchParams }) {
  const filters = parseFilters(await searchParams)
  const key = JSON.stringify(filters)

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 pt-12 md:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">Explore events</h1>
        <p className="max-w-2xl leading-relaxed text-muted-foreground">
          Search across every upcoming event and narrow it down by category, city or date.
        </p>
      </header>

      <Suspense fallback={<div className="h-32 rounded-2xl border border-border bg-card" />}>
        <ExploreFilters />
      </Suspense>

      <Suspense key={key} fallback={<EventGridSkeleton />}>
        <Results filters={filters} />
      </Suspense>
    </div>
  )
}

async function Results({ filters }: { filters: EventFilters }) {
  let events
  try {
    events = await getEvents(filters)
  } catch (error) {
    if (error instanceof DatabaseUnavailableError) return <DatabaseError message={error.message} code={error.code} />
    throw error
  }

  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-border px-6 py-16 text-center">
        <SearchX className="size-10 text-muted-foreground" aria-hidden="true" />
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-xl font-semibold">No events match your filters</h2>
          <p className="text-muted-foreground">Try a different search term, city or date range.</p>
        </div>
        <Link href="/events" className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/85">
          Clear all filters
        </Link>
      </div>
    )
  }

  return (
    <section aria-label="Results" className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {events.length} {events.length === 1 ? 'event' : 'events'} found
      </p>
      <EventGrid events={events} priorityCount={3} />
    </section>
  )
}
