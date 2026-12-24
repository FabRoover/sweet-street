import type { Place } from './types.js'

export const publicSearch = 'https://photon.komoot.io/api/'
const backup = 'https://opengeocoder.net/api/v1/geocode'
export const supported = (lat:number,lon:number) => Number.isFinite(lat) && Number.isFinite(lon) &&
  Math.abs(lat)<=85 && Math.abs(lon)<=180

type PhotonFeature = {properties:Record<string,string>; geometry:{coordinates:[number,number]}}
type Candidate = {
  lat:number; lon:number; display_name:string; type?:string; addresstype?:string
  address?:{house_number?:string}; source?:string
}
type ResponseData = {features?:PhotonFeature[]; results?:Candidate[]; provider?:{name?:string}}

function parse(data:ResponseData,isBackup:boolean,q:string){
  const places:Place[]=[]
  function add(p:Place,type?:string,house?:string){
    if(!p.label || !supported(p.lat,p.lon) || places.length>=5) return
    if(places.some(other=>other.label===p.label || (other.lat===p.lat && other.lon===p.lon)))return
    if(!house && /\d/.test(q) && /^(street|road|highway|city|town|district|suburb|locality|village|county|state|country|administrative)$/.test(type||''))p.approximate=true
    places.push(p)
  }
  if(isBackup){
    if(!Array.isArray(data.results)) throw Error()
    for(const r of data.results){
      if(typeof r?.display_name!=='string')continue
      const source=r.source||data.provider?.name
      const via=source==='geoapify'||source==='opencage'?source:'opengeocoder'
      add({label:r.display_name.trim().slice(0,240),lat:r.lat,lon:r.lon,via},r.addresstype||r.type,r.address?.house_number)
    }
  }else{
    if(!Array.isArray(data.features))throw Error()
    for(const f of data.features){
      if(!f?.properties || !Array.isArray(f.geometry?.coordinates))continue
      const [lon,lat]=f.geometry.coordinates, p=f.properties
      const parts=[p.name,[p.housenumber,p.street].filter(Boolean).join(' '),p.street && p.city ? '' : p.district,
        p.city || p.county,p.state,p.postcode,p.country]
      const label=[...new Set(parts.filter(v=>typeof v==='string' && v.trim()))].join(', ').slice(0,200)
      add({label,lat,lon},p.type,p.housenumber)
    }
  }
  return places
}

function retryAt(response:Response){
  const delay=response.headers.get('Retry-After')
  if(delay && /^\d+$/.test(delay))return Date.now()+Number(delay)*1000
  return (delay && Date.parse(delay)) || Date.now()+60_000
}

export function createLookup(){
  const searches:number[]=[]
  const cache=new Map<string,{places:Place[];timer:ReturnType<typeof setTimeout>}>()
  const backoff=new Map<string,number>()
  let nextSearch=0

  function remember(q:string,places:Place[]){
    const remove=cache.has(q)?q:cache.size>=12?cache.keys().next().value:undefined
    if(remove!==undefined){
      clearTimeout(cache.get(remove)!.timer)
      cache.delete(remove)
    }
    const timer=setTimeout(()=>cache.delete(q),600_000)
    timer.unref?.()
    cache.set(q,{places,timer})
  }

  // A timeout for one provider leaves time for the other. A cancelled search
  // must stop entirely, including while a response body is being read.
  async function request(endpoint:string,q:string,options:RequestInit){
    const isBackup=endpoint===backup
    const url=new URL(endpoint)
    url.searchParams.set('q',q)
    url.searchParams.set('limit',isBackup?'5':'7')
    if(!isBackup)url.searchParams.set('lang','en')
    const controller=new AbortController()
    const cancel=()=>controller.abort()
    const timer=setTimeout(cancel,endpoint===publicSearch?3500:9500)
    options.signal?.addEventListener('abort',cancel,{once:true})
    try{
      const r=await fetch(url,{...options,signal:controller.signal,referrerPolicy:'no-referrer',cache:'no-store',credentials:'omit'})
      if(!r.ok){
        if(r.status===429 || r.status===503)backoff.set(endpoint,retryAt(r))
        throw Error()
      }
      return parse(await r.json() as ResponseData,isBackup,q)
    }finally{
      clearTimeout(timer)
      options.signal?.removeEventListener('abort',cancel)
    }
  }

  // Explicit submissions only. No address or search history is saved to disk.
  return async function lookup(query:string,backend=publicSearch,options:RequestInit={},onBackup?:()=>void):Promise<Place[]>{
    const text=query.trim().replace(/\s+/gu,' ')
    if(text.length<2 || text.length>180)throw Error('Enter a place or address of 2 to 180 characters.')
    const coord=text.match(/^([+-]?\d{1,3}(?:\.\d+)?)\s*,\s*([+-]?\d{1,3}(?:\.\d+)?)$/)
    if(coord){
      const lat=+coord[1],lon=+coord[2]
      if(!supported(lat,lon))throw Error('Coordinates are outside the street map.')
      return [{label:text,lat,lon}]
    }
    const q=text.replace(/\bU\.?K\.?$/i,'United Kingdom')
    const usePublic=backend===publicSearch
    const now=Date.now()
    const signal=options.signal
    if(signal?.aborted)throw signal.reason
    if(usePublic){
      const hit=cache.get(q)
      if(hit)return hit.places
      while(searches.length && searches[0]<=now-3600000)searches.shift()
      if(searches.length>=40)throw Error('Address search needs a break. Try coordinates or the example map.')
      if(searches.length>=30 && now-searches[searches.length-30]<60_000)throw Error('Please wait a minute before searching again.')
      if(now<nextSearch)throw Error('Please wait a moment before searching again.')
      nextSearch=now+1500
      searches.push(now)
    }
    // A private Photon endpoint never spills a query to a public provider.
    for(const endpoint of usePublic?[publicSearch,backup]:[backend]){
      if(signal?.aborted)throw signal.reason
      if((backoff.get(endpoint)||0)>Date.now())continue
      if(endpoint===backup)onBackup?.()
      try{
        const places=await request(endpoint,q,options)
        if(signal?.aborted)throw signal.reason
        if(!places.length && endpoint===publicSearch)continue
        if(usePublic && places.length)remember(q,places)
        return places
      }catch{
        if(signal?.aborted)throw signal.reason
        if(endpoint===publicSearch && (backoff.get(endpoint)||0)<=Date.now())backoff.set(endpoint,Date.now()+45_000)
      }
    }
    throw Error('Place search is unavailable. Try again, enter latitude, longitude or use the example map.')
  }
}

export const lookup=createLookup()
