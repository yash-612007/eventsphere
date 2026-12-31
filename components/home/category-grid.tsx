import Link from 'next/link'
import { CategoryIcon } from '@/components/events/category-icon'
import { CATEGORIES } from '@/lib/constants'
import { categoryFallbackImage } from '@/lib/images'

export function CategoryGrid({ counts }: { counts?: Map<string, number> }) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-7">
      {CATEGORIES.map((category) => {
        const count = counts ? counts.get(category.toLowerCase()) ?? 0 : undefined
        return (
          <li key={category}>
            <Link
              href={`/events?status=upcoming&category=${encodeURIComponent(category)}`}
              className="group relative flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-2xl border border-border p-4 focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={categoryFallbackImage(category)}
                alt=""
                loading="lazy"
                className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-110"
              />
              <span className="absolute inset-0 bg-gradient-to-t from-background via-background/70 to-background/10" />
              <span className="relative flex flex-col gap-2">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/90 text-primary-foreground transition-colors group-hover:bg-accent">
                  <CategoryIcon category={category} className="size-5" />
                </span>
                <span className="font-display font-semibold">{category}</span>
                {count !== undefined && (
                  <span className="text-xs text-muted-foreground">
                    {count} upcoming
                  </span>
                )}
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
