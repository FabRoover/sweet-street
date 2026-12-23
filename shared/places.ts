import type { Place } from './types.js'
export const publicSearch = 'https://photon.komoot.io/api/'
export const supported = (lat:number,lon:number) => Number.isFinite(lat) && Number.isFinite(lon) &&
  Math.abs(lat)<=85 && Math.abs(lon)<=180

type SearchResult = {
  features:{properties:Record<string,string>; geometry:{coordinates:[number,number]}}[]
}

let nextSearch=0
const recentSearches:number[]=[]

// Explicit searches only. Do not send a referrer or the invitation code,
// and do not write users' searches or resolved addresses to disk.
export async function lookup(query:string,backend=publicSearch,options:RequestInit={}):Promise<Place[]> {
  const q = query.trim().replace(/\s+/gu,' ')
  if (q.length < 2 || q.length > 180) throw Error('Enter a place or address of 2 to 180 characters.')
  const coord=q.match(/^([+-]?\d{1,2}(?:\.\d+)?)\s*,\s*([+-]?\d{1,3}(?:\.\d+)?)$/)
  if (coord) {
    const lat=+coord[1], lon=+coord[2]
    if (!supported(lat,lon)) throw Error('Coordinates are outside the street map.')
    return [{label:q,lat,lon}]
  }

  if (backend===publicSearch) {
    const now=Date.now()
    while (recentSearches.length && recentSearches[0]<now-3600000) recentSearches.shift()
    if (recentSearches.length >= 40) throw Error('Address search needs a break. Try coordinates or the example map.')
    if (now<nextSearch) throw Error('Please wait a moment before searching again.')
    nextSearch=now+1500
    recentSearches.push(now)
  }
  try {
    const url = new URL(backend)
    url.searchParams.set('q',q.replace(/\bU\.?K\.?$/i,'United Kingdom'))
    url.searchParams.set('limit','7')
    url.searchParams.set('lang','en')
    const r = await fetch(url,{...options,referrerPolicy:'no-referrer',cache:'no-store',credentials:'omit'})
    if (!r.ok) throw Error()
    const results = await r.json() as SearchResult
    const places:Place[]=[]
    for (const feature of results.features) {
      const [lon,lat]=feature.geometry.coordinates, p=feature.properties
      if (!supported(lat,lon)) continue
      const parts=[p.name,[p.housenumber,p.street].filter(Boolean).join(' '),p.street && p.city ? '' : p.district,
        p.city || p.county,p.state,p.postcode,p.country]
      const label = [...new Set(parts.filter(v=>typeof v==='string' && v.trim()))].join(', ').slice(0,200)
      if (label && !places.some(other=>other.label===label || (other.lat===lat && other.lon===lon))) places.push({label,lat,lon})
    }
    return places.slice(0,5)
  } catch {
    throw Error('Place search is unavailable. Try again, enter latitude, longitude or use the example map.')
  }
}
