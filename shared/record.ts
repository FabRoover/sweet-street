import { Chase } from '../server/simulation.js'
import { Bot } from './bot.js'
import { withShortcuts } from './shortcuts.js'
import { pace } from './pace.js'
import { activeMode, isActiveMode, runnerCount, COUNTDOWN, DURATION, validRoad, type Move, type Seat, type GameMode } from './play.js'
import { boardPoints } from './scores.js'
import type { Town } from './types.js'

export type Action=[number,Move]
// Old recordings ran at the original 1× movement per simulation tick. New
// recordings include the initial pace and any adjustments made while paused.
export type Recording={game?:GameMode;seat:Seat;seed:number;moves:Action[];paces?:[number,number][];ticks?:number}
export const maxMoves=12000
const raceTicks=(DURATION+COUNTDOWN)*40
// Only the optional solo leaderboard upload has a verification budget.
// The local game and multiplayer matches have no survival time limit.
const survivalTicks=(3600+COUNTDOWN)*40
export const moveLimit=(game?:GameMode)=>game==='apocalypse'?40000:maxMoves
// Separate streams keep one bot's decisions from consuming another runner's
// random draws. The browser and score verifier update both in seat order.
function stream(seed:number){
  let state=seed>>>0
  return ()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)
}
export function recordedRace(town:Town,seat:Seat,seed:number,mode:GameMode='chaos'){
  if(seat!==0&&seat!==1)throw Error('Invalid solo seat')
  const match=new Chase(town,stream(seed),runnerCount(1),activeMode(mode))
  if(match.team)match.team.solo=seat
  const bots=match.girls.map((_,i)=>i as Seat).filter(i=>i!==seat)
    .map(i=>new Bot(match,i,stream(seed^Math.imul(i+1,0x9e3779b9))))
  return {match,step:()=>{
    for(const bot of bots)bot.update(.025)
    match.step(.025)
  }}
}
export function validRun(r:Recording,edgeCount?:number){
  if(!r||![0,1].includes(r.seat)||!Number.isInteger(r.seed)||r.seed<0||r.seed>4294967295||
    !Array.isArray(r.moves)||r.moves.length>moveLimit(r.game))return false
  if(r.game!==undefined&&!isActiveMode(r.game))return false
  const endless=r.game==='apocalypse'
  const limit=endless?survivalTicks:raceTicks
  if(r.ticks!==undefined&&(!Number.isInteger(r.ticks)||r.ticks<=0||r.ticks>limit))return false
  const ticks=r.ticks??limit
  if(r.paces!==undefined){
    if(!Array.isArray(r.paces)||r.paces.length>Math.min(ticks,raceTicks)||r.paces[0]?.[0]!==0)return false
    let previous=-1
    for(const change of r.paces){
      if(!Array.isArray(change)||change.length!==2)return false
      const [at,rate]=change
      if(!Number.isInteger(at)||at<=previous||at>=ticks||rate!==pace(rate))return false
      previous=at
    }
  }
  let last=0,targets=0
  for(const a of r.moves){
    if(!Array.isArray(a)||a.length!==2)return false
    const [at,m]=a
    if(!Number.isInteger(at)||at<last||at>=ticks||!m)return false
    last=at
    if(m.type==='dash'||m.type==='power')continue
    if(m.type==='go'&&(++targets>(endless?12000:1200)||!validRoad(m.road,edgeCount)))return false
    if(m.type==='turn'&&m.relief!==undefined&&m.relief!==true)return false
    if(!['go','turn'].includes(m.type)||!Number.isFinite(m.x)||!Number.isFinite(m.y)||Math.hypot(m.x,m.y)>5000)return false
  }
  return true
}
export async function replayFinish(town:Town,r:Recording){
  // A tap can refer to a new segment beyond the saved map's edge count.
  town=withShortcuts(town)
  if(!validRun(r,town.edges.length))throw Error('Invalid recording')
  const {match,step}=recordedRace(town,r.seat,r.seed,r.game)
  const limit=r.ticks??(r.game==='apocalypse'?survivalTicks:raceTicks)
  let pos=0,change=0,i=0
  for(;i<limit&&!match.done;i++){
    if(r.paces?.[change]?.[0]===i)match.setSpeed(r.paces[change++][1])
    while(r.moves[pos]?.[0]===i)match.input(r.seat,r.moves[pos++][1])
    step()
    // Share time with any live rooms on the free server.
    if(i%100===99)await new Promise<void>(resolve=>setTimeout(resolve,0))
  }
  // Both the final tick and every recorded input must match the actual finish.
  if(!match.done||(r.ticks!==undefined&&i!==r.ticks)||pos!==r.moves.length||change!==(r.paces?.length??0))throw Error('Invalid recording')
  return match.frame()
}
export async function replay(town:Town,r:Recording){
  return boardPoints(await replayFinish(town,r),r.seat)
}
