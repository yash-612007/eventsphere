const CATEGORY_IMAGES: Record<string, string> = {
  technology: '/images/categories/technology.png',
  music: '/images/categories/music.png',
  sports: '/images/categories/sports.png',
  workshops: '/images/categories/workshops.png',
  workshop: '/images/categories/workshops.png',
  comedy: '/images/categories/comedy.png',
  cultural: '/images/categories/cultural.png',
  culture: '/images/categories/cultural.png',
  business: '/images/categories/business.png',
}

const DEFAULT_IMAGE = '/images/categories/music.png'

export function categoryFallbackImage(category: string | null | undefined) {
  return CATEGORY_IMAGES[(category ?? '').trim().toLowerCase()] ?? DEFAULT_IMAGE
}

export function safeImageUrl(url: string | null | undefined): string | null {
  if (!url) return null
  const trimmed = url.trim()
  if (/^\/images\/[\w./-]+$/.test(trimmed) && !trimmed.includes('..')) return trimmed
  if (!/^https:\/\//i.test(trimmed) || trimmed.includes('\\')) return null
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? parsed.toString() : null
  } catch {
    return null
  }
}
