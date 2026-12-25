import type { Architecture } from './architecture'
import type { Frame, XYZ } from './town-geometry'

const ivory=0xffefcc,stone=0xe7bc89,shade=0x906041,night=0x302c45,gold=0xffc239

export function pilaster(g:Frame,x:number,z:number,w:number,y:number,h:number){
  g.box(0xfbedd0,x,y+h*.5,z,w*.73,h,w*.73)
  for(const k of [.04,.96])g.box(0xffefd4,x,y+h*k,z,w,h*.085,w)
}

export function arc(g:Frame,x:number,y:number,z:number,w:number,h:number,ink:number,light:number){
  const r=Math.min(w*.5,h*.44),mid=y+h-r
  g.front(ink,x,(y+mid)/2,z,w,mid-y,light)
  const center=g.vertex(x,mid,z,ink,light)
  for(let i=0;i<=8;i++){
    const theta=Math.PI*i/8
    const n=g.vertex(x+w*.5*Math.cos(theta),mid+r*Math.sin(theta),z,ink,light)
    if(i)g.batch.index.push(center,n-1,n)
  }
}

// A finial and a pair of gilded leaves at a projecting end bay. Keep the
// relief inside the height of the pitched roof even on very short wings.
function crest(g:Frame,x:number,y:number,w:number,h:number){
  const a=g.shift(x,-.65)
  a.box(shade,0,y+h*.09,0,w*.85,h*.18,1.6)
  a.box(gold,0,y+h*.2,0,w*.73,h*.09,1.2)
  for(const s of [-1,1]){
    const pt=(u:number,v:number,z:number):XYZ=>[s*w*u,y+h*v,z]
    a.quad(0xffac1e,pt(0,.26,0),pt(.36,.54,.04),pt(.48,.94,-.17),pt(.09,.68,.26),.78,1.36)
    a.quad(0xffed94,pt(.05,.25,.1),pt(.4,.4,-.1),pt(.38,.61,.04),pt(.04,.48,.35),.76,1.16)
  }
  a.oval(0xfabc32,0,y+h*.49,.37,w*.14,h*.32,w*.16,6,4)
  a.oval(0xffdf5f,0,y+h*.85,.37,w*.094,h*.09,w*.1,6,4)
}

// All dimensions are local to a real wall segment. Step the trim along the
// footprint instead of stretching a single portico across several wings.
export function arcadeFace(g:Frame,len:number,p:Architecture,top:number,light:number){
  const {detail,base,axis}=p
  const role=detail?.hall,h=top-base
  if(role==='dome'||h<.65||len<.55)return true
  const gilt=detail?.gilded
  function band(k:number,colour:number,height:number,depth:number){
    g.box(colour,0,base+h*k,depth*.23,len+.07,height,depth)
  }
  if(role==='lantern'){
    band(.23,gold,h*.14,.48)
    band(.9,0xffd86a,h*.17,.55)
    if(len>1&&h>2){
      arc(g,0,base+h*.3,.12,len*.62,h*.52,night,light)
      g.front(gold,-len*.43,base+h*.53,.2,.26,h*.68,light)
    }
    return true
  }
  if(role==='drum'||role==='pavilion'){
    const tiers=base?1:Math.min(3,Math.max(1,Math.round(h/10)))
    const dy=h/tiers
    for(let j=0;j<tiers;j++){
      const k=base+j*dy
      band((j+.88)/tiers,shade,.43,.52)
      band((j+.94)/tiers,ivory,.6,.75)
      if(len>1.35&&dy>3){
        const w=Math.min(3.8,len*.78)
        arc(g,0,k+dy*.15,.07,w,dy*.67,ivory,light)
        arc(g,0,k+dy*.19,.13,w*.73,dy*.57,night,light)
        g.front(0x64859b,0,k+dy*.39,.17,w*.55,dy*.35,light)
        g.front(gilt?gold:ivory,-len*.45,k+dy*.48,.18,.21,dy*.77,light)
      }
    }
    return true
  }
  if(role==='ridge'){
    band(.94,ivory,.56,.7)
    if(h>6&&len>3){
      const n=Math.max(1,Math.round(len/5.3))
      for(let i=0;i<n;i++){
        const x=((i+.5)/n-.5)*len
        arc(g,x,top-h*.48,.09,len/n*.55,h*.32,shade,light)
        arc(g,x,top-h*.45,.15,len/n*.43,h*.26,night,light)
      }
    }
    return true
  }
  if(role!=='wing'||h<9||p.levels>2)return false
  if(len<3.8)return true
  // The short end of a stepped nave gets the deepest loggia. Keep long
  // side walls lighter, both visually and in the number of projections.
  const end=Math.abs(g.c*axis.c+g.s*axis.s)<.32
  const ornate=len>=8&&len<74&&(end||h>13&&len>=15)
  const n=Math.max(1,Math.min(25,Math.round(len/(ornate?5:6.4))))
  const pitch=(len-.65)/n
  const lower=h*.37,upper=h*.42,depth=ornate?.98:.54
  g.front(shade,0,base+lower-.16,.09,len,.95,light)
  if(ornate)g.front(0x654336,0,base+lower+upper*.5,.1,len-.5,upper,light)
  for(let j=0;j<n;j++){
    const x=(j+.5-n*.5)*pitch
    const w=pitch*(ornate?.8:.62)
    arc(g,x,base+.1,.12,w+.5,lower*.94,ivory,light)
    arc(g,x,base+.1,.17,w,lower*.85,shade,light)
    arc(g,x,base+.1,.23,w*.86,lower*.8,night,light)
    g.front(0x6d635e,x,base+lower*.24,.27,w*.67,lower*.45,light)
    g.front(stone,x,base+lower*.24,.3,.15,lower*.45,light)
    const y=base+lower
    arc(g,x,y+.1,.18,w,upper*.91,ornate?night:ivory,light)
    arc(g,x,y+.13,.22,w*.77,upper*.82,ornate?0x493b44:night,light)
    g.front(ornate?0x856452:0x5b8093,x,y+upper*.32,.26,w*.56,upper*.55,light)
    if(ornate){
      for(const k of [-1,1]){
        pilaster(g,x+k*pitch*.37,depth,.94,y,upper)
        if(gilt)g.box(0xffce65,x+k*pitch*.37,y+upper*.87,depth,.82,.42,.85)
      }
      g.oval(gilt?gold:stone,x,base+h*.875,.4,.7,.73,.38,6,3)
    }else g.front(ivory,x-pitch*.45,y+upper*.5,.32,.46,upper,light)
  }
  for(const k of [.37,.79,.97]){
    band(k-.032,shade,.5,depth*1.46)
    band(k,ivory,Math.min(.77,h*.047),depth*2.03)
  }
  if(ornate){
    g.front(gilt?0xb96b22:shade,0,base+h*.88,.14,len-.15,h*.106,light)
    band(.43,ivory,.36,depth*2.13)
    if(gilt&&end&&p.form==='mansard'){
      band(.82,gold,.3,1.3)
      band(.94,gold,.3,1.3)
      for(const z of [.55,1.05,1.55])g.box(stone,0,(2-z)*.24,z,len,.44,.74)
    }
    for(let k=0;k<=n*3;k++)g.front(ivory,pitch*(k/3-n*.5),base+h*.40,depth*1.14,.3,h*.055,light)
    if(gilt&&end&&p.form==='mansard'&&p.top-top>2.5){
      if(n<=3)crest(g,0,top,Math.min(6,len*.55),(p.top-top)*.98)
      else for(let i=0;i<=n;i++){
        const x=(i/n-.5)*(len-1.45)
        g.box(stone,x,top+.49,.02,1.1,1.15,1.1)
        g.oval(0xffce53,x,top+1.41,.02,.48,.73,.48,6,3)
      }
    }
  }
  return true
}
