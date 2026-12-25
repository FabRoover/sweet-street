import {DURATION,type Frame,type Notice} from '../shared/play'

// World events are heard by everyone. Personal feedback belongs to this phone.
export function soundFor(e:Notice,seat:number){
  switch(e.what){
    case 'steal':case 'block':case 'grab':return e.what
    case 'save':return e.who===seat?'block':undefined
    case 'collect':return e.who===seat?'power':undefined
    case 'power':return e.who===seat||e.target===seat?'use':undefined
    case 'dash':case 'smash':case 'fruit':case 'veg':return e.who===seat?e.what:undefined
  }
}

// Team waves can last well beyond two minutes. Never count down to a false finish.
export function countdownOffset(f:Frame){
  const left=DURATION-f.time
  return !f.team&&f.mode!=='apocalypse'&&!f.done&&left>0&&left<=10?10-left:undefined
}

export class BossCues{
  private present=false
  private lastWin=-1
  update(f:Frame){
    const present=!!f.bosses?.some(b=>!b.mini)
    const enter=present&&!this.present
    this.present=present
    const win=f.chaosWin??f.team?.defeats?.at(-1)
    if(win&&win.id!==this.lastWin){
      this.lastWin=win.id
      return 'bossDown'
    }
    if(enter)return 'boss'
  }
}
