import * as T from 'three'
import type {Town} from '../shared/types'
import {relief,type Relief} from './relief'
import {padAt,sunlight} from './hillside'

// A river polygon or a single road strip can span dozens of height samples.
// Cut it at grid lines and cell diagonals before lifting the vertices. This
// keeps paint, crossings, kerbs and ground parallel even a few cm apart.
type Vertex=number[]
function groundGeometry(source:T.BufferGeometry,r:number,surface:Relief){
  const {height,step}=surface,shade=sunlight(surface,r)
  const pos=source.getAttribute('position'),ink=source.getAttribute('color')
  const index=source.getIndex()!
  const points:number[]=[],colours:number[]=[],indices:number[]=[]
  const w=ink.itemSize
  const read=(i:number)=>{
    const v=[pos.getX(i),pos.getY(i),pos.getZ(i),ink.getX(i),ink.getY(i),ink.getZ(i)]
    if(w===4)v.push(ink.getW(i))
    return v
  }
  function emit(poly:Vertex[]){
    const start=points.length/3
    for(const p of poly){
      const sunlight=shade(p[0],p[2])-1
      const light=1+sunlight*(p[1]>.09?.59:1)
      points.push(p[0],p[1]+height(p[0],p[2]),p[2])
      colours.push(p[3]*light,p[4]*(1+(light-1)*.92),p[5]*(1+(light-1)*.61))
      if(w===4)colours.push(p[6])
    }
    for(let i=2;i<poly.length;i++)indices.push(start,start+i-1,start+i)
  }
  function cut(poly:Vertex[],axis:number){
    if(poly.length<3)return
    for(;axis<3;axis++){
      let min=Infinity,max=-Infinity
      const value=(p:Vertex)=>axis===0?p[0]+r:axis===1?p[2]+r:p[0]-p[2]
      for(const p of poly){const a=value(p);min=Math.min(min,a);max=Math.max(max,a)}
      const split=(Math.floor((min+.0001)/step)+1)*step
      if(split>=max-.0001)continue
      const a:Vertex[]=[],b:Vertex[]=[]
      let last=poly[poly.length-1],d=value(last)-split
      for(const p of poly){
        const e=value(p)-split
        if(d*e<0){
          const t=d/(d-e),v=last.map((c,i)=>c+(p[i]-c)*t)
          a.push(v);b.push(v)
        }
        if(e<=0)a.push(p)
        if(e>=0)b.push(p)
        last=p;d=e
      }
      cut(a,axis+1);cut(b,axis)
      return
    }
    emit(poly)
  }
  for(let i=0;i<index.count;i+=3)cut([read(index.getX(i)),read(index.getX(i+1)),read(index.getX(i+2))],0)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,w))
  geometry.setIndex(indices)
  return geometry
}

export function drapeTown(model:T.Group,town:Town){
  const surface=relief(town)
  if(!surface.cells)return
  for(const mesh of model.children){
    if(!(mesh instanceof T.Mesh))continue
    const geo=mesh.geometry as T.BufferGeometry
    if(!mesh.userData.occluder){
      mesh.geometry=groundGeometry(geo,town.radius,surface)
      geo.dispose()
      continue
    }
    const p=geo.getAttribute('position')
    const offsets=mesh.userData.building?new Float32Array(p.count):undefined
    const foundations=mesh.userData.foundations??[]
    let current=0,datum=0,founded=false
    for(let i=0;i<p.count;i++){
      if(offsets)while(current<foundations.length&&i>=foundations[current].start){
        const centre=foundations[current++]
        const pad=padAt(town,centre.x,centre.z)
        founded=!!pad?.exposed
        datum=pad?.level??surface.height(centre.x,centre.z)
      }
      const local=surface.height(p.getX(i),p.getZ(i)),base=p.getY(i)
      // A house sits on a horizontal plinth, complete with any exposed
      // basement. Where a landmark has open legs, ground only their feet.
      const elevation=offsets&&(founded||base>.05)?datum:local
      if(offsets)offsets[i]=elevation
      p.setY(i,base+elevation)
    }
    if(offsets)geo.setAttribute('groundY',new T.BufferAttribute(offsets,1))
    delete mesh.userData.foundations
  }
}
