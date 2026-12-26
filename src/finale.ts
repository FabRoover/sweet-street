import {celebrate,quiet,verdict} from './commentary'
import type {GameMode} from '../shared/play'
import type {recap} from '../shared/recap'
import './finale.css'

const get=(id:string)=>document.getElementById(id)!
const screen=get('finale'), progress=get('comingUp').querySelector('i')!
const duration=5800, intro=720
const call=get('finishCall')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const palette=['#ffec4b','#50ffed','#fd5897','#fefbff','#ff962c']
function confetti(){
  const layer=get('streamers')
  if(layer.childElementCount)return
  for(let i=0;i<54;i++){
    const bit=document.createElement('i')
    bit.style.left=(i*37%101)+'%'
    bit.style.color=palette[i%palette.length]
    bit.style.animationDelay=-(i*311%4700)+'ms'
    bit.style.animationDuration=(2700+i*137%2300)+'ms'
    layer.append(bit)
  }
}
export class Finale{
  private elapsed=0
  private musicStarted=false
  private called=false
  constructor(private result:ReturnType<typeof recap>,names:string[],faces:string[],game:GameMode,mode:string,public auto:boolean){
    const {heading,featured,stat,line}=result
    const team=game==='apocalypse', ducks=game==='ducks'
    const title=heading||names[featured[0]]+' wins!'
    screen.dataset.outcome=team?'team':ducks?'ducks':'crown'
    const badge=get('finalCrown') as HTMLImageElement
    badge.src='./icons/'+(team?'team-heart.svg':ducks?'golden-berry.svg#podium':'crown.png')
    call.textContent=team?'Out of hearts!':'Time’s up!'
    call.hidden=reduced.matches
    get('finalMode').textContent=mode
    get('finalTitle').textContent=title
    get('finalTitle').classList.toggle('long',title.length>13)
    get('finalStat').textContent=stat
    get('finalLine').textContent=line
    get('honours').replaceChildren(...featured.map(i=>{
      const portrait=new Image()
      portrait.src=faces[i]
      portrait.alt=names[i]
      portrait.dataset.seat=String(i)
      return portrait
    }))
    get('comingUp').querySelector('span')!.textContent=auto?'Up next · Action replay':'Up next · Results'
    progress.style.transform='scaleX(0)'
    screen.hidden=false
    document.body.dataset.finale='true'
    if(!reduced.matches)confetti()
  }
  draw(ms:number){
    // Spend the celebration on screen. A phone waking up or a slow first
    // paint must not eat the podium, the commentary or the action replay.
    if(document.hidden)return false
    this.elapsed+=Math.min(ms,120)
    if(!this.musicStarted){
      celebrate()
      this.musicStarted=true
    }
    if(!call.hidden&&this.elapsed>=intro)call.hidden=true
    if(!this.called&&this.elapsed>=intro+500&&this.elapsed<=duration-3950){
      this.called=verdict(this.result.cue)
    }
    progress.style.transform='scaleX('+Math.max(0,Math.min(1,(this.elapsed-intro)/(duration-intro)))+')'
    return this.elapsed>=duration
  }
  stop(){
    quiet()
    screen.hidden=true
    delete document.body.dataset.finale
  }
}
