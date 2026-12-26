import * as T from 'three'
import {ANGLE,type Trip} from '../shared/play'
import {part} from './figures'
import type {Ground} from './relief'

const gold=0xffbc12,light=0xffec6c,plum=0x39113f
function chest(){
  const group=new T.Group()
  part(group,'royal treasure',[0,0,0],s=>{
    s.box(plum,0,2.1,0,10.4,4.6,6.6,.6)
    s.box(0x9c2176,0,2.1,0,10,4.3,6.8,.6)
    for(const y of [.35,4])s.box(gold,0,y,0,10.6,.84,7.1,.33)
    for(const side of [-1,1]){
      s.box(gold,3.51*side,2.1,0,1,4.4,7.16,.26)
      for(const y of [1,3])s.oval(light,3.51*side,y,3.62,.25)
    }
    s.box(gold,0,3.93,3.65,2.66,2.92,.8,.38)
    s.oval(plum,0,4.2,4.06,.43)
    s.box(plum,0,3.78,4.08,.44,.91,.15,.08)
    for(let i=-2;i<=2;i++)s.oval(light,i*1.65,4.44,1,.93,.55,.98)
  })
  const lid=part(group,'treasure lid',[0,4.51,-3.45],s=>{
    s.box(0xd53864,0,.81,3.45,10.1,2.35,6.8,1)
    s.box(gold,0,0,3.45,10.6,.62,7.1,.22)
    for(const x of [-3.51,3.51])s.box(gold,x,.91,3.45,1,2.5,7.03,.45)
    s.oval(gold,0,1.98,3.45,1.68,.71,1.68)
    s.add(new T.OctahedronGeometry(1.4),0x27f4ff,0,2.58,3.45)
  })
  return {group,lid}
}

function landmark(){
  const group=new T.Group()
  part(group,'landmark pin',[0,0,0],s=>{
    s.add(new T.ConeGeometry(3.56,6,12).rotateZ(Math.PI),0xec1e62,0,3.2,0)
    s.oval(plum,0,6.75,0,4.64,4.64,2.42,0,0,0,20)
    s.oval(0xff2565,0,6.75,.34,4.25,4.25,2.26,0,0,0,20)
    s.oval(0xfff5dd,0,6.75,2.33,2.76,2.76,.64)
    s.oval(0xff8d37,0,6.75,2.9,1.73,1.73,.43)
    s.add(new T.OctahedronGeometry(1.39),light,0,6.75,3.22)
  })
  return group
}

// Share one mesh per prop for the entire session. Both render in the
// street layer with a small scenery opening, exactly like the sweets.
export class TripProps{
  private prize?:ReturnType<typeof chest>
  private pin?:T.Group
  constructor(private parent:T.Group){}
  draw(goal:Trip|undefined,ground:Ground,time:number){
    if(this.prize)this.prize.group.visible=false
    if(this.pin)this.pin.visible=false
    if(!goal||goal.kind!=='chest'&&goal.kind!=='landmark')return
    let group:T.Group
    const t=time?time-goal.starts:0
    if(goal.kind==='chest'){
      if(!this.prize){this.prize=chest();this.parent.add(this.prize.group)}
      group=this.prize.group
      this.prize.lid.rotation.x=-.16-.46*Math.max(0,Math.sin(t*4.2))**3
    }else{
      if(!this.pin){this.pin=landmark();this.parent.add(this.pin)}
      group=this.pin
    }
    group.visible=true
    group.position.set(goal.x,ground(goal.x,goal.y,goal.road)+1.1+.58*Math.sin(t*4),goal.y)
    group.rotation.set(goal.kind==='landmark'?-.45:-.09,ANGLE+.24*Math.sin(t*2.3),0,'YXZ')
  }
}
