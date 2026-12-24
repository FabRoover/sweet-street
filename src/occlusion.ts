import * as T from 'three'
import { TILT, toScreen } from '../shared/play'
import type { Point } from '../shared/types'
import { pickupWindow } from './pickups'
import { maxActorWindows,type ActorWindow } from './actor-windows'

const inner = 10, outer = 24, minimum = .22
const vertical = Math.cos(TILT)

type Block = {
  solid: T.Mesh<T.BufferGeometry,T.Material>
  reveal: T.Mesh
  left: number
  right: number
  front: number
  back: number
  height: number
}
// Four-player rooms have at most six uncollected specials.
const slots=6
type Windows={centres:T.Vector2[]; count:{value:number}; ratio:{value:number};
  actors:T.Vector4[]; actorCount:{value:number}}
type Mask = { feet:T.Vector2[]; blocks:Block[]; surface:T.ShaderMaterial; windows:Windows }
const masks = new WeakMap<T.Group,Mask>()

// View-space XY is already in projected metres with an orthographic
// camera. All runners and the fragments use the actual camera transform.
function maskMaterial(feet:T.Vector2[],windows:Windows,second:boolean) {
  const mat = new T.ShaderMaterial({
    uniforms: { feet: {value:feet}, prizes:{value:windows.centres}, prizeCount:windows.count, prizeRatio:windows.ratio,
      actors:{value:windows.actors}, actorCount:windows.actorCount },
    // Queue both passes after opaque street actors and their translucent
    // details. The first pass still writes depth, even inside a window.
    vertexColors:true, side:T.DoubleSide, transparent:true,
    depthWrite:!second, depthFunc:second?T.EqualDepth:T.LessEqualDepth,
    blending:second?T.NormalBlending:T.NoBlending,
    blendSrc:T.SrcAlphaFactor, blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.OneFactor, blendDstAlpha:T.OneMinusSrcAlphaFactor,
    defines:second?{REVEAL:1}:{},
    vertexShader: `
      uniform vec2 feet[5];
      varying vec3 tint;
      varying vec4 delta0;
      varying vec4 delta1;
      varying vec2 deltaGoal;
      varying float deltaDepth;
      vec2 cameraXY(vec2 p) {
        return (viewMatrix * vec4(p.x,0.,p.y,1.)).xy;
      }
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        tint = color;
        delta0 = mvPosition.xyxy - vec4(cameraXY(feet[0]),cameraXY(feet[1]));
        deltaDepth = mvPosition.z - (viewMatrix * vec4(feet[0].x,0.,feet[0].y,1.)).z;
        delta1 = mvPosition.xyxy - vec4(cameraXY(feet[2]),cameraXY(feet[3]));
        // A smaller opening shows the road beneath the landing marker.
        deltaGoal = (mvPosition.xy - cameraXY(feet[4])) * 1.5;
      }
    `,
    fragmentShader: `
      uniform vec2 prizes[${slots}];
      uniform int prizeCount;
      uniform float prizeRatio;
      uniform vec4 actors[${maxActorWindows}];
      uniform int actorCount;
      varying float deltaDepth;
      varying vec3 tint;
      varying vec4 delta0;
      varying vec4 delta1;
      varying vec2 deltaGoal;
      float nearest(vec4 delta) {
        return min(dot(delta.xy,delta.xy),dot(delta.zw,delta.zw));
      }
      void main() {
        float d2 = min(min(nearest(delta0),nearest(delta1)),dot(deltaGoal,deltaGoal));
        // Use the same origin as delta0 so the opening follows the pickup
        // during camera motion. Overlapping reveals never add their opacity.
        for(int i=0;i<${slots};i++){
          if(i>=prizeCount) break;
          vec2 d=(delta0.xy-prizes[i])*prizeRatio;
          d2=min(d2,dot(d,d));
        }
        // Fragments farther away than the walking figure stay solid.
        // Use the nearest normalised distance for overlapping windows.
        for(int i=0;i<${maxActorWindows};i++){
          if(i>=actorCount) break;
          vec4 a=actors[i];
          vec2 d=delta0.xy-a.xy;
          if(deltaDepth>a.w)d2=min(d2,dot(d,d)*a.z);
        }
        const float radius2 = ${(outer*outer).toFixed(1)};
        #ifdef REVEAL
          if (d2 >= radius2) discard;
          float weight = smoothstep(${inner.toFixed(1)}, ${outer.toFixed(1)}, sqrt(d2));
          gl_FragColor = vec4(tint, mix(${minimum}, 1., weight));
        #else
          // Preserve the street and any visible pickups in the aperture
          // until we know which layer of scenery is nearest.
          gl_FragColor = vec4(tint, step(radius2,d2));
        #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
  mat.forceSinglePass = true
  return mat
}

export function prepareOcclusion(model:T.Group) {
  const feet = Array.from({length:5},()=>new T.Vector2().setScalar(10000))
  const windows={centres:Array.from({length:slots},()=>new T.Vector2()),count:{value:0},ratio:{value:1},
    actors:Array.from({length:maxActorWindows},()=>new T.Vector4()),actorCount:{value:0}}
  const surface = maskMaterial(feet,windows,false), material = maskMaterial(feet,windows,true)
  const blocks:Block[] = []
  for(const solid of model.children) {
    if(!(solid instanceof T.Mesh) || !solid.userData.occluder)continue
    solid.material = surface
    solid.renderOrder = 1
    // Reuse the same vertex/index buffers and inherit the parent's race
    // height. Both passes therefore cover exactly the same surfaces.
    const reveal = new T.Mesh(solid.geometry,material)
    reveal.renderOrder = 2
    reveal.visible = false
    solid.add(reveal)
    solid.geometry.computeBoundingBox()
    const {min,max} = solid.geometry.boundingBox!
    blocks.push({
      solid,reveal,
      left:toScreen(min.x,max.z).x-outer,
      right:toScreen(max.x,min.z).x+outer,
      back:toScreen(min.x,min.z).y-outer,
      front:toScreen(max.x,max.z).y+outer,
      height:max.y*vertical
    })
  }
  masks.set(model,{feet,blocks,surface,windows})
}

export function updateOcclusion(model:T.Group,players:readonly Point[],scale:number,goal?:Point,
    powers:readonly (Point & {hidden:boolean})[]=[],actors:readonly ActorWindow[]=[]){
  const mask = masks.get(model)
  if(!mask)return
  // The radii are defined in projected metres, so CSS scale cancels out
  // at any zoom. A zero-sized viewport needs no additional passes.
  const active = players.length>0 && scale>0
  const projected=active?players.map(p=>toScreen(p.x,p.y)):[]
  if(active&&goal)projected.push(toScreen(goal.x,goal.y))
  const {windows}=mask
  windows.actorCount.value=active?Math.min(actors.length,maxActorWindows):0
  for(let i=0;i<windows.actorCount.value;i++){
    const {at,lift,radius}=actors[i]
    const p=toScreen(at.x,at.y)
    const origin=projected[0]
    // At ground level, depth and projected Y are proportional for this
    // fixed camera. Compare against the feet even when the face bobs.
    const depth=(p.y-origin.y)/Math.tan(TILT)
    p.y-=lift/scale
    projected.push(p)
    windows.actors[i].set(p.x-origin.x,origin.y-p.y,(outer*scale/radius)**2,depth)
  }
  windows.count.value=0
  if(active&&powers.length){
    const {lift,radius}=pickupWindow(scale)
    windows.ratio.value=outer*scale/radius
    const origin=projected[0]
    for(const power of powers){
      if(power.hidden||windows.count.value>=slots)continue
      const p=toScreen(power.x,power.y)
      p.y-=lift/scale
      projected.push(p)
      windows.centres[windows.count.value++].set(p.x-origin.x,origin.y-p.y)
    }
  }
  for(const [i,feet] of mask.feet.entries()){
    const point=i===4?goal:players[i]
    if(active&&point)feet.set(point.x,point.y)
    else feet.setScalar(10000)
  }
  mask.surface.blending = active?T.CustomBlending:T.NoBlending
  for(const block of mask.blocks){
    const {solid,reveal,left,right,front,back,height}=block
    const rear = back-height*solid.scale.y
    const near = projected.some(p=>p.x>=left&&p.x<=right&&p.y>=rear&&p.y<=front)
    // Only nearby blocks need the second pass. The first pass renders
    // everything outside the aperture in its normal, stable draw order.
    reveal.visible = near
  }
}
