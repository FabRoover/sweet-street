import {createHmac,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto'
import type {Application} from 'express'
import type {Town} from '../shared/types.js'
import {boardPoints,compareRanks,displayName,survivalResult,validGame,type Entry,type ScoreReply,type SurvivalResult} from '../shared/scores.js'
import {names,type GameMode,type Frame} from '../shared/play.js'
import {replayFinish,type Recording} from '../shared/record.js'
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
type Score={game:GameMode;mode:number;points:number;id:string;seat:number;nickname?:string;survival?:SurvivalResult}
export function finishTicket(points:number,mode:number,game:GameMode='classic',seat=0,id:string=randomUUID(),nickname='',end?:Pick<Frame,'time'|'team'>){
  // Validated nicknames cannot contain the field separator. Leave the old
  // format intact for older clients that only name their runner at the end.
  const name=displayName(nickname),survival=game==='apocalypse'&&end?survivalResult(end):undefined
  const extra=survival?[name,survival.millis,survival.wave]:name?[name]:[]
  const record=[id,mode,points,Date.now()+3600000,game,seat,...extra].join('.')
  return record+'.'+sign('finish:'+record)
}
export function readTicket(ticket:string):Score|undefined{
  if(typeof ticket!=='string'||ticket.length>208)return
  const parts=ticket.split('.')
  if(![5,7,8,10].includes(parts.length)||!equal(parts.pop(),sign('finish:'+parts.join('.'))))return
  const [id,mode,points,until,game='classic',seat='0',nickname,millis,wave]=parts
  if(+until<Date.now()||!validGame(game)||![2,3,4].includes(+mode)||
    !Number.isInteger(+seat)||+seat<0||+seat>=+mode)return
  const score:Score={mode:+mode,points:+points,id,game,seat:+seat,nickname:nickname||undefined}
  if(millis!==undefined){
    if(game!=='apocalypse'||!Number.isSafeInteger(+millis)||+millis<=0||!Number.isSafeInteger(+wave)||+wave<=0)return
    score.survival={millis:+millis,wave:+wave}
  }
  return score
}

const local=new Map<string,Map<string,Entry>>()
const boardKey=(game:GameMode,mode:number,endless:boolean)=>(endless?'survival':game)+':'+mode
async function scores(game:GameMode,mode:number,endless:boolean,score?:Score,players?:string[]):Promise<Entry[]>{
  if(!database||!key){
    if(process.env.RENDER)throw Error('The leaderboard is unavailable.')
    // LAN edition. All browsers joining this process share the same table.
    const bucket=boardKey(game,mode,endless),rows=local.get(bucket)??new Map<string,Entry>()
    if(score&&players&&!rows.has(score.id)){
      if(rows.size>=5000)rows.delete(rows.keys().next().value!)
      rows.set(score.id,{name:players.join(' & '),points:score.points,mode,...(game==='apocalypse'?{names:players}:{}),...score.survival})
      local.set(bucket,rows)
    }
    return [...rows.values()].sort(compareRanks).slice(0,25)
  }
  const classic=game==='classic'
  const rpc=game==='ducks'?'street_duck_ranks':endless?'street_survival_ranks':classic?'street_ranks':'street_party_ranks'
  const response=await fetch(database+'/rest/v1/rpc/'+rpc,{
    method:'POST',signal:AbortSignal.timeout(9500),
    headers:{apikey:key,'Content-Type':'application/json'},
    body:JSON.stringify({passcode:secret,category:mode,run_id:score?.id??null,
      ...(endless?{roster:players??null,elapsed_ms:score?.survival?.millis??null,wave_no:score?.survival?.wave??null,smashes:score?.points??null}:
        game==='ducks'?{nickname:players?.[0]??null,amount:score?.points??null}:
        classic?{nickname:players?.[0]??null,centis:score?.points??null}:
        {game_kind:game,roster:players??null,amount:score?.points??null})})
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
const cache=new Map<string,{data:Entry[];until:number}>()
async function publish(score:Score,players:string[]){
  const endless=!!score.survival
  const entries=await scores(score.game,score.mode,endless,score,players)
  cache.set(boardKey(score.game,score.mode,endless),{data:entries,until:Date.now()+5000})
  return {entries}
}

// Wait for each seat to opt in. Partial rosters stay in memory and never
// appear on a public board. The server signs one shared ID and distinct seats.
type Team={players:string[];expires:number;saving?:Promise<{entries:Entry[]}>}
const teams=new Map<string,Team>()
setInterval(()=>{
  for(const [id,team] of teams)if(team.expires<Date.now())teams.delete(id)
},60000).unref()
async function teamReply(score:Score,name?:string):Promise<ScoreReply>{
  let team=teams.get(score.id)
  if(!team){
    if(!name)throw Error('Team expired')
    team={players:Array(score.mode).fill(''),expires:Date.now()+3600000}
    teams.set(score.id,team)
  }
  if(name&&!team.players[score.seat])team.players[score.seat]=name
  const joined=team.players.filter(Boolean).length
  if(joined<score.mode)return {pending:true,joined,total:score.mode,
    waiting:team.players.flatMap((n,i)=>n?[]:[i])}
  if(!team.saving){
    team.saving=publish(score,team.players)
    try{return await team.saving}catch(e){team.saving=undefined;throw e}
  }
  return team.saving
}
export function rankingRoutes(app:Application){
  app.get('/api/ranks',async(req,res)=>{
    const mode=Number(req.query.mode),game=req.query.game??'classic'
    const endless=req.query.endless==='1'
    if(!validGame(game)||![1,2,3,4].includes(mode)||endless&&game!=='apocalypse'){res.status(400).end();return}
    try{
      const bucket=boardKey(game,mode,endless)
      let data=cache.get(bucket)
      if(!data||data.until<Date.now()){
        const old=data
        data={data:await scores(game,mode,endless),until:Date.now()+5000}
        if(cache.get(bucket)===old)cache.set(bucket,data)
      }
      res.json({entries:data.data})
    }catch{res.status(503).json({error:'Could not load scores. Try again soon.'})}
  })
  app.post('/api/team-status',async(req,res)=>{
    const score=readTicket(req.body?.ticket)
    if(score?.game!=='apocalypse'||!teams.get(score.id)?.players[score.seat]){
      res.status(400).json({error:'Your team entry expired. Try joining again.'});return
    }
    try{res.json(await teamReply(score))}
    catch{res.status(503).json({error:'Could not confirm the team score. Try again.'})}
  })
  app.post('/api/score',async(req,res)=>{
    const name=displayName(req.body?.name)
    if(!name){res.status(400).json({error:'Choose a short, friendly nickname without spaces.'});return}
    if(limited(req.ip||'')){res.status(429).json({error:'Please wait a minute before trying again.'});return}
    let score=readTicket(req.body?.ticket)
    if(score?.nickname&&name!==score.nickname){
      res.status(400).json({error:'Use the nickname you raced with.'});return
    }
    if(!score&&req.body?.recording){
      if(checking){res.status(429).json({error:'Checking another run. Try again in a moment.'});return}
      checking=true
      try{
        const town=req.body.example===true?await example():restore(req.body)
        const r=req.body.recording as Recording
        const game=r.game??'classic'
        if(!validGame(game))throw Error('Unknown game')
        if(game==='apocalypse'&&r.ticks===undefined){
          res.status(400).json({error:'Reload Sweet Street to play endless survival.'});return
        }
        const end=await replayFinish(town,r)
        const points=boardPoints(end,r.seat),survival=survivalResult(end)
        const prefix=survival?'run:survival:':game==='classic'?'run:':'run:'+game+':'
        score={points,survival,mode:1,game,seat:r.seat,id:sign(prefix+r.seed+':'+r.seat+':'+stamp(town))}
      }catch{score=undefined}finally{checking=false}
    }
    if(!score||score.game!==(req.body?.game??'classic')||score.points!==req.body?.points||!Number.isSafeInteger(score.points)||
        score.points<0||score.points>(score.survival?2147483647:score.game==='chaos'?13700:12000)){
      res.status(400).json({error:'We couldn’t verify this round. Try a fresh race.'});return
    }
    try{
      if(score.game==='apocalypse'&&score.mode>1){
        res.json(await teamReply(score,name));return
      }
      const players=score.game==='apocalypse'?names.slice(0,2).map((n,i)=>i===score.seat?name:n+' (CPU)'):[name]
      res.json(await publish(score,players))
    }catch{res.status(503).json({error:'Could not save your score. Try again in a moment.'})}
  })
}
