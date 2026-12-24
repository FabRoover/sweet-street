import { choices, cleanLook, defaultLook, type Look } from '../shared/look'
import { imagine, speciesLook } from '../shared/runner-ideas'
import { portrait } from './portrait'
import './creator.css'

const shelf='sweetstreet.runners.v1'
type Part=keyof typeof choices
type Ink='skin'|'hairColor'|'eyes'|'color'|'accent'
type Revision={look:Look,idea:string}
const parts:Record<Part,string>={species:'Character',outfit:'Outfit',hair:'Hair style',hat:'Headwear',glasses:'Glasses'}
const inks:Record<Ink,string>={skin:'Skin',hairColor:'Hair',eyes:'Eyes',color:'Outfit',accent:'Extras'}
const labels:Record<string,string>={
  human:'Human',none:'None',puffs:'Curly puffs',spikes:'Spiky',hero:'Superhero',wizard:'Wizard hat',shades:'Sunglasses'
}
const names=(s:string)=>labels[s]??s.charAt(0).toUpperCase()+s.slice(1)
const examples=[
  'A space cat in a purple hoodie with headphones',
  'A mermaid with long blue hair and green eyes',
  'A little red dragon in a golden cape',
  'A fluffy white bunny with a pink bow and round glasses',
  'A dancing fox with an emerald dress and a tiara',
  'A skateboarding robot with sunglasses',
  'A mint alien with a violet hat and blue overalls',
  'A rainbow bear with headphones and purple fur',
  'A wizard with brown skin, spiky hair and a blue hat',
]
const edits=['Add a yellow bow','Give them sunglasses','Make the outfit teal','Try a red cape','Give them blue eyes','Remove the hat']
const icons:Record<string,string>={
  magic:'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2Z M4.5 2v5m-2.5-2.5h5M19.5 17v5M17 19.5h5',
  edit:'M3 6h18M3 12h18M3 18h18M8 4v4m8 2v4m-9 2v4',
  heart:'M12 21S2 15 2 8.5A5.5 5.5 0 0 1 12 5.4 5.5 5.5 0 0 1 22 8.5C22 15 12 21 12 21Z',
  undo:'M8 4 3 9l5 5M3 9h12a6 6 0 0 1 0 12h-3',
  redo:'m16 4 5 5-5 5m5-5H9a6 6 0 0 0 0 12h3',
  close:'M5 5l14 14M19 5 5 19',
  shuffle:'M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2c2 0 3-1 4.5-3M14 9c1.7-2 3-3 5-3h2m-3-3 3 3-3 3',
  check:'M3 12l6 6L21 6',
  bin:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 5v5m4-5v5',
  zoom:'M7 10h6m-3-3v6m5 2 6 6M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
}
const icon=(name:string)=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>'

function loadShelf():Look[]{
  try{
    const raw=JSON.parse(localStorage.getItem(shelf)??'[]')
    return Array.isArray(raw)?raw.map(cleanLook).filter((x):x is Look=>x!==null):[]
  }catch{return []}
}

function markup(){
  const fields=(Object.keys(parts) as Part[]).map(k=>
    '<label class="cr-field">'+parts[k]+'<select data-part="'+k+'">'+
    choices[k].map(v=>'<option value="'+v+'">'+names(v)+'</option>').join('')+'</select></label>')
  const paints=(Object.keys(inks) as Ink[]).map(k=>
    '<label><input type="color" data-ink="'+k+'"><span>'+inks[k]+'</span></label>')
  return [
    '<header><h2 id="cr-title">'+icon('magic')+' Character studio</h2>',
    '<button type="button" id="cr-close" aria-label="Close character studio">'+icon('close')+'</button></header>',
    '<div class="cr-main">',
    '<section class="cr-preview" aria-label="Character preview">',
    '<button id="cr-zoom" title="Switch between face and full body" aria-label="Zoom in on character"><img id="cr-image" alt=""><span>'+icon('zoom')+'</span></button>',
    '<div class="cr-person">',
    '<label class="cr-field" for="cr-name">Nickname <small>Only on this device</small></label>',
    '<input id="cr-name" maxlength="16" autocomplete="off" spellcheck="false" placeholder="Runner name">',
    '<div class="cr-history">',
    '<button id="cr-undo" title="Undo" aria-label="Undo last change">'+icon('undo')+'</button>',
    '<button id="cr-random" title="Surprise me">'+icon('shuffle')+' Mix it up</button>',
    '<button id="cr-redo" title="Redo" aria-label="Redo last change">'+icon('redo')+'</button>',
    '</div></div></section>',
    '<section class="cr-editor" aria-label="Customise your character">',
    '<div class="cr-tabs" role="tablist" aria-label="Design tools">',
    '<button role="tab" id="cr-prompt" aria-controls="cr-ai">'+icon('magic')+' AI</button>',
    '<button role="tab" id="cr-adjust" aria-controls="cr-style">'+icon('edit')+' Style</button>',
    '<button role="tab" id="cr-library" aria-controls="cr-saved">'+icon('heart')+' Saved <span id="cr-count"></span></button></div>',
    '<div class="cr-sheet">',
    '<section role="tabpanel" id="cr-ai" aria-labelledby="cr-prompt">',
    '<form id="cr-form"><label class="cr-heading" id="cr-invite" for="cr-text">Who do you want to be?</label>',
    '<textarea id="cr-text" rows="3" maxlength="420" enterkeyhint="go" autocomplete="off" spellcheck="false" placeholder="A space cat in a purple hoodie with headphones…"></textarea>',
    '<button id="cr-create" class="action ice">'+icon('magic')+' <span>Create look</span></button></form>',
    '<div class="cr-try"><b>Try an idea</b><button id="cr-more">More ideas '+icon('shuffle')+'</button></div>',
    '<div id="cr-examples"></div>',
    '<p class="cr-help">The AI mixes 8 character types, clothes, hair, colours and extras. It works best in English. Your prompts stay on this device.</p>',
    '</section>',
    '<section role="tabpanel" id="cr-style" aria-labelledby="cr-adjust" hidden>',
    '<div class="cr-parts">'+fields.join('')+'</div>',
    '<h3>Tap a colour to change it</h3><div class="cr-inks">'+paints.join('')+'</div>',
    '</section>',
    '<section role="tabpanel" id="cr-saved" aria-labelledby="cr-library" hidden>',
    '<h3>Your runners</h3><p class="cr-help">Saved in this browser. Choose one to edit or play.</p>',
    '<div id="cr-list"></div></section>',
    '</div></section></div>',
    '<p id="cr-notice" role="status" aria-live="polite"></p>',
    '<footer><button id="cr-reset" class="text"></button>',
    '<button id="cr-save" class="action ice">'+icon('heart')+' Save</button>',
    '<button id="cr-apply" class="action gold">'+icon('check')+' Use runner</button></footer>'
  ].join('')
}

export async function createRunner(initial:Look|null,seat:number):Promise<Look|null|undefined>{
  const dialog=document.createElement('dialog')
  dialog.className='cr-studio'
  dialog.setAttribute('aria-labelledby','cr-title')
  dialog.innerHTML=markup()
  const el=<T extends HTMLElement=HTMLElement>(id:string)=>dialog.querySelector<T>('#cr-'+id)!
  const input=el<HTMLInputElement>('name'),prompt=el<HTMLTextAreaElement>('text')
  const art=el<HTMLImageElement>('image'),notice=el('notice')
  const selects=dialog.querySelectorAll<HTMLSelectElement>('[data-part]')
  const colours=dialog.querySelectorAll<HTMLInputElement>('[data-ink]')
  const tabs=[...dialog.querySelectorAll<HTMLButtonElement>('[role=tab]')]
  const original=defaultLook(seat)
  let saved=loadShelf()
  let look=cleanLook(initial)??{...original}
  let zoomed=false,exampleIndex=0,editing=!!initial,idea=''
  const undo:Revision[]=[],redo:Revision[]=[]
  const same=(a:Look,b:Look)=>JSON.stringify(a)===JSON.stringify(b)
  const tell=(text:string)=>{notice.textContent=text}
  const field=(k:Ink)=>k==='hairColor'&&look.species!=='human'?'Details':
    k==='skin'&&look.species!=='human'?'Body':inks[k]

  function draw(){
    input.value=look.name
    art.src=portrait(look,!zoomed)
    art.alt=look.name+', '+look.species+' in '+names(look.outfit).toLowerCase()
    el('zoom').setAttribute('aria-label',zoomed?'Show full body':'Zoom in on character')
    el<HTMLButtonElement>('undo').disabled=!undo.length
    el<HTMLButtonElement>('redo').disabled=!redo.length
    for(const select of selects){
      const k=select.dataset.part as Part
      select.value=look[k]
      select.parentElement!.hidden=k==='hair'&&look.species!=='human'
    }
    for(const ink of colours){
      const k=ink.dataset.ink as Ink
      ink.value=look[k]
      ink.nextElementSibling!.textContent=field(k)
    }
    el('count').textContent=saved.length?String(saved.length):''
    el('reset').textContent='Use '+original.name
    el('invite').textContent=editing?'What would you like to change?':'Who do you want to be?'
    el('create').querySelector('span')!.textContent=editing?'Update look':'Create look'
    prompt.placeholder=editing?'Give me round glasses and a yellow bow…':examples[0]+'…'
  }
  function apply(value:Look,text='',source=''){
    const next=cleanLook(value)
    if(!next||same(look,next))return false
    undo.push({look,idea})
    if(undo.length>50)undo.shift()
    redo.length=0
    look=next
    idea=source
    editing=true
    tell(text)
    draw()
    return true
  }
  function move(from:Revision[],to:Revision[]){
    const item=from.pop()
    if(!item)return
    to.push({look,idea})
    const last=idea
    ;({look,idea}=item)
    if(!prompt.value&&from===undo&&last)prompt.value=last
    if(from===redo&&prompt.value===idea)prompt.value=''
    editing=!!initial||!!undo.length
    tell(from===undo?'Undone.':'Redone.')
    draw()
    suggestions()
  }
  el('undo').onclick=()=>move(undo,redo)
  el('redo').onclick=()=>move(redo,undo)
  el('zoom').onclick=()=>{zoomed=!zoomed;draw()}
  function readName(){
    const typed=input.value.trim()
    if(typed===look.name){input.value=look.name;return true}
    const value=cleanLook({...look,name:typed})
    if(!value){
      tell('Pick a nickname of 1–16 letters or numbers. Spaces and hyphens are OK.')
      input.focus()
      return false
    }
    apply(value)
    return true
  }
  input.onchange=readName
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(readName())input.blur()}}
  for(const select of selects)select.onchange=()=>{
    const k=select.dataset.part as Part
    const next=k==='species'?speciesLook(look,select.value as Look['species']):{...look,[k]:select.value}
    apply(next)
  }
  for(const ink of colours){
    ink.onchange=()=>apply({...look,[ink.dataset.ink!]:ink.value})
  }

  function suggestions(){
    const pool=editing?[...edits,...examples]:examples
    el('examples').replaceChildren()
    for(let i=0;i<2;i++){
      const text=pool[(exampleIndex+i)%pool.length]
      const b=document.createElement('button')
      b.textContent=text
      b.onclick=()=>{prompt.value=text;generate()}
      el('examples').append(b)
    }
  }
  function generate(){
    const text=prompt.value.trim()
    if(!text){tell('Write an idea or pick one of the examples.');prompt.focus();return}
    if(!readName())return
    const result=imagine(look,text)
    if(!result.changed.length){
      tell('No change yet. Try a colour, an outfit or a different character type.')
      return
    }
    const message=result.style?'I tried a '+result.style.toLowerCase()+' look. Edit it or undo.':
      'Look updated. Describe another change or fine-tune it in Style.'
    apply(result.look,message,text)
    prompt.value=''
    prompt.blur()
    exampleIndex=0
    suggestions()
  }
  el<HTMLFormElement>('form').onsubmit=e=>{e.preventDefault();generate()}
  prompt.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!e.shiftKey){e.preventDefault();generate()}}
  el('more').onclick=()=>{exampleIndex+=2;suggestions()}
  let lastMix=-1
  el('random').onclick=()=>{
    const i=(lastMix+1+Math.floor(Math.random()*(examples.length-1)))%examples.length
    lastMix=i
    const result=imagine({...original,name:look.name},examples[i])
    apply(result.look,examples[i],examples[i])
    suggestions()
  }

  function store(list:Look[]){
    try{
      localStorage.setItem(shelf,JSON.stringify(list))
      saved=list
      el('count').textContent=saved.length?String(saved.length):''
      return true
    }catch{
      tell('This browser couldn’t save changes. You can still use this runner.')
      return false
    }
  }
  function library(confirm=-1){
    const list=el('list')
    list.replaceChildren()
    if(!saved.length){
      list.textContent='Tap Save below to keep your first look here.'
      return
    }
    saved.forEach((savedLook,i)=>{
      const row=document.createElement('div'),load=document.createElement('button'),remove=document.createElement('button')
      const thumbnail=new Image()
      thumbnail.src=portrait(savedLook)
      thumbnail.alt=''
      const name=document.createElement('span')
      name.textContent=savedLook.name
      load.append(thumbnail,name)
      load.onclick=()=>{
        apply(savedLook)
        prompt.value=''
        editing=true
        draw()
        openTab(0)
        tell('Loaded '+savedLook.name+'. Save any edits as a new look.')
      }
      const confirming=i===confirm
      remove.setAttribute('aria-label',(confirming?'Confirm delete ':'Delete ')+savedLook.name)
      if(confirming)remove.textContent='Delete?'
      else remove.innerHTML=icon('bin')
      remove.onclick=()=>{
        if(!confirming){
          library(i)
          list.children[i].querySelectorAll('button')[1].focus()
        }else if(store(saved.filter((_,j)=>i!==j))){
          library()
          tell('Removed '+savedLook.name+' from this browser.')
        }
      }
      row.append(load,remove)
      list.append(row)
    })
  }
  function openTab(i:number){
    tabs.forEach((t,j)=>{
      t.setAttribute('aria-selected',String(i===j))
      t.tabIndex=i===j?0:-1
      dialog.querySelector<HTMLElement>('#'+t.getAttribute('aria-controls'))!.hidden=i!==j
    })
    if(i===2)library()
    if(i===0)suggestions()
    tell('')
    dialog.querySelector('.cr-sheet')!.scrollTop=0
  }
  tabs.forEach((b,i)=>{
    b.onclick=()=>openTab(i)
    b.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
      const j=e.key==='Home'?0:e.key==='End'?2:(i+(e.key==='ArrowLeft'?2:1))%3
      e.preventDefault()
      openTab(j)
      tabs[j].focus()
    }
  })
  el('save').onclick=()=>{
    if(!readName())return
    if(saved.some(x=>same(x,look))){tell('This look is already in Saved.');return}
    if(store([look,...saved])){
      if(!el('saved').hidden)library()
      tell(look.name+' is in Saved on this device.')
    }
  }
  return new Promise<Look|null|undefined>(resolve=>{
    const done=(value:Look|null|undefined)=>{
      dialog.close()
      dialog.remove()
      resolve(value)
    }
    el('apply').onclick=()=>{if(readName())done({...look})}
    el('close').onclick=()=>done(undefined)
    el('reset').onclick=()=>done(null)
    dialog.oncancel=e=>{e.preventDefault();done(undefined)}
    // Keep typing, arrow keys and Escape out of the game controls.
    dialog.onkeydown=e=>e.stopPropagation()
    dialog.onkeyup=e=>e.stopPropagation()
    document.body.append(dialog)
    openTab(0)
    draw()
    dialog.showModal()
    tabs[0].focus({preventScroll:true})
  })
}
