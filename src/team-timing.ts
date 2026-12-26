import {waveBosses,waveSeconds} from '../shared/survival'

// Keep the last few seconds of the wave clear for a short heads-up.
// Each boss gets its own introduction once the action has paused.
export function nextBoss(wave:number,time:number){
  const left=wave*waveSeconds-time
  if(left<=0||left>4||wave%5!==4)return
  return {left:Math.ceil(left),pair:waveBosses(wave+1).length>1}
}
