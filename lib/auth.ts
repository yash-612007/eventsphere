import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { sessionClient } from './supabase/session'

export async function authClient(writable = false) {
  const jar = await cookies()
  return sessionClient({
    getAll: () => jar.getAll(),
    setAll(values) {
      // Server components are read-only. The proxy persists refreshes.
      if (writable) for (const { name, value, options } of values) jar.set(name, value, options)
    },
  })
}

export const currentAccount = cache(async () => {
  const jar = await cookies()
  if (!jar.getAll().some(({ name }) => name.startsWith('sb-'))) return null
  const client = await authClient()
  const { data: { user }, error } = await client.auth.getUser()
  if (error || !user?.email || !user.email_confirmed_at) return null
  const { data, error: profileError } = await client.from('profiles')
    .select('role,full_name').eq('id', user.id).maybeSingle()
  // A missing profile or failed lookup never grants elevated privileges.
  const role = !profileError && data?.role === 'admin' ? 'admin' as const : 'user' as const
  return { id: user.id, role, email: user.email, fullName: data?.full_name ?? '' }
})

export async function requireAdmin() {
  const account = await currentAccount()
  if (!account) redirect('/login')
  if (account.role !== 'admin') redirect('/events')
  return account
}
