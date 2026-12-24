import * as T from 'three'

export type XYZ = [number, number, number]
type Ink = number
const paint = new Map<Ink, T.Color>()
const { sin, cos, PI } = Math

// The town is static. Bake directional shading in linear colour and batch all
// the tiny details into a few meshes per visible part of the neighbourhood.
export class Batch {
  readonly foundations:{start:number;x:number;z:number}[]=[]
  position: number[] = []
  color: number[] = []
  index: number[] = []
  shadows: boolean

  constructor(shadows = false) { this.shadows = shadows }

  finish(material: T.Material) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.position, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.color, this.shadows ? 4 : 3))
    geo.setIndex(this.index)
    const mesh=new T.Mesh(geo,material)
    if(this.foundations.length)mesh.userData.foundations=this.foundations
    return mesh
  }
}

export class Frame {
  batch: Batch
  x: number
  z: number
  c: number
  s: number
  constructor(batch: Batch, x: number, z: number, c = 1, s = 0) {
    this.batch = batch
    this.x = x
    this.z = z
    this.c = c
    this.s = s
  }

  shift(x: number, z: number, turn = 0) {
    const c = cos(turn), s = sin(turn)
    return new Frame(this.batch, this.x+x*this.c-z*this.s, this.z+x*this.s+z*this.c,
      this.c*c-this.s*s, this.s*c+this.c*s)
  }

  light(x: number, y: number, z: number) {
    const dot = -.48*(this.c*x-this.s*z)+.76*y+.44*(this.s*x+this.c*z)
    return .61 + .18*y + .39*Math.max(-.37, dot)
  }

  vertex(x: number, y: number, z: number, ink: Ink, light = 1, alpha = 1) {
    let col = paint.get(ink)
    if (!col) { col = new T.Color(ink); paint.set(ink, col) }
    const data = this.batch
    const id = data.position.length / 3
    data.position.push(this.x + x*this.c-z*this.s, y, this.z+x*this.s+z*this.c)
    data.color.push(col.r*light, col.g*light, col.b*(.85*light+.15))
    if (data.shadows) data.color.push(alpha)
    return id
  }

  quad(ink: Ink, a: XYZ, b: XYZ, c: XYZ, d: XYZ, light = 1, top = light) {
    const i = this.vertex(...a, ink, light)
    this.vertex(...b, ink, light)
    this.vertex(...c, ink, top)
    this.vertex(...d, ink, top)
    this.batch.index.push(i, i+1, i+2, i, i+2, i+3)
  }

  floor(ink: Ink, x: number, y: number, z: number, w: number, d: number) {
    const l = x-w/2, r = x+w/2, a = z-d/2, b = z+d/2
    this.quad(ink,[l,y,a],[r,y,a],[r,y,b],[l,y,b])
  }

  front(ink: Ink, x: number, y: number, z: number, w: number, h: number, light = 1) {
    const l = x-w/2, r = x+w/2, a = y-h/2, b = y+h/2
    this.quad(ink,[l,a,z],[r,a,z],[r,b,z],[l,b,z], light*.9, light)
  }

  box(ink: Ink, x: number, y: number, z: number, w: number, h: number, d: number, ao = .9) {
    const l = x-w/2, r = x+w/2, a = z-d/2, b = z+d/2, m = y-h/2, n = y+h/2
    const f = this.light(0,0,1), g = this.light(0,0,-1)
    const i = this.light(-1,0,0), j = this.light(1,0,0)
    this.quad(ink,[l,m,b],[r,m,b],[r,n,b],[l,n,b], f*ao, f)
    this.quad(ink,[l,m,a],[r,m,a],[r,n,a],[l,n,a], g*ao, g)
    this.quad(ink,[l,m,b],[l,m,a],[l,n,a],[l,n,b], i*ao, i)
    this.quad(ink,[r,m,b],[r,m,a],[r,n,a],[r,n,b], j*ao, j)
    this.floor(ink,x,n,z,w,d)
  }

  disk(ink: Ink, x: number, y: number, z: number, w: number, d = w, n = 16, alpha = 1) {
    const id = this.vertex(x,y,z,ink,1,alpha)
    for (let i=0; i<n; i++) {
      const a = 2*PI*i/n
      this.vertex(x+w*cos(a),y,z+d*sin(a),ink,1,this.batch.shadows ? 0 : alpha)
      this.batch.index.push(id,id+i+1,id+1+(i+1)%n)
    }
  }

  oval(ink: Ink, x: number, y: number, z: number, rx: number, ry: number, rz: number, n=8, m=5) {
    const first = this.vertex(x,y-ry,z,ink,.56)
    for (let j=1; j<m; j++) {
      const a = PI*j/m, ny = -cos(a), r = sin(a)
      for (let i=0; i<n; i++) {
        const b = 2*PI*i/n, nx = r*cos(b), nz = r*sin(b)
        const id = this.vertex(x+rx*nx,y+ry*ny,z+rz*nz,ink,this.light(nx,ny,nz))
        const next = (i===n-1 ? id-n+1 : id+1)
        if (j===1) this.batch.index.push(first,id,next)
        else this.batch.index.push(id-n,id,next,next,next-n,id-n)
      }
    }
    const last = this.vertex(x,y+ry,z,ink,1.12)
    for (let i=0; i<n; i++) this.batch.index.push(last,last-n+i,last-n+(i+1)%n)
  }
}

export class District {
  private foundation?:{x:number;z:number}
  anchor(ring:readonly {x:number;y:number}[]){
    if(!ring.length){this.foundation=undefined;return}
    let x=0,z=0
    for(const p of ring){x+=p.x;z+=p.y}
    this.foundation={x:x/ring.length,z:z/ring.length}
  }
  private batches = new Map<string, Batch>()
  private buildings = new Map<string, Batch>()
  readonly shade = new Batch(true)
  readonly ground = new Frame(new Batch(),0,0)

  at(x: number, z: number, c=1, s=0) {
    const key = Math.floor(x/85)+','+Math.floor(z/85)
    let b = this.batches.get(key)
    if (!b) { b = new Batch(); this.batches.set(key,b) }
    return new Frame(b,x,z,c,s)
  }

  building(x: number, z: number) {
    const key = Math.floor(x/85)+','+Math.floor(z/85)
    let b = this.buildings.get(key)
    if (!b) { b = new Batch(); this.buildings.set(key,b) }
    b.foundations.push({start:b.position.length/3,...(this.foundation??{x,z})})
    return new Frame(b,0,0)
  }

  shadow(x: number, z: number, w: number, d: number, opacity=.5) {
    const a = new Frame(this.shade,x,z)
    a.disk(0x1d4249,0,.078,0,w,d,12,opacity)
  }

  finish() {
    const group = new T.Group()
    const solid = new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide})
    const soft = new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide, transparent:true, depthWrite:false})
    soft.forceSinglePass = true
    const ground = this.ground.batch.finish(solid)
    // Draw the street surface before any building masks.
    ground.renderOrder = -1
    group.add(ground)
    const addBlock = (b: Batch,building: boolean) => {
      const mesh = b.finish(solid)
      mesh.userData.occluder = true
      mesh.userData.building = building
      group.add(mesh)
    }
    for (const b of this.batches.values()) addBlock(b,false)
    for (const b of this.buildings.values()) addBlock(b,true)
    if (this.shade.index.length) group.add(this.shade.finish(soft))
    return group
  }
}
