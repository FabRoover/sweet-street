import {quiet} from './commentary'

// The guide is only accessible outside a race or while paused. Stream the
// optional story on demand, without decoding another minute into the game.
const button=document.getElementById('berryStory') as HTMLButtonElement
const hint=button.querySelector('small')!
const caption=hint.textContent
const action=button.querySelector('b')!
const sound=document.getElementById('masterSound') as HTMLInputElement
const talk=document.getElementById('talk') as HTMLInputElement
let story:HTMLAudioElement|undefined

export function stopBerryStory(){
  if(story){
    const player=story
    story=undefined
    player.pause()
    player.removeAttribute('src')
    player.load()
  }
  button.classList.remove('playing')
  button.disabled=!sound.checked||!talk.checked
  action.textContent=button.disabled?'Off':'Listen'
  hint.textContent=button.disabled?'Turn on '+(!sound.checked?'Sound':'Commentator')+' in Settings':caption
}

button.onclick=()=>{
  if(story||document.hidden||!sound.checked||!talk.checked){stopBerryStory();return}
  quiet()
  const player=story=new Audio('./sound/nigel.mp3?v=2')
  button.classList.add('playing')
  action.textContent='Stop'
  hint.textContent='Loading the race story…'
  player.onplaying=()=>{if(story===player)hint.textContent=caption}
  player.onended=()=>{if(story===player)stopBerryStory()}
  const failed=()=>{
    if(story!==player)return
    stopBerryStory()
    hint.textContent='Couldn’t play the story.'
    action.textContent='Retry'
  }
  player.onerror=failed
  void player.play().catch(failed)
}
talk.addEventListener('change',stopBerryStory)
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopBerryStory()})
window.addEventListener('pagehide',stopBerryStory)
