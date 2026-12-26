import type {Chase} from '../server/simulation.js'
import type {Frame} from './play.js'
import {bossIntroSeconds,bossIntroSettle,type BossIntro} from './survival.js'

export const DEFAULT_PACE=.8

export function pace(value:unknown):number {
  if(typeof value!=='number'||!Number.isFinite(value))return DEFAULT_PACE
  return Math.round(Math.max(.5,Math.min(1.5,value))*10)/10
}

// Solo and network races always simulate one 25 ms tick per 25 ms of play.
// Movement settings do not enter the clock, including at the GO boundary.
export class RaceClock {
  private pending=0
  private introduced=0
  intro?:BossIntro
  reset(){this.pending=0;this.introduced=0;this.intro=undefined}
  ticks(ms:number){
    if(!Number.isFinite(ms)||ms<=0)return 0
    const total=this.pending+Math.min(ms,300)
    const steps=Math.floor((total+1e-8)/25)
    this.pending=Math.max(0,total-steps*25)
    return steps
  }
  // Live time includes the introduction. Recorded ticks, bot decisions,
  // scores and action replays include only the simulation updates.
  step(match:Chase,advance:()=>void){
    if(this.intro){
      const {kinds}=this.intro
      const elapsed=(Math.round(this.intro.elapsed*40)+1)/40
      this.intro=elapsed<kinds.length*bossIntroSeconds+bossIntroSettle?{kinds,elapsed}:undefined
      return false
    }
    advance()
    // Chaos has one visit. Survival can bring in a different pair every
    // fifth wave. The remaining boss and its smaller children never re-open it.
    const wave=match.team?.wave??-1
    if(!match.done&&match.bosses.length&&wave!==this.introduced){
      const kinds=match.bosses.filter(b=>!b.mini).map(b=>b.boss)
      if(kinds.length){
        this.introduced=wave
        this.intro={kinds,elapsed:0}
      }
    }
    return true
  }
  present(frame:Frame):Frame{
    return this.intro?{...frame,intro:this.intro}:frame
  }
}
