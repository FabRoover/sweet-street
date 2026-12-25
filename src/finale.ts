import {celebrate,quiet,verdict} from './commentary'
import type {recap} from '../shared/recap'
import './finale.css'

const get=(id:string)=>document.getElementById(id)!
const screen=get('finale'), progress=get('comingUp').querySelector('i')!
const duration=5400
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
  private started=performance.now()
  private called=false
  constructor(private result:ReturnType<typeof recap>,names:string[],faces:string[],mode:string,public auto:boolean){
    const {heading,featured,stat,line,cue}=result
    const team=mode==='Sweet Apocalypse'
    const title=heading||names[featured[0]]+' wins!'
    screen.dataset.outcome=cue==='pudding'?'retry':team?'team':'crown'
    ;(get('finalCrown') as HTMLImageElement).src=mode==='Duck Duck Dash'?'./icons/gold-duck.svg':'./icons/crown.png'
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
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)confetti()
    celebrate()
  }
  draw(){
    const elapsed=performance.now()-this.started
    if(!this.called&&elapsed>=620&&elapsed<1350){
      this.called=true
      verdict(this.result.cue)
    }
    progress.style.transform='scaleX('+Math.min(1,elapsed/duration)+')'
    return elapsed>=duration
  }
  stop(){
    quiet()
    screen.hidden=true
    delete document.body.dataset.finale
  }
}
