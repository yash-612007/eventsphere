import { DatabaseZap } from 'lucide-react'

export function DatabaseError({ message, code }: { message: string; code?: string }) {
  return (
    <div
      role="alert"
      className="mx-auto flex max-w-xl flex-col items-center gap-4 rounded-2xl border border-destructive/30 bg-destructive/5 px-6 py-12 text-center"
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-destructive/15 text-destructive">
        <DatabaseZap className="size-6" aria-hidden="true" />
      </span>
      <div className="flex flex-col gap-2">
        <h2 className="font-display text-xl font-semibold">Events are unavailable right now</h2>
        <p className="text-pretty leading-relaxed text-muted-foreground">{message}</p>
        {code && <p className="font-mono text-xs text-muted-foreground">Error code: {code}</p>}
      </div>
    </div>
  )
}
