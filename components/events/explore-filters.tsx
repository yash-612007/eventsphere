'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import { Loader2, Search, X } from 'lucide-react'
import { CATEGORIES, CITIES, DATE_FILTERS, SORT_OPTIONS } from '@/lib/constants'
import { cn } from '@/lib/utils'

export function ExploreFilters() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()
  const [q, setQ] = useState(searchParams.get('q') ?? '')
  const firstRender = useRef(true)

  const category = searchParams.get('category') ?? ''
  const city = searchParams.get('city') ?? ''
  const date = searchParams.get('date') ?? ''
  const sort = searchParams.get('sort') ?? 'upcoming'

  function update(changes: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(changes)) {
      if (value && !(key === 'sort' && value === 'upcoming')) params.set(key, value)
      else params.delete(key)
    }
    const qs = params.toString()
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }))
  }

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    const id = window.setTimeout(() => update({ q: q.trim() }), 350)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-run when the typed query changes
  }, [q])

  const hasFilters = Boolean(searchParams.get('q') || category || city || date || sort !== 'upcoming')

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-col gap-3 md:flex-row">
        <label className="flex h-11 flex-1 items-center gap-2 rounded-xl border border-input bg-background px-3 focus-within:ring-3 focus-within:ring-ring/50">
          {isPending ? (
            <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden="true" />
          ) : (
            <Search className="size-4 text-muted-foreground" aria-hidden="true" />
          )}
          <span className="sr-only">Search events</span>
          <input
            type="search"
            value={q}
            maxLength={80}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by title, venue or organizer"
            className="h-full w-full bg-transparent text-base focus:outline-none"
          />
        </label>
        <div className="grid grid-cols-3 gap-3 md:flex">
          <FilterSelect label="City" value={city} onChange={(v) => update({ city: v })}>
            <option value="">All cities</option>
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Date" value={date} onChange={(v) => update({ date: v })}>
            <option value="">Any date</option>
            {DATE_FILTERS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Sort" value={sort} onChange={(v) => update({ sort: v })}>
            {SORT_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </FilterSelect>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none" role="group" aria-label="Category">
        <CategoryChip active={!category} onClick={() => update({ category: '' })}>
          All
        </CategoryChip>
        {CATEGORIES.map((c) => (
          <CategoryChip key={c} active={category.toLowerCase() === c.toLowerCase()} onClick={() => update({ category: c })}>
            {c}
          </CategoryChip>
        ))}
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setQ('')
              startTransition(() => router.replace(pathname, { scroll: false }))
            }}
            className="ml-auto flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
            Clear
          </button>
        )}
      </div>
    </div>
  )
}

function FilterSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  children: React.ReactNode
}) {
  return (
    <label className="flex flex-col">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm focus:ring-3 focus:ring-ring/50 focus:outline-none md:w-40 [&>option]:bg-card"
      >
        {children}
      </select>
    </label>
  )
}

function CategoryChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border text-muted-foreground hover:border-primary/50 hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}
