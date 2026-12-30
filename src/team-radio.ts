import type {Frame,Notice,Seat} from '../shared/play'
import {helperCount,waveSeconds} from '../shared/survival'
import {distance} from '../shared/roads'
import {dangerLane,heartTargets} from './team-actions'

// Short selections from the original Sweet Street sessions. Only load
// this reel for survival. Timings include a little silence at either end.
export const teamClips:Record<string,[number,number][]>={
  apple:[[0,1.16]],pitchIn:[[1.32,2.11]],cross:[[3.59,3.39]],jellyDash:[[7.14,2]],
  dodge:[[9.3,3.31]],teamwork:[[12.77,2.02]],pairUp:[[14.95,3.37]],
  crowdHeart:[[18.48,3.45]],glorious:[[22.09,3.36]],
  broccoli:[[25.61,3.41],[29.18,3.35]],chocolate:[[32.69,3.41],[36.26,3.5],[39.92,3.26]],
  vegSave:[[43.34,3.52],[47.02,3.32]],twoPoints:[[50.5,1.38]]
}

// Decide from the current snapshot, never from a queue of old instructions.
// Different seats in the same room can benefit from different calls.
export class TeamRadio{
  private last=new Map<string,number>()
  private turn=new Map<string,number>()
  private until=-1
  private caption=''
  private urgent=-1
  private lesson=-Infinity
  private lastBoss=-1
  clear(){this.caption='';this.until=-1}
  reset(){
    this.clear();this.last.clear();this.turn.clear()
    this.urgent=this.lastBoss=-1;this.lesson=-Infinity
  }
  text(f:Frame){
    if(f.time>=this.until||!f.team||f.team.jelly||f.intro||f.done)return ''
    return this.caption
  }
  play(f:Frame,seat:Seat,e:Notice|undefined,gap:number,speak:(name:string)=>boolean){
    const t=f.team,me=f.players[seat],now=f.time
    if(!t||!me||!t.goal||now<0||f.done||f.intro||t.defeats?.length)return false
    const call=(topic:string,repeat:number,options:string[],caption:string)=>{
      if(now-(this.last.get(topic)??-Infinity)<repeat)return false
      const n=this.turn.get(topic)??0
      if(!speak(options[n%options.length]))return false
      this.turn.set(topic,n+1);this.last.set(topic,now)
      this.caption=caption;this.until=now+3.6
      return true
    }
    const trap=t.jelly
    if(trap){
      // Never tell the trapped runner to rescue themselves. Lead with
      // the verb so there is time to react even without reading the HUD.
      this.clear()
      if(e||trap.seat===seat||trap.until===this.urgent||trap.until-now<2.1||
        me.stun||gap<2.4||dangerLane(me,f.bosses))return false
      const options=trap.until-now>=3.4?['jellyDash','jellyHelp']:['jellyDash']
      if(!call('trap',5,options,''))return false
      this.urgent=trap.until
      return true
    }
    if(gap<4.2||now<4.2||t.wave*waveSeconds-now<3.8)return false
    if(e)return e.who===seat&&e.what==='save'&&gap>=7&&
      call('shield',52,['vegSave'],'Veg saved a team heart! What a salad!')
    const c=t.cheer,heal=t.healed
    if(heal&&heal.until>now&&(!c||heal.until>c.until)){
      return call('heal',22,['teamwork','crowdHeart','heal'],'Two helpers! One shiny new heart!')
    }
    if(c&&c.until>now){
      const mine=c.who===seat||c.other===seat
      if(c.kind==='Jelly Rescue')return call('save',7,['rescue','teamwork'],
        c.healed?'Friend freed! A whole heart back!':'Friend freed! Full hearts!')
      if(c.kind==='Heroic Rescue')return call('hero',19,c.points===2?['twoPoints','rescue']:['rescue'],
        c.points===2?'Smashed it just in time! +2 for the save!':'A friend saved from the sweet!')
      if(c.kind==='Double Trouble')return call('doubleHit',10,['teamHit','glorious'],
        'Back-to-back Dashes! Second hit ×2!')
      if(c.kind==='High Five'&&mine){
        const filled=heal?.until===c.until
        const lines=c.points===2&&!filled?['highFive','twoPoints']:['highFive']
        return call('five',25,lines,filled?'High Five! One heart and turbo legs!':
          c.points===2?'One point each! Two pairs of turbo legs!':'High Five! Both of you get faster!')
      }
    }
    const bosses=f.bosses?.filter(b=>!b.mini)
    if(bosses?.length){
      if(this.lastBoss===t.wave||gap<5)return false
      const both=bosses.length>1
      if(!both&&!bosses.some(b=>b.warning))return false
      if(!call('boss',18,[both?'pairUp':'dodge'],both?'Pick one boss! Dash one after the other!':
        'Dodge red! Dash after a friend for ×2!'))return false
      this.lastBoss=t.wave;return true
    }
    if(me.stun||f.event||t.lives>=t.max||f.bosses?.length)return false
    const helped=helperCount(t),waiting=t.snacks>=t.goal&&helped<2
    const mine=t.helpers?.includes(seat)
    const pair=t.people?.length===2
    if(waiting&&gap>=5){
      if(now-this.lesson<14)return false
      const targets=heartTargets(f,seat)
      const food=targets.find(p=>(p.kind==='apple'||p.kind==='broccoli')&&distance(me,p)<44)
      const cue=mine?'cross':food?.kind??(pair?'pitchIn':'cross')
      if(!call(cue,32,[cue],''))return false
      this.lesson=now;return true
    }
    if(waiting||gap<7||now-this.lesson<15||now%waveSeconds<3.25||f.trip)return false
    // Prefer a real, nearby opportunity. Keep ordinary tips less frequent
    // than rescues and leave room for jokes and the music.
    const nearby=f.pieces.filter(p=>!p.hidden&&distance(me,p)<=35)
    const close=f.players.some((p,i)=>i!==seat&&!p.stun&&distance(p,me)<48)
    const first=!this.last.has('cross')
    const cross=()=>call('cross',55,['cross'],'High Five! Run past each other for +2 and speed!')
    const taught=first&&now<18&&cross()||
      pair&&helped<2&&call('pitchIn',58,['pitchIn'],'Both of you help! Food +1, smash +2!')||
      !me.cooldown&&!me.burst&&nearby.some(p=>p.kind==='choco')&&
        call('chocolate',34,['chocolate'],'Smash a sweet! +2 towards a team heart!')||
      !me.guard&&nearby.some(p=>p.kind==='broccoli')&&
        call('broccoli',42,['broccoli'],'Veg! A shield for you, +1 for the team!')||
      nearby.some(p=>p.kind==='apple')&&
        call('apple',50,['apple'],'Fruit! Speed for you, +1 for the team!')||
      close&&cross()
    if(taught)this.lesson=now
    return taught
  }
}

export const teamRadio=new TeamRadio()
