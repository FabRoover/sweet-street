import { Chase } from '../server/simulation'
import { Bot } from '../shared/bot'
import { RaceClock } from '../shared/pace'
import { DURATION, type Move, type Seat } from '../shared/play'
import type { Town } from '../shared/types'

// Local races use the same simulation and 25 ms steps as the two-player room.
export class SoloRace {
  private match: Chase
  private rival: Bot
  private clock = new RaceClock()
  constructor(town:Town, private seat:Seat, speed:number=1) {
    this.match = new Chase(town)
    this.rival = new Bot(this.match, seat===0 ? 1 : 0)
    this.setSpeed(speed)
  }
  setSpeed(n:number) { this.clock.speed=n }
  input(move:Move) { this.match.input(this.seat, move) }
  frame() { return this.match.frame() }
  advance(ms:number) {
    const steps=this.clock.ticks(ms,this.match.time)
    if(!steps)return
    for(let i=0;i<steps&&this.match.time<DURATION;i++){
      this.rival.update(.025)
      this.match.step(.025)
    }
    return this.frame()
  }
}
