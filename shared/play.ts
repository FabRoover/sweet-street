import type {Point} from './types.js'
import type {Look} from './look.js'
export const DURATION = 120
export const JUMP = 30
export const JUMP_WARNING = 5
export const COUNTDOWN = 3
export const ANGLE = Math.PI * 0.145
export const TILT = Math.atan(.92)
export const dashDelay = 5
export const dashDuration = 1.5
export const dashBuffer = .2
export const shieldDuration = 8
export const freezeDuration = 5
export const magnetDuration = 8
export const names = ['Clara','Eloise','Pip','Sunny']
export type Seat = 0 | 1 | 2 | 3
export const playerCount=(value:unknown):2|3|4=>value===4||value===3?value:2
export const nextHolder=(holder:number,count:number):Seat=>((holder+1)%count) as Seat
export type Actor = 'curl'|'bob'|'candy'|'choco'|'carrot'|'apple'|'broccoli'|'berry'
export type Piece = Point & {kind:Actor; facing:number; hidden:boolean}
export type Bonus = Point & {kind:'freeze'|'magnet'; hidden:boolean}
export type Player = Piece & {score:number; boost:number; guard:boolean; shield:number; magnet:number; stun:number; immune:number; burst:number; cooldown:number; street:string; tags:number}
export type Notice = {
  id:number; who:Seat; what:'grab'|'steal'|'jump'|'drop'|'hit'|'save'|'fruit'|'veg'|'dash'|'smash'|'block'|'freeze'|'magnet'
  at?:Point; sweet?:'candy'|'choco'; snack?:'apple'|'berry'|'carrot'|'broccoli'
}
export type Award = {title:string; reason:string}
export type Frame = {
  time:number; holder:number; grace:number; graceTotal:number; jump:number; crown:Point
  players:Player[]; pieces:Piece[]; bonuses:Bonus[]; freeze:number; events:Notice[]
  awards?:Award[]
}
export type Lobby = {seats:boolean[]; ready:boolean[]; paused:boolean; speed?:number; looks?:(Look|null)[]}
export type Move = {type:'turn'|'go'; x:number; y:number} | {type:'dash'}
export function toScreen(x:number,y:number):Point{
  return {x:x*Math.cos(ANGLE)-y*Math.sin(ANGLE), y:(x*Math.sin(ANGLE)+y*Math.cos(ANGLE))*Math.sin(TILT)}
}
export function fromScreen(x:number,y:number):Point{
  y/=Math.sin(TILT)
  return {x:x*Math.cos(ANGLE)+y*Math.sin(ANGLE), y:-x*Math.sin(ANGLE)+y*Math.cos(ANGLE)}
}
