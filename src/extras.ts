import type {SavedBoard,Entry} from '../shared/scores'
import type {Place,Town} from '../shared/types'

export type Board=SavedBoard & {key?:string;invite?:string;place?:Pick<Place,'lat'|'lon'|'via'>;refreshAt?:number;saved?:string}
type Favourite=SavedBoard & {id:string;name:string;place?:Board['place'];added:number;star:boolean}
function storage(){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('sweet-street',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('maps',{keyPath:'id'})
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>resolve(request.result)
  })
}
async function library<T>(fn:(store:IDBObjectStore)=>IDBRequest<T>){
  const db=await storage()
  try{
    return await new Promise<T>((resolve,reject)=>{
      const tx=db.transaction('maps','readwrite')
      const result=fn(tx.objectStore('maps'))
      tx.oncomplete=()=>resolve(result.result)
      tx.onabort=()=>reject(tx.error)
    })
  }finally{db.close()}
}
function node<K extends keyof HTMLElementTagNameMap>(tag:K,text='',css=''){
  const n=document.createElement(tag)
  n.className=css;n.textContent=text
  return n
}
function button(label:string,fn:()=>void,css=''){
  const b=node('button',label,css)
  b.type='button';b.onclick=fn
  return b
}
function panel(heading:string){
  const box=node('dialog','','extraBox card')
  const top=node('header')
  const x=button('×',()=>box.close(),'round')
  x.ariaLabel='Close'
  top.append(node('h2',heading),x)
  box.setAttribute('aria-label',heading)
  box.append(top);document.body.append(box)
  box.onclose=()=>box.remove()
  box.showModal()
  return box
}
const trouble='This browser couldn’t save the change. Check its storage settings and available space.'
function editName(heading:string,old:string,save:(value:string)=>Promise<void>){
  const box=panel(heading)
  const form=node('form'),field=node('input')
  field.value=old.slice(0,48);field.maxLength=48;field.required=true
  field.placeholder='Map name';field.ariaLabel='Map name';field.autocomplete='off'
  const info=node('p','Stored on this device, including the exact map centre.','note')
  const submit=node('button','Save','action gold')
  form.append(field,info,submit);box.append(form)
  field.focus();field.select()
  form.onsubmit=async e=>{
    e.preventDefault()
    if(!field.value.trim())return
    submit.disabled=true
    try{await save(field.value.trim());box.close()}catch{info.textContent=trouble;submit.disabled=false}
  }
}
export function saveMap(board:Board,label:string,onSave:(name:string)=>void){
  editName(board.saved?'Rename map':'Save map',label,async name=>{
    const old=board.saved?await library<Favourite|undefined>(s=>s.get(board.saved!)):undefined
    const data:Favourite={name,id:old?.id??Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
      place:board.place,town:board.town,stamp:board.stamp,star:old?.star??false,added:Date.now()}
    await library(s=>s.put(data))
    board.saved=data.id
    onSave(name)
  })
}
function miniature(town:Town){
  const c=node('canvas')
  c.width=c.height=144
  const ctx=c.getContext('2d')!
  ctx.fillStyle='#9de39e';ctx.fillRect(0,0,144,144)
  ctx.translate(72,72);ctx.scale(72/town.radius,72/town.radius)
  ctx.fillStyle='#87dbff'
  for(const area of town.water){ctx.beginPath();area.forEach(p=>ctx.lineTo(p.x,p.y));ctx.fill()}
  ctx.beginPath()
  for(const road of town.edges){
    const a=town.nodes[road.a],b=town.nodes[road.b]
    ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)
  }
  ctx.lineCap='round';ctx.lineWidth=town.radius/15;ctx.strokeStyle='#fff5c0';ctx.stroke()
  ctx.lineWidth=town.radius/30;ctx.strokeStyle='#ffb62e';ctx.stroke()
  ctx.beginPath();ctx.arc(0,0,town.radius*.105,0,Math.PI*2)
  ctx.fillStyle='#f44574';ctx.fill();ctx.strokeStyle='white';ctx.stroke()
  return c
}
export async function myMaps(open:(board:Board,name:string)=>void){
  const box=panel('My maps')
  const info=node('p','Saved on this device. Favourites come first.','note')
  const search=node('input')
  search.placeholder='Find a saved map';search.ariaLabel=search.placeholder
  const list=node('div','','mapList')
  box.append(info,search,list)
  let records:Favourite[]=[]
  function draw(){
    list.replaceChildren()
    search.hidden=records.length<4&&!search.value
    const found=records.filter(a=>a.name.toLowerCase().includes(search.value.toLowerCase().trim()))
    found.sort((a,b)=>Number(b.star)-Number(a.star)||b.added-a.added)
    if(!found.length)list.append(node('p',records.length?'No matching map.':'Build a town, then tap Save map beside its name.','emptyNote'))
    for(const entry of found){
      const row=node('article'),description=node('div')
      const launch=button('',()=>{
        box.close()
        open({town:entry.town,place:entry.place,stamp:entry.stamp,saved:entry.id},entry.name)
      },'mapItem')
      launch.ariaLabel='Load '+entry.name
      description.append(node('strong',entry.name),node('small',2*entry.town.radius+' m · '+new Date(entry.added).toLocaleDateString()))
      launch.append(miniature(entry.town),description,node('b','Play ›'))
      const actions=node('div','','mapTools')
      const star=button(entry.star?'★ Favourite':'☆ Favourite',async()=>{
        try{await library(s=>s.put({...entry,star:!entry.star}));entry.star=!entry.star;draw()}catch{info.textContent=trouble}
      })
      star.setAttribute('aria-pressed',String(entry.star))
      const rename=button('Rename',()=>editName('Rename map',entry.name,async name=>{
        await library(s=>s.put({...entry,name}));entry.name=name;draw()
      }))
      const remove=button('Delete',()=>{
        const confirm=panel('Delete map?')
        confirm.append(node('p','Remove “'+entry.name+'” from this device?'),button('Keep it',()=>confirm.close(),'action ice'),
          button('Delete map',async()=>{
            try{await library(s=>s.delete(entry.id));records=records.filter(m=>m!==entry);draw();confirm.close()}
            catch{info.textContent=trouble;confirm.close()}
          },'text'))
      })
      actions.append(star,rename,remove)
      row.append(launch,actions);list.append(row)
    }
  }
  search.oninput=draw
  try{records=await library(s=>s.getAll());draw()}catch{search.hidden=true;info.textContent=trouble}
}
export function rankings(load:(mode:number)=>Promise<Entry[]>,mode=1,posted?:Entry[]){
  const box=panel('Global leaderboard')
  const tabs=node('div','','rankTabs'),list=node('ol','','ranks')
  const desc=node('p','Most time wearing the crown · Top 25','note')
  let token=0
  async function choose(category:number,data?:Entry[]){
    const id=++token
    Array.from(tabs.children).forEach((t,i)=>t.setAttribute('aria-pressed',String(category===i+1)))
    list.replaceChildren(node('li','Loading scores…','emptyNote'))
    try{
      const entries=data??await load(category)
      if(id!==token||!box.open)return
      list.replaceChildren()
      if(!entries.length)list.append(node('li','Finish a race and post your time to take the first spot!','emptyNote'))
      let rank=1
      for(const [i,entry] of entries.entries()){
        if(i&&entry.points!==entries[i-1].points)rank=i+1
        const row=node('li')
        row.dataset.rank=String(rank)
        row.append(node('b',String(rank)),node('strong',entry.name),node('span',(entry.points/100).toFixed(2)+'s'))
        list.append(row)
      }
      list.scrollTop=0
    }catch{
      if(id===token)list.replaceChildren(node('li','Can’t reach the leaderboard.','emptyNote'),button('Try again',()=>choose(category),'action ice'))
    }
  }
  ;['Solo','2 players','3 players','4 players'].forEach((s,i)=>tabs.append(button(s,()=>choose(i+1))))
  box.append(desc,tabs,list)
  void choose(mode,posted)
}
