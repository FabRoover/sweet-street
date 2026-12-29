import Phaser from 'phaser'
import QRCode from 'qrcode'
import {invitedRoom,roomInvite} from './invites'
import {travelHint} from './explore-cues'
import {Client,type Room} from '@colyseus/sdk'
import type {Place,Town} from '../shared/types'
import {lookup} from '../shared/places'
import {extractPostcode,lookupPostcode} from '../shared/postcode'
import {DURATION,names,shieldDuration,type Seat,type Frame,type Lobby,type Move,type Notice} from '../shared/play'
import {View} from './view'
import {berryCall} from './duck-view'
import {DEFAULT_PACE,pace} from '../shared/pace'
import {guide,hint} from './guide'
import {teamNews} from './team-news'
import {crownRace,fitScoreName} from './crown-race'
import {SoloRace} from './solo'
import {beforeRace,startMathsGame,cancelMaths,showMathsSettings} from './maths'
import {myMaps,rankings,saveMap,refreshMap,type Board,type LibraryPosition} from './extras'
import type {PinView} from './picker'
import {position} from '../shared/mercator'
import {latestBuildings} from './saved-refresh'
import {bossPoster,closeBossPoster} from './boss-show'
import {beginSound,effect,music,playNotice,raceSound,routeMusic} from './music'
import {gameMode,type GameMode} from '../shared/play'
import type {Finish} from '../shared/reel'
import {Replay} from './replay'
import {Finale} from './finale'
import {recap} from '../shared/recap'
import {TrophyRun,showTrophies,announcePrize} from './trophies'
import {antics,comment,berryEffect,dashCount,loadBerries,loadVoice,quiet,resetVoice,silence} from './commentary'
import {games,explain,roomRules,specials,chooseMode,extraMessage} from './modes'
import {stopBerryStory} from './berry-story'
import {cleanLook,defaultLook,seatColors,lookKey,presetIndex,type Look} from '../shared/look'
import {face,characterCard,choicesFor,privateLook,takenInRoom} from './characters'
import {boardPoints,survivalTime,displayName,type Entry,type ScoreReply} from '../shared/scores'
import coventGarden from '../server/maps-example.json'
import './nicknames.css'
import './setup.css'
import './holder.css'
import './room-map.css'
import './menu-touch.css'
import './play-controls.css'
import './navigation.css'
import {waiting,rematch,people,confirmSolo,chooseGame,closeChoices} from './lounge'
import {installSetup,openSetup,updateSetup,collapseChoice} from './setup-choices'
import {startLoading,stopLoading,mapStage} from './loading'
import {homePicks,rememberRun} from './home-picks'
import {mountDestinations,type Destination,type DestinationFrame} from './destinations'
import {installBack,closeDialog} from './navigation'
import {dragOrigin,dragDirection} from './touch-steering'
import {installRewards,raceLook,showRewardResult} from './dressing-room'
import {awardGame} from './rewards'

type Mode='home'|'pin'|'preview'|'atlas'|'waiting'|'play'|'result'
type MapReply={town:Town;key:string;invite:string;stamp:string}
const el=(id:string)=>document.getElementById(id)!
const input=(id:string)=>el(id) as HTMLInputElement
const btn=(id:string)=>el(id) as HTMLButtonElement
const show=(id:string,on=true)=>el(id).hidden=!on
const title=(id:string,s:string)=>{if(el(id).textContent!==s)el(id).textContent=s}
const set=(id:string,s:string)=>{const node=el(id);if(node.innerHTML!==s)node.innerHTML=s}
const muted=()=>{try{return localStorage.getItem('street.mute')==='y'}catch{return false}}
const icons=(i:string)=>'<svg><use href="#'+i+'"></use></svg>'
const serverOrigin=new URL((import.meta.env.VITE_RACE_URL||location.origin).replace(/^ws/,'http')).origin
const client=new Client(serverOrigin)
let board:Board|undefined,seat:Seat=0,view:View|undefined,room:Room|undefined,current:Frame|undefined
let solo:SoloRace|undefined
let finishMathsGame:ReturnType<typeof startMathsGame>|undefined
let trophies:TrophyRun|undefined
let state:Mode='home',session=0,modal='',paused=false,turnAt=0
let notice=0,invite='',inviteText='',toastTimer=0,silent=muted()
let lastCount='',hideBanner=0,duelUntil=0
let engine:Phaser.Scene|undefined
let abort:AbortController|undefined
let releaseMap:(()=>void)|undefined
type MapOrigin={kind:'home'}|{kind:'library';position:LibraryPosition}|{kind:'pin';view:PinView}|
  {kind:'places';query:string;results:Place[];scroll:number}|{kind:'picks';region:string;scroll:number}
type Preview={data:Board;label:string;destination?:Destination;origin:MapOrigin}
let selection:Preview|undefined
const earlierMaps:Preview[]=[]
let browsingBack=false
let swipeTimer=0
let keys=new Set<string>()
let dashed=false,landing=-1
let raceSpeed=DEFAULT_PACE
let game:GameMode='ducks'
let replay:Replay|undefined
let finale:Finale|undefined
let lastFinish:Finish|undefined
for(const b of document.querySelectorAll<HTMLButtonElement>('#games [data-game]')){
  b.onclick=()=>{
    game=gameMode(b.dataset.game)
    refreshSetup()
    loadVoice(engine)
    fx('pickup')
  }
}
let custom:Look|null=null
try{custom=cleanLook(JSON.parse(localStorage.getItem('street.selected')||'null'))}catch{}
let localLook=custom,preferredSeat:Seat=0
let labels=names.slice(),faces:string[]=[]
let playerTotal=2
let lastLobby:Lobby|undefined
let mapPick:{previous:Board;from:Mode;heading:string;message:string}|undefined
const mapVote=el('mapVote') as HTMLDialogElement
const leaveCheck=el('leaveCheck') as HTMLDialogElement
let posted:Entry[]|undefined
let ticket=''
const publicLook=()=>localLook?{...localLook,name:'Runner'}:null
let countChoice=1,ownMap=false
const wardrobe=el('wardrobe') as HTMLDialogElement
function fallback(i:number,look:Look|null){
  const index=look?presetIndex(look):i
  return index<0?'Player '+(i+1):names[index]
}
const myDefault=()=>fallback(seat,localLook)
const playing=()=>music(state==='play'&&!paused&&!lastLobby?.mapChoice&&!(solo&&modal),silent)

// A player's public nickname is independent of their private character design.
let nickname=''
try{nickname=displayName(localStorage.getItem('street.nickname'))}catch{}
input('playerName').value=nickname
type NameField='playerName'|'roomName'
function nameError(id:NameField,message=''){
  const field=input(id)
  field.setAttribute('aria-invalid',String(!!message))
  title(id+'Error',message);show(id+'Error',!!message)
}
function confirmName(id:NameField){
  const field=input(id),value=displayName(field.value)
  if(field.value.trim()&&!value){
    if(id==='playerName')openSetup('runner')
    nameError(id,'Use one friendly nickname, up to 14 letters or numbers. Leave blank for '+myDefault()+'.')
    field.focus()
    return ''
  }
  nameError(id)
  nickname=value
  field.value=value
  if(id==='roomName'){
    input('playerName').value=value
    nameError('playerName')
  }
  try{
    if(value)localStorage.setItem('street.nickname',value)
    else localStorage.removeItem('street.nickname')
  }catch{}
  return value||myDefault()
}
function roomIdentity(name:string,speed?:number){
  el('statusCard'+seat).querySelector('span')!.textContent=name
  title('iam','You’re '+name+(speed===undefined?'.':' · Game speed '+pace(speed)+'×'))
}
for(const id of ['playerName','roomName'] as const){
  const field=input(id)
  const edit=()=>{
    nameError(id)
    if(id==='roomName'&&state==='waiting')roomIdentity(displayName(field.value)||myDefault(),lastLobby?.speed)
  }
  const shareNickname=()=>{
    if(id!=='roomName'||state!=='waiting'||lastLobby?.ready[seat])return
    if(field.value.trim()&&!displayName(field.value))return
    room?.send('nickname',{nickname:confirmName(id)})
  }
  field.oninput=edit
  // Never send each keystroke to other players. Ready also commits the final value.
  field.onchange=shareNickname
  field.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing){
      e.preventDefault()
      if(confirmName(id))field.blur()
    }
  }
  btn(id==='playerName'?'suggestName':'suggestRoomName').onclick=()=>{
    const pick=(words:string[])=>words[Math.floor(Math.random()*words.length)]
    field.value=pick(['Mint','Jolly','Sunny','Brave','Cosmic','Zippy','Fizzy','Lucky','Mango'])+
      pick(['Fox','Panda','Owl','Tiger','Dash','Kitten','Kiwi','Bee','Bunny','Berry'])
    edit();shareNickname()
  }
}

const slider=input('speed')
function setSpeed(value:number,store=false){
  raceSpeed=pace(value)
  slider.value=String(raceSpeed)
  slider.setAttribute('aria-valuetext',raceSpeed+' times movement speed'+(raceSpeed===DEFAULT_PACE?', default':''))
  slider.style.setProperty('--progress',Math.round((raceSpeed-.5)*100)+'%')
  title('paceValue',raceSpeed+'×')
  title('paceBadge',raceSpeed+'×')
  for(const stop of document.querySelectorAll<HTMLButtonElement>('[data-pace]')){
    stop.setAttribute('aria-pressed',String(Number(stop.dataset.pace)===raceSpeed))
  }
  title('paceInfo','Only movement changes. Timers stay the same.'+(solo?'':' The host sets the speed.'))
  solo?.setSpeed(raceSpeed)
  if(store)try{localStorage.setItem('street.movement',String(raceSpeed))}catch{}
}
slider.oninput=()=>setSpeed(slider.valueAsNumber,true)
for(const stop of document.querySelectorAll<HTMLButtonElement>('[data-pace]')){
  stop.onclick=()=>setSpeed(Number(stop.dataset.pace),true)
}
btn('paceButton').onclick=()=>{
  popup('speed','Settings')
  slider.focus({preventScroll:true})
}
// The old street.pace preference changed the length of a race.
try{raceSpeed=pace(Number(localStorage.getItem('street.movement')??DEFAULT_PACE))}catch{}
setSpeed(raceSpeed)
let lastClick=-Infinity
function fx(name:string,rate=1){
  if(silent||document.hidden||!engine?.cache.audio.exists(name))return
  if(name==='pickup'){
    const now=performance.now()
    if(now-lastClick<120)return
    lastClick=now
  }
  if('context' in engine.sound)effect(engine.cache.audio.get(name),name==='pickup'?.42:.66,rate)
  else engine.sound.play(name,{volume:.28,rate})
}
function audio(){
  silence(silent)
  playing()
  input('masterSound').checked=!silent
  stopBerryStory()
  input('music').disabled=input('ambience').disabled=input('talk').disabled=silent
  set('audio',icons(silent?'muted':'sound'))
  btn('audio').ariaLabel=silent?'Turn sound on':'Mute sound'
}
function toast(s:string,hold=false){
  window.clearTimeout(toastTimer)
  title('toast',s);show('toast',!!s)
  if(!hold)toastTimer=window.setTimeout(()=>show('toast',false),2800)
}
const panel=document.querySelector<HTMLElement>('.popup')!
let returnFocus:HTMLElement|null=null
function veil(open:boolean){
  show('veil',open)
  // Only the foreground menu can take focus. This includes the results
  // screen where a hidden button behind the scores could replace the menu.
  for(const id of ['pinBoard','home','tools','paceButton','credits','lessons','mapSetup','change','lobbyHome','waiting','atlas','play']){
    el(id).inert=open
  }
}
function close(){
  if(modal==='loader')stopLoading()
  if(modal==='rules')stopBerryStory()
  modal='';veil(false);playing()
  returnFocus?.focus({preventScroll:true});returnFocus=null
}
function popup(what:string,heading:string,message='',canClose=true){
  if(modal==='loader')stopLoading()
  if(modal==='rules')stopBerryStory()
  if(what==='loader')startLoading(canClose)
  if(solo||what==='result')quiet()
  if(!modal)returnFocus=document.activeElement as HTMLElement
  veil(true)
  modal=what;playing();title('heading',heading);title('message',message)
  panel.dataset.popup=what
  if(state==='play')resetSteering()
  show('endRoom',what==='roomMenu')
  show('pauseSettings',what==='resume'||what==='roomMenu')
  if(what==='resume'||what==='roomMenu')set('pauseSettings',icons('gear')+(what==='resume'?'Speed & sound':'Sound settings'))
  el('pacePanel').classList.toggle('soundOnly',state==='play'&&!solo)
  show('options',false)
  show('askMap',false);show('askGame',what==='roomMenu')
  show('partyResult',false)
  for(const id of ['loader','alternatives','places','enter','rules','about','result','cancel','confirm'])show(id,id===what)
  show('resultActions',what==='result')
  show('pick',what==='resume');show('quitSolo',what==='resume')
  show('resume',what==='resume');show('pauseGuide',what==='resume')
  show('pacePanel',what==='speed')
  if(what==='speed')showMathsSettings(state==='home')
  show('speedDone',what==='speed')
  if(what==='speed'||what==='resume')setSpeed(raceSpeed)
  show('close',canClose)
  panel.scrollTop=0
  for(const id of ['places','alternatives','about','pacePanel'])el(id).scrollTop=0
  panel.focus({preventScroll:true})
  if(what==='enter')input('code').focus()
  if(what==='places'||what==='alternatives')el(what).querySelector('button')?.focus({preventScroll:true})
}
function error(message:string){
  popup('confirm','One moment!',message)
  title('confirm','Okay');btn('confirm').onclick=close
}
function mode(next:Mode){
  leaveCheck.close();closeChoices()
  if(state==='pin'&&next!=='pin'){releaseMap?.();releaseMap=undefined}
  if(next!=='play'){resetSteering();closeBossPoster()}
  state=next;document.body.dataset.state=state
  show('pinBoard',next==='pin')
  for(const id of ['preview','atlas','waiting','play'])show(id,id===next)
  show('change',next==='preview');show('lobbyHome',next==='waiting')
  if(next==='waiting'){clearPreviews();el('lobbyOptions').scrollTop=0}
  show('atlasHome',!mapPick)
  if(next==='preview')set('change',mapPick?icons('arrow')+'Cancel switch':icons('homeIcon')+'Main menu')
  const townVisible=next!=='home'&&next!=='pin'
  show('world',townVisible);show('attribution',townVisible);show('exit',next==='play')
  view?.invalidate()
  close()
}
function leave(){
  cancelMaths()
  finishMathsGame=undefined
  clearMapChoice()
  clearPreviews()
  finale?.stop();finale=undefined
  replay?.stop();replay=undefined;lastFinish=undefined;quiet()
  session++;abort?.abort()
  const old=room;room=undefined
  if(old){old.reconnection.enabled=false;void old.leave()}
  current=undefined;board=undefined;solo=undefined;paused=false;keys.clear();start=undefined;toast('')
  lastLobby=undefined;localLook=custom;playerTotal=2
  for(const d of document.querySelectorAll<HTMLDialogElement>('dialog[open]'))closeDialog(d)
  seat=preferredSeat;mode('home')
}
function dismiss(){
  if(state==='play'&&(modal==='speed'||modal==='rules')){btn('exit').click();return}
  if(modal==='loader'){session++;abort?.abort()}
  const previous=modal
  close()
  if(state==='home'&&previous==='places')btn('build').focus()
  if(state==='home'&&previous==='alternatives')btn('morePlaces').focus()
}
function setPaused(value:boolean){
  paused=value;playing()
  if(value){quiet();keys.clear();toast('Reconnecting… The game is paused.',true)}
  else toast('')
}
// One readiness check on demand. A sleeping free instance can take a minute
// to start, and a browser's cross-origin preflight may otherwise time out.
let lastReady=0
async function online(signal:AbortSignal,quiet=false){
  if(serverOrigin===location.origin||Date.now()-lastReady<90_000)return
  const original=el('message').textContent||''
  const tip=quiet?undefined:setTimeout(()=>{if(!signal.aborted)title('message','Waking up the game server. This can take a minute.')},2200)
  const until=Date.now()+105_000
  try{
    while(!signal.aborted&&Date.now()<until){
      try{
        const r=await fetch(serverOrigin+'/health',{signal,cache:'no-store'})
        if(r.ok&&(await r.json()).ok===true){lastReady=Date.now();return}
      }catch{if(signal.aborted)break}
      await new Promise(resolve=>setTimeout(resolve,3500))
    }
    throw Error('The game server is still starting. Try again in a moment.')
  }finally{clearTimeout(tip);if(!quiet&&!signal.aborted)title('message',original)}
}
async function post<T>(path:string,data:unknown){
  abort?.abort();abort=new AbortController()
  const controller=abort
  const timer=window.setTimeout(()=>controller.abort(),serverOrigin===location.origin?37000:135000)
  try{
    await online(controller.signal)
    if(path==='build'&&!controller.signal.aborted)mapStage(1)
    const res=await fetch(serverOrigin+'/api/'+path,{method:'POST',body:JSON.stringify(data),headers:{'Content-Type':'application/json'},signal:controller.signal})
    if(path==='score'&&res.status===413)throw Error('Too much map and race data to post this score.')
    const payload=await res.json()
    if(!res.ok)throw Error(payload.error||'Please try again.')
    return payload as T
  }finally{clearTimeout(timer)}
}
function readable(e:unknown){
  if(e instanceof Error&&e.name==='Error')return e.message
  return 'The game server didn’t respond. Please try again.'
}
function searchCredit(node:HTMLElement,via?:Place['via']){
  node.replaceChildren()
  node.hidden=!via
  if(!via)return
  const link=document.createElement('a')
  link.target='_blank';link.rel='noopener noreferrer'
  if(via==='geoapify'){
    link.textContent='Powered by Geoapify';link.href='https://www.geoapify.com/'
  }else if(via==='opencage'){
    link.textContent='Geocoding by OpenCage';link.href='https://opencagedata.com/'
  }else{
    link.textContent='OpenGeocoder';link.href='https://opengeocoder.net/'
  }
  node.append(link)
}
async function searchPlaces(query:string){
  if(location.protocol!=='https:'&&serverOrigin===location.origin){
    return (await post<{results:Place[]}>('search',{query})).results
  }
  abort?.abort();abort=new AbortController()
  const controller=abort
  const timer=window.setTimeout(()=>controller.abort(),15000)
  try{
    return await lookup(query,import.meta.env.VITE_PHOTON_URL||undefined,{signal:controller.signal},()=>{
      title('message','Trying another search with OpenGeocoder…')
    })
  }
  finally{window.clearTimeout(timer)}
}
const searchBox=input('query')
searchBox.oninput=()=>searchBox.setCustomValidity('')
btn('clearQuery').onclick=()=>{
  searchBox.value=''
  searchBox.setCustomValidity('')
  searchBox.focus()
}
async function find(){
  const query=searchBox.value.trim()
  searchBox.setCustomValidity(query.length<2?'Type at least two letters or numbers to search.':'')
  if(!searchBox.reportValidity())return
  const id=++session
  searchBox.blur()
  popup('loader','Finding your streets…')
  const slow=setTimeout(()=>{if(session===id&&modal==='loader')show('options')},2600)
  try{
    const results=await searchPlaces(query)
    if(id!==session)return
    if(!results.length){alternatives('No match found. Try adding the city and country, or pick a place below.');return}
    if(results.length===1&&!results[0].approximate){
      void build(results[0],undefined,{kind:'places',query,results,scroll:0})
      return
    }
    showPlaces(query,results)
  }catch(e){
    if(session!==id)return
    if(readable(e).startsWith('Place search is unavailable'))alternatives('Address search is unavailable. Drop a pin or choose a city below.')
    else error(readable(e))
  }finally{clearTimeout(slow)}
}
function showPlaces(query:string,results:Place[]){
  const list=el('places');list.replaceChildren()
  for(const p of results){
    const b=document.createElement('button')
    const [name,...region]=p.label.split(/,\s*/)
    const label=document.createElement('span')
    const primary=document.createElement('strong')
    primary.textContent=name
    label.append(primary)
    if(region.length)label.append(region.join(', '))
    if(p.approximate){
      const note=document.createElement('small')
      note.textContent='Approximate area'
      label.append(note)
    }
    b.innerHTML=icons('pin')
    b.append(label)
    b.insertAdjacentHTML('beforeend',icons('arrow'))
    b.onclick=()=>void build(p,undefined,{kind:'places',query,results,scroll:list.scrollTop})
    list.append(b)
  }
  const credit=document.createElement('small')
  if(results[0].via){
    searchCredit(credit,results[0].via)
    credit.append(' · ')
  }
  const osm=el('attribution').querySelector('a[href*="openstreetmap.org"]')!
  credit.append(osm.cloneNode(true))
  list.append(credit)
  popup('places',results.length===1?'Use this area?':'Which place?',
    results.some(p=>p.approximate)?'To fine-tune the spot, choose Move pin on the preview.':'')
}
function alternatives(message:string){
  session++;abort?.abort()
  input('postcode').value=extractPostcode(input('query').value)||''
  popup('alternatives','Pick a place',message)
}
async function chooseOnMap(start?:PinView){
  const id=++session
  abort?.abort()
  input('query').blur()
  popup('loader','Opening the world map…')
  try{
    const picker=await import('./picker')
    if(id!==session)return
    mode('pin')
    releaseMap=picker.openPicker((p,view)=>void build(p,undefined,{kind:'pin',view}),start)
  }catch{
    if(id===session){
      closePicker()
      error('The map couldn’t open. Try a landmark or reload the game.')
    }
  }
}
function closePicker(){
  if(selection&&!browsing()&&!(mapPick&&solo))return showPreview(selection)
  mode('home');btn('openMap').focus()
}
btn('closeMap').onclick=closePicker
btn('openMap').onclick=btn('altMap').onclick=()=>void chooseOnMap()
btn('options').onclick=()=>alternatives('The map and these landmarks work without address search.')
btn('morePlaces').onclick=()=>alternatives('')
mountDestinations(build)
el('postcodeForm').onsubmit=async e=>{
  e.preventDefault()
  const value=input('postcode').value
  input('postcode').blur()
  const id=++session,controller=new AbortController()
  abort=controller
  const timer=setTimeout(()=>controller.abort(),8500)
  popup('loader','Finding the postcode…')
  try{
    const place=await lookupPostcode(value,controller.signal)
    if(session===id)void build(place)
  }catch(err){
    if(session===id)popup('alternatives','Pick a place',controller.signal.aborted?'Postcode search is taking too long. Try a landmark instead.':readable(err))
  }finally{clearTimeout(timer)}
}
async function fetchBoard(place?:Pick<Place,'lat'|'lon'|'via'>):Promise<Board>{
  const data=await post<MapReply>('build',place||{example:true})
  // Room creation keys expire after ten minutes. Solo rematches can run for longer.
  return {...data,place,refreshAt:Date.now()+9*60_000}
}
async function keyedBoard(data:Board){
  if(data.key&&Date.now()<(data.refreshAt||0))return data
  if(data.stamp)return {...data,...await post<MapReply>('restore',{town:data.town,stamp:data.stamp}),refreshAt:Date.now()+540000}
  return {...data,...await fetchBoard(data.place)}
}
function displayTown(town:Town,keepCamera=false,frame?:DestinationFrame){
  view??=new View()
  view.setTown(town,keepCamera,frame)
  const sources=town.scenery?.sources??[]
  const names={sentinel:'Sentinel-2',canopy:'Tree cover',ea:'LiDAR',ign:'IGN aerial',usgs:'USGS aerial',dem:'Terrain',mapterhorn:'Mapterhorn',bdtopo:'IGN 3D',overture:'Overture Maps Foundation'}
  const credit=el('imageCredit') as HTMLAnchorElement
  credit.textContent=sources.length?sources.map(s=>names[s]).join(' · '):'Street data only'
  credit.href='./imagery.html?layers='+sources.join(',')+'&date='+encodeURIComponent(town.scenery?.date??'')
  credit.title='Map sources and credits'
}
async function build(place?:Place,destination?:Destination,origin:MapOrigin={kind:'home'}){
  if(modal==='alternatives'&&origin.kind==='home'){
    origin={kind:'picks',region:(el('regionFilter') as HTMLSelectElement).value,scroll:el('alternatives').scrollTop}
  }
  const id=++session
  const name=place?.label.split(',')[0]
  popup('loader','Building your town…',name&&name.length<=50&&name!=='Dropped pin'?'Finding streets around '+name+'…':'Finding streets, rooftops and trees around your pin.')
  if(place)mapStage(0)
  try{
    const data=place?await fetchBoard({lat:place.lat,lon:place.lon,via:place.via}):{town:coventGarden as Town}
    if(session!==id)return
    if(place){
      mapStage(2)
      await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
      if(session!==id)return
    }
    preview(data,place?.label.split(',').slice(0,2).map(s=>s.trim()).join(', ')||'Covent Garden, London',destination,origin)
  }catch(e){
    if(session!==id)return
    error(readable(e).replace('the example map','the London map'))
    if(place){
      title('confirm','Play in London instead')
      btn('confirm').onclick=()=>void build()
    }
  }
}
function preview(data:Board,label:string,destination?:Destination,origin:MapOrigin={kind:'home'}){
  if(solo&&mapPick){
    clearMapChoice();solo=undefined;current=undefined;lastFinish=undefined
    countChoice=1
  }
  if(selection){
    earlierMaps.push(selection)
    // Keep the last few raw boards in memory, never duplicate the 3D scene.
    if(earlierMaps.length>6)earlierMaps.shift()
  }
  showPreview({data,label,destination,origin})
  fx('pickup')
}
function showPreview(next:Preview){
  const {data,label,destination}=next
  selection=next
  setBrowsing(false)
  show('undoMap',earlierMaps.length>0)
  show('shiftPin',!!data.place||!!data.town.grid)
  if(!mapPick)ownMap=true
  board=data
  searchCredit(el('sourceCredit'),data.place?.via??data.town.via)
  displayTown(board.town,false,destination?.frame)
  title('placeName',label.length>54?label.slice(0,52)+'…':label)
  titleMapButton()
  const size=data.town.radius*2+' m across'
  if(destination)title('scale',destination.country+' · '+size)
  else{
    const routes=new Set(data.town.edges.map(e=>e.name).filter(Boolean)).size
    title('scale',size+(routes?' · '+routes+' named route'+(routes===1?'':'s'):''))
  }
  mode('preview')
  openSetup()
  searchBox.value=''
  searchBox.setCustomValidity('')
  if(!mapPick)refreshSetup()
}
function browsing(){return document.body.classList.contains('browsingMaps')}
function setBrowsing(on:boolean){
  document.body.classList.toggle('browsingMaps',on)
  show('returnToMap',on)
  title('whereTitle',mapPick||on?'Choose a new map':'Where shall we play?')
}
function clearPreviews(){
  earlierMaps.length=0
  selection=undefined
  setBrowsing(false)
}
function openLibrary(position?:LibraryPosition){
  void myMaps((data,label,position)=>void openSaved(data,label,{kind:'library',position}),position)
}
function browseMaps(back=false){
  const origin=selection?.origin
  if(!origin)return
  if(back&&origin.kind==='home'&&!mapPick&&!earlierMaps.length){leave();return}
  ++session
  browsingBack=back
  setBrowsing(true)
  mode('home')
  if(!back)return
  if(origin.kind==='pin')void chooseOnMap(origin.view)
  if(origin.kind==='library')openLibrary(origin.position)
  if(origin.kind==='places'){
    searchBox.value=origin.query
    showPlaces(origin.query,origin.results)
    el('places').scrollTop=origin.scroll
  }
  if(origin.kind==='picks'){
    const filter=el('regionFilter') as HTMLSelectElement
    filter.value=origin.region
    filter.dispatchEvent(new Event('change'))
    alternatives('')
    el('alternatives').scrollTop=origin.scroll
  }
}
btn('changeMap').onclick=()=>browseMaps()
btn('returnToMap').onclick=()=>{if(selection)showPreview(selection)}
btn('shiftPin').onclick=()=>{
  if(!selection)return
  const {data,origin}=selection
  if(origin.kind==='pin')void chooseOnMap(origin.view)
  else if(data.place)void chooseOnMap(data.place)
  else if(data.town.grid){
    const [lon,lat]=position(data.town.grid,{x:0,y:0})
    void chooseOnMap({lat,lon})
  }
}
btn('undoMap').onclick=()=>{
  const previous=earlierMaps.pop()
  if(!previous)return
  ++session
  showPreview(previous)
}
function titleMapButton(){
  el('saveMap').classList.toggle('saved',!!board?.saved)
  const moved=selection?.origin.kind==='pin'&&earlierMaps.at(-1)?.data.saved
  el('saveMap').querySelector('span')!.textContent=board?.saved?'Rename':moved?'Save new':'Save'
  el('saveMap').setAttribute('aria-label',board?.saved?'Rename saved map':moved?'Save as new map':'Save map')
}
btn('saveMap').onclick=()=>{
  const editing=selection
  if(editing)saveMap(editing.data,editing.label,name=>{
    editing.label=name
    if(selection===editing){title('placeName',name);titleMapButton();refreshSetup();toast('Map saved!')}
  })
}
async function openSaved(data:Board,name:string,origin?:MapOrigin){
  preview(data,name,undefined,origin)
  const token=session
  try{
    const updated=await refreshMap(data,async()=>{
      // Background traffic has its own lifetime. Joining a room, loading
      // another map or posting a score must not cancel it or be cancelled.
      const controller=new AbortController()
      const timer=setTimeout(()=>controller.abort(),serverOrigin===location.origin?37000:135000)
      try{
        await online(controller.signal,true)
        return await latestBuildings(data,coventGarden as Town,(path,body)=>
          fetch(serverOrigin+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify(body),signal:controller.signal}))
      }finally{clearTimeout(timer)}
    })
    // A running game and its score proof always use the snapshot they
    // started with. The library already holds the update for next time.
    if(!updated||token!==session||board!==data||solo||room&&!mapPick||
       state!=='preview'&&state!=='atlas'||updated.stamp===data.stamp)return
    displayTown(updated.town,state==='atlas')
    board={...data,town:updated.town,stamp:updated.stamp,buildingCheck:updated.buildingCheck}
    if(selection)selection.data=board
  }catch{
    // The saved version remains playable offline. Try again on next open.
  }
}
btn('myMaps').onclick=()=>openLibrary(selection?.origin.kind==='library'?selection.origin.position:undefined)
function refreshSetup(){
  if(state!=='preview')return
  if(game==='ducks')loadBerries()
  const soloGame=countChoice===1
  const opponent=names[1-seat]
  title('soloOpponent',(game==='apocalypse'?'With ':'Race ')+opponent)
  title('opponent',soloGame?(game==='apocalypse'?'Team up with ':'Race against ')+opponent+' (CPU)':'One device per player')
  input('playerName').placeholder=myDefault()
  chooseMode(game)
  for(const b of document.querySelectorAll<HTMLButtonElement>('[data-count]')){
    b.setAttribute('aria-pressed',String(Number(b.dataset.count)===countChoice))
  }
  show('solo',soloGame);show('create',!soloGame)
  el('preview').querySelector<HTMLElement>('.privacy')!.hidden=soloGame
  const current=localLook??defaultLook(seat)
  const options=choicesFor(current,2)
  const cards=options.slice(0,3).map(l=>characterCard(l,current,new Set(),pickCharacter))
  el('choices').replaceChildren(...cards)
  el('choices').parentElement!.classList.toggle('hasCustom',cards.length>2)
  updateSetup(game,countChoice,raceLook(current))
  view?.invalidate()
}
function pickCharacter(look:Look){
  const preset=presetIndex(look)
  if(state==='waiting'){
    if(!lastLobby||lastLobby.ready[seat]||takenInRoom(lastLobby,seat).has(lookKey(look))){
      toast('Already taken. Choose a different character.')
      return
    }
    localLook=preset===seat?null:look
    input('roomName').placeholder=myDefault()
    room?.send('look',{look:publicLook()})
    if(!input('roomName').value.trim())room?.send('nickname',{nickname:myDefault()})
  }else{
    if(preset===0||preset===1)seat=preset
    localLook=preset===seat?null:look
    preferredSeat=seat
    custom=localLook
    try{localStorage.setItem('street.selected',JSON.stringify(custom))}catch{}
    refreshSetup()
    if(state==='home')toast(look.name+' is ready to race!')
  }
  wardrobe.close()
  fx('pickup')
}
function showCharacters(){
  const waiting=state==='waiting'
  if(waiting&&lastLobby?.ready[seat])return
  const selected=localLook??defaultLook(seat)
  const options=choicesFor(selected,waiting?lastLobby?.seats.length??2:2)
  const taken=takenInRoom(waiting?lastLobby:undefined,seat)
  title('wardrobeNote',waiting?'Choose an available character before tapping I’m ready.':'Tap a character to play as them.')
  el('allChoices').replaceChildren(...options.map(l=>characterCard(l,selected,taken,pickCharacter)))
  title('editCharacter','Edit '+selected.name)
  if(!wardrobe.open)wardrobe.showModal()
}
for(const b of document.querySelectorAll<HTMLButtonElement>('[data-count]')){
  b.onclick=()=>{countChoice=Number(b.dataset.count);refreshSetup()}
}
btn('library').onclick=btn('roomDesign').onclick=showCharacters
btn('wardrobeClose').onclick=()=>wardrobe.close()
function roster(looks:(Look|null)[],count:number,nicknames:string[]=[]){
  playerTotal=count
  const list=Array.from({length:count},(_,i)=>i===seat?localLook:looks[i]??null)
  labels=list.map((_,i)=>displayName(nicknames[i])||(i===seat?nickname:'')||fallback(i,list[i]))
  const rendered=raceLook(localLook??defaultLook(seat))
  faces=list.map((look,i)=>face(i===seat?rendered:look??defaultLook(i)))
  view?.setLooks(list,labels,{seat,look:rendered})
  for(let i=0;i<4;i++){
    const active=i<count
    const card=el('statusCard'+i)
    card.hidden=!active
    if(!active)continue
    card.querySelector('img')!.src=faces[i]
    card.querySelector('span')!.textContent=labels[i]
  }
}
async function design(edit=false){
  const sessionId=session,from=state,fromWardrobe=wardrobe.open
  const valid=()=>sessionId===session&&state===from&&(!fromWardrobe||wardrobe.open)
  try{
    const {createRunner}=await import('./creator')
    if(!valid())return
    const changed=await createRunner(edit?(localLook??defaultLook(seat)):null,seat)
    if(!valid())return
    if(changed===undefined){
      if(wardrobe.open)showCharacters()
      else refreshSetup()
      return
    }
    pickCharacter(changed??defaultLook(seat))
  }catch{toast('Couldn’t open the creator. Reload and try again.')}
}
btn('myRunner').onclick=btn('design').onclick=btn('newCharacter').onclick=()=>void design()
btn('editCharacter').onclick=()=>void design(true)
function invitation(r:Room){
  const link=roomInvite(board?.invite||location.origin,location.pathname,r.roomId)
  invite=link.url;inviteText=link.text
  const whatsapp=el('whatsapp') as HTMLAnchorElement
  whatsapp.href=link.whatsapp
  whatsapp.onclick=()=>{if(room===r)r.send('sharing')}
  title('roomCode',r.roomId)
  input('url').value=invite;show('url',false)
  show('qr')
  show('sendInvite',typeof navigator.share==='function')
  title('connectionHint',location.protocol==='http:'?'Open the link on the same Wi-Fi.':'Open the link to join this room. No typing needed!')
  QRCode.toCanvas(el('qr') as HTMLCanvasElement,invite,{width:256,margin:2,color:{dark:'#241344',light:'#FFFFFF'}}).catch(()=>show('qr',false))
}
btn('sendInvite').onclick=async()=>{
  if(!room||!invite)return
  try{
    room.send('sharing')
    await navigator.share({title:'Sweet Street',text:inviteText,url:invite})
  }catch(e){
    if(!(e instanceof Error&&e.name==='AbortError'))toast('Couldn’t share. Tap Copy link instead.')
  }
}
async function share(){
  if(!room||!invite)return
  room.send('sharing')
  try{
    if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(invite)}
    else{
      show('url');input('url').select()
      if(!document.execCommand('copy'))throw Error()
      show('url',false)
    }
    toast('Invite copied!')
  }catch{show('url');input('url').select();toast('Select and copy the link below the code.')}
}
// Use a public map feature in the lobby. A saved map's label and the original
// address search are private to the player who chose it.
function nearbyName(town:Town){
  let best=Infinity,name=''
  for(const point of town.landmarks??[]){
    const distance=Math.hypot(point.x,point.y)
    if(distance<best&&distance<town.radius*.55){best=distance;name=point.name}
  }
  if(name)return name
  for(const e of town.edges){
    if(!e.name)continue
    const a=town.nodes[e.a],b=town.nodes[e.b]
    const distance=Math.hypot(a.x+b.x,a.y+b.y)
    if(distance<best){best=distance;name=e.name}
  }
  return name||'Current map'
}
function presentChoice(choice:NonNullable<Lobby['mapChoice']>){
  cancelMaths()
  leaveCheck.close()
  closeChoices()
  const voting=choice.stage==='vote'
  const mine=choice.by===seat
  const time=Math.floor(choice.seconds/60)+':'+String(choice.seconds%60).padStart(2,'0')
  if(!voting&&mine&&board){
    if(!mapPick){
      mapVote.close()
      clearPreviews()
      mapPick={previous:board,from:state,heading:el('heading').textContent||'',message:el('message').textContent||''}
      document.body.classList.add('pickingMap')
      title('whereTitle','Choose a new map')
      btn('applyMap').querySelector('span')!.textContent=choice.live?'End race & switch map':'Use this map'
      title('mapNote','Everyone stays in this room, sees the new map centre and taps I’m ready again.')
      mode('home')
    }
    for(const node of document.querySelectorAll('.mapTime'))node.textContent='Room '+room!.roomId+' · '+time
    return
  }
  const name=labels[choice.by]||'A friend'
  const total=lastLobby?people(lastLobby):choice.votes.length
  const votes=choice.votes.filter((yes,i)=>yes&&lastLobby?.seats[i]).length+' of '+total+' agreed'
  title('voteTitle',choice.setup?'Change game?':voting?'Change the map?':'Choosing a map')
  title('voteMap',choice.setup?'Yes, back to setup':'Yes, change map')
  title('voteMessage',voting?
    (mine?'You asked':name+' wants')+(choice.setup?' to end this race and choose a game. Everyone stays in the room.':' to switch maps. The race is paused. A new map ends this round for everyone.'):
    name+' is picking a new map. '+(choice.live?'The race is paused.':'You’ll stay in this room.'))
  title('voteCount',(voting?votes:'Room '+room!.roomId)+' · '+time)
  show('voteMap',voting&&!choice.votes[seat])
  title('keepMap',choice.live?'Keep racing':'Keep current map')
  if(!mapVote.open){
    if(choice.live){keys.clear();resetSteering();close();quiet()}
    mapVote.showModal()
  }
}
function clearMapChoice(){
  mapVote.close()
  if(!mapPick)return
  ++session;abort?.abort()
  document.querySelectorAll<HTMLDialogElement>('dialog.extraBox[open]').forEach(box=>box.close())
  mapPick=undefined
  if(!solo)clearPreviews()
  document.body.classList.remove('pickingMap','soloMap')
  title('cancelRoomMap','Keep current map')
  title('whereTitle','Where shall we play?')
  searchBox.value=''
  searchBox.setCustomValidity('')
}
function restoreMap(){
  const saved=mapPick
  clearMapChoice()
  if(!saved)return
  board=saved.previous
  searchCredit(el('sourceCredit'),board.town.via)
  displayTown(board.town)
  mode(saved.from)
  if(current&&saved.from!=='waiting')view?.start(current,seat)
  if(saved.from==='result'){
    popup('result',saved.heading,saved.message,false)
    if(!posted)submitScore.disabled=!!solo?.scoreLimit
  }
}
function resetRoom(mapVersion:number){
  cancelMaths()
  finishMathsGame=undefined
  clearMapChoice()
  ++session;abort?.abort()
  document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(box=>box.close())
  finale?.stop();finale=undefined;replay?.stop();replay=undefined
  quiet();keys.clear();current=undefined;lastFinish=undefined;posted=undefined;ticket=''
  document.body.dataset.replay='false'
  if(lastLobby)lastLobby={...lastLobby,mapVersion,mapChoice:undefined}
  mode('waiting')
  toast('')
}
function changeTown(town:Town,by:Seat,mapVersion:number){
  resetRoom(mapVersion)
  ownMap=by===seat
  board=ownMap?{...board,town}:{town}
  searchCredit(el('sourceCredit'),town.via)
  displayTown(town)
}
function chooseRoomGame(){
  if(!room||paused||lastLobby?.mapChoice)return
  const mapVersion=lastLobby?.mapVersion??0
  chooseGame(game,mode=>room?.send('changeGame',{mode,mapVersion}))
}
btn('roomMode').onclick=chooseRoomGame
for(const b of document.querySelectorAll<HTMLButtonElement>('#roomCapacity [data-size]')){
  b.onclick=()=>{
    const m=lastLobby,count=Number(b.dataset.size)
    if(!m||paused||m.mapChoice||m.host!==seat||count===m.seats.length||count<people(m))return
    room?.send('changePlayers',{count,mapVersion:m.mapVersion??0})
  }
}
// Joining the room is immediate. Each player can solve independently before
// sending Ready, so the shared clock never runs behind a question.
function readyForRace(count?:number){
  const r=room,m=lastLobby,from=state,player=seat
  if(!r||!m||paused||m.mapChoice||(from!=='waiting'&&from!=='result'))return
  if(count===undefined&&m.ready[player]){
    r.send('unready',{mapVersion:m.mapVersion??0})
    return
  }
  const name=from==='waiting'?confirmName('roomName'):labels[player]
  if(!name)return
  beforeRace(()=>{
    const now=lastLobby
    if(room!==r||state!==from||paused||!now||now.mapChoice)return
    if(seat!==player||now.mapVersion!==m.mapVersion||
      count!==undefined&&(now.host!==player||people(now)!==count||count>=now.seats.length)){
      toast('The room changed. Check the players and tap Ready again.')
      return
    }
    const data={nickname:name,mapVersion:now.mapVersion??0,...(from==='waiting'?{look:publicLook()}:{})}
    if(count!==undefined)r.send('startWith',{count,...data})
    else if(!now.ready[player]){r.send('ready',data);fx('pickup')}
  })
}
btn('shrinkRoom').onclick=()=>{
  const m=lastLobby
  if(!m||paused||m.mapChoice||m.host!==seat)return
  const count=people(m)
  const start=()=>{
    if(!lastLobby||paused||lastLobby.mapChoice||lastLobby.mapVersion!==m.mapVersion||people(lastLobby)!==count)return
    readyForRace(count)
  }
  if(count===1)confirmSolo(start)
  else start()
}
btn('askGame').onclick=btn('resultSetup').onclick=()=>{
  if(solo){pickAgain();openSetup('mode');return}
  if(room&&!paused&&!lastLobby?.mapChoice)room.send('changeGame',{mapVersion:lastLobby?.mapVersion??0})
}
btn('roomMap').onclick=btn('resultMap').onclick=btn('askMap').onclick=()=>{
  if(solo&&board&&state==='result'){
    mapPick={previous:board,from:state,heading:el('heading').textContent||'',message:el('message').textContent||''}
    document.body.classList.add('pickingMap','soloMap')
    title('whereTitle','Choose a new map');title('cancelRoomMap','Back to results')
    mode('home')
    return
  }
  if(!room||paused||lastLobby?.mapChoice)return
  room.send('pickMap',{mapVersion:lastLobby?.mapVersion??0})
}
btn('voteMap').onclick=()=>{
  const choice=lastLobby?.mapChoice
  if(choice?.stage==='vote')room?.send('voteMap',{id:choice.id,yes:true})
}
function keepCurrentMap(){
  if(solo&&mapPick){restoreMap();return}
  const choice=lastLobby?.mapChoice
  if(choice)room?.send('cancelMap',{id:choice.id})
}
btn('keepMap').onclick=btn('cancelRoomMap').onclick=btn('cancelPreviewMap').onclick=keepCurrentMap
mapVote.oncancel=e=>{e.preventDefault();keepCurrentMap()}
btn('applyMap').onclick=async()=>{
  const choice=lastLobby?.mapChoice
  if(!mapPick||!room||!board||!choice||modal)return
  const token=++session
  popup('loader','Changing the map…','Keeping everyone in this room.')
  try{
    const fresh=await keyedBoard(board)
    if(token!==session)return
    board=fresh
    show('cancelLoad',false);show('close',false)
    room.send('applyMap',{id:choice.id,key:fresh.key})
  }catch(e){if(token===session)error(readable(e))}
}
function lobby(m:Lobby){
  if(paused!==m.paused)setPaused(m.paused)
  const previous=lastLobby
  if(m.paused||previous&&(people(m)!==people(previous)||previous.mapVersion!==m.mapVersion))closeChoices()
  if(previous&&people(m)!==people(previous)&&leaveCheck.open)leaveCheck.close()
  lastLobby=m
  if(m.mapChoice){presentChoice(m.mapChoice);return}
  if(previous?.mapChoice){restoreMap();playing()}
  const count=m.seats.length
  if(state==='result'){
    rematch(m,seat,labels);return
  }
  if(state==='play'&&m.bots){
    for(const [i,cpu] of m.bots.entries()){
      const name='CPU '+(i+1)
      if(!cpu||labels[i]===name)continue
      toast(name+' is taking over for '+labels[i]+'.')
      labels[i]=name
      const tag=el('p'+i).querySelector('small')!
      tag.textContent=name;tag.setAttribute('aria-label',name);tag.dataset.length='short'
      el('p'+i).dataset.cpu='true'
    }
    return
  }
  if(state!=='waiting')return
  if(m.mode){
    game=gameMode(m.mode)
    loadVoice(engine)
    if(game==='ducks')loadBerries()
  }
  title('roomGame',games[game]+(game==='apocalypse'?' · Co-op':''))
  if(board)title('roomPlace',nearbyName(board.town))
  title('roomRules',roomRules[game])
  if(m.looks){
    localLook=privateLook(m.looks[seat],localLook)
    input('roomName').placeholder=myDefault()
    if(wardrobe.open)showCharacters()
  }
  roster(m.looks??[],count,m.nicknames)
  show('roomNameLine',!m.ready[seat])
  if(m.ready[seat])nameError('roomName')
  roomIdentity(m.ready[seat]?labels[seat]:displayName(input('roomName').value)||myDefault(),m.speed)
  show('roomDesign',!m.ready[seat])
  if(m.ready[seat]&&wardrobe.open)wardrobe.close()
  waiting(m,seat,labels)
  view?.invalidate()
}
async function connect(code?:string){
  if(!code&&!confirmName('playerName'))return
  const id=++session
  popup('loader',code?'Joining room '+code+'…':'Creating your room…')
  let left=false
  // A room outlives individual search and build requests in the map picker.
  let joined:Room|undefined
  const lost=(other=false)=>{
    if(left||(joined?room!==joined:id!==session))return
    left=true
    restoreMap()
    const finished=state==='result'
    if(finished){
      cancelMaths()
      room=undefined;btn('again').disabled=true;show('resultMap',false)
      show('again',false);show('resultSetup',false);show('partyResult')
      title('partyResult',other?'Friend left the room':'Room closed')
      leaveCheck.close()
      return
    }
    leave()
    error(other?'Your friend left the room. Start a new game to play again.':'The connection ended. Start a new room to try again.')
  }
  try{
    if(!code&&board&&(!board.key||Date.now()>=(board.refreshAt||0))){
      const fresh=await keyedBoard(board)
      if(id!==session)return
      board=fresh
      displayTown(board.town)
    }else{
      abort?.abort();abort=new AbortController()
      const controller=abort
      const timeout=setTimeout(()=>controller.abort(),110000)
      try{await online(controller.signal)}finally{clearTimeout(timeout)}
    }
    if(id!==session)return
    const r=code?await client.joinById(code):await client.create('chase',{key:board!.key,seat,speed:raceSpeed,count:countChoice,mode:game})
    if(id!==session){void r.leave();return}
    joined=room=r;r.reconnection.minUptime=0
    r.onMessage('welcome',({seat:i,town}:{seat:Seat;town:Town})=>{
      if(room!==r)return
      seat=i
      input('roomName').value=nickname
      input('roomName').placeholder=names[i]
      nameError('roomName')
      if(code){ownMap=false;board={town};displayTown(town);searchCredit(el('sourceCredit'),town.via)}
      mode('waiting');invitation(r)
      const slots=Array(code?Math.max(i+1,2):countChoice).fill(false)
      slots[i]=true
      lobby({seats:slots,ready:slots.map(()=>false),paused:false})
    })
    r.onMessage('lookTaken',({look}:{look:Look|null})=>{
      if(room!==r)return
      localLook=privateLook(look,localLook)
      toast('That character is taken. Choose another before you’re ready.')
    })
    r.onMessage('lobby',(m:Lobby)=>{if(room===r)lobby(m)})
    r.onMessage('seatChanged',({seat:i}:{seat:Seat})=>{if(room===r){localLook??=defaultLook(seat);seat=i}})
    r.onMessage('roomError',({message}:{message:string})=>{if(room===r)toast(message)})
    r.onMessage('roomSolo',({stamp}:{stamp:string})=>{
      if(room!==r||!board||state!=='waiting')return
      // A host can have inherited the room from a friend and be playing
      // from seat 3 or 4. Keep their character in the two-seat solo game.
      const chosen=localLook??defaultLook(seat),preset=presetIndex(chosen)
      seat=preset===1?1:preset===0?0:seat===1?1:0
      localLook=preset===seat?null:chosen
      const owned=ownMap
      const label=owned&&el('placeName').textContent||nearbyName(board.town)
      if(lastLobby?.speed)setSpeed(lastLobby.speed)
      room=undefined;lastLobby=undefined
      r.reconnection.enabled=false;void r.leave()
      countChoice=1;input('playerName').value=nickname
      showPreview({data:{...board,stamp},label,origin:{kind:'home'}})
      ownMap=owned
      playSolo()
    })
    r.onMessage('setupChanged',({mapVersion}:{mapVersion:number})=>{
      if(room!==r||!board)return
      resetRoom(mapVersion)
      displayTown(board.town)
    })
    r.onMessage('mapChanged',({town,by,mapVersion}:{town:Town;by:Seat;mapVersion:number})=>{
      if(room===r)changeTown(town,by,mapVersion)
    })
    r.onMessage('mapError',({message}:{message:string})=>{
      if(room!==r)return
      if(mapPick&&modal==='loader')error(message)
      else toast(message)
    })
    r.onMessage('start',(f:Frame)=>{if(room===r)begin(f)})
    r.onMessage('frame',(f:Frame)=>{if(room===r&&state==='play'){current=f;hud(f)}})
    r.onMessage('end',(f:Finish)=>{if(room===r)finish(f)})
    r.onMessage('left',()=>lost(true))
    r.onDrop(()=>{if(room===r)setPaused(true)})
    r.onReconnect(()=>{if(room===r)setPaused(false)})
    r.onLeave(()=>lost())
    r.send('hello',{look:publicLook(),...(!code?{nickname:nickname||myDefault()}:{})})
  }catch{
    if(session!==id)return
    if(code){
      popup('confirm','Can’t join '+code,'The room may be full, closed or already playing. Check your connection or ask for a new invite.')
      title('confirm','Try again');btn('confirm').onclick=()=>void connect(code)
    }else error('Couldn’t open a room. Please rebuild the map and try again.')
  }
}
function begin(f:Frame){
  finishMathsGame=startMathsGame()
  for(const d of document.querySelectorAll<HTMLDialogElement>('dialog[open]'))closeDialog(d)
  finale?.stop();finale=undefined
  replay?.stop();replay=undefined;lastFinish=undefined
  game=gameMode(f.mode);resetVoice()
  trophies=new TrophyRun(board?.town)
  loadVoice(engine)
  document.body.dataset.game=game
  document.body.dataset.replay='false'
  dashed=false;landing=-Infinity;posted=undefined;ticket=''
  playerTotal=f.players.length
  if(board&&ownMap){
    const label=board.place?nearbyName(board.town):el('placeName').textContent||'Covent Garden'
    void rememberRun(board,label,{game,count:solo?1:playerTotal,look:localLook??defaultLook(seat)})
  }
  if(solo)roster([],playerTotal)
  else roster(lastLobby?.looks??[],playerTotal,lastLobby?.nicknames)
  el('scores').dataset.total=String(playerTotal)
  document.body.classList.toggle('partyRace',playerTotal>2)
  for(let i=0;i<4;i++){
    const p=el('p'+i)
    p.hidden=i>=playerTotal
    p.classList.toggle('score',!p.hidden)
    if(p.hidden){
      delete p.querySelector('small')!.dataset.length
      continue
    }
    p.querySelector('img')!.src=faces[i]
    const tag=p.querySelector('small')!
    const long=Array.from(labels[i]).length>6
    const fullName=labels[i]+(i===seat?' · YOU':solo?' · CPU':'')
    tag.textContent=long||f.team&&playerTotal>2?labels[i]:fullName
    if(long&&!f.team)fitScoreName(tag,labels[i])
    tag.setAttribute('aria-label',fullName)
    tag.dataset.length=long?'long':'short'
    p.dataset.self=String(i===seat)
    p.dataset.cpu=String(!!solo&&i!==seat)
  }
  beginSound(game,board?.town)
  current=f;notice=0;keys.clear();start=undefined;lastCount='';hideBanner=0;turnAt=0
  set('exit',icons(solo?'pause':'roomMenu'))
  btn('exit').ariaLabel=btn('exit').title=solo?'Pause game':'Room menu'
  title('raceCall','');duelUntil=0;show('banner',false);mode('play')
  btn('dash').title=game==='ducks'?'Dash through a rival’s berry line to steal berries or smash sweets (Space)':game==='apocalypse'?'Dash through sweets (Space)':'Dash through sweets or into a rival to steal the crown (Space)'
  ;(document.activeElement as HTMLElement)?.blur()
  view!.start(f,seat)
  hud(f)
}
function playSolo(){
  if(!board||room)return
  if(state==='preview'&&!confirmName('playerName'))return
  const id=session,from=state,map=selection
  beforeRace(()=>{
    // A background building refresh may replace the board for this selection.
    if(session!==id||state!==from||selection!==map||!board||room)return
    solo=new SoloRace(board.town,seat,raceSpeed,game)
    begin(solo.frame())
  })
}
function pickAgain(){
  if(!solo||!board)return
  finishMathsGame=undefined
  solo=undefined;current=undefined;keys.clear();start=undefined
  displayTown(board.town)
  mode('preview')
  openSetup()
  refreshSetup()
}
function pauseSolo(){
  keys.clear();resetSteering();view?.steering(0,0)
  popup('resume','Race paused','You’re '+labels[seat]+'. The computer is '+names[1-seat]+'.')
}
async function loadBoard(mode:number,kind:GameMode,endless=false){
  const signal=AbortSignal.timeout(116000)
  await online(signal)
  const r=await fetch(serverOrigin+'/api/ranks?mode='+mode+'&game='+kind+(endless?'&endless=1':''),{signal,cache:'no-store'})
  if(!r.ok)throw Error()
  return (await r.json() as {entries:Entry[]}).entries
}
btn('rankings').onclick=()=>rankings(loadBoard,1,undefined,game)
btn('seeRanks').onclick=()=>rankings(loadBoard,solo?1:playerTotal,undefined,game)
const submitScore=el('sendScore').querySelector('button[type=submit]')! as HTMLButtonElement
el('sendScore').onsubmit=async e=>{
  e.preventDefault()
  if(!current||state!=='result'||posted||submitScore.disabled)return
  const name=labels[seat]
  const points=boardPoints(current,seat),result=current
  const stillHere=()=>result===current&&state==='result'
  submitScore.disabled=true
  title('postHint','Checking your race…')
  try{
    const proof=solo&&board?{recording:solo.recording,...(board.stamp?{town:board.town,stamp:board.stamp}:{example:true})}:{ticket}
    let reply=await post<ScoreReply>('score',{game,name,points,...proof})
    if(!stillHere())return
    while(reply.pending){
      if(!room||reply.waiting.some(i=>lastLobby?.seats[i]===false)){
        title('postHint','Team score needs everyone. A player left before approving.')
        submitScore.textContent='Score not posted'
        return
      }
      submitScore.textContent=reply.joined+' of '+reply.total+' agreed'
      title('postHint','Waiting for '+reply.waiting.map(i=>labels[i]).join(', ')+'. The team score and all names go public when everyone agrees.')
      await new Promise(resolve=>setTimeout(resolve,2200))
      if(!stillHere())return
      reply=await post<ScoreReply>('team-status',{ticket})
      if(!stillHere())return
    }
    posted=reply.entries
    title('postHint',game==='apocalypse'?'Posted! '+survivalTime(Math.round(result.time*1000))+' · '+points+' smashed.':'Score posted as '+name+'!')
    submitScore.textContent='Posted!'
    if(!replay&&!document.querySelector('dialog[open]:not(.rankBoard)'))rankings(loadBoard,solo?1:playerTotal,posted,game)
  }catch(e){
    if(!stillHere())return
    title('postHint',readable(e));submitScore.disabled=false;submitScore.textContent='Try again'
  }
}
function watch(){
  if(finale||replay||state!=='result'||!view||!lastFinish?.reel?.frames.length)return
  close()
  replay=new Replay(lastFinish.reel,view,labels)
}
function endReplay(){
  if(!replay)return
  replay.stop();replay=undefined
  revealResults()
}
function endFinale(skip=false){
  if(!finale)return
  const auto=finale.auto&&!skip&&!matchMedia('(prefers-reduced-motion: reduce)').matches
  finale.stop();finale=undefined
  if(auto)watch()
  if(!replay)revealResults()
}
function revealResults(){
  veil(true);modal='result'
  panel.scrollTop=el('result').scrollTop=0
  panel.focus({preventScroll:true})
  announcePrize()
}
btn('finishSkip').onclick=()=>endFinale(true)
btn('skipReel').onclick=endReplay
btn('watchReel').onclick=watch
function raceClock(seconds:number){
  return Math.floor(seconds/60)+':'+String(Math.floor(seconds)%60).padStart(2,'0')
}
function finish(f:Finish){
  if(state==='result'&&current)return
  const pass=finishMathsGame?.()
  finishMathsGame=undefined
  const mark=f.team?f.team.wave:game==='chaos'?Math.floor(boardPoints(f,seat)/100):boardPoints(f,seat)
  showRewardResult(game==='classic'?undefined:awardGame(pass,game,mark))
  lastFinish=f
  void trophies?.complete(f,seat)
  ticket=f.ticket||''
  current=f;keys.clear();mode('result')
  const result=recap(f)
  const {scores,best,winners}=result
  const coop=f.team
  const won=coop?coop.lives>0:winners.includes(seat)
  const heading=coop?'Wave '+coop.wave+' reached!':winners.length>1?'It’s a tie!':won?'You won!':labels[winners[0]]+' wins!'
  const smashes=coop?boardPoints(f,seat):0
  const survived=coop?'Survived '+survivalTime(Math.round(f.time*1000)):''
  const summary=coop?survived+' · '+smashes+' sweets smashed together':game==='chaos'?'Chaos · Time wearing the crown':game==='ducks'?'Berry Bonkers · Points at juice blenders':''
  popup('result',heading,summary,false)
  show('sendScore',!!solo||!!ticket);show('seeRanks')
  show('watchReel',!!f.reel?.frames.length)
  el('result').classList.toggle('coop',!!coop)
  const template=(el('awardCard') as HTMLTemplateElement).content.firstElementChild!
  el('resultCards').ariaLabel=f.flock?'Berry points and titles':coop?'Smashes and titles':'Race titles and crown times'
  const cards=scores.map((t,i)=>{
    const card=template.cloneNode(true) as HTMLElement
    card.id='resultCard'+i
    card.className=['pink','blue','purple','orange'][i]
    card.classList.toggle('localAward',i===seat)
    card.classList.toggle('won',coop?won:t===best)
    card.querySelector('img')!.src=faces[i]
    card.querySelector('span')!.textContent=labels[i]+(i===seat?' · YOU':solo?' · CPU':'')
    card.querySelector('em')!.textContent=coop||!f.players[i].smashes?'':f.players[i].smashes+' smashed'
    const time=card.querySelector('b')!
    if(f.flock){
      const badge=card.querySelector('.awardScore img')! as HTMLImageElement
      badge.src='./icons/berry-buddy.svg';badge.alt='Berry points'
    }
    time.id='result'+i
    time.textContent=coop?(f.players[i].smashes??0)+' smashed':f.flock?t+' pt'+(t===1?'':'s'):(t/100).toFixed(2)+'s'
    const award=f.awards?.[i]
    card.querySelector('.awardTitle')!.textContent=award?.title??''
    card.querySelector('.awardReason')!.textContent=award?.reason??''
    return {card,t:coop?0:t}
  })
  el('resultCards').replaceChildren(...cards.sort((a,b)=>b.t-a.t).map(s=>s.card))
  submitScore.textContent=coop&&!solo?'Approve team score':'Post score'
  const limit=solo?.scoreLimit
  submitScore.disabled=!!limit
  title('postHint',limit||(coop&&!solo?'Optional · Team time, smashes and names go public when everyone agrees.':
    'Optional · Share '+(coop?'team time and smashes':'your score')+' publicly as '+labels[seat]+(coop?' with '+names[1-seat]+' (CPU)':'')+'.'))
  show('again',!!room||!!solo);show('resultSetup',!!room||!!solo)
  show('resultMap',!!room||!!solo)
  btn('again').disabled=!solo&&!room
  title('again','Play again')
  if(room&&lastLobby)rematch(lastLobby,seat,labels)
  const auto=!!f.reel?.frames.length&&!matchMedia('(prefers-reduced-motion: reduce)').matches
  veil(false)
  const podium=coop?{...result,heading,line:survived+' together!'}:result
  finale=new Finale(podium,labels,faces,game,games[game],auto)
}
function event(e:Notice,f:Frame){
  if(e.id<=notice)return
  notice=e.id
  const count=dashCount(e,f)
  if(count&&e.who===seat)trophies?.track(f,seat,count)
  comment(f,e,seat)
  const sounded=!!f.flock&&berryEffect(e,seat,f.time)||playNotice(e,seat)
  antics(f,seat,e)
  const self=e.who===seat
  const who=self?'You':labels[e.who]
  const number=e.count??1,berryMessage=f.flock?berryCall(e,seat,labels):''
  const text={
    follow:e.gold?'Golden berry! Worth 5 at a blender!':'',
    deliver:(self?'Smoothie! +':who+' banked ')+(e.points??number)+' pt'+((e.points??number)===1?'':'s')+'!'+(e.poolBonus?' (includes +2)':''),
    travel:who+' got 2 powers!',
    snatch:berryMessage,scatter:berryMessage,protect:berryMessage,
    fake:'Pffft! A cheeky fake!',power:extraMessage(e,f,seat,labels),slip:'Banana spin!',splat:extraMessage(e,f,seat,labels),
    heal:'Team heart restored!',wave:'Wave '+f.team?.wave+'!',
    grab:self?'You have it! Run!':who+' has the crown!',
    steal:e.combo==='pop'?(self?'Pop! You stole the crown!':who+' burst in and stole it!'):self?'You stole the crown!':e.target===seat?who+' stole your crown!':who+' stole the crown!',
    block:self?'Shield saved your crown!':e.target===seat?'Shield blocked your steal!':who+' blocked a steal!',
    collect:extraMessage(e,f,seat,labels),
    jump:'Crown landed! Race for it!',
    drop:e.at?'Boing! Crown on the loose!':who+' dropped the crown!',hit:f.team?.jelly?.seat===e.who?'Stuck in jelly!':f.players[e.who].revenge?'Free Revenge Dash!':'Stunned by a sweet!',save:'Shield blocked a hit!',
    fruit:f.flock?'Apple! Faster for 4s':'Fruit! Faster for 4s',veg:f.flock?'Berry shield! '+shieldDuration+'s':'Shield up! '+shieldDuration+'s',dash:'',smash:count?['','POW!','Double crunch!','Sugar stampede!','Four in one Dash!','Dentist’s delight!'][Math.min(count,5)]:e.sweet==='choco'?'Chocolate smashed!':'Candy smashed!'
  }[e.what]
  if(e.what==='jump'){landing=f.time+1.1;view?.crownJump(e.who,f.time,e.at)}
  if(e.what==='dash'&&self)dashed=true
  if(e.what==='smash'||e.snack)view?.impact(e,f)
  // Royal Vacuum can gather several snacks in one tick.
  if(e.snack||f.team&&e.what==='wave')return
  if(e.what==='follow'&&!e.gold)return
  const hit=e.what==='hit'||e.what==='drop'||e.what==='scatter'
  const duel=e.what==='steal'||e.what==='block'||e.what==='snatch'
  const big=duel||['grab','drop','jump','heal','wave','travel'].includes(e.what)
  if((self||big||e.target===seat||(e.what==='power'&&e.power==='chicken'))&&text&&
      (berryMessage||hit||big&&!f.flock||f.time>=duelUntil)){
    // Let the player see both the scare and the green catch marks, even
    // when another pickup or a town event arrives on the very next tick.
    const readTime=e.what==='scatter'?3.1:e.what==='snatch'?2.7:1.9
    if(berryMessage)duelUntil=f.time+readTime
    else if(duel)duelUntil=f.time+1.8
    el('banner').dataset.call=e.what
    title('raceCall',text);hideBanner=f.time+(berryMessage?readTime:duel?2.05:e.what==='jump'?2.25:e.what==='smash'?(count>1?1.5:.9):hit?.8:1.45)
    if(!sounded)fx(hit?'hit':'pickup',big?1:1.25)
  }
  const tint=e.what==='block'?'#63edff':hit?'#ff684b':big?'#ffdf35':seatColors[e.who]
  if(!['follow','snatch','deliver','scatter','protect','smash','veg'].includes(e.what))view?.burst(e.at??f.players[e.who],tint)
}
function hud(f:Frame){
  if(f.intro){
    if(bossPoster(f,f.intro)){
      keys.clear();resetSteering();view?.steering(0,0);quiet()
    }
    raceSound(f);comment(f,undefined,seat)
    return
  }
  closeBossPoster()
  specials(f,seat,labels)
  raceSound(f)
  comment(f,undefined,seat)
  antics(f,seat)
  for(let i=0;i<f.players.length;i++){
    const a=el('p'+i)
    a.classList.toggle('holder',f.holder===i)
    const score=f.team?'×'+(f.players[i].smashes??0):f.flock?f.players[i].score+(f.players[i].score===1?' pt':' pts'):f.players[i].score.toFixed(1)+'s'
    if(a.querySelector('b')!.textContent!==score)a.querySelector('b')!.textContent=score
  }
  const me=f.players[seat]
  const left=f.team?Math.max(0,f.time):Math.max(0,Math.ceil(DURATION-Math.max(0,f.time)))
  el('timer').classList.toggle('final',!f.team&&left<=10)
  title('timer',raceClock(left))
  const count=f.time<0?String(Math.ceil(-f.time)):f.time<.65?'GO!':''
  title('count',count)
  if(count&&count!==lastCount)fx('pickup',count==='GO!'?1.55:.84)
  lastCount=count
  if(f.time>hideBanner)title('raceCall','')
  title('street',me.street)
  for(const e of f.events)event(e,f)
  trophies?.track(f,seat)
  guide(f,seat,f.time<landing,labels)
  const crownCueNow=crownRace(f,seat,labels)
  const priority=teamNews(f,seat,labels,view?.teamRoads,solo?raceSpeed:lastLobby?.speed)||crownCueNow
  show('banner',!priority&&!!el('raceCall').textContent)
  title('hint',priority||(el('banner').hidden?travelHint(f)||hint(f,seat,dashed):''))
}
function turn(m:Move){
  if(m.type==='turn')m={...m,relief:true}
  if(state!=='play'||paused||modal||current?.intro||lastLobby?.mapChoice)return
  if(m.type==='turn'||m.type==='go')window.clearTimeout(swipeTimer)
  if(solo)solo.input(m)
  else if(room)room.send('move',m)
  else return
  if(m.type==='turn')view?.steering(m.x,m.y)
}
function steer(){
  const down=(a:string,b:string)=>Number(keys.has(a)||keys.has(b))
  const x=down('ArrowRight','KeyD')-down('ArrowLeft','KeyA')
  const y=down('ArrowDown','KeyS')-down('ArrowUp','KeyW')
  if(x||y)turn({type:'turn',x,y})
  else view?.steering(0,0)
  turnAt=performance.now()+130
}
let start:ReturnType<typeof dragOrigin>|undefined
function resetSteering(){
  window.clearTimeout(swipeTimer)
  if(start?.dragged)view?.steering(0,0)
  start=undefined
  show('stick',false)
}
const field=el('world')
const touches=new Map<number,{x:number;y:number}>()
let tapPin:{x:number;y:number}|undefined
function editPin(edit:boolean){
  if(!view)return
  tapPin=undefined
  view.editingPin=edit
  btn('backToBoard').querySelector('span')!.textContent=edit?'Cancel move':mapPick?'Back to map':'Back to setup'
  show('movePin',!edit&&!!board?.town.grid)
  for(const id of ['setPin','cancelPin','pinTip'])show(id,edit)
  view.invalidate()
}
function explore(open=false){
  touches.clear()
  view?.explore(open)
  editPin(false)
  mode(open?'atlas':'preview')
}
btn('movePin').onclick=()=>editPin(true)
btn('cancelPin').onclick=()=>{editPin(false);view?.magnify(0)}
btn('setPin').onclick=()=>{
  const next=view?.pinLocation()
  if(!next){toast('Move the map to pick a new spot.');return}
  void build({...next,label:'Dropped pin'},undefined,{kind:'pin',view:next})
}
btn('explore').onclick=btn('openPreview').onclick=()=>explore(true)

const optionsPanel=el('setupOptions')
installSetup()
// Menus, demos and hints change size during a round. Keep canvas labels out of their way.
const hudLayout=new ResizeObserver(()=>view?.refreshHud())
for(const id of ['scores','transfer','hint','banner','powers','eventFlag','teamNews','street','usePower','attribution']){
  hudLayout.observe(el(id))
}
const setupLayout=new ResizeObserver(()=>{
  if(state==='preview')view?.invalidate()
})
for(const section of [el('openPreview'),optionsPanel,...optionsPanel.children])setupLayout.observe(section)
btn('backToBoard').onclick=()=>view?.editingPin?btn('cancelPin').click():explore()
btn('inward').onclick=()=>view?.magnify(1.5)
btn('outward').onclick=()=>view?.magnify(1/1.5)
btn('recenter').onclick=()=>view?.magnify(0)
field.onwheel=e=>{
  if(state!=='atlas')return
  e.preventDefault()
  view?.magnify(Math.exp(-Math.sign(e.deltaY)*.18),e.clientX,e.clientY)
}
field.onpointerdown=e=>{
  if(state==='atlas'&&!modal){
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});field.setPointerCapture(e.pointerId)
    tapPin=view?.editingPin&&touches.size===1?{x:e.clientX,y:e.clientY}:undefined
    return
  }
  // A thumb on a power button can already own the primary pointer.
  if(state!=='play'||modal||paused||current?.intro||start||e.button!==0)return
  window.clearTimeout(swipeTimer)
  start=dragOrigin(e.clientX,e.clientY,e.pointerId)
  field.setPointerCapture(e.pointerId)
}
field.onpointermove=e=>{
  const last=touches.get(e.pointerId)
  if(last&&state==='atlas'){
    const other=Array.from(touches.values()).find(p=>p!==last)
    const x=e.clientX,y=e.clientY
    if(tapPin&&Math.hypot(tapPin.x-x,tapPin.y-y)>6)tapPin=undefined
    if(other){
      const before=Math.hypot(last.x-other.x,last.y-other.y),after=Math.hypot(x-other.x,y-other.y)
      if(before>4&&after>4)view?.magnify(after/before,(x+other.x)/2,(y+other.y)/2)
    }
    view?.pan((x-last.x)/(other?2:1),(y-last.y)/(other?2:1))
    touches.set(e.pointerId,{x,y});return
  }
  if(!start||e.pointerId!==start.id)return
  if(!dragDirection(start,e.clientX,e.clientY))return
  if(e.pointerType==='touch'){
    const ring=el('stick')
    ring.hidden=false
    ring.style.transform='translate('+start.x+'px,'+start.y+'px)'
    ring.firstElementChild!.setAttribute('style','transform: translate('+start.dx+'px,'+start.dy+'px)')
  }
  if(!start.dragged||performance.now()>=turnAt){
    start.dragged=true
    turn({type:'turn',x:start.dx,y:start.dy});turnAt=performance.now()+70
  }
}
field.onpointerup=e=>{
  touches.delete(e.pointerId)
  if(tapPin&&view?.editingPin&&state==='atlas'&&!modal)view.centreOn(e.clientX,e.clientY)
  tapPin=undefined
  if(!start||start.id!==e.pointerId||!current||!view)return
  const drag=start
  start=undefined;show('stick',false)
  if(dragDirection(drag,e.clientX,e.clientY)||drag.dragged){
    turn({type:'turn',x:drag.dx,y:drag.dy})
    swipeTimer=window.setTimeout(()=>view?.steering(0,0),400)
  }else{
    turn({type:'go',...view.aim(e.clientX,e.clientY,current)})
  }
}
function cancelPointer(e:PointerEvent){
  if(start?.id===e.pointerId)resetSteering()
  if(touches.delete(e.pointerId))tapPin=undefined
}
field.onpointercancel=cancelPointer
field.onlostpointercapture=cancelPointer
window.addEventListener('blur',()=>{keys.clear();resetSteering();touches.clear();tapPin=undefined})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&solo&&state==='play'&&!modal)pauseSolo()
})
function goBack(){
  if(finale){endFinale(true);return}
  if(replay){endReplay();return}
  if(modal==='result'){askToLeave();return}
  if(modal){
    const guide=el('ruleGuide') as HTMLDetailsElement
    if(modal==='rules'&&guide.open)guide.open=false
    else if(!el('close').hidden)dismiss()
    return
  }
  if(state==='pin')btn('closeMap').click()
  else if(state==='atlas')btn('backToBoard').click()
  else if(state==='preview'){
    if(!collapseChoice())browseMaps(true)
  }
  else if(state==='waiting')askToLeave()
  else if(state==='play')btn('exit').click()
  else if(browsing()&&!browsingBack)btn('returnToMap').click()
  else if(mapPick)keepCurrentMap()
  else if(browsing())leave()
}
window.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]'))return
  if(e.code==='Escape'){
    e.preventDefault()
    if(!e.repeat)goBack()
    return
  }
  if(state==='atlas'&&!modal){
    if(e.key==='+'||e.key==='=')view?.magnify(1.3)
    else if(e.key==='-')view?.magnify(1/1.3)
    else if(e.key==='0')view?.magnify(0)
    else if(e.key.startsWith('Arrow'))view?.pan(e.key==='ArrowRight'?-40:e.key==='ArrowLeft'?40:0,e.key==='ArrowDown'?-40:e.key==='ArrowUp'?40:0)
    else return
    e.preventDefault();return
  }
  if(state!=='play'||modal||current?.intro)return
  if(e.code==='KeyE'){e.preventDefault();if(!e.repeat)btn('usePower').click()}
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)btn('dash').click()}
  if(/^(Arrow(Up|Down|Left|Right)|Key[WASD])$/.test(e.code)){
    e.preventDefault();if(!e.repeat){keys.add(e.code);steer()}
  }
})
window.addEventListener('keyup',e=>{if(keys.delete(e.code))steer()})
// Direct touch input works even when a second finger never gets a
// compatibility click. Keyboard and accessibility clicks have detail 0.
function bindPower(id:string,action:()=>void){
  const control=btn(id)
  control.onpointerdown=e=>{
    if(e.button!==0||control.disabled||modal||paused)return
    e.preventDefault()
    if(e.isTrusted)control.setPointerCapture(e.pointerId)
    action()
  }
  control.onclick=e=>{if(e.detail===0)action()}
  control.oncontextmenu=e=>e.preventDefault()
}
bindPower('dash',()=>turn({type:'dash'}))
bindPower('usePower',()=>turn({type:'power'}))
btn('exit').onclick=()=>{
  if(solo){pauseSolo();return}
  keys.clear();popup('roomMenu','Room menu','The race keeps going until someone calls a vote.')
  show('askMap');show('cancel')
  if(current&&!current.team&&current.players.length>2){
    const scores=document.createElement('div')
    scores.className='roomTimes'
    for(const [i,p] of current.players.entries()){
      const score=document.createElement('span')
      score.textContent=labels[i]+' · '+(current.flock?p.score+(p.score===1?' pt':' pts'):p.score.toFixed(1)+'s')
      scores.append(score)
    }
    el('message').append(scores)
  }
}
btn('pauseSettings').onclick=()=>popup('speed',solo?'Speed & sound':'Sound settings')
function askToLeave(setup=false){
  const waiting=state==='waiting',playing=state==='play'
  if(!playing&&(!room||(waiting&&!lastLobby?.seats.some((taken,i)=>taken&&i!==seat)))){
    leave();return
  }
  const continued=!!room&&!waiting&&!!lastLobby&&people(lastLobby)>2
  const group=!!room&&!waiting&&!continued
  title('leaveTitle',waiting||continued?'Leave this room?':group?'Close the room?':'End this race?')
  title('leaveNote',waiting?'Your friends can stay. Use the room code to rejoin.':
    continued?(playing?'The computer will take over. Your friends can finish this round, but it won’t count on the leaderboard.':'Your friends can keep playing together.') :
    group?(playing?'This ends the race for everyone.':'Everyone will leave and won’t be able to rematch.') :
    'You’ll lose this run and its score.')
  title('stayHere',waiting?'Stay in room':playing?'Keep racing':'Stay on results')
  title('goHome',setup?'End race & change setup':group?'Close room for everyone':waiting||continued?'Leave room':'End race & go home')
  btn('goHome').onclick=()=>setup?pickAgain():leave()
  leaveCheck.showModal()
}
btn('stayHere').onclick=()=>{
  leaveCheck.close()
  if(state==='play')dismiss()
}
for(const id of ['endRoom','quitSolo','lobbyHome','leaveRoom'])btn(id).onclick=()=>askToLeave()
function rules(){
  explain(game)
  const demo=document.querySelector<HTMLImageElement>('.demoLane img')!
  demo.src=seat?'./icons/bob-run.png':'./icons/curl-run.png'
  el('dashTrial').classList.remove('sprint')
  title('tryDash','Try Dash')
  popup('rules','How to play')
}
btn('help').onclick=rules
showTrophies()
installRewards(()=>localLook??defaultLook(seat))
btn('learn').onclick=btn('practice').onclick=btn('teamPractice').onclick=async(event)=>{
  stopBerryStory()
  const lesson=event.currentTarget===btn('practice')?
    document.querySelector<HTMLElement>('[data-rule][aria-pressed="true"]')?.dataset.rule as GameMode:game
  const from=state,previous=modal
  const {learn}=await import('./practice')
  if(state===from&&modal===previous&&(state==='home'||state==='preview'||modal==='rules')){
    stopBerryStory()
    learn(lesson)
  }
}
document.querySelectorAll<HTMLButtonElement>('.guide').forEach(b=>b.onclick=rules)
btn('tryDash').onclick=()=>{
  const runner=el('dashTrial')
  runner.classList.remove('sprint');void runner.offsetWidth
  runner.classList.add('sprint');title('tryDash','Again!')
}
btn('credits').onclick=()=>popup('about','Game credits')
function setSound(enabled:boolean){
  silent=!enabled;audio()
  try{localStorage.setItem('street.mute',silent?'y':'n')}catch{}
  fx('pickup')
}
btn('audio').onclick=()=>setSound(silent)
input('masterSound').onchange=()=>setSound(input('masterSound').checked)
btn('close').onclick=dismiss
document.querySelectorAll<HTMLButtonElement>('.dismiss').forEach(b=>b.onclick=dismiss)
btn('atlasHome').onclick=leave
btn('change').onclick=()=>mapPick?keepCurrentMap():leave()
btn('solo').onclick=playSolo
btn('pick').onclick=()=>askToLeave(true)
btn('create').onclick=()=>void connect()
btn('join').onclick=()=>{input('code').value='';popup('enter','Join a game','Enter your friend’s six-character code.')}
el('enter').onsubmit=e=>{
  e.preventDefault()
  const code=input('code').value.trim().toUpperCase()
  if(!/^[A-Z2-9]{6}$/.test(code)){title('message','Use all six letters and numbers from the invitation.');return}
  void connect(code)
}
el('search').onsubmit=e=>{e.preventDefault();void find()}
btn('share').onclick=()=>void share()
btn('ready').onclick=btn('again').onclick=()=>{
  if(solo)playSolo()
  else readyForRace()
}
audio()
class Street extends Phaser.Scene{
  preload(){for(const name of ['hit','loss','win','pickup'])this.load.audio(name,'./'+name+'.mp3')}
  create(){
    engine=this
    if('context' in this.sound)routeMusic(this.sound.context)
    loadVoice(this)
  }
  update(t:number,ms:number){
    if(finale){if(finale.draw(ms))endFinale();return}
    if(replay){if(replay.draw(ms))endReplay();return}
    if(state==='play'&&keys.size&&performance.now()>=turnAt)steer()
    if(solo&&state==='play'&&!modal&&!document.hidden){
      const f=solo.advance(ms)
      if(f){
        current=f;hud(f)
        // Let the finish sequence take over the screen and camera.
        if(f.done||!f.team&&f.time>=DURATION){finish(f);return}
      }
    }
    if(state!=='home'&&state!=='pin'&&view)view.render(t/1000,Math.min(80,ms),current)
  }
}
new Phaser.Game({type:Phaser.CANVAS,parent:'game-engine',width:1,height:1,transparent:true,banner:false,
  scene:Street,input:{keyboard:false,mouse:false,touch:false},fps:{target:60,smoothStep:false}})
homePicks(openSaved,(data,label,setup)=>{
  if(state!=='home'||mapPick||modal||room)return
  game=setup.game;countChoice=setup.count
  const preset=presetIndex(setup.look)
  seat=preset===1?1:0
  localLook=preset===seat?null:setup.look
  input('playerName').value=nickname
  void openSaved(data,label)
  if(countChoice===1)playSolo()
  else void connect()
})
function enterFromLink(){
  const url=new URL(location.href),code=invitedRoom(url)
  if(code===undefined||state!=='home'||room)return
  url.searchParams.delete('join')
  history.replaceState(null,'',url.pathname+url.search)
  if(!code){btn('join').click();return}
  void connect(code)
}
window.addEventListener('hashchange',enterFromLink)
enterFromLink()
installBack(goBack)
