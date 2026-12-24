import { recordedRace,maxMoves,type Recording } from '../shared/record'
import { RaceClock } from '../shared/pace'
import { DURATION, type Move, type Seat } from '../shared/play'
import type { Town } from '../shared/types'

// Local races use the same simulation and 25 ms steps as the two-player room.
export class SoloRace {
  private run:ReturnType<typeof recordedRace>
  private tick=0
  readonly recording:Recording
  private get match(){return this.run.match}
  private clock = new RaceClock()
  constructor(town:Town, private seat:Seat, speed:number=1) {
    const seed=crypto.getRandomValues(new Uint32Array(1))[0]
    this.run=recordedRace(town,seat,seed)
    this.recording={seat,seed,moves:[]}
    this.setSpeed(speed)
  }
  setSpeed(n:number) { this.clock.speed=n }
  input(move:Move) {
    if(this.recording.moves.length<=maxMoves)this.recording.moves.push([this.tick,move])
    this.match.input(this.seat,move)
  }
  frame() { return this.match.frame() }
  advance(ms:number) {
    const steps=this.clock.ticks(ms,this.match.time)
    if(!steps)return
    for(let i=0;i<steps&&this.match.time<DURATION;i++){
      this.run.step()
      this.tick++
    }
    return this.frame()
  }
}
