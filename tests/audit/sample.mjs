import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
export const root=fileURLToPath(new URL('../../output/world/',import.meta.url))
export const game=fileURLToPath(new URL('../../',import.meta.url))
const rows=file=>fs.readFileSync(new URL(file,import.meta.url),'utf8').trim().split(/\r?\n/).map(line=>{
  const [id,name,country,lat,lon,kind]=line.split('|')
  if(!/^[a-z0-9]+$/.test(id)||!name||!kind||country.length!==3||!(Math.abs(+lat)<80&&Math.abs(+lon)<=180))throw Error('Invalid site '+id)
  return {id,name,country,lat:+lat,lon:+lon,kind}
})
const focus=rows('focus.txt'), cities=rows('places.txt')
export const rotations=cities.length/120-1
export function sample(round){
  if(!Number.isSafeInteger(round)||round<0)throw Error('Supply a non-negative round')
  const start=120*(1+round%rotations)
  const list=[...focus,...cities.slice(0,120),...cities.slice(start,start+120)]
  return list.map((site,i)=>({...site,group:i<focus.length?'landmark':i<focus.length+120?'control':'rotating'}))
}
