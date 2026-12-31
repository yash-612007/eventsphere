'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useActionState, useRef, useState } from 'react'
import { LayoutDashboard, CalendarDays, Plus, Mic2, Database } from 'lucide-react'
import { save, archive } from '@/app/admin/actions'

const nav = [
  ['/admin','Dashboard',LayoutDashboard], ['/admin/events','Manage events',CalendarDays],
  ['/admin/events/new','Create event',Plus], ['/admin/speakers','Manage speakers',Mic2],
  ['/admin/sample-profiles','Synthetic profiles',Database],
] as const
export function AdminNav() {
  const path = usePathname()
  return <nav aria-label="Administration" className="mb-9 flex flex-wrap gap-2 border-b border-border pb-5">
    {nav.map(([href,label,Icon])=>{
      const active = path===href || (href==='/admin/speakers' && path.startsWith(href+'/')) ||
        (href==='/admin/events' && path.endsWith('/edit') && path.startsWith(href))
      return <Link href={href} key={href} aria-current={active?'page':undefined} className={'pill '+(active?'primary':'')}>
        <Icon size={16}/>{label}</Link>
    })}
  </nav>
}

export function ArchiveButton({id,title,archived}:{id:string;title:string;archived:boolean}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [message,action,pending] = useActionState(archive.bind(null,id,!archived),'')
  const label = archived?'Restore':'Archive'
  return <>
    <button className="pill" onClick={()=>dialog.current?.showModal()}>{label}</button>
    <dialog ref={dialog} aria-label={label+' event'} className="panel m-auto w-[min(92vw,26rem)] text-foreground backdrop:bg-black/70">
      <h2>{label} {title}?</h2>
      <p className="hint my-4">{archived?'The event will be visible again. Normal registration rules apply.':'This hides the event and closes registration. Existing bookings are kept.'}</p>
      {message && <p role="alert">{message}</p>}
      <form action={action} className="flex justify-end gap-2">
        <button type="button" className="pill" onClick={()=>dialog.current?.close()}>Cancel</button>
        <button className="pill primary" disabled={pending}>{pending?'Saving…':label}</button>
      </form>
    </dialog>
  </>
}

export function Editor({kind,id,children}:{kind:'events'|'speakers';id:string|null;children:React.ReactNode}) {
  const [message,action,pending] = useActionState(save.bind(null,kind,id),'')
  const form = useRef<HTMLFormElement>(null)
  // Keep uncontrolled field values after validation errors instead of React's default reset.
  return <form ref={form} action={action} onReset={e=>e.preventDefault()} className="mt-6 grid gap-5">
    {children}
    {message && <p className="rounded-xl bg-secondary p-4" role="alert">{message}</p>}
    <div className="flex justify-end gap-3">
      <Link href={'/admin/'+kind} className="pill">Cancel</Link>
      <button className="pill primary" disabled={pending}>{pending?'Saving…':'Save '+(kind==='events'?'event':'speaker')}</button>
    </div>
  </form>
}

export function Picker({options,selected}:{options:{id:string;name:string;organization:string}[];selected:string[]}) {
  const [q,setQ]=useState('')
  if (!options.length) return <p className="hint">No speakers yet. <Link className="underline" href="/admin/speakers/new">Create a speaker</Link></p>
  return <>
    <input type="search" aria-label="Find speakers" placeholder="Find speakers by name" value={q} onChange={e=>setQ(e.target.value)}/>
    <div className="mt-3 max-h-60 overflow-auto">
      {options.map(s=><div key={s.id} hidden={!s.name.toLowerCase().includes(q.trim().toLowerCase())}>
        <label className="option"><input type="checkbox" name="speaker" value={s.id} defaultChecked={selected.includes(s.id)}/>
          {s.name} <span className="hint">{s.organization}</span></label>
      </div>)}
    </div>
  </>
}
