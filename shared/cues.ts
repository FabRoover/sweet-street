import {DURATION,JUMP,JUMP_WARNING,names,nextHolder,type Seat,type Frame} from './play.js'

// Scores, automatic transitions and these prompts all follow the simulation
// clock. Time on the pavement and time spent paused never advance a jump.
export function crownCue(f:Pick<Frame,'holder'|'time'|'jump'>&Partial<Pick<Frame,'players'>>,seat:Seat,labels:readonly string[]=names){
  const {holder,time,jump}=f
  const inactive={warning:false,seconds:0,progress:0}
  if(holder<0)return {...inactive,label:time<0?'Most crown time wins!':'Grab the crown!'}
  if(DURATION-time<=jump+1e-6)return {...inactive,label:holder===seat?'Keep it to the finish!':'Tag '+(labels[holder]??names[holder])+' to steal it!'}
  const next=nextHolder(holder,f.players?.length??2)
  return {
    label:'Crown jumps to '+(next===seat?'YOU':labels[next]??names[next])+' in',
    seconds:Math.max(1,Math.ceil(jump)),
    progress:Math.max(0,Math.min(1,1-jump/JUMP)),
    warning:jump<=JUMP_WARNING
  }
}
