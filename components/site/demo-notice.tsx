import { Info } from 'lucide-react'

export function DemoNotice() {
  return (
    <div className="border-b border-border bg-secondary/60">
      <p className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-4 py-2 text-center text-xs text-muted-foreground">
        <Info className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
        Demo site: all events are fictional demonstration listings.
      </p>
    </div>
  )
}
