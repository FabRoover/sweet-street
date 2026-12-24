export function pace(value:unknown):number {
  if(typeof value!=='number'||!Number.isFinite(value))return 1
  return Math.round(Math.max(.5,Math.min(1.5,value))*10)/10
}

// Solo and network races always simulate whole 25 ms ticks. Keep fractions
// earned at the old speed when the player adjusts the slider mid-round.
export class RaceClock {
  private pending=0
  private rate=1
  get speed(){return this.rate}
  set speed(value:unknown){this.rate=pace(value)}
  reset(){this.pending=0}
  ticks(ms:number,time:number){
    if(!Number.isFinite(ms)||ms<=0)return 0
    const elapsed=Math.min(ms,300)
    // Split frames that cross GO so the countdown stays in real seconds.
    const countdown=Math.min(elapsed,Math.max(0,-1000*time-this.pending))
    const total=this.pending+countdown+(elapsed-countdown)*this.rate
    const steps=Math.floor((total+1e-8)/25)
    this.pending=Math.max(0,total-steps*25)
    return steps
  }
}
