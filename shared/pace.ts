export const DEFAULT_PACE=.8

export function pace(value:unknown):number {
  if(typeof value!=='number'||!Number.isFinite(value))return DEFAULT_PACE
  return Math.round(Math.max(.5,Math.min(1.5,value))*10)/10
}

// Solo and network races always simulate one 25 ms tick per 25 ms of play.
// Movement settings do not enter the clock, including at the GO boundary.
export class RaceClock {
  private pending=0
  reset(){this.pending=0}
  ticks(ms:number){
    if(!Number.isFinite(ms)||ms<=0)return 0
    const total=this.pending+Math.min(ms,300)
    const steps=Math.floor((total+1e-8)/25)
    this.pending=Math.max(0,total-steps*25)
    return steps
  }
}
