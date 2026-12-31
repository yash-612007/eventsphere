import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

interface SectionHeaderProps {
  id: string
  title: string
  description?: string
  href?: string
  linkLabel?: string
}

export function SectionHeader({ id, title, description, href, linkLabel = 'View all' }: SectionHeaderProps) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="flex flex-col gap-2">
        <h2 id={id} className="font-display text-2xl font-bold tracking-tight text-balance md:text-3xl">
          {title}
        </h2>
        {description && <p className="max-w-2xl leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {href && (
        <Link
          href={href}
          className="group inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-primary hover:text-foreground"
        >
          {linkLabel}
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  )
}
