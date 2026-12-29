import {mathsGoal,type Pupil} from './maths-round'

// A pass is separate from the leaderboard. Old personal times never unlock play.
const key='street.maths.pass'
const prefix=(p:Pupil)=>p+'.'+mathsGoal[p]+'.'
let temporary:string|undefined

export function earnPass(p:Pupil,date:number){
  const pass=prefix(p)+date
  try{localStorage.setItem(key,pass);temporary=undefined}
  catch{temporary=pass}
}
export function passFor(p:Pupil){
  let pass=temporary
  if(!pass)try{pass=localStorage.getItem(key)??undefined}catch{}
  if(pass?.startsWith(prefix(p))&&/^[1-9]\d*$/.test(pass.slice(prefix(p).length)))return pass
}
export function clearPass(){
  temporary=undefined
  try{localStorage.removeItem(key)}catch{}
}

// Capture the pass for this game. A late finish in another tab must not
// spend a newer quiz result, even for the same child.
export function onGameFinish(p?:Pupil){
  const pass=p&&passFor(p)
  return ()=>{
    if(p&&pass&&passFor(p)===pass)clearPass()
  }
}
