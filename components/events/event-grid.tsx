import { EventCard } from './event-card'
import { Skeleton } from '@/components/ui/skeleton'
import type { CardEvent } from '@/lib/constants'

export function EventGrid({ events, priorityCount = 0 }: { events: CardEvent[]; priorityCount?: number }) {
  return (
    <ul className="grid min-w-0 grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {events.map((event, i) => (
        <li key={event.id} className="min-w-0">
          <EventCard event={event} priority={i < priorityCount} />
        </li>
      ))}
    </ul>
  )
}

export function EventGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card">
          <Skeleton className="aspect-[16/10] rounded-none" />
          <div className="flex gap-4 p-4">
            <Skeleton className="h-16 w-14 rounded-xl" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-4/5" />
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
