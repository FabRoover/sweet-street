import type { Point, Town } from './types.js'

type Grid = NonNullable<Town['grid']>
const n = 2 ** 14

// The renderer and tile extractor use the same fractional tile coordinates.
// Keep the origin fixed even where the board spans multiple tiles.
export function gridFor(lat:number, lon:number):Grid {
  const phi=lat*Math.PI/180
  return { x:(lon+180)/360*n, y:(1-Math.asinh(Math.tan(phi))/Math.PI)/2*n,
    width:40075016.69*Math.cos(phi)/n }
}
export function position(grid:Grid, p:Point):[number,number] {
  const x=(grid.x+p.x/grid.width)/n
  const y=(grid.y+p.y/grid.width)/n
  return [x*360-180, Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI]
}
export const zoomAt=(grid:Grid, pixelsPerMetre:number)=>Math.log2(grid.width*n*pixelsPerMetre/512)
