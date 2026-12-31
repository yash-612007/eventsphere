import { returnPath } from '@/lib/return-path'
import { redirect } from 'next/navigation'
import { currentAccount } from '@/lib/auth'
import { AuthForm } from '@/components/auth/auth-form'

export const metadata = { title: 'Log in' }

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ checkEmail?: string; logoutFailed?: string; next?: string }>
}) {
  const params = await searchParams
  if (params.logoutFailed) return <p role="alert" className="p-8 text-center">Logout could not be confirmed. Please retry from the navigation bar.</p>
  const next = returnPath(params.next)
  const account = await currentAccount()
  if (account) redirect(next || (account.role === 'admin' ? '/admin' : '/events'))
  return <AuthForm next={next} checkEmail={params.checkEmail === '1'} />
}
