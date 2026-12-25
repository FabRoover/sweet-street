import { choices, cleanLook, defaultLook, lookKey, type Look } from '../shared/look'
import { imagine, speciesLook } from '../shared/runner-ideas'
import { portrait } from './portrait'
import { loadShelf } from './characters'
import './creator.css'

const shelf='sweetstreet.runners.v1'
type Part=keyof typeof choices
type Ink='skin'|'hairColor'|'eyes'|'color'|'accent'
type Revision={look:Look,idea:string,copy:boolean}
const parts:Record<Part,string>={species:'Character',outfit:'Outfit',hair:'Hair style',hat:'Headwear',glasses:'Glasses'}
const inks:Record<Ink,string>={skin:'Skin',hairColor:'Hair',eyes:'Eyes',color:'Outfit',accent:'Extras'}
const labels:Record<string,string>={
  human:'Human',none:'None',puffs:'Curly puffs',spikes:'Spiky',hero:'Superhero',wizard:'Wizard hat',shades:'Sunglasses'
}
const names=(s:string)=>labels[s]??s.charAt(0).toUpperCase()+s.slice(1)
type Idea=[label:string,prompt:string]
const examples:Idea[]=[
  ['Space cat','A space cat in a purple hoodie with headphones'],
  ['Royal fox','A dancing fox with an emerald dress and a tiara'],
  ['Fire dragon','A little red dragon in a golden cape'],
  ['Pink bunny','A fluffy white bunny with a pink bow and round glasses'],
  ['Skater bot','A skateboarding robot with sunglasses'],
  ['Mint alien','A mint alien with a violet hat and blue overalls'],
  ['DJ bear','A rainbow bear with headphones and purple fur'],
  ['Wizard','A wizard with brown skin, spiky hair and a blue hat'],
  ['Superhero','A superhero with long blue hair, a pink cape and green eyes']
]
const edits:Idea[]=[
  ['Yellow bow','Add a yellow bow'],['Shades','Give them sunglasses'],['Teal outfit','Make the outfit teal'],
  ['Red cape','Try a red cape'],['Green eyes','Give them green eyes'],['Headphones','Add headphones']
]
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

function markup(){
  const fields=(Object.keys(parts) as Part[]).map(k=>
    '<label class="cr-field">'+parts[k]+'<select data-part="'+k+'">'+
    choices[k].map(v=>'<option value="'+v+'">'+names(v)+'</option>').join('')+'</select></label>')
  const paints=(Object.keys(inks) as Ink[]).map(k=>
    '<label><input type="color" data-ink="'+k+'"><span>'+inks[k]+'</span></label>')
  return [
    '<header><h2 id="cr-title">'+icon('magic')+'<span id="cr-mode"></span></h2>',
    '<button type="button" id="cr-close" aria-label="Close character studio">'+icon('close')+'</button></header>',
    '<div class="cr-main">',
    '<section class="cr-preview" aria-label="Character preview">',
    '<button id="cr-zoom" title="Switch between face and full body" aria-label="Zoom in on character"><img id="cr-image" alt=""><span>'+icon('zoom')+'</span></button>',
    '<div class="cr-person">',
    '<label class="cr-field" for="cr-name">Character name</label>',
    '<input id="cr-name" aria-describedby="cr-private" maxlength="16" autocomplete="off" spellcheck="false" placeholder="Character name">',
    '<small id="cr-private">Only you see this name.</small>',
    '<div class="cr-history">',
    '<button id="cr-undo" title="Undo" aria-label="Undo last change">'+icon('undo')+'</button>',
    '<button id="cr-random" title="Surprise me">'+icon('shuffle')+' Surprise me</button>',
    '<button id="cr-redo" title="Redo" aria-label="Redo last change">'+icon('redo')+'</button>',
    '</div></div></section>',
    '<section class="cr-editor" aria-label="Customise your character">',
    '<div class="cr-tabs" role="tablist" aria-label="Design tools">',
    '<button role="tab" id="cr-prompt" aria-controls="cr-ai">'+icon('magic')+' AI maker</button>',
    '<button role="tab" id="cr-adjust" aria-controls="cr-style">'+icon('edit')+' Customise</button>',
    '<button role="tab" id="cr-library" aria-controls="cr-saved">'+icon('heart')+' Saved <span id="cr-count"></span></button></div>',
    '<div class="cr-sheet">',
    '<section role="tabpanel" id="cr-ai" aria-labelledby="cr-prompt">',
    '<form id="cr-form"><label class="cr-heading" id="cr-invite" for="cr-text">Who do you want to be?</label>',
    '<textarea id="cr-text" rows="3" maxlength="420" enterkeyhint="go" autocomplete="off" spellcheck="false" placeholder="A space cat in a purple hoodie with headphones…"></textarea>',
    '<button id="cr-create" class="action ice">'+icon('magic')+' <span>Create look</span></button></form>',
    '<div class="cr-try"><h3 id="cr-ideas">Try an idea</h3><button id="cr-more">More ideas '+icon('shuffle')+'</button></div>',
    '<div id="cr-examples"></div>',
    '<p class="cr-help"><span>Try a human, cat, bunny, fox, bear, dragon, robot or alien. AI works best in English. </span>Your ideas stay on this device.</p>',
    '</section>',
    '<section role="tabpanel" id="cr-style" aria-labelledby="cr-adjust" hidden>',
    '<div class="cr-parts">'+fields.join('')+'</div>',
    '<h3>Tap a colour to change it</h3><div class="cr-inks">'+paints.join('')+'</div>',
    '<p class="cr-help">Extras share one colour. Changing a cap can change the shoes too.</p>',
    '</section>',
    '<section role="tabpanel" id="cr-saved" aria-labelledby="cr-library" hidden>',
    '<h3>Edit saved characters</h3><p class="cr-help">Edit a copy or choose a character to play as. Your originals stay in this browser.</p>',
    '<div id="cr-list"></div><button id="cr-reset" class="text"></button></section>',
    '</div></section></div>',
    '<p id="cr-notice" role="status" aria-live="polite"></p>',
    '<footer><button id="cr-save" class="action ice">'+icon('heart')+'<span>Save for later</span></button>',
    '<button id="cr-apply" class="action gold">'+icon('check')+'<span>Choose <span class="cr-this">this </span>character</span></button></footer>'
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
  // The AI can revise a new design before it has ever been saved.
  // Only edits to an existing character need a separate copy.
  let copy=!!initial
  const undo:Revision[]=[],redo:Revision[]=[]
  const same=(a:Look,b:Look)=>JSON.stringify(a)===JSON.stringify(b)
  const tell=(text:string)=>{notice.textContent=text}
  const field=(k:Ink)=>k==='hairColor'&&look.species!=='human'?'Details':
    k==='skin'&&look.species!=='human'?'Body':inks[k]

  function savedButton(){
    const stored=input.value.trim()===look.name&&saved.some(x=>same(x,look))
    const button=el<HTMLButtonElement>('save')
    el('mode').textContent=copy?'Edit character':'Create a character'
    button.querySelector('span')!.textContent=stored?'Saved!':copy?'Save a copy':'Save for later'
    button.classList.toggle('stored',stored)
  }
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
    el('reset').textContent='Choose the original '+original.name
    el('invite').textContent=editing?'What would you like to change?':'Describe your character'
    el('ideas').textContent=editing?'Quick changes':'Tap an idea'
    el('create').querySelector('span')!.textContent=editing?'Apply changes':'Create with AI'
    prompt.placeholder=editing?'Give me round glasses and a yellow bow…':'A fluffy blue bunny with a pink bow…'
    savedButton()
    if(!el('ai').hidden)suggestions()
  }
  function apply(value:Look,text='',source=''){
    const next=cleanLook(value)
    if(!next||same(look,next))return false
    undo.push({look,idea,copy})
    if(undo.length>50)undo.shift()
    redo.length=0
    look=next
    idea=source
    if(saved.some(x=>same(x,next)))copy=true
    if(lookKey(value)!==lookKey(original))editing=true
    tell(text)
    draw()
    return true
  }
  function move(from:Revision[],to:Revision[]){
    const item=from.pop()
    if(!item)return
    to.push({look,idea,copy})
    const last=idea
    ;({look,idea,copy}=item)
    if(!prompt.value&&from===undo&&last)prompt.value=last
    if(from===redo&&prompt.value===idea)prompt.value=''
    editing=!!initial||lookKey(look)!==lookKey(original)
    tell(from===undo?'Undone.':'Redone.')
    draw()
  }
  el('undo').onclick=()=>move(undo,redo)
  el('redo').onclick=()=>move(redo,undo)
  el('zoom').onclick=()=>{zoomed=!zoomed;draw()}
  function readName(){
    const typed=input.value.trim()
    if(typed===look.name){input.value=look.name;return true}
    const value=cleanLook({...look,name:typed})
    if(!value){
      tell('Give your character a name of up to 16 letters or numbers.')
      input.focus()
      return false
    }
    apply(value)
    return true
  }
  input.oninput=savedButton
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

  let lastIdeas=''
  function suggestions(){
    const key=lookKey(look)+'/'+editing+'/'+exampleIndex
    if(key===lastIdeas)return
    lastIdeas=key
    const pool=editing?edits:examples
    el('examples').replaceChildren()
    for(let i=0;i<pool.length&&el('examples').childElementCount<3;i++){
      const [label,text]=pool[(exampleIndex+i)%pool.length]
      const preview=imagine(look,text).look
      if(same(preview,look))continue
      const b=document.createElement('button')
      const image=new Image()
      image.alt='';image.src=portrait(preview)
      b.title=text
      b.append(image,label)
      b.onclick=()=>{prompt.value=text;generate(label)}
      el('examples').append(b)
    }
  }
  function generate(label?:string){
    const text=prompt.value.trim()
    if(!text){tell('Write an idea or pick one of the examples.');prompt.focus();return}
    if(!readName())return
    const result=imagine(look,text)
    if(!result.changed.length){
      tell('No change yet. Try a colour, an outfit or a different character type.')
      return
    }
    exampleIndex=0
    // A freshly made character can have a useful label immediately, while
    // edits and any names a player has typed always keep their own name.
    if(!editing&&result.look.name===original.name&&look.name===original.name){
      if(label)result.look.name=label
      else if(result.look.species!==original.species)result.look.name=names(result.look.species)
    }
    apply(result.look,copy?'Save a copy to keep both versions.':'Save for later or choose this character to play.',text)
    prompt.value=''
    prompt.blur()
  }
  el<HTMLFormElement>('form').onsubmit=e=>{e.preventDefault();generate()}
  prompt.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!e.shiftKey){e.preventDefault();generate()}}
  el('more').onclick=()=>{exampleIndex+=3;suggestions()}
  let lastMix=-1
  el('random').onclick=()=>{
    const i=(lastMix+1+Math.floor(Math.random()*(examples.length-1)))%examples.length
    lastMix=i
    const text=examples[i][1]
    const result=imagine({...original,name:look.name},text)
    if(!editing&&look.name===original.name)result.look.name=examples[i][0]
    apply(result.look,text,text)
  }

  function store(list:Look[]){
    try{
      localStorage.setItem(shelf,JSON.stringify(list))
      saved=list
      if(saved.some(x=>same(x,look)))copy=true
      savedButton()
      el('count').textContent=saved.length?String(saved.length):''
      return true
    }catch{
      tell('Couldn’t save here. You can still choose this character.')
      return false
    }
  }
  function library(confirm=-1){
    const list=el('list')
    list.replaceChildren()
    if(!saved.length){
      list.textContent='Save a character to see it here.'
      return
    }
    saved.forEach((savedLook,i)=>{
      const row=document.createElement('div'),load=document.createElement('button'),remove=document.createElement('button'),use=document.createElement('button')
      const thumbnail=new Image()
      thumbnail.src=portrait(savedLook)
      thumbnail.alt=''
      const name=document.createElement('span')
      name.textContent=savedLook.name
      const edit=document.createElement('small')
      edit.textContent='Edit'
      name.append(edit)
      load.append(thumbnail,name)
      load.setAttribute('aria-label','Edit '+savedLook.name)
      use.textContent='Choose'
      use.className='cr-use'
      use.setAttribute('aria-label','Choose '+savedLook.name)
      use.onclick=()=>done({...savedLook})
      load.onclick=()=>{
        apply(savedLook)
        prompt.value=''
        editing=true
        draw()
        openTab(0)
        tell('Editing '+savedLook.name+'. Saving creates a new copy.')
      }
      const confirming=i===confirm
      remove.setAttribute('aria-label',(confirming?'Confirm delete ':'Delete ')+savedLook.name)
      if(confirming)remove.textContent='Delete?'
      else remove.innerHTML=icon('bin')
      remove.onclick=()=>{
        if(!confirming){
          library(i)
          list.children[i].querySelectorAll('button')[2].focus()
        }else if(store(saved.filter((_,j)=>i!==j))){
          library()
          tell('Removed '+savedLook.name+' from this browser.')
        }
      }
      row.append(load,use,remove)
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
  function ready(){
    if(!el('ai').hidden&&prompt.value.trim()&&prompt.value!==redo.at(-1)?.idea){
      tell('Tap '+el('create').textContent+' to see your idea first.')
      el('create').focus()
      return false
    }
    return readName()
  }
  el('save').onclick=()=>{
    if(!ready())return
    if(saved.some(x=>same(x,look))){tell('This character is already saved.');return}
    if(store([look,...saved])){
      if(!el('saved').hidden)library()
      tell(look.name+' saved here. Choose this character to play.')
    }
  }
  let done:(value:Look|null|undefined)=>void
  return new Promise<Look|null|undefined>(resolve=>{
    done=(value:Look|null|undefined)=>{
      dialog.close()
      dialog.remove()
      resolve(value)
    }
    el('apply').onclick=()=>{if(ready())done({...look})}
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
