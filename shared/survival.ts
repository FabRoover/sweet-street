import type {Seat} from './play.js'
import type {Point} from './types.js'

export const waveSeconds=30
export const startingHearts=5
export const bossIntroSeconds=4
export const bossIntroSettle=.6
export const doubleTroubleWindow=1.5
export const energyLife=1.1
export const defeatLife=3
export const waveAt=(time:number)=>1+Math.floor(Math.max(0,time)/waveSeconds)
export const waveGoal=(wave:number,count:number)=>8+Math.max(0,wave-5)*(count>2?2:1)
export const maxPopulation=(count:number)=>10+2*(count-2)
export const wavePopulation=(wave:number,count:number)=>wave===1?4:Math.min(2*wave+count,maxPopulation(count))
export const bossHealth=(wave:number,count:number)=>3+Math.min(3,Math.floor(wave/15))+(count>2?1:0)
// The on-screen population plateaus so phones and multiplayer frames stay
// small. Pace, enemy recovery and the cost of hearts keep changing.
export const wavePace=(wave:number)=>.84+.9*(wave-1)/(wave+9)
export const hurtDelay=(wave:number)=>.9+1.5*10/(wave+9)
export const bossNames={
  count:'Count Cocoa',donut:'Doughnut of Doom',ice:'Captain Cone',jelly:'Jelly Queen'
}
export type BossKind=keyof typeof bossNames
export type BossIntro={kinds:BossKind[];elapsed:number}
export type Boss=Point & {
  kind:BossKind;hp:number;max:number;mini?:boolean
  escaping?:boolean
  warning?:number; lane?:Point[]; charge?:boolean; blink?:boolean
  assist?:{seat:Seat;until:number}
}
export type Cheer='High Five'|'Heroic Rescue'|'Double Trouble'|'Jelly Rescue'|'Boss Down'
type Gain=Point & {id:number;who:Seat;until:number}
export type Team={
  lives:number;max:number;wave:number;snacks:number;goal:number
  helpers?:Seat[];solo?:Seat;people?:Seat[];heartsEarned?:number
  healed?:{helpers:Seat[];until:number}
  rescues?:number[];bossesBeaten?:number
  jelly?:{seat:Seat;until:number}
  cheer?:Point & {kind:Cheer;until:number;who:Seat;other?:Seat;healed?:boolean;points?:number}
  energy?:(Gain & {amount:1|2})[]
  defeats?:(Gain & {kind:BossKind;healed:boolean})[]
}
// With friends, CPUs earn points but only people fill the two slots.
// Solo counts the human and the first CPU partner. Reuse this for the HUD.
export function creditSeats(team:Team){
  const helpers=team.helpers??[]
  if(team.people)return helpers.filter(i=>team.people!.includes(i)).slice(0,2)
  if(team.solo===undefined)return helpers.slice(0,2)
  const firstCPU=helpers.find(i=>i!==team.solo)
  return helpers.filter(i=>i===team.solo||i===firstCPU)
}
export const helperCount=(team:Team)=>creditSeats(team).length
export function waveBosses(wave:number):BossKind[]{
  if(wave%5)return []
  const order:BossKind[]=['count','donut','jelly','ice']
  const n=wave/5-1
  return n?[order[n%4],order[(n+1+(Math.floor(n/4)%3))%4]]:['count']
}
