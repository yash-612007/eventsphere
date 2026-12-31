import Link from 'next/link'
import { cn } from '@/lib/utils'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn('size-8', className)}>
      <circle cx="16" cy="16" r="10" className="fill-primary" />
      <ellipse
        cx="16"
        cy="16"
        rx="15"
        ry="5.5"
        transform="rotate(-24 16 16)"
        className="fill-none stroke-accent"
        strokeWidth="2.25"
      />
      <circle cx="12.5" cy="12.5" r="2.5" className="fill-primary-foreground/80" />
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn('flex items-center gap-2 rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none', className)}
      aria-label="EventSphere home"
    >
      <LogoMark />
      <span className="font-display text-xl font-bold tracking-tight">
        Event<span className="text-primary">Sphere</span>
      </span>
    </Link>
  )
}
