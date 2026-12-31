import { requireAdmin } from '@/lib/auth'
import { AdminNav } from '@/components/admin/controls'
import './admin.css'

export const metadata = { title: 'Administration', robots: { index: false } }

export default async function AdminLayout({children}:{children:React.ReactNode}) {
  await requireAdmin()
  return <div className="studio mx-auto max-w-7xl px-4 py-9 md:px-6">
    <p className="mb-4 text-xs font-bold uppercase tracking-[.2em] text-primary">EventSphere · Admin</p>
    <AdminNav />
    {children}
  </div>
}
