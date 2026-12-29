import type {Look} from '../shared/look'
import {enrolment} from './maths-profile'
import type {Pupil} from './maths-round'
import {mathsSound,accent} from './music'
import {trophyCabinet,refreshTrophyProfile} from './trophies'
import {itemArt,model,star,giftBox} from './reward-art'
import {dressingScene} from './dressing-scenes'
import {dressingFriend} from './dressing-friends'
import {collection,slots,byId,dress,progress,readRewards,temporaryRewards,equip,medalGoals,medalNames,medalPrizes,modes,tier,rewardDay,
  type Gift,type Award,type Rewards,type Slot} from './rewards'
import './dressing-room.css'

const el=(id:string)=>document.getElementById(id)!
const headings={ducks:'Berry Bonkers',chaos:'Chaos',apocalypse:'Sweet Apocalypse'}
const icons={ducks:'berry-buddy.svg',chaos:'crown.png',apocalypse:'choco.png'}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const stars=(n:number)=>star+n.toLocaleString('en-GB')
let runner:()=>Look
let last:Award|undefined
export function raceLook(base:Look){
  const p=enrolment()?.pupil
  return p?dress(base,readRewards(p).worn):base
}
export function refreshRewardLink(){
  refreshTrophyProfile()
  const p=enrolment()?.pupil
  const button=el('cups')
  el('cupCount').hidden=!!p
  el('rewardName').hidden=!p
  button.classList.toggle('hasGifts',!!p)
  button.ariaLabel=p?'My rewards and trophies':'My trophies'
  button.onclick=p?()=>openRewards(p):trophyCabinet
}
export function installRewards(look:()=>Look){
  runner=look
  refreshRewardLink()
  window.addEventListener('storage',e=>{
    if(e.key==='street.maths'||e.key===null){
      ;(document.getElementById('dressingRoom') as HTMLDialogElement|null)?.close()
      refreshRewardLink()
    }
  })
}
function rail(data:Rewards,owner?:Pupil){
  const {level,remaining,next,percent}=progress(data.stars)
  return '<div class="rxMeter"><span>'+(owner?owner+' · ':'')+'Level '+level+'</span><div class="rxRail"><i style="width:'+percent+'%"></i></div>'+
    '<span>'+remaining+' '+star+' to '+(next?next.name:'level '+(level+1))+'</span></div>'
}
export function quizRewards(p:Pupil){
  const data=readRewards(p)
  const button=document.createElement('button')
  button.className='rxQuiz'
  button.id='quizRewards'
  button.innerHTML='<span>'+giftBox+' My rewards</span><span>Level '+progress(data.stars).level+' · '+stars(data.stars)+' ›</span>'
  button.onclick=()=>openRewards(p)
  return button
}
export function showRewardResult(award?:Award){
  const button=el('rewardResult')
  last=award
  button.hidden=!award
  if(!award){button.replaceChildren();button.onclick=null;return}
  const {data,total,unlocks,pupil,before}=award
  const first=unlocks[0],newLevel=progress(data.stars).level>progress(before).level
  const text=first?'New! '+first.name+(unlocks.length>1?' +'+(unlocks.length-1):''):newLevel?'Level up!':'My rewards'
  button.innerHTML='<span class="rxPrizePic">'+(first?itemArt(first):giftBox)+'</span><div><strong>'+text+'</strong>'+
    rail(data,pupil)+'</div><span class="rxPlus">+'+total+star+' ›</span>'
  button.classList.toggle('rxGiftWon',!!first)
  button.onclick=()=>openRewards(pupil,first,!first)
}
function goals(p:Pupil,data:Rewards){
  const award=last?.pupil===p?last:null
  const today=data.day===rewardDay()?data.today:[]
  return (award?'<div class="rxBreakdown"><h3>Last game · +'+award.total+star+'</h3>'+
    award.parts.map(([why,n])=>'<span>'+why+' <b>+'+n+'</b></span>').join('')+'</div>':'')+
    '<h3>Today’s challenge <span>'+today.length+' / 3</span></h3><p>Finish two modes for 8 extra stars. Finish all three for another 15.</p>'+
    '<div class="rxModes">'+modes.map(m=>{
      const best=data.best[m],done=tier(m,best)
      const unit=(n:number)=>m==='ducks'?n+' points':m==='chaos'?n+'s of crown time':'Wave '+n
      return '<article><h4><img alt="" src="./icons/'+icons[m]+'">'+headings[m]+(today.includes(m)?'<span>✓ Today</span>':'')+'</h4>'+
        '<p>'+(best<0?'Finish a game to earn Bronze':'Best · '+unit(best))+'</p>'+
        '<div class="rxBadges">'+medalGoals[m].map((goal,i)=>'<div class="'+(done>i?'rxEarned':'')+'">'+
          '<span class="rxMedal">'+star+'</span><b>'+medalNames[i+1]+'</b><span>'+(i===0?'Finish':unit(goal))+'</span>'+
          '<strong>'+(done>i?'✓ Earned':'+'+medalPrizes[i]+ ' ★')+'</strong></div>').join('')+'</div></article>'
    }).join('')+'</div>'+
    '<h3>How to earn stars</h3><p>Finish a game for 12 stars. A quiz without mistakes and beating your maths time each add 4. Beat your game best for 5 more. Each medal pays once.</p>'+
    '<p>Your stars stay yours. Hats, clothes, shoes and wings appear on your runner on this device. Friends and places live in the dressing room.</p>'
}
function celebrate(target:HTMLElement){
  if(reduced.matches)return
  const colors=['#ffec62','#ff5195','#69ffe7','#b492ff','#fff']
  for(let i=0;i<28;i++){
    const dot=document.createElement('i')
    dot.className='rxConfetti'
    dot.style.left=(i*47%100)+'%'
    dot.style.background=colors[i%colors.length]
    dot.style.animationDelay=(i%8)*.066+'s'
    dot.onanimationend=()=>dot.remove()
    target.append(dot)
  }
}
function openRewards(p:Pupil,first?:Gift,showGoals=false){
  if(enrolment()?.pupil!==p||document.getElementById('dressingRoom'))return
  let data=readRewards(p)
  const base=runner()
  const box=document.createElement('dialog')
  box.id='dressingRoom'
  box.ariaLabel=p+'’s rewards'
  box.innerHTML='<header><h2>'+p+'’s rewards</h2><span>'+stars(data.stars)+'</span><button type="button" class="round" aria-label="Close rewards">×</button></header>'+
    rail(data)+'<nav><button id="rxDress">Dress up</button><button id="rxGoals">Star goals</button><button id="rxCups"><svg><use href="#cup"/></svg> Trophies</button></nav>'+
    '<section class="rxShop"><div class="rxLeft"><div class="rxStage"><div class="rxScenery"></div><div class="rxPodium"></div>'+
      '<button class="rxModel" aria-label="Make your runner jump"></button><button class="rxFriend"></button>'+
      '<button class="rxTurn" aria-label="Turn around"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M7 4 2 9l5 5M2 9h13a6 6 0 0 1 0 12H9"/></svg></button><span class="rxFlag"></span></div>'+
      '<div class="rxInfo"><div aria-live="polite"></div><button class="rxWear"></button></div></div>'+
    '<div class="rxShelf"><div class="rxFilter"><strong></strong><select aria-label="Show rewards"><option value="">All gifts</option><option value="mine">My gifts</option>'+
      (last?.pupil===p&&last.unlocks.length?'<option value="new">New gifts</option>':'')+
      Object.entries(slots).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select></div>'+
      '<div class="rxItems" tabindex="0" aria-label="Gift collection"></div></div></section>'+
    '<section class="rxGoals" tabindex="0" hidden>'+goals(p,data)+'</section><small class="rxSave"></small>'
  document.body.append(box)
  const get=(selector:string)=>box.querySelector<HTMLElement>(selector)!
  const shop=get('.rxShop'),targets=get('.rxGoals'),shelf=get('.rxItems'),stage=get('.rxStage')
  const filter=get('select') as HTMLSelectElement
  const wear=get('.rxWear') as HTMLButtonElement
  const worn=(item:Gift)=>data.worn[item.slot]===item.id
  let item=first??collection.find(g=>worn(g))??collection.find(g=>g.slot==='suit')!
  let back=false,preview=!!first,wasRemoved=false
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting){
      const tile=entry.target as HTMLElement
      const gift=byId(tile.dataset.gift)!
      tile.querySelector('.rxArt')!.innerHTML=itemArt(gift)
      observer.unobserve(tile)
    }
  },{root:shelf,rootMargin:'90px'})
  function switchTab(medals:boolean){
    shop.hidden=medals;targets.hidden=!medals
    get('#rxDress').setAttribute('aria-pressed',String(!medals))
    get('#rxGoals').setAttribute('aria-pressed',String(medals))
  }
  function dance(node:HTMLElement){
    mathsSound(4)
    if(!reduced.matches)node.animate([{translate:'0 0'},{translate:'0 -14%',rotate:'-9deg'},{translate:'0 0',rotate:'6deg'},{translate:'0 0'}],{duration:420})
  }
  function draw(){
    const locked=item.stars>data.stars
    const selected=preview?{...data.worn,[item.slot]:item.id}:data.worn
    const friend=byId(selected.friend),place=selected.scene??'park'
    if(get('.rxScenery').dataset.id!==place){
      get('.rxScenery').innerHTML=dressingScene(place);get('.rxScenery').dataset.id=place
    }
    get('.rxModel').replaceChildren(model(dress(base,selected),back))
    get('.rxFriend').hidden=!friend
    get('.rxFriend').innerHTML=friend?dressingFriend(friend.id):''
    get('.rxFriend').ariaLabel='Play with '+(friend?.name??'your friend')
    get('.rxFlag').textContent=preview?(locked?'Sneak peek':first===item?'New gift!':'Trying on'):back?'Back view':'My look'
    const action=item.slot==='scene'?'Use scene':item.slot==='friend'?'Bring along':'Wear it'
    const message=wasRemoved?'Taken off':preview||worn(item)?item.name:'Mix & match'
    const detail=wasRemoved?'Your look is saved.':preview||worn(item)?item.story:'Tap any gift to try it on.'
    get('.rxInfo div').innerHTML='<h3>'+message+'</h3><p>'+detail+'</p>'
    wear.disabled=locked
    wear.hidden=!wasRemoved&&!preview&&!worn(item)
    wear.textContent=locked?(item.stars-data.stars)+' ★ to go':worn(item)?'Remove':action
    get('.rxSave').textContent=temporaryRewards(p)?'Storage unavailable · This visit only':'Saved on this device · Stars are never spent'
    for(const tile of shelf.querySelectorAll('button')){
      const g=byId(tile.dataset.gift)!
      tile.setAttribute('aria-pressed',String(g===item&&(preview||worn(g))))
      tile.classList.toggle('rxWorn',worn(g))
      tile.querySelector('.rxTick')!.textContent=worn(g)?'✓':''
    }
  }
  function browse(){
    const owned=collection.filter(g=>g.stars<=data.stars)
    get('.rxFilter strong').textContent=owned.length+' / '+collection.length+' gifts'
    const fresh=last?.pupil===p?last.unlocks:[]
    const items=filter.value==='new'?fresh:filter.value==='mine'?owned:filter.value?collection.filter(g=>g.slot===filter.value):collection
    observer.disconnect()
    shelf.replaceChildren(...items.map(g=>{
      const tile=document.createElement('button')
      const locked=g.stars>data.stars
      tile.dataset.gift=g.id
      tile.className='rxTile'+(locked?' rxLocked':'')
      tile.innerHTML='<span class="rxArt"></span><span class="rxTick"></span><span>'+g.name+'</span>'+
        (locked?'<small>'+stars(g.stars)+'</small>':fresh.includes(g)?'<small>New!</small>':'')
      tile.onclick=()=>{
        item=g;preview=!worn(g);wasRemoved=false;back=false
        draw();mathsSound(1)
      }
      observer.observe(tile)
      return tile
    }))
    shelf.scrollTop=0
    draw()
  }
  wear.onclick=()=>{
    if(enrolment()?.pupil!==p){box.close();return}
    wasRemoved=worn(item)
    data=equip(p,item,wasRemoved)
    preview=false;back=false
    draw();dance(get('.rxModel'))
    if(!wasRemoved)celebrate(stage)
  }
  filter.onchange=browse
  get('.rxTurn').onclick=()=>{back=!back;draw()}
  get('.rxModel').onclick=()=>dance(get('.rxModel'))
  get('.rxFriend').onclick=()=>dance(get('.rxFriend'))
  get('header button').onclick=()=>box.close()
  get('#rxDress').onclick=()=>switchTab(false)
  get('#rxGoals').onclick=()=>switchTab(true)
  get('#rxCups').onclick=trophyCabinet
  box.onclose=()=>{observer.disconnect();box.remove()}
  box.showModal()
  if(first&&last&&last.unlocks.length>1)filter.value='new'
  browse();switchTab(showGoals)
  if(first){
    shelf.querySelector('[data-gift="'+first.id+'"]')?.scrollIntoView({block:'nearest'})
    celebrate(stage);accent('victory')
  }
}
