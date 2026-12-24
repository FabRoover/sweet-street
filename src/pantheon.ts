import type { Town, Landmark } from '../shared/types'

export type Pantheon={x:number;y:number;angle:number;index:number;parts:Set<number>;fountain?:Landmark}
const plans=new WeakMap<Town,Pantheon|undefined>()

// The point of interest is near the door, about 6.6 m north of the
// rotunda centre. Use the mapped drum in the town's z14 tile coordinates.
// This also works on saved towns and when the player pins a nearby street.
export function pantheonPlan(town:Town):Pantheon|undefined {
  if(plans.has(town))return plans.get(town)
  plans.set(town,undefined)
  const grid=town.grid
  if(!grid)return
  const x=(8759.83446-grid.x)*grid.width,y=(6088.22752-grid.y)*grid.width
  // Keep the ordinary clipped footprints for a site cut by the map edge.
  if(Math.abs(x)+30>town.radius||y-52< -town.radius||y+36>town.radius)return
  const id=town.landmarks?.findIndex(m=>m.building!=null&&
    Math.hypot(m.x-x,m.y-y)<22&&/^(pantheon|pantheon di roma|basilica di santa maria ad martyres)$/i.test(m.name))??-1
  if(id<0)return
  const index=town.landmarks![id].building!
  if(!town.buildings[index]?.length)return
  const parts=new Set([index])
  for(const [i,info] of (town.buildingInfo??[]).entries()){
    if(info?.group===index||info?.landmark===id)parts.add(i)
  }
  const fountain=town.landmarks?.find(m=>m.name==='Obelisco Macuteo'&&
    Math.hypot(m.x-x+7.5,m.y-y+84)<5&&Math.abs(m.y)+5<town.radius)
  const plan={x,y,angle:-.061,index,parts,fountain}
  plans.set(town,plan)
  return plan
}
