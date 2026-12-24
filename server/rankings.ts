import {createHmac,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto'
import type {Application} from 'express'
import type {Town} from '../shared/types.js'
import {displayName,type Entry} from '../shared/scores.js'
import {replay,type Recording} from '../shared/record.js'
import {example} from './maps.js'

const secret=process.env.STREET_KEY||randomBytes(32).toString('hex')
const database=process.env.STREET_DB
const key=process.env.STREET_PUBLISHABLE
function sign(text:string){
  return createHmac('sha256',secret).update(text).digest('base64url')
}
function equal(a:unknown,b:string){
  return typeof a==='string'&&/^[\w-]{43}$/.test(a)&&timingSafeEqual(Buffer.from(a),Buffer.from(b))
}
export function stamp(town:Town){return sign('map:'+JSON.stringify(town))}
export function restore(saved:{town?:Town;stamp?:unknown}){
  if(!saved?.town||!equal(saved.stamp,stamp(saved.town)))throw Error('This saved map needs refreshing. Build it again to invite friends.')
  return saved.town
}
type Score={mode:number;points:number;id:string}
export function finishTicket(points:number,mode:number){
  const record=[randomUUID(),mode,points,Date.now()+3600000].join('.')
  return record+'.'+sign('finish:'+record)
}
export function readTicket(ticket:string):Score|undefined{
  if(typeof ticket!=='string'||ticket.length>160)return
  const parts=ticket.split('.')
  if(parts.length!==5||!equal(parts.pop(),sign('finish:'+parts.join('.'))))return
  const [id,mode,points,until]=parts
  if(+until<Date.now())return
  return {mode:+mode,points:+points,id}
}

const local=new Map<string,Entry>()
async function scores(mode:number,score?:Score,name?:string):Promise<Entry[]>{
  if(!database||!key){
    if(process.env.RENDER)throw Error('The leaderboard is unavailable.')
    // LAN edition. All browsers joining this process share the same table.
    if(score&&name&&!local.has(score.id)){
      if(local.size>=5000)local.delete(local.keys().next().value!)
      local.set(score.id,{name,points:score.points,mode})
    }
    return [...local.values()].filter(e=>e.mode===mode).sort((a,b)=>b.points-a.points).slice(0,25)
  }
  const response=await fetch(database+'/rest/v1/rpc/street_ranks',{
    method:'POST',signal:AbortSignal.timeout(9500),
    headers:{apikey:key,'Content-Type':'application/json'},
    body:JSON.stringify({passcode:secret,category:mode,run_id:score?.id??null,nickname:name??null,centis:score?.points??null})
  })
  if(!response.ok)throw Error('Score service unavailable')
  return await response.json() as Entry[]
}
let checking=false
const recent=new Map<string,number[]>()
function limited(ip:string){
  const now=Date.now(),times=(recent.get(ip)||[]).filter(t=>now-t<60000)
  if(times.length>=12)return true
  if(recent.size>=512)recent.delete(recent.keys().next().value!)
  recent.set(ip,[...times,now]);return false
}
const cache=new Map<number,{data:Entry[];until:number}>()
export function rankingRoutes(app:Application){
  app.get('/api/ranks',async(req,res)=>{
    const mode=Number(req.query.mode)
    if(![1,2,3,4].includes(mode)){res.status(400).end();return}
    try{
      let data=cache.get(mode)
      if(!data||data.until<Date.now()){
        data={data:await scores(mode),until:Date.now()+5000}
        cache.set(mode,data)
      }
      res.json({entries:data.data})
    }catch{res.status(503).json({error:'Could not load scores. Try again soon.'})}
  })
  app.post('/api/score',async(req,res)=>{
    const name=displayName(req.body?.name)
    if(!name){res.status(400).json({error:'Choose a short, friendly nickname without spaces.'});return}
    if(limited(req.ip||'')){res.status(429).json({error:'Please wait a minute before trying again.'});return}
    let score=readTicket(req.body?.ticket)
    if(!score&&req.body?.recording){
      if(checking){res.status(429).json({error:'Checking another run. Try again in a moment.'});return}
      checking=true
      try{
        const town=req.body.example===true?await example():restore(req.body)
        const r=req.body.recording as Recording
        const points=await replay(town,r)
        score={points,mode:1,id:sign('run:'+r.seed+':'+r.seat+':'+stamp(town))}
      }catch{score=undefined}finally{checking=false}
    }
    if(!score||score.points!==req.body?.points||score.points<0||score.points>12000){
      res.status(400).json({error:'We couldn’t verify this round. Try a fresh race.'});return
    }
    try{
      const entries=await scores(score.mode,score,name)
      cache.set(score.mode,{data:entries,until:Date.now()+5000})
      res.json({entries})
    }catch{res.status(503).json({error:'Could not save your score. Try again in a moment.'})}
  })
}
