import { returnPath } from '@/lib/return-path'
import { redirect } from 'next/navigation'
import { currentAccount } from '@/lib/auth'
import { AuthForm } from '@/components/auth/auth-form'

export const metadata = { title: 'Sign up' }

export default async function SignupPage({searchParams}: {searchParams: Promise<{next?: string}>}) {
  const next = returnPath((await searchParams).next)
  if (await currentAccount()) redirect(next || '/events')
  return <AuthForm next={next} signup />
}
