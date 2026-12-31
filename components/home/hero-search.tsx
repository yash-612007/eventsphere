'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { MapPin, Search } from 'lucide-react'
import { CITIES } from '@/lib/constants'

export function HeroSearch() {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [city, setCity] = useState('')

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const params = new URLSearchParams()
    if (q.trim()) params.set('q', q.trim())
    if (city) params.set('city', city)
    const qs = params.toString()
    router.push(qs ? `/events?${qs}` : '/events')
  }

  return (
    <form
      role="search"
      onSubmit={onSubmit}
      className="flex w-full max-w-2xl flex-col gap-2 rounded-2xl border border-border bg-card/90 p-2 shadow-2xl shadow-primary/10 backdrop-blur md:flex-row md:items-center md:rounded-full"
    >
      <label className="flex flex-1 items-center gap-2 px-3">
        <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">Search events</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={80}
          placeholder="Search concerts, hackathons, comedy…"
          className="h-11 w-full bg-transparent text-base placeholder:text-muted-foreground focus:outline-none"
        />
      </label>
      <label className="flex items-center gap-2 border-border px-3 md:border-l">
        <MapPin className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">City</span>
        <select
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="h-11 w-full bg-transparent text-base focus:outline-none md:w-36 [&>option]:bg-card"
        >
          <option value="">All cities</option>
          {CITIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        className="h-11 rounded-full bg-primary px-6 font-semibold text-primary-foreground transition-colors hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none"
      >
        Search
      </button>
    </form>
  )
}
