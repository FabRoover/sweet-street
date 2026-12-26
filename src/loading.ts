import {loadingLine,loadingLineCount,stopLoadingLine} from './commentary'
import './loading.css'

const get=(id:string)=>document.getElementById(id)!
const steps=get('mapProgress')
const pack:number[]=[]
let timer:number|undefined,last=-1
function entertain(){
  if(!pack.length){
    for(let i=0;i<loadingLineCount;i++)pack.push(i)
    for(let n=pack.length-1;n>0;n--){
      const k=Math.floor(Math.random()*(n+1))
      ;[pack[n],pack[k]]=[pack[k],pack[n]]
    }
    if(pack.at(-1)===last)pack.reverse()
  }
  last=pack.pop()!
  loadingLine(last)
  timer=window.setTimeout(entertain,9500)
}
export function startLoading(cancel:boolean){
  get('cancelLoad').hidden=!cancel
  steps.hidden=true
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
