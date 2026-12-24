import type { Landmark, Point, Town } from '../shared/types'
import { siteOf, type Site } from '../shared/roof-basis'
import { roofAxis } from './streets'
import { platform } from './harbour'
import { landmarkShapes,type Detail } from './landmark-shapes'

type Axis = ReturnType<typeof roofAxis>
type Form = 'flat'|'gabled'|'hipped'|'barrel'|'dome'|'pyramidal'|'mansard'|'gambrel'|'skillion'
type Style = 'standard'|'glass'|'church'|'civic'|'market'|'opera'|'vault'|'portico'
export type Architecture = {
  wall:number;roof:number;base:number;top:number;eave:number
  form:Form;style:Style;site:Site;levels:number;axis:Axis
  perimeter?:boolean;detail?:Detail
  steps?:[number,number,number,number,number][]
}

// Preserve the ratio between real heights, including stacked building parts.
// The upper bound protects the map camera from spurious kilometre-high roofs.
const elevation=(h:number)=>Math.min(900,h)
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

// Local accents are a fallback, never a replacement for mapped materials.
// Match the map centre in the same z14 Mercator grid as the road geometry.
export type DistrictStyle='london'|'paris'|'barcelona'|'manhattan'|''
export function districtStyle(town:Town):DistrictStyle{
  const g=town.grid
  if(!g)return ''
  const near=(x:number,y:number,r:number)=>Math.abs(g.x-x)+Math.abs(g.y-y)<r
  if(near(8186.4,5447.8,15))return 'london'
  if(near(8296.4,5636.4,7))return 'paris'
  if(near(8290.5,6119.1,5))return 'barcelona'
  if(near(4824.3,6159,9))return 'manhattan'
  return ''
}

const profiles=new WeakMap<Town,Architecture[]>()
export function architecture(town:Town,index:number):Architecture {
  let cache=profiles.get(town)
  if(!cache){cache=[];profiles.set(town,cache)}
  if(cache[index])return cache[index]
  const ring=town.buildings[index],info=town.buildingInfo?.[index]??{}
  const axis=roofAxis(ring),length=axis.u1-axis.u0,width=axis.v1-axis.v0
  const detail=landmarkShapes(town).get(index)
  const bottom=detail?.foundation?0:info.base||0,site=siteOf(town,info),kind=info.kind||''
  const survey=!site&&info.group==null&&!bottom?info.survey:undefined
  const raw=site==='allSaints'?info.survey?.height||14:
    survey?.height||detail?.hallHeight||info.height||(info.levels?info.levels*3.3:2.5)
  const top=elevation(Math.max(.5,raw))
  const base=Math.max(0,Math.min(top-.05,elevation(bottom)))
  const rise=top-base
  const material=info.material?.toLowerCase()||''
  let style:Style=material==='glass'?'glass':
    /^(place_of_worship|church|chapel|cathedral)$/.test(kind)?'church':
    kind==='marketplace'?'market':
    /^(museum|gallery|courthouse|library|town_hall|arts_centre|theatre)$/.test(kind)?'civic':'standard'
  const forms:Record<string,Form>={gabled:'gabled',gable:'gabled',hipped:'hipped',hip:'hipped',
    half_hipped:'hipped',mansard:'mansard',gambrel:'gambrel',skillion:'skillion',
    pyramidal:'pyramidal',dome:'dome',round:'barrel',barrel:'barrel',flat:'flat'}
  const shape=info.roofShape||''
  let form:Form=Object.hasOwn(forms,shape)?forms[shape]:survey?.form??'flat'
  // Only infer a pitch for likely houses with no measured profile, explicit
  // roof shape, upper parts or courtyard. Keep the recorded ridge height.
  if(!site&&!shape&&!survey&&!bottom&&info.group==null&&!info.holes?.length&&
    width>4&&width<17&&raw>4&&raw<=13&&/^(house|terrace|detached)$/.test(kind))
    form=kind==='detached'?'hipped':'gabled'
  const area=districtStyle(town)
  // In central Paris many building surveys supply only the overall ridge
  // height. Infer the two slopes of a zinc roof within that height when
  // there are no mapped roof parts or measured decks to contradict it.
  const parisRoof=area==='paris'&&!site&&!detail&&!shape&&!survey?.form&&!survey?.steps?.length&&
    !bottom&&info.group==null&&width>=7&&(width<60||kind==='hotel'||!!info.holes?.length)&&
    raw>=13&&raw<33&&(style==='standard'||kind==='museum')&&
    !/^(industrial|garage|warehouse|school|tower)$/.test(kind)
  if(parisRoof)form='mansard'
  // A single ridge across a large irregular courtyard would run through
  // the middle of the open court. Fold the roof around each edge instead.
  const perimeter=parisRoof&&(ring.length>4||!!info.holes?.length||width>20)
  const tall=raw>18
  let wall=tint(tall?0xe5e7da:raw<9?0xffdeba:0xffeac9,info.colour??masonry[material],.62)
  if(!site&&info.colour==null&&!material){
    // A neighbourhood palette only fills gaps. Avoid colour changes at
    // arbitrary tile and component boundaries by using the main outline.
    const main=town.buildings[info.group??index]??ring,a=main[0],b=main[1]
    const choice=Math.round(Math.hypot(a.x-b.x,a.y-b.y)*2)%4
    if(area==='london'){
      const terraces=[0xfbe3c8,0xf7e7c1,0xe8b692,0xf1d8c6]
      wall=raw<17?terraces[choice]:[0xdc9773,0xe3b790,0xc98665,0xf7debd][choice]
    }
    if(area==='manhattan')wall=[0xcd8060,0xd6987c,0xe2b593,0xecbe99][choice]
    if(area==='paris')wall=[0xf2debc,0xf8e7d1,0xf9ead0,0xeadabc][choice]
    if(area==='barcelona')wall=[0xffd79e,0xf1b490,0xffe4b0,0xf5c4a6][choice]
  }
  let roof=raw<=7?0xd28467:raw<=12?0xc77768:raw<=18?0x6997aa:raw<=25?0x6a83a4:0x787b9d
  let roofRise=Math.min(width*.31,rise*.32,form==='mansard'?3.9:5)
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
  }else if(site==='garnier'){
    // Garnier's domed side pavilions and auditorium, slate stage roof
    // and small lantern have separate surveyed outlines and elevations.
    wall=0xffdfab;roof=0x526277;style='opera'
    if(ring.length>=12&&bottom>0&&rise<=10){
      form='dome';roofRise=rise*.94;roof=0x4da699;style='vault'
    }else if(ring.length===4&&bottom>23&&rise>=15){
      form='gabled';roofRise=rise*.54;roof=0x617481
    }else if(bottom>=48){
      roof=0xefba4c;wall=0xe9ae5f;style='vault'
    }else if(ring.length>=12&&bottom>=25)wall=0x72afa5
  }else if(site==='drury'){
    // Historic England 1357276, Catherine Street portico and Russell Street arcade.
    wall=info.colour??0xf5e6ca;roof=0x626987;style='civic'
    if(bottom===5&&width<5)style='portico'
    if(bottom===15&&width<10&&length>22){
      form='gabled';crossRidge(axis);roofRise=rise*.95;wall=0xf8e7c2
    }
  }else if(site==='allSaints'){
    wall=0xdcac7b;roof=0x627187;form='gabled';roofRise=Math.min(5.2,rise*.36)
  }else if(site==='bobst'){
    wall=0xb56049;roof=0x988a82
  }else if(site==='sydney'){
    wall=0xe1ad87;roof=0xfff3d6
  }else if(site==='washington'){wall=0xfff2d8;roof=0xd4cdbd;style='civic'}
  else if(site==='eiffel'){
    wall=bottom===0?0xae9584:0x895336;roof=bottom===0?0x96684c:raw===61?0xcb9862:0x946447
  }
  if(!site&&detail){
    if(detail.use==='sanctuary'||detail.use==='tower'){
      style='church'
      wall=tint(0xf0dcb9,info.colour,.72)
      roof=0x657988
    }else if(detail.use==='monument'){
      style='civic'
      wall=tint(0xf0d7ae,info.colour,.69)
      roof=0xc09a77
    }else if(detail.use==='keep'){
      style='civic'
      wall=tint(0xe5d8bc,info.colour,.78)
      roof=0x636879
    }else if(detail.use==='structure'){
      wall=tint(0xe5dbcd,info.colour,.75)
    }else if(detail.use==='hall'&&style==='standard'&&/^(civic|government|train_station)$/.test(kind)){
      style='civic'
    }
    if(detail.form){
      form=detail.form
      if(form==='dome')roof=detail.pointed?0xc36646:0x87a0a9
      if(form==='pyramidal')roof=0x48677c
      if(form==='gabled'&&detail.use==='sanctuary')roof=0x687c90
      roofRise=detail.rise??roofRise
    }
    if(detail.alabaster){
      wall=tint(0xfff2d9,info.colour,.82)
      roof=0xf4ecde
    }
    if(detail.spire||detail.taper||detail.tracery)roof=tint(wall,0x966236,.28)
    if(detail.hallHeight)roof=tint(wall,0xbd7850,.55)
  }
  if(!site&&shape&&info.roofRise&&!detail?.rise&&info.roofRise>0&&info.roofRise<=rise)
    roofRise=info.roofRise
  wall=tint(wall,masonry[material],info.colour==null?.57:0)
  const sampled=(!site&&!info.roofMaterial&&(!detail||!base)&&!detail?.spire&&!detail?.alabaster&&!detail?.tracery)?info.imageColour:undefined
  roof=tint(roof,info.roofColour??masonry[info.roofMaterial||'']??sampled,.88)
  const eave=form==='flat'?top:top-Math.min(rise*.98,roofRise)
  const levels=Math.min(80,Math.max(1,Math.round(info.levels&&info.levels<=rise/2&&info.levels>=rise/6?
    info.levels:(eave-base)/3.45)))
  const steps=form==='flat'?survey?.steps?.map(([u,v,w,d,h]):[number,number,number,number,number]=>
    [u,v,w,d,elevation(h)]):undefined
  return cache[index]={wall,roof,top,base,eave,form,style,site,levels,axis,steps,perimeter,detail}
}

export function roofHeight(profile:Architecture,p:Point) {
  const {form,axis:{c,s,u0,u1,v0,v1},eave,top}=profile
  if(form==='flat')return top
  const w=Math.max(.01,u1-u0),d=Math.max(.01,v1-v0)
  const u=Math.abs((2*(c*p.x+s*p.y)-u1-u0)/w)
  const offset=(2*(c*p.y-s*p.x)-v1-v0)/d,v=Math.abs(offset)
  if(form==='skillion')return eave+(top-eave)*Math.min(1,Math.max(0,.5-.5*offset))
  if(form==='mansard'||form==='gambrel'){
    const edge=form==='mansard'?Math.min(1-v,(1-u)*w/d):1-v
    return eave+(top-eave)*Math.max(0,Math.min(edge*2.5,.70+.30*edge))
  }
  const factor=form==='gabled'?1-v:form==='hipped'?Math.min(1-v,(1-u)*w/d):
    form==='pyramidal'?1-Math.max(u,v):Math.sqrt(Math.max(0,1-v*v-(form==='dome'?u*u:0)))
  return eave+(top-eave)*Math.max(0,factor)
}

export function landmarkHeight(town:Town,landmark:Landmark):number {
  if(landmark.name==='Tour Eiffel'||landmark.name==='Eiffel Tower')return 330
  const id=town.landmarks?.indexOf(landmark)??-1
  let top=0
  for(const [i,info] of (town.buildingInfo||[]).entries()){
    if(i===landmark.building||(id>=0&&info.landmark===id)||
       (landmark.building!=null&&info.group===landmark.building)){
      const profile=architecture(town,i)
      if(profile.site==='allSaints')return 30.5
      if(profile.site==='sydney'&&platform(landmark,town.radius))return 67
      top=Math.max(top,profile.top,...(profile.steps?.map(step=>step[4])??[]))
    }
  }
  return top
}
