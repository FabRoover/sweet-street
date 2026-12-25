import {ShapeUtils,Vector2} from 'three'

const epsilon=1e-7

// A courtyard or a deep notch clipped by a tile can touch an outer edge
// part way along it. The street inset can rotate that shared line, leaving
// a point a few floating-point units outside the wall. Earcut may then
// fill the cut-out. Only search for such a contact after an area mismatch.
function contact(outer:Vector2[],points:Vector2[],tolerance:number){
  let best=0,axis:{origin:Vector2;c:number;s:number}|undefined
  let a=outer[outer.length-1]
  for(const b of outer){
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)
    if(len>best){
      for(const p of points){
        const x=p.x-a.x,y=p.y-a.y
        const cross=Math.abs(x*dy-y*dx)
        if(cross>tolerance*len||tolerance>epsilon&&cross<=epsilon*len)continue
        const along=(x*dx+y*dy)/len
        if(along>epsilon&&along<len-epsilon){
          axis={origin:a,c:dx/len,s:dy/len}
          best=len
          break
        }
      }
    }
    a=b
  }
  return axis
}

function coverage(points:Vector2[],triangles:number[][]){
  let sum=0
  for(const [i,j,k] of triangles){
    const a=points[i],b=points[j],c=points[k]
    sum+=Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))
  }
  return sum/2
}

// The retry changes only the coordinates used to choose triangle indices.
// All roof vertices, walls, courtyard edges and street positions stay put.
export function roofTriangles(list:Vector2[][]){
  const outer=list[0],holes=list.slice(1)
  const first=ShapeUtils.triangulateShape(outer,holes)
  if(!holes.length&&outer.length<=4)return first
  const points=holes.length?list.flat():outer
  let area=Math.abs(ShapeUtils.area(outer))
  for(const h of holes)area-=Math.abs(ShapeUtils.area(h))
  if(Math.abs(coverage(points,first)-area)<.01||points.length>2048)return first
  // At a clipped corner one edge can be exact while the other drifts by
  // a fraction of a millimetre. Try the latter only if the first fails.
  // Verify each retry against the unchanged positions and area tolerance.
  for(const tolerance of [epsilon,.001]){
    const edge=contact(outer,points,tolerance)
    if(!edge)continue
    const {origin,c,s}=edge
    // Earcut connects holes to the exterior along a horizontal ray.
    // A quarter turn gives courtyards on different sides a second path.
    for(const turn of holes.length?[false,true]:[false]){
      const aligned=list.map(ring=>ring.map(p=>{
        const x=p.x-origin.x,y=p.y-origin.y,v=y*c-x*s
        const along=x*c+y*s,across=Math.abs(v)<=tolerance?0:v
        return turn?new Vector2(across,-along):new Vector2(along,across)
      }))
      const retry=ShapeUtils.triangulateShape(aligned[0],aligned.slice(1))
      if(Math.abs(coverage(points,retry)-area)<.01)return retry
    }
  }
  return first
}
