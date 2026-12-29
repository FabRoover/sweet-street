import {mathsGoal,type Pupil} from './maths-round'

// A pass is separate from the leaderboard. Old personal times never unlock play.
const key='street.maths.pass'
const prefix=(p:Pupil)=>p+'.'+mathsGoal[p]+'.'
let temporary:string|undefined

export type QuizPass={pupil:Pupil;date:number;perfect:boolean;best:boolean}
export function earnPass(p:Pupil,date:number,perfect=false,best=false){
  // Keep quiz bonuses with the pass through a reload, including old passes
  // that only recorded a date. Stars are awarded when the game finishes.
  const flags=Number(perfect)+2*Number(best)
  const pass=prefix(p)+date+(flags?'.'+flags:'')
  try{localStorage.setItem(key,pass);temporary=undefined}
  catch{temporary=pass}
}
export function passFor(p:Pupil){
  let pass=temporary
  if(!pass)try{pass=localStorage.getItem(key)??undefined}catch{}
  if(pass?.startsWith(prefix(p))&&/^[1-9]\d*(?:\.[1-3])?$/.test(pass.slice(prefix(p).length)))return pass
}
export function clearPass(){
  temporary=undefined
  try{localStorage.removeItem(key)}catch{}
}

// Capture the pass for this game. A late finish in another tab must not
// spend a newer quiz result, even for the same child.
export function onGameFinish(p?:Pupil){
  const pass=p&&passFor(p)
  return ():QuizPass|undefined=>{
    if(!p||!pass||passFor(p)!==pass)return
    const [date,flags=0]=pass.slice(prefix(p).length).split('.').map(Number)
    clearPass()
    return {pupil:p,date,perfect:!!(flags&1),best:!!(flags&2)}
  }
}
