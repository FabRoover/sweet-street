import type { BuildingInfo, Point, Town } from './types.js'

export type Site = 'paul'|'covent'|'royal'|'museum'|'eiffel'|'washington'|'sydney'|'allSaints'|'drury'|'bobst'|'garnier'|''

// Local coordinates in metres for both the survey sampler and the renderer.
// Keep the same sign when a contour is reversed. A ridge normally lies along u.
export function basis(ring:Point[]) {
  let c=1,s=0,best=0
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length]
    const x=b.x-a.x,y=b.y-a.y,len=Math.hypot(x,y)
    if(len>best){best=len;c=x/len;s=y/len}
  }
  if(c<0||c===0&&s<0){c=-c;s=-s}
  let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity
  for(const p of ring){
    const u=p.x*c+p.y*s,v=p.y*c-p.x*s
    u0=Math.min(u0,u);u1=Math.max(u1,u)
    v0=Math.min(v0,v);v1=Math.max(v1,v)
  }
  return {c,s,u0,u1,v0,v1}
}

// Only apply site-specific profiles to identified structures. Names shared
// with churches and theatres elsewhere must not inherit London's details.
export function siteOf(town:Town,info:BuildingInfo):Site{
  const name=(info.name??'').toLowerCase().replace(/’/g,"'")
  if(!name)return ''
  if(name==='tour eiffel'||name==='eiffel tower')return 'eiffel'
  if(name==='washington square arch')return 'washington'
  // Match the actual POI in z14 coordinates, independently of the search pin.
  // In particular many different churches are called All Saints.
  const grid=town.grid,mark=town.landmarks?.[info.landmark??-1]
  if(grid&&mark&&mark.building!=null){
    const at=(x:number,y:number,r:number)=>
      Math.hypot((grid.x-x)*grid.width+mark.x,(grid.y-y)*grid.width+mark.y)<r
    if(name==='sydney opera house'&&at(15073.96825,9831.27561,95))return 'sydney'
    if(/^(opéra|opera|palais) garnier$/.test(name)&&at(8298.10916,5635.50287,95))return 'garnier'
    if(/^all saints(?:'| church| notting hill)?$/.test(name)&&at(8182.76662,5447.43069,37))return 'allSaints'
    if(/^theatre royal,? drury lane$/.test(name)&&at(8186.53101,5447.68484,58))return 'drury'
    if(/^(elmer holmes )?bobst library$/.test(name)&&at(4824.30443,6159.07081,58))return 'bobst'
  }
  const close=town.grid ?
    Math.hypot(town.grid.x-8186.41684,town.grid.y-5447.78108)*town.grid.width<850 :
    town.landmarks?.some(m=>m.name==='Covent Garden Market')
  if(!close)return ''
  if(name==='covent garden market')return 'covent'
  if(name==='london transport museum')return 'museum'
  if(name==="st paul's church"||name==='church of st paul')return 'paul'
  if(/^(royal opera house|royal ballet and opera|paul hamlyn hall|floral hall|linbury theatre)$/.test(name))return 'royal'
  return ''
}
