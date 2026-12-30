import type {Point} from './types.js'
import type {Look} from './look.js'
export const DURATION = 120
export const JUMP = 30
export const JUMP_WARNING = 5
export const zoneRadius=23
export const infestationRadius=35
export const COUNTDOWN = 3
export const ANGLE = Math.PI * 0.145
export const TILT = Math.atan(.92)
export const dashDelay = 5
export const dashDuration = 1.5
export const dashBuffer = .2
export const shieldDuration = 8
export const stealProtection = 3
export const names = ['Clara','Eloise','Pip','Sunny']
export type Seat = 0 | 1 | 2 | 3
export const activeModes=['chaos','apocalypse'] as const
export type ActiveMode=typeof activeModes[number]
// Historical records and saved setups can reference retired modes. Only
// setup may fall back to Chaos. A retired score must never be relabelled.
export type GameMode=ActiveMode|'ducks'|'classic'
export const isActiveMode=(value:unknown):value is ActiveMode=>activeModes.some(m=>m===value)
export const activeMode=(value:unknown):ActiveMode=>isActiveMode(value)?value:'chaos'
export const runnerCount=(people:number)=>Math.max(3,people)
export type Power='banana'|'chicken'|'toot'|'giant'|'bubble'|'vacuum'|'clones'
export type Combo='hen'|'blast'|'guards'|'pop'|'rooster'
export type Happening='rain'|'frenzy'|'jelly'|'duck'|'tiny'|'disco'
  |'custard'|'peas'|'mirage'|'rush'|'pudding'|'rebellion'|'shrink'|'swap'|'boss'
export type Enemy='baron'|'mallow'|'mini'|'lol'|'donut'
export const playerCount=(value:unknown):2|3|4=>value===4||value===3?value:2
export type Actor = 'curl'|'bob'|'candy'|'choco'|'carrot'|'apple'|'broccoli'|'berry'
export type Piece = Point & {kind:Actor; facing:number; hidden:boolean; enemy?:Enemy; panic?:boolean; charging?:boolean}
export type Player = Piece & {score:number; boost:number; guard:boolean; shield:number; stun:number; immune:number; burst:number; cooldown:number; street:string; queue:Power[];effects?:Partial<Record<Power|'spin',number>>;smashes?:number
  dashTip?:'snatch'|'steal'|'shield'|'smash'|'close'|'lock'; ready?:boolean
  bubbleTarget?:Seat; vacuumCrown?:boolean
  turn?:Point[]; revenge?:boolean; blocked?:number; peelsCleared?:number}
export type Duckling=Point & {id:number;facing:number;gold?:boolean}
export type Flock={loose:Duckling[];lines:Duckling[][];pools:Point[];poolBonus?:boolean[][]}
// All timing uses the race clock, so reconnecting players and replays see
// exactly the same invitation and can tap the same reachable road.
export type Trip = Point & {
  kind:'gather'|'gold'|'chest'|'zone'|'picnic'|'escape'|'infestation'
  starts:number;ends:number;trail?:Point[];danger?:Point;warningUntil?:number
  boss?:import('./survival.js').BossKind;active?:boolean
}
export type Notice = {
  id:number; who:Seat; what:'follow'|'deliver'|'snatch'|'scatter'|'protect'|'grab'|'steal'|'block'|'jump'|'drop'|'hit'|'save'|'fruit'|'veg'|'dash'|'smash'|'collect'|'power'|'slip'|'wave'|'heal'|'splat'|'fake'|'travel'
  trip?:Trip['kind'];poolBonus?:boolean;cutLine?:boolean
  count?:number; points?:number; gold?:boolean
  combo?:Combo; when?:number
  power?:Power;target?:Seat
  at?:Point; sweet?:'candy'|'choco'; snack?:'apple'|'berry'|'carrot'|'broccoli'
}
export type Award = {title:string; reason:string}
export type Frame = {
  time:number; holder:number; jump:number; crown:Point; landing?:Point; crownLock?:number
  trip?:Trip;jumpWarning?:number
  bounce?:{path:Point[];starts:number;ends:number}
  players:Player[]; pieces:Piece[]; events:Notice[]
  flock?:Flock
  awards?:Award[]
  mode?:GameMode; powers?:(Point & {kind:Power;hidden:boolean})[]; peels?:Point[]
  doubles?:(Point & {seat:Seat;facing:number;giant?:boolean})[]
  event?:{kind:Happening;starts:number;ends:number;bossKind?:import('./survival.js').BossKind}
  chaosWin?:Point & {id:number;who:Seat;kind:import('./survival.js').BossKind;until:number}
  custard?:Point[]; fakes?:Point[]; rolling?:Point[]
  rain?:(Point & {impact:number})[]; duck?:Point
  team?:import('./survival.js').Team
  intro?:import('./survival.js').BossIntro
  bosses?:import('./survival.js').Boss[]
  ice?:Point[]
  done?:boolean;royal?:number
}
export type MapChoice = {
  id:number; by:Seat; stage:'vote'|'pick'; live:boolean; votes:boolean[]; seconds:number
  setup?:boolean
}
export type Lobby = {
  seats:boolean[]; ready:boolean[]; paused:boolean; speed?:number; looks?:(Look|null)[];nicknames?:string[];mode?:GameMode
  mapVersion?:number; mapChoice?:MapChoice; host?:Seat
  bots?:boolean[]
}
// Explicit opt-in keeps old recordings' screen directions unchanged.
export type Move = ({type:'go'} & Point) | {type:'turn'; x:number; y:number; relief?:true} | {type:'dash'} | {type:'power'}
// A tap may identify the selected edge at a stacked crossing. It can
// never directly set the runner's position, speed or height.
export function validRoad(road:number|undefined,edgeCount=Number.MAX_SAFE_INTEGER){
  return road===undefined||Number.isSafeInteger(road)&&road>=0&&road<edgeCount
}
export function toScreen(x:number,y:number):Point{
  return {x:x*Math.cos(ANGLE)-y*Math.sin(ANGLE), y:(x*Math.sin(ANGLE)+y*Math.cos(ANGLE))*Math.sin(TILT)}
}
export function fromScreen(x:number,y:number):Point{
  y/=Math.sin(TILT)
  return {x:x*Math.cos(ANGLE)+y*Math.sin(ANGLE), y:-x*Math.sin(ANGLE)+y*Math.cos(ANGLE)}
}
