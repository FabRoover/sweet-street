import type {Frame,Notice,Seat} from './play.js'

export type Reel={frames:Frame[]; focus:Seat; at:number; moment:string}
export type Finish=Frame & {ticket?:string; reel?:Reel}

// The server chooses one shot for the whole room. Only retain a short rolling
// lead-in and the best moment so far. Never record names, taps, video or audio.
export class Director{
  private recent:Frame[]=[]
  private last=0
  private best=-1
  private lastSmash:number[]=[]
  clip?:Reel
  private feature(f:Frame,focus:Seat,moment:string,weight:number){
    if(weight<=this.best)return
    this.best=weight
    this.clip={focus,at:f.time,moment,frames:this.recent.slice()}
  }
  private notice(f:Frame,e:Notice){
    const shot=(moment:string,weight:number,focus=e.who)=>this.feature(f,focus,moment,weight)
    const classic=!f.mode||f.mode==='classic'
    const giant=f.players[e.who].effects?.giant
    if(e.combo)shot(e.combo,e.combo==='pop'?110:98,
      e.combo==='hen'||e.combo==='rooster'?e.target??e.who:e.who)
    switch(e.what){
      case 'deliver':shot('deliver',83+Math.min(28,(e.points??1)*3)+(f.time>115?17:0));break
      case 'snatch':shot('snatch',98+Math.min(20,(e.count??1)*3));break
      case 'protect':shot('protect',e.target===undefined?65:98);break
      case 'follow':shot(e.gold?'golden':'follow',e.gold?81:32);break
      case 'scatter':shot('scatter',63);break
      case 'fake':shot('fake',89);break
      case 'steal':shot('steal',f.time>115?106:99);break
      case 'block':shot('block',f.time>115?104:95);break
      case 'smash':
        if(f.time-(this.lastSmash[e.who]??-10)<1.4)shot('double',92)
        else if(giant)shot('stomp',85)
        else shot('smash',54)
        this.lastSmash[e.who]=f.time
        break
      case 'power':
        if(e.power)shot(e.power,({chicken:88,clones:79,giant:71,toot:82,banana:43,vacuum:55,bubble:89})[e.power],
          e.power==='bubble'?e.target??e.who:e.power==='chicken'?((e.who+1)%f.players.length) as Seat:e.who)
        break
      case 'slip': shot('slip',96);break
      case 'splat':shot(f.event?.kind==='duck'||f.event?.kind==='pudding'?f.event.kind:'splat',97);break
      case 'heal':shot('heal',63);break
      case 'grab':{
        // Prefer a grab that also shows the jump and the race to the landing.
        const landed=classic&&this.recent.some(frame=>frame.events.some(event=>event.what==='jump'))
        shot('grab',f.time>115?98:landed?83:62)
        break
      }
      case 'hit':shot('hit',20);break
      case 'drop':shot('drop',48);break
      case 'save':shot('save',classic&&f.holder===e.who?78:49);break
    }
  }
  capture(f:Frame){
    if(f.time<0)return
    const events=f.events.filter(e=>e.id>this.last)
    const frame={...f,events}
    this.recent.push(frame)
    while(this.recent.length>1&&f.time-this.recent[0].time>1.55)this.recent.shift()
    if(this.clip&&f.time-this.clip.at<=1.65)this.clip.frames.push(frame)
    if(!this.clip)this.feature(f,0,'start',0)
    if(f.chaosWin)this.feature(f,f.chaosWin.who,'chaosBoss',105)
    const cheer=f.team?.cheer
    // A cheer lasts several frames. Equal weights never replace a clip,
    // so the replay stays centred on the first frame of the actual save.
    if(cheer)switch(cheer.kind){
      case 'Jelly Rescue':this.feature(f,cheer.who,'jellyRescue',99);break
      case 'Heroic Rescue':this.feature(f,cheer.who,'rescue',98);break
      case 'Boss Down':this.feature(f,cheer.who,'bossDown',100);break
      case 'Double Trouble':this.feature(f,cheer.who,'doubleTrouble',102);break
      case 'High Five':this.feature(f,cheer.who,'highFive',62);break
    }
    if(f.holder>=0&&(f.royal??0)>=25)this.feature(f,f.holder as Seat,'royal',87)
    for(const e of events){this.last=e.id;this.notice(f,e)}
  }
}
