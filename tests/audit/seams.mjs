import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {VectorTile,classifyRings} from '@mapbox/vector-tile'
import {PbfReader} from 'pbf'

const {outputFiles}=await build({
  stdin:{resolveDir:fileURLToPath(new URL('../../',import.meta.url)),contents:`
    export {houseCuts} from './src/join-landmarks'
    export {polygon} from './server/maps-graph'
    export {contains} from './shared/outlines'
  `},bundle:true,platform:'node',format:'esm',write:false
})
const {houseCuts,polygon,contains}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

// The game trims each tile to its real boundary. The original source tile
// often includes a small buffer beyond it. Recover the pre-clip outline by
// reproducing the exact clipped footprint, then probe both sides on BOTH
// source tiles. A missing buffer means unconfirmed, never a definite error.
export async function checkSeams(town,tilesDir){
  const pairs=houseCuts(town),checked=pairs.length
  if(!checked)return {checked,confirmed:0}
  const pending=new Map()
  for(const {a,b} of pairs)for(const {i,cut} of [a,b]){
    const ring=town.buildings[i],p=ring[cut],q=ring[(cut+1)%ring.length]
    const axis=p.x===q.x?'x':'y'
    const mid={x:(p.x+q.x)/2,y:(p.y+q.y)/2}
    pending.set(JSON.stringify(ring),{i,probes:[-.2,.2].map(d=>({...mid,[axis]:mid[axis]+d}))})
  }
  const found=new Set()
  const {grid:{x,y,width},radius}=town,span=radius/width,n=2**14
  for(let u=Math.floor(x-span);u<=Math.floor(x+span);u++){
    for(let v=Math.floor(y-span);v<=Math.floor(y+span);v++){
      const path=join(tilesDir,(u+n)%n+'-'+v+'.pbf')
      const bytes=await readFile(path).catch(()=>undefined)
      if(!bytes)continue
      const layer=new VectorTile(new PbfReader(bytes)).layers.building
      if(!layer)continue
      const left=(u-x)*width,top=(v-y)*width,unit=width/layer.extent
      const box={left:Math.max(-radius,left),top:Math.max(-radius,top),
        right:Math.min(radius,left+width),bottom:Math.min(radius,top+width)}
      const project=p=>({x:left+p.x*unit,y:top+p.y*unit})
      for(let k=0;k<layer.length;k++){
        const f=layer.feature(k)
        if(f.type!==3||f.properties.hide_3d)continue
        const [x1,y1,x2,y2]=f.bbox()
        if(left+x2*unit<box.left||left+x1*unit>box.right||top+y2*unit<box.top||top+y1*unit>box.bottom)continue
        if(x1>0&&y1>0&&x2<layer.extent&&y2<layer.extent)continue
        for(const [outer,...holes] of classifyRings(f.loadGeometry())){
          const ring=outer.map(project)
          const match=pending.get(JSON.stringify(polygon(ring,box,280,2.5)))
          if(!match)continue
          const shape={ring,holes:holes.map(h=>h.map(project))}
          if(match.probes.every(p=>contains(shape,p,0)))found.add(match.i)
        }
      }
    }
  }
  return {checked,confirmed:pairs.filter(({a,b})=>found.has(a.i)&&found.has(b.i)).length}
}
