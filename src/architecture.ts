import type { Landmark, Point, Town } from '../shared/types'
import { siteOf, type Site } from '../shared/roof-basis'
import { roofAxis } from './streets'

type Axis = ReturnType<typeof roofAxis>
type Form = 'flat'|'gabled'|'hipped'|'barrel'|'dome'|'pyramidal'
type Style = 'standard'|'glass'|'church'|'civic'|'market'|'opera'|'vault'|'portico'
export type Architecture = {
  wall:number;roof:number;base:number;top:number;eave:number
  form:Form;style:Style;site:Site;levels:number;axis:Axis
  steps?:[number,number,number,number,number][]
}

const elevation=(h:number)=>h<=25?h:25+25*(1-Math.exp(-(h-25)/25))
const masonry:Record<string,number>={
  brick:0xbc7053,red_brick:0xbb5e49,sandstone:0xdec6a0,limestone:0xf1e3cd,marble:0xf7efe4,
  concrete:0xd5d3c7,plaster:0xf5e6cc,stucco:0xf0dfca,glass:0x82bcce,stone:0xd6c3aa,
  wood:0xb07b57,timber:0xb6835b,steel:0x8c9fa8,metal:0x899faa,
  slate:0x62788e,tiles:0xc47151,roof_tiles:0xc47151,tile:0xc47151,copper:0x70a79d,
  zinc:0x93a2ac,lead:0x79828c,thatch:0xba995d,grass:0x81b16b,asphalt:0x6e7386
}
function tint(stone:number,colour:number|undefined,amount:number) {
  if(colour==null)return stone
  const mix=(s:number)=>Math.round(amount*((colour>>s)&255)+(1-amount)*((stone>>s)&255))
  return (mix(16)<<16)|(mix(8)<<8)|mix(0)
}

function crossRidge(axis:Axis) {
  const {c,s,u0,u1,v0,v1}=axis
  Object.assign(axis,{c:s,s:-c,u0:-v1,u1:-v0,v0:u0,v1:u1})
}

const profiles=new WeakMap<Town,Architecture[]>()
export function architecture(town:Town,index:number):Architecture {
  let cache=profiles.get(town)
  if(!cache){cache=[];profiles.set(town,cache)}
  if(cache[index])return cache[index]
  const ring=town.buildings[index],info=town.buildingInfo?.[index]??{}
  const axis=roofAxis(ring),length=axis.u1-axis.u0,width=axis.v1-axis.v0
  const bottom=info.base||0,site=siteOf(town,info),kind=info.kind||''
  const survey=!site&&info.group==null&&!bottom?info.survey:undefined
  const raw=survey?.height||info.height||(info.levels?info.levels*3.3:2.5)
  const top=site==='eiffel'?raw*190/330:elevation(Math.max(.5,raw))
  const base=Math.max(0,Math.min(top-.05,site==='eiffel'?bottom*190/330:elevation(bottom)))
  const rise=top-base
  const material=info.material?.toLowerCase()||''
  let style:Style=material==='glass'?'glass':
    kind==='place_of_worship'?'church':
    kind==='marketplace'?'market':
    /^(museum|gallery|courthouse|library|town_hall|arts_centre|theatre)$/.test(kind)?'civic':'standard'
  const forms:Record<string,Form>={gabled:'gabled',gable:'gabled',hipped:'hipped',hip:'hipped',
    pyramidal:'pyramidal',dome:'dome',round:'barrel',barrel:'barrel',flat:'flat'}
  let form:Form=forms[info.roofShape||'']??survey?.form??'flat'
  const tall=raw>18
  let wall=tint(tall?0xe5e7da:raw<9?0xffdeba:0xffeac9,info.colour??masonry[material],.62)
  let roof=raw<=7?0xd28467:raw<=12?0xc77768:raw<=18?0x6997aa:raw<=25?0x6a83a4:0x787b9d
  let roofRise=Math.min(width*.31,rise*.32,5)
  if(survey?.rise&&form===survey.form){
    roofRise=top-elevation(raw-survey.rise)
    if(survey.cross)crossRidge(axis)
  }
  if(style==='church'||style==='civic'){roof=0x667f92;wall=tint(0xecdac3,info.colour,.56)}
  if(style==='glass')roof=0x6c9baa

  // Historic England entries 1066949, 1066487, 1066392, 1357231, 1357360.
  // Match substructures by their mapped levels and dimensions, never a
  // tile feature index. A clipped or incomplete part retains its outline.
  if(site==='covent'){
    wall=0xe8c896;roof=0x557e86;style='market'
    if(bottom>=10&&length>42&&width<9){
      style='vault';roof=0x94d5e5
      if(width>4.5){form='barrel';roofRise=rise*.97}
    }else if(bottom>=5&&length>65&&width>7){
      form='hipped';roofRise=rise*.78
    }else if(bottom===0&&length<8.3&&width>5.4&&raw>8){
      form='pyramidal';roofRise=2.23
    }else if(bottom===4&&raw===10&&width>8&&length<11.5){
      form='gabled';roofRise=1.95
    }else if(raw===13&&bottom===8&&length>45){
      form='gabled';roofRise=2.3;roof=0x82b9c8;style='vault'
    }
  }else if(site==='paul'){
    wall=0xc77b56;roof=0x52677b;style='church'
    if(bottom>=10&&width>12&&length>30){
      form='gabled';roofRise=rise*.94;wall=0xf3e2c2
    }else if(bottom>=9&&length>15&&width<9){
      style='portico';wall=0xf4e7ce;roof=0xefe1c4
    }
  }else if(site==='royal'){
    wall=0xf0e5d2;roof=0x7c8fa5;style='opera'
    if(info.colour===0x5a81a0||material==='glass'){
      style='glass';roof=0x79c0d4;wall=0x92baca
      if(bottom>10&&width>11){form='barrel';roofRise=rise*.94;style='vault'}
    }else if(length>20&&length<31&&width>4&&width<8&&bottom===18){
      style='portico';form='gabled';wall=0xffefd3;roof=0x74929d;roofRise=rise*.78
      // The pediment spans the long facade, with its ridge running back.
      crossRidge(axis)
    }else if(info.colour!=null)wall=tint(wall,info.colour,.73)
  }else if(site==='museum'){
    wall=0xc66c50;roof=0x5b7d87
    if(bottom===8&&width>10&&width<14&&length>30){
      form='barrel';roofRise=rise*.88;style='vault';roof=0x91c7d5;wall=0xfce6c4
    }else if(info.colour===0x5a81a0){
      style='glass';roof=0x7eb1c5;wall=0x82b5c6
    }
  }else if(site==='washington'){wall=0xfff2d8;roof=0xd4cdbd;style='civic'}
  else if(site==='eiffel'){
    wall=bottom===0?0xae9584:0x895336;roof=bottom===0?0x96684c:raw===61?0xcb9862:0x946447
  }
  wall=tint(wall,masonry[material],info.colour==null?.57:0)
  const sampled=(!site&&!info.roofMaterial)?info.imageColour:undefined
  roof=tint(roof,info.roofColour??masonry[info.roofMaterial||'']??sampled,.88)
  const eave=form==='flat'?top:top-Math.min(rise*.98,roofRise)
  const levels=Math.min(8,Math.max(1,Math.round(info.levels||(eave-base)/3.45)))
  const steps=form==='flat'?survey?.steps?.map(([u,v,w,d,h]):[number,number,number,number,number]=>
    [u,v,w,d,elevation(h)]):undefined
  return cache[index]={wall,roof,top,base,eave,form,style,site,levels,axis,steps}
}

export function roofHeight(profile:Architecture,p:Point) {
  const {form,axis:{c,s,u0,u1,v0,v1},eave,top}=profile
  if(form==='flat')return top
  const w=Math.max(.01,u1-u0),d=Math.max(.01,v1-v0)
  const u=Math.abs((2*(c*p.x+s*p.y)-u1-u0)/w)
  const v=Math.abs((2*(c*p.y-s*p.x)-v1-v0)/d)
  const factor=form==='gabled'?1-v:form==='hipped'?Math.min(1-v,(1-u)*w/d):
    form==='pyramidal'?1-Math.max(u,v):Math.sqrt(Math.max(0,1-v*v-(form==='dome'?u*u:0)))
  return eave+(top-eave)*Math.max(0,factor)
}

export function landmarkHeight(town:Town,landmark:Landmark):number {
  if(landmark.name==='Tour Eiffel'||landmark.name==='Eiffel Tower')return 190
  const id=town.landmarks?.indexOf(landmark)??-1
  let top=0
  for(const [i,info] of (town.buildingInfo||[]).entries()){
    if(i===landmark.building||(id>=0&&info.landmark===id)||
       (landmark.building!=null&&info.group===landmark.building)){
      const profile=architecture(town,i)
      top=Math.max(top,profile.top,...(profile.steps?.map(step=>step[4])??[]))
    }
  }
  return top
}
