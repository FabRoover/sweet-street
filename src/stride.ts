import type {Point} from '../shared/types'

// A model may catch up to the same network sample several times on a fast
// display. Measure motion only when the game clock advances. Allow two room
// updates for a turn or a short reversal, then ease into the standing pose.
export class Stride {
  private lastTime = -Infinity
  private lastMove = -Infinity
  private repeats = 0
  private weight = 0

  constructor(private last: Point) {}

  sample(p: Point, gameTime: number, ms: number, reset: boolean) {
    if (reset || gameTime <= 0 || gameTime < this.lastTime) {
      this.lastMove = -Infinity
      this.repeats = 0
      this.weight = 0
    } else if (gameTime > this.lastTime) {
      if (p.x !== this.last.x || p.y !== this.last.y) {
        this.lastMove = gameTime
        this.repeats = 0
      } else this.repeats++
    }
    this.last = p
    this.lastTime = gameTime
    const step = ms / 90
    const moving = this.lastMove !== -Infinity && (this.repeats < 2 || gameTime - this.lastMove < .1)
    this.weight = moving
      ? Math.min(1, this.weight + step)
      : Math.max(0, this.weight - step)
    return this.weight
  }
}
