import {DURATION,toScreen,type Award,type Duckling,type Flock,type Notice,type Seat} from './play.js'
import type {Point} from './types.js'
import {Roads,distance,sameRoad,type Track} from './roads.js'
import type {Highlights} from './awards.js'

type Bird=Track & Duckling & {wildUntil:number}
type Runner=Track & {score:number;guard:boolean;shield:number;burst:number;stun:number;immune:number;stealSpent:boolean}
type Leg=Track & {length:number}
type DuckEvent=Pick<Notice,'at'|'count'|'points'|'target'|'gold'|'poolBonus'|'cutLine'>
type Publish=(seat:Seat,what:Notice['what'],event:DuckEvent)=>void
const tally=(birds:Bird[])=>birds.reduce((n,b)=>n+(b.gold?5:1),0)
const track=({a,b,x,y}:Track)=>({a,b,x,y})
const nearest=(p:Track,list:Track[])=>{
  let best=Infinity
  for(const q of list)best=Math.min(best,distance(p,q))
  return best
}
const turn=(p:Track)=>{const a=p.a;p.a=p.b;p.b=a}
const groupStats=()=>({delivered:0,biggest:0,gold:0,longest:0,stolen:0,protected:0,last:-1})

// The queue follows metres of actual travel. A leg starts at each corner
// or reversal, never interpolating through a block or under an overpass.
class Trail {
  private legs:Leg[]=[]
  private total=0
  constructor(private roads:Roads,private limit:number){}
  record(p:Track,step:number){
    if(step<=0)return
    let head=this.legs[0]
    if(!head||head.a!==p.a||head.b!==p.b||Math.abs(distance(head,p)-head.length)>.001){
      head={...track(p),length:0}
      this.legs.unshift(head)
    }
    head.length+=step
    this.total+=step
    while(this.total-this.legs.at(-1)!.length>this.limit)this.total-=this.legs.pop()!.length
  }
  arrange(player:Runner,line:Bird[]){
    if(!line.length)return
    const {nodes}=this.roads
    let i=0,back=0
    for(const [j,bird] of line.entries()){
      const offset=8+j*7
      while(i<this.legs.length&&back+this.legs[i].length<offset)back+=this.legs[i++].length
      const seg=this.legs[i]
      if(seg){
        const end=nodes[seg.b],t=(seg.length+back-offset)/distance(seg,end)
        bird.a=seg.a;bird.b=seg.b
        bird.x=seg.x+(end.x-seg.x)*t
        bird.y=seg.y+(end.y-seg.y)*t
      }else{
        // A stationary runner can be joined even before moving eight metres.
        // Extend the start of the trail backwards using real streets.
        const p=track(this.legs.at(-1)??player)
        let left=offset-back
        for(let n=0;n<100;n++){
          const a=nodes[p.a],b=nodes[p.b],span=distance(p,a)
          if(span>=left){
            p.x+=(a.x-p.x)*left/span;p.y+=(a.y-p.y)*left/span
            break
          }
          const prev=this.roads.turn(p.a,p.b,toScreen(a.x-b.x,a.y-b.y))
          left-=span;p.x=a.x;p.y=a.y;p.b=p.a;p.a=prev
        }
        Object.assign(bird,p)
      }
      const a=nodes[bird.a],b=nodes[bird.b]
      bird.facing=Math.atan2(b.x-a.x,b.y-a.y)
    }
  }
}

export class DuckRace{
  readonly loose:Bird[]=[]
  readonly lines:Bird[][]
  readonly pools:Track[]=[]
  private visited:Set<Track>[]
  private gathering:Bird[]=[]
  readonly trails:Trail[]
  private spots:Track[]=[]
  private stats:ReturnType<typeof groupStats>[]
  private nextVisit=4
  private visit=0
  private seats:Seat[]
  constructor(private roads:Roads,private players:Runner[],center:Track,
              private rand:()=>number,private winner:(seats:Seat[])=>Seat,
              private publish:Publish,private pos:(p:Track)=>Point){
    this.seats=players.map((_,i)=>i as Seat)
    this.visited=players.map(()=>new Set())
    this.lines=players.map(()=>[])
    this.stats=players.map(groupStats)
    const {nodes}=roads
    const field=this.gapFrom(center)
    let length=0
    // Sampling roads in metres avoids a strong bias towards tiny segments
    // in a finely mapped roundabout. Ignore disconnected visual fragments.
    for(const {a,b} of roads.town.edges){
      const len=distance(nodes[a],nodes[b])
      if(len<.01||!Number.isFinite(field(roads.point(a,b,0))))continue
      length+=len
      const intervals=Math.ceil(len/10)
      for(let n=0;n<intervals;n++)this.spots.push(roads.point(a,b,(n+.5)/intervals))
    }
    const count=Math.min(24+3*players.length,Math.max(6,Math.ceil(length/19)))
    this.trails=players.map(()=>new Trail(roads,count*7+9))
    const extent=this.spots.reduce((max,p)=>Math.max(max,field(p)),0)
    const poolCount=extent<55?1:extent<125?2:Math.min(5,Math.ceil(extent/125)+1)
    // Everyone can bank an opening duck along the shared approach.
    // More distant pools serve different branches of the street network.
    this.pools.push(center)
    const fields=[field]
    for(let i=1;i<poolCount;i++){
      let best=-Infinity,selected=center
      for(const p of this.spots){
        const walk=field(p),clear=nearest(p,this.pools)
        const target=Math.min(160,extent*.77)
        const spread=Math.min(...fields.map(g=>g(p)))
        const value=Math.min(spread,180)*.85-Math.abs(walk-target)
          -Math.max(0,55-clear)*3-Math.max(0,30-nearest(p,players))*3
        if(value>best){best=value;selected=p}
      }
      if(nearest(selected,this.pools)<24)break
      this.pools.push(selected);fields.push(this.gapFrom(selected))
    }

    // Give every player the same first invitation, on the actual run-up.
    for(const p of players){
      const path=roads.route(p,center),q=track(p)
      if(path.shift()===q.a)turn(q)
      let left=Math.min(12,field(p)*.5)
      while(path.length&&left>distance(q,nodes[q.b])){
        left-=distance(q,nodes[q.b])
        q.x=nodes[q.b].x;q.y=nodes[q.b].y;q.a=q.b;q.b=path.shift()!
      }
      const span=distance(q,nodes[q.b])
      if(span>0){
        q.x+=(nodes[q.b].x-q.x)*left/span
        q.y+=(nodes[q.b].y-q.y)*left/span
      }
      // Allow a little clearance for tight forks and staggered starts.
      // Keep both ducklings out of reach of the same runner.
      const packed=players.some(other=>other!==p&&roads.within(other,q,16))
      this.add(packed?p:q)
    }
    while(this.loose.length<count){
      const i=this.loose.length,from=players[i%players.length]
      this.add(this.spawn(this.gapFrom(from),30+this.rand()*Math.min(150,extent)),i%16===Math.min(8,count-1))
    }
  }
  private add(p:Track,gold=false){
    const bird={...track(p),id:this.loose.length,...(gold?{gold:true}:{}),wildUntil:0,facing:0}
    this.face(bird)
    this.loose.push(bird)
  }
  private face(p:Bird){
    const a=this.roads.nodes[p.a],b=this.roads.nodes[p.b]
    p.facing=Math.atan2(b.x-a.x,b.y-a.y)
  }
  private gapFrom(from:Track){
    const d=this.roads.distances(from),nodes=this.roads.nodes
    return (p:Track)=>sameRoad(from,p)?distance(from,p):
      Math.min(d[p.a]+distance(p,nodes[p.a]),d[p.b]+distance(p,nodes[p.b]))
  }
  private spawn(gap:(p:Track)=>number,desired:number){
    let pick=this.spots[0],best=Infinity
    for(let i=0;i<60;i++){
      const q=this.spots[Math.floor((i+this.rand())*this.spots.length/60)]
      const cost=Math.abs(gap(q)-desired)+Math.max(0,19-nearest(q,this.loose))*3+
        Math.max(0,24-nearest(q,this.pools))*5+Math.max(0,16-nearest(q,this.players))*6
      if(cost<best){pick=q;best=cost}
    }
    const p=track(pick)
    if(this.rand()<.5)turn(p)
    return p
  }
  private walk(bird:Bird,metres:number){
    for(let n=0;n<12&&metres>0;n++){
      const end=this.roads.nodes[bird.b],span=distance(bird,end)
      if(span>metres){
        bird.x+=(end.x-bird.x)*metres/span
        bird.y+=(end.y-bird.y)*metres/span
        return
      }
      bird.x=end.x;bird.y=end.y;metres-=span
      const choices=this.roads.exits[bird.b].filter(e=>e.to!==bird.a)
      const next=choices[Math.floor(this.rand()*choices.length)]?.to??bird.a
      bird.a=bird.b;bird.b=next
      this.face(bird)
    }
  }
  // Re-seed an isolated part of town if play has moved away. Always use
  // distant ducks so a duck someone can see never vanishes mid-chase.
  private visitStreet(time:number){
    if(time<this.nextVisit)return
    this.nextVisit=time+1.4
    const player=this.players[this.visit++%this.players.length]
    const gap=this.gapFrom(player)
    if(this.loose.filter(p=>gap(p)<63).length>=2)return
    const bird=this.loose.find(p=>nearest(p,this.players)>135&&!p.gold&&!this.gathering.includes(p))
    if(!bird)return
    Object.assign(bird,this.spawn(gap,52));this.face(bird)
  }

  bonus(i:Seat,pool:Track){
    return this.pools.length>1&&!this.visited[i].has(pool)
  }
  // Use real unclaimed ducks. Nothing leaves a player's line or vanishes
  // in reach of a pursuing runner. Releasing the group resumes normal play.
  gather(spots:Track[],gold:boolean,time:number){
    const far=(p:Bird)=>nearest(p,this.players)
    const free=this.loose.filter(b=>!!b.gold===gold&&b.wildUntil<=time).sort((a,b)=>far(b)-far(a))
    this.gathering=free.filter(b=>far(b)>45).slice(0,spots.length)
    if(!gold&&this.gathering.length<3){this.gathering=[];return}
    for(const [i,b] of this.gathering.entries()){
      Object.assign(b,track(spots[spots.length-1-i]))
      this.face(b)
    }
    // A gold duck already being chased stays where it is. It can still be
    // marked, without creating extra gold or changing the value of a flock.
    if(gold&&!this.gathering.length&&free[0])this.gathering.push(free[0])
  }
  get meeting(){return this.gathering[0]}
  disperse(){this.gathering=[]}
  private send(who:Seat,what:'follow'|'snatch'|'deliver'|'scatter',birds:Bird[],p:Track,
               extra:Pick<DuckEvent,'target'|'poolBonus'|'cutLine'>={}){
    const points=tally(birds)
    this.publish(who,what,{count:birds.length,points:points+(extra.poolBonus?2:0),at:this.pos(p),
      ...extra,...(points>birds.length?{gold:true}:{})})
  }
  private place(i:Seat){
    const line=this.lines[i]
    this.trails[i].arrange(this.players[i],line)
    this.stats[i].longest=Math.max(this.stats[i].longest,line.length)
  }
  // One cut per dash. A shield consumes the attempt, even when the same
  // dash passes through several more ducks after it pops.
  private cut(){
    const attempts=new Map<Seat,{by:Seat;cut:number}[]>()
    for(const by of this.seats){
      const player=this.players[by]
      if(!player.burst||player.stun||player.stealSpent)continue
      let near=Infinity,victim:Seat|undefined,cut=0
      for(const i of this.seats){
        if(i===by)continue
        for(const [k,p] of this.lines[i].entries()){
          const gap=distance(p,player)
          if(gap>=near||!this.roads.within(p,player,5))continue
          near=gap;victim=i;cut=k
        }
      }
      if(victim===undefined)continue
      player.stealSpent=true
      if(!attempts.has(victim))attempts.set(victim,[])
      attempts.get(victim)!.push({by,cut})
    }
    // Take all cuts first. Simultaneous interceptions never transfer
    // newly stolen ducks twice or clone a group in a three-way collision.
    const stolen:{by:Seat;birds:Bird[]}[]=[]
    for(const [victim,picks] of attempts){
      const by=this.winner(picks.map(p=>p.by))
      const {cut}=picks.find(p=>p.by===by)!
      const runner=this.players[victim],line=this.lines[victim]
      if(runner.guard){
        runner.shield=0;runner.guard=false
        this.shield(victim,line[cut],by)
      }else{
        const birds=line.splice(cut)
        this.stats[by].stolen+=birds.length
        this.send(by,'snatch',birds,birds[0],{target:victim})
        stolen.push({by,birds})
      }
    }
    for(const {by,birds} of stolen){
      this.lines[by].push(...birds)
      this.place(by)
    }
  }
  shield(i:Seat,p:Track,target?:Seat){
    const count=this.lines[i].length
    if(count)this.stats[i].protected+=count
    this.publish(i,'protect',{count,at:this.pos(p),...(target===undefined?{}:{target})})
  }
  // Compare the actual followers, not a straight line through the block
  // between the runner and the tail. A sweet can only hit one train.
  sweetContact(sweet:Track){
    let best=Infinity,hit:{seat:Seat;index:number}|undefined
    for(const seat of this.seats){
      const p=this.players[seat]
      if(p.stun||p.immune)continue
      for(const [index,berry] of this.lines[seat].entries()){
        const gap=distance(berry,sweet)
        if(gap>=best||!this.roads.within(berry,sweet,5))continue
        best=gap
        hit={seat,index}
      }
    }
    return hit
  }
  scare(i:Seat,time:number,index?:number){
    const line=this.lines[i]
    if(!line.length)return false
    const birds=line.splice(index??Math.floor(line.length/2))
    for(const bird of birds){
      bird.wildUntil=time+1.5
      turn(bird);this.face(bird)
      this.loose.push(bird)
    }
    if(index===undefined)this.send(i,'scatter',birds,this.players[i])
    else this.send(i,'scatter',birds,birds[0],{cutLine:true})
    return true
  }
  advance(time:number,dt:number,speed:number){
    this.visitStreet(time)
    for(const p of this.loose){
      if(this.gathering.includes(p))continue
      this.walk(p,speed*dt*(time<p.wildUntil?.58:.12+.023*(p.id%4)))
    }
    for(const i of this.seats)this.place(i)
    this.cut()
  }
  resolve(time:number){
    // A buffered dash can start on the last tick of the cooldown.
    this.cut()
    for(let j=this.loose.length-1;j>=0;j--){
      const p=this.loose[j]
      if(time<p.wildUntil)continue
      let picks:Seat[]|undefined
      for(const i of this.seats){
        const runner=this.players[i]
        if(!runner.stun&&this.roads.within(runner,p,6.5))(picks??=[]).push(i)
      }
      if(!picks)continue
      const i=this.winner(picks)
      this.loose.splice(j,1)
      const attending=this.gathering.indexOf(p)
      if(attending!==-1)this.gathering.splice(attending,1)
      this.send(i,'follow',[p],p)
      // A new arrival falls in behind the runner. Existing ducks only
      // step back one place, however long their line has become.
      this.lines[i].unshift(p)
      this.place(i)
    }
    for(const i of this.seats){
      const player=this.players[i],line=this.lines[i]
      if(!line.length||player.stun)continue
      const pool=this.pools.find(p=>this.roads.within(player,p,8))
      if(!pool)continue
      const bonus=this.bonus(i,pool)
      this.visited[i].add(pool)
      this.send(i,'deliver',line,pool,bonus?{poolBonus:true}:{})
      player.score+=tally(line)+(bonus?2:0)
      const stats=this.stats[i]
      stats.last=time;stats.delivered+=line.length
      stats.biggest=Math.max(stats.biggest,line.length)
      const gap=this.gapFrom(player)
      for(const bird of line){
        if(bird.gold)stats.gold++
        Object.assign(bird,this.spawn(gap,42+this.rand()*108))
        this.face(bird)
        bird.wildUntil=time+.5
        this.loose.push(bird)
      }
      line.length=0
    }
  }
  frame():Flock{
    const duck=(p:Bird):Duckling=>({...this.pos(p),id:p.id,
      facing:Math.round(p.facing*100)/100,...(p.gold?{gold:true}:{})})
    return {loose:this.loose.map(duck),lines:this.lines.map(line=>line.map(duck)),pools:this.pools.map(this.pos),
      poolBonus:this.seats.map(i=>this.pools.map(pool=>this.bonus(i,pool)))}
  }
  awards(highlights:Highlights[]):Award[]{
    const picks:{seat:Seat;weight:number;title:string;reason:string}[]=[]
    for(const i of this.seats){
      const s=this.stats[i],h=highlights[i]
      const add=(weight:number,title:string,reason:string)=>picks.push({seat:i,weight,title,reason})
      const berries=(n:number)=>n+(n===1?' berry':' berries')
      if(s.last>DURATION-3)add(150,'The Last Straw','Served a smoothie in the last three seconds!')
      if(s.stolen)add(114+Math.min(28,s.stolen*3),'The Jam Bandit','Pinched '+berries(s.stolen)+' by Dash!')
      if(s.protected)add(108+Math.min(29,s.protected*2),'The Broccoli Bouncer','Veg shields guarded '+berries(s.protected)+'!')
      if(s.biggest>=4)add(117+s.biggest,'Blender Overlord','Packed '+berries(s.biggest)+' into one smoothie!')
      if(s.gold)add(112+4*s.gold,'The Golden Slurper','Delivered '+s.gold+' golden '+(s.gold===1?'berry':'berries')+'!')
      if(s.longest>=3)add(92+s.longest,'Conga Line Conductor','Led a parade of '+berries(s.longest)+'!')
      if(s.delivered)add(80+s.delivered,'Smoothie Operator','Whizzed '+berries(s.delivered)+' through the blender!')
      if(h.count.smash)add(68+3*h.count.smash,'The Bonbon Blender','Smashed '+h.count.smash+' sweet'+(h.count.smash===1?'':'s')+' into sprinkles!')
      if(h.count.veg)add(60+3*h.count.veg,'The Salad Snatcher','Kept the broccoli on its toes!')
      if(h.count.dash)add(55+h.count.dash,'Raspberry Rocket','Nearly ran out of road!')
      if(s.longest)add(50,'The Berry Whisperer','Had berries bouncing after them!')
      for(const title of ['Smoothie Inspector','Deputy of Jam','The Missing Straw','Chief Taster']){
        add(1,title,h.metres?'Patrolled the streets for stray berries!':'Guarded the starting line!')
      }
    }
    const titles=new Set<string>(),result:Award[]=[]
    for(const {seat,title,reason} of picks.sort((a,b)=>b.weight-a.weight)){
      if(result[seat]||titles.has(title))continue
      result[seat]={title,reason};titles.add(title)
    }
    return result
  }
}
