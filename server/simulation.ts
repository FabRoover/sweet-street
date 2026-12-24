import { Roads, distance, type Track } from '../shared/roads.js'
import { COUNTDOWN, DURATION, JUMP, dashBuffer, dashDelay, dashDuration, shieldDuration, toScreen, type Seat, type Frame, type Notice, type Actor, type Move, type Player } from '../shared/play.js'
import type { Point,Town } from '../shared/types.js'
type Mover=Track & {kind:Actor; facing:number; rest:number; moving:boolean; path:number[]; intent?:Point; until:number}
type Girl=Mover & Player
const seats:Seat[]=[0,1]
const origin={x:0,y:0}
// Keep 25 ms ticks exact at countdown, warning and cooldown boundaries.
const seconds=(value:number)=>Math.round(value*1e6)/1e6
const remaining=(value:number,dt:number)=>Math.max(0,seconds(value-dt))
const mover=(p:Track,kind:Actor):Mover=>({...p,kind,facing:0,rest:0,moving:true,path:[],until:0})
const girl=(p:Track,kind:Actor):Girl=>({...mover(p,kind),score:0,boost:0,guard:false,shield:0,stun:0,immune:0,burst:0,cooldown:0,hidden:false,street:'',moving:false,tags:0})
const swap=(p:Track)=>{const a=p.a;p.a=p.b;p.b=a}
const others:Actor[]=['choco','candy','choco','candy','apple','carrot','berry','broccoli','apple','carrot','berry','broccoli','apple','carrot','berry','broccoli']
const pos=(q:Point)=>({x:Math.round(q.x*100)/100,y:Math.round(q.y*100)/100})
const token=(q:Mover)=>({...pos(q),kind:q.kind,facing:Math.round(q.facing*100)/100,hidden:q.rest>0})
const detail=(q:Girl):Player=>({...token(q),score:q.score,boost:q.boost,guard:q.guard,shield:q.shield,stun:q.stun,immune:q.immune,burst:q.burst,cooldown:q.cooldown,street:q.street,tags:q.tags})

// Put the prize on the street by the pin. Road segments end at bends and
// junctions, so neither the prize nor the runners need a long straight edge.
function startingLine(roads:Roads){
  const {nodes,edges}=roads.town
  const candidates=edges.map(({a,b,width,name})=>{
    const p=nodes[a],q=nodes[b],length=distance(p,q)
    const at=-(p.x*(q.x-p.x)+p.y*(q.y-p.y))/length
    const inset=Math.min(16,length/2)
    const low=roads.exits[a].length===1?inset:0
    const high=length-(roads.exits[b].length===1?inset:0)
    const crown=roads.point(a,b,Math.max(low,Math.min(at,high))/length)
    const cost=distance(crown,origin)+Math.max(0,5-(width??5))*1.5+(name?0:3)
    return {crown,cost,name}
  }).sort((a,b)=>a.cost-b.cost)
  let best:{crown:Track;first:Track;second:Track;cost:number}|undefined
  for(const {crown,cost,name} of candidates){
    if(best&&cost>=best.cost)break
    // Intersect a circle measured along the street network with each
    // road. Check the far end too, in case a loop offers a shorter route.
    const d=roads.distances(crown)
    // A fork can appear straight on screen and send a runner down an
    // adjacent lane. Prefer starts where one steer follows a shortest path.
    function easyApproach(p:Track){
      const aim=toScreen(crown.x-p.x,crown.y-p.y)
      let prev=p.a,at=p.b,dir=aim
      const facing=toScreen(nodes[at].x-nodes[prev].x,nodes[at].y-nodes[prev].y)
      if(facing.x*aim.x+facing.y*aim.y<0)return false
      while(d[at]>6){
        if(prev===crown.a&&at===crown.b||prev===crown.b&&at===crown.a)return true
        const next=roads.turn(at,prev,dir)
        if(at===crown.a&&next===crown.b||at===crown.b&&next===crown.a)return true
        if(d[next]+distance(nodes[at],nodes[next])>d[at]+1e-7)return false
        if(roads.exits[at].length>2||dir!==aim)
          dir=toScreen(nodes[next].x-nodes[at].x,nodes[next].y-nodes[at].y)
        prev=at;at=next
      }
      return true
    }
    // Retain the usual run-up on long, uninterrupted stretches.
    const {a,b}=crown,length=distance(nodes[a],nodes[b])
    const runUp=Math.min(d[a],d[b])>=26?26:24
    for(const gap of [runUp,16]){
      const spots:{p:Track;penalty:number}[]=[]
      if(d[a]>=gap)spots.push({p:roads.point(a,b,(d[a]-gap)/length),penalty:0})
      if(d[b]>=gap)spots.push({p:roads.point(b,a,(d[b]-gap)/length),penalty:0})
      for(const e of edges){
        if(e.a===a&&e.b===b||d[e.a]>=gap&&d[e.b]>=gap)continue
        const len=distance(nodes[e.a],nodes[e.b])
        const penalty=name&&e.name!==name?2:0
        for(const i of [e.a,e.b]){
          const j=i===e.a?e.b:e.a,t=gap-d[i]
          if(t>0&&t<=len&&d[j]+len-t>=gap-1e-7)
            spots.push({p:roads.point(j,i,1-t/len),penalty})
        }
      }
      // Opposite approaches make a straight run towards the crown natural.
      for(const spot of spots)if(!easyApproach(spot.p))spot.penalty+=8
      for(let i=0;i<spots.length;i++)for(let j=i+1;j<spots.length;j++){
        const first=spots[i].p,second=spots[j].p
        const apart=distance(first,second)
        if(apart<gap)continue
        const score=cost+spots[i].penalty+spots[j].penalty+(2*gap-apart)*.55+(runUp-gap)*.25
        if(!best||score<best.cost)best={crown,first,second,cost:score}
      }
    }
  }
  if(best)return best
  // Very small networks may have no two positions 16 m from a shared point.
  const length=({a,b}:Track)=>distance(nodes[a],nodes[b])
  const {a,b}=candidates.map(c=>c.crown).reduce((u,v)=>length(u)>length(v)?u:v)
  return {crown:roads.point(a,b,.5),first:roads.point(a,b,.04),second:roads.point(b,a,.04)}
}

export class Chase {
  roads:Roads
  girls:[Girl,Girl]
  pieces:Mover[]=[]
  time=-COUNTDOWN
  crown:Track
  holder=-1
  lastHolder=-1
  jump=JUMP
  grace=0
  graceTotal=0
  tie:Seat
  nextHunt=0
  private dashAt:[number,number]=[Infinity,Infinity]
  events:Notice[]=[]
  counter=0
  speed:number
  constructor(town:Town,public rand=Math.random) {
    this.roads=new Roads(town)
    this.speed=17*Math.min(1.8,Math.max(.9,town.radius/225))
    this.tie=this.rand()<.5?0:1
    const start=startingLine(this.roads)
    this.crown=start.crown
    this.girls=[girl(start.first,'curl'),girl(start.second,'bob')]
    for(const p of this.girls)this.street(p)
    for(let i=0;i<others.length;i++)this.pieces.push(mover(this.spawn(i),others[i]))
    this.hunt()
  }
  private spawn(i:number){
    const focus=this.girls[i%2], enemy=i<4
    const desired=(enemy?3.7+i*.66:1.8+(i%6)*1.05)*this.speed
    const {nodes,edges}=this.roads.town
    const field=this.roads.distances(focus)
    let best=Infinity,selected!:Track
    for(let j=0;j<90;j++){
      const {a,b}=edges[Math.floor(this.rand()*edges.length)]
      const p=this.roads.point(a,b,this.rand())
      const close=Math.min(...this.girls.map(g=>distance(p,g)))
      const gap=Math.min(100,...this.pieces.filter(o=>o.rest<=0).map(o=>distance(p,o)))
      // A sweet across a block may be hundreds of metres away on foot.
      // Stage encounters by running distance along the actual lanes.
      const run=Math.min(field[a]+distance(p,nodes[a]),field[b]+distance(p,nodes[b]))
      const cost=Math.abs(run-desired)+Math.max(0,(enemy?45:14)-close)*9+Math.max(0,24-gap)*3+
        (distance(nodes[a],nodes[b])<5?10:0)
      if(cost<best){selected=p;best=cost}
    }
    return selected
  }
  private notice(who:Seat,what:Notice['what'],impact?:{at:Point;sweet:'candy'|'choco'}){
    this.events.push({id:++this.counter,who,what,...impact})
    // Both runners can dash and clear several sweets between broadcasts.
    if(this.events.length>12)this.events.shift()
  }
  private protect(duration:number){
    this.grace=this.graceTotal=duration
  }
  private street(p:Girl){
    p.street=this.roads.exits[p.a].find(e=>e.to===p.b)?.name||''
  }
  private follow(p:Mover,goal:Track){
    const steps=this.roads.route(p,goal)
    if(steps.shift()===p.a)swap(p)
    p.path=steps
    p.moving=true
    p.intent=undefined
  }
  private dash(i:Seat){
    const p=this.girls[i]
    this.dashAt[i]=Infinity
    p.cooldown=dashDelay
    p.burst=dashDuration
    p.moving=true
    this.notice(i,'dash')
    // A sweet already in reach may be behind us after the first step.
    this.smash(i)
  }
  private smash(i:Seat){
    for(const o of this.pieces){
      if(o.rest>0||(o.kind!=='candy'&&o.kind!=='choco'))continue
      if(!this.roads.within(this.girls[i],o,6.5))continue
      o.rest=4
      this.notice(i,'smash',{at:pos(o),sweet:o.kind})
    }
  }
  private releaseDashes(){
    if(this.time>=DURATION)return
    for(const i of seats)if(this.dashAt[i]<=this.time)this.dash(i)
  }
  input(i:Seat,m:Move){
    if(!m||this.time>=DURATION)return
    const p=this.girls[i]
    if(m.type==='dash'){
      // One pending press per runner. Steering stays independent, and
      // repeated presses cannot stack or shorten a cooldown.
      const wait=Math.max(-this.time,p.cooldown,p.stun)
      if(wait<=0)this.dash(i)
      else if(wait<=dashBuffer)this.dashAt[i]=seconds(this.time+wait)
      return
    }
    if(!Number.isFinite(m.x)||!Number.isFinite(m.y)||Math.hypot(m.x,m.y)>5000)return
    if(m.type==='go'){
      // Rounded display coordinates can sit closer to a bridge overhead.
      this.follow(p,this.holder<0&&distance(m,this.crown)<.01?this.crown:this.roads.nearest(m))
    }else if(m.type==='turn'){
      const r=Math.hypot(m.x,m.y)
      if(r<.01)return
      p.intent={x:m.x/r,y:m.y/r};p.until=this.time+2.6
      const a=this.roads.nodes[p.a],b=this.roads.nodes[p.b]
      const v=toScreen(b.x-a.x,b.y-a.y)
      const dot=(p.intent.x*v.x+p.intent.y*v.y)/Math.hypot(v.x,v.y)
      if(dot<(p.moving?-.72:0))swap(p)
      p.path=[];p.moving=true
    }
  }
  private hunt(){
    for(let i=0;i<4;i++){
      const p=this.pieces[i]
      if(p.rest>0)continue
      const victim=this.girls[i<2?i:this.holder<0?i%2:this.holder]
      // The wrapped sweets occasionally aim ahead at the next junction.
      const goal=i%2&&distance(p,victim)>42&&victim.moving?{...victim,...this.roads.nodes[victim.b]}:victim
      this.follow(p,goal)
    }
    this.nextHunt=this.time+.48
  }
  private move(p:Mover,amount:number,player=false){
    if(!p.moving)return
    const {nodes,exits}=this.roads
    for(let n=0;n<12&&amount>0;n++){
      const a=nodes[p.a],b=nodes[p.b],left=distance(p,b)
      p.facing=Math.atan2(b.x-a.x,b.y-a.y)
      if(left>amount){p.x+=(b.x-p.x)*amount/left;p.y+=(b.y-p.y)*amount/left;break}
      p.x=b.x;p.y=b.y;amount-=left
      let next=p.path.shift()
      if(next===undefined){
        if(player){
          const dir=p.intent&&p.until>=this.time?p.intent:toScreen(b.x-a.x,b.y-a.y)
          next=this.roads.turn(p.b,p.a,dir)
          if(exits[p.b].length>2)p.intent=undefined
        }else{
          const choices=exits[p.b].filter(e=>e.to!==p.a)
          next=choices[Math.floor(this.rand()*choices.length)]?.to??p.a
        }
      }
      p.a=p.b;p.b=next
      if(player)this.street(p as Girl)
    }
  }
  private collision(i:Seat){
    const p=this.girls[i]
    for(const [j,o] of this.pieces.entries()){
      if(o.rest>0||p.stun>0||!this.roads.within(p,o,6.5))continue
      if(j<4){
        if(p.immune>0)continue
        o.rest=3.5;p.immune=2.2
        if(p.guard){p.guard=false;p.shield=0;this.notice(i,'save');continue}
        p.stun=1.15;p.boost=0;p.burst=0;this.dashAt[i]=Infinity
        if(this.holder===i){
          this.holder=-1;this.protect(.18)
          this.crown={x:p.x,y:p.y,a:p.a,b:p.b}
          this.notice(i,'drop')
        }else this.notice(i,'hit')
      }else{
        if(o.kind==='apple'||o.kind==='berry'){p.boost=4;this.notice(i,'fruit')}
        else {p.guard=true;p.shield=shieldDuration;this.notice(i,'veg')}
        o.rest=4
      }
    }
  }
  step(dt:number){
    if(this.time>=DURATION||!Number.isFinite(dt)||dt<=0)return
    // Split at a transfer or either end of a dash, even on fractional ticks.
    const transfer=this.time>=0&&this.holder>=0&&this.jump>0?this.jump:Infinity
    const before=Math.min(transfer,seconds(Math.min(...this.dashAt)-this.time),
      this.girls[0].burst||Infinity,this.girls[1].burst||Infinity)
    if(before>0&&before<dt){
      this.step(before)
      this.step(seconds(dt-before))
      return
    }
    const prev=this.time
    this.time=seconds(Math.min(DURATION,this.time+dt))
    dt=seconds(this.time-Math.max(0,prev))
    if(dt<=0){
      if(this.time===0)this.releaseDashes()
      return
    }
    this.grace=remaining(this.grace,dt)
    if(this.holder>=0){
      const wearer=this.girls[this.holder]
      wearer.score=seconds(wearer.score+dt)
      this.jump=remaining(this.jump,dt)
      if(this.jump===0&&this.time<DURATION){
        const other=(1-this.holder) as Seat
        this.holder=this.lastHolder=other;this.protect(2.7);this.jump=JUMP
        this.girls[other].immune=Math.max(1.2,this.girls[other].immune)
        this.notice(other,'jump')
      }
    }
    const gap=distance(...this.girls)
    for(const [i,p] of this.girls.entries()){
      const moving=remaining(dt,p.stun)
      for(const key of ['boost','shield','stun','immune','cooldown'] as const)p[key]=remaining(p[key],dt)
      p.guard=p.shield>0
      let speed=this.speed*(this.holder===i?.93:1.11)
      if(p.burst>0)speed*=2.25
      else if(p.boost>0)speed*=1.43
      // Give a new wearer a brief head start when the runners are close.
      if(this.holder>=0&&gap<20&&this.grace>1.68&&this.girls[1-i].moving){
        if(this.holder===i)speed*=1.33
        else speed*=.64
      }
      if(moving>0)this.move(p,moving*speed,true)
    }
    if(this.time>=this.nextHunt)this.hunt()
    for(const [i,p] of this.pieces.entries()){
      if(p.rest>0){
        p.rest=remaining(p.rest,dt)
        if(p.rest<=0){Object.assign(p,this.spawn(i));p.path=[]}
      }else this.move(p,dt*this.speed*(i<4?.66+.17*this.time/DURATION:.32))
    }
    // Resolve both runners' smashes before ordinary hits. This includes
    // the final sprint tick and a buffered dash starting at this instant.
    for(const i of seats){
      const p=this.girls[i]
      if(p.burst>0){this.smash(i);p.burst=remaining(p.burst,dt)}
    }
    this.releaseDashes()
    for(const i of seats)this.collision(i)
    if(this.holder<0&&this.grace<=0){
      const picks=seats.filter(i=>this.girls[i].stun<=0&&this.roads.within(this.girls[i],this.crown,6))
      if(picks.length){
        const winner=picks.length===2?this.tie:picks[0]
        if(winner!==this.lastHolder)this.jump=JUMP
        this.holder=this.lastHolder=winner;this.protect(2.35);this.notice(winner,'grab')
      }
    }else if(this.holder>=0&&this.grace<=0){
      const hunter=(1-this.holder) as Seat
      if(this.girls[hunter].stun<=0&&this.roads.within(...this.girls,7)){
        this.girls[hunter].tags++
        this.holder=this.lastHolder=hunter;this.jump=JUMP;this.protect(2.7);this.notice(hunter,'steal')
      }
    }
  }
  frame():Frame{
    return {time:this.time,holder:this.holder,grace:this.grace,graceTotal:this.graceTotal,jump:this.jump,
      crown:pos(this.holder<0?this.crown:this.girls[this.holder]),
      players:[detail(this.girls[0]),detail(this.girls[1])],
      pieces:this.pieces.map(token),events:this.events.slice()}
  }
}
