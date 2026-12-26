import {DURATION,JUMP_WARNING,type Frame,type Notice,type Seat} from '../shared/play'

// Index of each four-second call in the exploration reel. Roll a different
// take next time, including when the girls play another round immediately.
export const directions={
  pool:[0,1],gather:[2,3],gold:[4,5],jump:[6,7],chest:[8,9],zone:[10,11],
  picnic:[12,13],escape:[14,15],infestation:[16,17],
  ducks:[18],chaos:[19],heal:[20],speed:[21],bank:[22],chestWon:[23]
}
type Direction=keyof typeof directions
export function travelCall(f:Frame,seat:Seat,e?:Notice):{cue:Direction;key:string}|undefined{
  if(f.done||f.time<0||!f.team&&f.time>=DURATION-13.5)return
  if(e){
    if(e.who!==seat)return
    if(e.what==='travel'&&e.trip==='chest')return {cue:'chestWon',key:'chestWon'}
    if(e.poolBonus&&f.time>7)return {cue:'bank',key:'bank'}
    return
  }
  const t=f.trip
  if(t&&f.time>=t.starts&&f.time<t.starts+4.8&&f.time<t.ends-1){
    if(t.kind==='infestation'&&f.time>=(t.warningUntil??t.ends)-2)return
    const cue=t.kind!=='landmark'?t.kind:f.team?f.team.lives<f.team.max?'heal':'speed':f.flock?'ducks':'chaos'
    return {cue,key:t.kind+t.starts}
  }
  if(f.flock&&f.time>=4&&f.time<7&&f.flock.poolBonus?.[seat]?.some(Boolean))
    return {cue:'pool',key:'pool'}
  if(f.mode==='chaos'&&f.landing&&f.jump>=3.5&&f.jump<=(f.jumpWarning??JUMP_WARNING))
    return {cue:'jump',key:'jump'+Math.round(f.time+f.jump)}
}

export function travelHint(f:Frame){
  const t=f.trip
  if(!t||f.time<t.starts)return ''
  if(t.kind==='infestation'&&f.time<(t.warningUntil??0))return 'Sweets incoming! Tap the green arrow'
  if(f.time-t.starts>4)return ''
  switch(t.kind){
    case 'gather':return 'Tap the bunch to collect the berries!'
    case 'gold':return 'Golden berry! 5 points at a stand'
    case 'chest':return 'First to the chest gets 2 powers!'
    case 'zone':return 'Wear the crown on gold for double time!'
    case 'picnic':return 'Follow the food trail to help heal'
    case 'escape':return 'Chase the boss! Dash to hit it'
    case 'landmark':return f.team?(f.team.lives<f.team.max?'Landmark · +2 healing':'Landmark · Team speed for 4s'):
      f.flock?'First to the landmark gets +2 points!':'First to the landmark gets +2s!'
    default:return ''
  }
}

export function travelReward(f:Frame,e:Notice,who:string){
  if(e.trip==='chest')return who+' got 2 powers!'
  if(f.team)return e.points?'Landmark! +2 healing':'Team speed for 4s!'
  return who+' earned '+(f.flock?'+2 points!':'+2 crown seconds!')
}
