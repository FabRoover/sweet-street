import * as T from 'three'
import { makeFigure,disposeAvatar } from './figures'
import { guest, type Guest } from './parade'
import type { Look } from '../shared/look'

// Render a still from the actual animated mesh. A small software depth buffer
// works in Canvas mode too and never consumes a second WebGL context on phones.
const size=384
const cache=new Map<string,{image:HTMLCanvasElement,url?:string}>()
export function render(group:T.Group,full:boolean,smallItem=false,angle=full?.34:-.146,large=false) {
  group.rotation.y=angle
  group.rotation.x=large?.13:full?.39:.298
  group.updateMatrixWorld()
  const bounds=new T.Box3().setFromObject(group,true)
  const centre=full?(bounds.max.y+bounds.min.y)/2:(bounds.max.y+.602)/2
  const span=Math.max(smallItem?0:1.47,2*(bounds.max.y-centre),bounds.max.x-bounds.min.x)*1.075
  const zoom=size/span
  const depth=new Float32Array(size*size).fill(-Infinity)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d')!
  const image=ctx.createImageData(size,size),pixels=image.data
  const v=new T.Vector3(),n=new T.Vector3()
  const sun=new T.Vector3(-.55,.74,.53).normalize()
  const srgb=(linear:number)=>255*Math.min(1,linear<=.0031308?linear*12.92:1.055*linear**(1/2.4)-.055)
  group.traverseVisible(mesh=>{
    if(!(mesh instanceof T.Mesh))return
    const geometry=mesh.geometry as T.BufferGeometry
    const {position,normal,color}=geometry.attributes,index=geometry.index!.array
    const vertices=new Float32Array(position.count*6)
    for(let j=0;j<position.count;j++){
      v.fromBufferAttribute(position,j).applyMatrix4(mesh.matrixWorld)
      n.fromBufferAttribute(normal,j).transformDirection(mesh.matrixWorld)
      const light=.71+.14*n.y+.52*Math.max(0,n.dot(sun))+.121*n.z
      const i=6*j
      vertices[i]=size/2+v.x*zoom
      vertices[i+1]=size/2+(centre-v.y)*zoom
      vertices[i+2]=v.z
      vertices[i+3]=srgb(color.getX(j)*light)
      vertices[i+4]=srgb(color.getY(j)*light)
      vertices[i+5]=srgb(color.getZ(j)*(light*.87+.13))
    }
    for(let j=0;j<index.length;j+=3){
      const a=index[j]*6,b=index[j+1]*6,c=index[j+2]*6
      const x=vertices[a],y=vertices[a+1]
      const dx=vertices[b]-x,dy=vertices[b+1]-y,ex=vertices[c]-x,ey=vertices[c+1]-y
      const det=dx*ey-dy*ex
      if(Math.abs(det)<1e-5)continue
      const x0=Math.max(0,Math.ceil(x+Math.min(0,dx,ex))),x1=Math.min(size-1,Math.floor(x+Math.max(0,dx,ex)))
      const y0=Math.max(0,Math.ceil(y+Math.min(0,dy,ey))),y1=Math.min(size-1,Math.floor(y+Math.max(0,dy,ey)))
      for(let py=y0;py<=y1;py++)for(let px=x0;px<=x1;px++){
        const w=((px-x)*ey-(py-y)*ex)/det,h=((py-y)*dx-(px-x)*dy)/det,u=1-w-h
        if(w<0||h<0||u<0)continue
        const at=py*size+px,z=u*vertices[a+2]+w*vertices[b+2]+h*vertices[c+2]
        if(z<=depth[at])continue
        depth[at]=z
        for(let k=3;k<6;k++)pixels[at*4+k-3]=u*vertices[a+k]+w*vertices[b+k]+h*vertices[c+k]
        pixels[at*4+3]=255
      }
    }
  })
  disposeAvatar(group)
  ctx.putImageData(image,0,0)
  const out=document.createElement('canvas')
  out.width=out.height=large?size:size/2
  out.getContext('2d')!.drawImage(canvas,0,0,out.width,out.height)
  return out
}

function snapshot(look:Look,full:boolean) {
  const key=JSON.stringify({...look,name:'',full})
  let item=cache.get(key)
  if(!item){
    if(cache.size>=20)cache.delete(cache.keys().next().value!)
    const fig=makeFigure('curl',look)
    fig.animate(full?.11:0,Number(full))
    cache.set(key,item={image:render(fig.group,full)})
  }
  return item
}

export function portrait(look:Look,full=false):string {
  const item=snapshot(look,full)
  return item.url??=item.image.toDataURL()
}

export function runnerImage(look:Look):HTMLCanvasElement {
  return snapshot(look,true).image
}

// Canvas fallback and the rules cards use the same sculpted faces as WebGL.
const guests=new Map<string,HTMLCanvasElement>()
export function guestImage(kind:Guest,panic=false) {
  const key=kind+Number(panic)
  let canvas=guests.get(key)
  if(!canvas){
    const fig=guest(kind)
    fig.animate(.065,1,panic)
    guests.set(key,canvas=render(fig.group,true))
  }
  return canvas
}
