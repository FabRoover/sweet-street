import { defineServer,defineRoom,Room,ServerError,type Client } from '@colyseus/core'
import { WebSocketTransport } from '@colyseus/ws-transport'
import express from 'express'
import { randomInt,randomUUID } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { resolve } from 'node:path'
import { example,search,makeTown,refreshBuildings } from './maps.js'
import { Chase } from './simulation.js'
import type {Town} from '../shared/types.js'
import {activeMode,isActiveMode,runnerCount,names,playerCount,type Seat,type Move,type ActiveMode,type MapChoice} from '../shared/play.js'
import {Director} from '../shared/reel.js'
import {Bot} from '../shared/bot.js'
import {boardPoints,displayName} from '../shared/scores.js'
import {cleanLook,defaultLook,lookKey,type Look} from '../shared/look.js'
import {finishTicket,rankingRoutes,restore,stamp} from './rankings.js'
import {DEFAULT_PACE,pace,RaceClock} from '../shared/pace.js'

const port=Number(process.env.PORT||2589)
const host=process.env.HOST||'127.0.0.1'
const candidates=Object.values(networkInterfaces()).flat().filter(x=>x&&x.family==='IPv4'&&!x.internal&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address))
const localIP=candidates.find(x=>x?.address.startsWith('192.168.'))?.address||candidates[0]?.address
const maps=new Map<string,{town:Town;expires:number}>()
function townFor(key:unknown){
  const entry=typeof key==='string'?maps.get(key):undefined
  return entry&&entry.expires>Date.now()?entry.town:undefined
}
setInterval(()=>{for(const [key,a] of maps)if(a.expires<Date.now())maps.delete(key)},30000).unref()
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const occupied=new Set<string>()
let lastActivity=Date.now()
class Match extends Room{
  maxClients=2
  maxMessagesPerSecond=36
  private town!:Town
  private match?:Chase
  private mode:ActiveMode='chaos'
  private director=new Director()
  private hostSeat:Seat=0
  private seats=new Map<string,Seat>()
  private welcomed=new WeakSet<Client>()
  private sharingUntil=new WeakMap<Client,number>()
  private ready:boolean[]=[]
  private looks:(Look|null)[]=[]
  private nicknames:string[]=[]
  private absent=new Set<string>()
  // Substitutes occupy a departed human's seat. The extra runner in a
  // two-person game has no room seat, vote, nickname or score ticket.
  private bots=new Map<Seat,Bot>()
  private extraRunner?:Bot
  private tickets:string[]=[]
  private result(client:Client){
    const seat=this.seats.get(client.sessionId)
    if(seat===undefined||!this.match)return
    const ticket=this.tickets[seat]
    client.send('end',{...this.match.frame(),...(ticket?{ticket}:{}),reel:this.director.clip})
  }
  private phase:'waiting'|'live'|'finished'|'closed'='waiting'
  private idle=Date.now()
  private tick=0
  private raceClock=new RaceClock()
  private speed=DEFAULT_PACE
  private mapVersion=0
  private nextChoice=0
  private mapChoice?:MapChoice
  private choiceDeadline=0
  // A null look means the seat's own built-in character. Only occupied
  // seats reserve characters, so a change or departure releases the old one.
  private available(seat:Seat,look:Look|null){
    const key=lookKey(look??defaultLook(seat))
    for(const i of this.seats.values()){
      if(i!==seat&&lookKey(this.looks[i]??defaultLook(i))===key)return false
    }
    return true
  }
  private choose(seat:Seat,look:Look|null){
    if(!this.available(seat,look))return false
    // Never infer a public nickname from a private character design.
    this.looks[seat]=look?{...look,name:names[seat]}:null
    return true
  }
  // Preserve join order through seat changes and temporary disconnects.
  // If the original host leaves, the longest-standing guest takes over.
  private get host(){return this.seats.values().next().value}
  private lobby(){
    const seats=this.ready.map(()=>false)
    for(const i of this.seats.values())seats[i]=true
    this.broadcast('lobby',{seats,host:this.host,ready:this.ready,looks:this.looks,nicknames:this.nicknames,
      paused:this.absent.size>0,speed:this.speed,mode:this.mode,mapVersion:this.mapVersion,
      ...(this.bots.size?{bots:seats.map((_,i)=>this.bots.has(i as Seat))}:{}),
      ...(this.mapChoice?{mapChoice:this.mapChoice}:{})})
  }
  // A round never renumbers runners. Between rounds a smaller party can
  // stay together, retaining each person's original character and name.
  private resize(count:number){
    const joined=[...this.seats.values()].sort((a,b)=>a-b)
    // Only move a player when their seat falls outside the new capacity.
    // For example, going from 4 to 3 with seats 0 and 3 taken leaves a
    // third open spot without ever dropping the player who joined last.
    const pack=joined.some(i=>i>=count)
    const indices=Array.from({length:count},(_,i)=>pack?joined[i]:i as Seat)
    this.looks=indices.map((old,i)=>{
      if(old===undefined)return null
      const look=this.looks[old]
      return i===old?look??null:{...(look??defaultLook(old)),name:names[i]}
    })
    this.nicknames=indices.map(old=>this.nicknames[old]??'')
    this.ready=indices.map(old=>this.ready[old]??false)
    this.bots.clear()
    this.maxClients=count
    this.idle=Date.now()
    this.mapVersion++
    for(const c of this.clients){
      const old=this.seats.get(c.sessionId)
      if(old===undefined)continue
      const seat=indices.indexOf(old) as Seat
      if(seat===old)continue
      this.seats.set(c.sessionId,seat)
      c.send('seatChanged',{seat})
    }
  }
  private resetSetup(by:Seat,town?:Town){
    // A runner may have reconnected on a fresh client since the initial hello.
    if(this.phase!=='waiting')for(const c of this.clients)this.welcomed.add(c)
    this.phase='waiting'
    this.ready.fill(false)
    const occupied=new Set(this.seats.values())
    for(const seat of this.ready.keys()){
      if(!occupied.has(seat as Seat)){this.looks[seat]=null;this.nicknames[seat]=''}
    }
    this.match=undefined
    this.extraRunner=undefined
    this.bots.clear()
    this.director=new Director()
    this.tickets=[]
    this.mapVersion++
    if(town){
      this.town=town
      this.broadcast('mapChanged',{town,by,mapVersion:this.mapVersion})
    }else this.broadcast('setupChanged',{mapVersion:this.mapVersion})
    this.showChoice()
  }
  private roomMessages(){
    // mapVersion also invalidates late Ready packets after a mode or roster change.
    const editable=(client:Client,version?:number)=>
      !this.absent.size&&!this.mapChoice&&this.phase!=='closed'&&
      (version??0)===this.mapVersion&&this.seats.has(client.sessionId)&&
      (this.phase!=='waiting'||this.welcomed.has(client))
    this.onMessage('unready',(client,data:{mapVersion?:number})=>{
      const seat=this.seats.get(client.sessionId)
      if(seat===undefined||this.phase==='live'||!this.ready[seat]||!editable(client,data?.mapVersion))return
      this.ready[seat]=false
      this.lobby()
    })
    const canResize=(client:Client,version?:number)=>{
      if(this.phase!=='waiting'||!editable(client,version)||this.seats.get(client.sessionId)!==this.host)return false
      if(this.clients.some(c=>!this.welcomed.has(c))){
        client.send('roomError',{message:'A friend is joining. Try again in a moment.'})
        return false
      }
      return true
    }
    this.onMessage('changePlayers',(client,data:{mapVersion:number;count:unknown})=>{
      const count=data?.count
      if(!canResize(client,data?.mapVersion)||(count!==2&&count!==3&&count!==4)||
        count<this.seats.size||count===this.maxClients)return
      // Never launch on a size edit. The host can still invite or resize
      // again, and their friends don't need to tap Ready a second time.
      this.ready[this.seats.get(client.sessionId)!]=false
      this.resize(count)
      this.lobby()
    })
    // Existing cached clients still have the former close-empty-places button.
    this.onMessage('shrinkRoom',(client,data:{mapVersion?:number})=>{
      if(!canResize(client,data?.mapVersion)||this.seats.size<2||this.seats.size>=this.maxClients)return
      this.resize(this.seats.size)
      this.ready.fill(false)
      this.lobby()
    })
    this.onMessage('changeGame',(client,data:{mapVersion?:number;mode?:unknown})=>{
      const by=this.seats.get(client.sessionId)
      if(by===undefined||!editable(client,data?.mapVersion))return
      if(this.phase==='waiting'){
        const mode=data?.mode
        if(!isActiveMode(mode)||mode===this.mode)return
        this.mode=mode
        this.mapVersion++
        this.ready.fill(false)
        this.lobby()
      }else if(data?.mode===undefined){
        if(this.phase==='live')this.vote(by,true)
        else this.resetSetup(by)
      }
    })
    type Ready={nickname?:unknown;look?:unknown;mapVersion?:number}
    const ready=(client:Client,data:Ready,startWith=false)=>{
      if(this.phase==='closed'||this.phase==='live'||this.absent.size||this.mapChoice)return
      if((data?.mapVersion??0)!==this.mapVersion)return
      const seat=this.seats.get(client.sessionId)
      if(seat===undefined||this.ready[seat]&&!startWith||this.phase==='waiting'&&!this.welcomed.has(client))return
      // Commit the final edit in the same lobby snapshot as Ready. Rematches
      // use the original roster, even if a late edit is still in flight.
      if(this.phase==='waiting'&&!this.ready[seat]){
        const name=displayName(data?.nickname)
        if(data?.nickname!==undefined&&!name)return
        if(data?.look!==undefined){
          const look=cleanLook(data.look)
          if((data.look!==null&&!look)||!this.choose(seat,look)){
            client.send('lookTaken',{look:this.looks[seat]})
            this.lobby()
            return
          }
        }
        if(name)this.nicknames[seat]=name
      }
      this.ready[seat]=true
      if(startWith)this.resize(this.seats.size)
      const full=this.seats.size===this.maxClients
      const start=(full||this.phase==='finished')&&[...this.seats.values()].every(i=>this.ready[i])
      if(start&&!full)this.resize(this.seats.size)
      this.lobby()
      if(start){
        this.phase='live'
        this.ready=Array(this.maxClients).fill(false)
        this.match=new Chase(this.town,Math.random,runnerCount(this.maxClients),this.mode)
        if(this.match.team)this.match.team.people=[...this.seats.values()]
        this.extraRunner=this.maxClients===2?new Bot(this.match,2):undefined
        this.director=new Director()
        this.match.setSpeed(this.speed)
        this.raceClock.reset();this.tick=0
        this.broadcast('start',this.match.frame())
      }
    }
    this.onMessage('ready',(client,data:Ready)=>ready(client,data))
    this.onMessage('startWith',(client,data:Ready&{count:number})=>{
      if(!canResize(client,data?.mapVersion)||this.seats.size!==data?.count||this.seats.size>=this.maxClients)return
      if(this.seats.size===1){
        // Commit the switch on the server before leaving the room. A late
        // join wins the race above and cannot be abandoned by this action.
        this.phase='closed'
        client.send('roomSolo',{stamp:stamp(this.town)})
      }else ready(client,data,true)
    })
  }
  private vote(by:Seat,setup=false){
    this.showChoice({id:++this.nextChoice,by,live:true,stage:'vote',seconds:15,
      votes:this.ready.map((_,i)=>i===by||this.bots.has(i as Seat)),...(setup?{setup:true}:{})})
  }
  // Keep the old town, clock, votes for a rematch and any unposted results
  // intact until the chooser commits a map the server has actually built.
  private showChoice(choice?:MapChoice){
    this.mapChoice=choice
    this.idle=Date.now()
    this.choiceDeadline=this.idle+(choice?.seconds??0)*1000
    this.lobby()
  }
  private mapMessages(){
    const error=(client:Client,message:string)=>client.send('mapError',{message})
    const current=(client:Client,id:unknown)=>{
      const choice=this.mapChoice
      if(choice&&choice.id===id&&Date.now()<this.choiceDeadline&&this.phase!=='closed'&&
        !this.absent.size&&this.seats.has(client.sessionId))return choice
      error(client,'That map choice has ended.')
    }
    this.onMessage('pickMap',(client,data:{mapVersion?:number})=>{
      const by=this.seats.get(client.sessionId)
      if(by===undefined||this.phase==='closed'||this.absent.size||this.phase==='waiting'&&!this.welcomed.has(client))
        return error(client,'Wait until everyone is connected.')
      if(this.mapChoice)return error(client,'Someone is already choosing a map.')
      if((data?.mapVersion??0)!==this.mapVersion)return error(client,'Your room already changed maps.')
      if(this.phase==='live')return this.vote(by)
      this.showChoice({id:++this.nextChoice,by,live:false,stage:'pick',
        votes:this.ready.map((_,i)=>i===by),seconds:150})
    })
    this.onMessage('voteMap',(client,data:{id:number;yes:boolean})=>{
      const choice=current(client,data?.id)
      const seat=this.seats.get(client.sessionId)
      if(!choice||seat===undefined)return
      if(choice.stage!=='vote'||typeof data.yes!=='boolean')return error(client,'That vote is no longer available.')
      if(!data.yes)return this.showChoice()
      if(choice.votes[seat])return
      choice.votes[seat]=true
      if(!choice.votes.every(Boolean))this.lobby()
      else if(choice.setup)this.resetSetup(choice.by)
      else this.showChoice({...choice,stage:'pick',seconds:150})
    })
    this.onMessage('cancelMap',(client,data:{id:number})=>{
      if(current(client,data?.id))this.showChoice()
    })
    this.onMessage('applyMap',(client,data:{id:number;key:string})=>{
      const choice=current(client,data?.id)
      if(!choice)return
      if(choice.stage!=='pick'||choice.by!==this.seats.get(client.sessionId))
        return error(client,'Only the chosen player can set the map.')
      const town=townFor(data.key)
      if(!town)return error(client,'That map expired. Pick it again or choose another.')
      this.resetSetup(choice.by,town)
    })
  }
  onCreate(opts:{key:string;seat:number;speed?:unknown;count?:unknown;mode?:unknown}){
    const town=townFor(opts?.key)
    if(!town)throw new ServerError(4100,'Please build the map again.')
    if(occupied.size>=24)throw new ServerError(4102,'The game is busy. Try again shortly.')
    this.town=town
    this.hostSeat=opts.seat===1?1:0
    this.maxClients=playerCount(opts.count)
    this.ready=Array(this.maxClients).fill(false)
    this.looks=Array(this.maxClients).fill(null)
    this.nicknames=Array(this.maxClients).fill('')
    this.speed=pace(opts.speed)
    this.mode=activeMode(opts.mode)
    do{this.roomId=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')}while(occupied.has(this.roomId))
    occupied.add(this.roomId)
    void this.setPrivate(true)
    this.mapMessages()
    this.roomMessages()
    // Switching to a messaging app can suspend the host's browser. Reserve
    // their seat briefly on a connection drop, never on an intentional leave.
    this.onMessage('sharing',client=>{
      if(this.phase==='waiting'&&this.welcomed.has(client)&&this.seats.size<this.maxClients)
        this.sharingUntil.set(client,Date.now()+60_000)
    })
    this.onMessage('hello',(client,message:{look?:unknown;nickname?:unknown})=>{
      const seat=this.seats.get(client.sessionId)
      if(seat===undefined||this.welcomed.has(client))return
      this.welcomed.add(client)
      let taken=false
      if(this.phase==='waiting'){
        const look=cleanLook(message?.look)
        if(look)taken=!this.choose(seat,look)
        this.nicknames[seat]=displayName(message?.nickname)
      }
      client.send('welcome',{seat,town:this.town})
      if(taken)client.send('lookTaken',{look:this.looks[seat]})
      this.lobby()
    })
    this.onMessage('look',(client,data:{look?:unknown})=>{
      const i=this.seats.get(client.sessionId)
      if(this.phase!=='waiting'||i===undefined||this.ready[i]||!this.welcomed.has(client))return
      if(!this.choose(i,cleanLook(data?.look)))client.send('lookTaken',{look:this.looks[i]})
      this.lobby()
    })
    this.onMessage('nickname',(client,data:{nickname?:unknown})=>{
      const seat=this.seats.get(client.sessionId)
      if(this.phase!=='waiting'||seat===undefined||this.ready[seat]||!this.welcomed.has(client))return
      const name=displayName(data?.nickname)
      if((!name&&data?.nickname!=='')||name===this.nicknames[seat])return
      this.nicknames[seat]=name
      this.lobby()
    })
    this.onMessage('move',(client,move:Move)=>{
      const seat=this.seats.get(client.sessionId)
      if(this.phase==='live'&&!this.absent.size&&!this.mapChoice&&!this.raceClock.intro&&seat!==undefined)this.match?.input(seat,move)
    })
    this.setSimulationInterval(ms=>{
      if(this.mapChoice){
        const seconds=Math.ceil((this.choiceDeadline-Date.now())/1000)
        if(seconds<=0)this.showChoice()
        else if(seconds!==this.mapChoice.seconds){this.mapChoice.seconds=seconds;this.lobby()}
        return
      }
      if(this.phase!=='live'||!this.match){
        if(Date.now()-this.idle>600000)void this.disconnect()
        return
      }
      if(this.absent.size)return
      const steps=this.raceClock.ticks(ms)
      const match=this.match
      for(let i=0;i<steps;i++){
        const advanced=this.raceClock.step(match,()=>{
          this.extraRunner?.update(.025)
          for(const bot of this.bots.values())bot.update(.025)
          match.step(.025)
        })
        if(this.match.done){
          this.phase='finished';this.idle=Date.now()
          const end=this.match.frame()
          this.director.capture(end)
          const teamId=this.mode==='apocalypse'?randomUUID():undefined
          // A disconnect substitute invalidates scores. The regular third
          // runner in a two-person game never signs or approves a score.
          this.tickets=this.bots.size?[]:this.nicknames.map((name,seat)=>
            finishTicket(boardPoints(end,seat),this.maxClients,this.mode,seat,teamId,name,end))
          this.clients.forEach(c=>this.result(c))
          this.lobby()
          break
        }
        if(++this.tick%2===0){
          const f=this.match.frame()
          if(advanced&&this.tick%4===0)this.director.capture(f)
          this.broadcast('frame',this.raceClock.present(f))
        }
      }
    },25)
  }
  onJoin(client:Client){
    if(this.phase!=='waiting'||this.seats.size>=this.maxClients)throw new ServerError(4101,'This race has already started.')
    const taken=new Set(this.seats.values())
    const seat=(taken.size?this.ready.findIndex((_,i)=>!taken.has(i as Seat)):this.hostSeat) as Seat
    // Reserve immediately, before any other client's messages can advertise
    // this seat. At most three characters are in use and four are built in.
    if(!this.choose(seat,null))names.some((_,i)=>this.choose(seat,defaultLook(i)))
    this.seats.set(client.sessionId,seat)
    this.idle=Date.now()
  }
  onDrop(client:Client){
    if(this.phase==='closed')return
    const waiting=this.phase==='waiting'
    if(waiting&&(this.sharingUntil.get(client)??0)<Date.now())return
    this.absent.add(client.sessionId)
    this.mapChoice=undefined
    this.lobby()
    this.allowReconnection(client,waiting?45:18).catch(()=>{})
  }
  onReconnect(client:Client){
    if(this.phase==='waiting')this.welcomed.add(client)
    this.absent.delete(client.sessionId)
    this.lobby()
    if(this.phase==='live'&&this.match)client.send('frame',this.raceClock.present(this.match.frame()))
    if(this.phase==='finished')this.result(client)
  }
  onLeave(client:Client){
    const seat=this.seats.get(client.sessionId)
    if(seat===undefined)return
    if(this.phase!=='waiting'||this.mapChoice?.by===seat)this.mapChoice=undefined
    this.seats.delete(client.sessionId)
    this.absent.delete(client.sessionId)
    if(this.phase==='waiting'){
      this.ready[seat]=false
      this.looks[seat]=null
      this.nicknames[seat]=''
      this.lobby()
      return
    }
    if(this.phase==='closed')return
    if(this.seats.size>=2){
      // onDrop reserves the seat first. Only an intentional leave or an
      // expired reconnect window gets here, never a brief connection loss.
      if(this.phase==='live'&&this.match){
        // An absent player taking a reconnect timeout keeps their credit.
        // A permanent CPU replacement cannot stand in for a human helper.
        if(this.match.team)this.match.team.people=[...this.seats.values()]
        this.bots.set(seat,new Bot(this.match,seat))
        this.nicknames[seat]='CPU '+(seat+1)
      }
      // Keep completed all-human results and tickets intact. A rematch
      // with fewer players requires fresh consent from those still here.
      this.ready.fill(false)
      this.lobby()
      return
    }
    this.phase='closed'
    this.broadcast('left',{})
    this.clock.setTimeout(()=>void this.disconnect(),800)
  }
  onDispose(){occupied.delete(this.roomId)}
}
let builds=0,refreshes=0
const server=defineServer({
  greet:false,transport:new WebSocketTransport({maxPayload:4096}),
  rooms:{chase:defineRoom(Match)},
  express(app){
    app.disable('x-powered-by')
    app.use((_req,res,next)=>{
      lastActivity=Date.now()
      res.set('Referrer-Policy','no-referrer')
      res.set('X-Content-Type-Options','nosniff')
      next()
    })
    app.use('/api',(req,res,next)=>{
      res.set('Cache-Control','no-store')
      if(req.headers.origin && req.headers.origin!=='http://'+req.headers.host &&
        req.headers.origin!=='https://'+req.headers.host && process.env.ALLOWED_ORIGIN!==req.headers.origin){
        res.status(403).end();return
      }
      next()
    })
    app.use(['/api/score','/api/restore'],express.json({limit:'4mb'}))
    app.use('/api',express.json({limit:'2kb'}))
    rankingRoutes(app)
    app.get('/health',(_req,res)=>{res.set('X-Sweet-Street','1');res.json({ok:true})})
    app.post('/api/search',async(req,res)=>{
      try{res.json({results:await search(typeof req.body?.query==='string'?req.body.query:'')})}
      catch(e){res.status(400).json({error:(e as Error).message})}
    })
    app.post(['/api/build','/api/restore'],async(req,res)=>{
      const background=req.body?.refresh===true
      // Leave capacity for players actively starting a room or a new map.
      if(builds>=4||background&&refreshes>=2){res.status(429).json({error:'A few maps are building. Please try again shortly.'});return}
      builds++
      if(background)refreshes++
      try{
        // A background refresh must neither mint a room key nor evict a
        // waiting host's map. Never sign geometry supplied without proof.
        if(req.path==='/api/restore'&&background){
          let saved:Town
          try{saved=req.body.example===true?await example():restore(req.body)}
          catch{res.status(409).json({refreshed:false});return}
          const fresh=await refreshBuildings(saved)
          if(fresh===saved){res.json({refreshed:false});return}
          const proof=stamp(fresh)
          res.json({refreshed:true,stamp:proof,town:proof===req.body.stamp?undefined:fresh})
          return
        }
        const town=req.path==='/api/restore'?restore(req.body):req.body?.example===true?await example():await makeTown(req.body?.lat,req.body?.lon)
        const via=req.body?.via
        if(req.path==='/api/build'&&req.body?.example!==true && (via==='geoapify'||via==='opencage'||via==='opengeocoder'))town.via=via
        if(background){res.json({town,stamp:stamp(town)});return}
        const key=randomUUID()
        if(maps.size>=30)maps.delete(maps.keys().next().value!)
        maps.set(key,{town,expires:Date.now()+600000})
        const invite=host==='0.0.0.0'&&localIP&&/^(127\.0\.0\.1|localhost)$/.test(req.hostname)?'http://'+localIP+':'+port:''
        res.json({key,town,invite,stamp:stamp(town)})
      }catch(e){res.status(400).json({error:(e as Error).message})}
      finally{builds--;if(background)refreshes--}
    })
    app.get('/',(_req,res)=>res.sendFile(resolve('dist/index.html')))
    app.use(express.static('dist'))
  }
})
await server.listen(port,host)
// The pre-launched local copy can retire after a long period without use.
if(process.env.STREET_IDLE_EXIT==='yes'){
  setInterval(()=>{
    if(occupied.size)lastActivity=Date.now()
    if(Date.now()-lastActivity>4*3600_000)void server.gracefullyShutdown()
  },60_000).unref()
}
console.log('Sweet Street running on http://'+(host==='0.0.0.0'?localIP||'localhost':host)+':'+port+'/')
