import type {Town} from '../shared/types'

// Render the same measured clumps in both renderers. Compress very tall
// canopies to keep streets legible, just as for the buildings.
export function planting(town:Town){
  const scenery=town.scenery
  if(!scenery?.sources.includes('canopy'))return
  return scenery.trees.map(({x,y,height})=>{
    let seed=Math.imul(Math.round(x*10),19412339)^Math.imul(Math.round(y*10),83492791)
    const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
    const greens=height>=10?[0x40ad78,0x399b72,0x5cbd66,0x67be75]:[0x8bd953,0x56ce74,0x79c645,0xa8d958]
    const ink=greens[Math.floor(rnd()*greens.length)]
    const size=height<5?height*1.1:Math.min(14,2.5+.64*height)
    return {x,y,size,ink,rnd}
  })
}
