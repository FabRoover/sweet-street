import type {Duckling,Frame,Notice,Seat} from '../shared/play'

// The renderer and commentator must agree which fruit has joined a line
// and when a scattered berry shows its green tick.
const berries=['berry-buddy','berry-blue','berry-rasp','berry-black'] as const
export const berryIcon=(d:Duckling)=>d.gold?'golden-berry':berries[d.id%berries.length]
export const escapeTime=1.5

type Cue={cue:string;priority:number;who:Seat;at:number;lost?:number[]}
const priorities:Record<string,number>={snatch:6,protect:5,deliver:4,golden:3,scatter:2,parade:1,follow:0}

// Match changes between two snapshots. When information is missing (e.g.
// immediately after a reconnect), stick to the generic calls.
export class BerryCues {
  constructor(private allowNigel=true,private allowTick=true){}
  private before?:Frame
  private current?:Frame
  private broccoli=new Set<Seat>()
  private next?:Cue

  clear(){
    this.next=undefined
  }
  observe(f:Frame){
    if(this.current!==f){
      this.before=this.current
      this.current=f
    }
  }
  private pickedBroccoli(f:Frame,e:Notice){
    if(e.snack)return e.snack==='broccoli'
    // Ordinary pickups hide the vegetable on the map, while a Vacuum
    // records its type explicitly. Don't guess between simultaneous bites.
    const p=f.players[e.who],old=this.before?.pieces
    if(!old||!p)return false
    const picked=f.pieces.filter((o,i)=>(o.kind==='broccoli'||o.kind==='carrot')&&
      o.hidden&&old[i]?.hidden===false&&old[i].kind===o.kind&&Math.hypot(o.x-p.x,o.y-p.y)<=6.5)
    return picked.length===1&&picked[0].kind==='broccoli'
  }
  event(f:Frame,e:Notice,seat:Seat,heard:Set<string>,last:number,previous:string){
    const flock=f.flock!,line=flock.lines[e.who],who=e.who
    if(e.what==='veg'){
      if(this.pickedBroccoli(f,e))this.broccoli.add(who)
      else this.broccoli.delete(who)
      return
    }
    let cue:string=e.what, lost:number[]|undefined
    if(e.what==='follow'){
      if(!line.length)return
      cue=e.gold?'golden':line.length>=7?'parade':'follow'
      if(this.allowNigel&&who===seat&&!e.gold&&!heard.has('nigel')&&berryIcon(line[0])==='berry-buddy')cue='nigel'
    }
    const priority=cue==='nigel'?2:priorities[cue]
    if(priority===undefined)return
    if(e.what==='protect'&&this.broccoli.delete(who))cue='broccoli'
    if(e.what==='snatch'&&e.target!==undefined&&e.count&&e.count>=2&&
      Math.abs(flock.lines[e.target].length-e.count)<=1)cue='family'
    if(priority<=1&&heard.has(cue)||priority<(this.next?.priority??0))return
    if(cue===previous&&f.time-last<12)return
    if(cue==='scatter'&&who===seat&&this.allowTick&&!heard.has('green')){
      const prior=this.before?.flock?.lines[who]
      lost=prior?.filter(b=>flock.loose.some(d=>d.id===b.id)).map(b=>b.id)
    }
    // The first strawberry can arrive while the short introduction plays.
    const spacing=cue==='nigel'||lost?.length?1.5:priority>=5?2.2:4.5
    if(f.time-last<spacing)return
    this.next={cue,who,at:f.time,priority,lost}
  }
  ready(f:Frame,last:number){
    const call=this.next
    if(!call)return
    const {cue,priority,at,who,lost}=call,age=f.time-at
    const line=f.flock!.lines[who]
    if(age>2.3||age<0||cue==='nigel'&&!line.some(b=>berryIcon(b)==='berry-buddy')||
      cue==='golden'&&!line.some(b=>b.gold)||cue==='parade'&&line.length<7||cue==='follow'&&!line.length){
      this.clear()
      return
    }
    if(cue==='scatter'&&age>=escapeTime){
      if(!lost?.some(id=>f.flock!.loose.some(d=>d.id===id))){this.clear();return}
      if(f.time-last>=4.2)return 'green'
      return
    }
    if(f.time-last>=(cue==='nigel'?3:priority>=5?4.2:6.4))return cue
  }
}
