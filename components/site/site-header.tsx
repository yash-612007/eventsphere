'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useRef, useState } from 'react'
import { Menu, X } from 'lucide-react'
import { logout } from '@/app/auth/actions'
import { Logo } from './logo'
import { cn } from '@/lib/utils'

const NAV = [
  { href: '/', label: 'Home' },
  { href: '/events', label: 'Explore Events' },
  { href: '/categories', label: 'Categories' },
]

export function SiteHeader({ role }: { role: 'user' | 'admin' | null }) {
  const links = [...NAV]
  if (role) links.push({ href: '/my-registrations', label: 'My Registrations' })
  if (role === 'admin') links.push({ href: '/admin', label: 'Admin' })
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/85 backdrop-blur-lg"
      onKeyDown={e => {
        if (open && e.key === 'Escape') {
          setOpen(false)
          trigger.current?.focus()
        }
      }}>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-1 px-3 sm:gap-4 md:px-6">
        <Logo />

        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {links.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href) ? 'page' : undefined}
                  className={cn(
                    'rounded-full px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground',
                    isActive(item.href) && 'bg-secondary text-foreground',
                  )}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          {role ? (
            <form action={logout}>
              <button className="whitespace-nowrap rounded-full bg-secondary px-3 py-2 text-sm font-medium hover:bg-muted">Log out</button>
            </form>
          ) : (
            <>
              <Link href="/login" onClick={()=>setOpen(false)} className="whitespace-nowrap px-2 text-sm font-medium hover:text-primary">Log in</Link>
              <Link href="/signup" className="hidden rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/85 sm:block">Sign up</Link>
            </>
          )}
          <button
            ref={trigger}
            type="button"
            className="flex size-10 items-center justify-center rounded-full text-foreground hover:bg-secondary lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav id="mobile-nav" aria-label="Mobile" className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-border lg:hidden">
          <ul className="mx-auto flex max-w-7xl flex-col gap-1 p-4">
            {(role ? links : [...links, { href: '/signup', label: 'Sign up' }]).map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={isActive(item.href) ? 'page' : undefined}
                  className={cn(
                    'block rounded-lg px-4 py-3 font-medium text-muted-foreground hover:bg-secondary hover:text-foreground',
                    isActive(item.href) && 'bg-secondary text-foreground',
                  )}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  )
}
