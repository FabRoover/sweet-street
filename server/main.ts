import { defineServer,defineRoom,Room,ServerError,type Client } from '@colyseus/core'
import { WebSocketTransport } from '@colyseus/ws-transport'
import express from 'express'
import { randomInt,randomUUID } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { resolve } from 'node:path'
import { example,search,makeTown } from './maps.js'
import { Chase } from './simulation.js'
import type {Town} from '../shared/types.js'
import {DURATION,type Seat,type Move} from '../shared/play.js'
import {RaceClock} from '../shared/pace.js'

const port=Number(process.env.PORT||2589)
const host=process.env.HOST||'127.0.0.1'
const candidates=Object.values(networkInterfaces()).flat().filter(x=>x&&x.family==='IPv4'&&!x.internal&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address))
const localIP=candidates.find(x=>x?.address.startsWith('192.168.'))?.address||candidates[0]?.address
const maps=new Map<string,{town:Town;expires:number}>()
setInterval(()=>{for(const [key,a] of maps)if(a.expires<Date.now())maps.delete(key)},30000).unref()
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const occupied=new Set<string>()
let lastActivity=Date.now()
class Match extends Room{
  maxClients=2
  maxMessagesPerSecond=36
  private town!:Town
  private match!:Chase
  private hostSeat:Seat=0
  private seats=new Map<string,Seat>()
  private welcomed=new WeakSet<Client>()
  private ready=[false,false]
  private absent=new Set<string>()
  private phase:'waiting'|'live'|'finished'|'closed'='waiting'
  private idle=Date.now()
  private tick=0
  private raceClock=new RaceClock()
  private lobby(){
    const occupied=[...this.seats.values()]
    this.broadcast('lobby',{seats:[occupied.includes(0),occupied.includes(1)],ready:this.ready,paused:this.absent.size>0,speed:this.raceClock.speed})
  }
  onCreate(opts:{key:string;seat:number;speed?:unknown}){
    const entry=maps.get(opts?.key)
    if(!entry||entry.expires<Date.now())throw new ServerError(4100,'Please build the map again.')
    if(occupied.size>=24)throw new ServerError(4102,'The game is busy. Try again shortly.')
    this.town=entry.town
    this.hostSeat=opts.seat===1?1:0
    this.raceClock.speed=opts.speed
    do{this.roomId=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')}while(occupied.has(this.roomId))
    occupied.add(this.roomId)
    void this.setPrivate(true)
    this.onMessage('hello',client=>{
      const seat=this.seats.get(client.sessionId)
      if(seat===undefined||this.welcomed.has(client))return
      this.welcomed.add(client)
      client.send('welcome',{seat,town:this.town})
      this.lobby()
    })
    this.onMessage('ready',client=>{
      if(this.phase==='closed'||this.phase==='live')return
      const seat=this.seats.get(client.sessionId)
      if(seat===undefined)return
      this.ready[seat]=true
      this.lobby()
      if(this.ready.every(Boolean)&&this.seats.size===2){
        this.phase='live'
        this.ready=[false,false]
        this.match=new Chase(this.town)
        this.raceClock.reset();this.tick=0
        this.broadcast('start',this.match.frame())
      }
    })
    this.onMessage('move',(client,move:Move)=>{
      const seat=this.seats.get(client.sessionId)
      if(this.phase==='live'&&!this.absent.size&&seat!==undefined)this.match.input(seat,move)
    })
    this.setSimulationInterval(ms=>{
      if(this.phase!=='live'){
        if(Date.now()-this.idle>600000)void this.disconnect()
        return
      }
      if(this.absent.size)return
      const steps=this.raceClock.ticks(ms,this.match.time)
      for(let i=0;i<steps;i++){
        this.match.step(.025)
        if(this.match.time>=DURATION){
          this.phase='finished';this.idle=Date.now()
          this.broadcast('end',this.match.frame())
          this.lobby()
          break
        }
        if(++this.tick%2===0)this.broadcast('frame',this.match.frame())
      }
    },25)
  }
  onJoin(client:Client){
    if(this.phase!=='waiting'||this.seats.size>=2)throw new ServerError(4101,'This race has already started.')
    this.seats.set(client.sessionId,this.seats.size===0?this.hostSeat:(1-this.hostSeat) as Seat)
    this.idle=Date.now()
  }
  onDrop(client:Client){
    if(this.phase==='closed')return
    this.absent.add(client.sessionId)
    this.lobby()
    this.allowReconnection(client,18).catch(()=>{})
  }
  onReconnect(client:Client){
    this.absent.delete(client.sessionId)
    this.lobby()
    if(this.phase==='live')client.send('frame',this.match.frame())
    if(this.phase==='finished')client.send('end',this.match.frame())
  }
  onLeave(client:Client){
    this.seats.delete(client.sessionId)
    if(this.phase==='closed')return
    this.phase='closed'
    this.broadcast('left',{})
    this.clock.setTimeout(()=>void this.disconnect(),800)
  }
  onDispose(){occupied.delete(this.roomId)}
}
let builds=0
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
    app.use('/api',express.json({limit:'2kb'}),(req,res,next)=>{
      res.set('Cache-Control','no-store')
      if(req.headers.origin && req.headers.origin!=='http://'+req.headers.host &&
        req.headers.origin!=='https://'+req.headers.host && process.env.ALLOWED_ORIGIN!==req.headers.origin){
        res.status(403).end();return
      }
      next()
    })
    app.get('/health',(_req,res)=>{res.set('X-Sweet-Street','1');res.json({ok:true})})
    app.post('/api/search',async(req,res)=>{
      try{res.json({results:await search(typeof req.body?.query==='string'?req.body.query:'')})}
      catch(e){res.status(400).json({error:(e as Error).message})}
    })
    app.post('/api/build',async(req,res)=>{
      if(builds>=4){res.status(429).json({error:'A few maps are building. Please try again shortly.'});return}
      builds++
      try{
        const town=req.body?.example===true?await example():await makeTown(req.body?.lat,req.body?.lon)
        const via=req.body?.via
        if(req.body?.example!==true && (via==='geoapify'||via==='opencage'||via==='opengeocoder'))town.via=via
        const key=randomUUID()
        if(maps.size>=30)maps.delete(maps.keys().next().value!)
        maps.set(key,{town,expires:Date.now()+600000})
        const invite=host==='0.0.0.0'&&localIP&&/^(127\.0\.0\.1|localhost)$/.test(req.hostname)?'http://'+localIP+':'+port:''
        res.json({key,town,invite})
      }catch(e){res.status(400).json({error:(e as Error).message})}
      finally{builds--}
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
