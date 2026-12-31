import { AdminList } from '@/components/admin/list'
import { SpeakerEditor } from '@/components/admin/edit'
import { notFound } from 'next/navigation'

export default async function Speakers({params,searchParams}:{
  params: Promise<{path?:string[]}>; searchParams:Promise<Record<string,string>>
}) {
  const {path} = await params
  if (!path) return <AdminList kind="speakers" params={await searchParams}/>
  if (path.length===1 && path[0]==='new') return <SpeakerEditor/>
  if (path.length===2 && path[1]==='edit') return <SpeakerEditor id={path[0]}/>
  notFound()
}
