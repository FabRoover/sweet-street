import type {Point} from './types.js'
export const DURATION = 90
export const JUMP = 12
export const COUNTDOWN = 3
export const ANGLE = Math.PI * 0.145
export const TILT = Math.atan(.92)
export const dashDelay = 5
export const names = ['Poppy','Pip']
export type Seat = 0 | 1
export type Actor = 'curl'|'bob'|'candy'|'choco'|'carrot'|'apple'|'broccoli'|'berry'
export type Piece = Point & {kind:Actor; facing:number; hidden:boolean}
export type Player = Piece & {score:number; boost:number; guard:boolean; stun:number; immune:number; burst:number; cooldown:number; street:string}
export type Notice = {id:number;who:Seat;what:'grab'|'steal'|'jump'|'drop'|'hit'|'save'|'fruit'|'veg'|'dash'}
export type Frame = {
  time:number; holder:number; grace:number; jump:number; crown:Point
  players:[Player,Player]; pieces:Piece[]; events:Notice[]
}
export type Lobby = {seats:boolean[]; ready:boolean[]; paused:boolean}
export type Move = {type:'turn'|'go'; x:number; y:number; north?:boolean} | {type:'dash'}
export function toScreen(x:number,y:number,north=false):Point{
  if(north)return {x,y}
  return {x:x*Math.cos(ANGLE)-y*Math.sin(ANGLE), y:(x*Math.sin(ANGLE)+y*Math.cos(ANGLE))*Math.sin(TILT)}
}
export function fromScreen(x:number,y:number,north=false):Point{
  if(north)return {x,y}
  y/=Math.sin(TILT)
  return {x:x*Math.cos(ANGLE)+y*Math.sin(ANGLE), y:-x*Math.sin(ANGLE)+y*Math.cos(ANGLE)}
}

