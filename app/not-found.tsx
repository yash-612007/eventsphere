import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 pt-24 text-center">
      <p className="font-display text-7xl font-bold text-primary">404</p>
      <h1 className="font-display text-2xl font-semibold">We couldn&apos;t find that page</h1>
      <p className="leading-relaxed text-muted-foreground">
        The event may have been removed, or the link might be mistyped.
      </p>
      <Link href="/events" className="rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground hover:bg-primary/85">
        Browse events
      </Link>
    </div>
  )
}
