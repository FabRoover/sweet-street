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
export function duckMusic(value:boolean){
  ducked=value
  if(permitted)track.volume=value?.09:.38
}
function sync(){
  if(!permitted||muted||!toggle.checked||document.hidden){track.pause();return}
  track.volume=ducked?.09:.38
  void track.play().then(()=>{unlocked=true}).catch(()=>{})
}
// Some browsers require a user gesture even if the race starts seconds later.
function prime(){
  if(muted||!toggle.checked)return
  if(permitted){if(track.paused)sync();return}
  if(unlocked)return
  track.volume=0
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
