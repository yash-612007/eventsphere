import type { Metadata } from 'next'
import { Suspense } from 'react'
import { SearchX } from 'lucide-react'
import Link from 'next/link'
import { ExploreFilters } from '@/components/events/explore-filters'
import { EventGrid, EventGridSkeleton } from '@/components/events/event-grid'
import { DatabaseError } from '@/components/site/database-error'
import { DatabaseUnavailableError, searchEvents } from '@/lib/events'
import { filterValues, parseSearch, searchUrl, type SearchFilters, type Params } from '@/lib/search'

export const metadata: Metadata = {
  title: 'Explore events',
  description: 'Find events by name, speaker, location, date and price.',
}

type SearchParams = Promise<Params>

export default async function ExplorePage({ searchParams }: { searchParams: SearchParams }) {
  const filters = parseSearch(await searchParams)
  const key = JSON.stringify(filters)

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 pt-12 md:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">Explore events</h1>
        <p className="max-w-2xl leading-relaxed text-muted-foreground">
          Find events by name or speaker and narrow your search by date, city and price.
        </p>
      </header>

      <Suspense fallback={<div className="h-32 rounded-2xl border border-border bg-card" />}>
        <ExploreFilters initial={filterValues(filters)} />
      </Suspense>

      <Suspense key={key} fallback={<EventGridSkeleton />}>
        <Results filters={filters} />
      </Suspense>
    </div>
  )
}

async function Results({ filters }: { filters: SearchFilters }) {
  if (filters.from && filters.to && filters.from > filters.to) return <p role="alert">Choose an end date on or after the start date.</p>
  let result
  try {
    result = await searchEvents(filters)
  } catch (error) {
    if (error instanceof DatabaseUnavailableError) return <DatabaseError message={error.message} code={error.code} />
    throw error
  }

  const { events, total, size, page } = result
  const pages = Math.ceil(total/size)
  const url = (p:number) => searchUrl(filterValues(filters),p)
  const numbers = [...new Set([1, page-1, page, page+1, pages])].filter(n=>n>=1 && n<=pages)
  const link = 'rounded-xl border border-border px-3 py-2 text-sm font-medium hover:border-primary'
  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-border px-6 py-16 text-center">
        <SearchX className="size-10 text-muted-foreground" aria-hidden="true" />
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-xl font-semibold">0 events match your filters</h2>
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
        {total.toLocaleString('en-IN')} {total === 1 ? 'event' : 'events'} found · Page {page} of {pages}
      </p>
      <EventGrid events={events} priorityCount={3} />
      {pages>1 && <nav aria-label="Event pages" className="mt-5 flex flex-wrap items-center justify-center gap-2">
        {page>1 && <Link className={link} href={url(page-1)}>Previous</Link>}
        {numbers.map((n,i)=><span key={n} className="flex items-center gap-2">
          {n-numbers[i-1]>1 && <span aria-hidden>…</span>}
          <Link className={link+(page===n?' bg-primary text-primary-foreground':'')} aria-current={page===n?'page':undefined} href={url(n)}>{n}</Link>
        </span>)}
        {page<pages && <Link className={link} href={url(page+1)}>Next</Link>}
      </nav>}
    </section>
  )
}
