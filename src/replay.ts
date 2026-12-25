import type {Frame,Duckling} from '../shared/play'
import type {Reel} from '../shared/reel'
import type {View} from './view'
import type {Point} from '../shared/types'
import {describeReplay,quiet} from './commentary'

const cap:Record<string,string>={
  deliver:'Everybody in! What a splash!',snatch:'Grand theft duck! Look at that getaway!',
  protect:'That vegetable deserves a medal!',scatter:'Feathers everywhere! Quick, come back!',
  follow:'A very small fan club.',golden:'Five points on two tiny legs!',
  chaosBoss:'Two hits. One boss. One spectacular moustache.',
  hen:'The first chicken in low Earth orbit!',rooster:'That chicken can see over the rooftops!',
  guards:'Three enormous bodyguards. Zero tiny shoes.',
  blast:'Peel propulsion! Clear the street!',pop:'A bubble burglary in broad daylight!',
  fake:'A counterfeit crown! And it just blew a raspberry!',
  steal:'Dash steal! That crown just changed heads.',
  block:'Shield popped. Crown firmly attached!',
  double:'Two sweets. One runner. No crumbs left.',stomp:'The pavement would like a word.',
  smash:'And that’s how you make icing sugar.',chicken:'A poultry excuse for running slowly.',
  giant:'These shoes need their own postcode.',clones:'Even the referee is seeing quadruple.',
  toot:'A record-breaking tailwind. Open a window!',
  banana:'A very questionable fruit delivery.',bubble:'Air traffic control has been notified.',
  vacuum:'The lunchbox has achieved lift-off.',slip:'Ten out of ten for the spin. Blame the banana.',
  duck:'Run over by a bath toy. A first for this sport!',splat:'The forecast did say heavy chocolate.',
  pudding:'Somebody stop that dessert! It’s got no brakes!',
  jellyRescue:'Friend rescued! The jelly is still wobbling.',
  rescue:'A flying rescue, right under the sweet’s nose!',
  bossDown:'Boss defeated! Bring in the giant dustpan!',
  doubleTrouble:'Two dashes, one boss. Double Trouble!',
  highFive:'High five! Did somebody put rockets in those trainers?',
  heal:'Emergency snacks save the day!',jump:'The hat has left the building!',
  grab:'A perfect fit. Practically made to measure!',
  hit:'A little too close to the sweet counter.',drop:'Royal headwear found in the road.',
  save:'A vegetable just took one for the team.',royal:'Who ordered the royal entourage?',
  start:'Minutes before the pudding hit the fan.'
}
const bar=document.querySelector<HTMLElement>('#reelCaption i')!
const box=document.getElementById('reel')!
const alternate:Record<string,string>={
  steal:'A royal robbery in broad daylight!',
  block:'That vegetable deserves a medal.',
  double:'That was a two-for-one special!',slip:'The judges give that pirouette a ten!',
  duck:'Disqualified for using a very large duck.',splat:'Chocolate shower! Who forgot the umbrella?',
  pudding:'A direct hit from the pudding department!',
  chicken:'The fastest eggs on two legs!',heal:'A snack a day keeps the sweets at bay.',
  giant:'Someone’s outgrown their trainers.',clones:'Four runners, one pair of clean socks.',
  bubble:'Ground control, we’ve lost a runner.',toot:'The wind has changed. Run!',
  grab:'Crown secured. Hairdo ruined!',stomp:'New world record for squashing sweets!'
}

function tween(a:Frame,b:Frame,at:number):Frame{
  const n=Math.min(1,Math.max(0,(at-a.time)/(b.time-a.time||1)))
  const mix=<T extends Point>(p:T,q?:T)=>!q||Math.hypot(p.x-q.x,p.y-q.y)>22?p:
    {...p,x:p.x+(q.x-p.x)*n,y:p.y+(q.y-p.y)*n}
  let flock=a.flock
  if(flock&&b.flock){
    const next=new Map([...b.flock.loose,...b.flock.lines.flat()].map(d=>[d.id,d]))
    const move=(d:Duckling)=>mix(d,next.get(d.id))
    flock={...flock,loose:flock.loose.map(move),lines:flock.lines.map(line=>line.map(move))}
  }
  return {...a,flock,time:at,players:a.players.map((p,i)=>mix(p,b.players[i])),
    pieces:a.pieces.map((p,i)=>p.hidden||b.pieces[i]?.hidden?p:mix(p,b.pieces[i])),
    doubles:a.doubles?.map((p,i)=>mix(p,b.doubles?.[i])),duck:a.duck&&mix(a.duck,b.duck),
    rolling:a.rolling?.map((p,i)=>mix(p,b.rolling?.[i])),
    bosses:a.bosses?.map((p,i)=>p.kind===b.bosses?.[i]?.kind?mix(p,b.bosses[i]):p),
    crown:a.holder===b.holder?mix(a.crown,b.crown):a.crown}
}
export class Replay{
  private elapsed=0
  private index=-1
  private length:number
  constructor(private reel:Reel,private view:View,names:string[]){
    const {focus,frames,moment,at}=reel
    // A goal can land on the very last tick. Leave its points and splash
    // on screen long enough to play out, even with no subsequent frames.
    this.length=Math.max(2.1,Math.max(frames[frames.length-1].time,at+.95)-frames[0].time)
    document.body.dataset.replay='true'
    box.hidden=false
    box.querySelector('#reelCaption b')!.textContent=names[focus]+' · Slow motion'
    box.querySelector('#reelCaption span')!.textContent=(Math.round(at*10)%2?alternate[moment]:null)??cap[moment]??cap.start
    bar.style.transform='scaleX(0)'
    view.start(frames[0],focus)
    describeReplay(Math.round(at*10),moment)
  }
  draw(ms:number){
    if(document.hidden)return false
    const frames=this.reel.frames
    this.elapsed+=Math.min(ms,120)/2000
    const at=frames[0].time+this.elapsed
    while(frames[this.index+1]?.time<=at){
      const f=frames[++this.index]
      for(const e of f.events){
        if(e.what==='jump')this.view.crownJump(e.who,f.time,e.at)
        if(e.what==='smash'||e.snack)this.view.impact(e,f)
        if(['grab','slip','splat','power','heal','steal','block'].includes(e.what))
          this.view.burst(f.players[e.who],e.what==='block'?'#63edff':'#ffeb65')
      }
    }
    const a=frames[Math.max(0,this.index)],b=frames[this.index+1]
    let frame=b?tween(a,b,at):{...a,time:at}
    if(frame.mode==='chaos'||frame.flock){
      // Duck events travel with the frame that recorded them. Only some
      // Chaos events have a separate timestamp. Retain both across draws.
      const events=frames.slice(0,this.index+1).flatMap(q=>
        q.events.filter(e=>at-(e.when??q.time)<1.15))
      frame={...frame,events}
    }
    this.view.render(at,Math.min(ms,80),frame)
    bar.style.transform='scaleX('+Math.min(1,this.elapsed/this.length)+')'
    return this.elapsed>=this.length
  }
  stop(){
    quiet()
    document.body.dataset.replay='false'
    box.hidden=true
  }
}
