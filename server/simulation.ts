import { Roads, distance, sameRoad, type Track, type Direction } from '../shared/roads.js'
import { withShortcuts } from '../shared/shortcuts.js'
import { pace } from '../shared/pace.js'
import { waveSeconds, waveAt, waveGoal, wavePace, waveBosses, hurtDelay, doubleTroubleWindow,
  energyLife, defeatLife, bossHealth, wavePopulation, maxPopulation, startingHearts, creditSeats, type Cheer, type Boss, type BossKind } from '../shared/survival.js'
import { DuckRace } from '../shared/ducks.js'
import { StreetVisits,destination,invitation,trail,type Stop } from '../shared/trips.js'
import { Highlights, raceAwards } from '../shared/awards.js'
import { COUNTDOWN, DURATION, JUMP, JUMP_WARNING, dashBuffer, dashDelay, dashDuration, shieldDuration, stealProtection, playerCount,
  toScreen, validRoad, zoneRadius, type Seat, type Frame, type Notice, type Actor, type Trip,
  type Move, type Player } from '../shared/play.js'
import type { Point,Town } from '../shared/types.js'
import type { GameMode, Power, Happening, Enemy, Combo } from '../shared/play.js'
type Mover=Track & {kind:Actor; facing:number; rest:number; moving:boolean; path:number[]; intent?:Direction; waitAt?:Track;
  enemy?:Enemy; panic?:boolean; charging?:boolean; rush?:number}
type Girl=Mover & Player & {usedAt:number;stealSpent:boolean;effects:NonNullable<Player['effects']>;hits?:number}
type Prize=Track & {kind:Power;rest:number;age:number}
type Clone=Mover & {seat:Seat}
type Shower=Track & {impact:number}
type Monster=Mover & {boss:BossKind;hp:number;max:number;target:Seat;mini:boolean;nextTurn:number
  strike:number;end:number;lane?:Point[];blink:number;hits:number[];assist?:Boss['assist'];nextIce:number}
type Journey=Stop & {target:Track;boss?:Monster;warningUntil?:number;danger?:Track}
const villains:Enemy[]=['baron','mallow','lol','donut']
const coopPowers:Power[]=['toot','giant','vacuum','clones']
const partyPowers:Power[]=[...coopPowers,'banana','bubble','chicken']
const roadEvents:Happening[]=['rain','jelly','duck','disco','custard','rush','pudding']
const happenings:Happening[]=[...roadEvents,'frenzy','tiny','peas','mirage','rebellion','shrink','swap']
const guests:BossKind[]=['count','donut','ice','jelly']
const surprise=(kind:Happening,starts:number)=>({kind,starts,ends:starts+(kind==='rush'||kind==='mirage'?6:kind==='boss'?12:10)})
const veg=(p:Mover)=>p.kind==='broccoli'||p.kind==='carrot'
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
const mover=(p:Track,kind:Actor):Mover=>({...p,kind,facing:0,rest:0,moving:true,path:[]})
const girl=(p:Track,kind:Actor):Girl=>({...mover(p,kind),score:0,boost:0,guard:false,shield:0,stun:0,immune:0,burst:0,cooldown:0,hidden:false,street:'',moving:false,queue:[],usedAt:-1,stealSpent:false,effects:{}})
const swap=(p:Track)=>{const a=p.a;p.a=p.b;p.b=a}
const others:Actor[]=['choco','candy','choco','candy','apple','carrot','berry','broccoli','apple','carrot','berry','broccoli','apple','carrot','berry','broccoli']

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
  private pos=(q:Track)=>{
    const p=this.roads.position(q)
    p.x=Math.round(p.x*100)/100;p.y=Math.round(p.y*100)/100
    return p
  }
  private token=(q:Mover)=>({...this.pos(q),kind:q.kind,facing:Math.round(q.facing*100)/100,hidden:q.rest>0,
    ...(q.enemy?{enemy:q.enemy,panic:!!q.panic,charging:!!q.charging}:{})})
  private detail=(q:Girl):Player=>({...this.token(q),score:q.score,boost:q.boost,guard:q.guard,shield:q.shield,stun:q.stun,immune:q.immune,burst:q.burst,cooldown:q.cooldown,street:q.street,queue:[...q.queue]})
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
  private chaosWin?:Frame['chaosWin']
  private active?:Happening
  private rolling:Mover[]=[]
  private custard:Track[]=[]
  private fakes:Track[]=[]
  private nextRoll=0
  private rain:Shower[]=[]
  private nextDrop=0
  readonly ducks?:DuckRace
  private duck?:Mover
  private duckTarget=0
  private nextQuack=0
  private royal=0
  private nextDamage=0
  private gainId=0
  private highFives=new Map<number,number>()
  private closePairs=new Set<number>()
  private trappedWave=0
  private encounter=0
  private ice:(Track & {until:number})[]=[]
  private visits=new StreetVisits()
  private lastStop=-1
  private previousStop?:Point
  private picnic:Mover[]=[]
  private landings:Point[]=[]
  journey?:Journey
  bosses:Monster[]=[]
  team?:Frame['team']
  get done(){return this.team?this.team.lives<=0:this.time>=DURATION}
  time=-COUNTDOWN
  crown:Track
  holder=-1
  crownLock=0
  landing?:Track
  private bounce?:Frame['bounce']
  private readonly tied=new Map<number,Seat>()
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
  get jumpWarning(){
    return this.mode==='chaos'&&this.time>=JUMP&&this.roads.town.radius>=120?7:JUMP_WARNING
  }
  get jump(){
    const now=Math.max(0,this.time)
    const next=(Math.floor(now/JUMP)+1)*JUMP
    return this.team||this.ducks||next>=DURATION?0:seconds(next-now)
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
    // Keep signed map snapshots unchanged. Rooms, solo races and score
    // replays all run on the same derived streets, including older saves.
    this.roads=new Roads(withShortcuts(town))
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
    if(mode==='classic'||mode==='ducks'){
      if(mode==='ducks'){
        // One chocolate chases each runner and one wrapped sweet hunts
        // their berries, even in a full room. Leave all snack slots intact.
        this.enemyCount=2*count
        this.ducks=new DuckRace(this.roads,this.girls,crown,this.rand,
          picks=>this.winner(picks),(i,what,info)=>this.notice(i,what,info),this.pos)
      }
      // All berries in this mode join the train. Only apples give speed.
      const pieces:Actor[]=this.ducks?[
        ...this.seats.map(()=>'choco' as const),...this.seats.map(()=>'candy' as const),
        ...others.slice(4).map(k=>k==='berry'?'apple':k)
      ]:others
      for(const [i,kind] of pieces.entries()){
        const p=mover(this.spawn(i),kind)
        // Give everyone a clear run to their first blender.
        if(this.ducks&&i<this.enemyCount)p.rest=kind==='choco'?3.75:6
        this.pieces.push(p)
      }
    }else this.setupParty()
    this.hunt()
  }
  // Keep actor slots stable from countdown to finish. Later waves, mini
  // marshmallows and extra fruit wait off-board with their existing models.
  private setupParty(){
    const coop=this.mode==='apocalypse'
    if(coop){
      const max=6+this.girls.length
      this.team={lives:startingHearts,max,wave:1,snacks:0,goal:waveGoal(1,this.girls.length),
        rescues:this.seats.map(()=>0),bossesBeaten:0}
    }else{
      let choices=[...happenings]
      const boss=this.rand()<.25
      // Four surprises, with space between warnings. Clones replace
      // one slot and share its upcoming jump, never the finish line.
      for(const starts of [11,41,71,101]){
        if(starts>90)choices=choices.filter(kind=>kind!=='mirage')
        const kind=boss&&starts===71?'boss':choices.splice(Math.floor(this.rand()*choices.length),1)[0]
        const window=surprise(kind,kind==='mirage'?Math.ceil(starts/JUMP)*JUMP:starts)
        this.schedule.push(kind==='boss'?{...window,bossKind:guests[Math.floor(this.rand()*guests.length)]}:window)
      }
    }
    const initial=coop?wavePopulation(1,this.girls.length):villains.length
    this.maxEnemies=coop?maxPopulation(this.girls.length):villains.length
    this.enemyCount=this.maxEnemies+2
    for(let i=0;i<this.enemyCount;i++){
      const enemy=i>=this.maxEnemies?'mini':villains[i%villains.length]
      const p=mover(this.spawn(i),enemy==='baron'||enemy==='donut'?'choco':'candy')
      p.enemy=enemy
      if(i>=initial)p.rest=Infinity
      this.pieces.push(p)
    }
    for(const kind of others.slice(4))this.pieces.push(mover(this.spawn(this.pieces.length),kind))
    if(coop)for(const kind of ['carrot','apple','broccoli'] as const){
      const snack=mover(this.crown,kind)
      snack.moving=false;snack.rest=Infinity
      this.pieces.push(snack);this.picnic.push(snack)
    }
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
  private drawPower(){
    if(!this.bag.length)this.bag=[...(this.team?coopPowers:partyPowers)]
    return this.bag.splice(Math.floor(this.rand()*this.bag.length),1)[0]
  }
  private prize(i:number):Prize{
    const kind=this.drawPower()
    const obstacles=[...this.girls,this.crown,...this.prizes.filter((p,j)=>i!==j&&!p.rest)]
    if(this.journey?.kind==='chest')obstacles.push(this.journey.target)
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
  private rivals(i:number){
    const me=this.girls[i]
    return this.seats.filter(j=>j!==i).sort((a,b)=>distance(me,this.girls[a])-distance(me,this.girls[b]))
  }
  private peelBlast(i:Seat){
    // Relaunch the existing trail along the runner's route, including
    // buffered bends. The new trail replaces, never stacks with, old skins.
    const me=this.girls[i],runner={...me,path:me.path.slice(),waitAt:undefined,moving:true}
    this.peels=this.peels.filter(p=>p.owner!==i)
    for(let n=0;n<4;n++){
      this.move(runner,9,null)
      if(this.peels.some(p=>p.owner===i&&this.roads.within(p,runner,6)))continue
      const {a,b,x,y}=runner
      this.peels.push({a,b,x,y,owner:i,until:seconds(this.time+5)})
    }
    this.nextPeel[i]=seconds(this.time+powerLife.banana)
  }
  private activate(i:Seat,kind:Power){
    const me=this.girls[i]
    if(kind==='bubble'||kind==='chicken'){
      if(this.team)return
      const rivals=this.rivals(i)
      const targets=kind==='bubble'?rivals.slice(0,1):rivals
      for(const j of targets){
        const other=this.girls[j]
        other.effects[kind]=powerLife[kind]
        if(kind==='bubble'){
          other.stun=powerLife[kind];other.burst=0;other.immune=powerLife[kind]+.35
          this.dashAt[j]=Infinity
        }
      }
      const hen=targets.find(j=>this.girls[j].effects.bubble&&this.girls[j].effects.chicken)
      const rooster=targets.find(j=>this.girls[j].effects.chicken&&this.girls[j].effects.giant)
      const target=hen??rooster
      this.notice(i,'power',{power:kind,...(target!==undefined?
        {target,at:this.pos(this.girls[target]),combo:hen!==undefined?'hen':'rooster'}:
        kind==='bubble'?{target:rivals[0]}:{})})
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
    let combo:Combo|undefined
    if(this.mode==='chaos'){
      if((kind==='banana'||kind==='toot')&&me.effects.banana&&me.effects.toot){
        this.peelBlast(i);combo='blast'
      }else if((kind==='clones'||kind==='giant')&&me.effects.clones&&me.effects.giant)combo='guards'
      else if(kind==='giant'&&me.effects.chicken)combo='rooster'
    }
    this.notice(i,'power',{power:kind,...(combo?{combo,at:this.pos(me)}:{})})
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
        const i=this.draw(runners)
        this.girls[i].queue.push(p.kind)
        this.notice(i,'collect',{power:p.kind,at:this.pos(p)})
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
    this.doubles.forEach((p,j)=>{
      this.move(p,dt*this.speed*(.82+.21*(j%3)))
      if(this.mode==='chaos'&&this.girls[p.seat].effects.giant)this.smashSweets(p.seat,p,12)
    })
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
    const p=this.girls[i]
    p.peelsCleared=(p.peelsCleared??0)+this.peels.filter(s=>s.until>this.time&&owners.has(s.owner)).length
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
        this.notice(i,'slip',{at:this.pos(skin),target:skin.owner})
        return false
      }
      return true
    })
  }
  private huge(p:Girl){return p.effects.giant||this.active==='tiny'}
  private monster(boss:BossKind,start:Track,target:Seat,mini=false):Monster{
    const hp=mini?1:this.team?bossHealth(this.team.wave,this.seats.length):2
    return {...mover({a:start.a,b:start.b,...this.pos(start)},boss==='count'?'choco':'candy'),
      boss,target,mini,hp,max:hp,nextTurn:0,strike:this.time,end:this.time,blink:0,
      hits:this.seats.map(()=>-Infinity),nextIce:this.time}
  }
  private telegraph(b:Monster,delay:number){
    const goal=this.girls[b.target]
    this.follow(b,goal)
    b.lane=[this.pos(b)]
    let left=this.speed*(b.boss==='donut'?4:3.1)
    // Lock the path, then draw exactly those streets. Continue through
    // the target's junction instead of cutting across roofs on a charge.
    let from:Point=b,a=b.a,i=b.b
    for(let n=0;n<48;n++){
      const end=this.roads.nodes[i],d=distance(from,end)
      if(d>left){
        b.lane.push(this.pos({a,b:i,x:from.x+(end.x-from.x)*left/d,y:from.y+(end.y-from.y)*left/d}))
        break
      }
      b.lane.push(this.pos({...end,a,b:i}));left-=d
      const start=this.roads.nodes[a]
      b.path[n]??=this.roads.turn(i,a,toScreen(end.x-start.x,end.y-start.y))
      from=end;a=i;i=b.path[n]
    }
    b.strike=seconds(this.time+delay)
    b.end=seconds(b.strike+1.6)
    b.nextTurn=b.end
  }
  private bossStep(dt:number){
    const wave=this.team?.wave
    const key=wave?(wave%5?0:wave):this.active==='boss'?-1:0
    if(this.encounter!==key){
      this.encounter=key
      this.bosses=[];this.ice=[]
      if(key){
        const kinds:BossKind[]=wave?waveBosses(wave):[this.event?.bossKind??'donut']
        kinds.forEach((kind,i)=>{
          const target=this.seats[(i+this.tie)%this.seats.length]
          const b=this.monster(kind,this.spawn(target),target)
          this.telegraph(b,(wave?2:1.5)+.6*i)
          this.bosses.push(b)
        })
      }
    }
    if(!key)return
    this.ice=this.ice.filter(o=>o.until>this.time)
    for(const b of this.bosses){
      if(b.assist&&b.assist.until<this.time)delete b.assist
      if(this.journey?.boss===b){
        // The boss follows a real path, stays vulnerable to Dashes and
        // gives the team time to catch up before it aims another charge.
        if(this.time<this.journey.warningUntil!)this.move(b,dt*this.speed*2)
        continue
      }
      if(b.lane&&b.strike>this.time)continue
      b.lane=undefined
      const charging=b.end>this.time
      if(!charging&&this.time>=b.nextTurn){
        if(!b.mini&&this.time>=b.end+Math.max(1.2,3.6-(wave??1)*.08)){
          b.target=this.seats[(b.target+1)%this.seats.length]
          this.telegraph(b,1.5);continue
        }
        this.follow(b,this.girls[b.target])
        b.nextTurn=this.time+.4
      }
      if(b.boss==='ice'&&this.time>=b.nextIce){
        this.ice.push({a:b.a,b:b.b,...this.pos(b),until:this.time+3})
        b.nextIce=this.time+.4
      }
      const pace=charging?(b.boss==='donut'?4:3.1)/1.6:b.mini?1:.82
      this.move(b,dt*this.speed*pace)
    }
  }
  private bash(i:Seat){
    const p=this.girls[i],children:Monster[]=[]
    if(!this.team&&!p.burst)return
    for(const b of this.bosses){
      if(this.time-b.hits[i]<=dashDuration||!this.roads.within(p,b,this.huge(p)?13:b.mini?7:10))continue
      const last=b.assist?.seat
      const both=b.assist&&i!==last&&p.burst>0&&this.time<=b.assist.until
      b.hp-=both?2:1
      b.hits[i]=this.time
      // Only a Dash opens a window. A teammate using Giant or Toot can
      // still do normal damage, without using up the other runner's chance.
      if(this.team&&p.burst>0)b.assist={seat:i,until:seconds(this.time+doubleTroubleWindow)}
      b.blink=this.time+.45
      this.notice(i,'smash',{at:this.pos(b),sweet:b.boss==='count'?'choco':'candy'})
      this.restore(i,2,b)
      if(both)this.cheer('Double Trouble',i,b,last)
      if(b.hp>0||b.mini)continue
      if(!this.team){
        // One two-hit visitor. No split, hearts or co-op combo in Chaos.
        p.boost=Math.max(p.boost,4)
        this.chaosWin={...this.pos(b),id:++this.gainId,who:i,kind:b.boss,until:seconds(this.time+4)}
        this.ice=[]
        continue
      }
      if(this.team){
        const t=this.team
        t.bossesBeaten=(t.bossesBeaten??0)+1
        // The boss heart is extra, even if the finishing hit just filled
        // the meter. Retain partial energy until the last missing heart.
        const healed=this.addHeart()
        t.defeats=[...(t.defeats??[]),{...this.pos(b),id:++this.gainId,who:i,kind:b.boss,healed,
          until:seconds(this.time+defeatLife)}]
        if(!both)this.cheer('Boss Down',i,b)
      }
      if(b.boss==='count'||b.boss==='jelly'){
        for(let j=0;j<2;j++){
          const start={...b}
          if(j)swap(start)
          const child=this.monster(b.boss,this.ahead(start,20),this.seats[(i+j)%this.seats.length],true)
          child.blink=this.time+.6
          children.push(child)
        }
      }
    }
    this.bosses=this.bosses.filter(b=>b.hp>0).concat(children)
  }
  private waveClock(){
    const team=this.team!,wave=waveAt(this.time)
    if(wave===team.wave)return
    team.wave=wave;team.goal=waveGoal(wave,this.seats.length)
    this.nextHunt=0
    const active=wavePopulation(wave,this.seats.length)
    for(let i=0;i<this.enemyCount;i++){
      // Clear the streets for a breather. Redistribute the pack around
      // all runners, with a short stagger so they don't arrive in a pile.
      const p=this.pieces[i]
      this.retire(p,Infinity)
      if(i<active)p.rest=2+.15*(i%5)
    }
    this.notice(0,'wave')
  }
  private cheer(kind:Cheer,who:Seat,at:Track,other?:Seat){
    if(!this.team)return
    const t=this.team
    const result=kind==='Jelly Rescue'?{healed:this.addHeart()}:
      kind==='High Five'?{points:this.restore(who,2,at,other)}:
      kind==='Heroic Rescue'?{points:this.restore(who,2,at)}:{}
    if(kind==='Heroic Rescue'||kind==='Jelly Rescue'){
      t.rescues![who]++
    }
    // A crossing during a rescue still counts, without covering up its message.
    if(kind==='High Five'&&t.cheer&&t.cheer.until>this.time)return
    t.cheer={kind,who,other,...this.pos(at),...result,until:seconds(this.time+1.8)}
  }
  private heroicRescue(i:Seat,sweet:Mover){
    if(this.time<this.nextDamage)return
    const saved=this.seats.find(j=>{
      const q=this.girls[j]
      return i!==j&&!q.guard&&!q.immune&&!q.burst&&!q.stun&&!this.huge(q)&&this.roads.within(q,sweet,13)
    })
    if(saved!==undefined)this.cheer('Heroic Rescue',i,sweet,saved)
  }
  private teamStep(){
    const team=this.team!
    if(team.cheer&&team.cheer.until<=this.time)delete team.cheer
    if(team.healed&&team.healed.until<=this.time)delete team.healed
    if(team.jelly&&team.jelly.until<=this.time)delete team.jelly
    // Replace, never mutate, the short-lived lists shared with replay frames.
    if(team.energy&&team.energy[0].until<=this.time){
      team.energy=team.energy.filter(e=>e.until>this.time)
      if(!team.energy.length)delete team.energy
    }
    if(team.defeats&&team.defeats[0].until<=this.time){
      team.defeats=team.defeats.filter(e=>e.until>this.time)
      if(!team.defeats.length)delete team.defeats
    }
    for(const i of this.seats)for(const j of this.seats){
      if(i>=j)continue
      const p=this.girls[i],q=this.girls[j],pair=i*4+j
      if(this.closePairs.has(pair)){
        if(distance(p,q)>11||this.roads.hasBridges&&!this.roads.within(p,q,11))this.closePairs.delete(pair)
        continue
      }
      if(!p.moving||!q.moving||p.stun||q.stun||!this.roads.within(p,q,6.5))continue
      this.closePairs.add(pair)
      if((this.highFives.get(pair)??0)>this.time)continue
      this.highFives.set(pair,this.time+8)
      p.boost=Math.max(2.5,p.boost);q.boost=Math.max(2.5,q.boost)
      this.cheer('High Five',i,p,j)
    }
  }
  private crackJelly(i:Seat){
    const jelly=this.team?.jelly
    if(!jelly||i===jelly.seat||jelly.until<=this.time||this.done)return
    const q=this.girls[jelly.seat]
    if(!this.roads.within(this.girls[i],q,8))return
    delete this.team!.jelly
    q.stun=0;q.immune=1.5
    this.cheer('Jelly Rescue',i,q,jelly.seat)
  }
  // Jelly rescues and boss victories return a whole heart independently
  // of the next one being filled. There is no banking at full health.
  private addHeart(){
    const t=this.team
    if(!t||!t.lives||t.lives>=t.max)return false
    t.lives++
    t.heartsEarned=(t.heartsEarned??0)+1
    if(t.lives===t.max){t.snacks=0;t.helpers=[]}
    return true
  }
  private restore(i:Seat,amount:1|2,at:Track,partner?:Seat){
    const t=this.team
    if(!t||!t.lives||t.lives>=t.max)return 0
    // Treat a High Five as one shared action, independent of seat order.
    // Replace arrays so previously captured replay frames stay unchanged.
    const people=partner===undefined?[i]:[i,partner]
    t.helpers=[...new Set([...(t.helpers??[]),...people])]
    const credited=creditSeats(t)
    const ready=credited.length===2
    const gain=ready&&t.lives+1<t.max?amount:Math.min(amount,t.goal-t.snacks)
    if(gain>0){
      const token=(who:Seat,p:Track,n:1|2)=>({...this.pos(p),id:++this.gainId,who,amount:n,until:seconds(this.time+energyLife)})
      const gains=partner===undefined?[token(i,at,gain===2?2:1)]:people.slice(0,gain).map(who=>token(who,this.girls[who],1))
      t.energy=[...(t.energy??[]),...gains]
      t.snacks+=gain
    }
    if(ready&&t.snacks>=t.goal){
      t.healed={helpers:credited,until:seconds(this.time+1.8)}
      t.snacks-=t.goal
      t.helpers=t.snacks?people.slice(-t.snacks):[]
      this.addHeart()
      this.notice(i,'heal')
    }
    return gain
  }
  private draw(picks:Seat[]){
    if(picks.length===this.girls.length)return this.tie
    return picks.length===1?picks[0]:picks[Math.floor(this.rand()*picks.length)]
  }
  private winner(picks:Seat[]){
    if(picks.length===1)return picks[0]
    // Seed the first draw, then alternate exact ties between the same
    // runners. A third runner joining or leaving the contest is a new draw.
    const key=picks.reduce<number>((mask,i)=>mask|(1<<i),0)
    const last=this.tied.get(key)
    const winner=last!==undefined?picks[(picks.indexOf(last)+1)%picks.length]:this.draw(picks)
    this.tied.set(key,winner)
    return winner
  }
  private spawn(i:number){
    const enemy=i<this.enemyCount
    // Alternate fruit AND veg between runners. Otherwise the same seats
    // get every nearby shield in a two- or four-player flock.
    const snack=this.ducks&&!enemy
    const focus=this.girls[(snack?Math.floor((i-this.enemyCount)/2):i)%this.girls.length]
    const desired=(enemy?this.ducks?(i<this.girls.length?3.7:5.1):3.7+(i%5)*.66:
      snack?1.8+((i-this.enemyCount)%2?0:1.7)+(i-this.enemyCount>=8?2:0):
      1.8+(i%6)*1.05)*this.baseSpeed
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
      const run=this.ducks&&sameRoad(focus,p)?distance(focus,p):
        Math.min(field[a]+distance(p,nodes[a]),field[b]+distance(p,nodes[b]))
      const cost=Math.abs(run-desired)+Math.max(0,(enemy?45:14)-close)*9+
        Math.max(0,24-gap)*3+
        (distance(nodes[a],nodes[b])<5?10:0)
      if(cost<best){selected=p;best=cost}
    }
    return selected
  }
  private notice(who:Seat,what:Notice['what'],impact?:Omit<Notice,'id'|'who'|'what'>){
    const runner=this.girls[who]
    if(what==='smash')runner.hits=0
    if((what==='hit'||what==='drop'||what==='scatter')&&!runner.revenge){
      runner.hits=(runner.hits??0)+1
      if(runner.hits>=3){
        runner.revenge=true;runner.hits=0;runner.cooldown=0
      }
    }
    if(what==='jump'||what==='drop'||what==='grab'||what==='steal'){
      this.royal=0
      this.crownLock=what==='steal'?stealProtection:0
      if(what!=='drop')this.bounce=undefined
    }
    const event={id:++this.counter,who,what,...impact,
      ...(impact?.combo||what==='fake'||what==='travel'||what==='scatter'?{when:this.time}:{})}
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
    p.waitAt=undefined
    this.dashAt[i]=Infinity
    // A comeback sprint costs no recharge. It still can't overlap another dash.
    p.cooldown=p.revenge?dashDuration:dashDelay
    p.revenge=false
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
      else if(i!==this.holder)p.blocked=this.time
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
      this.notice(from,'block',{target:challenger,at:this.pos(wearer)})
    }else{
      this.holder=challenger
      const pop=wearer.effects.bubble
      if(pop){
        delete wearer.effects.bubble
        wearer.stun=wearer.effects.spin??0
        wearer.immune=.35
      }
      this.notice(challenger,'steal',{target:from,at:this.pos(wearer),...(pop?{combo:'pop'}:{})})
    }
  }
  private smash(i:Seat){
    if(this.team&&this.girls[i].burst)this.crackJelly(i)
    if(this.bosses.length)this.bash(i)
    this.smashSweets(i,this.girls[i],this.huge(this.girls[i])?12:6.5)
  }
  private smashSweets(i:Seat,source:Track,reach:number){
    for(const o of this.pieces){
      if(o.rest>0||(o.kind!=='candy'&&o.kind!=='choco'))continue
      if(!this.roads.within(source,o,reach))continue
      if(this.team&&this.girls[i].burst)this.heroicRescue(i,o)
      this.retire(o,4)
      if(o.enemy==='mallow'){
        for(const [j,mini] of this.pieces.slice(this.maxEnemies,this.enemyCount).entries()){
          const start={...o}
          if(j)swap(start)
          Object.assign(mini,this.ahead(start,19),{rest:0,rush:0,path:[],panic:false})
        }
      }
      this.notice(i,'smash',{at:this.pos(o),sweet:o.kind})
      this.restore(i,2,o)
    }
  }
  private releaseDashes(){
    if(this.done)return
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
      if(!validRoad(m.road,this.roads.town.edges.length))return
      // A street tapped under a marker is still that street. Old inputs
      // without edge ids keep their centimetre-rounded marker behaviour.
      const hit=(q:Track)=>distance(m,q)<.01&&
        (m.road===undefined||m.road===this.roads.index(q.a,q.b))
      const marker=this.journey&&hit(this.journey.target)?this.journey.target:
        this.ducks?this.ducks.pools.find(hit):
        this.landing&&hit(this.landing)?this.landing:
        this.holder>=0&&i!==this.holder&&hit(this.girls[this.holder])?this.girls[this.holder]:
        this.holder<0&&hit(this.crown)?this.crown:undefined
      this.follow(p,marker??this.roads.nearest(m))
      // Only a deliberate marker tap asks to wait. Running across this
      // street (or tapping food near the marker) never stops a runner.
      p.waitAt=marker===this.landing||this.journey?.kind==='zone'&&marker===this.journey.target?marker:undefined
    }else if(m.type==='turn'){
      if(m.relief!==undefined&&m.relief!==true)return
      const r=Math.hypot(m.x,m.y)
      if(r<.01)return
      p.waitAt=undefined
      p.intent={x:m.x/r,y:m.y/r,relief:m.relief}
      const a=this.roads.nodes[p.a],b=this.roads.nodes[p.b]
      const v=m.relief?this.roads.direction(p.a,p.b,p):toScreen(b.x-a.x,b.y-a.y)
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
      this.notice(i,'splat',{at:this.pos(q)})
    }
    for(const enemy of this.pieces.slice(0,this.enemyCount))
      if(!enemy.rest&&this.roads.within(enemy,q,radius))this.retire(enemy,4)
  }
  private chaosClock(dt:number){
    if(this.team){
      this.waveClock()
      const wave=this.team.wave,starts=(wave-1)*waveSeconds+11
      // Save the first five waves for learning. Boss waves get the
      // stage to themselves and an endless game keeps just one entry.
      if(wave>=6&&wave%2===0&&!waveBosses(wave).length&&this.schedule[0]?.starts!==starts){
        const choices=roadEvents.filter(kind=>kind!==this.schedule[0]?.kind)
        this.schedule=[surprise(choices[Math.floor(this.rand()*choices.length)],starts)]
      }
    }
    this.event=this.schedule.find(e=>this.time>=e.starts-(e.kind==='mirage'?JUMP_WARNING:4)&&this.time<e.ends)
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
      this.beginSurprise(active)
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
        if(distance(victim,this.duck)<14&&(!this.roads.hasBridges||this.roads.within(victim,this.duck,14)))
          this.duckTarget=(this.duckTarget+1)%this.girls.length
        this.follow(this.duck,this.girls[this.duckTarget])
        this.nextQuack=this.time+.42
      }
      this.move(this.duck,1.46*this.speed*dt)
      this.splat(this.duck,13)
    }
    if(this.rolling.length)this.roll(dt)
  }
  private crownClones(){
    // The landing, compass and CPU use the same real crown. Only
    // place decoys once the jump has happened, clear of waiting players.
    for(const d of [30,43,57])for(const p of [this.crown,...this.girls]){
      const from={...p}
      for(let i=0;i<2;i++){
        const q=this.ahead(from,d);swap(from)
        if(clearance(q,[this.crown,...this.fakes])>16&&clearance(q,this.girls)>10)this.fakes.push(q)
        if(this.fakes.length===2)return
      }
    }
  }
  private beginSurprise(kind?:Happening){
    this.rolling=[];this.custard=[];this.fakes=[]
    if(this.active==='rebellion')for(const p of this.pieces)if(veg(p))p.path=[]
    if(this.active==='swap'||kind==='swap'||kind==='rebellion')this.nextHunt=0
    if(kind==='custard'){
      // Follow each street through its bends. One patch lasts roughly
      // one dash and contact is tested on the road graph, even at bridges.
      for(const p of this.girls)for(let d=25;d<=61;d+=8){
        const q=this.ahead(p,d)
        if(!this.custard.some(r=>this.roads.within(q,r,5)))this.custard.push(q)
      }
    }
    if(kind==='peas'||kind==='pudding'){
      this.nextRoll=0
      if(kind==='pudding')this.rolling=[mover(this.ahead(this.girls[this.holder>=0?this.holder:this.tie],65),'candy')]
      else for(const p of this.girls)this.rolling.push(mover(this.ahead(p,24),'broccoli'))
    }
  }
  private nearest<T extends Track>(p:Track,list:T[]){
    return list.reduce((best,q)=>distance(q,p)<distance(best,p)?q:best)
  }
  private roll(dt:number){
    const pudding=this.active==='pudding'
    const targets=pudding?this.girls:this.pieces.slice(0,this.enemyCount).filter(p=>!p.rest)
    for(const p of this.rolling){
      if(this.time>=this.nextRoll&&targets.length)this.follow(p,this.nearest(p,targets))
      this.move(p,this.speed*dt*(pudding?1.38:1.65))
      if(pudding)this.splat(p,13)
      else for(const sweet of targets)if(!sweet.rest&&this.roads.within(p,sweet,10))this.retire(sweet,3)
    }
    if(this.time>=this.nextRoll)this.nextRoll=this.time+.45
  }
  private flee(p:Mover,threat:Track){
    if(this.roads.route(p,threat)[0]===p.b)swap(p)
    p.path=[];p.moving=true;p.panic=true;p.charging=false;p.rush=0
  }
  private hunt(){
    if(this.active==='rebellion'){
      const sweets=this.pieces.slice(0,this.enemyCount).filter(p=>!p.rest)
      if(sweets.length)for(const p of this.pieces)if(veg(p)&&!p.rest)this.follow(p,this.nearest(p,sweets))
    }
    for(let i=0;i<this.enemyCount;i++){
      const p=this.pieces[i]
      if(p.rest>0)continue
      if(this.active==='swap'){this.flee(p,this.nearest(p,this.girls));continue}
      if(p.enemy){
        if(p.panic||p.rush)continue
        const trip=this.journey
        if(trip?.danger&&this.time>=trip.warningUntil!&&i%2===0){
          this.follow(p,trip.danger)
          continue
        }
        // The Baron prioritises the crown. Lollipops charge on straight roads.
        let target:Track=this.girls[p.enemy==='baron'&&this.holder>=0?this.holder:i%this.girls.length]
        for(const clone of this.doubles)if(distance(p,clone)<distance(p,target)+32)target=clone
        this.follow(p,target)
        continue
      }
      const seat=i%this.girls.length
      const victim=this.girls[i<this.girls.length||this.holder<0?seat:this.holder]
      if(this.ducks){
        const line=this.ducks.lines[seat]
        // Try to intercept the middle on a bend. Without a line, cut
        // ahead to the next turn, leaving the chocolate in pursuit.
        const goal=p.kind==='choco'?victim:line[Math.floor(line.length/2)]??
          (victim.moving&&distance(p,victim)>42?{...victim,...this.roads.nodes[victim.b]}:victim)
        this.follow(p,goal)
        continue
      }
      // The wrapped sweets occasionally aim ahead at the next junction.
      const goal=i%2&&distance(p,victim)>42&&victim.moving?{...victim,...this.roads.nodes[victim.b]}:victim
      this.follow(p,goal)
    }
    this.nextHunt=this.time+.48
  }
  private enemyMove(p:Mover,dt:number){
    if(this.active==='swap'){
      if(!p.panic)this.flee(p,this.nearest(p,this.girls))
      this.move(p,dt*this.speed*.65)
      return
    }
    if(!p.enemy){
      const pace=this.ducks?(p.kind==='candy'?.88:.77)+.3*this.time/DURATION:.66+.17*this.time/DURATION
      this.move(p,dt*this.speed*pace)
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
    this.move(p,dt*this.speed*speed*(this.team&&!p.panic?wavePace(this.team.wave):1))
  }
  private retire(p:Mover,delay:number){
    const recovery=this.team?1+(this.team.wave-1)/22:1
    p.rest=p.enemy==='mini'?Infinity:Math.max(1,delay/recovery)
    p.rush=0;p.panic=false;p.charging=false
  }
  private respawn(p:Mover,i:number){
    Object.assign(p,this.spawn(i))
    p.path=[];p.rest=0
  }
  // A null player forecasts a runner's route on a private copy. Real
  // movement records highlights, non-player pieces choose their own exits.
  private move(p:Mover,amount:number,player?:Highlights|null){
    if(!p.moving)return
    const {nodes,exits}=this.roads
    for(let n=0;n<12&&amount>0;n++){
      const a=nodes[p.a],b=nodes[p.b],left=distance(p,b)
      const stop=p.waitAt
      if(stop&&!p.path.length&&sameRoad(p,stop)&&distance(p,stop)<=amount+1e-7){
        if(player)player.metres+=distance(p,stop)
        p.x=stop.x;p.y=stop.y
        return
      }
      if(player){
        const step=Math.min(amount,left)
        player.metres+=step
        this.ducks?.trails[this.girls.indexOf(p as Girl)].record(p,step)
      }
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
        if(player!==undefined){
          // A swipe belongs to the next choice of streets, no matter the
          // speed setting, how many bends lead there or how long a stun lasts.
          const dir=p.intent??toScreen(b.x-a.x,b.y-a.y)
          next=this.roads.turn(p.b,p.a,dir)
          if(exits[p.b].length!==2)p.intent=undefined
        }else{
          const choices=exits[p.b].filter(e=>e.to!==p.a)
          next=choices[Math.floor(this.rand()*choices.length)]?.to??p.a
        }
      }
      p.a=p.b;p.b=next
      if(player)this.street(p as Girl)
    }
  }
  // Never give a distant rival a free pickup. If the nearest runner
  // is close enough to race for it, let the crown take one short hop
  // along the actual connecting street, including any corners.
  private dropCrown(i:Seat){
    const {x,y,a,b}=this.girls[i]
    this.holder=-1;this.crown={x,y,a,b}
    this.bounce=undefined
    this.looseAt=seconds(this.time+.18)
    let best=Infinity,path:Point[]=[],destination:Track|undefined
    for(const j of this.seats){
      const rival=this.girls[j]
      if(j===i||!this.roads.within(this.crown,rival,45))continue
      const route=this.roads.route(this.crown,rival)
      const corners=route.slice(0,-1).map(id=>this.roads.nodes[id])
      const line=[this.crown,...corners,rival]
      const gap=line.reduce((d,p,k)=>k?d+distance(line[k-1],p):0,0)
      if(gap<=15){best=0;break}
      if(gap>=best)continue
      best=gap
      let left=Math.min(12,gap*.4),prev=route[0]===a?b:a
      path=[this.pos(this.crown)]
      for(let k=0;k<route.length;k++){
        const from=line[k],to=line[k+1],len=distance(from,to)
        if(len>=left){
          const q={a:prev,b:route[k],x:from.x+(to.x-from.x)*left/len,y:from.y+(to.y-from.y)*left/len}
          path.push(this.pos(q))
          destination=q
          break
        }
        if(len>.01)path.push(this.pos({...to,a:prev,b:route[k]}))
        prev=route[k];left-=len
      }
    }
    if(best>0&&destination){
      this.crown=destination
      this.looseAt=seconds(this.time+.45)
      this.bounce={path,starts:this.time,ends:this.looseAt}
    }
    this.notice(i,'drop',this.bounce?{at:this.pos(this.crown)}:undefined)
  }
  private sweetHit(i:Seat,cut?:number){
    const p=this.girls[i]
    if(p.stun>0||p.immune>0||this.time<this.nextDamage||this.team?.lives===0)return false
    p.immune=this.team?2.4:2.2
    if(p.guard){
      p.guard=false;p.shield=0
      if(this.ducks)this.ducks.shield(i,cut===undefined?p:this.ducks.lines[i][cut])
      else this.notice(i,'save')
      return true
    }
    // A hit behind you only breaks the line. Keep running, and give the
    // remaining berries the same brief respite as a direct hit.
    if(cut!==undefined&&this.ducks)return this.ducks.scare(i,this.time,cut)
    if(this.team){
      this.team.lives--
      const delay=hurtDelay(this.team.wave)
      this.nextDamage=this.time+delay
      p.immune=seconds(delay+.9)
    }
    p.stun=.8;p.boost=0;p.burst=0;this.dashAt[i]=Infinity
    // Only trap a runner if an ally is close enough to make the rescue.
    const team=this.team
    if(team?.lives&&team.wave>1&&team.wave!==this.trappedWave&&!team.jelly&&
        this.girls.some(q=>p!==q&&!q.stun&&this.roads.within(p,q,3.7*this.speed))){
      this.trappedWave=team.wave
      p.stun=4;p.immune=5.5
      team.jelly={seat:i,until:seconds(this.time+4)}
    }
    if(this.holder===i){
      this.dropCrown(i)
    }else if(!this.ducks?.scare(i,this.time))this.notice(i,'hit')
    return true
  }
  private collision(i:Seat){
    const p=this.girls[i]
    for(const [j,o] of this.pieces.entries()){
      if(o.rest>0||p.stun>0||!this.roads.within(p,o,6.5))continue
      if(j<this.enemyCount){
        if(this.sweetHit(i))this.retire(o,3.5)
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
    this.notice(i,fruit?'fruit':'veg',p.effects.vacuum?{at:this.pos(o),snack}:undefined)
    this.restore(i,1,o)
    o.rest=this.picnic.includes(o)?Infinity:fruit&&this.active==='frenzy'?1.6:4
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
  private runSpeed(i:number,p:Girl,ahead=0){
    let speed=this.speed*(this.holder===i?.93:1.11)
    const dash=p.burst>ahead
    if(this.mode!=='classic'){
      if((p.effects.chicken??0)>ahead)speed*=.68
      if((p.effects.toot??0)>ahead&&!dash)speed*=1.94
      if(this.active==='jelly')speed*=1.12+.38*Math.sin((this.time+ahead)*8)
      if(this.active==='rush')speed*=1.7
      if(!dash&&!this.huge(p)&&this.custard.some(q=>this.roads.within(p,q,7)))speed*=.35
    }
    if(!dash&&!this.huge(p)&&this.ice.some(o=>this.roads.within(p,o,5)))speed*=.55
    return speed*(dash?2.25:p.boost>ahead?1.43:1)
  }
  private dashTip(i:number):Player['dashTip']{
    const me=this.girls[i]
    if(this.team||this.time<=0||this.done||me.burst||Math.max(me.cooldown,me.stun)>dashBuffer)return
    const rival=this.holder>=0&&this.holder!==i?this.girls[this.holder]:undefined
    // Simulate the direction the runner actually faces, including queued
    // turns, stair-step bends and a moving target. Work entirely on copies:
    // drawing the HUD must never advance an input, RNG or recorded score.
    const runner={...me,path:me.path.slice(),waitAt:undefined,moving:true,burst:dashDuration}
    const target=rival&&{...rival,path:rival.path.slice()}
    const threats=[...this.pieces.slice(0,this.enemyCount),...this.bosses].filter(p=>
      !p.rest&&distance(p,me)<=Math.max(16,this.speed*1.65))
    const tails=this.ducks?.lines.flatMap((line,index)=>index===i||this.girls[index].guard?[]:
      line.filter(p=>distance(p,me)<=this.speed*1.4+5))
    if(!target&&!threats.length&&!tails?.length)return
    const end=Math.min(dashDuration,this.jump||Infinity,DURATION-this.time)
    // At the fastest pace a small timestep still catches a head-on pass.
    const dt=this.speed>26?.025:.05
    let smash=false
    for(let t=0;t<end;t=seconds(t+dt)){
      if(tails?.some(p=>this.roads.within(runner,p,5)))return 'snatch'
      if(target&&this.roads.within(runner,target,(target.effects.bubble??0)>t?9:6.5)){
        if(this.crownLock>t)return 'lock'
        return target.shield>t?'shield':'steal'
      }
      if(!smash&&t<=.5&&threats.some(p=>this.roads.within(runner,p,7.5)))smash=true
      if(!target&&(smash&&!tails?.length||t>=.5))break
      this.move(runner,dt*this.runSpeed(i,runner,t),null)
      if(target&&target.stun<=t)this.move(target,dt*this.runSpeed(this.holder,target,t),null)
    }
    return smash?'smash':target?'close':undefined
  }
  private endJourney(){
    const trip=this.journey
    if(!trip)return
    if(trip.boss){
      trip.boss.waitAt=undefined
      trip.boss.nextTurn=this.time
      trip.boss.end=this.time
    }
    if(trip.kind==='picnic')for(const snack of this.picnic)snack.rest=Infinity
    if(trip.kind==='zone')for(const runner of this.girls)if(runner.waitAt===trip.target)runner.waitAt=undefined
    if(trip.kind==='infestation')this.nextHunt=0
    this.ducks?.disperse()
    this.journey=undefined
  }
  private explore(){
    if(this.mode==='classic')return
    this.visits.sample(this.girls,this.time)
    if(this.journey&&this.time>=this.journey.ends)this.endJourney()
    const stop=invitation(this.mode,this.time)
    if(!stop||stop.starts===this.lastStop||this.time>stop.ends-5)return
    const {kind}=stop
    // Wait out an attack already shown to the players. Escaping never
    // cancels a red lane, spends a hit or removes a Double Trouble window.
    const boss=kind==='escape'?this.bosses.find(b=>!b.mini&&!b.lane&&b.end<=this.time):undefined
    if(kind==='escape'&&!boss)return
    this.lastStop=stop.starts
    const crowd=kind==='infestation'?this.girls.reduce((a,b)=>
      this.visits.heat(a,this.time)>=this.visits.heat(b,this.time)?a:b):undefined
    const from=boss??crowd
    const avoid:Point[]=this.pieces.filter(p=>!p.rest)
    if(kind==='chest')avoid.push(...this.availablePowers)
    const chosen=destination(this.roads,from?[from]:this.girls,this.speed,this.visits,
      stop,this.previousStop,this.ducks?.pools,avoid)
    if(!chosen)return
    const {target,origin,walk}=chosen
    const trip:Journey={...stop,target}
    if(this.ducks&&(kind==='gather'||kind==='gold')){
      const points=kind==='gold'?[target]:trail(this.roads,origin,target,5,Math.min(8,(walk-12)/4))
      this.ducks.gather(points,kind==='gold',this.time)
      if(!this.ducks.meeting)return
      trip.target=this.ducks.meeting
    }
    if(kind==='picnic'){
      const points=trail(this.roads,origin,target,3,Math.min(14,(walk-12)/2))
      for(const [i,p] of points.entries())Object.assign(this.picnic[i],p,{rest:0,path:[],moving:false})
    }
    if(boss){
      trip.boss=boss
      trip.starts=this.time
      trip.warningUntil=seconds(this.time+walk/(this.speed*2)+.15)
      trip.ends=seconds(trip.warningUntil+1.75)
      this.follow(boss,target)
      boss.waitAt=target
    }
    if(crowd){
      trip.danger={a:crowd.a,b:crowd.b,x:crowd.x,y:crowd.y}
      trip.warningUntil=seconds(this.time+Math.max(5,Math.ceil(walk/this.speed)))
      trip.ends=trip.warningUntil+8
    }
    this.previousStop=this.pos(trip.target)
    this.journey=trip
  }
  private resolveJourney(){
    const j=this.journey
    if(!j)return
    if(j.kind==='gather'||j.kind==='gold'){
      if(this.ducks?.meeting)j.target=this.ducks.meeting
      else this.endJourney()
      return
    }
    if(j.kind==='picnic'){
      for(let i=this.picnic.length-1;i>=0;i--){
        if(this.picnic[i].rest)continue
        j.target=this.picnic[i]
        return
      }
      this.endJourney()
      return
    }
    if(j.boss&&!this.bosses.includes(j.boss))this.endJourney()
    if(j.kind!=='chest')return
    const picks=this.seats.filter(i=>!this.girls[i].stun&&this.roads.within(this.girls[i],j.target,7))
    if(!picks.length)return
    const winner=this.winner(picks)
    this.girls[winner].queue.push(this.drawPower(),this.drawPower())
    this.notice(winner,'travel',{trip:j.kind,at:this.pos(j.target)})
    this.endJourney()
  }
  private inZone(){
    return this.holder>=0&&this.journey?.kind==='zone'&&
      this.roads.within(this.girls[this.holder],this.journey.target,zoneRadius)
  }
  private tripFrame(j:Journey):Trip{
    const {kind,starts,ends,target,warningUntil,danger,boss}=j
    return {...this.pos(target),kind,starts,ends,
      ...(warningUntil?{warningUntil}:{}),...(danger?{danger:this.pos(danger)}:{}),
      ...(boss?{boss:boss.boss}:{}),...(this.inZone()?{active:true}:{}),
      ...(kind==='picnic'?{trail:this.picnic.filter(p=>!p.rest).map(this.pos)}:{})}
  }
  private chooseLanding(){
    // Aim for a few seconds' run along real streets. Prefer somewhere two
    // runners can reach and a different road, but allow a single-lane map.
    const {nodes,edges}=this.roads.town
    const from=this.holder<0?this.crown:this.girls[this.holder]
    const sources=[from,...this.girls]
    const fields=sources.map(p=>this.roads.distances(p))
    const travel=this.mode==='chaos',window=this.jumpWarning
    const desired=travel?Math.min(175,Math.max(26,this.speed*(window-1.25))):Math.min(92,Math.max(30,this.speed*3.6))
    const clear=Math.min(28,desired*.6)
    // Compare travel time, including stuns and *remaining* boosts. Do not
    // assume an unused Dash will be spent or that the runners will teleport
    // across a hairpin. A successful steal never retargets this marker.
    const arrival=this.girls.map((p,index)=>{
      const pace=this.speed*(this.holder===index?.93:1.11)
      const burst=Math.max(0,p.burst-p.stun)
      const boost=Math.max(0,p.boost-p.stun-burst)
      return (metres:number)=>{
        const run=metres/pace
        const dash=Math.min(burst,run/2.25)
        const fruit=Math.min(boost,Math.max(0,run-2.25*dash)/1.43)
        return p.stun+run-dash*1.25-fruit*.43
      }
    })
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
        const [first,second]=runners.map((d,i)=>arrival[i](d)).sort((u,v)=>u-v)
        // Prefer two close finishes within the warning window. Bound the
        // penalty so an isolated runner never sends the crown miles away.
        const contest=Math.min(54,this.speed*(Math.max(0,second-window+.35)*1.6+
          Math.min(3,second-first)*.82))
        const recent=travel?this.visits.recent(q,this.time)*29+this.landings.reduce((n,last)=>
          n+Math.max(0,68-distance(q,last)),0):0
        // Prefer an actual contest. If the players are too far apart for
        // two to arrive in the window, still keep the spot near the race.
        const late=travel&&second>window-.15?500:0
        const cost=recent+late+Math.abs(walk-desired)+Math.max(0,clear-clearance(q,[from]))*5+
          Math.max(0,15-Math.min(...runners))*4+contest+(sameRoad(q,from)?9:0)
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
    const warning=this.jumpWarning
    const boundary=jump?seconds(jump-(jump>warning?warning:0)-Math.min(0,this.time)):Infinity
    // Keep long catch-up steps from skipping over another runner at a
    // crossing. Live and recorded races already run in 25 ms ticks.
    const sprint=dt>.025&&this.girls.some(p=>p.burst>0)
    const before=Math.min(sprint?.025:Infinity,boundary,seconds(Math.min(...this.dashAt)-this.time),
      ...this.girls.map(p=>p.burst||Infinity))
    if(before>0&&before<dt){
      this.step(before)
      this.step(seconds(dt-before))
      return
    }
    const prev=this.time
    this.time=seconds(this.team?this.time+dt:Math.min(DURATION,this.time+dt))
    dt=seconds(this.time-Math.max(0,prev))
    if(dt<=0){
      if(this.time===0)this.releaseDashes()
      return
    }
    if(this.mode!=='classic'&&!this.ducks)this.chaosClock(dt)
    if(this.team||this.active==='boss'||this.encounter)this.bossStep(dt)
    const attempts:Seat[]=[]
    this.dashContacts(attempts)
    this.crownLock=remaining(this.crownLock,dt)
    if(this.holder>=0){
      const wearer=this.girls[this.holder]
      this.royal=seconds(this.royal+dt)
      const extra=this.inZone()?Math.max(0,Math.min(this.time,this.journey!.ends)-Math.max(prev,this.journey!.starts)):0
      wearer.score=seconds(wearer.score+dt+extra)
    }
    this.explore()
    for(const [i,p] of this.girls.entries()){
      const moving=remaining(dt,p.stun)
      for(const key of ['boost','shield','stun','immune','cooldown'] as const)p[key]=remaining(p[key],dt)
      p.guard=p.shield>0
      if(this.mode!=='classic'){
        for(const key of effects){
          if(!p.effects[key])continue
          const left=remaining(p.effects[key]!,dt)
          if(left)p.effects[key]=left
          else delete p.effects[key]
        }
      }
      if(moving>0)this.move(p,moving*this.runSpeed(i,p),this.highlights[i])
    }
    if(jump&&dt===jump){
      const previous=this.holder
      this.crown=this.landing??this.chooseLanding()
      if(this.mode==='chaos')this.landings.push(this.pos(this.crown))
      this.landing=undefined
      this.holder=-1
      this.looseAt=this.time+.18
      this.notice((previous>=0?previous:0) as Seat,'jump',{at:this.pos(this.crown)})
      if(this.active==='mirage')this.crownClones()
    }
    if(this.fakes.length)this.fakes=this.fakes.filter(q=>{
      const seat=this.seats.find(i=>this.roads.within(this.girls[i],q,6))
      if(seat===undefined)return true
      this.notice(seat,'fake',{at:this.pos(q)})
      return false
    })
    if(this.mode!=='classic'&&!this.ducks)this.tricks(dt)
    if(this.time>=this.nextHunt)this.hunt()
    for(const [i,p] of this.pieces.entries()){
      if(p.rest>0){
        p.rest=remaining(p.rest,dt)
        if(p.rest<=0)this.respawn(p,i)
      }else if(i>=this.enemyCount&&this.active==='rebellion'&&veg(p)){
        this.move(p,dt*this.speed*1.3)
        for(const enemy of this.pieces.slice(0,this.enemyCount))
          if(!enemy.rest&&this.roads.within(p,enemy,7))this.retire(enemy,3)
      }else if(i>=this.enemyCount)this.move(p,dt*this.speed*.32)
      else this.enemyMove(p,dt)
    }
    this.dashContacts(attempts)
    this.ducks?.advance(this.time,dt,this.speed)
    // Resolve all runners' smashes before ordinary hits. This includes
    // the final sprint tick and a buffered dash starting at this instant.
    for(const i of this.seats){
      const p=this.girls[i]
      if(p.burst>0)this.clearTrails(i)
      if(p.burst>0||this.huge(p)||p.effects.toot||this.active==='swap'){this.smash(i);p.burst=remaining(p.burst,dt)}
    }
    this.releaseDashes()
    if(this.team)this.teamStep()
    for(const b of this.bosses){
      if(this.time<b.blink||b.lane||this.journey?.boss===b)continue
      for(const i of this.seats){
        const p=this.girls[i]
        if(p.burst||this.huge(p)||p.effects.toot||!this.roads.within(b,p,b.mini?6.5:9))continue
        if(this.sweetHit(i)){b.blink=this.time+.75;break}
      }
    }
    // A dash starting on this exact tick also beats a peel.
    if(this.peels.length)this.slips()
    this.dashContacts(attempts)
    this.contest(attempts)
    for(const i of this.seats)this.collision(i)
    // Runner contact (including a Dash smash) takes priority. Only
    // surviving sweets may cut a line, before it reaches a blender.
    if(this.ducks)for(let j=0;j<this.enemyCount;j++){
      const sweet=this.pieces[j]
      if(sweet.rest)continue
      const hit=this.ducks.sweetContact(sweet)
      if(hit&&this.sweetHit(hit.seat,hit.index))this.retire(sweet,3.5)
    }
    for(const i of this.seats)this.attract(i)
    this.ducks?.resolve(this.time)
    if(this.journey)this.resolveJourney()
    if(this.team)return
    if(this.ducks)return
    if(this.holder<0&&this.time>=this.looseAt){
      const picks=this.seats.filter(i=>this.girls[i].stun<=0&&this.roads.within(this.girls[i],this.crown,this.girls[i].effects.vacuum?52:this.active==='shrink'?10:6))
      if(picks.length){
        const winner=this.winner(picks)
        this.holder=winner;this.notice(winner,'grab')
        // Two dashing players may arrive at the loose crown together.
        // Don't immediately reverse that pickup while they still overlap.
        this.dashContacts([])
      }
    }
    if(!this.landing&&this.time>=this.looseAt)for(const p of this.girls){
      if(this.journey?.kind!=='zone'||p.waitAt!==this.journey.target)p.waitAt=undefined
    }
    if(!this.landing&&this.jump>0&&this.jump<=this.jumpWarning)this.landing=this.chooseLanding()
  }
  // Preview the same exits that move() takes, including bends before
  // a junction. Do not consume a buffered swipe or reveal a bot's path.
  private nextTurn(p:Girl){
    if(!p.intent||p.path.length||!p.moving)return
    const {nodes,exits}=this.roads
    let a=p.a,b=p.b,d=0,at:Point=p
    const route:Point[]=[]
    for(let i=0;i<9;i++){
      d+=distance(at,nodes[b])
      if(d>105)break
      route.push(this.pos({...nodes[b],a,b}))
      const next=this.roads.turn(b,a,p.intent)
      if(exits[b].length!==2||next===a){
        route.push(this.pos({...nodes[next],a:b,b:next}))
        break
      }
      at=nodes[b];a=b;b=next
    }
    return route.length?route:undefined
  }
  frame():Frame{
    // Reuse the same honours for every seat and any reconnects.
    if(this.done)this.awards??=this.ducks?.awards(this.highlights)??raceAwards(this.highlights,this.girls,this.mode)
    const players=this.girls.map(this.detail)
    players.forEach((v,i)=>{
      const p=this.girls[i],turn=this.nextTurn(p)
      if(turn)v.turn=turn
      const tip=this.dashTip(i)
      if(tip)v.dashTip=tip
      if(p.waitAt&&p.waitAt===this.landing&&!p.stun&&sameRoad(p,p.waitAt)&&distance(p,p.waitAt)<.01)v.ready=true
      if(p.revenge)v.revenge=true
      if(p.blocked!==undefined&&this.time-p.blocked<1)v.blocked=p.blocked
      if(p.peelsCleared)v.peelsCleared=p.peelsCleared
    })
    const extra:Partial<Frame>={}
    if(this.journey)extra.trip=this.tripFrame(this.journey)
    if(this.jump&&this.jumpWarning!==JUMP_WARNING)extra.jumpWarning=this.jumpWarning
    if(this.bounce&&this.time<this.bounce.ends)extra.bounce=this.bounce
    if(this.crownLock>0)extra.crownLock=this.crownLock
    if(this.ducks){
      extra.mode=this.mode;extra.done=this.done;extra.flock=this.ducks.frame()
    }else if(this.mode!=='classic'){
      players.forEach((p,i)=>{
        p.effects={...this.girls[i].effects}
        p.smashes=this.highlights[i].count.smash
        if(!this.team&&p.queue[0]==='bubble')p.bubbleTarget=this.rivals(i)[0]
        if(!this.team&&p.queue[0]==='vacuum'&&!p.stun&&this.holder<0&&this.time>=this.looseAt&&
            !this.done&&this.roads.within(this.girls[i],this.crown,52))p.vacuumCrown=true
      })
      extra.mode=this.mode;extra.done=this.done;extra.royal=this.royal
      if(this.team)extra.team={...this.team,rescues:this.team.rescues?.slice()}
      if(this.bosses.length)extra.bosses=this.bosses.map(b=>({...this.pos(b),kind:b.boss,hp:b.hp,max:b.max,
        ...(this.journey?.boss===b&&this.time<this.journey.warningUntil!?{escaping:true}:{}),
        ...(this.team&&b.assist?{assist:b.assist}:{}),
        ...(b.mini?{mini:true}:{}),...(b.blink>this.time?{blink:true}:{}),
        ...(b.lane?{warning:seconds(b.strike-this.time),lane:b.lane}:{}),
        ...(b.end>this.time&&!b.lane?{charge:true}:{})}))
      if(this.ice.length)extra.ice=this.ice.map(this.pos)
      if(this.event&&(this.event.kind!=='boss'||!this.chaosWin))extra.event={...this.event}
      if(this.chaosWin&&this.chaosWin.until>this.time)extra.chaosWin={...this.chaosWin}
      if(this.custard.length)extra.custard=this.custard.map(this.pos)
      if(this.fakes.length)extra.fakes=this.fakes.map(this.pos)
      if(this.rolling.length)extra.rolling=this.rolling.map(this.pos)
      if(this.duck)extra.duck=this.pos(this.duck)
      extra.rain=this.rain.map(q=>({...this.pos(q),impact:q.impact}))
      extra.doubles=this.doubles.map(q=>({...this.pos(q),seat:q.seat,facing:q.facing,
        ...(!this.team&&this.girls[q.seat].effects.giant?{giant:true}:{})}))
      extra.peels=this.peels.map(this.pos)
      extra.powers=this.prizes.map(q=>({...this.pos(q),kind:q.kind,hidden:q.rest>0}))
    }
    return {time:this.time,holder:this.holder,jump:this.jump,
      ...(this.landing?{landing:this.pos(this.landing)}:{}),
      ...extra,
      ...(this.awards?{awards:this.awards}:{}),
      crown:this.pos(this.holder<0?this.crown:this.girls[this.holder]),
      players,
      pieces:this.pieces.map(this.token),events:this.events.slice()}
  }
}
