import {classifyRings,type VectorTile} from '@mapbox/vector-tile'
import {clip,contextLines,distance,network,polygon,roundPoint,type Segment} from './maps-graph.js'
import type {Point,Town,BuildingInfo,Landmark} from '../shared/types.js'

export type Tile = {tile:VectorTile; left:number; top:number; width:number}
type Tags=Record<string,number|string|boolean>
const attribution='OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors'
const layers=['transportation','transportation_name','landcover','landuse','water','building','poi','place']
const colours:Record<string,number>={
  white:0xf8f5ed,black:0x363434,grey:0x999b9c,gray:0x999b9c,lightgrey:0xd6d7d7,lightgray:0xd6d7d7,
  darkgrey:0x62666a,brown:0x97654b,lightbrown:0xc1916a,darkbrown:0x77513a,redbrown:0xa75439,
  yellowbrown:0xcfa466,red:0xbc5d48,brick:0xbb674f,yellow:0xe5c477,cream:0xfff1ce,orange:0xe99152,
  beige:0xe3cfaf,sandstone:0xdcc39a,blue:0x6097bc,green:0x6da482,silver:0xbec8cc
}
function facade(value:unknown){
  const key=String(value).toLowerCase().replace(/[-_ ]/g,'')
  if(/^#[a-f0-9]{6}$/.test(key))return parseInt(key.slice(1),16)
  if(Object.hasOwn(colours,key))return colours[key]
}
const places=['attraction','castle','monument','museum','stadium','railway','town_hall','place_of_worship',
  'arts_centre','theatre','university','library','park','garden','square','hospital','marketplace',
  'fountain','viewpoint','zoo','courthouse','school','historic','gallery','art_gallery','memorial']
const proximity=(q:Point)=>Math.hypot(q.x,q.y)

// Widths are cartographic estimates in metres. The vector tiles give us road
// classes and centre lines but no consistent survey of kerb positions.
function street(p:Tags){
  switch(p.class){
    case 'motorway': return {rank:4,width:10}
    case 'trunk': case 'primary': return {rank:0,width:p.oneway?7.2:10}
    case 'secondary': return {rank:0,width:p.oneway?6.7:8.6}
    case 'tertiary': return {rank:0,width:7.4}
    case 'minor': return {rank:0,width:p.oneway?4.9:6}
    case 'track': return {rank:2,width:3.2}
    case 'service': return {rank:2,width:p.service==='alley'?2.9:3.9}
    case 'path':
      if(p.subclass==='pedestrian')return {rank:1,width:5.3}
      if(p.subclass!=='platform'&&p.subclass!=='corridor')return {rank:3,width:p.subclass==='steps'?1.9:2.4}
  }
}
export function extract(tiles:Tile[],radius:number):Town{
  const buildings:Point[][]=[],buildingInfo:BuildingInfo[]=[],parks:Point[][]=[],water:Point[][]=[],plazas:Point[][]=[]
  const roads:Segment[]=[],labels:Segment[]=[],context:Segment[]=[],marks:Landmark[]=[]
  for(const {tile,left,top,width} of tiles){
    const box={left:Math.max(-radius,left),top:Math.max(-radius,top),
      right:Math.min(radius,left+width),bottom:Math.min(radius,top+width)}
    if(box.left>=box.right||box.top>=box.bottom)continue
    for(const key of layers){
      const layer=tile.layers[key]
      if(!layer)continue
      const unit=width/layer.extent
      const project=(p:Point)=>({x:left+p.x*unit,y:top+p.y*unit})
      for(let i=0;i<layer.length;i++){
        const f=layer.feature(i),p=f.properties
        if(f.type===1){
          if(!p.name||p.indoor)continue
          const kind=[p.subclass,p.class].map(String).find(k=>places.includes(k))
          if(!kind)continue
          const name=String(p.name).slice(0,64)
          for(const [pos] of f.loadGeometry()){
            const q=project(pos)
            if(q.x>=box.left&&q.x<box.right&&q.y>=box.top&&q.y<box.bottom)
              marks.push({...roundPoint(q),name,kind})
          }
          continue
        }
        const isLabel=key==='transportation_name'
        if(p.indoor||p.brunnel==='tunnel'||(isLabel&&!p.name))continue
        if(key==='landcover'&&!['grass','wood','wetland'].includes(String(p.class)))continue
        if(key==='landuse'&&!['park','playground','pitch','recreation_ground','forest','grass','cemetery','garden'].includes(String(p.class)))continue
        if(key==='building'&&p.hide_3d)continue
        const [x1,y1,x2,y2]=f.bbox()
        if(left+x2*unit<box.left||left+x1*unit>box.right||top+y2*unit<box.top||top+y1*unit>box.bottom)continue
        if(f.type===2&&(isLabel||key==='transportation')){
          const style=street(p)
          if(!style)continue
          const grade=Number(p.layer)||(p.brunnel==='bridge'?1:0)
          const excluded=style.rank===4||p.access==='no'||p.access==='private'||p.foot==='no'||p.foot==='private'||
            p.foot==='customers'||p.foot==='permit'||p.foot==='destination'||
            p.service==='parking_aisle'||p.service==='driveway'||p.expressway||p.ramp||p.subclass==='cycleway'&&p.foot!=='yes'
          for(const chain of f.loadGeometry()){
            const path=chain.map(project)
            for(let j=1;j<path.length;j++){
              const ends=clip(path[j-1],path[j],box)
              if(!ends||distance(...ends)<.15)continue
              const seg:Segment={a:ends[0],b:ends[1],grade,...style}
              if(isLabel)labels.push({...seg,name:String(p.name).slice(0,64)})
              else if(excluded){
                if(style.rank===0||style.rank===4)context.push(seg)
              }
              else roads.push(seg)
            }
          }
        }else if(f.type===3){
          const building=key==='building',paved=key==='transportation'
          if(paved&&p.class!=='path'&&p.class!=='pier')continue
          if(!building&&!paved&&!['landcover','landuse','water'].includes(key))continue
          // A single vector feature can contain hundreds of separate houses.
          // Keep each polygon paired with its own inner rings and elevation.
          for(const [outer,...inner] of classifyRings(f.loadGeometry())){
            const ring=polygon(outer.map(project),box,building?280:520,building?2.5:6)
            if(!ring.length)continue
            if(building){
              const info:BuildingInfo={}
              const height=Number(p.render_height),base=Number(p.render_min_height)
              if(height>0&&height<=1200)info.height=height
              if(base>0&&base<height)info.base=base
              const colour=facade(p.colour)
              if(colour!==undefined)info.colour=colour
              const holes=inner.map(h=>polygon(h.map(project).reverse(),box,240,2)).filter(h=>h.length)
              if(holes.length)info.holes=holes
              buildings.push(ring);buildingInfo.push(info)
            }else if(paved)plazas.push(ring)
            else if(key==='water')water.push(ring)
            else parks.push(ring)
          }
        }
      }
    }
  }
  // Keep the links to a park or a lane until the graph can tell which
  // crossings serve them and which merely duplicate a street.
  const graph=network(roads,labels)
  const seen=new Set<string>()
  const rank=(p:Landmark)=>places.indexOf(p.kind)+proximity(p)/radius*6
  const landmarks=marks.sort((a,b)=>rank(a)-rank(b)).filter(p=>{
    if(seen.has(p.name))return false
    seen.add(p.name);return true
  }).slice(0,60)
  // Detached staircases, doorways and pavement fragments do not describe
  // the surrounding road layout. Keep real detached streets for coverage.
  const background=graph.context.filter(e=>e.width>=4||e.kind==='road'&&e.name)
  return {...graph,context:[...contextLines(context,labels),...background],parks,plazas,water,buildings,buildingInfo,
    landmarks,radius,attribution}
}
