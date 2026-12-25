import type {Boss} from '../shared/survival'
import type {Box} from './landing'
import type {Point} from '../shared/types'

// CSS pixels. Share one footprint between the mesh, tap area, health,
// team bonus, scenery cutouts, and the fallback canvas.
export const bossRadius=(scale:number,mini=false)=>Math.max(33,Math.min(59,scale*10.35))*(mini?.57:1)
export const bossScale=1.68
export const bossLift=1.04
export function bossBounds(b:Boss,p:Point,scale:number){
  const r=bossRadius(scale,b.mini)
  return {x:p.x,y:p.y-bossLift*r,w:r*1.23,h:r*1.17}
}
export function onBoss(b:Boss,p:Point,tap:Point,scale:number){
  const box=bossBounds(b,p,scale)
  return ((tap.x-box.x)/box.w)**2+((tap.y-box.y)/box.h)**2<=1
}

// When a charging boss runs under a player, keep the HP and warning
// together, below the boss until the normal overhead spot clears.
export function bossBar(b:Boss,p:Point,r:number,assisted:boolean,avoid:readonly Box[]){
  const top=assisted?1.3:b.kind==='donut'?1.07:1.23
  const y=p.y-r*(bossLift+top)-10
  const width=Math.max(42,r*1.56)
  const w=width/2+(b.warning?16:3),h=b.warning?11:6
  const blocked=avoid.some(q=>Math.abs(q.x-p.x)<q.w+w&&Math.abs(q.y-y)<q.h+h)
  return {x:p.x,y:blocked?p.y+r*.34+10:y,w,h,width}
}
