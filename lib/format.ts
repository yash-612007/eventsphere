import { TIME_ZONE } from './constants'

const IST_OFFSET_MS = 330 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

const dateFmt = new Intl.DateTimeFormat('en-IN', {
  timeZone: TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const shortDateFmt = new Intl.DateTimeFormat('en-IN', {
  timeZone: TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

const timeFmt = new Intl.DateTimeFormat('en-IN', {
  timeZone: TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

const dayFmt = new Intl.DateTimeFormat('en-IN', { timeZone: TIME_ZONE, day: '2-digit' })
const monthFmt = new Intl.DateTimeFormat('en-IN', { timeZone: TIME_ZONE, month: 'short' })

export function formatDate(iso: string) {
  return dateFmt.format(new Date(iso))
}

export function formatShortDate(iso: string) {
  return shortDateFmt.format(new Date(iso))
}

export function formatTime(iso: string) {
  return timeFmt.format(new Date(iso)).toUpperCase()
}

export function formatDateTime(iso: string) {
  return `${formatDate(iso)}, ${formatTime(iso)} IST`
}

export function formatDayMonth(iso: string) {
  const d = new Date(iso)
  return { day: dayFmt.format(d), month: monthFmt.format(d).toUpperCase() }
}

export function formatDuration(startIso: string, endIso: string) {
  const minutes = Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000)
  if (!Number.isFinite(minutes) || minutes <= 0) return null
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const mins = minutes % 60
  const parts: string[] = []
  if (days) parts.push(`${days} day${days > 1 ? 's' : ''}`)
  if (hours) parts.push(`${hours} hr${hours > 1 ? 's' : ''}`)
  if (mins) parts.push(`${mins} min`)
  return parts.join(' ')
}

export function formatPrice(price: number | string | null) {
  const value = Number(price ?? 0)
  if (!Number.isFinite(value) || value <= 0) return 'Free'
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value)
}

/** Start of the Asia/Kolkata calendar day containing `date`, as a UTC instant. */
export function istDayStart(date: Date) {
  const shifted = date.getTime() + IST_OFFSET_MS
  return new Date(shifted - (shifted % DAY_MS) - IST_OFFSET_MS)
}

export function istWeekday(date: Date) {
  return new Date(date.getTime() + IST_OFFSET_MS).getUTCDay()
}

export function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * DAY_MS)
}
