import type {Seat} from './play.js'
import type {Point} from './types.js'

export const waveSeconds=30
export const waveAt=(time:number)=>1+Math.floor(Math.max(0,time)/waveSeconds)
export const waveGoal=(wave:number,count:number)=>8+Math.max(0,wave-5)*(count>2?2:1)
// The on-screen population plateaus so phones and multiplayer frames stay
// small. Pace, enemy recovery and the cost of hearts keep changing.
export const wavePace=(wave:number)=>.84+.9*(wave-1)/(wave+9)
export const hurtDelay=(wave:number)=>.9+1.5*10/(wave+9)
export const bossNames={
  count:'Count Cocoa',donut:'Doughnut of Doom',ice:'Captain Cone',jelly:'Jelly Queen'
}
export type BossKind=keyof typeof bossNames
export type Boss=Point & {
  kind:BossKind;hp:number;max:number;mini?:boolean
  warning?:number; lane?:Point[]; charge?:boolean; blink?:boolean
}
export type Cheer='High Five'|'Heroic Rescue'|'Double Trouble'|'Jelly Rescue'|'Boss Down'
export type Team={
  lives:number;max:number;wave:number;snacks:number;goal:number
  rescues?:number[];bossesBeaten?:number
  jelly?:{seat:Seat;until:number}
  cheer?:Point & {kind:Cheer;until:number;who:Seat;other?:Seat}
}
export function waveBosses(wave:number):BossKind[]{
  if(wave%5)return []
  const order:BossKind[]=['count','donut','jelly','ice']
  const n=wave/5-1
  return n?[order[n%4],order[(n+1+(Math.floor(n/4)%3))%4]]:['count']
}
