// One original loop. Keep effects independently audible when music is off.
const track=new Audio('./crown-hop.mp3')
track.loop=true
track.preload='none'
const toggle=document.getElementById('music') as HTMLInputElement
try{toggle.checked=localStorage.getItem('street.music')!=='off'}catch{}
let permitted=false
let muted=false
let unlocked=false
let ducked=false
const normal=.38,underSpeech=.045
let fader:GainNode|undefined
// Some mobile browsers ignore media element volume. Send the same loop
// through the game's existing audio context so it follows the voice mix.
export function routeMusic(context:AudioContext){
  if(fader||!context.createMediaElementSource)return
  try{
    const node=context.createGain()
    node.gain.value=permitted?(ducked?underSpeech:normal):0
    node.connect(context.destination)
    context.createMediaElementSource(track).connect(node)
    fader=node
    track.volume=1
    track.muted=false
  }catch{
    // Keep the ordinary media element path if Web Audio routing is unavailable.
    level(permitted?(ducked?underSpeech:normal):0)
  }
}
function level(value:number,ramp=0){
  if(fader){
    const gain=fader.gain,now=fader.context.currentTime
    const from=gain.value
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(ramp?from:value,now)
    if(ramp)gain.linearRampToValueAtTime(value,now+ramp)
  }else{
    track.volume=value
    // With neither gain control nor a writable volume, silence the music
    // during a call rather than letting it play over the commentator.
    track.muted=(ducked||value===0)&&track.volume>value+.01
  }
}
export function duckMusic(value:boolean){
  if(ducked===value)return
  ducked=value
  if(permitted)level(value?underSpeech:normal,value?.055:.4)
}
function sync(){
  if(!permitted||muted||!toggle.checked||document.hidden){track.pause();return}
  level(ducked?underSpeech:normal)
  void track.play().then(()=>{unlocked=true}).catch(()=>{})
}
// Some browsers require a user gesture even if the race starts seconds later.
function prime(){
  if(muted||!toggle.checked)return
  if(permitted){if(track.paused)sync();return}
  if(unlocked)return
  level(0)
  void track.play().then(()=>{
    unlocked=true
    if(!permitted){track.pause();track.currentTime=0}
    else sync()
  }).catch(()=>{})
}
toggle.onchange=()=>{
  try{localStorage.setItem('street.music',toggle.checked?'on':'off')}catch{}
  if(toggle.checked&&!permitted)prime()
  else sync()
}
document.addEventListener('click',e=>{
  if(e.target instanceof Element&&e.target.closest('#ready,#again,#solo,#resume'))prime()
})
document.addEventListener('visibilitychange',sync)
export function music(racing:boolean,silent:boolean,reset=false){
  permitted=racing;muted=silent
  if(reset)track.currentTime=0
  sync()
}
