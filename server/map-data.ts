import {classifyRings,type VectorTile} from '@mapbox/vector-tile'
import {clip,contextLines,distance,network,polygon,roundPoint,type Segment} from './maps-graph.js'
import type {Point,Town,BuildingInfo,Street} from '../shared/types.js'
import {architecture,identifyBuildings,placeKind,type Outline,type SourcePlace} from './building-data.js'

export type Tile = {tile:VectorTile; left:number; top:number; width:number}
type Tags=Record<string,number|string|boolean>
const attribution='OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors'
const layers=['transportation','transportation_name','landcover','landuse','water','building','poi','place']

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
// Visual attributes only. A bridge can have an explicit layer of zero, and
// a non-zero layer need not mean a bridge (e.g. a road on an embankment).
function surface(p:Tags):Street['surface']{
  if(p.subclass==='steps'||p.subclass==='crossing')return p.subclass
  if(p.surface==='paved'||p.surface==='unpaved')return p.surface
}
export function extract(tiles:Tile[],radius:number):Town{
  const buildingInfo:BuildingInfo[]=[],parks:Point[][]=[],water:Point[][]=[],plazas:Point[][]=[]
  const waterHoles:NonNullable<Town['waterHoles']>={}
  const roads:Segment[]=[],labels:Segment[]=[],context:Segment[]=[],marks:SourcePlace[]=[]
  const parts:Outline[]=[],shells:Outline[]=[]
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
          const kind=placeKind(p)
          if(!kind)continue
          const name=String(p.name).slice(0,64)
          for(const [pos] of f.loadGeometry()){
            const q=project(pos)
            if(q.x>=box.left&&q.x<box.right&&q.y>=box.top&&q.y<box.bottom)
              marks.push({...roundPoint(q),name,kind,id:f.id})
          }
          continue
        }
        const isLabel=key==='transportation_name'
        if(p.indoor||p.brunnel==='tunnel'||(isLabel&&!p.name))continue
        if(key==='landcover'&&!['grass','wood','wetland'].includes(String(p.class)))continue
        if(key==='landuse'&&!['park','playground','pitch','recreation_ground','forest','grass','cemetery','garden'].includes(String(p.class)))continue
        const [x1,y1,x2,y2]=f.bbox()
        if(left+x2*unit<box.left||left+x1*unit>box.right||top+y2*unit<box.top||top+y1*unit>box.bottom)continue
        if(f.type===2&&(isLabel||key==='transportation')){
          const style=street(p)
          if(!style)continue
          const grade=Number(p.layer)||(p.brunnel==='bridge'?1:0)
          const finish=surface(p)
          const excluded=style.rank===4||p.access==='no'||p.access==='private'||p.foot==='no'||p.foot==='private'||
            p.foot==='customers'||p.foot==='permit'||p.foot==='destination'||
            p.service==='parking_aisle'||p.service==='driveway'||p.expressway||p.ramp||p.subclass==='cycleway'&&p.foot!=='yes'
          for(const chain of f.loadGeometry()){
            const path=chain.map(project)
            for(let j=1;j<path.length;j++){
              const ends=clip(path[j-1],path[j],box)
              if(!ends||distance(...ends)<.15)continue
              const seg:Segment={a:ends[0],b:ends[1],grade,...style}
              if(p.brunnel==='bridge')seg.bridge=true
              if(finish)seg.surface=finish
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
              const holes=inner.map(h=>polygon(h.map(project).reverse(),box,240,2)).filter(h=>h.length)
              const outline={ring,holes,id:f.id}
              const info=architecture(p)
              if(p.hide_3d){
                // A cropped shell, courtyard or elevated structure cannot
                // safely stand in for missing ground-level building parts.
                const complete=!inner.length&&!p.bridge&&!p.brunnel&&Number(p.layer??0)===0&&
                  Number(p.render_min_height??p.min_height??0)===0&&
                  ![p.class,p.subclass,p.building,p['building:part'],p.man_made].some(v=>v==='bridge'||v==='roof')&&
                  ring.every(q=>q.x>box.left+.06&&q.x<box.right-.06&&q.y>box.top+.06&&q.y<box.bottom-.06)
                shells.push({...outline,facade:info,complete});continue
              }
              parts.push(outline)
              if(holes.length)info.holes=holes
              buildingInfo.push(info)
            }else if(paved)plazas.push(ring)
            else if(key==='water'){
              // Oceans often span the whole tile. Their inner contours
              // are the only geometry separating an island from the sea.
              const islands=inner.map(h=>polygon(h.map(project).reverse(),box,520,2)).filter(h=>h.length)
              if(islands.length)waterHoles[water.length]=islands
              water.push(ring)
            }
            else parks.push(ring)
          }
        }
      }
    }
  }
  // Keep the links to a park or a lane until the graph can tell which
  // crossings serve them and which merely duplicate a street.
  const graph=network(roads,labels)
  // Detached staircases, doorways and pavement fragments do not describe
  // the surrounding road layout. Keep real detached streets for coverage.
  const background=graph.context.filter(e=>e.width>=4||e.kind==='road'&&e.name)
  graph.context=[...contextLines(context,labels),...background]
  const landmarks=identifyBuildings(parts,shells,buildingInfo,marks,radius,graph)
  const buildings=parts.map(p=>p.ring)
  return {...graph,parks,plazas,water,buildings,buildingInfo,
    ...(Object.keys(waterHoles).length?{waterHoles}:{}),landmarks,radius,attribution}
}
