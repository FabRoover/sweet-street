import type { Point, Town } from '../shared/types'
import { planting } from './planting'
import { revealLanes } from './lane-window'
import { streetLayout } from './streets'
import { bankPlan, plazaPlan, roadPlan, squares, waterTest } from './paving'
import { fromScreen, toScreen, TILT, type Frame } from '../shared/play'
import { level, relief, type Ground } from './relief'
import { hillside, padFor, sunlight } from './hillside'
import type { Kind } from './figures'
import { defaultLook, seatColors, type Look } from '../shared/look'
import { guestImage, runnerImage } from './portrait'
import { active, attendants, escort, floatOf, reducedMotion, royal, scaleOf } from './parade'
import { drawWorld } from './mayhem-world'
import { architecture, roofHeight } from './architecture'
import { facets } from './roof'
import { pantheonPlan, type Pantheon } from './pantheon'
import { drawPantheon } from './flat-pantheon'
import { drawPulls } from './bonuses'
import {drawFlatBosses} from './survival'
import { streetTarget } from './landing'
import {flatFlock} from './duck-view'
import { pickupWindow } from './pickups'
import { actorWindows,hazardWindows,pieceSize,type ActorWindow } from './actor-windows'

type Brush = CanvasRenderingContext2D
type Project = (p: Point, h?: number) => Point
type Building = ReturnType<typeof architecture>
type Block = Point & { rings: Point[][], radius: number, profile: Building, base: number, top: number, group?: Point, pantheon?: Pantheon, datum?:number }
type Tree = Point & { radius: number, colour: string }
const paint = (n: number) => '#' + (n & 0xffffff).toString(16).padStart(6, '0')
const zero = { x: 0, y: 0 }
const icons: Partial<Record<Kind, HTMLImageElement>> = {}

function bounds(ring: Point[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of ring) {
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x)
    y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y)
  }
  return { x0, x1, y0, y1 }
}

function area(ring: Point[]) {
  let sum = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += ring[j].x * ring[i].y - ring[j].y * ring[i].x
  }
  return sum / 2
}

function blocks(town: Town,slabs:Set<number>) {
  const result: Block[] = []
  const seen = new Set<string>()
  const pantheon = pantheonPlan(town)
  town.buildings.forEach((ring, i) => {
    if (ring.length < 3||slabs.has(i)) return
    if (pantheon?.parts.has(i) && i !== pantheon.index) return
    const profile = architecture(town, i)
    if(profile.detail?.dialPanel)return
    const info = town.buildingInfo?.[i]
    const rings = [ring, ...(info?.holes || []).filter(h => h.length >= 3)]
    if (pantheon && i === pantheon.index) {
      const outline = town.landmarks?.[info?.landmark ?? -1]?.footprint
      result.push({ x: pantheon.x, y: pantheon.y, pantheon, profile,
        rings: outline?.length ? [outline] : rings, radius: 54, base: 0, top: 44 })
      return
    }
    const { x0, x1, y0, y1 } = bounds(ring)
    if (profile.site === 'eiffel' || profile.site === 'washington') {
      if (seen.has(profile.site)) return
      seen.add(profile.site)
      const place = town.landmarks?.[info?.landmark ?? -1]
      const tower = profile.site === 'eiffel'
      result.push({ x: place?.x ?? (x0 + x1) / 2, y: place?.y ?? (y0 + y1) / 2, rings, profile,
        radius: tower ? 89 : 11, base: 0, top: tower ? 330 : 21 })
      return
    }
    const group = info?.group == null ? undefined : town.landmarks?.[info.landmark ?? -1] ?? town.buildings[info.group]?.[0]
    result.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, radius: Math.hypot(x1 - x0, y1 - y0) / 2,
      group, profile, rings, datum:padFor(town,i)?.level, base: profile.base, top: Math.max(profile.top, ...(profile.steps?.map(s => s[4]) ?? [])) })
  })
  return result
}

function polygon(ctx: Brush, fill: string, points: Point[]) {
  if (!points.length) return
  ctx.fillStyle = fill
  ctx.beginPath()
  for (const p of points) ctx.lineTo(p.x, p.y)
  ctx.closePath()
  ctx.fill()
}
function oval(ctx: Brush, fill: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
  ctx.fill()
}

// Keep stroke widths in plan metres, but move each centre line by the
// projected height of the surface. Cache the result with the street plan.
const rise=fromScreen(0,Math.cos(TILT))
function trace(path:Path2D,points:Point[],height:Ground,closed:boolean,road?:number){
  if(!points.length)return
  const first=points[0],h=height(first.x,first.y,road)
  path.moveTo(first.x-h*rise.x,first.y-h*rise.y)
  for(let i=1;i<points.length+Number(closed);i++){
    const a=points[i-1],b=points[i%points.length]
    const n=height===level?1:Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/(road==null?5:2)))
    for(let j=1;j<=n;j++){
      const x=a.x+(b.x-a.x)*j/n,y=a.y+(b.y-a.y)*j/n,h=height(x,y,road)
      path.lineTo(x-h*rise.x,y-h*rise.y)
    }
  }
  if(closed)path.closePath()
}
function traces(layers:ReturnType<typeof bankPlan>,height:Ground,raised=false){
  return layers.map(({lines,ink,round})=>{
    const paths=new Map<number, Path2D>()
    for(const {a,b,width,road} of lines){
      if((road!=null)!==raised)continue
      let path=paths.get(width)
      if(!path){path=new Path2D();paths.set(width,path)}
      trace(path,[a,b],height,false,road)
    }
    return {colour:paint(ink),round,paths}
  })
}
// Bake a continuous, low-resolution light layer once. Bilinear canvas
// scaling avoids a visible chessboard following the terrain grid.
function hillLight(land:ReturnType<typeof relief>,r:number){
  if(!land.cells)return
  const light=sunlight(land,r),{height}=land
  const bitmap=document.createElement('canvas'),n=Math.min(256,4*land.cells)
  bitmap.width=bitmap.height=n
  const brush=bitmap.getContext('2d')!,pixels=brush.createImageData(n,n)
  const half=r*1.55
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=half*(2*(i+.5)/n-1),y=half*(2*(j+.5)/n-1)
    let h=height(x,y)
    for(let k=0;k<4;k++)h=height(x+h*rise.x,y+h*rise.y)
    const tint=light(x+h*rise.x,y+h*rise.y)-1
    const id=(i+j*n)*4
    pixels.data[id]=tint<0?38:255
    pixels.data[id+1]=tint<0?36:250
    pixels.data[id+2]=tint<0?90:189
    pixels.data[id+3]=Math.abs(tint)*158
  }
  brush.putImageData(pixels,0,0)
  return {bitmap,half}
}

function lanes(town: Town){
  const land=relief(town),{height,cells}=land,r=town.radius
  const plan=roadPlan(town)
  function shape(rings:Point[][]){
    const path=new Path2D()
    for(const ring of rings)trace(path,ring,height,true)
    return path
  }
  const single=(ring:Point[])=>shape([ring])
  const shadows=hillLight(land,r),banks=new Map<string,Path2D>()
  if(cells){
    hillside(town,plan.paths,({ink,points,light,top})=>{
      const k=Math.sqrt((light+top)*.5)
      const colour='rgb('+[16,8,0].map(n=>Math.round(k*((ink>>n)&255))).join(',')+')'
      let path=banks.get(colour)
      if(!path)banks.set(colour,path=new Path2D())
      points.forEach(([x,h,y],i)=>{
        if(!i)path.moveTo(x-h*rise.x,y-h*rise.y)
        else path.lineTo(x-h*rise.x,y-h*rise.y)
      })
      path.closePath()
    })
  }
  const decks=plan.sections.filter(p=>p.road!=null)
  const cast=decks.map(({a,b,width})=>{
    const path=new Path2D()
    trace(path,[a,b],height,false)
    return {path,width}
  })
  return {
    edge:single([{x:-r,y:-r},{x:r,y:-r},{x:r,y:r},{x:-r,y:r}]),
    squares:squares(town).map(single),parks:town.parks.map(single),
    water:town.water.map((ring,i)=>shape([ring,...town.waterHoles?.[i]??[]])),
    lawns:town.scenery?.lawns?.map(shape)??[],groves:town.scenery?.groves?.map(shape)??[],
    plazas:traces(plazaPlan(town),height),banks:traces(bankPlan(town),height),roads:traces(plan.layers,height),
    land,shadows,walls:banks,decks,cast,upper:traces(plan.layers,height,true),slabs:plan.slabs
  }
}
type Lanes=ReturnType<typeof lanes>

function groundPlane(ctx: Brush, paths:Lanes, project: Project, scale:number) {
  const a = project(zero), x = toScreen(1, 0), y = toScreen(0, 1)
  ctx.transform(x.x*scale,x.y*scale,y.x*scale,y.y*scale,a.x,a.y)
  ctx.clip(paths.edge)
  ctx.lineCap = 'round'
}

// Use the same widths through arcades and on streets, keeping intersections
// continuous by painting every outer edge before filling in the centres.
function paintLanes(ctx: Brush, layers:ReturnType<typeof traces>) {
  for (const {colour,round,paths} of layers) {
    ctx.strokeStyle = colour
    ctx.lineCap=round?'round':'butt'
    for (const [width, path] of paths) {
      ctx.lineWidth = width
      ctx.stroke(path)
    }
  }
}

function ground(ctx: Brush, town: Town, paths: Lanes, project: Project, scale:number) {
  ctx.save()
  groundPlane(ctx, paths, project, scale)
  ctx.fillStyle = town.scenery?.sources.some(s=>s==='sentinel'||s==='ign'||s==='usgs') ? '#ead9bf' : '#bad9ad'
  ctx.fill(paths.edge)
  function area(shapes:Path2D[],colour:string){
    ctx.fillStyle=colour
    for(const path of shapes)ctx.fill(path,'evenodd')
  }
  area(paths.squares, '#efdace')
  paintLanes(ctx,paths.plazas)
  const photo=town.scenery?.sources.some(s=>s==='ign'||s==='usgs')
  area(paths.parks,photo?'#e5daae':'#94dc89')
  area(paths.lawns,'#76da87')
  area(paths.groves,'#61c486')
  if(paths.shadows){
    const {bitmap,half}=paths.shadows
    ctx.drawImage(bitmap,-half,-half,half*2,half*2)
  }
  area(paths.water,'#5ccbdf')
  paintLanes(ctx, paths.banks)
  paintLanes(ctx, paths.roads)
  for(const [colour,path] of paths.walls){ctx.fillStyle=colour;ctx.fill(path)}
  ctx.lineCap='butt'
  for(const {path,width} of paths.cast){
    ctx.strokeStyle='#24174132';ctx.lineWidth=width;ctx.stroke(path)
  }
  ctx.restore()
}

// Keep elevated paint separate from the cached lower streets. Opening
// one small window at a time avoids an even-odd overlap closing a window
// when several runners or prizes occupy the same underpass.
function overpasses(ctx:Brush,paths:Lanes,project:Project,scale:number,frame?:Frame){
  if(!paths.decks.length)return
  ctx.save()
  if(frame){
    const goal=frame.flock?undefined:streetTarget(frame)
    const points=[...frame.players,...frame.pieces,...frame.powers??[]].filter(p=>!p.hidden) as Point[]
    if(goal)points.push(goal)
    if(frame.flock)points.push(...frame.flock.pools,...frame.flock.loose,...frame.flock.lines.flat())
    for(const p of points){
      if(!paths.decks.some(q=>{
        if(p.road===q.road)return false
        const dx=p.x-q.a.x,dy=p.y-q.a.y,t=Math.max(0,Math.min(q.len,dx*q.c+dy*q.s))
        return (dx-q.c*t)**2+(dy-q.s*t)**2<(q.width/2+9)**2&&
          paths.land.height(q.a.x+q.c*t,q.a.y+q.s*t,q.road)>paths.land.at(p)+.72
      }))continue
      const a=project(p),r=scale*9
      ctx.beginPath();ctx.rect(-r,-r,ctx.canvas.width+2*r,ctx.canvas.height+2*r)
      ctx.moveTo(a.x+r,a.y);ctx.arc(a.x,a.y,r,0,Math.PI*2)
      ctx.clip('evenodd')
    }
  }
  groundPlane(ctx,paths,project,scale)
  paintLanes(ctx,frame?paths.upper.slice().reverse():paths.upper)
  ctx.restore()
}

// Courtyards keep their opposite winding.
function footprint(rings: Point[][], project: Project, height: number) {
  const path = new Path2D()
  for (const [index, ring] of rings.entries()) {
    const reverse = (area(ring) > 0) !== (index === 0)
    for (let i = 0; i < ring.length; i++) {
      const p = project(ring[reverse ? ring.length - 1 - i : i], height)
      if (i) path.lineTo(p.x, p.y)
      else path.moveTo(p.x, p.y)
    }
    path.closePath()
  }
  return path
}

// A clipping boundary from the map extract is not a physical facade.
function cutEdge(u: Point, v: Point, radius: number) {
  return (Math.abs(u.x - v.x) < .05 && Math.abs(Math.abs(u.x) - radius) < .05) ||
    (Math.abs(u.y - v.y) < .05 && Math.abs(Math.abs(u.y) - radius) < .05)
}

// Keep the arcade and its upper gallery inside each real facade, including
// the short returns on stepped wings. Coordinates run down from the eave.
function hallGallery(ctx: Brush, width: number, height: number, gilded: boolean) {
  const count = Math.min(32, Math.max(1, Math.round(width / 5)))
  const pitch = width / count, ivory = '#fff2d2'
  const band = (ink: string, y: number, h: number) => {
    ctx.fillStyle = ink
    ctx.fillRect(0, y * height, width, h * height)
  }
  band('#453949', .16, .41)
  for (let i = 0; i < count; i++) {
    const x = pitch * i, r = Math.min(pitch * .34, height * .16)
    ctx.fillStyle = '#473845'
    ctx.beginPath()
    ctx.roundRect(x + pitch * .16, height * .64, pitch * .68, height * .36, [r, r, 0, 0])
    ctx.fill()
    ctx.fillStyle = '#806255'
    ctx.fillRect(x + pitch * .24, height * .81, pitch * .52, height * .19)
    for (const k of [.02, .85]) {
      ctx.fillStyle = ivory
      ctx.fillRect(x + pitch * k, height * .16, pitch * .13, height * .4)
      ctx.fillStyle = '#cba988'
      ctx.fillRect(x + pitch * (k + .1), height * .16, pitch * .03, height * .4)
    }
    oval(ctx, gilded ? '#e6a432' : '#b89374', x + pitch * .5, height * .08, pitch * .1, height * .03)
  }
  for (const y of [.13, .55]) {
    band(ivory, y, .035)
    band('#9a725d', y + .035, .022)
  }
}

// Window bays, colonnades and glasswork follow the local coordinates of a
// mapped facade. A raised portico header leaves a walkable space below it.
function facade(ctx: Brush, a: Point, b: Point, width: number, rise: number, profile: Building) {
  const { wall, style, base, eave, levels } = profile
  const height = eave - base
  const glass = style === 'glass' || style === 'vault'
  const portico = style === 'portico'
  const classical = style === 'civic' || style === 'opera'
  const arcade = style === 'market'
  const church = style === 'church'
  const dx = b.x - a.x, dy = b.y - a.y
  ctx.save()
  // Work in local metres along each real facade, down from its roof.
  ctx.transform(dx / width, dy / width, 0, rise, a.x, a.y)
  ctx.fillStyle = paint(wall)
  ctx.fillRect(0, 0, width, height)
  const shade = .16 - .14 * dy * Math.sign(dx) / Math.hypot(dx, dy)
  ctx.fillStyle = 'rgba(75,44,66,' + shade + ')'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#603f5966'
  ctx.fillRect(0, 0, width, Math.min(.65, height))
  ctx.fillStyle = '#fffae0'
  ctx.fillRect(0, 0, width, Math.min(.26, height))
  if(profile.detail?.clock){
    const r=Math.min(width,height)*.4
    ctx.translate(width*.5,height*.5)
    oval(ctx,'#694334',0,0,r,r)
    oval(ctx,'#fff2be',0,0,r*.85,r*.85)
    ctx.strokeStyle='#24233b';ctx.lineWidth=r*.12;ctx.beginPath()
    ctx.moveTo(-r*.47,-r*.29);ctx.lineTo(0,0);ctx.lineTo(r*.55,-r*.36);ctx.stroke()
    ctx.restore()
    return
  }
  const hall = profile.detail?.hall
  if (hall === 'dome' || hall === 'lantern') {
    ctx.restore()
    return
  }
  if (hall === 'wing' && levels === 2 && width >= 4 && Math.abs(dx) > 3 && height * rise > 6) {
    hallGallery(ctx, width, height, !!profile.detail?.gilded)
    ctx.restore()
    return
  }
  if (!portico && profile.detail?.use!=='monument' && !profile.detail?.shaft && Math.abs(dx) > 3 && height * rise > 3 && width > 2 && height > 2) {
    const columns = Math.min(40, Math.max(1, Math.floor(width / (glass ? 2.3 : church ? 5.6 : arcade ? 4.4 : 3.5))))
    const floors = church || arcade ? 1 : Math.min(14, Math.max(1, levels || Math.round(height / 3.45)))
    const pitch = width / columns, storey = (height - .55) / floors
    const arched = church || arcade || classical
    const w = glass ? pitch * .91 : arcade ? pitch * .79 : Math.min(arched ? 3.1 : 1.78, pitch * .55)
    const h = storey * (glass ? .93 : arcade ? .84 : .63)
    const detail = Math.abs(dx) / columns > 5 && storey * rise > 4
    for (let row = 0; row < floors; row++) for (let col = 0; col < columns; col++) {
      const x = pitch * (col + .5) - w / 2, y = .55 + (row + (glass ? .03 : .14)) * storey
      const door = base < .05 && row === floors - 1 && !glass && columns >= 3 && col === Math.floor(columns / 2)
      const tall = door || arcade ? height - y : h
      const pane = (ink: string, border = 0) => {
        ctx.fillStyle = ink
        if (arched && detail) {
          const radius = Math.min(w * .5, tall * .4) + border
          ctx.beginPath()
          ctx.roundRect(x - border, y - border, w + 2 * border, tall + border, [radius, radius, 0, 0])
          ctx.fill()
        } else ctx.fillRect(x - border, y - border, w + 2 * border, tall + border)
      }
      if (detail && !glass) pane('#fff9df', .16)
      pane(arcade ? '#674b46' : door ? '#3e777e' : glass ? '#7eb4c0' : '#5087a3')
      if (detail) {
        if (arcade) {
          ctx.fillStyle = '#eca64c'
          ctx.fillRect(x + .19 * w, y + .42 * h, w * .62, h * .39)
        } else {
          ctx.fillStyle = door ? '#ffd975' : '#abe4e7'
          ctx.fillRect(x + .11, y + (arched ? .39 : .13) * h, w - .22, h * .24)
          ctx.fillStyle = '#fff5dc'
          if (!door && !glass) ctx.fillRect(x + .48 * w, y + .06, .1, h)
          if (classical || church) ctx.fillRect(col * pitch + .07, .55 + row * storey, .28, storey)
        }
      }
    }
  }
  ctx.restore()
}

function colonnade(ctx: Brush, profile: Building, project: Project, scale: number, vertical: number) {
  const { c, s, u0, u1, v0, v1 } = profile.axis
  const count = profile.site === 'paul' ? 4 : 6
  const alongU = u1-u0 > v1-v0
  const edge = (t: number) => {
    const u = alongU ? u0 + (u1-u0) * t : c > 0 ? u1 : u0
    const v = alongU ? (s > 0 ? v0 : v1) : v0 + (v1-v0) * t
    return {x: u*c - v*s, y: u*s + v*c}
  }
  const w = scale * 1.17
  for (let i = 0; i < count; i++) {
    const p = edge(.057 + .886 * i / (count - 1))
    const top = project(p, profile.base * vertical), bottom = project(p)
    const h = bottom.y - top.y
    ctx.fillStyle = '#b7957d'
    ctx.fillRect(top.x - w*.5, top.y, w, h)
    ctx.fillStyle = '#ffeed2'
    ctx.fillRect(top.x - w*.5, top.y, w*.68, h)
    ctx.fillStyle = '#fff9ea'
    for (const y of [top.y, bottom.y - w*.44]) ctx.fillRect(top.x - w*.8, y, w*1.6, w*.44)
  }
  const ends = [edge(0), edge(1)]
  polygon(ctx, '#dac2a0', [project(ends[0]), project(ends[1]), project(ends[1], .47), project(ends[0], .47)])
}

function outlinePath(points: Point[], into: Path2D) {
  // Keep projected faces wound consistently when clipping the glass roof ribs.
  if (area(points) < 0) points.reverse()
  into.moveTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length; i++) into.lineTo(points[i].x, points[i].y)
  into.closePath()
}

// Clip each sloped roof panel to the mapped building perimeter.
// Roof heights are shared with the 3D renderer. The same cross-sections
// describe a church gable, a glazed market vault and a curved dome.
function roofPanels(ctx: Brush, block: Block, project: Project, scale: number, vertical: number) {
  const { profile, rings } = block
  const { axis, form, roof, style } = profile
  const { u0, u1, v0, v1, c, s } = axis
  const length = (p: Point) => p.x * c + p.y * s
  const across = (p: Point) => p.y * c - p.x * s
  const glass = form === 'barrel' || style === 'glass' || style === 'vault'
  const roofPoint = (p: Point) => project(p, vertical * roofHeight(profile, p))
  function slice(ring: Point[], axis: (p: Point) => number, limit: number, side: number) {
    const out: Point[] = []
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[j], b = ring[i]
      const x = side * (axis(a) - limit), y = side * (axis(b) - limit)
      if (x * y < 0) out.push({ x: a.x + (b.x - a.x) * x / (x - y), y: a.y + (b.y - a.y) * x / (x - y) })
      if (y >= 0) out.push(b)
    }
    return out
  }
  const uSteps = form === 'dome' ? 10 : form === 'hipped' ? 6 : form === 'pyramidal' ? 2 : 1
  const vSteps = form === 'dome' || form === 'barrel' ? 10 : 2
  const panels: { depth: number, shade: number, face: Point[] }[] = []
  const panel = (points: Point[], shade: number) => {
    if (points.length < 3 || Math.abs(area(points)) < .001) return
    panels.push({ depth: points.reduce((sum, p) => sum + project(p).y, 0) / points.length,
      shade, face: points.map(roofPoint) })
  }
  if (form === 'mansard' && profile.detail?.hall) {
    // A grid can miss the two pitches entirely on long narrow wings.
    facets(profile, rings[0], face => {
      const u = face.reduce((sum, p) => sum + length(p), 0) / face.length
      const v = face.reduce((sum, p) => sum + across(p), 0) / face.length
      panel(face, (v - v0) / (v1 - v0) - .5 + ((u - u0) / (u1 - u0) - .5) * .7)
    })
  } else for (let i = 0; i < uSteps; i++) {
    const left = u0 + (u1 - u0) * i / uSteps
    const right = left + (u1 - u0) / uSteps
    const strip = uSteps === 1 ? rings[0] : slice(slice(rings[0], length, left, 1), length, right, -1)
    for (let j = 0; j < vSteps; j++) {
      const front = v0 + (v1 - v0) * j / vSteps
      const back = front + (v1 - v0) / vSteps
      const points = slice(slice(strip, across, front, 1), across, back, -1)
      const shade = (j + .5) / vSteps - .5 + ((i + .5) / uSteps - .5) * .55
      panel(points, shade)
    }
  }
  ctx.save()
  ctx.lineJoin = 'round'
  const hull = new Path2D()
  for (const { face, shade } of panels.sort((a, b) => a.depth - b.depth)) {
    outlinePath(face, hull)
    polygon(ctx, paint(roof), face)
    ctx.lineWidth = .6
    ctx.strokeStyle = paint(roof)
    ctx.stroke()
    ctx.fillStyle = shade > 0 ? 'rgba(51,43,72,' + shade * .6 + ')' : 'rgba(255,252,223,' + -shade * .74 + ')'
    ctx.fill()
  }
  const hall = profile.detail?.hall
  if (hall === 'dome' && scale > .6) {
    ctx.clip(hull)
    ctx.beginPath()
    const center = project(block, profile.top * vertical)
    for (let i = 0; i < rings[0].length; i += 2) {
      const p = rings[0][i]
      ctx.moveTo(center.x, center.y)
      for (let j = 1; j <= 8; j++) {
        const t = Math.sin(j * Math.PI / 16)
        const q = roofPoint({ x: block.x + t * (p.x - block.x), y: block.y + t * (p.y - block.y) })
        ctx.lineTo(q.x, q.y)
      }
    }
    ctx.lineWidth = Math.min(2, Math.max(.5, scale * .22))
    ctx.strokeStyle = profile.detail?.gilded ? '#ffd878cc' : '#c5d3d1cc'
    ctx.stroke()
  } else if ((glass || hall === 'ridge' || hall === 'wing' && form === 'dome') && scale > .6) {
    ctx.clip(hull)
    ctx.lineWidth = Math.min(2, Math.max(.5, scale * .26))
    ctx.strokeStyle = glass ? '#ecfff6d6' : '#52617aaa'
    ctx.beginPath()
    const ribs = Math.min(40, Math.ceil((u1 - u0) / 3.3))
    for (let i = 1; i < ribs; i++) {
      const u = u0 + (u1 - u0) * i / ribs
      for (let j = 0; j <= vSteps; j++) {
        const v = v0 + (v1 - v0) * j / vSteps
        const p = roofPoint({ x: c * u - s * v, y: s * u + c * v })
        if (j) ctx.lineTo(p.x, p.y)
        else ctx.moveTo(p.x, p.y)
      }
    }
    ctx.stroke()
  }
  ctx.restore()
}

function washingtonArch(ctx: Brush, block: Block, project: Project, scale: number, vertical: number) {
  const { c, s } = block.profile.axis
  const p = (u: number, v: number, z: number) =>
    project({ x: block.x + c * u - s * v, y: block.y + s * u + c * v }, z * vertical)
  const depth = p(0, 1, 0).y > p(0, 0, 0).y ? 3.5 : -3.5
  const end = p(1, 0, 0).y > p(0, 0, 0).y ? 9.65 : -9.65
  const arch = (d: number) => {
    const face = [p(-9.65,d,0), p(-9.65,d,21), p(9.65,d,21), p(9.65,d,0), p(4.5,d,0)]
    for (let i = 0; i <= 16; i++) face.push(p(4.5 * Math.cos(Math.PI * i / 16), d, 9 + 4.5 * Math.sin(Math.PI * i / 16)))
    face.push(p(-4.5,d,0))
    return face
  }
  polygon(ctx, '#c4ac95', arch(-depth))
  const inner = -Math.sign(end)*4.5
  polygon(ctx, '#b39a82', [p(inner,-depth,0),p(inner,depth,0),p(inner,depth,9),p(inner,-depth,9)])
  polygon(ctx, '#d8c4aa', [p(end,-depth,0),p(end,depth,0),p(end,depth,21),p(end,-depth,21)])
  polygon(ctx, '#fff9eb', [p(-end,-depth,21),p(-end,depth,21),p(end,depth,21),p(end,-depth,21)])
  polygon(ctx, '#f9edd2', arch(depth))
  ctx.strokeStyle = '#bba795'
  ctx.lineWidth = Math.max(.5, scale * .17)
  ctx.stroke()
  for (const h of [16.2,19.8]) {
    polygon(ctx, '#d4bfa2', [p(-end,depth,h),p(end,depth,h),p(end,depth,h+.53),p(-end,depth,h+.53)])
    polygon(ctx, '#fffef4', [p(-end,depth,h+.53),p(end,depth,h+.53),p(end,depth,h+1),p(-end,depth,h+1)])
  }
  for (const sign of [-1,1]) {
    const a = 5.2*sign, b = 8.9*sign
    polygon(ctx, '#ddc8ab', [p(a,depth,1.2),p(b,depth,1.2),p(b,depth,12.8),p(a,depth,12.8)])
    polygon(ctx, '#fff8e9', [p(a,depth,2.4),p(b,depth,2.4),p(b,depth,12),p(a,depth,12)])
  }
}

// The observation decks and four splayed iron legs share the proportions
// and vertical compression of the WebGL tower.
function eiffel(ctx: Brush, block: Block, project: Project, scale: number, vertical: number) {
  const p = (u: number, v: number, z: number) => project({
    x: block.x + .71934 * u - .69466 * v, y: block.y + .69466 * u + .71934 * v,
  }, z * vertical)
  const girder = (a: Point, b: Point, thickness: number, colour: string) => {
    const r = Math.max(.28, thickness * scale * .5)
    const length = Math.hypot(a.x-b.x,a.y-b.y) || 1
    const dx = (b.y-a.y) * r / length, dy = (a.x-b.x) * r / length
    const face = [{x:a.x+dx,y:a.y+dy},{x:a.x-dx,y:a.y-dy},{x:b.x-dx,y:b.y-dy},{x:b.x+dx,y:b.y+dy}]
    polygon(ctx, colour, face)
  }
  const stages = [[0,62.5,15],[57,35,11.2],[116,20,8.2],[276,8,4.8],[330,1.7,1.25]]
  for (let i = 1; i < stages.length; i++) {
    const [low,r0,w0] = stages[i-1], [high,r1,w1] = stages[i]
    for (const u of [-1,1]) for (const v of [-1,1]) {
      const rail = (t: number, side: number) => {
        const r = (r0-w0/2)*(1-t) + (r1-w1/2)*t, w = (w0*(1-t)+w1*t)*side*.5
        return p(u*r,v*r+w,low+(high-low)*t)
      }
      for (const side of [-1,1]) {
        girder(rail(0,side),rail(1,side),Math.max(.85,w1*.23),side<0?'#654745':'#b07b51')
      }
      const n = i === 3 ? 11 : 5
      for (let j=0;j<n;j++) for (const side of [-1,1]) {
        girder(rail(j/n,side),rail((j+1)/n,-side),.71,'#946348')
      }
      if (i < 4) {
        const edge = (t: number) => {
          const r = (r0-w0/2)*(1-t) + (r1-w1/2)*t
          const w = .5 * ((1-t)*w0+t*w1)
          return p(u*r + w, v*(r-w), low+(high-low)*t)
        }
        girder(edge(0),edge(1),1.35,'#935531')
        for (let j=0;j<n;j++) {
          girder(edge(j/n),rail((j+1)/n,-v),.81,'#b1895e')
          girder(rail(j/n,-v),edge((j+1)/n),.68,'#79513f')
        }
      }
    }
    if (i === 1) {
      for (const u of [-1,1]) for (const face of [0,1]) {
        let prev = face ? p(-52,u*52,4) : p(u*52,-52,4)
        for (let j=1;j<=24;j++) {
          const angle = Math.PI*j/24, h = 4+41*Math.sin(angle)
          const x = u*(52-19*Math.sin(angle)), y = -52*Math.cos(angle)
          const next = face ? p(y,x,h) : p(x,y,h)
          girder(prev,next,2.6,'#795040')
          prev = next
        }
      }
    }
    if (i < 4) {
      const r = r1+1.2
      const deck = [p(-r,-r,high),p(r,-r,high),p(r,r,high),p(-r,r,high)]
      const hole = i === 1 ? .49 : .20
      const inside = [p(-r*hole,-r*hole,high),p(r*hole,-r*hole,high),p(r*hole,r*hole,high),p(-r*hole,r*hole,high)]
      for (let j=0;j<4;j++) {
        const k = (j+1)%4
        const span = [deck[j],deck[k],inside[k],inside[j]]
        polygon(ctx, '#b68964', span)
        girder(deck[j],deck[k],2.4,'#67443b')
        girder(inside[j],inside[k],1.1,'#835840')
        girder(deck[j],inside[j],.8,'#edc68d')
      }
    }
  }
}

function upperDecks(ctx: Brush, profile: Building, project: Project, scale: number, vertical: number) {
  const { steps, axis: { c, s }, roof, top } = profile
  if (!steps) return
  const unit = project(zero).y - project(zero, vertical).y
  const plan = (u: number, v: number) => ({ x: c * u - s * v, y: s * u + c * v })
  const decks = steps.map(([u, v, w, d, h]) => {
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) =>
      project(plan(u + i * w / 2, v + j * d / 2), h * vertical))
    return { ring, w, d, h, depth: project(plan(u, v)).y }
  })
  for (const { ring, w, d, h } of decks.sort((a, b) => a.depth - b.depth)) {
    const full = h - top >= 3.7 && w * d >= 22
    const upper = { ...profile, base: top, eave: h, levels: Math.max(1, Math.round((h - top) / 3.45)) }
    for (const [i, a] of ring.entries()) {
      const b = ring[(i + 1) % 4]
      if (a.x < b.x + .02) continue
      if (full) facade(ctx, a, b, i % 2 ? d : w, unit, upper)
      else {
        const dy = (h - top) * unit
        polygon(ctx, paint(roof), [a, b, { x: b.x, y: b.y + dy }, { x: a.x, y: a.y + dy }])
        ctx.fillStyle = a.y > b.y ? '#37294b54' : '#37294b88'
        ctx.fill()
      }
    }
    polygon(ctx, paint(roof), ring)
    ctx.fillStyle = '#fff8de26'
    ctx.fill()
    ctx.strokeStyle = '#fff8de70'
    ctx.lineWidth = Math.min(1.5, scale * .18)
    ctx.stroke()
  }
}

// Reuse the same spring line and taper as the WebGL structure. The
// lightweight renderer only needs the visible outline and a few openings.
function pinnacle(ctx:Brush,b:Block,project:Project,scale:number,vertical:number){
  const {wall,roof,base,eave,top,detail}=b.profile
  const step=detail?.taper
  const r=b.radius*scale*.69
  const y=(h:number)=>project(b,h*vertical).y
  const x=project(b).x,low=y(step?.low??base),edge=y(step?.low??eave),peak=y(top)
  const width=(u:number)=>r*(step?1-u*(1-step.scale):1-u**1.56)
  ctx.save()
  ctx.translate(x,0)
  ctx.fillStyle=paint(wall)
  ctx.fillRect(-r,edge,r*2,low-edge)
  const shape:Point[]=[]
  for(const side of [-1,1])for(let i=0;i<=8;i++){
    const u=side<0?i/8:1-i/8
    shape.push({x:side*width(u),y:edge+(peak-edge)*u})
  }
  polygon(ctx,paint(roof),shape)
  ctx.fillStyle='#4c314144'
  ctx.beginPath()
  ctx.moveTo(0,low);ctx.lineTo(-r,low)
  for(const a of shape.slice(0,9))ctx.lineTo(a.x,a.y)
  ctx.lineTo(0,peak);ctx.fill()
  if(r>=2){
    const n=Math.min(12,Math.max(1,Math.round((low-peak)/(r*2.3))))
    const dy=(low-peak)/n
    ctx.fillStyle='#493445'
    for(let j=0;j<n;j++){
      const v=low-(j+.8)*dy
      const w=width(Math.min(1,Math.max(0,(edge-v)/(edge-peak||1))))
      for(const t of [-.53,0,.53])ctx.fillRect((t-.14)*w,v,.28*w,dy*.62)
    }
    if(!step)oval(ctx,'#ffd457',0,peak+r*.14,r*.16,r*.19)
  }
  ctx.restore()
}

function building(ctx: Brush, block: Block, project: Project, scale: number, vertical: number, radius: number) {
  const { rings, profile } = block
  if(profile.detail?.spire||profile.detail?.taper)return pinnacle(ctx,block,project,scale,vertical)
  if(profile.detail?.stem!=null){
    const a=project(block,profile.detail.stem*vertical),b=project(block,profile.base*vertical)
    ctx.fillStyle='#d7aa5e'
    ctx.fillRect(a.x,b.y,Math.max(.8,scale*.65),a.y-b.y)
  }
  if (block.pantheon) return drawPantheon(ctx, project(block), block.pantheon.angle, scale, vertical)
  if (profile.site === 'eiffel') return eiffel(ctx, block, project, scale, vertical)
  if (profile.site === 'washington') return washingtonArch(ctx, block, project, scale, vertical)
  if (profile.style === 'portico') colonnade(ctx, profile, project, scale, vertical)
  const { eave, roof, form } = profile
  const shaped = form !== 'flat' && rings.length === 1
  const rise = project(zero).y - project(zero, vertical).y
  const faces: { a: Point, b: Point, width: number, u: Point, v: Point }[] = []
  for (const [index, ring] of rings.entries()) {
    const clockwise = (area(ring) > 0) === (index === 0)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const u = ring[j], v = ring[i]
      if (cutEdge(u, v, radius)) continue
      const a = project(u, eave * vertical), b = project(v, eave * vertical)
      if (Math.abs(a.x - b.x) < .03 || (a.x > b.x) !== clockwise) continue
      faces.push({ a, b, width: Math.hypot(v.x - u.x, v.y - u.y), u, v })
    }
  }
  faces.sort((p, q) => p.a.y + p.b.y - q.a.y - q.b.y)
  for (const { a, b, width, u, v } of faces) {
    facade(ctx, a, b, width, rise, profile)
    if (shaped) {
      const edge = [a, b]
      const steps = form === 'barrel' ? 12 : 2
      for (let i = steps; i >= 0; i--) {
        const p = { x: u.x + (v.x - u.x) * i / steps, y: u.y + (v.y - u.y) * i / steps }
        edge.push(project(p, roofHeight(profile, p) * vertical))
      }
      if (Math.abs(area(edge)) > .1) {
        polygon(ctx, paint(form === 'barrel' ? roof : profile.wall), edge)
        ctx.strokeStyle = '#fff2d4'
        ctx.lineWidth = Math.min(2.5, scale * .27)
        ctx.stroke()
      }
    }
  }

  const outline = footprint(rings, project, eave * vertical)
  ctx.save()
  ctx.fillStyle = paint(roof)
  ctx.fill(outline, 'evenodd')
  if (shaped) {
    roofPanels(ctx, block, project, scale, vertical)
    ctx.restore()
    return
  }
  ctx.clip(outline, 'evenodd')
  const center = project(block, eave * vertical)
  const r = block.radius * scale
  const light = ctx.createLinearGradient(center.x - .5 * r, center.y - .65 * r, center.x + .45 * r, center.y + .75 * r)
  light.addColorStop(0, '#fff7d84b')
  light.addColorStop(.48, '#fff7d80e')
  light.addColorStop(1, '#672c532f')
  ctx.fillStyle = light
  ctx.fillRect(center.x - r, center.y - r, r * 2, r * 2)
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.min(5.2, scale * 1.1)
  ctx.strokeStyle = '#69334b4d'
  ctx.stroke(outline)
  ctx.lineWidth = Math.min(2.6, scale * .44)
  ctx.strokeStyle = '#ffefcebf'
  ctx.stroke(outline)
  ctx.restore()
  upperDecks(ctx, profile, project, scale, vertical)
}

function parkTrees(town: Town) {
  const measured=planting(town)
  if(measured)return measured.map(({x,y,size,ink})=>({x,y,radius:size*.4,colour:paint(ink)}))
  const result: Tree[] = []
  const wet=waterTest(town)
  let seed = 711
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  function contains(p: Point, ring: Point[]) {
    let inside = false
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j]
      if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside
    }
    return inside
  }
  const palette = ['#8bd953', '#56ce74', '#4abd7d', '#abe35d', '#56cb69', '#fca1b9']
  for (const ring of town.parks) {
    const { x0, x1, y0, y1 } = bounds(ring)
    const count = Math.min(300, Math.ceil(Math.abs(area(ring)) / 135))
    for (let i = 0; i < count && result.length < 220; i++) {
      const p = { x: x0 + rnd() * (x1 - x0), y: y0 + rnd() * (y1 - y0) }
      if (!contains(p, ring) || result.some(q => Math.hypot(p.x - q.x, p.y - q.y) < 6)) continue
      if (wet(p) || town.buildings.some(r => contains(p, r))) continue
      if (town.edges.some(e => {
        const a = town.nodes[e.a], b = town.nodes[e.b], dx = b.x - a.x, dy = b.y - a.y
        const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
        return (p.x - a.x - t * dx) ** 2 + (p.y - a.y - t * dy) ** 2 < 95
      })) continue
      result.push({ ...p, radius: 1.3 + 2 * rnd(), colour: palette[Math.floor(rnd() * palette.length)] })
    }
  }
  return result
}

function tree(ctx: Brush, p: Tree, at: Point, scale: number) {
  const r = p.radius * scale, x = at.x, y = at.y - 1.42 * r
  ctx.fillStyle = '#9f6647'
  ctx.fillRect(x - .21 * r, y, .42 * r, 1.5 * r)
  oval(ctx, p.colour, x, y, r, 1.1 * r)
  oval(ctx, '#27685942', x + .07 * r, y + .15 * r, .94 * r, .94 * r)
  oval(ctx, p.colour, x - .12 * r, y - .19 * r, .87 * r, .92 * r)
  oval(ctx, '#fff7', x - .36 * r, y - .57 * r, .3 * r, .2 * r)
}

// Rasterise only the visible neighbourhood plus a scrolling margin. A large
// map or a high-DPI tablet must not allocate a canvas for the entire world.
type Cache = {
  canvas: HTMLCanvasElement, floor?: HTMLCanvasElement, anchor: Point, margin: number,
  zoom: number, w: number, h: number, ratio: number, vertical: number, props: (Block | Tree)[], paths: Lanes
}
const layers = new WeakMap<Town, Cache>()
function placement(layer: Cache, anchor: Point, scale: number) {
  const k = scale / layer.zoom
  return { x: anchor.x - (layer.anchor.x + layer.margin) * k,
    y: anchor.y - (layer.anchor.y + layer.margin) * k,
    width: (layer.w + 2 * layer.margin) * k, height: (layer.h + 2 * layer.margin) * k, k }
}

// A pre-rendered smoothstep in projected metres, matching the WebGL shader.
function makeMask() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 192
  const brush = canvas.getContext('2d')!
  brush.setTransform(4, 0, 0, 4, 96, 96)
  const fade = brush.createRadialGradient(0, 0, 10, 0, 0, 24)
  for (let i = 0; i <= 16; i++) {
    const t = i / 16
    fade.addColorStop(t, 'rgba(0,0,0,' + .78 * (1 - t * t * (3 - 2 * t)) + ')')
  }
  brush.fillStyle = fade
  brush.fillRect(-24, -24, 48, 48)
  return canvas
}

let mask: ReturnType<typeof makeMask> | undefined
function fadeScenery(ctx: Brush, points: Point[], scale: number, goal: Point|undefined, prizes: Point[],actors:ActorWindow[]) {
  const runners=points.length
  if(goal)points.push(goal)
  const {lift,radius:opening}=pickupWindow(scale)
  const radii=points.map((_,i)=>(i<runners?24:16)*scale)
  for(const pin of prizes){
    points.push({x:pin.x,y:pin.y-lift})
    radii.push(opening)
  }
  for(const actor of actors){
    points.push(actor)
    radii.push(actor.radius)
  }
  mask ??= makeMask()
  ctx.save()
  ctx.globalCompositeOperation = 'destination-out'
  // Only the closest opening affects a pixel. Bisect overlapping openings
  // before erasing so a crowd never wipes out the scenery completely.
  for (const [i, p] of points.entries()) {
    const r=radii[i]
    if (points.some((q,j)=>p.x===q.x&&p.y===q.y&&(radii[j]>r||radii[j]===r&&j<i)))continue
    ctx.save()
    ctx.translate(p.x, p.y)
    for (const [j,q] of points.entries()) {
      const dx = q.x - p.x, dy = q.y - p.y
      const other=radii[j]
      const d2=dx*dx+dy*dy
      if (!d2 || d2 >= (r+other)**2) continue
      const d=Math.sqrt(d2)
      const a = Math.atan2(dy, dx)
      ctx.rotate(a)
      ctx.beginPath()
      if(r===other)ctx.rect(-r, -r, r + d / 2, 2 * r)
      else{
        // The equal-fade boundary is a circle for unequal radii. Keep
        // the outside for the runner and the inside for the smaller pin.
        const k=d*r/(r*r-other*other)
        if(r>other)ctx.rect(-r,-r,2*r,2*r)
        ctx.moveTo(k*r+Math.abs(k)*other,0)
        ctx.arc(k*r,0,Math.abs(k)*other,0,2*Math.PI)
      }
      ctx.clip('evenodd')
      ctx.rotate(-a)
    }
    ctx.drawImage(mask, -r, -r, 2 * r, 2 * r)
    ctx.restore()
  }
  ctx.restore()
}

function landscape(ctx: Brush, town: Town, frame: Frame | undefined, project: Project, scale: number, actorZoom: number,seat:number,flockBoxes:ActorWindow[]) {
  const ratio = ctx.getTransform().a || 1
  const w = ctx.canvas.width / ratio, h = ctx.canvas.height / ratio
  const anchor = project(zero)
  const racing = !!frame
  const vertical = active(frame,'tiny') ? .23 : 1
  let layer = layers.get(town)
  let rect = layer && placement(layer, anchor, scale)
  // The chase camera eases its zoom each frame. Reuse the cached pixels
  // until the camera leaves the margin or the resolution needs refreshing.
  if (!layer || !rect || !!layer.floor !== racing || layer.vertical !== vertical || layer.ratio !== ratio || layer.w !== w || layer.h !== h ||
      rect.k < .85 || rect.k > 1.15 || rect.x > 0 || rect.y > 0 || rect.x + rect.width < w || rect.y + rect.height < h) {
    const margin = Math.min(320, Math.round(Math.max(w, h) / 3))
    const width = w + 2 * margin, height = h + 2 * margin
    const density = Math.min(ratio, Math.sqrt((racing ? 2100000 : 2800000) / (width * height)), 3960 / Math.max(width, height))
    const canvas = layer?.canvas || document.createElement('canvas')
    const floor = racing ? layer?.floor || document.createElement('canvas') : undefined
    function surface(target: HTMLCanvasElement) {
      target.width = Math.ceil(width * density)
      target.height = Math.ceil(height * density)
      const brush = target.getContext('2d')!
      brush.scale(target.width / width, target.height / height)
      brush.translate(margin, margin)
      return brush
    }
    const ink = surface(canvas)
    const paths = layer?.paths || lanes(town)
    ground(floor ? surface(floor) : ink, town, paths, project, scale)
    if(!frame)overpasses(ink,paths,project,scale)
    const props = layer?.props || [...blocks(town,paths.slabs), ...parkTrees(town)]
    // Draw connected sections together, from foundation to attic. A centred
    // roof can otherwise fall behind an offset nave or portico.
    const visible = props.map(p => ({ p, at: project(p), depth: project(('group' in p && p.group) || p).y }))
      .filter(({ p, at }) => {
        const pad = scale * ('top' in p ? p.radius + p.top * vertical + 5 : 10)
        return at.x >= -margin - pad && at.y >= -margin - pad &&
          at.x <= w + margin + pad && at.y <= h + margin + pad
      })
      .sort((a, b) => a.depth - b.depth ||
        ('base' in a.p ? a.p.base : 0) - ('base' in b.p ? b.p.base : 0) || a.at.y - b.at.y)
    ink.save()
    const r = town.radius
    ink.clip(footprint([[{ x: -r, y: -r }, { x: r, y: -r }, { x: r, y: r }, { x: -r, y: r }]], project, 0))
    for (const { p, at } of visible) {
      if ('top' in p) {
        ink.save()
        const offset = Math.min(4, p.top * vertical * .35) * scale
        ink.translate(offset, offset * .31)
        ink.fillStyle = '#55344d30'
        ink.fill(footprint(p.rings, project, 0), 'evenodd')
        ink.restore()
      } else oval(ink, '#23654944', at.x + p.radius * scale * .35, at.y, p.radius * scale * 1.18, p.radius * scale * .63)
    }
    ink.restore()
    for (const { p, at } of visible) {
      if ('top' in p) {
        const datum=p.datum??paths.land.at(p)
        const levelRoof:Project=paths.land.cells?(q,h=0)=>project(q,h+datum-paths.land.at(q)):project
        building(ink,p,levelRoof,scale,vertical,town.radius)
      }
      else tree(ink, p, at, scale)
    }
    layer = { canvas, floor, anchor, margin, zoom: scale, w, h, ratio, props, paths, vertical }
    rect = placement(layer, anchor, scale)
    layers.set(town, layer)
  }
  // Compose directly on the cleared overlay to avoid a third backing store.
  const { x, y, width, height } = rect
  ctx.save()
  if (frame && active(frame,'jelly')&&!reducedMotion.matches) {
    const squash=.025*Math.sin(frame.time*10)
    ctx.translate(w*.5,h*.5);ctx.scale(1-squash,1+squash);ctx.translate(-w*.5,-h*.5)
  }
  ctx.drawImage(layer.canvas, x, y, width, height)
  ctx.restore()
  if (frame && layer.floor) {
    const goal=frame.flock?undefined:streetTarget(frame)
    const prizes=frame.powers?.filter(p=>!p.hidden).map(p=>project(p))??[]
    const actors=actorWindows(frame.pieces,project,scale*actorZoom,w,h)
    actors.push(...hazardWindows(frame,project,scale))
    if(flockBoxes.length)actors.push(...flockBoxes)
    fadeScenery(ctx, frame.players.map(p => project(p)), scale, goal&&project(goal),prizes,actors)
    revealLanes(ctx,town,project(frame.players[seat]),anchor,scale)
    // Work from the camera towards the ground. Opaque walls hide street
    // actors, while arches, lattice gaps and player windows let them show.
    ctx.globalCompositeOperation = 'destination-over'
    drawWorld(ctx, frame, project, scale)
    drawPulls(ctx, frame, project, scale)
    drawActors(ctx, frame, project, scale * actorZoom, false)
    if(frame.flock)flatFlock(ctx,frame.flock,project,scale,actorZoom,reducedMotion.matches?0:frame.time)
    const count=attendants(frame)
    for(let n=0;n<count;n++){
      const q=project(escort(frame.players[frame.holder],actorZoom,n))
      const s=scale*actorZoom*7
      ctx.drawImage(guestImage('guard'),q.x-s/2,q.y-s*(.85+.07*Math.sin(15*frame.time+n)),s,s)
      if(n>=2){
        ctx.fillStyle='#ffc923';ctx.fillRect(q.x+.28*s,q.y-s*1.24,.065*s,1.15*s)
        ctx.fillStyle='#c441fd';ctx.fillRect(q.x+.32*s,q.y-1.23*s,.46*s,.31*s)
      }
    }
    overpasses(ctx,layer.paths,project,scale,frame)
    ctx.drawImage(layer.floor, x, y, width, height)
  }
}

function icon(ctx: Brush, kind: Kind, x: number, y: number, size: number) {
  const image = icons[kind] ??= new Image()
  const suffix = kind === 'curl' || kind === 'bob' ? '-run' : ''
  if (!image.src) image.src = import.meta.env.BASE_URL + 'icons/' + kind + suffix + '.png'
  if (image.complete && image.naturalWidth) ctx.drawImage(image, x - size / 2, y - size / 2, size, size)
  else {
    const ink = { curl: '#fc3c68', bob: '#0ac3ca', choco: '#883d32', candy: '#9f26d9', crown: '#ffd32f',
      apple: '#ff3747', berry: '#ff376a', carrot: '#ff8d0a', broccoli: '#5bcd22' }[kind]
    oval(ctx, ink, x, y, size * .39, size * .39)
  }
}

/** Isometric street view for devices without WebGL. */
export function drawFlat(ctx: Brush, town: Town, frame: Frame | undefined, project: Project, scale: number,
  hideCrown = false, looks?: Look[], actorZoom = 1, seat=0,flockBoxes:ActorWindow[]=[]): void {
  ctx.save()
  landscape(ctx, streetLayout(town), frame, project, scale, actorZoom,seat,flockBoxes)
  ctx.restore()
  if (!frame) return
  drawFlatBosses(ctx,frame,project,scale)
  for(const q of frame.doubles??[]){
    const p=frame.players[q.seat],{x,y}=project(q)
    const size=Math.max(32,scale*actorZoom*12)*(q.giant?1.69:scaleOf(p,frame))
    const img=p.effects?.chicken?guestImage('chicken'):runnerImage(looks?.[q.seat]??defaultLook(q.seat))
    ctx.drawImage(img,x-size/2,y-size*(.86+.04*Math.sin(17*frame.time+q.facing)),size,size)
  }
  drawActors(ctx, frame, project, scale * actorZoom, true, looks)
  if (!hideCrown&&!frame.team&&!frame.flock) {
    ctx.save()
    const carried = frame.holder >= 0
    const p=frame.players[frame.holder],zoom=actorZoom*(carried?scaleOf(p,frame):1)
    const at = project(frame.crown, carried ? 15.6*zoom+floatOf(p,frame) : 5.2*zoom)
    icon(ctx, 'crown', at.x, at.y, Math.max(19, scale * zoom * (carried ? 6.7 : 8.8))*(active(frame,'shrink')?2:1))
    ctx.restore()
  }
}

function drawActors(ctx: Brush, frame: Frame, project: Project, scale: number, player: boolean, looks?: Look[]): void {
  ctx.save()
  const actors = (player ? frame.players : frame.pieces).map((actor, seat) => ({ actor, seat, ...project(actor) }))
    .filter(({actor}) => !actor.hidden)
  actors.sort((a, b) => player ? a.y - b.y : b.y - a.y)
  for (const {actor, seat, x, y} of actors) {
    const runner=player?frame.players[seat]:undefined
    const size=runner?Math.max(32,scale*12)*scaleOf(runner,frame):pieceSize(actor,scale)
    if (player) {
      oval(ctx, '#5b345366', x, y, size * .35, size * .14)
      ctx.lineWidth = Math.max(2, size * .064)
      ctx.beginPath()
      ctx.ellipse(x, y, size * .405, size * .198, 0, 0, Math.PI * 2)
      ctx.strokeStyle = seatColors[seat]
      ctx.stroke()
    }
    const bob = Math.sin(frame.time * (actor.panic?22:8) + actor.facing) * size * .036
    ctx.save()
    const lift=runner?project(actor,floatOf(runner,frame)).y-y:0
    ctx.translate(x, y - size * (player ? .359 : .41) - bob+lift)
    const ahead = project({ x: actor.x + Math.sin(actor.facing), y: actor.y + Math.cos(actor.facing) })
    if (ahead.x < x) ctx.scale(-1, 1)
    if(runner){
      const stage=royal(frame,seat)
      if(runner.effects?.spin&&!reducedMotion.matches)ctx.rotate(frame.time*16)
      else if(active(frame,'disco'))ctx.rotate(.27*Math.sin(frame.time*9+seat))
      if(stage>=2){
        ctx.beginPath();ctx.moveTo(0,.01*size)
        ctx.quadraticCurveTo(-.44*size,.06*size,-.55*size,(.21+.069*Math.sin(frame.time*12))*size)
        ctx.lineTo(-.14*size,.31*size);ctx.lineTo(.19*size,.29*size);ctx.closePath()
        ctx.fillStyle='#cf1438';ctx.fill();ctx.strokeStyle='#ffdb5b';ctx.lineWidth=size*.027;ctx.stroke()
      }
      ctx.drawImage(runner.effects?.chicken?guestImage('chicken'):runnerImage(looks?.[seat]??defaultLook(seat)),-size/2,-size/2,size,size)
      if(stage>=3)for(const side of [-1,1])oval(ctx,'#271539',size*(.055+side*.083),-.037*size,.117*size,.041*size)
    }else if(actor.enemy){
      ctx.rotate(actor.enemy==='donut'?frame.time*7:Math.sin(frame.time*14)*(actor.panic?.31:.11))
      ctx.drawImage(guestImage(actor.enemy,actor.panic),-size/2,-size/2,size,size)
    }else icon(ctx, actor.kind, 0, 0, size)
    ctx.restore()
    if (!player) oval(ctx, '#5b345366', x, y, size * .35, size * .14)
  }
  ctx.restore()
}
