import {TILT} from '../shared/play'
import {relief,groundPoint} from './relief'
import type {Town,Point} from '../shared/types'
import {architecture} from './architecture'
import {streetLayout} from './streets'

// The camera never rotates. Rasterise the projected building silhouettes once
// per view height so street text and distant snacks don't sit on roofs. This
// lookup runs identically on the WebGL and software renderers.
export function sightlines(town:Town,racing:boolean){
  town=streetLayout(town)
  const vertical=Math.cos(TILT),{height}=relief(town)
  const dx=Math.ceil(town.radius*1.45)+2,dy=Math.ceil(dx*Math.sin(TILT))+2
  const canvas=document.createElement('canvas')
  canvas.width=2*dx;canvas.height=2*dy
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!
  ctx.translate(dx,dy)
  for(const [i,ring] of town.buildings.entries()){
    if(ring.length<3)continue
    const profile=architecture(town,i)
    const bottom=vertical*profile.base,top=vertical*profile.top
    // Open arches and latticework have genuine views through their centres.
    if(profile.site==='eiffel'||profile.site==='washington')continue
    const rings=[ring,...town.buildingInfo?.[i]?.holes||[]].map(r=>r.map(p=>groundPoint(p,height)))
    ctx.beginPath()
    for(const r of rings){
      if(r.length<3)continue
      ctx.moveTo(r[0].x,r[0].y-top)
      for(const p of r)ctx.lineTo(p.x,p.y-top)
      ctx.closePath()
    }
    ctx.fill('evenodd')
    for(const r of rings){
      let a=r[r.length-1]
      for(const b of r){
        ctx.beginPath()
        ctx.moveTo(a.x,a.y-top);ctx.lineTo(b.x,b.y-top)
        ctx.lineTo(b.x,b.y-bottom);ctx.lineTo(a.x,a.y-bottom)
        ctx.closePath();ctx.fill();a=b
      }
    }
  }
  const pixels=ctx.getImageData(0,0,2*dx,2*dy).data
  const covered=new Uint8Array(dx*dy*4)
  for(let i=0;i<covered.length;i++)covered[i]=pixels[i*4+3]>144?1:0
  canvas.width=canvas.height=0
  return (p:Point)=>{
    const q=groundPoint(p,height)
    return !!covered[(Math.floor(q.y)+dy)*2*dx+Math.floor(q.x)+dx]
  }
}
