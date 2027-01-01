import { CATEGORIES, CITIES, isDateFilter, isSortOption } from './constants'
import { addDays, istDayStart, istWeekday } from './format'

export const statuses = ['all','upcoming','ongoing','finished']
export type Params = Record<string,string | string[] | undefined>

function validDate(value: string) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return ''
  const date = new Date(value)
  return Number.isFinite(+date) && date.toISOString().slice(0,10) === value ? value : ''
}

export function parseSearch(params: Params, now = new Date()) {
  const read = (key:string) => {
    const v = params[key]
    return (Array.isArray(v) ? v[0] : v)?.trim().slice(0,80) ?? ''
  }
  const option = (key:string, choices:readonly string[]) =>
    choices.find(v => v.toLowerCase() === read(key).toLowerCase()) ?? ''
  const sort = read('sort')
  const rawPage = read('page')
  const page = /^[1-9]\d{0,5}$/.test(rawPage) ? Number(rawPage) : 1
  const date = read('date')
  const preset = isDateFilter(date) ? date : ''
  let from = validDate(read('from'))
  let to = validDate(read('to'))
  if (preset) {
    const weekday = istWeekday(now)
    const offset = preset === 'tomorrow' ? 1 : preset === 'weekend' ? (weekday === 0 ? -1 : 6-weekday) : 0
    const length = preset === 'weekend' ? 2 : preset === 'week' ? 7 : preset === 'month' ? 30 : 1
    const day = (n:number) => addDays(new Date(+istDayStart(now) + 330*60000),n).toISOString().slice(0,10)
    from = day(offset)
    to = day(offset + length - 1)
  } else if (validDate(date)) {
    from = to = date
  }
  return {
    q: read('q'), speaker: read('speaker'), status: option('status',statuses) || 'all',
    city: option('city',CITIES), category: option('category',CATEGORIES),
    price: option('price',['free','paid']), sort: isSortOption(sort) ? sort : 'earliest',
    date: preset || validDate(date), from, to, page,
  }
}
export type SearchFilters = ReturnType<typeof parseSearch>

export function reversedDates({from,to}:SearchFilters) {
  return Boolean(from && to && from > to)
}

export function filterValues(filters: SearchFilters) {
  const { q,speaker,status,city,category,price,sort,date,from,to } = filters
  return { q,speaker,status:status==='all'?'':status,city,category,price,
    sort:sort==='earliest'?'':sort,date,from:date?'':from,to:date?'':to }
}
export type FilterValues = ReturnType<typeof filterValues>

export function searchUrl(values: FilterValues, page=1) {
  const params = new URLSearchParams()
  for (const [key,value] of Object.entries(values)) if (value.trim()) params.set(key,value.trim())
  if (page>1) params.set('page',String(page))
  return params.size ? '/events?'+params.toString() : '/events'
}
