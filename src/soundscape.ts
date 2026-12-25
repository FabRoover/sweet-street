import {validTerrain} from '../shared/terrain'
import type {Point,Town} from '../shared/types'

export function soundscape(town?:Town):'water'|'hills'|'park'|'city'{
  if(!town||!(town.radius>0)||!Number.isFinite(town.radius))return 'city'
  const {radius,scenery}=town

  // Sample equal areas of the board once per map. Overlapping tile features
  // and multiple surveys of the same grass must count only once.
  const n=64,step=2*radius/n,covered=new Uint8Array(n*n)
  const first=(x:number)=>Math.min(n,Math.max(0,Math.ceil((x+radius)/step-.5)))
  function cover(ring:Point[],holes:Point[][]=[]){
    // Scan the crossings on each row in pairs. This fills the interior
    // except for holes, regardless of ring orientation.
    const rows:number[][]=[]
    for(const loop of [ring,...holes]){
      let a=loop[loop.length-1]
      for(const b of loop){
        const end=first(Math.max(a.y,b.y))
        for(let j=first(Math.min(a.y,b.y));j<end;j++){
          const y=step*(j+.5)-radius
          const x=a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y)
          const row=rows[j]??=[]
          row.push(first(x))
        }
        a=b
      }
    }
    let added=0
    rows.forEach((row,j)=>{
      row.sort((a,b)=>a-b)
      for(let i=1;i<row.length;i+=2){
        for(let x=row[i-1];x<row[i];x++){
          const id=j*n+x
          if(!covered[id]){covered[id]=1;added++}
        }
      }
    })
    return added
  }

  // Subtract each island only from its own sea, leaving inland lakes intact.
  let water=0
  town.water?.forEach((ring,i)=>water+=cover(ring,town.waterHoles?.[i]))
  if(water>=.15*n*n)return 'water'

  // Look for a sustained climb relative to map width, ignoring survey spikes.
  const terrain=scenery?.terrain
  if(validTerrain(terrain)){
    const heights=terrain.heights.slice().sort((a,b)=>a-b)
    const trim=Math.round(heights.length*.1)
    const rise=heights[heights.length-1-trim]-heights[trim]
    if(rise>=Math.max(14,.055*2*radius))return 'hills'
  }

  if(!town.parks?.length&&!scenery?.lawns?.length&&!scenery?.groves?.length)return 'city'
  // Exclude roofs from the vegetation estimates, but allow green courtyards.
  let roofs=0
  town.buildings?.forEach((ring,i)=>roofs+=cover(ring,town.buildingInfo?.[i]?.holes))
  let green=0
  for(const ring of town.parks??[])green+=cover(ring)
  for(const layer of [scenery?.groves,scenery?.lawns]){
    for(const [ring=[],...holes] of layer??[])green+=cover(ring,holes)
  }
  return green>=.3*n*n&&green>roofs?'park':'city'
}
