import Link from 'next/link'
import { Logo } from './logo'
import { CATEGORIES, CITIES } from '@/lib/constants'

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-border bg-card/40">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 md:grid-cols-4 md:px-6">
        <div className="flex flex-col gap-4 md:col-span-1">
          <Logo />
          <p className="text-sm leading-relaxed text-muted-foreground">
            Discover. Register. Experience. Free registration for the best events across India&apos;s
            most vibrant cities.
          </p>
        </div>

        <FooterColumn title="Explore">
          <FooterLink href="/">Home</FooterLink>
          <FooterLink href="/events">All events</FooterLink>
          <FooterLink href="/categories">Categories</FooterLink>
        </FooterColumn>

        <FooterColumn title="Categories">
          {CATEGORIES.slice(0, 5).map((c) => (
            <FooterLink key={c} href={`/events?category=${encodeURIComponent(c)}`}>
              {c}
            </FooterLink>
          ))}
        </FooterColumn>

        <FooterColumn title="Cities">
          {CITIES.map((c) => (
            <FooterLink key={c} href={`/events?city=${encodeURIComponent(c)}`}>
              {c}
            </FooterLink>
          ))}
          <FooterLink href="/privacy">Terms &amp; privacy</FooterLink>
        </FooterColumn>
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-xs text-muted-foreground md:flex-row md:items-center md:justify-between md:px-6">
          <p>&copy; {new Date().getFullYear()} EventSphere. Demo site: all events are fictional demonstration listings.</p>
          <p>All times shown in IST (Asia/Kolkata).</p>
        </div>
      </div>
    </footer>
  )
}

function FooterColumn({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-display text-sm font-semibold">{title}</h2>
      <ul className="flex flex-col gap-2">{children}</ul>
    </div>
  )
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
        {children}
      </Link>
    </li>
  )
}
