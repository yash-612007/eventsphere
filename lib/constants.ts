export const CATEGORIES = [
  'Technology',
  'Music',
  'Sports',
  'Workshops',
  'Comedy',
  'Cultural',
  'Business',
] as const

export const CITIES = ['Hyderabad', 'Bengaluru', 'Mumbai'] as const

export const DATE_FILTERS = [
  { value: 'today', label: 'Today' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'weekend', label: 'This weekend' },
  { value: 'week', label: 'Next 7 days' },
  { value: 'month', label: 'Next 30 days' },
] as const

export const SORT_OPTIONS = [
  { value: 'upcoming', label: 'Upcoming first' },
  { value: 'latest', label: 'Recently added' },
] as const

export type Category = (typeof CATEGORIES)[number]
export type City = (typeof CITIES)[number]
export type DateFilter = (typeof DATE_FILTERS)[number]['value']
export type SortOption = (typeof SORT_OPTIONS)[number]['value']

export const TIME_ZONE = 'Asia/Kolkata'

export interface EventRecord {
  id: string
  title: string
  category: string
  description: string
  image_url: string | null
  start_time: string
  end_time: string
  venue: string
  city: string
  organizer: string
  price: number | string | null
  capacity: number | null
  registration_deadline: string | null
  highlights: string[] | null
  is_featured: boolean | null
  created_at: string
}

export function isCategory(value: string | undefined): value is Category {
  return !!value && (CATEGORIES as readonly string[]).includes(value)
}

export function isCity(value: string | undefined): value is City {
  return !!value && (CITIES as readonly string[]).includes(value)
}

export function isDateFilter(value: string | undefined): value is DateFilter {
  return !!value && DATE_FILTERS.some((d) => d.value === value)
}

export function isSortOption(value: string | undefined): value is SortOption {
  return !!value && SORT_OPTIONS.some((s) => s.value === value)
}
