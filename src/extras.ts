import {compareRanks,survivalTime,type SavedBoard,type Entry} from '../shared/scores'
import type {Place,Town} from '../shared/types'
import type {GameMode} from '../shared/play'
import {games} from './modes'
import {guestImage} from './portrait'
import {terrainVersion,validTerrain} from '../shared/terrain'
import {hasRoofData} from './saved-refresh'
import {clearRecent,forgetCourse,linkSaved,mapsChanged,recentMaps} from './home-history'
import './rankings.css'

type StoredMap=SavedBoard & {place?:Pick<Place,'lat'|'lon'|'via'>;buildingCheck?:{version:number;at:number}}
export type Board=StoredMap & {key?:string;invite?:string;refreshAt?:number;saved?:string}
export type Favourite=StoredMap & {id:string;name:string;added:number;star:boolean}
export const savedMaps=()=>library<Favourite[]>(s=>s.getAll())
export const savedMap=(id:string)=>library<Favourite|undefined>(s=>s.get(id))
export function asBoard(row:Favourite):Board{
  return {town:row.town,place:row.place,stamp:row.stamp,saved:row.id,buildingCheck:row.buildingCheck}
}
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
// A second tab may rename, star, delete or refresh a map while the first
// has an old dialog open. Patch the latest record in one transaction.
async function updateMap(id:string,patch:(current:Favourite)=>Partial<Favourite>|undefined){
  let updated:Favourite|undefined
  await library(store=>{
    const read=store.get(id)
    read.onsuccess=()=>{
      if(!read.result)return
      const delta=patch(read.result)
      if(!delta)return
      updated={...read.result,...delta}
      store.put(updated)
    }
    return read
  })
  return updated
}
const pending=new Map<string,Promise<Favourite|undefined>>()
const buildingVersion=3+terrainVersion // recheck missing landmark outlines on next open
export async function refreshMap(board:Board,fetchUpdate:()=>Promise<SavedBoard|undefined>){
  const {saved:id,stamp,buildingCheck:check}=board
  if(!id)return
  const age=Date.now()-(check?.at??0)
  const terrain=board.town.scenery?.terrain
  const complete=hasRoofData(board.town)&&validTerrain(terrain)&&terrain.version===terrainVersion
  if(check?.version===buildingVersion&&age>=0&&age<(complete?86400000:900000))return
  const key=id+':'+(stamp??'')
  const waiting=pending.get(key)
  if(waiting)return waiting
  const request=fetchUpdate().then(next=>{
    if(!next?.stamp)return
    return updateMap(id,old=>{
      if(old.stamp!==stamp||old.buildingCheck?.at!==check?.at)return
      return {town:next.town,stamp:next.stamp,buildingCheck:{version:buildingVersion,at:Date.now()}}
    })
  }).finally(()=>pending.delete(key))
  pending.set(key,request)
  return request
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
    if(board.saved){
      if(!await updateMap(board.saved,()=>({name})))throw Error('Map removed')
    }else{
      const data:Favourite={name,id:Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
        place:board.place,town:board.town,stamp:board.stamp,star:false,added:Date.now()}
      await library(s=>s.add(data))
      board.saved=data.id
      await linkSaved(board).catch(()=>{})
    }
    mapsChanged()
    onSave(name)
  })
}
export function miniature(town:Town){
  const c=node('canvas')
  c.width=c.height=144
  const ctx=c.getContext('2d')!
  ctx.fillStyle='#9de39e';ctx.fillRect(0,0,144,144)
  ctx.translate(72,72);ctx.scale(72/town.radius,72/town.radius)
  ctx.fillStyle='#87dbff'
  for(const [i,area] of town.water.entries()){
    ctx.beginPath()
    for(const ring of [area,...town.waterHoles?.[i]??[]]){
      ring.forEach((p,j)=>j?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y))
      ctx.closePath()
    }
    ctx.fill('evenodd')
  }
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
export type LibraryPosition={query:string;scroll:number}
export async function myMaps(open:(board:Board,name:string,position:LibraryPosition)=>void,position?:LibraryPosition){
  const box=panel('My maps')
  const info=node('p','Saved on this device. Hills, buildings and roofs update when you open a map online.','note')
  const search=node('input')
  search.placeholder='Find a saved map';search.ariaLabel=search.placeholder
  search.value=position?.query??''
  const list=node('div','','mapList')
  const clear=button('Clear recent maps',()=>{
    const check=panel('Clear recent maps?')
    check.append(node('p','This also removes the last game shortcut. Your saved maps and favourites stay.'),
      button('Keep them',()=>check.close(),'action ice'),button('Clear recent maps',async()=>{
        try{await clearRecent();clear.hidden=true}catch{info.textContent=trouble}
        check.close()
      },'clearRecent'))
  },'clearRecent')
  clear.hidden=true
  box.append(info,search,list,clear)
  void recentMaps().then(rows=>clear.hidden=!rows.length).catch(()=>{})
  let records:Favourite[]=[]
  function draw(){
    list.replaceChildren()
    search.hidden=records.length<4&&!search.value
    const found=records.filter(a=>a.name.toLowerCase().includes(search.value.toLowerCase().trim()))
    found.sort((a,b)=>Number(b.star)-Number(a.star)||b.added-a.added)
    if(!found.length)list.append(node('p',records.length?'No matching map.':'Build a town, then tap Save beside its name.','emptyNote'))
    for(const entry of found){
      const row=node('article'),description=node('div')
      const launch=button('',async()=>{
        try{
          const row=await savedMap(entry.id)
          if(!box.open)return
          if(!row){records=records.filter(m=>m!==entry);draw();return}
          const at={query:search.value,scroll:list.scrollTop}
          box.close()
          open(asBoard(row),row.name,at)
        }catch{info.textContent=trouble}
      },'mapItem')
      launch.ariaLabel='Open map '+entry.name
      description.append(node('strong',entry.name),node('small',2*entry.town.radius+' m · '+new Date(entry.added).toLocaleDateString()))
      launch.append(miniature(entry.town),description,node('b','Open map ›'))
      const actions=node('div','','mapTools')
      const star=button(entry.star?'★ Favourite':'☆ Favourite',async()=>{
        try{
          const row=await updateMap(entry.id,()=>({star:!entry.star}))
          if(row)Object.assign(entry,row)
          draw();mapsChanged()
        }catch{info.textContent=trouble}
      })
      star.setAttribute('aria-pressed',String(entry.star))
      const rename=button('Rename',()=>editName('Rename map',entry.name,async name=>{
        const row=await updateMap(entry.id,()=>({name}))
        if(row)Object.assign(entry,row)
        draw();mapsChanged()
      }))
      const remove=button('Delete',()=>{
        const confirm=panel('Delete map?')
        confirm.append(node('p','Remove “'+entry.name+'” from this device?'),button('Keep it',()=>confirm.close(),'action ice'),
          button('Delete map',async()=>{
            try{
              await library(s=>s.delete(entry.id))
              await forgetCourse(asBoard(entry)).catch(()=>{})
              records=records.filter(m=>m!==entry);draw();mapsChanged();confirm.close()
            }
            catch{info.textContent=trouble;confirm.close()}
          },'text'))
      })
      actions.append(star,rename,remove)
      row.append(launch,actions);list.append(row)
    }
  }
  search.oninput=draw
  try{
    records=await savedMaps();draw()
    if(position)list.scrollTop=position.scroll
  }catch{search.hidden=true;info.textContent=trouble}
}
let openBoard:{box:HTMLDialogElement;update:(game:GameMode,mode:number,entries:Entry[])=>void}|undefined
export function rankings(load:(mode:number,game:GameMode,endless:boolean)=>Promise<Entry[]>,mode=1,posted?:Entry[],initialGame:GameMode='ducks'){
  // A teammate can finish posting while this player is already browsing.
  if(openBoard?.box.open){
    if(posted)openBoard.update(initialGame,mode,posted)
    return
  }
  const box=panel('Global leaderboard')
  box.classList.add('rankBoard')
  const boards=node('div','','rankGames')
  const tabs=node('div','','rankTabs'),list=node('ol','','ranks')
  const seasons=node('div','','rankSeasons')
  const desc=node('p','','note')
  boards.setAttribute('role','group');boards.ariaLabel='Game mode'
  tabs.setAttribute('role','group');tabs.ariaLabel='Players'
  seasons.setAttribute('role','group');seasons.ariaLabel='Sweet Apocalypse scores'
  list.setAttribute('aria-live','polite')
  let token=0,selected=initialGame,count=mode,archive=false
  async function choose(game:GameMode,category:number,data?:Entry[]){
    const id=++token
    const team=game==='apocalypse'
    const endless=team&&!archive
    selected=game;count=category
    seasons.hidden=!team
    Array.from(seasons.children).forEach((t,i)=>t.setAttribute('aria-pressed',String(archive===(i===1))))
    const ducks=game==='ducks'
    desc.textContent=ducks?'Most points banked · Golden berries score 5':endless?'Longest survival · Team smashes break ties':team?'Four waves · Most sweets smashed together':'Top 25 · Most time wearing the crown'
    list.classList.toggle('teamRanks',team)
    list.classList.toggle('survivalRanks',endless)
    list.ariaLabel=games[game]+(ducks?' · Points':endless?' · Survival time':team?' · Four-wave archive':' · Crown time')
    for(const option of boards.querySelectorAll('button'))option.setAttribute('aria-pressed',String(option.dataset.board===game))
    Array.from(tabs.children).forEach((t,i)=>t.setAttribute('aria-pressed',String(category===i+1)))
    list.replaceChildren(node('li','Loading scores…','emptyNote'))
    try{
      const entries=data??await load(category,game,endless)
      if(id!==token||!box.open)return
      list.replaceChildren()
      if(!entries.length){
        const empty=node('li','','emptyNote')
        const image=node('img')
        image.src=ducks?'./icons/berry-buddy.svg':team?'./icons/candy.png':'./icons/crown.png';image.alt=''
        if(team&&archive)empty.append(image,node('h3','No four-wave scores here'),'Try another player count or switch to Endless.')
        else empty.append(image,node('h3',team?'Your team could be first!':'You could be first!'),
          ducks?'Lead berries to smoothie stands and post your points after the race.':team?'Post your survival time after a round of Sweet Apocalypse.':'Finish a '+games[game]+' race and post your time.')
        list.append(empty)
      }
      let rank=1
      for(const [i,entry] of entries.entries()){
        if(i&&compareRanks(entry,entries[i-1]))rank=i+1
        const row=node('li')
        row.dataset.rank=String(rank)
        const players=node('div','','rankNames')
        for(const name of entry.names??[entry.name]){
          const label=node('strong',name)
          label.dir='auto'
          players.append(label)
        }
        const score=node('span',ducks?entry.points+' pts':team?String(entry.points):(entry.points/100).toFixed(2)+'s')
        if(endless&&entry.millis!==undefined){
          score.textContent=survivalTime(entry.millis)
          const detail=node('small','Wave '+entry.wave+' ')
          detail.append(node('em',entry.points+' smashed'))
          score.append(detail)
        }
        row.append(node('b',String(rank)),players,score)
        list.append(row)
      }
      list.scrollTop=0
    }catch{
      if(id!==token||!box.open)return
      const error=node('li','Can’t reach the leaderboard.','emptyNote')
      error.append(button('Try again',()=>choose(game,category),'action ice'))
      list.replaceChildren(error)
    }
  }
  for(const game of ['ducks','chaos','apocalypse'] as const){
    const option=button(games[game],()=>choose(game,count))
    option.dataset.board=game
    const icon=node('img')
    icon.src=game==='ducks'?'./icons/berry-buddy.svg':guestImage(game==='chaos'?'chicken':'donut').toDataURL()
    icon.alt=''
    option.prepend(icon)
    boards.append(option)
  }
  ;['Solo','2 players','3 players','4 players'].forEach((s,i)=>tabs.append(button(s,()=>choose(selected,i+1))))
  ;['Endless','4-wave archive'].forEach((s,i)=>seasons.append(button(s,()=>{
    archive=i===1
    return choose('apocalypse',count)
  })))
  box.append(boards,tabs,seasons,desc,list)
  openBoard={box,update(game,category,entries){
    if(game===selected&&category===count&&(game!=='apocalypse'||!archive))void choose(game,category,entries)
  }}
  box.addEventListener('close',()=>{if(openBoard?.box===box)openBoard=undefined})
  void choose(initialGame,mode,posted)
}
