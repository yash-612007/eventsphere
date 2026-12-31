'use client'

import { useState } from 'react'
import { categoryFallbackImage, safeImageUrl } from '@/lib/images'
import { cn } from '@/lib/utils'

interface EventImageProps {
  src: string | null
  category: string
  alt: string
  className?: string
  priority?: boolean
}

export function EventImage({ src, category, alt, className, priority }: EventImageProps) {
  const fallback = categoryFallbackImage(category)
  const [failed, setFailed] = useState<string | null>(null)
  const requested = safeImageUrl(src)
  const current = requested && requested !== failed ? requested : fallback

  return (
    // eslint-disable-next-line @next/next/no-img-element -- arbitrary remote hosts from the database
    <img
      src={current}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        if (current !== fallback) setFailed(current)
      }}
      className={cn('size-full object-cover', className)}
    />
  )
}
