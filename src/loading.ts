import {loadingLine,stopLoadingLine} from './commentary'
import './loading.css'

const jokes=[
  'Roads incoming! Somebody straighten that spaghetti!',
  'A doughnut has applied to be a roundabout!',
  'Splendid! The carrots have arrived in a taxi!',
  'Who put a zebra on the zebra crossing?',
  'Between us, I think that biscuit’s up to something.',
  'The jelly’s parked on a double yellow line!',
  'I’m ready! I’ve even warmed up my eyebrows!',
  'Good heavens! The broccoli’s brought a suitcase!'
]
const hints=[
  'Steer with your left thumb. Tap Dash on the right.',
  'Dash straight through sweets to smash them.',
  'Fruit speeds you up. Veg gives you a shield.',
  'In Duck Duck Dash, lead ducklings to a pool. Gold scores 5!',
  'Grab veg to shield your ducklings from one hit or steal.',
  'Dash through a rival’s duck line to steal the tail!',
  'In Chaos, tap the power above Dash to use it.',
  'In Sweet Apocalypse, dash into bosses to hurt them.',
  'In Chaos, watch for the landing spot 5 seconds before the crown jumps.',
  'Dash into a shielded rival to pop the shield. Dash again to steal!'
]
const get=(id:string)=>document.getElementById(id)!
const steps=get('mapProgress')
const pack:number[]=[]
let timer:number|undefined,last=-1,hint=Math.floor(Math.random()*hints.length)
function entertain(){
  if(!pack.length){
    jokes.forEach((_,i)=>pack.push(i))
    for(let n=pack.length-1;n>0;n--){
      const k=Math.floor(Math.random()*(n+1))
      ;[pack[n],pack[k]]=[pack[k],pack[n]]
    }
    if(pack.at(-1)===last)pack.reverse()
  }
  last=pack.pop()!
  get('loadingBooth').hidden=false
  get('loadingJoke').textContent='“'+jokes[last]+'”'
  get('loadingTip').textContent=hints[hint++%hints.length]
  loadingLine(last)
  timer=window.setTimeout(entertain,9500)
}
export function startLoading(cancel:boolean){
  get('cancelLoad').hidden=!cancel
  steps.hidden=true
  get('loadingBooth').hidden=true
  timer=window.setTimeout(entertain,1250)
}
export function stopLoading(){
  clearTimeout(timer)
  stopLoadingLine()
}
export function mapStage(n:number){
  if(n&&steps.hidden)return
  steps.hidden=false
  Array.from(steps.children).forEach((step,i)=>{
    step.classList.toggle('done',i<n)
    if(i===n)step.setAttribute('aria-current','step')
    else step.removeAttribute('aria-current')
  })
}
