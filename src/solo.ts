import { Chase } from '../server/simulation'
import { Bot } from '../shared/bot'
import { DURATION, type Move, type Seat } from '../shared/play'
import type { Town } from '../shared/types'

// Local races use the same simulation and 25 ms steps as the two-player room.
export class SoloRace {
  private match: Chase
  private rival: Bot
  private elapsed = 0
  constructor(town:Town, private seat:Seat) {
    this.match = new Chase(town)
    this.rival = new Bot(this.match, seat===0 ? 1 : 0)
  }
  input(move:Move) { this.match.input(this.seat, move) }
  frame() { return this.match.frame() }
  advance(ms:number) {
    this.elapsed += Math.min(300, ms)
    if(this.elapsed < 25)return
    while(this.elapsed >= 25 && this.match.time < DURATION){
      this.elapsed -= 25
      this.rival.update(.025)
      this.match.step(.025)
    }
    return this.frame()
  }
}
