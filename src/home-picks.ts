import {asBoard,miniature,savedMap,savedMaps,type Board} from './extras'
import {courseKey,mapChanges,recentMaps,type Setup} from './home-history'
import {games} from './modes'
import {activeMode} from '../shared/play'
import {face} from './characters'
import './home-picks.css'

export {rememberRun} from './home-history'
type PickMap=(board:Board,label:string)=>void
type Replay=(board:Board,label:string,setup:Setup)=>void
type Choice={board:Board;label:string;star?:boolean}

export function homePicks(open:PickMap,play:Replay){
  const get=(id:string)=>document.getElementById(id)!
  const rail=get('homeRail'),title=get('picksTitle')
  const cities=Array.from(rail.children)
  const prev=get('picksBack') as HTMLButtonElement,next=get('picksNext') as HTMLButtonElement
  const short=matchMedia('(max-height:600px)')
  const again=document.createElement('button')
  again.id='lastGame';again.className='gold'
  again.innerHTML='<img alt=""><span><strong></strong><b></b><small></small></span><svg aria-hidden="true"><use href="#arrow"/></svg>'
  function arrows(){
    prev.disabled=rail.scrollLeft<2
    next.disabled=rail.scrollLeft+rail.clientWidth>=rail.scrollWidth-2
    const text=rail.clientWidth<333&&!get('picksSteps').hidden?'Maps':'Quick picks'
    if(title.textContent!==text)title.textContent=text
  }
  function layout(){
    if(again.onclick){
      if(short.matches)rail.prepend(again)
      else get('whereTitle').after(again)
    }
    rail.scrollLeft=0
    arrows()
  }
  short.addEventListener('change',layout)
  new ResizeObserver(arrows).observe(rail)
  rail.addEventListener('scroll',arrows,{passive:true})
  const step=(direction:number)=>rail.scrollBy({
    left:direction*rail.clientWidth*.8,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'
  })
  prev.onclick=()=>step(-1)
  next.onclick=()=>step(1)

  function activate(choice:Choice,setup?:Setup){
    return async()=>{
      let {board,label}=choice
      // A second tab can rename, remove or refresh a map between visits.
      if(board.saved){
        const row=await savedMap(board.saved).catch(()=>undefined)
        if(!row){refresh();return}
        board=asBoard(row);label=row.name
      }
      if(document.body.dataset.state!=='home'||get('home').inert||document.querySelector('dialog[open]'))return
      if(setup)play(board,label,setup)
      else open(board,label)
    }
  }
  function shortcut(choice:Choice,setup:Setup){
    const {look,count}=setup
    const game=activeMode(setup.game)
    const action=count===1?'Play again':'Create room · '+count+' people'
    again.title=[action,look.name,games[game],choice.label].join(' · ')
    again.querySelector('strong')!.textContent=action
    again.querySelector('b')!.textContent=look.name+' · '+games[game]
    again.querySelector('small')!.textContent=choice.label
    again.querySelector('img')!.src=face(look)
    again.onclick=activate(choice,{...setup,game})
  }
  function tile(choice:Choice){
    const b=document.createElement('button')
    b.className='smallMap'
    b.ariaLabel=(choice.star?'Favourite map, ':'Recent map, ')+choice.label
    b.title=b.ariaLabel
    const tag=document.createElement('b'),name=document.createElement('span')
    name.textContent=choice.label
    tag.textContent=choice.star?'★':'Recent'
    if(choice.star)tag.className='starred'
    b.append(miniature(choice.board.town),tag,name)
    b.onclick=activate(choice)
    return b
  }

  let generation=0
  async function refresh(){
    const version=++generation
    if(document.body.dataset.state!=='home')return
    const [saved,recent]=await Promise.all([savedMaps().catch(()=>[]),recentMaps().catch(()=>[])])
    if(version!==generation||document.body.dataset.state!=='home')return
    const choices=new Map<string,Choice>()
    for(const row of saved.filter(m=>m.star).sort((a,b)=>b.added-a.added)){
      const board=asBoard(row)
      choices.set(courseKey(board),{board,label:row.name,star:true})
    }
    again.remove();again.onclick=null
    for(const record of recent){
      let choice:Choice
      if('saved' in record){
        const row=saved.find(m=>m.id===record.saved)
        if(!row)continue
        choice={board:asBoard(row),label:row.name}
      }else choice={board:record.board,label:record.label}
      if(!again.onclick)shortcut(choice,record.setup)
      if(!choices.has(record.id))choices.set(record.id,choice)
    }
    get('picksSteps').hidden=!choices.size
    rail.classList.toggle('hasMaps',choices.size>0)
    const tiles=Array.from(choices.values(),tile)
    // Keep familiar illustrated destinations in the first viewport too.
    rail.replaceChildren(...tiles.slice(0,2),...cities,...tiles.slice(2))
    layout()
  }
  mapChanges.addEventListener('change',refresh)
  window.addEventListener('focus',refresh)
  new MutationObserver(refresh).observe(document.body,{attributes:true,attributeFilter:['data-state']})
  void refresh()
}
