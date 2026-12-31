'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { authenticate } from '@/app/auth/actions'
import { Input } from '@/components/ui/input'
import { LogoMark } from '@/components/site/logo'

export function AuthForm({ signup = false, checkEmail = false, next = "" }: { next?: string; signup?: boolean; checkEmail?: boolean }) {
  const [message, action, pending] = useActionState(authenticate, '')
  const title = signup ? 'Create your account' : 'Welcome back'
  return (
    <section className="relative px-4 py-12 sm:py-20">
      <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
      <div className="relative mx-auto max-w-md rounded-3xl border border-border bg-card p-6 shadow-xl sm:p-9">
        <LogoMark className="mb-5 size-10" />
        <h1 className="font-display text-3xl font-bold">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {signup ? 'Join EventSphere to discover events near you.' : 'Log in to your EventSphere account.'}
        </p>
        {checkEmail && <p role="status" className="mt-5 rounded-xl bg-secondary p-4 text-sm">Check your inbox for a confirmation link. After confirming, return here to log in.</p>}
        <form action={action} className="mt-7 grid gap-5 text-sm font-medium">
          <input type="hidden" name="next" value={next} />
          <input type="hidden" name="mode" value={signup ? 'signup' : 'login'} />
          {signup && <label>Full name
            <Input className="mt-2 h-11" name="name" autoComplete="name" required minLength={2} maxLength={100} />
          </label>}
          <label>Email address
            <Input className="mt-2 h-11" name="email" type="email" autoComplete="email" required maxLength={254} />
          </label>
          <label>Password
            <Input className="mt-2 h-11" name="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} required minLength={signup ? 8 : 1} maxLength={256} />
            {signup && <span className="mt-2 block text-xs text-muted-foreground">Use at least 8 characters.</span>}
          </label>
          {signup && <label>Confirm password
            <Input className="mt-2 h-11" name="confirm" type="password" autoComplete="new-password" required maxLength={256} />
          </label>}
          {message && <p role="alert" className="text-destructive">{message}</p>}
          <button disabled={pending} className="rounded-full bg-primary py-3 font-semibold text-primary-foreground hover:bg-primary/85 disabled:opacity-60">
            {pending ? 'Please wait…' : signup ? 'Sign up' : 'Log in'}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          {signup ? 'Already have an account? ' : 'New to EventSphere? '}
          <Link className="font-semibold text-primary hover:underline" href={(signup ? '/login' : '/signup') + (next ? '?next=' + encodeURIComponent(next) : '')}>
            {signup ? 'Log in' : 'Sign up'}
          </Link>
        </p>
      </div>
    </section>
  )
}
