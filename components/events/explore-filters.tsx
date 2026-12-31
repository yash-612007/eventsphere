'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import { Loader2, Search, Mic2, X } from 'lucide-react'
import { CATEGORIES, CITIES, DATE_FILTERS, SORT_OPTIONS, isDateFilter } from '@/lib/constants'
import { searchUrl, statuses, type FilterValues } from '@/lib/search'
import { cn } from '@/lib/utils'

const control = 'h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-sm focus:ring-2 focus:ring-ring [color-scheme:dark]'
const empty: FilterValues = { q:'',speaker:'',status:'',category:'',city:'',date:'',from:'',to:'',price:'',sort:'' }
const dateMode = (v:FilterValues) => isDateFilter(v.date) ? v.date : v.date ? 'one' : v.from || v.to ? 'range' : ''

export function ExploreFilters({ initial }: { initial:FilterValues }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [values,setValues] = useState(initial)
  const [mode,setMode] = useState(dateMode(initial))
  const timer = useRef<number | undefined>(undefined)
  const sent = useRef(new Set<string>())
  const source = searchUrl(initial)
  useEffect(() => {
    // A slow search response must not overwrite newer text still being typed.
    if (!sent.current.delete(source)) {
      clearTimeout(timer.current)
      setValues(initial)
      setMode(dateMode(initial))
    }
    sent.current.clear()
  }, [source, initial])
  useEffect(() => () => clearTimeout(timer.current), [])

  function change(patch:Partial<FilterValues>, delay=0) {
    clearTimeout(timer.current)
    const next = {...values,...patch}
    setValues(next)
    const send = () => {
      const url = searchUrl(next)
      sent.current.add(url)
      start(() => router.push(url,{scroll:false}))
    }
    if (delay) timer.current = window.setTimeout(send,delay)
    else send()
  }

  const active = Object.entries(values).filter(([,value])=>value)
  const dateLabel = DATE_FILTERS.find(d=>d.value===values.date)?.label
  return (
    <section aria-label="Search and filters" aria-busy={pending} className="grid gap-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        {(['q','speaker'] as const).map(key=>{
          const label = key==='q'?'Search by event name':'Search by speaker name'
          const Icon = key==='q'?Search:Mic2
          return <label key={key} className="flex h-12 items-center gap-3 rounded-xl border border-input bg-background px-4 focus-within:ring-2 focus-within:ring-ring">
            <Icon aria-hidden className="size-4 shrink-0 text-primary"/>
            <input type="search" maxLength={80} className="min-w-0 flex-1 bg-transparent outline-none"
              placeholder={label} aria-label={label} value={values[key]}
              onChange={e=>change({[key]:e.target.value},350)}
              onKeyDown={e=>{if(e.key==='Enter') change({})}}/>
          </label>
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Event status">
        {statuses.map(value=><CategoryChip key={value} active={(values.status||'all')===value}
          onClick={()=>change({status:value==='all'?'':value})}>{value==='all'?'All events':value[0].toUpperCase()+value.slice(1)}</CategoryChip>)}
        {pending && <Loader2 role="status" aria-label="Updating events" className="size-4 animate-spin"/>}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <FilterSelect label="Category" value={values.category} onChange={category=>change({category})}>
          <option value="">All categories</option>{CATEGORIES.map(c=><option key={c}>{c}</option>)}
        </FilterSelect>
        <FilterSelect label="City" value={values.city} onChange={city=>change({city})}>
          <option value="">All cities</option>{CITIES.map(c=><option key={c}>{c}</option>)}
        </FilterSelect>
        <FilterSelect label="Date · IST" value={mode} onChange={value=>{
          setMode(value)
          change({date:isDateFilter(value)?value:'',from:'',to:''})
        }}>
          <option value="">Any date</option><option value="one">Specific date</option><option value="range">Date range</option>
          {DATE_FILTERS.map(d=><option key={d.value} value={d.value}>{d.label}</option>)}
        </FilterSelect>
        <FilterSelect label="Price" value={values.price} onChange={price=>change({price})}>
          <option value="">Any price</option><option value="free">Free</option><option value="paid">Paid</option>
        </FilterSelect>
        <FilterSelect label="Sort by" value={values.sort||'earliest'} onChange={sort=>change({sort:sort==='earliest'?'':sort})}>
          {SORT_OPTIONS.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}
        </FilterSelect>
      </div>
      {(mode==='one'||mode==='range') && <div className="grid gap-3 sm:grid-cols-2">
        {(mode==='one'?['date'] as const:['from','to'] as const).map(key=>
          <label key={key} className="grid gap-1 text-sm">{key==='date'?'Event date':key==='from'?'From':'Through'} (IST)
            <input type="date" className={control} value={values[key]} onChange={e=>change({[key]:e.target.value})}/>
          </label>)}
      </div>}
      {(active.length>0||mode) && <div className="flex flex-wrap items-center gap-2">
        {active.map(([key,value])=><button key={key} className="flex max-w-full items-center gap-2 rounded-full bg-secondary px-3 py-1 text-xs"
          onClick={()=>{if(key==='date')setMode(''); change({[key]:''})}}>
          <span className="truncate">{key==='q'?'Event':key} · {key==='sort'?SORT_OPTIONS.find(o=>o.value===value)?.label:key==='date'?dateLabel||value:value}</span>
          <X className="size-3 shrink-0" aria-label="Remove"/>
        </button>)}
        <button className="ml-auto text-sm font-medium text-primary hover:underline" onClick={()=>{setMode('');change(empty)}}>Clear all filters</button>
      </div>}
    </section>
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
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={control}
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
