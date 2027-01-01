import 'server-only'
import { z } from 'zod'
import { authClient } from './auth'

export async function signIn(form:FormData,signup:boolean) {
  const parsed = z.object({
    email: z.string().trim().max(254).pipe(z.email()),
    password: z.string().min(signup ? 8 : 1).max(256),
  }).safeParse({ email: form.get('email'), password: form.get('password') })
  if (!parsed.success) return 'Check your email address and password.'
  if (/^demo\.\d{5}@example\.com$/i.test(parsed.data.email)) {
    return 'Synthetic profiles cannot sign in. Use your own email address.'
  }
  if (signup && parsed.data.password !== form.get('confirm')) return 'Passwords do not match.'

  const client = await authClient(true)
  if (signup) {
    const name = z.string().trim().min(2).max(100).safeParse(form.get('name'))
    if (!name.success) return 'Enter a name between 2 and 100 characters.'
    const { data, error } = await client.auth.signUp({
      ...parsed.data, options: { data: { full_name: name.data } },
    })
    if (error && (!error.status || error.status>=500)) return {unavailable:true}
    if (error?.status === 429) return {limited:true}
    if (error) return error.code === 'weak_password'
      ? 'Choose a stronger password and try again.'
      : 'Unable to create an account. Try logging in or try again later.'
    if (!data.session) return {confirmationRequired:true}
  } else {
    const { error } = await client.auth.signInWithPassword(parsed.data)
    if (error && (!error.status || error.status>=500)) return {unavailable:true}
    if (error?.status === 429) return {limited:true}
    if (error) return 'Unable to log in. Check your details and confirm your email before trying again.'
  }
  return {confirmationRequired:false}
}

export async function signOut() {
  const client = await authClient(true)
  return client.auth.signOut({ scope: 'local' })
}
