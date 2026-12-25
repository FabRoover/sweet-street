import {waveBosses,waveSeconds} from '../shared/survival'

// The final eight seconds are clear of disasters. Introduce each member
// of a pair for four seconds, so the real warning lane has the stage to itself.
export function nextBoss(wave:number,time:number){
  const left=wave*waveSeconds-time
  if(left<=0||left>8||wave%5!==4)return
  const kinds=waveBosses(wave+1),pair=kinds.length===2
  if(!pair&&left>5)return
  const i=pair&&left<=4?1:0
  return {left,kind:kinds[i],pair,index:i,age:(pair?8-4*i:5)-left}
}
