import type {Point} from '../shared/types'
import {helperCount,type Boss} from '../shared/survival'
import {dashDuration,dashBuffer,type Frame,type Player,type Seat} from '../shared/play'
import {pace} from '../shared/pace'
import {distance,type Roads} from '../shared/roads'

// The same food targets drive the prompt, the street and the tappable
// overview. Suppress them while another, more urgent cue has priority.
export function heartTargets(f:Frame,seat:Seat){
  const t=f.team
  if(!t||t.lives>=t.max||t.snacks<t.goal||helperCount(t)!==1||t.helpers?.includes(seat)||
    t.jelly||f.intro||f.event||f.bosses?.length||f.players[seat].stun||f.done)return []
  const food=f.pieces.filter(p=>!p.hidden&&['apple','berry','broccoli','carrot'].includes(p.kind))
  if(food.length<=3)return food
  const me=f.players[seat]
  return food.sort((a,b)=>distance(me,a)-distance(me,b)).slice(0,3)
}

// The boss follows the announced polyline, including bends. Prioritise a
// lane under this runner over a shorter countdown in another part of town.
export function dangerLane(me:Point,bosses:Boss[]|undefined){
  let soonest:Boss|undefined
  for(const b of bosses??[]){
    if(!b.warning||!b.lane||b.mini||soonest&&soonest.warning!<=b.warning)continue
    for(let i=1;i<b.lane.length;i++){
      const a=b.lane[i-1],end=b.lane[i]
      if(me.road!==end.road&&(me.road!==undefined||end.road!==undefined))continue
      const dx=end.x-a.x,dy=end.y-a.y
      const t=Math.max(0,Math.min(1,((me.x-a.x)*dx+(me.y-a.y)*dy)/(dx*dx+dy*dy||1)))
      if(Math.hypot(a.x+t*dx-me.x,a.y+t*dy-me.y)<=10){
        soonest=b
        break
      }
    }
  }
  return soonest
}

// Use the same speed factors and contact distances as Chase.runSpeed,
// crackJelly and bash. Leave a little time to react and allow for the
// Dash input buffer. Nearby pixels may be separated by a long road detour.
export function dashReach(me:Player,target:Point,kind:'rescue'|'assist',left:number,roads?:Roads,speed?:number){
  const wait=Math.max(me.stun,me.cooldown,0)
  if(!roads||me.burst>0||wait>dashBuffer||left<=wait+.1)return false
  const base=17*Math.min(1.8,Math.max(.9,roads.town.radius/225))
  const run=base*pace(speed)*1.11*2.25*Math.min(dashDuration,left-wait-.1)
  const reach=(kind==='rescue'?8:10)+run
  if(distance(me,target)>reach)return false
  return roads.within(roads.nearest(me),roads.nearest(target),reach)
}
