import { Roads, distance, type Track } from '../shared/roads.js'
import { COUNTDOWN, DURATION, JUMP, dashDelay, toScreen, type Seat, type Frame, type Notice, type Actor, type Move, type Player } from '../shared/play.js'
import type { Point,Town } from '../shared/types.js'

type Mover=Track & {kind:Actor; facing:number; rest:number; moving:boolean; path:number[]; intent?:Point; until:number}
type Girl=Mover & Player
const seats:Seat[]=[0,1]
const origin={x:0,y:0}
const mover=(p:Track,kind:Actor):Mover=>({...p,kind,facing:0,rest:0,moving:true,path:[],until:0})
const girl=(p:Track,kind:Actor):Girl=>({...mover(p,kind),score:0,boost:0,guard:false,stun:0,immune:0,burst:0,cooldown:0,hidden:false,street:'',moving:false})
const swap=(p:Track)=>{const a=p.a;p.a=p.b;p.b=a}
const others:Actor[]=['choco','candy','choco','candy','apple','carrot','berry','broccoli','apple','carrot','berry','broccoli','apple','carrot','berry','broccoli']
const pos=(q:Point)=>({x:Math.round(q.x*100)/100,y:Math.round(q.y*100)/100})
const token=(q:Mover)=>({...pos(q),kind:q.kind,facing:Math.round(q.facing*100)/100,hidden:q.rest>0})
const detail=(q:Girl):Player=>({...token(q),score:q.score,boost:q.boost,guard:q.guard,stun:q.stun,immune:q.immune,burst:q.burst,cooldown:q.cooldown,street:q.street})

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
  tie:Seat
  nextHunt=0
  events:Notice[]=[]
  counter=0
  speed:number
  constructor(town:Town,public rand=Math.random) {
    this.roads=new Roads(town)
    this.speed=17*Math.min(1.8,Math.max(.9,town.radius/225))
    this.tie=this.rand()<.5?0:1
    // A straight stretch near the search point, with identical distances to the prize.
    const start=town.edges.map(({a,b,width,name})=>{
      const mid=this.roads.point(a,b,.5), length=distance(town.nodes[a],town.nodes[b])
      const narrow=Math.max(0,5-(width||5))*9
      const end=this.roads.exits[a].length===1||this.roads.exits[b].length===1
      const cost=distance(mid,origin)+Math.max(0,35-length)*5+narrow+(name?0:12)+(end?24:0)
      return {mid,length,cost}
    }).sort((a,b)=>a.cost-b.cost)[0]
    this.crown=start.mid
    const {a,b}=start.mid,t=Math.max(.04,.5-26/start.length)
    this.girls=[girl(this.roads.point(a,b,t),'curl'),girl(this.roads.point(b,a,t),'bob')]
    for(const p of this.girls)this.street(p)
    for(let i=0;i<others.length;i++)this.pieces.push(mover(this.spawn(i),others[i]))
    this.hunt()
  }
  private spawn(i:number){
    const focus=this.girls[i%2], enemy=i<4
    const desired=(enemy?4.3+i*.7:1.8+(i%6)*1.05)*this.speed
    const {nodes,edges}=this.roads.town
    let best=Infinity,selected!:Track
    for(let j=0;j<90;j++){
      const {a,b}=edges[Math.floor(this.rand()*edges.length)]
      const p=this.roads.point(a,b,this.rand())
      const close=Math.min(...this.girls.map(g=>distance(p,g)))
      const gap=Math.min(100,...this.pieces.filter(o=>o.rest<=0).map(o=>distance(p,o)))
      const cost=Math.abs(distance(p,focus)-desired)+Math.max(0,(enemy?45:14)-close)*6+Math.max(0,28-gap)*3+
        (distance(nodes[a],nodes[b])<5?10:0)
      if(cost<best){selected=p;best=cost}
    }
    return selected
  }
  private notice(who:Seat,what:Notice['what']){
    this.events.push({id:++this.counter,who,what})
    if(this.events.length>5)this.events.shift()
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
  input(i:Seat,m:Move){
    if(!m||this.time>=DURATION)return
    const p=this.girls[i]
    if(m.type==='dash'){
      if(this.time>=0&&p.cooldown<=0&&p.stun<=0){
        p.cooldown=dashDelay;p.burst=.52;p.moving=true;this.notice(i,'dash')
      }
      return
    }
    if(!Number.isFinite(m.x)||!Number.isFinite(m.y)||Math.hypot(m.x,m.y)>5000)return
    if(m.type==='go'){
      this.follow(p,this.roads.nearest(m))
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
        if(p.guard){p.guard=false;this.notice(i,'save');continue}
        p.stun=1.15;p.boost=0;p.burst=0
        if(this.holder===i){
          this.holder=-1;this.grace=.18
          this.crown={x:p.x,y:p.y,a:p.a,b:p.b}
          this.notice(i,'drop')
        }else this.notice(i,'hit')
      }else{
        if(o.kind==='apple'||o.kind==='berry'){p.boost=4;this.notice(i,'fruit')}
        else {p.guard=true;this.notice(i,'veg')}
        o.rest=4
      }
    }
  }
  step(dt:number){
    if(this.time>=DURATION)return
    const prev=this.time
    this.time=Math.min(DURATION,this.time+dt)
    dt=this.time-Math.max(0,prev)
    if(dt<=0)return
    this.grace=Math.max(0,this.grace-dt)
    if(this.holder>=0){
      this.girls[this.holder].score+=dt
      this.jump=Math.max(0,this.jump-dt)
      if(this.jump<1e-7&&this.time<DURATION){
        const other=(1-this.holder) as Seat
        this.holder=this.lastHolder=other;this.grace=2.7;this.jump=JUMP
        this.girls[other].immune=Math.max(1.2,this.girls[other].immune)
        this.notice(other,'jump')
      }
    }
    for(const [i,p] of this.girls.entries()){
      for(const key of ['boost','burst','stun','immune','cooldown'] as const)p[key]=Math.max(0,p[key]-dt)
      let speed=this.speed*(this.holder===i?.93:1.11)
      if(p.burst>0)speed*=2.25
      else if(p.boost>0)speed*=1.43
      if(p.stun<=0)this.move(p,dt*speed,true)
    }
    if(this.time>=this.nextHunt)this.hunt()
    for(const [i,p] of this.pieces.entries()){
      if(p.rest>0){
        p.rest-=dt
        if(p.rest<=0){Object.assign(p,this.spawn(i));p.path=[]}
      }else this.move(p,dt*this.speed*(i<4?.66+.17*this.time/DURATION:.32))
    }
    for(const i of seats)this.collision(i)
    if(this.holder<0&&this.grace<=0){
      const picks=seats.filter(i=>this.girls[i].stun<=0&&this.roads.within(this.girls[i],this.crown,6))
      if(picks.length){
        const winner=picks.length===2?this.tie:picks[0]
        if(winner!==this.lastHolder)this.jump=JUMP
        this.holder=this.lastHolder=winner;this.grace=2.35;this.notice(winner,'grab')
      }
    }else if(this.holder>=0&&this.grace<=0){
      const hunter=(1-this.holder) as Seat
      if(this.girls[hunter].stun<=0&&this.roads.within(...this.girls,7)){
        this.holder=this.lastHolder=hunter;this.jump=JUMP;this.grace=2.7;this.notice(hunter,'steal')
      }
    }
  }
  frame():Frame{
    return {time:this.time,holder:this.holder,grace:this.grace,jump:this.jump,
      crown:pos(this.holder<0?this.crown:this.girls[this.holder]),
      players:[detail(this.girls[0]),detail(this.girls[1])],
      pieces:this.pieces.map(token),events:this.events.slice()}
  }
}

