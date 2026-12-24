import { recordedRace,maxMoves,type Recording } from '../shared/record'
import { DEFAULT_PACE, RaceClock } from '../shared/pace'
import { DURATION, type Move, type Seat } from '../shared/play'
import type { Town } from '../shared/types'

// Local races use the same simulation and 25 ms steps as online rooms.
export class SoloRace {
  private run:ReturnType<typeof recordedRace>
  private tick=0
  readonly recording:Required<Recording>
  private get match(){return this.run.match}
  private clock = new RaceClock()
  constructor(town:Town, private seat:Seat, speed:number=DEFAULT_PACE) {
    const seed=crypto.getRandomValues(new Uint32Array(1))[0]
    this.run=recordedRace(town,seat,seed)
    this.recording={seat,seed,moves:[],paces:[]}
    this.setSpeed(speed)
  }
  setSpeed(n:number) {
    if(this.match.time>=DURATION)return
    const rate=this.match.setSpeed(n)
    const {paces}=this.recording
    const last=paces.at(-1)
    // Slider scrubbing while paused affects only the first tick after resume.
    if(last?.[0]===this.tick)last[1]=rate
    else if(last?.[1]!==rate)paces.push([this.tick,rate])
  }
  input(move:Move) {
    if(this.recording.moves.length<=maxMoves)this.recording.moves.push([this.tick,move])
    this.match.input(this.seat,move)
  }
  frame() { return this.match.frame() }
  advance(ms:number) {
    const steps=this.clock.ticks(ms)
    if(!steps)return
    for(let i=0;i<steps&&this.match.time<DURATION;i++){
      this.run.step()
      this.tick++
    }
    return this.frame()
  }
}
