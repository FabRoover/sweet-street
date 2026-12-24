import type {Point} from './types.js'
export const DURATION = 120
export const JUMP = 30
export const JUMP_WARNING = 5
export const COUNTDOWN = 3
export const ANGLE = Math.PI * 0.145
export const TILT = Math.atan(.92)
export const dashDelay = 5
export const dashDuration = 1.5
export const dashBuffer = .2
export const shieldDuration = 12
export const names = ['Clara','Eloise']
export type Seat = 0 | 1
export type Actor = 'curl'|'bob'|'candy'|'choco'|'carrot'|'apple'|'broccoli'|'berry'
export type Piece = Point & {kind:Actor; facing:number; hidden:boolean}
export type Player = Piece & {score:number; boost:number; guard:boolean; shield:number; stun:number; immune:number; burst:number; cooldown:number; street:string; tags:number}
export type Notice = {
  id:number; who:Seat; what:'grab'|'steal'|'jump'|'drop'|'hit'|'save'|'fruit'|'veg'|'dash'|'smash'
  at?:Point; sweet?:'candy'|'choco'
}
export type Frame = {
  time:number; holder:number; grace:number; graceTotal:number; jump:number; crown:Point
  players:[Player,Player]; pieces:Piece[]; events:Notice[]
}
export type Lobby = {seats:boolean[]; ready:boolean[]; paused:boolean}
export type Move = {type:'turn'|'go'; x:number; y:number} | {type:'dash'}
export function toScreen(x:number,y:number):Point{
  return {x:x*Math.cos(ANGLE)-y*Math.sin(ANGLE), y:(x*Math.sin(ANGLE)+y*Math.cos(ANGLE))*Math.sin(TILT)}
}
export function fromScreen(x:number,y:number):Point{
  y/=Math.sin(TILT)
  return {x:x*Math.cos(ANGLE)+y*Math.sin(ANGLE), y:-x*Math.sin(ANGLE)+y*Math.cos(ANGLE)}
}
