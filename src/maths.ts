import {MathsRound,mathsGoal,saveTime,timesFor,archivedTimes,type MathsTime,type Pupil} from './maths-round'
import {accent,mathsSound,stopEffects} from './music'
import {enrolment,newProfile,saveProfile,unlock} from './maths-profile'
import {earnPass,passFor,clearPass,onGameFinish} from './maths-pass'
import {quizRewards,refreshRewardLink} from './dressing-room'
import './maths.css'

const el=(id:string)=>document.getElementById(id)!
const dialog=el('maths') as HTMLDialogElement
const page=el('mathsPage'),clock=el('mathsTimer'),settings=el('mathsSettings')
const img=(file:string)=>'<img alt="" draggable="false" src="./icons/'+file+'">'
const portrait=(p:Pupil)=>img(p==='Clara'?'curl.png':'bob.png')
const berries=['berry-buddy','berry-blue','berry-rasp','berry-black','golden-berry']
// The podium variant of the golden berry hides its five-point race badge.
const fruit=(i:number)=>img(berries[i]+'.svg'+(i===4?'#podium':''))
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const fmt=(ms:number)=>(ms/1000).toFixed(2)+'s'
const profile=()=>enrolment()?.pupil
let launch:(()=>void)|undefined,timer=0,solving:Pupil|undefined
let keyPress:((key:string)=>void)|undefined

export function showMathsSettings(home:boolean){
  settings.hidden=!home
  const pupil=profile()
  settings.querySelector('small')!.textContent=pupil?pupil+(passFor(pupil)?' · Game unlocked':' · '+mathsGoal[pupil]+' in a row'):'Off · Set up this device'
}

function saved(p?:Pupil){
  if(!p||!passFor(p))clearPass()
  refreshRewardLink()
  showMathsSettings(true)
  show('saved','Maths before play',p?
    '<div class="mathsHero">'+fruit(0)+portrait(p)+fruit(4)+'</div><h3>Ready for '+p+'!</h3>'+
    '<p>'+mathsGoal[p]+' right in a row unlocks one game. Your pass lasts until you finish it.</p>':
    '<h3>Maths is off</h3><p>Personal times are still saved here.</p>')
  page.insertAdjacentHTML('beforeend','<button id="mathsDone" class="mathsPrimary">Done</button>')
  el('mathsDone').onclick=close
}
function pinPad(title:string,info:string,accept:(pin:string)=>Promise<void|string>){
  show('pin','Parent settings','<div class="mathsPlay"><div class="mathsChallenge"><h3>'+title+'</h3>'+
    '<p>'+info+'</p><output id="mathsPin"></output><span role="status" id="pinMessage"></span></div>'+keypad()+'</div>')
  const display=el('mathsPin'),message=el('pinMessage'),check=el('mathsCheck') as HTMLButtonElement
  check.ariaLabel='Confirm PIN'
  let digits='',busy=false
  function update(){
    display.textContent='●'.repeat(digits.length)+'○'.repeat(4-digits.length)
    display.ariaLabel=digits.length+' digits entered'
    check.disabled=busy||digits.length!==4
  }
  async function tap(key:string){
    if(busy)return
    if(key==='Backspace')digits=digits.slice(0,-1)
    else if(key==='Enter'){
      if(digits.length!==4)return
      busy=true;update();message.textContent='One moment…'
      try{
        const error=await accept(digits)
        if(error)message.textContent=error
      }catch{message.textContent='Couldn’t save settings. Check storage and try again.'}
      busy=false;digits=''
    }else if(digits.length<4){digits+=key;message.textContent=''}
    update()
  }
  update();keyPress=tap
  for(const b of page.querySelectorAll<HTMLButtonElement>('[data-key]'))b.onclick=()=>void tap(b.dataset.key!)
  page.querySelector<HTMLButtonElement>('[data-key]')!.focus({preventScroll:true})
}
function setPin(pupil:Pupil){
  pinPad('Create a PIN','Choose 4 digits to protect maths settings. Keep this PIN private.',async first=>{
    pinPad('Confirm your PIN','Enter the same 4 digits again.',async second=>{
      if(first!==second)return 'Those didn’t match. Confirm your PIN again.'
      const screen=el('mathsPin')
      const record=await newProfile(pupil,second)
      if(!dialog.open||!screen.isConnected)return
      saveProfile(record);saved(pupil)
    })
  })
}
function choosePupil(known?:NonNullable<ReturnType<typeof enrolment>>){
  const card=(p:Pupil)=>'<button data-pupil="'+p+'" aria-pressed="'+(p===known?.pupil)+'">'+
    portrait(p)+'<span><b>'+p+' · '+mathsGoal[p]+' in a row</b><small>'+rules(p)+'</small></span>'+
    '<svg><use href="#'+(p===known?.pupil?'check':'arrow')+'"/></svg></button>'
  show('settings','Maths before play','<h3>Who plays here?</h3>'+
    '<p>One quiz per finished game. Times stay on this device.</p>'+
    card('Clara')+card('Eloise')+'<p>Tables 3 to 9 and 12</p>'+
    (known?'<button class="berryRecord" id="changeMathsPin">Change parent PIN</button>'+
      '<button id="mathsDisable">Turn off maths</button>':'<small>Next, set a parent PIN on this device.</small>')+
    '<small role="status" id="profileError"></small>')
  for(const b of page.querySelectorAll<HTMLButtonElement>('[data-pupil]')){
    b.onclick=()=>{
      const pupil=b.dataset.pupil as Pupil
      if(!known){setPin(pupil);return}
      try{saveProfile({...known,pupil});saved(pupil)}
      catch{el('profileError').textContent='Couldn’t save on this device.'}
    }
  }
  if(known){
    el('changeMathsPin').onclick=()=>setPin(known.pupil)
    el('mathsDisable').onclick=()=>{
      try{saveProfile();saved()}
      catch{el('profileError').textContent='Couldn’t change settings.'}
    }
  }
}
settings.onclick=()=>{
  const current=enrolment()
  if(!current){choosePupil();return}
  pinPad('Parent PIN','Enter 4 digits to change maths settings.',async pin=>{
    const screen=el('mathsPin')
    const result=await unlock(current,pin)
    if(typeof result==='string')return result
    if(dialog.open&&screen.isConnected)choosePupil(result)
  })
}

function show(screen:string,heading:string,content:string){
  window.clearInterval(timer)
  keyPress=undefined
  dialog.dataset.screen=screen
  el('mathsHeading').textContent=heading
  clock.textContent=''
  page.innerHTML=content
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
  page.scrollTop=0
}
function close(){
  launch=undefined;keyPress=undefined;solving=undefined
  window.clearInterval(timer)
  if(dialog.open)dialog.close()
  page.replaceChildren()
  dialog.querySelector('.berryParty')?.remove()
  stopEffects()
}
dialog.oncancel=e=>{e.preventDefault();close()}
dialog.onclose=()=>{if(!dialog.open){launch=undefined;keyPress=undefined;window.clearInterval(timer);page.replaceChildren()}}
el('mathsBack').onclick=close
// Tapping Check disables that button for the next question, which can move
// focus outside the dialog on a tablet with a hardware keyboard attached.
window.addEventListener('keydown',e=>{
  if(!dialog.open||!keyPress||e.altKey||e.metaKey||e.ctrlKey||e.key==='Enter'&&e.target===el('mathsBack'))return
  const key=e.key
  if(/^(\d|Enter|Backspace|Delete)$/.test(key)){
    e.preventDefault()
    if(!e.repeat)keyPress(key==='Delete'?'Backspace':key)
  }
})

// The gate belongs to this installation, never the current character or
// nickname. Keep the pass through changes of plan and interrupted games.
export function cancelMaths(){if(launch)close()}
window.addEventListener('storage',e=>{
  if((e.key==='street.maths'||e.key===null)&&launch&&solving!==profile())close()
})
export function startMathsGame(){
  cancelMaths()
  return onGameFinish(profile())
}
export function beforeRace(action:()=>void){
  if(dialog.open)return
  const pupil=profile()
  if(!pupil||passFor(pupil)){action();return}
  launch=action;solving=pupil
  welcome(pupil)
}

const rules=(p:Pupil)=>p==='Clara'?'Multiplication':'Multiplication & division'
function welcome(p:Pupil){
  const best=timesFor(p)[0]
  const record=best?'Your best · '+fmt(best.ms):archivedTimes(p).length?'Past results':''
  show('welcome','Berry Maths',
    '<div class="mathsHero">'+fruit(0)+portrait(p)+fruit(4)+'</div>'+
    '<h3>Ready, '+p+'?</h3><b>'+rules(p)+'</b>'+
    '<p>Get <strong>'+mathsGoal[p]+' right in a row</strong> to play. A miss resets your berries and the clock.</p>'+
    (record?'<button class="berryRecord" id="seeMaths">'+img('crown.png')+record+' <span>All times ›</span></button>':'')+
    '<button class="mathsPrimary" id="mathsStart">Start the clock <svg><use href="#arrow"/></svg></button>')
  el('mathsStart').before(quizRewards(p))
  el('mathsStart').onclick=()=>play(p)
  el('mathsStart').focus({preventScroll:true})
  if(record)el('seeMaths').onclick=()=>history(p,()=>welcome(p),!best)
}

function keypad(){
  return '<div id="mathsPad">'+[1,2,3,4,5,6,7,8,9,'Backspace',0,'Enter'].map(key=>
    '<button data-key="'+key+'"'+(key==='Enter'?' id="mathsCheck" aria-label="Check answer"':key==='Backspace'?' aria-label="Delete last digit"':'')+'>'+
    (key==='Enter'?'<svg><use href="#check"/></svg>':key==='Backspace'?'⌫':key)+'</button>').join('')+'</div>'
}
function play(p:Pupil){
  const round=new MathsRound(p)
  const goal=mathsGoal[p]
  show('play',p+'’s sprint',
    '<div class="mathsPlay"><div class="mathsChallenge">'+
    '<div id="berryRun">'+Array.from({length:goal},(_,i)=>'<i>'+fruit(i===goal-1?4:i)+'</i>').join('')+'</div>'+
    '<div id="mathsStreak" role="status"></div>'+
    '<div class="mathsSum" aria-live="polite"><span id="mathsQuestion"></span> = <output id="mathsAnswer"></output></div>'+
    '<div id="mathsFeedback" role="status"></div></div>'+keypad()+'</div>')
  const field=el('mathsAnswer'),feedback=el('mathsFeedback'),check=el('mathsCheck') as HTMLButtonElement
  const slots=el('berryRun').children
  let digits=''
  function entry(){
    field.textContent=digits||'?'
    field.classList.toggle('empty',!digits)
    check.disabled=!digits
  }
  function progress(){
    el('mathsStreak').textContent=round.streak+' of '+goal+' in a row'
    for(let i=0;i<goal;i++)slots[i].classList.toggle('picked',i<round.streak)
  }
  function ask(){
    digits='';entry()
    const q=round.question
    el('mathsQuestion').textContent=q.left+' '+q.op+' '+q.right
    progress()
  }
  ask()
  feedback.textContent='Enter your answer and press ✓'
  let start=performance.now()
  const elapsed=()=>Math.max(10,Math.round((performance.now()-start)/10)*10)
  clock.textContent='0.00s'
  const tick=()=>{clock.textContent=fmt(elapsed())}
  timer=window.setInterval(tick,50)
  const submit=(key:string)=>{
    if(!dialog.open||round.done)return
    if(key==='Backspace')digits=digits.slice(0,-1)
    else if(key==='Enter'){
      if(!digits)return
      const q=round.question
      const correct=round.answer(Number(digits))
      mathsSound(round.streak)
      if(round.done){
        if(profile()!==p){close();return}
        const result=saveTime(p,elapsed())
        earnPass(p,result.entry.date,round.mistakes===0,result.best&&result.previous!==undefined)
        finish(p,result,round.mistakes===0)
        return
      }
      if(!correct){
        window.clearInterval(timer)
        keyPress=undefined
        clock.textContent='0.00s'
        progress()
        field.textContent=String(q.answer)
        feedback.textContent='That’s the answer. Let’s try again!'
        const pad=el('mathsPad')
        pad.hidden=true
        const retry=document.createElement('button')
        retry.id='mathsRetry';retry.className='mathsPrimary';retry.textContent='Try again'
        pad.after(retry);retry.focus({preventScroll:true})
        retry.onclick=()=>{
          retry.remove();pad.hidden=false
          ask()
          feedback.textContent='Fresh start!'
          start=performance.now();keyPress=submit
          timer=window.setInterval(tick,50)
          page.querySelector<HTMLButtonElement>('[data-key]')!.focus({preventScroll:true})
        }
        return
      }
      ask()
      feedback.textContent=round.streak===goal-1?'One to go!':['','Berry nice!','Two down!','On a roll!'][round.streak]
      if(!reduced.matches)feedback.animate([{scale:'.88'},{scale:'1.06'},{scale:'1'}],{duration:280})
      return
    }else if(digits.length<3)digits=digits==='0'?key:digits+key
    entry()
  }
  keyPress=submit
  for(const b of page.querySelectorAll<HTMLButtonElement>('[data-key]'))b.onclick=()=>submit(b.dataset.key!)
  page.querySelector<HTMLButtonElement>('[data-key]')!.focus({preventScroll:true})
}

const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
function table(times:MathsTime[],current?:MathsTime){
  let rank=1
  return '<div class="mathsTimes" tabindex="0" aria-label="Personal times, fastest first">'+times.map((t,i)=>{
    if(i&&times[i-1].ms!==t.ms)rank=i+1
    const now=current===t
    return '<div'+(now?' class="today"':'')+'><b>#'+rank+'</b><span>'+(now?'This run':date.format(t.date))+'</span><b>'+fmt(t.ms)+'</b></div>'
  }).join('')+'</div>'
}
function history(p:Pupil,back:()=>void,archive=false){
  const current=timesFor(p),older=archivedTimes(p)
  const swap=older.length&&current.length
  show('history',p+'’s times','<h3>'+(archive?'5 in a row · Archive':mathsGoal[p]+' in a row')+'</h3>'+
    table(archive?older:current)+
    (swap?'<button class="berryRecord" id="mathsArchive">'+(archive?'See current times':'See old 5-in-a-row times')+'</button>':'')+
    '<button class="mathsPrimary" id="mathsReturn">Back</button>')
  if(swap)el('mathsArchive').onclick=()=>history(p,back,!archive)
  el('mathsReturn').onclick=back
}
function finish(p:Pupil,result:ReturnType<typeof saveTime>,perfect:boolean){
  const {entry,times,best,previous,rank,saved}=result
  const delta=previous===undefined?'Your first time!':previous===entry.ms?'You matched your best!':
    best?fmt(previous-entry.ms)+' faster than before!':fmt(entry.ms-previous)+' behind your best'
  const tag=best?'New personal best!':mathsGoal[p]+' in a row!'
  const bonus=(perfect?4:0)+(best&&previous!==undefined?4:0)
  const award=mathsGoal[p]===3?[0,4,1]:[0,4,1,2]
  show('finish',p+'’s times',
    '<div class="mathsAward">'+award.map(fruit).join('')+'<h3>'+tag+'</h3></div>'+
    '<div class="mathsResult"><strong>'+fmt(entry.ms)+'</strong><b>#'+rank+' of '+times.length+'</b></div>'+
    '<p>'+delta+'<span class="rxPending">Finish your game to earn '+(12+bonus)+' or more stars!</span></p>'+table(times,entry)+
    (!saved?'<small>Storage unavailable. This time is saved for this session only.</small>':'')+
    '<button class="mathsPrimary" id="mathsContinue">Continue <svg><use href="#arrow"/></svg></button>')
  const list=page.querySelector<HTMLElement>('.mathsTimes')!,row=list.querySelector<HTMLElement>('.today')!
  list.scrollTop=row.offsetTop-(list.clientHeight-row.offsetHeight)/2
  if(best){
    accent('victory')
    if(!reduced.matches){
      const bits=document.createElement('div')
      bits.className='berryParty'
      bits.ariaHidden='true'
      dialog.append(bits)
      for(let i=0;i<55;i++){
        const bit=document.createElement('i')
        bit.style.left=((i*37)%100)+'%'
        bit.style.background=['#ffdd39','#e24297','#83ffee','#ff9c36','#fff'][i%5]
        bit.style.animationDelay=(i%11)*.085+'s'
        bit.style.animationDuration=(1.25+(i%9)*.18)+'s'
        bits.append(bit)
      }
    }
  }
  el('mathsContinue').focus({preventScroll:true})
  el('mathsContinue').onclick=()=>{
    const run=launch
    close()
    if(run&&profile()===p&&passFor(p))run()
  }
}
