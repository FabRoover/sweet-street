import * as T from 'three'
import type { Point, Town } from '../shared/types'
import { District, Frame } from './town-geometry'
import { type Architecture, architecture } from './architecture'
import { gable, pitchedRoof } from './roof'
import { roofTriangles } from './roof-triangles'
import { monument } from './landmark-models'
import { pantheonPlan } from './pantheon'
import { buildPantheon, macuteo } from './rotunda'
import { arenas } from './arenas'
import { archways } from './archways'
import { landmarkRoof, arcades, clockFace, drumFace } from './landmark-detail'
import { drawShaft } from './structural-shafts'
import { belfry,stem,keepFace,lancets } from './stonework'
import { siteOf } from '../shared/roof-basis'
import {frontages,shop,terrace,chimney,rail,dormers,type Accent} from './frontage'

const ivory=0xfff7d5

function area(ring:Point[]) {
  let result=0
  for (let i=0; i<ring.length; i++) {
    const a=ring[i], b=ring[(i+1)%ring.length]
    result+=a.x*b.y-b.x*a.y
  }
  return result/2
}

// Make local copies. The walls of a courtyard face into the cut-out.
function contour(points:Point[],hole=false) {
  const ring=points.filter((p,i)=>{
    const q=points[(i+1)%points.length]
    return p.x!==q.x||p.y!==q.y
  })
  if((area(ring)<0)!==hole)ring.reverse()
  return ring
}

function slab(f:Frame,rings:Point[][],y:number,ink:number,profile?:Architecture) {
  const list=rings.map(r=>r.map(p=>new T.Vector2(p.x,p.y)))
  const triangles=roofTriangles(list)
  if(profile&&profile.form!=='flat')return pitchedRoof(f,rings.flat(),triangles,profile)
  const start=f.batch.position.length/3
  let low=Infinity,high=-Infinity
  for(const p of list[0]){
    low=Math.min(low,p.x-p.y)
    high=Math.max(high,p.x-p.y)
  }
  for(const r of list)for(const p of r){
    f.vertex(p.x,y,p.y,ink,1.14-.27*(p.x-p.y-low)/(high-low||1))
  }
  for(const [i,j,k] of triangles)f.batch.index.push(start+i,start+j,start+k)
}

function shadow(world:District,g:Frame,x:number,top:number) {
  const f=new Frame(world.shade,g.x,g.z,g.c,g.s)
  const reach=Math.min(top*.37,6.5)
  const cast=Math.max(0,(-g.s*.8-g.c*.67)*reach)
  const dx=cast===0 ? 0 : (g.c*.8-g.s*.67)*reach
  const col=0x382c4d
  const i=f.vertex(-x,.082,0,col,1,.39)
  f.vertex(x,.082,0,col,1,.39)
  f.vertex(x+dx,.082,.67+cast,col,1,0)
  f.vertex(-x+dx,.082,.67+cast,col,1,0)
  f.batch.index.push(i,i+1,i+2,i,i+2,i+3)
}

// A small inward bevel follows the actual outline, including stepped roofs
// and courtyards. Limit the mitre on acute turns and very short edges.
function inset(ring:Point[],i:number,width:number) {
  const a=ring[(i+ring.length-1)%ring.length],b=ring[i],c=ring[(i+1)%ring.length]
  const u=b.x-a.x,v=b.y-a.y,w=c.x-b.x,h=c.y-b.y
  const l=Math.hypot(u,v),r=Math.hypot(w,h)
  const k=Math.min(width,l*.3,r*.3)/Math.max(.55,1+(u*w+v*h)/(l*r))
  return {x:b.x-k*(v/l+h/r),y:b.y+k*(u/l+w/r)}
}

function pilaster(g:Frame,x:number,z:number,w:number,y:number,h:number){
  g.box(0xfbedd0,x,y+h*.5,z,w*.73,h,w*.73)
  for(const k of [.04,.96])g.box(0xffefd4,x,y+h*k,z,w,h*.085,w)
}

function portico(f:Frame,{axis:{c,s,u0,u1,v0,v1},site,base}:Architecture) {
  const u=(u0+u1)/2,v=(v0+v1)/2
  const g=new Frame(f.batch,c*u-s*v,s*u+c*v,c,s)
  if(site==='drury'){
    // The Catherine Street entrance has two pairs of broad piers, the
    // Russell Street colonnade has a long line of slender iron columns.
    const len=u1-u0,d=v1-v0
    if(len>38){
      const n=Math.round(len/3.9)
      for(let i=0;i<=n;i++)pilaster(g,(len-.85)*(i/n-.5),-d*.28,.56,0,base)
    }else{
      for(const side of [-1,1])for(const k of [.34,.46])pilaster(g,side*len*k,d*.31,1.4,0,base)
      for(let i=-1;i<=1;i++){
        const x=i*len*.21
        arc(g,x,0,-d*.46,len*.18,base*.96,ivory,1)
        arc(g,x,0,-d*.45,len*.15,base*.91,0x803345,1)
        g.front(0xf3c369,x,1.65,-d*.44,.11,3.3)
      }
    }
    g.box(ivory,0,base+.06,0,len+.24,.48,d+.24)
    return
  }
  const church=site==='paul'
  const width=church?u1-u0:v1-v0,depth=church?v1-v0:u1-u0
  const front=church?g:g.shift(0,0,Math.PI/2)
  const count=church?4:6,y=church?.42:6
  if(church)front.box(0xd9c3a1,0,y/2,0,width,y,depth)
  for(let j=0;j<count;j++){
    const x=(width-2.55)*(j/(count-1)-.5)
    pilaster(front,x,1.17-depth*.5,church?2.04:1.81,y,base-y)
  }
}

function arc(g:Frame,x:number,y:number,z:number,w:number,h:number,ink:number,light:number){
  const r=Math.min(w*.5,h*.44),mid=y+h-r
  g.front(ink,x,(y+mid)/2,z,w,mid-y,light)
  const center=g.vertex(x,mid,z,ink,light)
  for(let i=0;i<=8;i++){
    const theta=Math.PI*i/8
    const n=g.vertex(x+w*.5*Math.cos(theta),mid+r*Math.sin(theta),z,ink,light)
    if(i)g.batch.index.push(center,n-1,n)
  }
}

function windows(g:Frame,len:number,profile:Architecture,top:number,light:number,detail:boolean,accent?:Accent){
  const {base,site,style,levels:floors}=profile
  const rise=top-base
  if(len<2.65||rise<2.28||style==='portico'||style==='vault'||site==='eiffel')return
  if(profile.detail?.use==='monument'||profile.detail?.shaft||profile.detail?.colonnades)return
  if(profile.detail?.use==='keep')return keepFace(g,len,base,top,light)
  if(profile.detail?.tracery&&rise>9)return lancets(g,len,base,top,light,profile.wall)
  if(profile.detail?.clock)return clockFace(g,len,base,top)
  if(profile.detail?.pointed&&profile.form==='dome'&&rise>22&&len>10)
    return drumFace(g,len,base,top,light)
  if(profile.detail&&(style==='church'||style==='civic')&&rise>13){
    const storeys=Math.min(6,Math.max(1,Math.round(rise/(style==='church'?15:8))))
    const n=Math.max(1,Math.round(len/(style==='church'?7.9:5.2))),pitch=len/n,dy=rise/storeys
    const w=Math.min(pitch*.51,4.15)
    for(let j=0;j<storeys;j++){
      const low=base+j*dy
      g.front(0xc39568,0,low+.48,.11,len,.57,light)
      g.front(ivory,0,low+.89,.15,len,.53,light*1.22)
      for(let k=0;k<n;k++){
        const x=(k+.5-n*.5)*pitch
        if(dy>4){
          const h=dy*(j===0&&storeys>1?.45:.62)
          const y=low+dy*.82-h
          arc(g,x,y-.22,.12,w+.75,h+.65,ivory,light)
          arc(g,x,y,.15,w,h,0x425875,light)
          g.front(0x668597,x,y+h*.36,.17,w*.86,h*.65,light)
          g.front(0xe6ddc3,x,y+h*.49,.19,.17,h*.97,light)
          g.front(0xe6ddc3,x,y+h*.62,.19,w,.16,light)
          g.front(ivory,x,y-.19,.22,w+.81,.4,light)
        }
        if(k>0)g.box(0xf5e8c9,x-pitch/2,low+dy*.5,.24,.39,dy-.3,.58)
      }
    }
    return
  }
  if(accent==='terrace'&&len>11){
    const n=Math.round(len/6.6),w=len/n
    for(let i=0;i<n;i++){
      const panel=g.shift(w*(i+.5-n*.5),0)
      windows(panel,w,profile,top,light,detail,accent)
      if(i)panel.front(ivory,-w/2,rise/2,.062,.23,rise,light)
    }
    return
  }
  if(site==='bobst'&&len>20&&rise>20){
    // Bobst Library, Washington Square South. Recessed strips of glass
    // between projecting red piers repeat over twelve storeys.
    const n=Math.round((len-3)/3.1),bay=(len-3)/n
    g.front(0x304459,0,base+rise/2,.06,len-3,rise-2,light)
    for(let j=1;j<12;j++)g.front(0x87b4bd,0,base+j*rise/12,.095,len-3,.29,light)
    for(let j=0;j<=n;j++){
      const x=(j-n/2)*bay
      g.box(0xb5654d,x,base+rise/2,.18,bay*.64,rise-.41,.64)
      g.front(0xd5835f,x,base+rise/2,.52,bay*.32,rise-.61,light)
    }
    return
  }
  // Long strips keep tall buildings legible without adding a separate
  // mesh for every pane in a tower.
  if(style==='glass'||floors>9&&style==='standard'){
    const n=Math.min(48,Math.max(1,Math.round(len/3.6))),dx=len/n
    const rib=style==='glass'?0xd6eade:profile.wall,ledge=style==='glass'?0xe1f4eb:profile.wall
    g.front(0x5086a0,0,base+rise/2,.041,len-.25,rise-.3,light)
    for(let i=0;i<n;i++)g.front(rib,dx*(i+.5-n*.5),base+rise/2,.074,style==='glass'?.19:dx*.38,rise,light)
    for(let i=1;i<floors;i++)g.front(ledge,0,base+i*rise/floors,.09,len,style==='glass'?.21:1.22,light)
    return
  }
  if(site==='garnier'&&len>42&&base===0&&rise>20){
    const bays=Math.max(5,Math.round(len/8)),step=(len-2)/bays
    for(let k=0;k<bays;k++){
      const x=(k+.5-bays*.5)*step
      arc(g,x,.2,.07,step*.72,rise*.37,0xaf7942,light)
      arc(g,x,.25,.12,step*.63,rise*.35,0x383649,light)
      g.front(0x81533a,x,rise*.58,.12,step*.85,rise*.34,light)
      for(const s of [-1,1])pilaster(g,x+s*step*.36,.38,1.09,rise*.4,rise*.37)
      g.front(0xf6c645,x,rise*.84,.12,step*.8,1.08,light)
    }
    for(const level of [.38,.79,.91])g.box(ivory,0,level*rise,.3,len,.61,1.29)
    return
  }
  const market=site==='covent'
  if(market&&base>=4){
    if(profile.form==='gabled'&&len<=10){
      arc(g,0,base,.05,len*.5,rise-.14,ivory,light)
      arc(g,0,base+.06,.11,len*.41,rise-.48,0x325a61,light)
      for(const side of [-1,1])g.front(ivory,side*len*.095,base+rise*.39,.16,.23,rise*.73)
    }
    return
  }
  if((market||site==='museum'||site==='paul'||site==='allSaints'||style==='opera'||site==='drury'||style==='church'||style==='civic')&&len>2.65){
    const church=site==='paul'||site==='allSaints'||style==='church'
    const n=Math.max(1,Math.round(len/(church?6:market?5.35:5)))
    const dx=(len-.45)/n
    const w=dx*(church?.45:market?.8:.62)
    const levels=church?1:site==='drury'&&base===0?2:Math.max(1,Math.round(rise/6.3))
    const dy=rise/levels
    for(let i=0;i<n;i++){
      const x=dx*(i+.5-n/2)
      for(let j=0;j<levels;j++){
        const h=dy*(market?.85:church?.62:.71),low=base+dy*j+(market?.1:church?.23*dy:.12*dy)
        const glass=market?0x275a51:0x37617b
        arc(g,x,low,.047,w+.46,h+.29,ivory,light*1.29)
        arc(g,x,low+.05,.087,w,h-.05,glass,light)
        g.front(market?0x77a691:0x91bdc9,x,low+h*.37,.11,w*.81,h*.56,light*1.25)
        g.front(ivory,x,low+h*.43,.14,.115,h*.86,light)
        g.front(ivory,x,low+h*.63,.15,w,.15,light)
      }
    }
    if(market&&len>15&&rise<6){
      for(let i=0;i<=n;i++)pilaster(g,dx*(i-n*.5),.25,.81,base,rise)
    }
    return
  }
  const columns=Math.max(1,Math.min(26,Math.floor((len-.3)/(accent==='terrace'?2.23:detail?3.72:4.61))))
  const dx=(len-.65)/columns,dy=(rise-.45)/floors
  const w=Math.min(2.06,dx*.53),h=Math.min(2.45,dy*(accent==='balcony'?.71:.56))
  const door=base<.15&&columns>=3&&len>=9&&len<33?Math.floor((columns-1)/2):-1
  const tint=g.light(0,.42,1)
  if(accent==='shop')shop(g,len,dy,light)
  if(accent==='terrace')terrace(g,len,dy,light)
  if(accent==='balcony'){
    rail(g,len,dy*(floors>4?2:1),light)
    if(floors>=5)rail(g,len,dy*(floors-1),light)
    g.front(ivory,0,dy,.06,len,.44,light*1.24)
    g.front(0xc5966c,0,dy-.27,.08,len,.18,light)
  }
  for(let j=0;j<columns;j++){
    const x=dx*(j+.5-columns/2)
    for(let i=accent==='shop'||accent==='terrace'?1:0;i<floors;i++){
      const y=base+dy*(i+.55)
      if(j===door&&!i){
        const bh=Math.min(dy*.91,2.85)
        g.front(ivory,x,bh*.5,.042,w+.42,bh,light*1.23)
        g.front(0x426680,x,bh*.45,.064,w,bh*.91,light)
        g.front(0x92d6d7,x,bh*.7,.085,w*.7,bh*.21,tint)
        g.front(0xffc14f,x+w*.28,bh*.39,.101,.21,.18)
      }else if(accent==='balcony'&&!i){
        arc(g,x,.09,.056,dx*.88,dy*.82,ivory,light)
        arc(g,x,.12,.094,dx*.72,dy*.75,0x2b4153,light)
        g.front(0x78b4bb,x,dy*.33,.116,dx*.57,dy*.38,tint)
        g.front(0xffdfac,x,dy*.34,.13,.16,dy*.44,tint)
      }else{
        g.front(ivory,x,y,.036,w+.36,h+.35,light*1.24)
        g.quad(0x5087a3,[x-w/2,y-h/2,.065],[x+w/2,y-h/2,.065],
          [x+w/2,y+h/2,.065],[x-w/2,y+h/2,.065],tint*1.83,tint*.49)
        if(detail)g.front(0xe1f9ed,x,y+h*.18,.096,w,.14,tint)
        if(accent==='terrace'||accent==='balcony'){
          g.front(ivory,x,y,.1,.105,h,light)
          g.front(ivory,x,y-h*.5-.16,.14,w+.58,.22,light)
        }
      }
    }
  }
}

// The survey stores measured upper decks in the same local coordinates as
// the roof ridge. Low housings get a metal lip, full storeys share the facade.
function upperDecks(f:Frame,profile:Architecture,cornice:number) {
  const {axis:{c,s},roof,wall,steps}=profile
  if(!steps)return
  for(const [u,v,w,d,h] of steps){
    const g=new Frame(f.batch,c*u-s*v,s*u+c*v,c,s)
    const rise=h-cornice,full=rise>=3.7&&w*d>=22
    const lip=Math.min(.21,rise*.18)
    g.box(full?wall:roof,0,cornice+(rise-lip)*.5,0,w,rise-lip,d,.72)
    g.box(roof,0,h-.5*lip,0,w+.15,lip,d+.15)
    const x=w*.5,z=d*.5
    g.quad(roof,[-x,h+.025,-z],[x,h+.025,-z],[x,h+.025,z],[-x,h+.025,z],1.32,1.08)
    if(full){
      const upper={...profile,base:cornice,levels:Math.max(1,Math.round(rise/3.45))}
      for(const face of [g.shift(0,z),g.shift(0,-z,Math.PI),g.shift(x,0,-Math.PI/2),g.shift(-x,0,Math.PI/2)]){
        if(.9*face.c-.44*face.s<=0)continue
        windows(face,Math.abs(face.c*c+face.s*s)>.5?w:d,upper,h-lip,face.light(0,.42,1),false)
      }
    }
  }
}

export function buildings(world:District,town:Town) {
  const r=town.radius
  const frontage=frontages(town)
  const pantheon=pantheonPlan(town)
  if(pantheon)buildPantheon(world,pantheon)
  if(pantheon?.fountain)macuteo(world,pantheon.fountain)
  const protectedParts=new Set(pantheon?.parts)
  town.buildingInfo?.forEach((b,i)=>{if(b&&siteOf(town,b))protectedParts.add(i)})
  const bowl=arenas(world,town,protectedParts)
  const arches=archways(world,town,protectedParts)
  for(let i=0; i<town.buildings.length; i++) {
    if(pantheon?.parts.has(i)||bowl.has(i)||arches.has(i))continue
    const ring=contour(town.buildings[i])
    if(ring.length<3||area(ring)<.01)continue
    const info=town.buildingInfo?.[i]
    const holes=(info?.holes??[]).map(h=>contour(h,true)).filter(h=>h.length>=3)
    const rings=[ring,...holes]
    const profile=architecture(town,i)
    if(profile.detail?.dialPanel)continue
    const {base,top,eave,wall,roof,form}=profile
    world.anchor(town.buildings[info?.group??i]??ring)
    if(monument(world,town,i,profile))continue
    const f=world.building(ring[0].x,ring[0].y)
    if(profile.detail?.structure&&form==='flat'&&!profile.site&&!holes.length){
      drawShaft(f,ring,profile,profile.detail.structure)
      continue
    }
    if(profile.detail?.stem)stem(f,ring,profile.detail.stem,base)
    if(!holes.length&&(profile.detail?.spire||profile.detail?.taper)&&belfry(f,ring,profile))continue
    if(profile.style==='portico')portico(f,profile)
    const bevel=form==='flat'?Math.min(.51,(top-base)*.15):0
    const cornice=eave-bevel
    const folded=profile.perimeter?rings.map(r=>r.map((_,i)=>inset(r,i,1.45))):undefined
    const crown=!!profile.detail&&rings.length===1&&landmarkRoof(f,ring,profile)
    if(folded)slab(f,folded,top,roof)
    else if(!crown)slab(f,rings,cornice+.024,roof,profile)
    if(profile.detail?.colonnades)arcades(f,ring,profile.detail.colonnades)
    upperDecks(f,profile,cornice)
    let stack=false
    if(base>.05)slab(f,rings,base,wall)
    for(const [k,boundary] of rings.entries())for(const [j,a] of boundary.entries()){
      const b=boundary[(j+1)%boundary.length]
      // An edge introduced by clipping the map is not a real facade.
      if((a.x===b.x&&Math.abs(a.x)===r)||(a.y===b.y&&Math.abs(a.y)===r)) continue
      const dx=b.x-a.x,dz=b.y-a.y,len=Math.hypot(dx,dz)
      if(len<.001)continue
      const g=new Frame(f.batch,(a.x+b.x)/2,(a.y+b.y)/2,-dx/len,-dz/len)
      const x=len*.5, light=g.light(0,.24,1)
      g.quad(wall,[-x,base,0],[x,base,0],[x,cornice,0],[-x,cornice,0],light*.65,light*1.21)
      if(folded){
        const p=folded[k][j],q=folded[k][(j+1)%boundary.length]
        const mid=eave+(top-eave)*.76
        const u=(a.x+p.x)/2,v=(a.y+p.y)/2,s=(b.x+q.x)/2,t=(b.y+q.y)/2
        f.quad(roof,[a.x,eave,a.y],[b.x,eave,b.y],[s,mid,t],[u,mid,v],light*.63,light*1.12)
        f.quad(roof,[u,mid,v],[s,mid,t],[q.x,top,q.y],[p.x,top,p.y],1.55,1.11)
      }else if(form==='flat'){
        const p=inset(boundary,j,.67),q=inset(boundary,(j+1)%boundary.length,.67)
        f.quad(roof,[a.x,top,a.y],[b.x,top,b.y],[q.x,cornice+.03,q.y],[p.x,cornice+.03,p.y],
          1.31,.62)
        g.front(roof,0,top-.5*bevel,0,len,bevel,light)
      }else if(!crown)gable(f,a,b,profile,light)
      if(.44*dz-.9*dx>.01*len){
        if(form==='mansard'&&boundary===ring)dormers(g,len,profile)
        const h=Math.min(.36,(cornice-base)*.23)
        g.front(profile.site==='eiffel'?0xd79e73:ivory,0,cornice-h*.5,.034,len,h,light*1.4)
        if(len>=6&&cornice-base>3&&profile.site!=='eiffel'){
          g.front(ivory,0,base+.23,.024,len,.26,light*.84)
          for(const u of [-1,1])g.front(ivory,u*(x-.125),(base+cornice)*.5,.022,.24,cornice-base,light)
        }
        const accent=boundary===ring?frontage(g,len,profile,info?.kind):undefined
        if(accent==='terrace')stack=true
        windows(g,len,profile,cornice,light,town.buildings.length<700,accent)
      }
      if(base<.55)shadow(world,g,x,top)
    }
    if(stack&&!holes.length&&info?.group==null)chimney(f,profile,ring)
  }
}
