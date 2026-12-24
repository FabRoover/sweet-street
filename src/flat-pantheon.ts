import type { Point } from '../shared/types'
import { ANGLE, TILT } from '../shared/play'

// The fallback uses the same fixed isometric camera as WebGL. Work in
// projected metres around the foundation so the dome stays level on a slope.
export function drawPantheon(ctx: CanvasRenderingContext2D, centre: Point, angle: number, scale: number, vertical: number) {
  const { sin, cos, PI } = Math
  const a = ANGLE + angle, w = sin(TILT), h = cos(TILT) * vertical
  const p = (x: number, z: number, y: number): [number, number] =>
    [x * cos(a) - z * sin(a), (z * cos(a) + x * sin(a)) * w - y * h]
  const arc = (r: number, t: number, y: number): [number, number] =>
    [r * cos(t), r * sin(t) * w - y * h]
  const face = (fill: string, ...points: [number, number][]) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    for (const q of points) ctx.lineTo(...q)
    ctx.closePath()
    ctx.fill()
  }
  const stroke = (ink: string, width: number) => {
    ctx.strokeStyle = ink
    ctx.lineWidth = width
    ctx.stroke()
  }
  ctx.save()
  ctx.translate(centre.x, centre.y)
  ctx.scale(scale, scale)
  ctx.lineJoin = 'round'

  // The porch faces the piazza on the far side of the rotunda.
  face('#edd1a4', p(-18,-50,1), p(18,-50,1), p(18,-30,1), p(-18,-30,1))
  for (let row=0; row<3; row++) for (let i=0; i<8; i++) {
    if (row && i!==0 && i!==2 && i!==5 && i!==7) continue
    const x = (i-3.5)*4.7, z = -48+row*5
    face('#e2bd96', p(x-1,z,1), p(x+1,z,1), p(x+.85,z,13), p(x-.85,z,13))
    face('#fff0c8', p(x-1.23,z,12), p(x+1.23,z,12), p(x+1.23,z,13), p(x-1.23,z,13))
  }
  face('#dbc09b', p(18,-50,13), p(18,-29,13), p(18,-29,15), p(18,-50,15))
  for (const side of [-1,1]) {
    face(side<0?'#b45e48':'#dd8c5f', p(0,-50,20), p(0,-26,20), p(18.5*side,-26,15), p(18.5*side,-50,15))
    stroke('#f9d498', .45)
  }
  face('#b87150', p(18,-32,0), p(18,-16,0), p(18,-16,28), p(18,-32,28))
  face('#d09c76', p(-18,-32,29), p(18,-32,29), p(18,-16,29), p(-18,-16,29))
  stroke('#ffe6bc', .6)

  // Brick drum with relieving arches that follow its curvature.
  const brick = ctx.createLinearGradient(-29,0,29,0)
  brick.addColorStop(0,'#a45842')
  brick.addColorStop(.27,'#e8a474')
  brick.addColorStop(.67,'#c97c57')
  brick.addColorStop(1,'#8f4b40')
  function band(r: number, y: number, top: number, fill: string | CanvasGradient) {
    ctx.beginPath()
    ctx.ellipse(0,-y*h,r,r*w,0,0,PI)
    ctx.ellipse(0,-top*h,r,r*w,0,PI,0,true)
    ctx.closePath()
    ctx.fillStyle=fill
    ctx.fill()
  }
  function disc(r: number, y: number, fill: string | CanvasGradient) {
    ctx.fillStyle=fill
    ctx.beginPath()
    ctx.ellipse(0,-y*h,r,r*w,0,0,2*PI)
    ctx.fill()
  }
  band(29,0,29,brick)
  for (let i=0; i<4; i++) {
    const mid = a + i * PI/4
    for (const base of [11,21]) {
      ctx.beginPath()
      for (let j=0; j<=20; j++) {
        const t = j*PI/20
        ctx.lineTo(...arc(29, mid+.29*cos(t), base+(base===11?7.7:5.8)*sin(t)))
      }
      stroke('#924c3d', 1.06)
      stroke('#f0ad78', .55)
    }
  }
  for (const y of [10,20,28]) {
    band(29.2,y-.5,y+.5,'#914839')
    band(29.4,y+.2,y+1,'#ffd4a2')
  }
  disc(29.4,29,'#d9986b')
  disc(28.6,29,'#b07b57')
  // Concentric steps surround the lead cap. The dark opening has a lit
  // inner lip, so even at overview size the oculus reads as a recess.
  for (let i=0; i<7; i++) {
    const r=25-i*1.1, y=30+i
    band(r,y-1,y,'#75635c')
    disc(r,y,i<2?'#d6bf9e':'#bdafa0')
  }
  const lead = ctx.createRadialGradient(-8,-42*h,1,0,-39*h,23)
  lead.addColorStop(0,'#fbf6e3')
  lead.addColorStop(.56,'#adb7bf')
  lead.addColorStop(1,'#657083')
  const height=(r:number)=>44.5-.026*r*r
  for (let r=18; r>=4; r-=.5) disc(r,height(r),lead)
  for (let i=0; i<28; i++) {
    ctx.beginPath()
    for (let r=4.5; r<=18; r+=.75) ctx.lineTo(...arc(r,PI*i/14,height(r)))
    stroke('#49567558', .16)
  }
  disc(5.25,44,'#f6d7a0')
  disc(4.53,44,'#8a6045')
  ctx.save()
  ctx.clip()
  disc(4.5,42.6,'#33243a')
  ctx.restore()

  // Southern annexe. Cut the terrace back around the curved wall.
  face('#995740', p(24.5,15,0), p(24.5,33,0), p(24.5,33,18), p(24.5,15,18))
  face('#c17c56', p(-24.5,33,0), p(24.5,33,0), p(24.5,33,18), p(-24.5,33,18))
  for (let x=-22; x<=22; x+=5.5) {
    face('#e8b183',p(x-1,33,0),p(x+1,33,0),p(x+1,33,17.5),p(x-1,33,17.5))
  }
  const roof = [p(-24.5,33,18),p(24.5,33,18)]
  for (let i=0; i<=28; i++) {
    const x=24.5-49*i/28
    roof.push(p(x,Math.sqrt(29*29-x*x),18))
  }
  face('#cd7153', ...roof)
  stroke('#ffd797', .65)
  ctx.restore()
}
