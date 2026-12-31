import type { Metadata } from 'next'
import { CategoryGrid } from '@/components/home/category-grid'
import { categoryCounts } from '@/lib/events'

export const metadata: Metadata = {
  title: 'Categories',
  description: 'Browse events by category: technology, music, sports, workshops, comedy, cultural and business.',
}

export const dynamic = 'force-dynamic'

export default async function CategoriesPage() {
  let counts: Map<string, number> | undefined
  try {
    counts = await categoryCounts()
  } catch {
    counts = undefined
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 pt-12 md:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">Categories</h1>
        <p className="max-w-2xl leading-relaxed text-muted-foreground">
          From hackathons to stand-up sets, pick a category to see what&apos;s coming up.
        </p>
      </header>
      <CategoryGrid counts={counts} />
    </div>
  )
}
