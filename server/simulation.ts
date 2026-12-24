import { Roads, distance, sameRoad, type Track } from '../shared/roads.js'
import { pace } from '../shared/pace.js'
import { Highlights, raceAwards } from '../shared/awards.js'
import { COUNTDOWN, DURATION, JUMP, JUMP_WARNING, dashBuffer, dashDelay, dashDuration, shieldDuration, stealProtection, playerCount,
  toScreen, type Seat, type Frame, type Notice, type Actor,
  type Move, type Player } from '../shared/play.js'
import type { Point,Town } from '../shared/types.js'
import type { GameMode, Power, Happening, Enemy } from '../shared/play.js'
type Mover=Track & {kind:Actor; facing:number; rest:number; moving:boolean; path:number[]; intent?:Point; until:number;
  enemy?:Enemy; panic?:boolean; charging?:boolean; rush?:number}
type Girl=Mover & Player & {usedAt:number;stealSpent:boolean;effects:NonNullable<Player['effects']>}
type Prize=Track & {kind:Power;rest:number;age:number}
type Clone=Mover & {seat:Seat}
type Shower=Track & {impact:number}
const villains:Enemy[]=['baron','mallow','lol','donut']
const coopPowers:Power[]=['toot','giant','vacuum','clones']
const partyPowers:Power[]=[...coopPowers,'banana','bubble','chicken']
const happenings:Happening[]=['rain','frenzy','jelly','duck','tiny','disco']
const effects:(Power|'spin')[]=[...partyPowers,'spin']
const powerLife:Record<Power,number>={toot:2.5,giant:6,vacuum:7,clones:7,banana:6,bubble:3,chicken:5}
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
const girl=(p:Track,kind:Actor):Girl=>({...mover(p,kind),score:0,boost:0,guard:false,shield:0,stun:0,immune:0,burst:0,cooldown:0,hidden:false,street:'',moving:false,queue:[],usedAt:-1,stealSpent:false,effects:{}})
const swap=(p:Track)=>{const a=p.a;p.a=p.b;p.b=a}
const others:Actor[]=['choco','candy','choco','candy','apple','carrot','berry','broccoli','apple','carrot','berry','broccoli','apple','carrot','berry','broccoli']
const pos=(q:Point)=>({x:Math.round(q.x*100)/100,y:Math.round(q.y*100)/100})
const token=(q:Mover)=>({...pos(q),kind:q.kind,facing:Math.round(q.facing*100)/100,hidden:q.rest>0,
  ...(q.enemy?{enemy:q.enemy,panic:!!q.panic,charging:!!q.charging}:{})})
const detail=(q:Girl):Player=>({...token(q),score:q.score,boost:q.boost,guard:q.guard,shield:q.shield,stun:q.stun,immune:q.immune,burst:q.burst,cooldown:q.cooldown,street:q.street,queue:[...q.queue]})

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
  private enemyCount=4
  private maxEnemies=4
  private prizes:Prize[]=[]
  private bag:Power[]=[]
  private peels:(Track & {owner:Seat;until:number})[]=[]
  private nextPeel:number[]=[]
  private doubles:Clone[]=[]
  private schedule:NonNullable<Frame['event']>[]=[]
  private event?:Frame['event']
  private active?:Happening
  private rain:Shower[]=[]
  private nextDrop=0
  private duck?:Mover
  private duckTarget=0
  private nextQuack=0
  private royal=0
  private nextDamage=0
  team?:Frame['team']
  get done(){return this.time>=DURATION||this.team?.lives===0}
  time=-COUNTDOWN
  crown:Track
  holder=-1
  crownLock=0
  landing?:Track
  private looseAt=0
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
  get availablePowers(){return this.prizes.filter(p=>!p.rest)}
  get jump(){
    const now=Math.max(0,this.time)
    const next=(Math.floor(now/JUMP)+1)*JUMP
    return this.team||next>=DURATION?0:seconds(next-now)
  }
  setSpeed(value:unknown){
    this.rate=pace(value)
    return this.rate
  }
  constructor(town:Town,public rand=Math.random,count=2,public readonly mode:GameMode='classic') {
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
    if(mode==='classic'){
      for(let i=0;i<others.length;i++)this.pieces.push(mover(this.spawn(i),others[i]))
    }else this.setupParty()
    this.hunt()
  }
  // Keep actor slots stable from countdown to finish. Later waves, mini
  // marshmallows and extra fruit wait off-board with their existing models.
  private setupParty(){
    const coop=this.mode==='apocalypse'
    if(coop){
      const max=6+this.girls.length
      this.team={lives:max,max,wave:1,snacks:0,goal:8}
    }else{
      const choices=[...happenings]
      for(const starts of [26,81]){
        const [kind]=choices.splice(Math.floor(this.rand()*choices.length),1)
        this.schedule.push({kind,starts,ends:starts+10})
      }
    }
    this.maxEnemies=coop?10:villains.length
    this.enemyCount=this.maxEnemies+2
    for(let i=0;i<this.enemyCount;i++){
      const enemy=i>=this.maxEnemies?'mini':villains[i%villains.length]
      const p=mover(this.spawn(i),enemy==='baron'||enemy==='donut'?'choco':'candy')
      p.enemy=enemy
      if(i>=villains.length)p.rest=Infinity
      this.pieces.push(p)
    }
    for(const kind of others.slice(4))this.pieces.push(mover(this.spawn(this.pieces.length),kind))
    if(!coop)for(let i=0;i<20;i++){
      const p=mover(this.roads.point(this.crown.a,this.crown.b,.5),i%2?'apple':'berry')
      p.rest=Infinity
      this.pieces.push(p)
    }
    // One nearby prize per player. Half the starting positions also get a second route.
    for(let i=0;i<Math.ceil(1.5*this.girls.length);i++)this.prizes.push(this.prize(i))
  }
  // Trace the road itself, including bends. Never place a pickup in a
  // building or let a trap at an overpass touch a runner on another road.
  private ahead(from:Track,metres:number):Track{
    let {a,b,x,y}=from
    for(let i=0;i<48;i++){
      const start=this.roads.nodes[a],end=this.roads.nodes[b],left=distance({x,y},end)
      if(left>=metres&&left>0)return {a,b,x:x+(end.x-x)*metres/left,y:y+(end.y-y)*metres/left}
      metres-=left
      const next=this.roads.turn(b,a,toScreen(end.x-start.x,end.y-start.y))
      a=b;b=next;x=end.x;y=end.y
    }
    return {a,b,x,y}
  }
  private prize(i:number):Prize{
    if(!this.bag.length)this.bag=[...(this.team?coopPowers:partyPowers)]
    const [kind]=this.bag.splice(Math.floor(this.rand()*this.bag.length),1)
    const obstacles=[...this.girls,this.crown,...this.prizes.filter((p,j)=>i!==j&&!p.rest)]
    const me=this.girls[(i+this.tie)%this.girls.length]
    const from={...me}
    if(i>=this.girls.length)swap(from)
    let choice=this.ahead(from,35),best=0
    for(let d=27;d<78;d+=4){
      const p=this.ahead(from,d)
      const gap=clearance(p,obstacles)
      if(gap>best){choice=p;best=gap}
      if(gap>15)break
    }
    return {...choice,kind,rest:best<8?3:0,age:0}
  }
  private activate(i:Seat,kind:Power){
    const me=this.girls[i]
    if(kind==='bubble'||kind==='chicken'){
      if(this.team)return
      const rivals=this.seats.filter(j=>j!==i).sort((a,b)=>distance(me,this.girls[a])-distance(me,this.girls[b]))
      for(const j of kind==='bubble'?rivals.slice(0,1):rivals){
        const other=this.girls[j]
        other.effects[kind]=powerLife[kind]
        if(kind==='bubble'){
          other.stun=powerLife[kind];other.burst=0;other.immune=powerLife[kind]+.35
          this.dashAt[j]=Infinity
        }
      }
      this.notice(i,'power',{power:kind,...(kind==='bubble'?{target:rivals[0]}:{})})
      return
    }
    me.effects[kind]=powerLife[kind]
    // Refreshing the same trail must not bypass its drop interval.
    if(kind==='banana'&&!this.peels.some(skin=>skin.owner===i))this.nextPeel[i]=0
    if(kind==='clones'){
      this.doubles=this.doubles.filter(p=>p.seat!==i)
      for(let j=0;j<3;j++){
        const {a,b,x,y}=me
        const clone=mover({a,b,x,y},me.kind)
        if(j===1)swap(clone)
        this.doubles.push({...clone,seat:i})
      }
      this.nextHunt=0
    }
    if(kind==='toot'){
      me.moving=true
      for(const enemy of this.pieces.slice(0,this.enemyCount)){
        if(enemy.rest||!this.roads.within(enemy,me,31))continue
        this.flee(enemy,me)
        this.move(enemy,20)
      }
    }
    this.notice(i,'power',{power:kind})
  }
  private tricks(dt:number){
    for(const [j,p] of this.prizes.entries()){
      if(p.rest){
        p.rest=remaining(p.rest,dt)
        if(!p.rest)Object.assign(p,this.prize(j))
        continue
      }
      const runners=this.seats.filter(i=>!this.girls[i].stun&&this.roads.within(this.girls[i],p,6.5))
      if(runners.length){
        const i=this.winner(runners)
        this.girls[i].queue.push(p.kind)
        this.notice(i,'collect',{power:p.kind,at:pos(p)})
        p.rest=10
      }else if((p.age+=dt)>20)p.rest=1
    }
    for(const i of this.seats){
      const p=this.girls[i]
      if(p.effects.banana&&this.nextPeel[i]<=this.time){
        // Leave at most four live skins per trail. Don't stack them when
        // a runner stops, turns back or gets trapped in a bubble.
        if(!this.peels.some(s=>s.owner===i&&s.until>this.time&&this.roads.within(p,s,5)))
          this.peels.push({a:p.a,b:p.b,x:p.x,y:p.y,owner:i,until:seconds(this.time+5)})
        this.nextPeel[i]=seconds(this.time+1.25)
      }
    }
    this.doubles=this.doubles.filter(p=>this.girls[p.seat].effects.clones)
    this.doubles.forEach((p,j)=>this.move(p,dt*this.speed*(.82+.21*(j%3))))
  }
  private clearTrails(i:Seat){
    if(!this.peels.length)return
    // A sprint through one skin sweeps that rival's whole trail and stops
    // this power dropping any more. Other runners keep their own trails.
    const owners=new Set<Seat>()
    for(const skin of this.peels){
      if(skin.owner!==i&&skin.until>this.time&&this.roads.within(this.girls[i],skin,5))owners.add(skin.owner)
    }
    if(!owners.size)return
    for(const owner of owners)delete this.girls[owner].effects.banana
    this.peels=this.peels.filter(skin=>!owners.has(skin.owner))
  }
  private slips(){
    this.peels=this.peels.filter(skin=>{
      if(skin.until<=this.time)return false
      for(const i of this.seats){
        const p=this.girls[i]
        if(i===skin.owner||p.stun||p.burst||this.huge(p)||!this.roads.within(skin,p,5))continue
        p.stun=p.effects.spin=1.25
        this.dashAt[i]=Infinity
        this.notice(i,'slip',{at:pos(skin),target:skin.owner})
        return false
      }
      return true
    })
  }
  private huge(p:Girl){return p.effects.giant||this.active==='tiny'}
  private restore(i:Seat,amount:number){
    const t=this.team
    if(!t||!t.lives||t.lives===t.max)return
    t.snacks+=amount
    if(t.snacks>=t.goal){
      t.snacks-=t.goal;t.lives++
      if(t.lives===t.max)t.snacks=0
      this.notice(i,'heal')
    }
  }
  private winner(picks:Seat[]){
    if(picks.length===this.girls.length)return this.tie
    return picks.length===1?picks[0]:picks[Math.floor(this.rand()*picks.length)]
  }
  private spawn(i:number){
    const focus=this.girls[i%this.girls.length], enemy=i<this.enemyCount
    const desired=(enemy?3.7+(i%5)*.66:1.8+(i%6)*1.05)*this.baseSpeed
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
      const cost=Math.abs(run-desired)+Math.max(0,(enemy?45:14)-close)*9+
        Math.max(0,24-gap)*3+
        (distance(nodes[a],nodes[b])<5?10:0)
      if(cost<best){selected=p;best=cost}
    }
    return selected
  }
  private notice(who:Seat,what:Notice['what'],impact?:Pick<Notice,'at'|'sweet'|'snack'|'power'|'target'>){
    if(what==='jump'||what==='drop'||what==='grab'||what==='steal'){
      this.royal=0
      this.crownLock=what==='steal'?stealProtection:0
    }
    const event={id:++this.counter,who,what,...impact}
    this.highlights[who].note(event,this.time)
    this.events.push(event)
    // Vacuum powers or dashes can collect many pieces between broadcasts.
    if(this.events.length>24)this.events.shift()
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
    p.stealSpent=this.holder===i
    p.moving=true
    this.notice(i,'dash')
    // A peel or sweet in reach may be behind us after the first step.
    this.clearTrails(i)
    this.smash(i)
  }
  // A dash gets one chance at the wearer. A shield or the three-second
  // lock spends that chance without ending the sprint or its sweet smashes.
  private dashContacts(attempts:Seat[]){
    if(this.holder<0||this.team)return
    const wearer=this.girls[this.holder]
    // The floating bubble is a larger target. It immobilises the wearer,
    // but its immunity to sweets gives no protection from a rival's dash.
    const reach=wearer.effects.bubble?9:6.5
    for(const i of this.seats){
      const p=this.girls[i]
      if(!p.burst||p.stun||p.stealSpent||!this.roads.within(p,wearer,reach))continue
      p.stealSpent=true
      if(i!==this.holder&&!this.crownLock)attempts.push(i)
    }
  }
  private contest(attempts:Seat[]){
    if(!attempts.length||this.holder<0)return
    // All contacts in one simulation tick are simultaneous. One shield
    // deflects the whole collision, regardless of input or seat order.
    const from=this.holder as Seat,wearer=this.girls[from]
    const challenger=this.winner(attempts)
    if(wearer.guard){
      wearer.guard=false
      wearer.shield=0
      this.notice(from,'block',{target:challenger,at:pos(wearer)})
    }else{
      this.holder=challenger
      this.notice(challenger,'steal',{target:from,at:pos(wearer)})
    }
  }
  private smash(i:Seat){
    for(const o of this.pieces){
      if(o.rest>0||(o.kind!=='candy'&&o.kind!=='choco'))continue
      if(!this.roads.within(this.girls[i],o,this.huge(this.girls[i])?12:6.5))continue
      this.retire(o,4)
      if(o.enemy==='mallow'){
        for(const [j,mini] of this.pieces.slice(this.maxEnemies,this.enemyCount).entries()){
          const start={...o}
          if(j)swap(start)
          Object.assign(mini,this.ahead(start,19),{rest:0,rush:0,path:[],panic:false})
        }
      }
      this.notice(i,'smash',{at:pos(o),sweet:o.kind})
      this.restore(i,2)
    }
  }
  private releaseDashes(){
    if(this.time>=DURATION)return
    for(const i of this.seats)if(this.dashAt[i]<=this.time)this.dash(i)
  }
  input(i:Seat,m:Move){
    if(!m||!this.girls[i]||this.done)return
    const p=this.girls[i]
    if(m.type==='power'){
      // Ignore duplicate input in the same tick. The server always chooses
      // the oldest prize, even if a client tries to specify a different one.
      if(this.time<0||p.stun>0||p.usedAt===this.time||!p.queue.length)return
      p.usedAt=this.time
      this.activate(i,p.queue.shift()!)
      return
    }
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
      const marker=this.landing&&distance(m,this.landing)<.01?this.landing:
        this.holder>=0&&i!==this.holder&&distance(m,this.girls[this.holder])<.01?this.girls[this.holder]:
        this.holder<0&&distance(m,this.crown)<.01?this.crown:undefined
      this.follow(p,marker??this.roads.nearest(m))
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
  private splat(q:Track,radius:number){
    for(const i of this.seats){
      const p=this.girls[i]
      if(p.stun||p.burst||p.immune||this.huge(p)||!this.roads.within(q,p,radius))continue
      p.stun=p.effects.spin=.85
      p.immune=1.65
      this.dashAt[i]=Infinity
      this.notice(i,'splat',{at:pos(q)})
    }
    for(const enemy of this.pieces.slice(0,this.enemyCount))
      if(!enemy.rest&&this.roads.within(enemy,q,radius))this.retire(enemy,4)
  }
  private chaosClock(dt:number){
    if(this.team){
      const wave=Math.min(4,Math.floor(this.time/30)+1)
      if(wave>this.team.wave){
        for(let i=2+2*this.team.wave;i<2+2*wave;i++)this.respawn(this.pieces[i],i)
        this.team.wave=wave;this.nextHunt=0
        this.notice(0,'wave')
      }
      return
    }
    this.event=this.schedule.find(e=>this.time>=e.starts-4&&this.time<e.ends)
    const active=this.event&&this.time>=this.event.starts?this.event.kind:undefined
    if(active!==this.active){
      if(active==='frenzy'||this.active==='frenzy'){
        for(let j=this.enemyCount+12;j<this.pieces.length;j++){
          const p=this.pieces[j]
          if(!active)p.rest=Infinity
          else{
            const target=this.girls[j%this.girls.length]
            Object.assign(p,this.ahead(target,8+8*Math.floor((j-this.enemyCount-12)/this.girls.length)),{rest:0,path:[]})
          }
        }
      }
      if(active==='duck'){
        this.duckTarget=this.holder>=0?this.holder:this.tie
        this.duck=mover(this.ahead(this.girls[this.duckTarget],58),'candy')
      }else this.duck=undefined
      this.active=active
    }
    if(active==='rain'&&this.time>=this.nextDrop&&this.time+1.7<this.event!.ends){
      for(const p of this.girls)this.rain.push({...this.ahead(p,p.moving?1.58*this.speed:0),impact:seconds(this.time+1.7)})
      this.nextDrop=this.time+1.15
    }
    for(const q of this.rain)if(q.impact<=this.time&&q.impact>seconds(this.time-dt))this.splat(q,10)
    this.rain=this.rain.filter(q=>q.impact+.35>this.time)
    if(this.duck){
      if(this.nextQuack<=this.time){
        const victim=this.girls[this.duckTarget]
        if(distance(victim,this.duck)<14)this.duckTarget=(this.duckTarget+1)%this.girls.length
        this.follow(this.duck,this.girls[this.duckTarget])
        this.nextQuack=this.time+.42
      }
      this.move(this.duck,1.46*this.speed*dt)
      this.splat(this.duck,13)
    }
  }
  private flee(p:Mover,threat:Track){
    if(this.roads.route(p,threat)[0]===p.b)swap(p)
    p.path=[];p.moving=true;p.panic=true;p.charging=false;p.rush=0
  }
  private hunt(){
    for(let i=0;i<this.enemyCount;i++){
      const p=this.pieces[i]
      if(p.rest>0)continue
      if(p.enemy){
        if(p.panic||p.rush)continue
        // The Baron prioritises the crown. Lollipops charge on straight roads.
        let target:Track=this.girls[p.enemy==='baron'&&this.holder>=0?this.holder:i%this.girls.length]
        for(const clone of this.doubles)if(distance(p,clone)<distance(p,target)+32)target=clone
        this.follow(p,target)
        continue
      }
      const victim=this.girls[i<this.girls.length||this.holder<0?i%this.girls.length:this.holder]
      // The wrapped sweets occasionally aim ahead at the next junction.
      const goal=i%2&&distance(p,victim)>42&&victim.moving?{...victim,...this.roads.nodes[victim.b]}:victim
      this.follow(p,goal)
    }
    this.nextHunt=this.time+.48
  }
  private enemyMove(p:Mover,dt:number){
    if(!p.enemy){
      this.move(p,dt*this.speed*(.66+.17*this.time/DURATION))
      return
    }
    const scare=this.girls.find(q=>(q.burst||q.effects.toot||this.huge(q))&&this.roads.within(q,p,29))
    if(scare&&!p.panic)this.flee(p,scare)
    p.panic=!!scare
    p.charging=false
    if(this.active==='disco'&&this.time%1<.45)return
    let speed=.7
    if(p.panic)speed=.74
    else if(p.enemy==='baron')speed=.72+Math.min(.18,this.time/600)
    else if(p.enemy==='mallow')speed=.62
    else if(p.enemy==='mini')speed=.94
    else if(p.enemy==='lol'){
      if(!p.rush&&distance(p,this.roads.nodes[p.b])>30)p.rush=1.25
      if(p.rush){
        p.rush=remaining(p.rush,dt)
        speed=1.5;p.charging=true
      }else speed=.53
    }else if(p.enemy==='donut'){
      speed=.64+Math.min(.59,distance(p,this.roads.nodes[p.a])/100)
      p.charging=speed>.94
      if(p.charging)for(const other of this.pieces.slice(0,this.enemyCount))
        if(!other.rest&&other!==p&&this.roads.within(p,other,6))this.retire(other,2.5)
    }
    this.move(p,dt*this.speed*speed)
  }
  private retire(p:Mover,delay:number){
    p.rest=p.enemy==='mini'?Infinity:delay
    p.rush=0;p.panic=false;p.charging=false
  }
  private respawn(p:Mover,i:number){
    Object.assign(p,this.spawn(i))
    p.path=[];p.rest=0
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
      if(p.enemy==='lol')p.rush=0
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
      if(j<this.enemyCount){
        if(p.immune>0||this.time<this.nextDamage)continue
        this.retire(o,3.5);p.immune=2.2
        if(p.guard){p.guard=false;p.shield=0;this.notice(i,'save');continue}
        if(this.team){
          this.team.lives--
          this.nextDamage=this.time+2.4
          p.immune=3.3
        }
        p.stun=1.15;p.boost=0;p.burst=0;this.dashAt[i]=Infinity
        if(this.holder===i){
          this.holder=-1;this.looseAt=this.time+.18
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
    this.notice(i,fruit?'fruit':'veg',p.effects.vacuum?{at:pos(o),snack}:undefined)
    this.restore(i,1)
    o.rest=fruit&&this.active==='frenzy'?1.6:4
  }
  private attract(i:Seat){
    const p=this.girls[i]
    if(!p.effects.vacuum||p.stun>0)return
    // A direct pickup wins over a distant vacuum. Measure along streets,
    // including corners, and send the original point for the animation.
    for(let j=this.enemyCount;j<this.pieces.length;j++){
      const o=this.pieces[j]
      if(o.rest<=0&&this.roads.within(p,o,52))this.eat(i,o)
    }
  }
  private chooseLanding(){
    // Aim for a few seconds' run along real streets. Prefer somewhere two
    // runners can reach and a different road, but allow a single-lane map.
    const {nodes,edges}=this.roads.town
    const from=this.holder<0?this.crown:this.girls[this.holder]
    const sources=[from,...this.girls]
    const fields=sources.map(p=>this.roads.distances(p))
    const desired=Math.min(92,Math.max(30,this.speed*3.6))
    const clear=Math.min(28,desired*.6)
    const {a,b,x,y}=from
    let best=Infinity,landing:Track={a,b,x,y}
    for(const {a,b} of edges){
      const length=distance(nodes[a],nodes[b])
      if(length<.01||!Number.isFinite(fields[0][a]))continue
      const samples=Math.max(2,Math.ceil(length/5))
      for(let n=0;n<samples;n++){
        const t=(n+.5)/samples,q=this.roads.point(a,b,t)
        const [walk,...runners]=sources.map((p,i)=>sameRoad(q,p)?distance(q,p):
          Math.min(fields[i][a]+t*length,fields[i][b]+(1-t)*length))
        if(!runners.every(Number.isFinite))continue
        runners.sort((u,v)=>u-v)
        const cost=Math.abs(walk-desired)+Math.max(0,clear-clearance(q,[from]))*4+
          Math.max(0,14-runners[0])*2+Math.min(30,runners[1]*.25)+(sameRoad(q,from)?10:0)
        if(cost<best){best=cost;landing=q}
      }
    }
    return landing
  }
  step(dt:number){
    if(this.done||!Number.isFinite(dt)||dt<=0)return
    // Split at the warning and the jump even on fractional ticks. Possession,
    // drops, movement speed and pickups never change these times.
    const jump=this.jump
    const boundary=jump?seconds(jump-(jump>JUMP_WARNING?JUMP_WARNING:0)-Math.min(0,this.time)):Infinity
    // Keep long catch-up steps from skipping over another runner at a
    // crossing. Live and recorded races already run in 25 ms ticks.
    const sprint=dt>.025&&!this.team&&this.girls.some(p=>p.burst>0)
    const before=Math.min(sprint?.025:Infinity,boundary,seconds(Math.min(...this.dashAt)-this.time),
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
    if(this.mode!=='classic')this.chaosClock(dt)
    const attempts:Seat[]=[]
    this.dashContacts(attempts)
    this.crownLock=remaining(this.crownLock,dt)
    if(this.holder>=0){
      const wearer=this.girls[this.holder]
      this.royal=seconds(this.royal+dt)
      wearer.score=seconds(wearer.score+dt)
    }
    for(const [i,p] of this.girls.entries()){
      const moving=remaining(dt,p.stun)
      for(const key of ['boost','shield','stun','immune','cooldown'] as const)p[key]=remaining(p[key],dt)
      p.guard=p.shield>0
      let speed=this.speed*(this.holder===i?.93:1.11)
      if(this.mode!=='classic'){
        for(const key of effects){
          if(!p.effects[key])continue
          const left=remaining(p.effects[key]!,dt)
          if(left)p.effects[key]=left
          else delete p.effects[key]
        }
        if(p.effects.chicken)speed*=.68
        if(p.effects.toot&&!p.burst)speed*=1.94
        if(this.active==='jelly')speed*=1.12+.38*Math.sin(this.time*8)
      }
      if(p.burst>0)speed*=2.25
      else if(p.boost>0)speed*=1.43
      if(moving>0)this.move(p,moving*speed,this.highlights[i])
    }
    if(jump&&dt===jump){
      const previous=this.holder
      this.crown=this.landing??this.chooseLanding()
      this.landing=undefined
      this.holder=-1
      this.looseAt=this.time+.18
      this.notice((previous>=0?previous:0) as Seat,'jump',{at:pos(this.crown)})
    }
    if(this.mode!=='classic')this.tricks(dt)
    if(this.time>=this.nextHunt)this.hunt()
    for(const [i,p] of this.pieces.entries()){
      if(p.rest>0){
        p.rest=remaining(p.rest,dt)
        if(p.rest<=0)this.respawn(p,i)
      }else if(i>=this.enemyCount)this.move(p,dt*this.speed*.32)
      else this.enemyMove(p,dt)
    }
    this.dashContacts(attempts)
    // Resolve all runners' smashes before ordinary hits. This includes
    // the final sprint tick and a buffered dash starting at this instant.
    for(const i of this.seats){
      const p=this.girls[i]
      if(p.burst>0)this.clearTrails(i)
      if(p.burst>0||this.huge(p)||p.effects.toot){this.smash(i);p.burst=remaining(p.burst,dt)}
    }
    this.releaseDashes()
    // A dash starting on this exact tick also beats a peel.
    if(this.peels.length)this.slips()
    this.dashContacts(attempts)
    this.contest(attempts)
    for(const i of this.seats)this.collision(i)
    for(const i of this.seats)this.attract(i)
    if(this.team)return
    if(this.holder<0&&this.time>=this.looseAt){
      const picks=this.seats.filter(i=>this.girls[i].stun<=0&&this.roads.within(this.girls[i],this.crown,this.girls[i].effects.vacuum?52:6))
      if(picks.length){
        const winner=this.winner(picks)
        this.holder=winner;this.notice(winner,'grab')
        // Two dashing players may arrive at the loose crown together.
        // Don't immediately reverse that pickup while they still overlap.
        this.dashContacts([])
      }
    }
    if(!this.landing&&this.jump>0&&this.jump<=JUMP_WARNING)this.landing=this.chooseLanding()
  }
  frame():Frame{
    // Reuse the same honours for every seat and any reconnects.
    if(this.done)this.awards??=raceAwards(this.highlights,this.girls,this.mode)
    const players=this.girls.map(detail)
    const extra:Partial<Frame>={}
    if(this.crownLock>0)extra.crownLock=this.crownLock
    if(this.mode!=='classic'){
      players.forEach((p,i)=>{
        p.effects={...this.girls[i].effects}
        p.smashes=this.highlights[i].count.smash
      })
      extra.mode=this.mode;extra.done=this.done;extra.royal=this.royal
      if(this.team)extra.team={...this.team}
      if(this.event)extra.event={...this.event}
      if(this.duck)extra.duck=pos(this.duck)
      extra.rain=this.rain.map(q=>({...pos(q),impact:q.impact}))
      extra.doubles=this.doubles.map(q=>({...pos(q),seat:q.seat,facing:q.facing}))
      extra.peels=this.peels.map(pos)
      extra.powers=this.prizes.map(q=>({...pos(q),kind:q.kind,hidden:q.rest>0}))
    }
    return {time:this.time,holder:this.holder,jump:this.jump,
      ...(this.landing?{landing:pos(this.landing)}:{}),
      ...extra,
      ...(this.awards?{awards:this.awards}:{}),
      crown:pos(this.holder<0?this.crown:this.girls[this.holder]),
      players,
      pieces:this.pieces.map(token),events:this.events.slice()}
  }
}
