import {names,dashDuration,dashDelay,type Power,type Player,type Frame,type Happening} from '../shared/play'
import {seatColors} from '../shared/look'
import type {Point} from '../shared/types'
import type {teamLesson} from './team-lesson'
import {guestImage} from './portrait'
import {art,powerIcon,powerName} from './mayhem-art'
import {coach} from './commentary'
import {drawPower} from './effects'
import {drawStrip} from './surprise-strip'
import {drawSurvival} from './survival'
import {events} from './modes'

type Stage=Parameters<typeof teamLesson>[0]
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const tau=2*Math.PI
const life:Record<Power,number>={chicken:5,bubble:3,banana:6,toot:2.5,giant:6,clones:7,vacuum:7}
const powers=Object.keys(life) as Power[]
const advice:Record<Power,[string,string]>={
  chicken:['Slow your rivals!','Use Bubble on a chicken or see what happens if the chicken grows!'],
  bubble:['Float a rival!','Dash into their bubble to steal the crown!'],
  banana:['Peels away!','Run to leave a trail. Try Toot before it fades!'],
  toot:['Pffffft!','Your speed blast scares sweets. Add Banana!'],
  giant:['Stomp sweets!','Try Clones while you’re huge!'],
  clones:['Distract sweets!','Three helpers! Try Giant before they go.'],
  vacuum:['Royal Vacuum!','Reel in snacks and a nearby loose crown.']
}
const success=[
  ['Bubble burglary!','You can Dash into a bubble to steal the crown!'],
  ['Crown delivered!','Vacuum pulls in snacks and a loose crown.'],
  ['Clean street!','One Dash clears that rival’s whole trail.'],
  ['Flying chicken!','Use powers while the last one is still going!']
]
const wrap=(n:number)=>(n%4+4)%4
const icon=(s:string)=>{const i=new Image();i.src='./icons/'+s+'.png';return i}

export function playground(ui:Stage){
  const {dialog,c,title,hint,dash,goal,steps,token,runners,spot}=ui
  const get=<T extends HTMLElement=HTMLElement>(query:string)=>dialog.querySelector<T>(query)!
  dialog.classList.add('partyLesson')
  get('#lessonTitle').textContent='Chaos playground'
  const skip=get('.lessonSkip'),power=get<HTMLButtonElement>('.lessonGiant')
  const dashKey=get('.lessonDash small'),dashLabel=dashKey.textContent!
  power.insertAdjacentHTML('beforeend','<b></b><img class="queued" alt="">')
  const first=get<HTMLImageElement>('.lessonGiant img'),second=get<HTMLImageElement>('.queued')
  const count=get('.lessonGiant b'),label=get('.lessonGiant span')
  const rival=()=>names[1-ui.seat]
  const crown=icon('crown'),sweet=icon('choco'),apple=icon('apple'),hen=guestImage('chicken')
  const chips=[powerIcon('bubble'),powerIcon('vacuum'),art('peel').toDataURL(),powerIcon('chicken')]
  const pack:Power[]=[]
  const left={...life}
  const eventList=Object.keys(events) as Happening[]
  get('footer').insertAdjacentHTML('beforeend',`
    <div class="mixPanel" hidden>
      <div class="mixRow">${powers.map(k=>`<button data-power="${k}" aria-label="Save ${powerName(k)}">
        <img alt="" src="${powerIcon(k)}">${powerName(k)}</button>`).join('')}</div>
      <div class="mixTools"><button data-reset>Start fresh</button><button data-surprise>Surprises!</button></div>
    </div>`)
  get('.lessonCoach').insertAdjacentHTML('afterbegin',`
    <div class="previewStrip" hidden>
      <button aria-label="Previous surprise">‹</button><canvas width="256" height="116"></canvas><button aria-label="Next surprise">›</button>
    </div>`)
  const panel=get('.mixPanel'),preview=get('.previewStrip'),surprises=get('[data-surprise]')
  const strip=get<HTMLCanvasElement>('.previewStrip canvas').getContext('2d')!
  strip.scale(2,2)
  let step=0,sandbox=false,eventIndex=-1,clock=0,at=0,end=0,dir=0,target=0,other=0,win=0
  let burst=0,rest=0,reel=0,held=false,blast=false,slip=0,feedback='',tip='',foe=0,smash=0
  let trail:number[]=[],helpers:number[]=[]
  let weather=0,land=0,zoom=0,mega=0,popped=0,hp=2
  const vegetables=icon('broccoli')
  const surprise=()=>eventList[eventIndex] as Happening|undefined
  const done=()=>!sandbox&&step===4
  const delta=(n:number,from=at)=>wrap(n-from+2)-2
  const collecting=()=>!sandbox&&!win&&(
    step===0&&!pack.length&&!left.bubble?'bubble':
    step===1&&!pack.length&&!reel?'vacuum':
    step===3&&pack.length<2&&!left.chicken?(pack.length?'bubble':'chicken'):undefined)
  const message=(text:string,detail:string)=>{feedback=text;tip=detail;show()}

  function show(){
    const k=pack[0],next=pack[1],finish=done(),item=collecting()
    const aim=!!left.bubble&&step===0
    const peel=step===2
    skip.textContent=sandbox?'Challenges':'Free play'
    panel.hidden=!sandbox;preview.hidden=eventIndex<0
    surprises.textContent=preview.hidden?'Surprises!':'Hide preview'
    steps.hidden=sandbox
    if(!sandbox){
      steps.innerHTML=chips.map((src,i)=>'<span class="'+(i<step||i===step&&win?'done':i===step?'current':'')+'"><img alt="" src="'+src+'"></span>').join('')
      steps.ariaLabel=finish?'Finished':'Challenge '+(step+1)+' of 4'
    }
    get('.lessonPick').hidden=sandbox||finish
    get('.lessonEnd').hidden=!finish
    dash.hidden=finish||!!win
    power.hidden=finish||!sandbox&&(!k||!!win)
    power.disabled=!k||!sandbox&&step===3&&!left.chicken&&pack.length===1
    first.hidden=!k
    if(k)first.src=powerIcon(k)
    second.hidden=count.hidden=!next
    if(next){second.src=powerIcon(next);count.textContent=String(pack.length)}
    label.textContent=k?powerName(k):'Power'
    get('.lessonGiant small').textContent=!k?'Pick one':power.disabled?'Saved':dashLabel==='Space'?'Press E':'Tap to use'
    power.ariaLabel=k?'Use '+powerName(k)+(next?'. Next, '+powerName(next):''):'Save a power'
    goal.hidden=sandbox||finish||!!win||!item&&!aim&&!peel
    if(!goal.hidden){
      target=aim?other:peel?trail[0]:step===3&&pack.length?1.48:.69
      goal.classList.toggle('painted',aim)
      token.src=item?powerIcon(item):chips[2]
      goal.ariaLabel=item?'Collect '+powerName(item):peel?'Aim at the peels':'Aim at '+rival()
    }
    const [heading,detail]=finish?['Chaos champion!','Tap Free play to mix all seven powers and try surprises.']:
      sandbox?eventIndex>=0?events[eventList[eventIndex]]:
      k?['Use '+powerName(k)+(next?' → '+powerName(next):'!'),(feedback?feedback+' ':'')+'Use the button above Dash. First saved, first used!']:
      feedback?[feedback,tip]:['Mix your own powers!','Pick two below. Use them in order above Dash. Try Banana + Toot!']:
      win?success[step]:feedback?[feedback,tip]:
      item==='bubble'&&step===3?['Keep Chicken saved!','Tap Bubble to save a second power.']:
      item?['Collect '+powerName(item)+'!','Tap it on the street to save it above Dash.']:
      aim?['Dash into the bubble!','Tap '+rival()+' to aim. Dash to steal the crown!']:
      peel?['Dash through the peels!','Tap the nearest peel to aim. Then tap Dash!']:
      step===0?['Bubble '+rival()+'!','Use Bubble above Dash to float your rival.']:
      reel?['Whooooosh!','Here it comes!']:
      step===1?['Reel in the crown!','Use Vacuum above Dash while the crown is loose.']:
      left.chicken?['Quick! Bubble the chicken!','Use Bubble before '+rival()+' changes back!']:
      ['Chicken first!','Use Chicken above Dash. Bubble is next!']
    title.textContent=heading;hint.textContent=detail
    if(finish)get('.lessonEnd .ice').focus()
    buttons()
  }

  function begin(n:number,free=false){
    step=n;sandbox=free;eventIndex=-1
    clock=at=end=dir=win=burst=rest=reel=slip=smash=mega=zoom=popped=0
    feedback=tip='';held=step===4;blast=false;foe=-.68
    pack.length=0;helpers=[]
    trail=step===2?[.71,1.13,1.58]:[]
    other=sandbox?.92:step===3?2.25:1.58
    for(const k of powers)left[k]=0
    show();coach(sandbox?-1:17+step)
  }
  function complete(){
    win=1.95;end=at;burst=rest=0
    show()
  }
  function buttons(){
    if(dash.hidden)return
    const locked=!sandbox&&step!==2&&!left.bubble
    dash.disabled=locked||!!win||rest>0||!dir
    const note=locked?'Wait':rest>0?Math.ceil(rest)+'s':!dir?'Aim first':left.bubble?'Steal!':dashLabel
    if(dashKey.textContent!==note)dashKey.textContent=note
    dash.style.setProperty('--fill',Math.round(100*(burst?burst/dashDuration:1-rest/dashDelay))+'%')
  }
  function head(n:number){
    if(done()||win||reel||slip)return
    end=at+delta(n)
    if(end!==at)dir=Math.sign(end-at)
    if(!sandbox&&feedback){feedback=tip='';show()}
    buttons()
  }
  function steer(dx:number,dy:number){
    const p=spot(at),score=(q:Point)=>((q.x-p.x)*dx+(q.y-p.y)*dy)/(Math.hypot(q.x-p.x,q.y-p.y)||1)
    head(at+(score(spot(at+.14))>score(spot(at-.14))?1:-1))
  }
  function sprint(){
    if(dash.hidden||dash.disabled)return
    burst=dashDuration;rest=dashDelay;end=at+dir*1.95
    buttons()
  }
  function use(){
    if(power.disabled||power.hidden)return
    eventIndex=-1
    const k=pack.shift()!
    left[k]=life[k];feedback=tip=''
    if(k==='vacuum'){reel=.72;held=false;end=at}
    if(k==='clones')helpers=[at,at,at]
    if(k==='banana')trail=[at]
    if(k==='toot'){if(!dir)dir=1;end=at+dir*1.88;foe+=Math.sign(delta(foe)||1)*.65}
    if(!sandbox){
      if(step===3&&k==='bubble')complete()
      else show()
      return
    }
    if(k==='bubble'&&held)held=false
    if((k==='banana'||k==='toot')&&left.banana&&left.toot){
      blast=true;trail=[at,at,at]
      message('Peel blast!','Banana + Toot fires a trail down the street!')
    }else if((k==='clones'||k==='giant')&&left.clones&&left.giant)
      message('Giant bodyguards!','Your three enormous copies distract the sweets!')
    else if((k==='chicken'||k==='bubble')&&left.chicken&&left.bubble)
      message('Flying chicken!','Now try a Dash to grab the crown!')
    else message(...advice[k])
  }
  for(const button of panel.querySelectorAll<HTMLButtonElement>('[data-power]')){
    button.onclick=()=>{
      eventIndex=-1
      pack.push(button.dataset.power as Power)
      feedback=tip='';show()
    }
  }
  get('[data-reset]').onclick=()=>begin(0,true)
  function previewEvent(index:number){
    eventIndex=index;weather=zoom=slip=0;land=at+.73;rest=burst=0;hp=2
    show()
  }
  surprises.onclick=()=>previewEvent(eventIndex<0?0:-1)
  get('.previewStrip button').onclick=()=>previewEvent((eventIndex+eventList.length-1)%eventList.length)
  get('.previewStrip button:last-child').onclick=()=>previewEvent((eventIndex+1)%eventList.length)

  function retry(text:string,detail:string){
    burst=rest=0;end=at
    if(step===0)pack.push('bubble')
    if(step===3)pack.unshift('chicken')
    message(text,detail)
  }
  function travel(dt:number){
    clock+=dt
    if(done())return
    if(win){
      win-=dt
      if(win<=0)begin(step+1)
      return
    }
    const event=surprise()
    weather+=dt
    if(weather>=2.8){weather=0;if(event==='rain')land=at}
    const tick=(v:number)=>Math.max(0,v-dt)
    const released=left.bubble>0,clucking=left.chicken>0
    for(const k of powers)left[k]=tick(left[k])
    if(!sandbox&&step===0&&released&&!left.bubble){
      retry('Bubble popped!','Try Bubble again. Tap '+rival()+' then Dash!')
      return
    }
    if(!sandbox&&step===3&&clucking&&!left.chicken){
      retry('Back to normal!','Try Chicken again, then use Bubble within 5s!')
      return
    }
    if(reel){
      reel=tick(reel)
      if(!reel){
        held=true
        if(!sandbox){complete();return}
      }
    }
    burst=tick(burst);rest=tick(rest);slip=tick(slip);smash=tick(smash)
    zoom=tick(zoom);mega=tick(mega);popped=tick(popped)
    const speed=event==='jelly'?1+.65*Math.sin(weather*9):event==='rush'?1.75:
      event==='custard'&&Math.abs(delta(land))<.45?.28:zoom?1.5:1
    const pace=.79*(burst?2.25:left.toot?1.7:speed)
    if(!slip)at+=Math.sign(end-at)*Math.min(Math.abs(end-at),pace*dt)
    buttons()
    if(!sandbox){
      const item=collecting()
      if(item&&Math.abs(delta(target))<.1){
        at=end=at+delta(target)
        pack.push(item);feedback=tip='';show()
      }else if(step===2&&trail.some(n=>Math.abs(delta(n))<.115)){
        if(burst){trail=[];complete()}
        else{
          at=end=trail[0]-.15
          message('Nearly!','Tap Dash to sweep the whole trail in one go!')
        }
      }
    }else{
      if(left.chicken&&left.chicken<=3&&left.chicken>3-dt&&!left.bubble&&!mega){
        mega=left.chicken
        message('Mega chicken!','Your rival used Giant while she was a chicken!')
      }
      if(!left.banana)trail=[]
      else if(blast){
        trail.forEach((n,i)=>{trail[i]=n+(dir||1)*dt*(1+i*.55)})
        if(!left.toot)blast=false
      }else if(!trail.length||Math.abs(delta(trail[trail.length-1]))>.27)
        trail=[...trail.slice(-2),at]
      if(left.clones)helpers=helpers.map((n,i)=>n+dt*[.42,-.77,.91][i])
      if(!smash){
        const chase=left.clones?helpers[0]:at
        if(event!=='disco'||weather%.7<.35)
          foe+=dt*Math.sign(delta(chase,foe))*(left.toot||event==='swap'?-.47:.21)
        if(Math.abs(delta(foe))<.16&&(burst||left.giant||event==='tiny'||event==='swap')||
           (event==='peas'||event==='rebellion')&&Math.abs(delta(weather*1.4,foe))<.18)
          smash=.9
        else if(Math.abs(delta(foe))<.08)foe=at-1.5
      }else if(smash<=dt)foe=at-1.25
      if(event==='rain'&&weather>1.64&&weather<1.64+dt&&Math.abs(delta(land))<.26&&!burst)slip=.45
      if((event==='duck'||event==='pudding')&&Math.abs(delta(-weather*1.4))<.12&&!burst)slip=.28
      if(event==='frenzy'&&Math.abs(delta(land))<.13){zoom=2;land+=1}
      if(event==='boss'&&hp&&burst&&Math.abs(delta(land))<.19){
        hp--;popped=.72;end=at;burst=0
        hint.textContent=hp?'One more Dash when it recharges!':'Boss down! Try another surprise.'
      }
      if((event==='mirage'||event==='shrink')&&!held&&Math.abs(delta(land))<.16)held=true
    }
    if(left.bubble&&burst&&Math.abs(delta(other))<.17){
      held=true;left.bubble=0;popped=.75
      if(!sandbox)complete()
      else message('Bubble burglary!','You popped the bubble and stole the crown!')
    }
  }

  function draw(){
    ui.street()
    const {size:s,seat}=ui
    const t=reduced.matches?0:clock
    const event=surprise(),p=spot(at),q=spot(other)
    const stamp=(img:HTMLCanvasElement|HTMLImageElement,a:Point,size:number,lift=.4)=>{
      if(img instanceof HTMLImageElement&&!img.naturalWidth)return
      c.drawImage(img,a.x-size*.5,a.y-size*(.5+lift),size,size)
    }
    const paint=(img:HTMLCanvasElement|HTMLImageElement,n:number,r=1)=>stamp(img,spot(n),s*r)
    const face=(img:HTMLCanvasElement,a:Point,r:number,who:number,hover=0)=>{
      c.fillStyle='#34235e70';c.beginPath();c.ellipse(a.x,a.y,r*.42,r*.17,0,0,tau);c.fill()
      c.lineWidth=3;c.strokeStyle=seatColors[who];c.stroke()
      stamp(img,a,r,.42+hover)
    }
    if(event){
      drawStrip(strip,event,t)
      if(event==='boss'&&hp){
        const boss={...spot(land),kind:'count' as const,max:2,hp,blink:!!popped}
        drawSurvival(c,{time:t,players:[p as Player],bosses:[boss]} as Frame,v=>v,s/14)
      }else if(event==='rain'){
        const g=spot(land)
        if(weather<1.64){
          stamp(art('target'),g,s*.87,0)
          stamp(art('bar'),g,s*.77,.3+Math.max(0,1.64-weather)*1.6)
        }else stamp(art('splat'),g,s*.96,0)
      }else if(event==='custard'){
        for(let j=-1;j<=1;j++)stamp(art('custard'),spot(land+j*.3),s*.9,0)
      }else if(event==='duck'||event==='pudding')paint(art(event),-weather*1.4,1.24)
      else if(event==='peas'||event==='rebellion')paint(event==='peas'?art('pea'):vegetables,weather*1.4,.91)
      else if(event==='frenzy')paint(apple,land,.75)
      else if(event==='mirage'||event==='shrink'){
        if(!held)paint(crown,land,event==='shrink'?1.13:.8)
        if(event==='mirage'&&!held)for(const i of [-1,1])paint(art('decoy'),land+i,.8)
      }
    }
    if(!goal.hidden){
      const b=spot(target)
      goal.style.left=b.x+'px';goal.style.top=b.y+'px'
      c.save();c.strokeStyle='#7536bb';c.lineWidth=5;c.lineCap='round';c.setLineDash([2,12])
      c.lineDashOffset=-22*t;c.beginPath()
      for(let i=0;i<=44;i++){const r=spot(at+delta(target)*i/44);c.lineTo(r.x,r.y)}
      c.stroke();c.restore()
    }
    trail.forEach((n,i)=>{if(i||sandbox)stamp(art('peel'),spot(n),s*.76,.24)})
    if(sandbox){
      if(left.clones){
        c.save();c.globalAlpha=.79
        helpers.forEach(n=>paint(runners[seat],n,left.giant?1.25:.79))
        c.restore()
      }
      if(!smash)paint(sweet,foe,.72)
      else stamp(art('splat'),spot(foe),s,.15)
    }
    if(reel||!sandbox&&step===1&&!held){
      const d=reel?reel/.72:1
      paint(crown,at+delta(other)*d,.81)
      paint(apple,at-.65*d,.53)
    }else if(!done()&&event!=='boss'&&(sandbox||step===0||step===3)){
      const r=s*(mega?1.42:1)
      const hover=left.bubble?.27+.05*Math.sin(7*t):0
      face(left.chicken?hen:runners[1-seat],q,r,1-seat,hover)
      if(left.bubble){
        c.save();c.translate(q.x,q.y-r*(.41+hover))
        c.fillStyle='#54cffe45';c.strokeStyle='#1862bd';c.lineWidth=5
        c.beginPath();c.arc(0,0,r*.61,0,tau);c.fill();c.stroke()
        c.strokeStyle='#94faff';c.lineWidth=3;c.stroke()
        c.strokeStyle='#fff';c.beginPath();c.arc(0,0,r*.53,3.8,4.7);c.stroke()
        c.restore()
      }
      if(!held&&step===0&&event!=='mirage'&&event!=='shrink')
        stamp(crown,q,r*.56,1.48+hover*1.7)
    }
    const r=s*(left.giant||event==='tiny'?1.42:event==='shrink'?.68:1)
    const bob=.05*Math.sin(t*(at===end?4:17))
    c.save()
    if(slip&&!reduced.matches){c.translate(p.x,p.y);c.rotate(slip*12);c.translate(-p.x,-p.y)}
    face(runners[seat],p,r,seat,bob)
    c.restore()
    if(burst)drawPower(c,{x:p.x,y:p.y-r*.45},r*.55,{burst} as Player,t)
    if(held)stamp(crown,p,r*.58,1.47+bob)
    c.font='16px "Lilita One",sans-serif';c.textAlign='center';c.textBaseline='middle'
    c.lineWidth=4;c.strokeStyle='#362157';c.fillStyle='#fff'
    c.strokeText('You',p.x,p.y+16);c.fillText('You',p.x,p.y+16)
    if(win||done()||popped){
      for(let i=0;i<19;i++){
        const a=i*tau/19+t*.7,radius=s*(.91+.23*Math.sin(i*5+t*6))
        c.fillStyle=['#fff','#ff549b','#ffe448','#24edf2'][i%4]
        c.fillRect(p.x+radius*Math.cos(a),p.y+radius*Math.sin(a)-s*.4,5,7)
      }
    }
  }
  return {show,head,steer,sprint,use,start:()=>begin(0),free:()=>begin(0,!sandbox),
    tick(dt:number){travel(dt);draw()},get finished(){return done()},get goal(){return target}}
}
