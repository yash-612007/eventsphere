'use server'

import { returnPath } from '@/lib/return-path'
import { redirect } from 'next/navigation'
import { signIn, signOut } from '@/lib/auth-service'

export async function authenticate(_: string, form: FormData): Promise<string> {
  if (!(form instanceof FormData)) return 'Please reload the page and try again.'
  const next = returnPath(form.get('next'))
  const signup = form.get('mode') === 'signup'
  const result = await signIn(form,signup)
  if (typeof result === 'string') return result
  if (result.unavailable) return 'Authentication temporarily unavailable.'
  if (result.limited) return 'Too many requests. Try again later.'
  if (result.confirmationRequired) redirect('/login?checkEmail=1&next=' + encodeURIComponent(next))
  redirect(next || '/events')
}

export async function logout() {
  const { error } = await signOut()
  if (error) redirect('/login?logoutFailed=1')
  redirect('/')
}
