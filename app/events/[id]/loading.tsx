import { Skeleton } from '@/components/ui/skeleton'

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading event">
      <Skeleton className="h-72 rounded-none md:h-[26rem]" />
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 pt-8 md:px-6">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-12 w-3/4" />
        <Skeleton className="h-5 w-1/2" />
      </div>
    </div>
  )
}
