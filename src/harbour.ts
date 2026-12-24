import * as T from 'three'
import type {Landmark,Town} from '../shared/types'
import {basis} from '../shared/roof-basis'
import {District,Frame,type XYZ} from './town-geometry'

// Sydney Opera House. The tile splits the two halls and the restaurant into
// dozens of nominal five-metre polygons. Rebuild only a complete assembly
// anchored to the outside edge of its mapped podium. A cropped hall falls
// back to the ordinary building renderer.
export function platform(mark:Landmark,r:number){
  const ring=mark.footprint
  if(ring&&ring.length>=8&&ring.every(p=>Math.max(Math.abs(p.x),Math.abs(p.y))<r-.2)){
    const b=basis(ring),c=-b.s,s=b.c,width=b.v1-b.v0,length=b.u1-b.u0
    if(c>.9&&s>.1&&s<.36&&width>105&&width<128&&length>157&&length<187){
      const u=(b.v0+b.v1)/2,v=-(b.u0+b.u1)/2
      return {x:c*u-s*v,z:s*u+c*v,c,s,width,length}
    }
  }
}

// Each pair of curved tile surfaces unfolds from a narrow heel to a high
// lip. The outer profile ends at a recessed wall of blue-green glazing.
function shell(f:Frame,reach:number,rise:number,radius:number){
  const lip=0xfff7d8,tile=0xfffdf1,panes=0x38525e
  const p=(t:number,a:number):XYZ=>{
    const u=Math.sin(a),v=Math.cos(a)
    const taper=.77+.23*Math.sin(t*Math.PI*.53)
    // Two sheets meet along a pronounced central ridge. The lips
    // overhang the sloping glass, just above the feet of the next vault.
    const high=rise*Math.pow(1-(1-t)**1.25,.61)*v*(1-.60*Math.abs(u))
    return [radius*taper*u,9+high,reach*t-Math.abs(u)*reach*.38*t]
  }
  const n=16
  for(let i=0;i<n;i++){
    const a=(i/n-.5)*Math.PI,b=((i+1)/n-.5)*Math.PI
    const colour=f.light(Math.sin(a),Math.cos(a),-.19)
    for(let j=0;j<9;j++){
      const t=j/9,k=(j+1)/9
      f.quad(i%3===0?0xf7f3e1:tile,p(t,a),p(t,b),p(k,b),p(k,a),colour*(.82+t*.30),colour*(.91+k*.31))
    }
    const x=p(1,a),y=p(1,b)
    const foot=([x,,z]:XYZ):XYZ=>[x*.94,9,z*.73]
    const inset=([x,y,z]:XYZ):XYZ=>[x,y-.65,z-.48]
    f.quad(lip,x,y,inset(y),inset(x),.93,.66)
    f.quad(panes,foot(x),foot(y),inset(y),inset(x),.61,1.42)
    if(i>0){
      const base=foot(x),head=inset(x)
      f.quad(0xab9e86,base,[base[0]+.29,9,base[2]+.05],[head[0]+.25,head[1],head[2]+.05],head)
    }
  }
}

export function harbour(world:District,town:Town,i:number,mark:Landmark){
  const data=platform(mark,town.radius)
  if(!data||!mark.footprint)return false
  if(i!==mark.building)return true
  const {x,z,c,s,width,length}=data
  const f=new Frame(world.building(x,z).batch,x,z,c,s)
  const ring=mark.footprint.map(p=>new T.Vector2((p.x-x)*c+(p.y-z)*s,(p.y-z)*c-(p.x-x)*s))
  for(const [i,j,k] of T.ShapeUtils.triangulateShape(ring,[])){
    for(const id of [i,j,k])f.batch.index.push(f.vertex(ring[id].x,9,ring[id].y,0xe8b283))
  }
  for(const [i,a] of ring.entries()){
    const b=ring[(i+1)%ring.length]
    for(const [low,high,ink] of [[0,2,0xb17a5a],[2,6,0x704e42],[6,8,0xd5a07a],[8,9,0xffdda2]])
      f.quad(ink,[a.x,low,a.y],[b.x,low,b.y],[b.x,high,b.y],[a.x,high,a.y],.74,.94)
  }
  // The Concert Hall is on the west, the smaller Joan Sutherland Theatre
  // on the east. The third, separate set of shells sits by the forecourt.
  const hall=(g:Frame,scale:number)=>{
    g.box(0xcc9265,0,10,7*scale,36*scale,2,88*scale)
    g.box(0x8e694e,0,11.55,5*scale,31*scale,1.1,78*scale)
    shell(g.shift(0,1,Math.PI),43*scale,32*scale,21*scale)
    shell(g.shift(0,-24*scale),43*scale,58*scale,23.5*scale)
    shell(g.shift(0,4*scale),35*scale,43*scale,22*scale)
    shell(g.shift(0,24*scale),34*scale,29*scale,18*scale)
  }
  hall(f.shift(-width*.17,-length*.23,-.18),1)
  hall(f.shift(width*.28,-length*.21,.15),.82)
  const restaurant=f.shift(-width*.236,length*.25,.03)
  restaurant.box(0x604238,0,10,1,18,2,34)
  shell(restaurant.shift(0,3,Math.PI),20,16,12)
  shell(restaurant.shift(0,-6),23,20,12)
  shell(restaurant.shift(0,9),16,13,10)
  // Terraced steps and tiled forecourt within the stone platform.
  for(let i=0;i<12;i++)f.box(0xf2c49c,10,9+i*.16,length*.49-i*1.66,44,.17+i*.32,1.69)
  for(let i=0;i<7;i++)f.floor(0xd49b72,8,9.07,30+5*i,50,.25)
  return true
}
