import * as T from 'three'
import { TILT, toScreen } from '../shared/play'
import type { Point } from '../shared/types'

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
type Mask = { feet:T.Vector4; blocks:Block[]; surface:T.ShaderMaterial }
const masks = new WeakMap<T.Group,Mask>()

// View-space XY is already in projected metres with an orthographic
// camera. Both feet and the fragments use the actual camera transform.
function maskMaterial(feet:T.Vector4,second:boolean) {
  const mat = new T.ShaderMaterial({
    uniforms: { feet: {value:feet} },
    // Queue both passes after opaque street actors and their translucent
    // details. The first pass still writes depth, even inside a window.
    vertexColors:true, side:T.DoubleSide, transparent:true,
    depthWrite:!second, depthFunc:second?T.EqualDepth:T.LessEqualDepth,
    blending:second?T.NormalBlending:T.NoBlending,
    blendSrc:T.SrcAlphaFactor, blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.OneFactor, blendDstAlpha:T.OneMinusSrcAlphaFactor,
    defines:second?{REVEAL:1}:{},
    vertexShader: `
      uniform vec4 feet;
      varying vec3 tint;
      varying vec4 delta;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        tint = color;
        delta.xy = mvPosition.xy - (viewMatrix * vec4(feet.x,0.,feet.y,1.)).xy;
        delta.zw = mvPosition.xy - (viewMatrix * vec4(feet.z,0.,feet.w,1.)).xy;
      }
    `,
    fragmentShader: `
      varying vec3 tint;
      varying vec4 delta;
      void main() {
        float d2 = min(dot(delta.xy,delta.xy),dot(delta.zw,delta.zw));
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
  const feet = new T.Vector4().setScalar(10000)
  const surface = maskMaterial(feet,false), material = maskMaterial(feet,true)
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
  masks.set(model,{feet,blocks,surface})
}

export function updateOcclusion(model:T.Group,players:readonly Point[],scale:number) {
  const mask = masks.get(model)
  if(!mask)return
  const one = players[0], two = players[1]??one
  // The radii are defined in projected metres, so CSS scale cancels out
  // at any zoom. A zero-sized viewport needs no additional passes.
  const active = !!one && scale>0
  const a = active?toScreen(one.x,one.y):null
  const b = active&&one!==two?toScreen(two.x,two.y):null
  if(active)mask.feet.set(one.x,one.y,two.x,two.y)
  else mask.feet.setScalar(10000)
  mask.surface.blending = active?T.CustomBlending:T.NoBlending
  for(const block of mask.blocks){
    const {solid,reveal,left,right,front,back,height}=block
    const rear = back-height*solid.scale.y
    const near = !!(a&&a.x>=left&&a.x<=right&&a.y>=rear&&a.y<=front ||
                    b&&b.x>=left&&b.x<=right&&b.y>=rear&&b.y<=front)
    // Only nearby blocks need the second pass. The first pass renders
    // everything outside the aperture in its normal, stable draw order.
    reveal.visible = near
  }
}
