import { AdminList } from '@/components/admin/list'
import { EventEditor } from '@/components/admin/edit'
import { notFound } from 'next/navigation'

export default async function Events({params,searchParams}:{
  params: Promise<{path?:string[]}>; searchParams:Promise<Record<string,string>>
}) {
  const {path} = await params
  if (!path) return <AdminList kind="events" params={await searchParams}/>
  if (path.length===1 && path[0]==='new') return <EventEditor/>
  if (path.length===2 && path[1]==='edit') return <EventEditor id={path[0]}/>
  notFound()
}
