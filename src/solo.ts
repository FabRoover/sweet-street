import { recordedRace,moveLimit,validRun,type Recording } from '../shared/record'
import { DEFAULT_PACE, RaceClock } from '../shared/pace'
import { type Move, type Seat, type GameMode } from '../shared/play'
import {Director,type Finish} from '../shared/reel'
import type { Town } from '../shared/types'

// Local races use the same simulation and 25 ms steps as online rooms.
export class SoloRace {
  private run:ReturnType<typeof recordedRace>
  private tick=0
  readonly recording:Required<Recording>
  private get match(){return this.run.match}
  private clock = new RaceClock()
  private director=new Director()
  constructor(town:Town, private seat:Seat, speed:number=DEFAULT_PACE,mode:GameMode='ducks') {
    const seed=crypto.getRandomValues(new Uint32Array(1))[0]
    this.run=recordedRace(town,seat,seed,mode)
    this.recording={game:mode,seat,seed,moves:[],paces:[],ticks:0}
    this.setSpeed(speed)
  }
  get scoreLimit(){
    return this.match.done&&!validRun(this.recording)?'What a run! Too long for the solo leaderboard.':''
  }
  setSpeed(n:number) {
    if(this.match.done)return
    const rate=this.match.setSpeed(n)
    const {paces}=this.recording
    const last=paces.at(-1)
    // Slider scrubbing while paused affects only the first tick after resume.
    if(last?.[0]===this.tick)last[1]=rate
    else if(last?.[1]!==rate)paces.push([this.tick,rate])
  }
  input(move:Move) {
    if(this.match.done||this.clock.intro)return
    // Keep one excess action as the signal to skip optional upload.
    if(this.recording.moves.length<=moveLimit(this.recording.game))this.recording.moves.push([this.tick,move])
    this.match.input(this.seat,move)
  }
  frame():Finish {
    const f:Finish=this.clock.present(this.match.frame())
    // Classic omits the optional done flag from its compact frames.
    if(this.match.done)f.reel=this.director.clip
    return f
  }
  advance(ms:number) {
    const steps=this.clock.ticks(ms)
    if(!steps)return
    for(let i=0;i<steps&&!this.match.done;i++){
      if(!this.clock.step(this.match,this.run.step))continue
      this.recording.ticks=++this.tick
      if(this.tick%4===0||this.match.done)this.director.capture(this.match.frame())
    }
    return this.frame()
  }
}
