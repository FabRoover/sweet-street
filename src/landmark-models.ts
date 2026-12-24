import type { Landmark, Town } from '../shared/types'
import type { Architecture } from './architecture'
import { District, Frame, type XYZ } from './town-geometry'
import { harbour } from './harbour'

// Washington Square Arch. Use the measured orientation and size of its
// masonry footprint, but keep the opening clear all the way through.
function arch(world:District,{axis:{c,s,u0,u1,v0,v1},wall,top}:Architecture){
  const u=(u0+u1)*.5,v=(v0+v1)*.5,x=c*u-s*v,z=s*u+c*v
  const f=new Frame(world.building(x,z).batch,x,z,c,s)
  const width=u1-u0,depth=v1-v0,r=width*.235
  const a=top*.443,b=top*.745,w=width*.5-r
  const trim=0xfff6e2,stone=0xdbcdb7
  for(const side of [-1,1]){
    const g=f.shift(side*(r+w*.5),0)
    world.shadow(g.x,g.z,w,depth*.81)
    g.box(wall,0,b/2,0,w,b,depth-.73)
    for(const h of [0,1.1,a-.45])g.box(stone,0,h+.35,0,w+.19,.7,depth-.15)
    for(const face of [-1,1]){
      const t=g.shift(0,face*(depth-.7)/2,face===1?0:Math.PI)
      t.box(trim,0,b*.48,0,w*.64,b*.83,.52)
      for(const y of [b*.195,b*.81])t.box(wall,0,y,.02,w*.82,.68,.82)
    }
  }
  const d=depth*.5-.71
  for(let i=0;i<24;i++){
    const p=i*Math.PI/24,q=(i+1)*Math.PI/24
    const x=r*Math.cos(p),y=a+r*Math.sin(p),u=r*Math.cos(q),v=a+r*Math.sin(q)
    f.quad(stone,[x,y,-d],[u,v,-d],[u,v,d],[x,y,d],.57)
    for(const side of [-1,1]){
      const z=side*d
      f.quad(wall,[x,y,z],[u,v,z],[u,b,z],[x,b,z],.8,1.04)
      const e=z+side*.14
      f.quad(i===11||i===12?trim:stone,[x,y,e],[u,v,e],
        [u*1.15,a+(v-a)*1.15,e],[x*1.15,a+(y-a)*1.15,e])
    }
  }
  f.box(wall,0,(top+b)/2,0,width,top-b,depth-.35)
  for(const y of [b,b+1.05,top-.57])f.box(trim,0,y,0,width+.3,.56,depth+.11)
  f.box(stone,0,top-.15,0,width-.7,.3,depth-.7)
}

// Closed beams, not screen lines. This keeps the lattice visible and
// correctly depth-tested against the roads and the moving characters.
function beam(f:Frame,a:XYZ,b:XYZ,ink:number,width:number){
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2]
  const l=Math.hypot(x,y),k=width*.5/(l||1),h=k/Math.hypot(l,z)
  const vertex=(p:XYZ,s:number,t:number):XYZ=>[
    p[0]-s*y*k+t*z*x*h,p[1]+s*x*k+t*z*y*h,p[2]-t*l*l*h
  ]
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]]
  const end=(p:XYZ)=>corners.map(([s,t])=>vertex(p,s,t))
  const start=end(a),finish=end(b)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    f.quad(ink,start[i],start[j],finish[j],finish[i],[.61,.87,1.19,.78][i])
  }
}

function eiffel(world:District,mark:Landmark){
  // Fit the local axes to the four mapped feet. Heights follow the real
  // deck levels (57, 116 and 276 m) with a single scale for the camera.
  const p=mark.footprint?.[0],q=mark.footprint?.[1]
  const angle=p&&q?Math.atan2(q.y-p.y,q.x-p.x):.768
  const f=new Frame(world.building(mark.x,mark.y).batch,mark.x,mark.y,Math.cos(angle),Math.sin(angle))
  const iron=0x704936,bronze=0xa16a47,rim=0xd29a64
  // Real height, outer and inner half-spans of the tapering trusses.
  const tiers=[
    [4,59.4,40],[20,51.4,34],[39,42.8,28],[57,34.8,22.6],
    [76,28.6,17.8],[96,23.4,13.8],[116,19.3,11],
    [139,16.2,8.6],[165,13.1,6.4],[193,10.7,4.8],[223,8.7,3.2],
    [250,7.3,2.4],[276,6.4,1.8]
  ]
  for(let side=0;side<4;side++){
    const g=f.shift(0,0,side*Math.PI*.5)
    for(let i=1;i<tiers.length;i++){
      const [y,x,u]=tiers[i-1],[h,r,v]=tiers[i]
      const rod=i<=3?2.45:i<=6?1.91:1.37
      for(const sign of [-1,1]){
        const a:XYZ=[x*sign,y,x],b:XYZ=[u*sign,y,x]
        const c:XYZ=[r*sign,h,r],d:XYZ=[v*sign,h,r]
        if(sign===1)beam(g,a,c,bronze,rod)
        beam(g,b,d,iron,rod*.75)
        beam(g,a,d,bronze,rod*.49)
        beam(g,b,c,bronze,rod*.49)
        beam(g,a,b,iron,rod*.54)
        if(i<=6){
          const inner:XYZ=[u*sign,y,u],next:XYZ=[v*sign,h,v]
          if(sign===1)beam(g,inner,next,iron,rod*.68)
          beam(g,b,next,bronze,rod*.47)
          beam(g,inner,d,bronze,rod*.47)
        }
      }
      if(i>=7){
        beam(g,[-u,y,x],[v,h,r],bronze,1.02)
        beam(g,[u,y,x],[-v,h,r],bronze,1.02)
        beam(g,[-x,y,x],[x,y,x],iron,.95)
      }
    }
    const curve=(t:number):XYZ=>[38*Math.cos(t),11+39*Math.sin(t),55-17*Math.sin(t)]
    for(let i=0;i<24;i++){
      const a=curve(Math.PI*i/24),b=curve(Math.PI*(i+1)/24)
      beam(g,a,b,bronze,2.13)
      if(i>3&&i<21)beam(g,a,[a[0],57,34.8],iron,.76)
    }
  }
  for(const [y,width,h] of [[116,40.2,6],[276,17.5,8]]){
    f.box(iron,0,y,0,width,1.06,width)
    f.box(bronze,0,y+h*.51,0,width-.75,h,width-.75)
    f.box(rim,0,y+h,0,width+.28,.72,width+.28)
    for(let i=0;i<4;i++){
      const side=f.shift(0,0,i*Math.PI*.5)
      const n=Math.round(width/2.3)
      for(let j=0;j<n;j++)side.front(0x463b39,(j+.5-n/2)*width/n,y+h*.5,width*.5-.31,1.37,h*.52)
    }
  }
  f.box(iron,0,291,0,11,16,11)
  f.box(rim,0,299,0,12,1.62,12)
  f.box(iron,0,309,0,3.1,20,3.1)
  f.box(0xc9b193,0,324,0,1.47,12,1.47)
}

// All Saints, Talbot Road, London (Historic England 1080701). The 14 m
// nave is kept in the mapped outline. Its western projection carries the
// five stages of the stone tower and a short cap, not a full spire.
function westTower(world:District,{axis:{u0,u1,v0,v1,c,s}}:Architecture){
  if(u1-u0<39||v1-v0<16||c<.8)return
  const u=u0+4,v=(v0+v1)/2,x=u*c-v*s,z=u*s+v*c
  const f=new Frame(world.building(x,z).batch,x,z,c,s)
  const brick=0xb86644,cream=0xf3ddb1,slate=0x47577a
  f.box(0xdeab78,0,14,0,7.85,28,7.5)
  for(const y of [5,11,17,22,27.6]){
    f.box(brick,0,y-.35,0,8,.41,7.77)
    f.box(cream,0,y,0,8.37,.39,8.08)
  }
  for(const a of [-1,1])for(const b of [-1,1]){
    f.box(cream,3.77*a,14.5,3.62*b,.82,29,.82)
    f.box(brick,3.77*a,28.5,3.62*b,.9,.41,.9)
  }
  for(let side=0;side<4;side++){
    const g=f.shift(0,0,side*Math.PI/2)
    const d=side%2?3.97:3.8
    for(const y of [18,23])for(const x of [-1.45,1.45]){
      g.front(cream,x,y+1.23,d,2.23,2.8)
      g.front(0x40394a,x,y+1.22,d+.03,1.72,2.55)
      g.quad(0x40394a,[x-.85,y+2.47,d+.03],[x,y+3.41,d+.03],[x+.85,y+2.47,d+.03],[x,y+2.41,d+.03])
      g.front(cream,x,y+1.43,d+.06,.21,2.75)
    }
    g.quad(slate,[-3.7,28,3.7],[3.7,28,3.7],[0,30.5,0],[0,30.5,0],g.light(0,.8,.5))
  }
}

export function monument(world:District,town:Town,i:number,profile:Architecture){
  if(profile.site==='washington'){arch(world,profile);return true}
  if(profile.site==='allSaints')westTower(world,profile)
  if(profile.site!=='eiffel'&&profile.site!=='sydney')return false
  const info=town.buildingInfo?.[i]
  const mark=info?.landmark==null?null:town.landmarks?.[info.landmark]
  if(!mark)return false
  if(profile.site==='sydney')return harbour(world,town,i,mark)
  if(i===mark.building)eiffel(world,mark)
  // Render the mapped masonry bases, first deck (with its open centre)
  // and three pavilions through the ordinary polygon and courtyard path.
  return !!info?.base&&!(info.base===57&&(info.height===61||info.height===64))
}
