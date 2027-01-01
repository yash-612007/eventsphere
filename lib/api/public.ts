import 'server-only'
import { CATEGORIES,CITIES,DATE_FILTERS,SORT_OPTIONS } from '@/lib/constants'
import { parseSearch,reversedDates,statuses } from '@/lib/search'
import { getEvents,getEventById,getEventSpeakers,getRelatedEvents,availability,
  categoryCounts,trendingEvents,searchEvents } from '@/lib/events'
import { ok,pageOf,missing,unavailable,query,invalid } from './http'

// Keep the wire contract independent of newly added database columns.
function project<T extends object>(row:T, keys:string) {
  return Object.fromEntries(keys.split(' ').map(key=>[key,row[key as keyof T]]))
}
const card='id title category city venue start_time end_time image_url price'
const detail=card+' description organizer capacity registration_deadline highlights is_featured created_at'
const publicEvent=(row:object)=>project(row,detail)

export async function publicRead(path:string,url:URL,id:string) {
  if (path==='events') {
    const params=query(url,'q speaker category city status price date from to sort page',999999)
    const filters=parseSearch(params)
    if (reversedDates(filters)) throw invalid()
    for (const key of ['category','city','status','price','sort','date','from','to'] as const) {
      if (params[key]?.trim() && filters[key].toLowerCase()!==params[key].trim().toLowerCase()
        && !(filters.date && (key==='from'||key==='to'))) throw invalid()
    }
    const {events,page,size,total}=await searchEvents(filters)
    return pageOf(events.map(e=>project(e,card)),page,size,total)
  }
  query(url)
  switch(path) {
    case 'filters': return ok({categories:CATEGORIES,cities:CITIES,dates:DATE_FILTERS,
      sorts:SORT_OPTIONS,statuses,prices:['free','paid']})
    case 'categories': return ok(Object.fromEntries(await categoryCounts()))
    case 'events/featured': return ok((await getEvents({upcoming:true,featured:true,limit:5})).map(publicEvent))
    case 'events/upcoming': return ok((await getEvents({upcoming:true,limit:6})).map(publicEvent))
    case 'events/trending': return ok((await trendingEvents()).map(e=>project(e,'id title city category')))
  }
  const event=await getEventById(id)
  if (!event) throw missing()
  switch(path) {
    case 'events/:id': return ok(publicEvent(event))
    case 'events/:id/availability': return ok(await availability(event))
    case 'events/:id/related': return ok((await getRelatedEvents(event)).map(publicEvent))
    case 'events/:id/speakers': {
      const rows=await getEventSpeakers(id)
      if (!rows) throw unavailable()
      return ok(rows.map(s=>project(s,'id name designation organization biography image_url')))
    }
    default: throw missing()
  }
}
