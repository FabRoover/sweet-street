// A swipe steers from a floating centre, not from a button on the map.
// After a long drag the thumb only has to travel a little to change course.
export function dragOrigin(x:number,y:number,id:number){
  return {x,y,id,dragged:false,dx:0,dy:0}
}
export function dragDirection(p:ReturnType<typeof dragOrigin>,x:number,y:number){
  const dx=x-p.x,dy=y-p.y,r=Math.hypot(dx,dy)
  if(r<=(p.dragged?4:11))return false
  const reach=Math.min(26,r)
  p.dx=dx*reach/r;p.dy=dy*reach/r
  p.x=x-p.dx;p.y=y-p.dy
  return true
}
