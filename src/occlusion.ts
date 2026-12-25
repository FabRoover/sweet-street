import * as T from 'three'
import { TILT, toScreen } from '../shared/play'
import type { Point,Town } from '../shared/types'
import {level,relief,groundPoint,type Ground} from './relief'
import {laneMask,nearLane,farLane} from './lane-window'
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
type Windows={centres:T.Vector3[]; count:{value:number}; ratio:{value:number};
  actors:T.Vector4[]; actorCount:{value:number}}
type Lane={local:T.Vector2;uv:T.Vector2;span:{value:number};map:{value:T.Texture|null};stretch:{value:number}}
type Mask = { feet:T.Vector3[]; blocks:Block[]; surface:T.ShaderMaterial; windows:Windows;lane:Lane;town?:Town;height:Ground }
const masks = new WeakMap<T.Group,Mask>()

// View-space XY is already in projected metres with an orthographic
// camera. All runners and the fragments use the actual camera transform.
function maskMaterial(feet:T.Vector3[],windows:Windows,second:boolean,lane:Lane,deck=false) {
  const mat = new T.ShaderMaterial({
    uniforms: { feet: {value:feet}, prizes:{value:windows.centres}, prizeCount:windows.count, prizeRatio:windows.ratio,
      actors:{value:windows.actors}, actorCount:windows.actorCount,
      runner:{value:lane.local},roadOrigin:{value:lane.uv},roadSpan:lane.span,lanes:lane.map,stretch:lane.stretch },
    // Queue both passes after opaque street actors and their translucent
    // details. The first pass still writes depth, even inside a window.
    vertexColors:true, side:T.DoubleSide, transparent:true,
    depthWrite:!second, depthFunc:second?T.EqualDepth:T.LessEqualDepth,
    blending:second?T.NormalBlending:T.NoBlending,
    blendSrc:T.SrcAlphaFactor, blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.OneFactor, blendDstAlpha:T.OneMinusSrcAlphaFactor,
    defines:{...(second?{REVEAL:1}:{}),...(deck?{DECK:1}:{})},
    vertexShader: `
      uniform vec3 feet[5];
      uniform float stretch;
      varying float altitude;
      attribute float rise;
      varying vec3 tint;
      varying vec4 delta0;
      varying vec4 delta1;
      varying vec2 deltaGoal;
      varying float deltaDepth;
      vec2 cameraXY(vec3 p) {
        return (viewMatrix * vec4(p,1.)).xy;
      }
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position+vec3(0.,rise*(stretch-1.),0.), 1.0);
        gl_Position = projectionMatrix * mvPosition;
        altitude = position.y;
        tint = color;
        delta0 = mvPosition.xyxy - vec4(cameraXY(feet[0]),cameraXY(feet[1]));
        deltaDepth = mvPosition.z - (viewMatrix * vec4(feet[0],1.)).z;
        delta1 = mvPosition.xyxy - vec4(cameraXY(feet[2]),cameraXY(feet[3]));
        // A smaller opening shows the road beneath the landing marker.
        deltaGoal = (mvPosition.xy - cameraXY(feet[4])) * 1.5;
      }
    `,
    fragmentShader: `
      uniform vec3 feet[5];
      varying float altitude;
      uniform vec3 prizes[${slots}];
      uniform int prizeCount;
      uniform float prizeRatio;
      uniform vec4 actors[${maxActorWindows}];
      uniform int actorCount;
      uniform sampler2D lanes;
      uniform float roadSpan;
      uniform vec2 runner;
      uniform vec2 roadOrigin;
      varying float deltaDepth;
      varying vec3 tint;
      varying vec4 delta0;
      varying vec4 delta1;
      varying vec2 deltaGoal;
      float nearest(vec4 delta) {
        return min(dot(delta.xy,delta.xy),dot(delta.zw,delta.zw));
      }
      void main() {
        #ifdef DECK
          // Only objects below this span open a window. The lane texture
          // belongs to façades, otherwise it would erase the deck itself.
          float d2 = 10000.;
          if (altitude>feet[0].y+1.) d2=min(d2,dot(delta0.xy,delta0.xy));
          if (altitude>feet[1].y+1.) d2=min(d2,dot(delta0.zw,delta0.zw));
          if (altitude>feet[2].y+1.) d2=min(d2,dot(delta1.xy,delta1.xy));
          if (altitude>feet[3].y+1.) d2=min(d2,dot(delta1.zw,delta1.zw));
          if (altitude>feet[4].y+1.) d2=min(d2,dot(deltaGoal,deltaGoal));
        #else
        float d2 = min(min(nearest(delta0),nearest(delta1)),dot(deltaGoal,deltaGoal));
        vec2 toLane=delta0.xy-runner;
        float range2=dot(toLane,toLane);
        if(roadSpan>0. && range2<${farLane*farLane}.) {
          vec2 uv=.5+(roadOrigin+delta0.xy*vec2(1.,-1.))/roadSpan;
          float reveal=texture2D(lanes,uv).a*(1.-smoothstep(${nearLane}.,${farLane}.,sqrt(range2)));
          float radius=mix(${outer.toFixed(1)},${inner.toFixed(1)},reveal);
          d2=min(d2,radius*radius);
        }
        #endif
        // Use the same origin as delta0 so the opening follows the pickup
        // during camera motion. Overlapping reveals never add their opacity.
        for(int i=0;i<${slots};i++){
          if(i>=prizeCount) break;
          #ifdef DECK
            if (altitude<=prizes[i].z+1.) continue;
          #endif
          vec2 d=(delta0.xy-prizes[i].xy)*prizeRatio;
          d2=min(d2,dot(d,d));
        }
        // Fragments farther away than the walking figure stay solid.
        // Use the nearest normalised distance for overlapping windows.
        for(int i=0;i<${maxActorWindows};i++){
          if(i>=actorCount) break;
          vec4 a=actors[i];
          vec2 d=delta0.xy-a.xy;
          #ifdef DECK
            if(deltaDepth>a.w+1.)d2=min(d2,dot(d,d)*a.z);
          #else
            if(deltaDepth>a.w)d2=min(d2,dot(d,d)*a.z);
          #endif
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

export function prepareOcclusion(model:T.Group,town?:Town) {
  const feet = Array.from({length:5},()=>new T.Vector3().setScalar(10000))
  const lane:Lane={local:new T.Vector2(),uv:new T.Vector2(),span:{value:0},map:{value:null},stretch:{value:1}}
  const windows={centres:Array.from({length:slots},()=>new T.Vector3()),count:{value:0},ratio:{value:1},
    actors:Array.from({length:maxActorWindows},()=>new T.Vector4()),actorCount:{value:0}}
  const surface = maskMaterial(feet,windows,false,lane), material = maskMaterial(feet,windows,true,lane)
  surface.addEventListener('dispose',()=>{lane.map.value?.dispose();lane.map.value=null})
  let span:T.ShaderMaterial|undefined,opening:T.ShaderMaterial|undefined
  const blocks:Block[] = []
  for(const solid of model.children) {
    if(!(solid instanceof T.Mesh) || !solid.userData.occluder)continue
    const deck=!!solid.userData.deck
    if(deck){
      span??=maskMaterial(feet,windows,false,lane,true)
      opening??=maskMaterial(feet,windows,true,lane,true)
    }
    solid.material = deck?span!:surface
    const xyz=solid.geometry.getAttribute('position'),ground=solid.geometry.getAttribute('groundY')
    const rise=new Float32Array(xyz.count)
    if(solid.userData.building)for(let i=0;i<rise.length;i++)rise[i]=xyz.getY(i)-(ground?.getX(i)??0)
    solid.geometry.setAttribute('rise',new T.BufferAttribute(rise,1))
    solid.geometry.deleteAttribute('groundY')
    solid.renderOrder = 1
    // Reuse the same vertex/index buffers and inherit the parent's race
    // height. Both passes therefore cover exactly the same surfaces.
    const reveal = new T.Mesh(solid.geometry,deck?opening!:material)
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
      front:toScreen(max.x,max.z).y+outer-Math.min(0,min.y)*vertical,
      height:max.y*vertical
    })
  }
  masks.set(model,{feet,blocks,surface,windows,lane,town,height:town?relief(town).height:level})
}

export function updateOcclusion(model:T.Group,players:readonly Point[],scale:number,goal?:Point,
    powers:readonly (Point & {hidden:boolean})[]=[],actors:readonly ActorWindow[]=[],seat=0,stretch=1){
  const mask = masks.get(model)
  if(!mask)return
  // The radii are defined in projected metres, so CSS scale cancels out
  // at any zoom. A zero-sized viewport needs no additional passes.
  const active = players.length>0 && scale>0
  const {height:ground,lane}=mask
  const projected=active?players.map(p=>groundPoint(p,ground)):[]
  const local=projected[seat]??projected[0]
  lane.stretch.value=stretch
  if(active&&mask.town&&typeof document!=='undefined'){
    const {canvas,span}=laneMask(mask.town)
    if(!lane.map.value){
      const texture=new T.CanvasTexture(canvas)
      texture.flipY=false;texture.minFilter=T.LinearFilter;texture.generateMipmaps=false
      lane.map.value=texture
    }
    lane.span.value=span
    lane.uv.set(projected[0].x,projected[0].y)
    lane.local.set(local.x-projected[0].x,projected[0].y-local.y)
  }else lane.span.value=0
  if(active&&goal)projected.push(groundPoint(goal,ground))
  const {windows}=mask
  windows.actorCount.value=active?Math.min(actors.length,maxActorWindows):0
  for(let i=0;i<windows.actorCount.value;i++){
    const {at,lift,radius}=actors[i]
    const p=groundPoint(at,ground)
    const origin=projected[0]
    // Correct camera depth for actors on different levels of a hill.
    const depth=(p.y-origin.y)/Math.tan(TILT)+
      (ground(at.x,at.y,at.road)-ground(players[0].x,players[0].y,players[0].road))/Math.sin(TILT)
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
      const p=groundPoint(power,ground)
      p.y-=lift/scale
      projected.push(p)
      windows.centres[windows.count.value++].set(p.x-origin.x,origin.y-p.y,ground(power.x,power.y,power.road))
    }
  }
  for(const [i,feet] of mask.feet.entries()){
    const point=i===4?goal:players[i]
    if(active&&point)feet.set(point.x,ground(point.x,point.y,point.road),point.y)
    else feet.setScalar(10000)
  }
  mask.surface.blending = active?T.CustomBlending:T.NoBlending
  for(const block of mask.blocks){
    const {solid,reveal,left,right,front,back,height}=block
    if(solid.userData.deck)solid.material.blending=mask.surface.blending
    const rear = back-Math.max(0,height)*solid.scale.y*Math.max(stretch,1)
    const pad=farLane-outer
    const near = !!local&&lane.span.value>0&&local.x>=left-pad&&local.x<=right+pad&&local.y>=rear-pad&&local.y<=front+pad||
      projected.some(p=>p.x>=left&&p.x<=right&&p.y>=rear&&p.y<=front)
    // Only nearby blocks need the second pass. The first pass renders
    // everything outside the aperture in its normal, stable draw order.
    reveal.visible = near
  }
}
