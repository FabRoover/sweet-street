import * as T from 'three'
import {ANGLE,TILT,type Frame} from '../shared/play'
import type {BossKind} from '../shared/survival'
import type {Ground} from './relief'
import {bossFigure} from './boss-figures'
import {bossLift,bossRadius,bossScale} from './boss-layout'

const shade=new T.CircleGeometry(1,32)
const shadow=new T.MeshBasicMaterial({color:0x481534,transparent:true,opacity:.31,depthWrite:false})
const flash=new T.MeshStandardMaterial({vertexColors:true,roughness:.56,emissive:0xff946b,emissiveIntensity:.65})
function create(kind:BossKind){
  const actor=bossFigure(kind)
  const disk=new T.Mesh(shade,shadow)
  disk.rotation.x=-Math.PI/2
  const meshes:T.Mesh[]=[]
  actor.group.traverse(o=>{if(o instanceof T.Mesh)meshes.push(o)})
  const material=meshes[0].material
  return {...actor,disk,meshes,material}
}

// Never allocate new geometry as waves arrive. A given kind only needs
// one rig, or two when a defeated boss splits into smaller opponents.
export class BossStage{
  private pool=new Map<string,ReturnType<typeof create>>()
  constructor(private layer:T.Group){}
  draw(f:Frame,scale:number,ground:Ground,still:boolean){
    for(const {disk,group} of this.pool.values())disk.visible=group.visible=false
    for(const b of f.bosses??[]){
      const key=this.pool.get(b.kind)?.group.visible?b.kind+' twin':b.kind
      let obj=this.pool.get(key)
      if(!obj){
        obj=create(b.kind)
        this.pool.set(key,obj)
        this.layer.add(obj.disk,obj.group)
      }
      const {group,pose,disk,meshes,material}=obj
      const r=bossRadius(scale,b.mini)/scale,street=ground(b.x,b.y,b.road)
      const t=still?0:f.time
      const turn=b.escaping?f.trip:b.lane?.at(-1)
      const yaw=turn?Math.atan2(turn.x-b.x,turn.y-b.y)-ANGLE:0
      group.visible=disk.visible=true
      disk.position.set(b.x,street+.44,b.y)
      disk.scale.setScalar(r*(b.kind==='ice'?.58:.79))
      // Pumps the same arms and legs twice as fast as a normal run.
      // The small squash and leap reset immediately on reaching the goal.
      const sprint=b.escaping&&!still,hop=sprint?Math.abs(Math.sin(t*10)):0
      group.position.set(b.x,street+(bossLift+.24*hop)*r/Math.cos(TILT),b.y)
      group.rotation.set(0,ANGLE+(turn?.34*Math.sin(yaw):.12*Math.sin(3*t)),sprint?.18*Math.sin(t*10):0,'YXZ')
      const size=r*bossScale,stretch=sprint?.13*(2*hop-1):0
      group.scale.set(size*(1-stretch*.55),size*(1+stretch),size)
      pose(sprint?t*1.2:t,!!b.charge||!!b.escaping,!!b.warning,!!b.blink)
      for(const mesh of meshes)mesh.material=b.blink?flash:material
    }
  }
}
