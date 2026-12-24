import { Chase } from '../server/simulation.js'
import { Bot } from './bot.js'
import { pace } from './pace.js'
import { COUNTDOWN, DURATION, type Move, type Seat, type GameMode } from './play.js'
import { boardPoints, validGame } from './scores.js'
import type { Town } from './types.js'

export type Action=[number,Move]
// Old recordings ran at the original 1× movement per simulation tick. New
// recordings include the initial pace and any adjustments made while paused.
export type Recording={game?:GameMode;seat:Seat;seed:number;moves:Action[];paces?:[number,number][]}
export const maxMoves=12000
const raceTicks=(DURATION+COUNTDOWN)*40
// Give the bot and the simulation a reproducible stream for score checks.
export function recordedRace(town:Town,seat:Seat,seed:number,mode:GameMode='classic'){
  let state=seed>>>0
  const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)
  const match=new Chase(town,random,2,mode)
  const bot=new Bot(match,seat===0?1:0,random)
  return {match,step:()=>{bot.update(.025);match.step(.025)}}
}
export function validRun(r:Recording){
  if(!r||![0,1].includes(r.seat)||!Number.isInteger(r.seed)||r.seed<0||r.seed>4294967295||
    !Array.isArray(r.moves)||r.moves.length>maxMoves)return false
  // Only older Classic recordings can omit the game.
  if(r.game!==undefined&&!validGame(r.game))return false
  if(r.paces!==undefined){
    if(!Array.isArray(r.paces)||r.paces.length>raceTicks||r.paces[0]?.[0]!==0)return false
    let previous=-1
    for(const change of r.paces){
      if(!Array.isArray(change)||change.length!==2)return false
      const [at,rate]=change
      if(!Number.isInteger(at)||at<=previous||at>=raceTicks||rate!==pace(rate))return false
      previous=at
    }
  }
  let last=0,targets=0
  for(const a of r.moves){
    if(!Array.isArray(a)||a.length!==2)return false
    const [at,m]=a
    if(!Number.isInteger(at)||at<last||at>=raceTicks||!m)return false
    last=at
    if(m.type==='dash'||m.type==='power')continue
    if(m.type==='go'&&++targets>1200)return false
    if(!['go','turn'].includes(m.type)||!Number.isFinite(m.x)||!Number.isFinite(m.y)||Math.hypot(m.x,m.y)>5000)return false
  }
  return true
}
export async function replay(town:Town,r:Recording){
  if(!validRun(r))throw Error('Invalid recording')
  const {match,step}=recordedRace(town,r.seat,r.seed,r.game)
  let pos=0,change=0
  for(let i=0;i<raceTicks&&!match.done;i++){
    if(r.paces?.[change]?.[0]===i)match.setSpeed(r.paces[change++][1])
    while(r.moves[pos]?.[0]===i)match.input(r.seat,r.moves[pos++][1])
    step()
    // Share time with any live rooms on the free server.
    if(i%100===99)await new Promise<void>(resolve=>setTimeout(resolve,0))
  }
  // A team can run out of hearts before the clock expires.
  if(!match.done||pos!==r.moves.length||change!==(r.paces?.length??0))throw Error('Invalid recording')
  return boardPoints(match.frame(),r.seat)
}
