// Jump just this test server to one tick before the first double-boss wave.
// Everything from the spawn onward uses the real room, clock and simulation.
import {Chase} from '../../build/server/simulation.js'
import {COUNTDOWN} from '../../build/shared/play.js'
const step=Chase.prototype.step
Chase.prototype.step=function(dt){
  if(this.team&&this.time===-COUNTDOWN)this.time=270-dt
  step.call(this,dt)
}
await import('../../build/server/main.js')
