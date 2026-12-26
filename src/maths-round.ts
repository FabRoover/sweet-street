export type Pupil='Clara'|'Eloise'
export const mathsGoal={Clara:3,Eloise:5} as const
type Question={left:number;right:number;op:'×'|'÷';answer:number}

const factors=[3,4,5,6,7,8,9,12]
const facts=factors.flatMap(a=>factors.map(b=>({a,b,key:Math.min(a,b)*100+Math.max(a,b)})))

export class MathsRound{
  question:Question
  streak=0
  mistakes=0
  private recent:number[]=[]
  constructor(private pupil:Pupil,private random:()=>number=Math.random){
    this.question=this.next()
  }
  get done(){return this.streak===mathsGoal[this.pupil]}
  private next():Question{
    // A reversed multiplication or its inverse division counts as the same fact.
    // Draw from the remaining pool even when a deterministic random source repeats.
    const choices=facts.filter(f=>!this.recent.includes(f.key))
    const {a,b,key}=choices[Math.min(choices.length-1,Math.floor(this.random()*choices.length))]
    this.recent.push(key)
    if(this.recent.length>4)this.recent.shift()
    // Eloise gets one of each operation in each pair, then a surprise fifth.
    // After a miss, streak is zero so the new sequence starts independently.
    const divide=this.pupil==='Eloise'&&(this.streak%2?this.question.op==='×':this.random()<.5)
    return divide?{left:a*b,right:b,op:'÷',answer:a}:{left:a,right:b,op:'×',answer:a*b}
  }
  answer(n:number){
    if(this.done)return false
    const correct=n===this.question.answer
    if(correct)this.streak++
    else{this.mistakes++;this.streak=0}
    if(!this.done)this.question=this.next()
    return correct
  }
}

export type MathsTime={ms:number;date:number}
type History={known:MathsTime[];pending:MathsTime[]}
const history:Record<Pupil,History>={Clara:{known:[],pending:[]},Eloise:{known:[],pending:[]}}
// The original boards timed five answers. Keep those records intact and
// compare new runs only with others of the same length.
const key=(pupil:Pupil,goal:number=mathsGoal[pupil])=>'street.maths.1.'+pupil+(goal===5?'':'.'+goal)
const valid=(n:number)=>Number.isSafeInteger(n)&&n>0
const fastest=(a:MathsTime,b:MathsTime)=>a.ms-b.ms||a.date-b.date
function parseTimes(raw:string|null):MathsTime[]{
  const rows=JSON.parse(raw??'[]')
  return Array.isArray(rows)?rows.filter(r=>valid(r?.ms)&&valid(r.date)&&r.date<=8.64e15):[]
}
export function archivedTimes(pupil:Pupil):MathsTime[]{
  if(mathsGoal[pupil]===5)return []
  try{return parseTimes(localStorage.getItem(key(pupil,5))).sort(fastest)}
  catch{return []}
}

// Read again before a write to include results from other tabs. Keep attempts
// in memory when storage is unavailable, and retry them with the next finish.
function read(pupil:Pupil){
  const state=history[pupil]
  let readable=false
  try{
    const raw=localStorage.getItem(key(pupil))
    readable=true
    state.known=parseTimes(raw)
  }catch{
    if(readable)state.known=[]
  }
  const times=state.known.concat(state.pending).map(({ms,date})=>({ms,date})).sort(fastest)
  return {readable,times}
}
export function timesFor(pupil:Pupil):MathsTime[]{return read(pupil).times}

export function saveTime(pupil:Pupil,ms:number){
  if(!(ms>0&&Number.isSafeInteger(Math.round(ms))))throw new RangeError('Expected a positive time in milliseconds')
  const {readable,times}=read(pupil)
  const entry={ms:Math.max(1,Math.round(ms)),date:Date.now()}
  const previous=times[0]?.ms
  const best=previous===undefined||entry.ms<previous
  times.push(entry)
  times.sort(fastest)
  const rank=1+times.findIndex(t=>t.ms===entry.ms)
  const state=history[pupil]
  state.pending.push({...entry})
  let saved=false
  if(readable)try{
    localStorage.setItem(key(pupil),JSON.stringify(times))
    state.known.push(...state.pending)
    state.pending=[]
    saved=true
  }catch{}
  return {entry,rank,best,previous,times,saved}
}
