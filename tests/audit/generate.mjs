// Run the real crop selection, tile parsing and street graph on this checkout.
// Only substitute optional enrichment in the broad scan. Restrict tile caching
// to a single version of the public OpenFreeMap layer per run.
import {build} from 'esbuild'
import fs from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import {root,game} from './sample.mjs'
const metadata='https://tiles.openfreemap.org/planet'
const format=/^https:\/\/tiles\.openfreemap\.org\/planet\/([\w-]+)\/\{z\}\/\{x\}\/\{y\}\.pbf$/
const get=(url,signal)=>fetch(url,{headers:{'User-Agent':'SweetStreet/1.1 map quality checks'},signal})
export async function prepareGenerator(offline=false) {
  fs.mkdirSync(root,{recursive:true})
  const path=join(root,'source.json')
  const meta=offline?JSON.parse(fs.readFileSync(path,'utf8')):await (await get(metadata,AbortSignal.timeout(15000))).json()
  const template=meta.tiles[0],version=format.exec(template)?.[1]
  if(!version)throw Error('Unrecognised OpenFreeMap version, no downloads attempted.')
  if(!offline)fs.writeFileSync(path,JSON.stringify(meta))
  const tiles=join(root,'tiles',version)
  fs.mkdirSync(tiles,{recursive:true})
  const outfile=join(root,'vector.mjs')
  await build({entryPoints:[join(game,'server/maps.ts')],platform:'node',format:'esm',target:'node22',packages:'external',bundle:true,outfile,
    banner:{js:'let fetch;export function setReader(fn){fetch=fn}'},
    plugins:[{name:'base-map',setup(b){
      b.onResolve({filter:/^\.\/scenery\.js$/},()=>({path:'scenery',namespace:'base'}))
      b.onLoad({filter:/.*/,namespace:'base'},()=>({contents:'export const enhance=t=>t, terrainOnly=()=>undefined'}))
    }}]})
  const generator=await import(pathToFileURL(outfile).href+'?'+Date.now())
  let next=0,downloads=0,hits=0
  generator.setReader(async (url,options)=>{
    if(url===metadata)return Response.json(meta)
    const m=/\/14\/(\d+)\/(\d+)\.pbf$/.exec(url)
    if(!m||!url.startsWith(metadata+'/'+version+'/'))throw Error('Unexpected data source')
    const filename=join(tiles,m[1]+'-'+m[2]+'.pbf')
    if(fs.existsSync(filename)){hits++;return new Response(fs.readFileSync(filename))}
    if(offline)throw Error('Missing cached tile')
    const now=Date.now(),when=Math.max(now,next)
    next=when+110
    await wait(when-now)
    downloads++
    const r=await get(url,options.signal)
    if(!r.ok)return r
    const bytes=new Uint8Array(await r.arrayBuffer())
    if(bytes.length>6*1024*1024)throw Error('Tile exceeded game limit')
    fs.writeFileSync(filename,bytes)
    return new Response(bytes)
  })
  return {version,make:generator.makeTown,stats:()=>({downloads,hits})}
}
