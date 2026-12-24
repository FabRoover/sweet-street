import { Roads, distance, type Track } from '../shared/roads.js'
import { pace } from '../shared/pace.js'
import { Highlights, raceAwards } from '../shared/awards.js'
import { COUNTDOWN, DURATION, JUMP, dashBuffer, dashDelay, dashDuration, shieldDuration, nextHolder, playerCount,
  freezeDuration, magnetDuration, toScreen, type Seat, type Frame, type Notice, type Actor,
  type Move, type Player, type Bonus } from '../shared/play.js'
import type { Point,Town } from '../shared/types.js'
type Mover=Track & {kind:Actor; facing:number; rest:number; moving:boolean; path:number[]; intent?:Point; until:number}
type Girl=Mover & Player
type Pickup=Track & {kind:Bonus['kind'];rest:number}
const bonusKinds:Bonus['kind'][]=['freeze','magnet','magnet','freeze']
const bonusDelay=12
function clearance(q:Point,objects:Point[]){
  let gap=Infinity
  for(const p of objects){
    const v=toScreen(p.x-q.x,p.y-q.y)
    gap=Math.min(gap,Math.hypot(v.x,v.y))
  }
  return gap
}
const origin={x:0,y:0}
// Keep 25 ms ticks exact at countdown, warning and cooldown boundaries.
const seconds=(value:number)=>Math.round(value*1e6)/1e6
const remaining=(value:number,dt:number)=>Math.max(0,seconds(value-dt))
const mover=(p:Track,kind:Actor):Mover=>({...p,kind,facing:0,rest:0,moving:true,path:[],until:0})
const girl=(p:Track,kind:Actor):Girl=>({...mover(p,kind),score:0,boost:0,guard:false,shield:0,magnet:0,stun:0,immune:0,burst:0,cooldown:0,hidden:false,street:'',moving:false,tags:0})
const swap=(p:Track)=>{const a=p.a;p.a=p.b;p.b=a}
const others:Actor[]=['choco','candy','choco','candy','apple','carrot','berry','broccoli','apple','carrot','berry','broccoli','apple','carrot','berry','broccoli']
const pos=(q:Point)=>({x:Math.round(q.x*100)/100,y:Math.round(q.y*100)/100})
const token=(q:Mover)=>({...pos(q),kind:q.kind,facing:Math.round(q.facing*100)/100,hidden:q.rest>0})
const detail=(q:Girl):Player=>({...token(q),score:q.score,boost:q.boost,guard:q.guard,shield:q.shield,magnet:q.magnet,stun:q.stun,immune:q.immune,burst:q.burst,cooldown:q.cooldown,street:q.street,tags:q.tags})

// Put the prize on the street by the pin. Road segments end at bends and
// junctions, so neither the prize nor the runners need a long straight edge.
function startingLine(roads:Roads,count:number){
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
  })
  // With more runners a nearby junction often has three or four equally
  // long approaches, even if it isn't the nearest point on any street.
  if(count>2)for(const [a,exits] of roads.exits.entries()){
    if(exits.length>=3)candidates.push({crown:roads.point(a,exits[0].to,0),cost:distance(nodes[a],origin),name:undefined})
  }
  candidates.sort((a,b)=>a.cost-b.cost)
  if(count>2)candidates.splice(64)
  let best:{crown:Track;starts:Track[];cost:number}|undefined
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
    const staggered:Track[]=[]
    for(const gap of count===2?[runUp,16]:[24,34,44,16,54,64]){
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
      if(count>2){
        if(gap===24||gap===34)staggered.push(...spots.map(s=>s.p))
        if(spots.length>=count){
          // Spread the starts around the walking-distance circle. Greedy
          // spacing keeps the cost small even near a busy interchange.
          for(const seed of spots.slice(0,8)){
            const starts=[seed.p]
            let score=cost+Math.abs(gap-24)+seed.penalty
            while(starts.length<count){
              let choice:Track|undefined,extra=Infinity
              for(const {p,penalty} of spots){
                const clear=clearance(p,starts)
                if(clear<10)continue
                const loss=penalty+Math.max(0,22-clear)*2
                if(loss<extra){choice=p;extra=loss}
              }
              if(!choice)break
              starts.push(choice);score+=extra
            }
            if(starts.length===count&&(!best||score<best.cost))best={crown,starts,cost:score}
          }
        }
        continue
      }
      for(let i=0;i<spots.length;i++)for(let j=i+1;j<spots.length;j++){
        const first=spots[i].p,second=spots[j].p
        const apart=distance(first,second)
        if(apart<gap)continue
        const score=cost+spots[i].penalty+spots[j].penalty+(2*gap-apart)*.55+(runUp-gap)*.25
        if(!best||score<best.cost)best={crown,starts:[first,second],cost:score}
      }
    }
    // Sparse networks sometimes offer only two directions. Use two
    // rows on the actual lanes, and draw lots for positions each race.
    const rowCost=cost+Math.max(110,Math.min(220,roads.town.radius*.65))
    if(count>2&&(!best||rowCost<best.cost)){
      const starts:Track[]=[]
      for(const p of staggered){
        if(clearance(p,starts)>=6)starts.push(p)
        if(starts.length===count){best={crown,starts,cost:rowCost};break}
      }
    }
  }
  if(best)return best
  // Very small networks may have no two positions 16 m from a shared point.
  const length=({a,b}:Track)=>distance(nodes[a],nodes[b])
  const {a,b}=candidates.map(c=>c.crown).reduce((u,v)=>length(u)>length(v)?u:v)
  const starts=[roads.point(a,b,.04),roads.point(b,a,.04),roads.point(a,b,.22),roads.point(b,a,.22)]
  return {crown:roads.point(a,b,.5),starts:starts.slice(0,count)}
}

export class Chase {
  roads:Roads
  girls:Girl[]
  pieces:Mover[]=[]
  bonuses:Pickup[]=[]
  freeze=0
  time=-COUNTDOWN
  crown:Track
  holder=-1
  lastHolder=-1
  jump=JUMP
  grace=0
  graceTotal=0
  tie:Seat
  nextHunt=0
  private seats:Seat[]
  private highlights:Highlights[]
  private awards?:Frame['awards']
  private dashAt:number[]
  events:Notice[]=[]
  counter=0
  private readonly baseSpeed:number
  private rate=1
  // Both movement and the bot's travel estimates use metres per real second.
  get speed(){return this.baseSpeed*this.rate}
  setSpeed(value:unknown){
    this.rate=pace(value)
    return this.rate
  }
  constructor(town:Town,public rand=Math.random,count=2) {
    count=playerCount(count)
    this.seats=Array.from({length:count},(_,i)=>i as Seat)
    this.highlights=this.seats.map(()=>new Highlights())
    this.dashAt=Array(count).fill(Infinity)
    this.roads=new Roads(town)
    this.baseSpeed=17*Math.min(1.8,Math.max(.9,town.radius/225))
    this.tie=this.seats[Math.floor(this.rand()*count)]
    const {crown,starts}=startingLine(this.roads,count)
    this.crown=crown
    if(count>2)for(let i=count-1;i>0;i--){
      const j=Math.floor(this.rand()*(i+1))
      ;[starts[i],starts[j]]=[starts[j],starts[i]]
    }
    this.girls=starts.map((start,i)=>girl(start,i%2?'bob':'curl'))
    for(const p of this.girls)this.street(p)
    // Reserve clear positions for the four stationary rewards first.
    for(let i=0;i<bonusKinds.length;i++)this.bonuses.push(this.spawnBonus(i))
    for(let i=0;i<others.length;i++)this.pieces.push(mover(this.spawn(i),others[i]))
    this.hunt()
  }
  private spawnBonus(i:number):Pickup{
    // One close pickup per runner, then the complementary kind a little
    // farther away. Evaluate walking distance and on-screen clearance
    // separately so neither a bridge nor a long bend hides the reward.
    const focus=this.girls[(i+this.tie)%this.girls.length]
    const field=this.roads.distances(focus), desired=i<this.girls.length?22:40
    const {edges,nodes}=this.roads.town
    const clearOf:Point[]=this.holder<0?[...this.girls,this.crown]:[...this.girls]
    const bonuses=this.bonuses.filter((p,j)=>j!==i&&p.rest<=0)
    const pieces=this.pieces.filter(p=>p.rest<=0)
    let best=Infinity,choice:Track|undefined
    for(const {a,b} of edges){
      const direct=a===focus.a&&b===focus.b||a===focus.b&&b===focus.a
      if(!direct&&Math.min(field[a],field[b])>desired+best)continue
      const length=distance(nodes[a],nodes[b]),samples=Math.ceil(length/3)
      for(let j=0;j<samples;j++){
        const t=(j+.5)/samples, q=this.roads.point(a,b,t)
        const walk=direct?distance(focus,q):Math.min(field[a]+length*t,field[b]+length*(1-t))
        if(Math.abs(walk-desired)>=best)continue
        const nearby=clearance(q,clearOf),other=clearance(q,bonuses)
        if(nearby<10||other<11)continue
        const cost=Math.abs(walk-desired)+Math.max(0,15-nearby)*5+
          Math.max(0,18-other)*4+Math.max(0,11-clearance(q,pieces))*6
        if(cost<best){best=cost;choice=q}
      }
    }
    // A tiny road can run out of space. Wait for room instead of
    // placing another pickup on top of the crown or a stationary runner.
    const {a,b,x,y}=choice??focus
    return {a,b,x,y,kind:bonusKinds[i],rest:choice?0:bonusDelay}
  }
  private winner(picks:Seat[]){
    if(picks.length===this.girls.length)return this.tie
    return picks.length===1?picks[0]:picks[Math.floor(this.rand()*picks.length)]
  }
  private collectBonuses(dt:number){
    for(const [index,pickup] of this.bonuses.entries()){
      if(pickup.rest>0){
        pickup.rest=remaining(pickup.rest,dt)
        if(!pickup.rest)Object.assign(pickup,this.spawnBonus(index))
        continue
      }
      const picks=this.seats.filter(i=>this.girls[i].stun<=0&&this.roads.within(this.girls[i],pickup,6.5))
      if(!picks.length)continue
      const i=this.winner(picks)
      if(pickup.kind==='freeze')this.freeze=freezeDuration
      else this.girls[i].magnet=magnetDuration
      pickup.rest=bonusDelay
      this.notice(i,pickup.kind,{at:pos(pickup)})
    }
  }
  private spawn(i:number){
    const focus=this.girls[i%this.girls.length], enemy=i<4
    const desired=(enemy?3.7+i*.66:1.8+(i%6)*1.05)*this.baseSpeed
    const {nodes,edges}=this.roads.town
    const field=this.roads.distances(focus)
    const bonuses=this.bonuses.filter(o=>o.rest<=0)
    let best=Infinity,selected!:Track
    for(let j=0;j<90;j++){
      const {a,b}=edges[Math.floor(this.rand()*edges.length)]
      const p=this.roads.point(a,b,this.rand())
      const close=Math.min(...this.girls.map(g=>distance(p,g)))
      const gap=Math.min(100,...this.pieces.filter(o=>o.rest<=0).map(o=>distance(p,o)))
      // A sweet across a block may be hundreds of metres away on foot.
      // Stage encounters by running distance along the actual lanes.
      const run=Math.min(field[a]+distance(p,nodes[a]),field[b]+distance(p,nodes[b]))
      const cost=Math.abs(run-desired)+Math.max(0,(enemy?45:14)-close)*9+
        Math.max(0,24-gap)*3+Math.max(0,13-clearance(p,bonuses))*40+
        (distance(nodes[a],nodes[b])<5?10:0)
      if(cost<best){selected=p;best=cost}
    }
    return selected
  }
  private notice(who:Seat,what:Notice['what'],impact?:Pick<Notice,'at'|'sweet'|'snack'>){
    const event={id:++this.counter,who,what,...impact}
    this.highlights[who].note(event,this.time)
    this.events.push(event)
    // Two magnets or dashes can collect many pieces between broadcasts.
    if(this.events.length>24)this.events.shift()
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
    for(const i of this.seats)if(this.dashAt[i]<=this.time)this.dash(i)
  }
  input(i:Seat,m:Move){
    if(!m||!this.girls[i]||this.time>=DURATION)return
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
      const victim=this.girls[i<this.girls.length||this.holder<0?i%this.girls.length:this.holder]
      // The wrapped sweets occasionally aim ahead at the next junction.
      const goal=i%2&&distance(p,victim)>42&&victim.moving?{...victim,...this.roads.nodes[victim.b]}:victim
      this.follow(p,goal)
    }
    this.nextHunt=this.time+.48
  }
  private move(p:Mover,amount:number,player?:Highlights){
    if(!p.moving)return
    const {nodes,exits}=this.roads
    for(let n=0;n<12&&amount>0;n++){
      const a=nodes[p.a],b=nodes[p.b],left=distance(p,b)
      if(player)player.metres+=Math.min(amount,left)
      p.facing=Math.atan2(b.x-a.x,b.y-a.y)
      if(left>amount){p.x+=(b.x-p.x)*amount/left;p.y+=(b.y-p.y)*amount/left;break}
      p.x=b.x;p.y=b.y;amount-=left
      if(player){
        if(exits[p.b].length===1)player.deadEnds++
        if(exits[p.b].length>2)player.junctions.add(p.b)
      }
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
        if(this.freeze>0||p.immune>0)continue
        o.rest=3.5;p.immune=2.2
        if(p.guard){p.guard=false;p.shield=0;this.notice(i,'save');continue}
        p.stun=1.15;p.boost=0;p.burst=0;this.dashAt[i]=Infinity
        if(this.holder===i){
          this.holder=-1;this.protect(.18)
          this.crown={x:p.x,y:p.y,a:p.a,b:p.b}
          this.notice(i,'drop')
        }else this.notice(i,'hit')
      }else this.eat(i,o)
    }
  }
  private eat(i:Seat,o:Mover){
    const p=this.girls[i],snack=o.kind
    if(snack!=='apple'&&snack!=='berry'&&snack!=='carrot'&&snack!=='broccoli')return
    const fruit=snack==='apple'||snack==='berry'
    this.highlights[i].food[snack]++
    if(fruit)p.boost=4
    else {p.guard=true;p.shield=shieldDuration}
    this.notice(i,fruit?'fruit':'veg',p.magnet>0?{at:pos(o),snack}:undefined)
    o.rest=4
  }
  private attract(i:Seat){
    const p=this.girls[i]
    if(p.magnet<=0||p.stun>0)return
    // A direct pickup wins over a distant magnet. Measure along streets,
    // including corners, and send the original point for the animation.
    for(let j=4;j<this.pieces.length;j++){
      const o=this.pieces[j]
      if(o.rest<=0&&this.roads.within(p,o,32))this.eat(i,o)
    }
  }
  step(dt:number){
    if(this.time>=DURATION||!Number.isFinite(dt)||dt<=0)return
    // Split at a transfer or either end of a dash, even on fractional ticks.
    const transfer=this.time>=0&&this.holder>=0&&this.jump>0?this.jump:Infinity
    const before=Math.min(transfer,seconds(Math.min(...this.dashAt)-this.time),
      ...this.girls.map(p=>p.burst||Infinity))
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
    const sweetTime=remaining(dt,this.freeze)
    this.freeze=remaining(this.freeze,dt)
    if(this.holder>=0){
      const wearer=this.girls[this.holder]
      wearer.score=seconds(wearer.score+dt)
      this.jump=remaining(this.jump,dt)
      if(this.jump===0&&this.time<DURATION){
        const other=nextHolder(this.holder,this.girls.length)
        this.holder=this.lastHolder=other;this.protect(2.7);this.jump=JUMP
        this.girls[other].immune=Math.max(1.2,this.girls[other].immune)
        this.notice(other,'jump')
      }
    }
    const wearer=this.girls[this.holder]
    const close=wearer&&this.grace>1.68?this.girls.filter(p=>p!==wearer&&distance(p,wearer)<20):[]
    for(const [i,p] of this.girls.entries()){
      const moving=remaining(dt,p.stun)
      for(const key of ['boost','shield','magnet','stun','immune','cooldown'] as const)p[key]=remaining(p[key],dt)
      p.guard=p.shield>0
      let speed=this.speed*(this.holder===i?.93:1.11)
      if(p.burst>0)speed*=2.25
      else if(p.boost>0)speed*=1.43
      // Give a new wearer a brief head start when the runners are close.
      if(p===wearer&&close.some(q=>q.moving))speed*=1.33
      else if(wearer?.moving&&close.includes(p))speed*=.64
      if(moving>0)this.move(p,moving*speed,this.highlights[i])
    }
    this.collectBonuses(dt)
    if(!this.freeze&&this.time>=this.nextHunt)this.hunt()
    for(const [i,p] of this.pieces.entries()){
      if(p.rest>0){
        p.rest=remaining(p.rest,dt)
        if(p.rest<=0){Object.assign(p,this.spawn(i));p.path=[]}
      }else if(i>=4)this.move(p,dt*this.speed*.32)
      else if(!this.freeze&&sweetTime>0)this.move(p,sweetTime*this.speed*(.66+.17*this.time/DURATION))
    }
    // Resolve all runners' smashes before ordinary hits. This includes
    // the final sprint tick and a buffered dash starting at this instant.
    for(const i of this.seats){
      const p=this.girls[i]
      if(p.burst>0){this.smash(i);p.burst=remaining(p.burst,dt)}
    }
    this.releaseDashes()
    for(const i of this.seats)this.collision(i)
    for(const i of this.seats)this.attract(i)
    if(this.holder<0&&this.grace<=0){
      const picks=this.seats.filter(i=>this.girls[i].stun<=0&&this.roads.within(this.girls[i],this.crown,6))
      if(picks.length){
        const winner=this.winner(picks)
        if(winner!==this.lastHolder)this.jump=JUMP
        this.holder=this.lastHolder=winner;this.protect(2.35);this.notice(winner,'grab')
      }
    }else if(this.holder>=0&&this.grace<=0){
      const holder=this.holder as Seat
      const hunters=this.seats.filter(i=>i!==holder&&this.girls[i].stun<=0&&this.roads.within(this.girls[i],wearer,7))
      if(hunters.length){
        if(wearer.guard){
          wearer.guard=false;wearer.shield=0
          this.protect(2);this.notice(holder,'block')
        }else{
          const hunter=this.winner(hunters)
          this.girls[hunter].tags++
          this.holder=this.lastHolder=hunter;this.jump=JUMP;this.protect(2.7);this.notice(hunter,'steal')
        }
      }
    }
  }
  frame():Frame{
    // Reuse the same honours for every seat and any reconnects.
    if(this.time>=DURATION)this.awards??=raceAwards(this.highlights,this.girls)
    return {time:this.time,holder:this.holder,grace:this.grace,graceTotal:this.graceTotal,jump:this.jump,
      ...(this.awards?{awards:this.awards}:{}),
      crown:pos(this.holder<0?this.crown:this.girls[this.holder]),
      players:this.girls.map(detail),
      pieces:this.pieces.map(token),freeze:this.freeze,
      bonuses:this.bonuses.map(p=>({...pos(p),kind:p.kind,hidden:p.rest>0})),events:this.events.slice()}
  }
}
