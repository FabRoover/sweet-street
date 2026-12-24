import type {Town,BuildingInfo} from '../shared/types.js'
import {position} from '../shared/mercator.js'
import {siteOf} from '../shared/roof-basis.js'
import {contains,measure,type Outline} from './building-data.js'

// France, BD TOPO® v3, Batiment. Request only geometry and useful
// attributes, rounding the bounds outwards rather than disclosing the pin.
const url='https://data.geopf.fr/wfs/ows?service=WFS&version=2.0.0&request=GetFeature'+
  '&typeNames=BDTOPO_V3:batiment&outputFormat=application/json&srsName=EPSG:4326'+
  '&count=1800&propertyName=geometrie,hauteur,nombre_d_etages,materiaux_des_murs,'+
  'materiaux_de_la_toiture,altitude_minimale_sol,altitude_maximale_toit,etat_de_l_objet'
const limit=2_097_152
type Feature={geometry:{type:string;coordinates:number[][][][]};properties:Record<string,unknown>}
type Shape=Outline & ReturnType<typeof measure> & {data:BuildingInfo}
const walls=['','stone','stone','concrete','brick','','wood']
const roofs=['','tiles','slate','zinc','concrete']
// A coarse mainland and Corsica envelope avoids querying the French
// service for London, Barcelona and other nearby cities. Only the
// survey's own polygons determine whether there is actual coverage.
const mainland=[
  {x:-5.2,y:48.8},{x:-1.9,y:49},{x:-2.1,y:49.9},{x:.1,y:49.9},
  {x:1.6,y:51.2},{x:2.85,y:51.2},{x:4.75,y:50.1},{x:6.2,y:49.6},
  {x:8.5,y:49.2},{x:7.7,y:47.2},{x:6.3,y:46.5},{x:7.4,y:45.75},
  {x:7.9,y:43.65},{x:5.5,y:42.85},{x:3.5,y:43},{x:3.4,y:42.25},
  {x:.8,y:42.55},{x:-2,y:43.2},{x:-2.6,y:46.7},{x:-5.2,y:47.75}
]

// Fichiers fonciers Dmatgm and Dmatto codes. Leave ambiguous combinations
// alone so the aerial roof colour is still used for mixed materials.
function material(code:unknown,values:string[]){
  if(typeof code==='string'&&/^[1-6]0$/.test(code))return values[Number(code[0])]||undefined
}
function attributes(p:Feature['properties']){
  if(p.etat_de_l_objet!=='En service')return
  const data:BuildingInfo={}
  const ground=p.altitude_minimale_sol,roof=p.altitude_maximale_toit,eaves=p.hauteur
  // IGN's hauteur normally stops at the gutter. Prefer a surveyed top
  // and ground pair when both are present and consistent with the eaves.
  let h=typeof eaves==='number'?eaves:0
  if(typeof roof==='number'&&typeof ground==='number'&&roof-ground>=h&&(!h||roof-ground<h+20))
    h=roof-ground
  if(h>=2&&h<500)data.height=Math.round(h*10)/10
  const levels=p.nombre_d_etages
  if(typeof levels==='number'&&Number.isInteger(levels)&&levels>0&&levels<=140&&
    (!data.height||data.height>=levels*2.1))data.levels=levels
  const wall=material(p.materiaux_des_murs,walls),cover=material(p.materiaux_de_la_toiture,roofs)
  if(wall)data.material=wall
  if(cover)data.roofMaterial=cover
  if(Object.keys(data).length)return data
}

async function buildings(town:Town,signal:AbortSignal):Promise<Shape[]>{
  const g=town.grid!,r=town.radius
  const [west,north]=position(g,{x:-r,y:-r}),[east,south]=position(g,{x:r,y:r})
  const lo=(v:number)=>Math.floor(v*1000)/1000,hi=(v:number)=>Math.ceil(v*1000)/1000
  if(!contains({ring:mainland},{x:(west+east)/2,y:(north+south)/2},0)&&
    !(west>8.4&&east<9.7&&north<43.1&&south>41.2))return []
  const bbox=[lo(west),lo(south),hi(east),hi(north),'EPSG:4326'].join(',')
  const response=await fetch(url+'&bbox='+bbox,{signal,redirect:'error'})
  if(!response.ok||!response.body||!/^application\/json\b/i.test(response.headers.get('content-type')??'')||
    Number(response.headers.get('content-length'))>limit)return []
  const reader=response.body.getReader(),decoder=new TextDecoder()
  let bytes=0,body=''
  while(true){
    const {done,value}=await reader.read()
    if(done)break
    if((bytes+=value.length)>limit){await reader.cancel();return []}
    body+=decoder.decode(value,{stream:true})
  }
  signal.throwIfAborted()
  const json=JSON.parse(body+decoder.decode())
  if(!Array.isArray(json.features)||json.features.length>1800)return []
  const shapes:Shape[]=[]
  const dx=2*r/(east-west),dy=2*r/(north-south)
  for(const feature of json.features as Feature[]){
    const geometry=feature.geometry
    if(geometry?.type!=='MultiPolygon'||!feature.properties)continue
    const data=attributes(feature.properties)
    if(!data)continue
    for(const polygon of geometry.coordinates){
      if(!polygon.length||polygon.length>24||polygon[0].length>600)continue
      const [ring,...holes]=polygon.map(path=>path.map(([lng,lat])=>({x:(lng-west)*dx-r,y:(north-lat)*dy-r})))
      const bounds=measure(ring)
      if(bounds.area>3&&bounds.area<300000)shapes.push({ring,holes,data,...bounds})
    }
  }
  return shapes
}

// Use overlap of interior samples to distinguish terraced houses. Do not
// infer a single building's features from the closest centroid, a neighbour
// across a party wall or an outbuilding in a courtyard.
function match(roof:Outline,shapes:Shape[]){
  const {minX,minY,maxX,maxY,area}=measure(roof.ring)
  if(area<6)return
  const candidates=shapes.filter(s=>s.maxX>minX&&s.minX<maxX&&s.maxY>minY&&s.minY<maxY)
  if(!candidates.length||candidates.length>48)return
  let n=0
  const counts=new Map<Shape,number>()
  for(let i=0;i<7;i++)for(let j=0;j<7;j++){
    const p={x:minX+(maxX-minX)*(i+.5)/7,y:minY+(maxY-minY)*(j+.5)/7}
    if(!contains(roof,p,0))continue
    n++
    for(const s of candidates){
      if(p.x<s.minX||p.x>s.maxX||p.y<s.minY||p.y>s.maxY)continue
      if(contains(s,p,0))counts.set(s,(counts.get(s)??0)+1)
    }
  }
  if(n<5)return
  const hits=[...counts].filter(([_,count])=>count>=n*.6)
  if(hits.length===1)return hits[0][0].data
}

export async function frenchBuildings(town:Town,signal:AbortSignal){
  if(signal.aborted||!town.grid||!town.buildings.length)return
  const shapes=await buildings(town,AbortSignal.any([signal,AbortSignal.timeout(4800)]))
  if(!shapes.length)return
  const updates=new Map<number,BuildingInfo>()
  town.buildings.forEach((ring,i)=>{
    const info=town.buildingInfo?.[i]??{}
    if(info.base||siteOf(town,info))return
    const data=match({ring,holes:info.holes},shapes)
    if(!data)return
    const change:BuildingInfo={}
    // Keep deliberate multipart silhouettes and any existing roof survey.
    // A vector-tile height of five metres is the usual generic fallback.
    if(info.group==null){
      if(!info.survey&&data.height&&(!info.height||info.height===5||!info.levels&&Math.abs(data.height-info.height)<4))
        change.survey={height:data.height}
      if(data.levels&&!info.levels)change.levels=data.levels
    }
    if(data.material&&!info.material)change.material=data.material
    if(data.roofMaterial&&!info.roofMaterial)change.roofMaterial=data.roofMaterial
    if(Object.keys(change).length)updates.set(i,change)
  })
  if(updates.size)return updates
}
