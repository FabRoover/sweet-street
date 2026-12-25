import {DURATION} from './play.js'
import {boardPoints,survivalTime} from './scores.js'
import type {Finish} from './reel.js'

// Use the same units as the results and leaderboards. All players get
// the same verdict, even if they watched different parts of the race.
export function recap(f:Finish){
  const scores=f.players.map((p,i)=>f.mode==='ducks'?boardPoints(f,i):Math.round(p.score*100))
  const best=Math.max(...scores)
  const winners=scores.flatMap((score,index)=>score===best?[index]:[])
  if(f.team){
    const {lives,wave}=f.team
    const smashed=boardPoints(f,0)
    const cue=lives<=0?'pudding':lives===1?'oneHeart':smashed>=18?'dentists':smashed%2?'carrots':'bananas'
    return {scores,best,winners,featured:scores.map((_,i)=>i),cue,
      heading:lives>0?'Town saved!':'Out of hearts!',
      stat:smashed+' sweet'+(smashed===1?'':'s')+' smashed',
      line:'Wave '+wave+' · '+survivalTime(Math.round(f.time*1000))+' together'}
  }
  const margin=best-Math.max(...scores.filter((_,i)=>i!==winners[0]))
  const tie=winners.length>1
  if(f.mode==='ducks'){
    const last=f.reel?.moment==='deliver'&&f.reel.at>DURATION-5&&f.reel.focus===winners[0]
    return {scores,best,winners,featured:winners,cue:tie?'duckTie':'duckWin',
      heading:tie?'It’s a tie!':'',
      stat:best+' point'+(best===1?'':'s')+' banked',
      line:tie?best?'The judges can’t split the flock!':'Lead ducklings to a pool to score!':
        last?'A splash in the final five seconds!':margin===1?'One tiny duck in it!':'Won by '+margin+' points'}
  }
  const late=f.reel&&(f.reel.moment==='grab'||f.reel.moment==='steal')&&f.reel.at>DURATION-5&&f.reel.focus===winners[0]&&margin<=500
  const cue=tie?'tie':margin<=100?'photo':late?'lastGasp':best>=6000?'bow':'whistle'
  return {scores,best,winners,featured:winners,cue,
    heading:tie?'It’s a tie!':'',
    stat:(best/100).toFixed(2)+'s wearing the crown',
    line:tie?'A perfect match!':cue==='photo'?'Just '+(margin/100).toFixed(2)+'s in it!':
      late?(f.reel?.moment==='steal'?'Stole':'Grabbed')+' the crown in the final five seconds!':
      margin===best?'The only runner to wear the crown!':
      'Won by '+(margin/100).toFixed(2)+' seconds'}
}
