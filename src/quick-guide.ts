import {dashDuration,dashDelay,JUMP,JUMP_WARNING,shieldDuration,stealProtection,type ActiveMode} from '../shared/play'
import {doubleTroubleWindow,waveSeconds,startingHearts} from '../shared/survival'
import {powerIcon} from './mayhem-art'
import {guestImage} from './portrait'

const el=(id:string)=>document.getElementById(id)!
const image=(src:string)=>'<img alt="" src="'+src+'">'
const icon=(name:string)=>image('./icons/'+name+'.png')
const symbol=(name:string)=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>'

// All copy and illustrations below are local. Keep the picture beside the
// corresponding action even on a phone in landscape orientation.
function picture(kind:string){
  const hero=icon('curl-run'),friend=icon('bob-run')
  switch(kind){
    case 'steer':return hero+symbol('arrow')
    case 'steal':return friend+icon('crown')
    case 'dash':return icon('candy')+symbol('bolt')
    case 'lock':return icon('crown')+'<b>'+stealProtection+'s</b>'
    case 'revenge':return icon('candy')+'<b>×3</b>'
    case 'food':return icon('apple')+icon('broccoli')
    case 'powers':return image(powerIcon('giant'))+image(powerIcon('clones'))
    case 'mix':return image(powerIcon('chicken'))+image(powerIcon('bubble'))
    case 'shield':return icon('broccoli')
    case 'bubble':return friend
    case 'target':return icon('crown')
    case 'surprise':return image(powerIcon('banana'))+'<b>×4</b>'
    case 'boss':return image(guestImage('donut').toDataURL())
    case 'rescue':return friend+symbol('bolt')
    case 'heal':return symbol('heart')
    case 'five':return hero+friend
    default:return icon(kind)
  }
}

export function quickGuide(mode:ActiveMode){
  const team=mode==='apocalypse'
  const touch=matchMedia('(pointer:coarse)').matches
  const tap=touch?'Tap':'Click',dash=touch?'Tap Dash':'Press Space',power=touch?'Tap the power':'Press E'
  const rules=el('rules'),quick=el('quickGuide'),book=el('guideBook'),basics=el('guideBasics')
  const details=el('ruleGuide') as HTMLDetailsElement
  rules.dataset.guide=mode
  details.open=false
  details.ontoggle=()=>{book.scrollTop=0}
  book.scrollTop=0
  el('dashTrial').classList.remove('sprint')
  el('tryDash').textContent='Try Dash'
  const goal=team?'Survive together!':'Earn the most crown time!'
  quick.innerHTML='<div class="winRule">'+(team?symbol('heart'):icon('crown'))+
    '<span>'+goal+'</span><small>'+(team?'Endless':'2 min')+'</small></div>'
  basics.replaceChildren()
  function row(root:HTMLElement,kind:string,copy:string,id?:string){
    const line=document.createElement('p')
    if(id)line.id=id
    line.innerHTML='<span aria-hidden="true" class="guideArt art-'+kind+'">'+picture(kind)+'</span><span>'+copy+'</span>'
    root.append(line)
  }
  const tip=(kind:string,copy:string,id?:string)=>row(quick,kind,copy,id)
  const detail=(kind:string,copy:string,id?:string)=>row(basics,kind,copy,id)
  const heading=(text:string)=>{
    const tag=document.createElement('h3')
    tag.textContent=text;basics.append(tag)
  }

  tip('steer',touch?'<strong>Swipe</strong> or tap a street.':'<strong>Steer with arrows</strong> or WASD, or click a street.')
  if(team){
    tip('dash','<strong>'+dash+'</strong> to smash sweets. Start with '+startingHearts+' shared hearts.')
    tip('heal','<strong>Mint hearts need 2 people.</strong> Solo? You + a CPU.','healRule')
    tip('five','<strong>High Five!</strong> Run past each other for +2 and speed.')
    tip('rescue','<strong>Jelly!</strong> Dash through your friend in 4s for +1 heart.')
    tip('boss','<strong>Boss!</strong> Dodge red lanes, then Dash into it.')
  }else{
    tip('steal','<strong>Grab the crown.</strong> Dash into the wearer to steal.')
    tip('dash','<strong>'+dash+'</strong> to smash sweets. Hits knock the crown loose.')
    tip('food','<strong>Fruit</strong> boosts speed. <strong>Veg</strong> blocks one hit or steal.')
    tip('mix','<strong>Combine powers!</strong> '+(touch?'Tap them above Dash.':'Use them with E.'),'powerRule')
    tip('surprise','<strong>Four surprises per race!</strong> Watch the previews.')
  }

  heading('Who’s playing?')
  detail('five','<strong>CPUs are computer '+(team?'teammates':'rivals')+'.</strong> Solo adds 2 CPUs. Two people get 1 CPU. With 3 or 4 people, everyone is human.')
  heading('Run & Dash')
  detail('steer',(touch?'Swipe to turn. Tap':'Use arrows or WASD to turn. Click')+' a street or the mini-map to run there. Striped paths link nearby streets.')
  detail('dash','<strong>Aim first.</strong> '+dash+' to smash sweets for '+dashDuration+'s. Dash recharges in '+dashDelay+'s.')
  detail('revenge','<strong>Revenge Dash.</strong> Take three hits without smashing a sweet and your next Dash is free. No recharge! Dash again as soon as it ends.')
  detail('food','<strong>Fruit</strong> gives 4s of speed. <strong>Veg</strong> shields you for up to '+shieldDuration+'s. Both work right away.')
  if(team){
    heading('Keep your team alive')
    detail('heal','<strong>Start with '+startingHearts+' shared hearts.</strong> A sweet costs one heart unless your shield blocks it. Lose the last heart and the run ends.')
    detail('apple','<strong>Fill the mint heart.</strong> Fruit or veg adds 1 point. A smash adds 2. You need 8 points at first, more after wave 5.')
    detail('five','<strong>Each mint heart needs 2 helpers.</strong> In solo, you and a CPU. With friends, any two people. A full meter waits until both have helped.')
    detail('five','<strong>Playing as a pair?</strong> You both need to help each time. Your CPU can still earn points and make rescues.')
    detail('five','<strong>High Five!</strong> Cross paths while both running. Each adds 1 point and gets 2.5s of speed. Wait 8s to repeat with that friend.')
    detail('rescue','<strong>Jelly Rescue!</strong> Dash through a trapped friend within 4s to free them and win back the whole heart.')
    detail('dash','<strong>Heroic Rescue!</strong> Smash a sweet about to hit a friend for 2 extra points.')
    heading('Waves & bosses')
    detail('candy','<strong>Endless waves</strong> last '+waveSeconds+'s each. Sweets get faster and return sooner. Disasters start in wave 6. Survive longest to win. Team smashes break ties.')
    detail('boss','<strong>Boss every fifth wave.</strong> Two from wave 10! Play pauses to show each boss. Dodge red lanes. Chase a fleeing boss and Dash off one bar per hit. Beat it to recover a heart.')
    detail('five','<strong>Double Trouble!</strong> Dash into the same boss within '+doubleTroubleWindow+'s of a friend. Your hit counts twice!')
    detail('choco','Count Cocoa and the Jelly Queen split into minis. The Doughnut of Doom charges fast. Dash across Captain Cone’s ice.')
  }else{
    heading('Win the crown')
    detail('steal','<strong>Run over the crown.</strong> Every second you wear it counts. The ① ribbon marks the leader. Sweets stun you and knock the crown loose.')
    detail('lock','<strong>After you steal, nobody can steal it back for '+stealProtection+' seconds.</strong> Sweets can still knock the crown loose, and it still jumps.')
    detail('shield','<strong>Shield.</strong> One hit or steal pops it. You keep the crown. See “Break shield!”? Dash once to break it, then Dash again to steal.')
    detail('bubble','<strong>Bubble.</strong> Dash into a floating rival to steal. Only a shield or the lock can stop you.')
    detail('target','<strong>The crown jumps every '+JUMP+'s.</strong> '+tap+' the gold target '+JUMP_WARNING+'–7s early to run there. Steer or Dash to leave.')
    heading('Four surprises per race')
    detail('surprise','<strong>Watch the preview.</strong> Dodge chocolate rain or Dash through custard. If crowns multiply, the fakes wink!')
    detail('boss','<strong>Boss visit?</strong> Dodge the red lane. Two Dash hits in total beat the boss. Whoever lands the final hit gets 4s of speed and a moustache!')
    detail('mix','<strong>Mix powers.</strong> Try Chicken then Bubble for a flying chicken. Combine Banana and Toot to blast peels, or Giant and Clones for giant helpers.')
  }
  heading('Follow the signs')
  detail('steer','<strong>'+tap+' a marker</strong> to run there before its timer runs out. Steer to change course.')
  if(team)detail('food','<strong>Picnic!</strong> Follow the snacks to heal. If sweets swarm a red street, follow the green arrow out.')
  else detail('powers','<strong>Treasure</strong> gives the first player two powers. Wear the crown on the gold street for double time!')
  heading('Save powers for later')
  detail('powers','<strong>First saved, first used.</strong> '+power+(touch?' above Dash':'')+' to use the first one. The small picture shows what’s next.',team?'powerRule':undefined)
}
