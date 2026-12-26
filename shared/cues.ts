import {DURATION,JUMP,JUMP_WARNING,type Seat,type Frame} from './play.js'

// A jump follows the race clock even while the crown is loose.
export function crownCue(f:Pick<Frame,'holder'|'time'|'jump'|'crownLock'|'jumpWarning'>,seat:Seat,_labels?:readonly string[]){
  const {holder,time,jump}=f
  const inactive={warning:false,seconds:0,progress:0}
  if(time<0)return {...inactive,label:'Most crown time wins!'}
  if(!jump||DURATION-time<=jump+1e-6)return {...inactive,label:holder<0?'Grab the crown!':
    holder===seat?'Keep it to the finish!':f.crownLock?'Catch up!':'Dash to steal!'}
  const warning=jump<=(f.jumpWarning??JUMP_WARNING)
  return {
    label:warning?'Race to the marker!':holder<0?'Grab the crown!':'Crown jumps in',
    seconds:Math.max(1,Math.ceil(jump)),
    progress:Math.max(0,Math.min(1,1-jump/JUMP)),
    warning
  }
}
