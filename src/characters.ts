import {cleanLook,defaultLook,lookKey,presetIndex,type Look} from '../shared/look'
import type {Lobby, Seat} from '../shared/play'
import {portrait} from './portrait'

export function loadShelf():Look[]{
  try{
    const raw=JSON.parse(localStorage.getItem('sweetstreet.runners.v1')??'[]')
    return Array.isArray(raw)?raw.map(cleanLook).filter((x):x is Look=>x!==null):[]
  }catch{return []}
}

export function face(look:Look){
  if('headpiece' in look||'backpiece' in look||'footwear' in look)return portrait(look)
  const preset=presetIndex(look)
  return preset===0?'./icons/curl.png':preset===1?'./icons/bob.png':portrait(look)
}

// Player names are public. Character labels only belong on the owner's device.
export function privateLook(look:Look|null,local:Look|null){
  if(!look)return null
  const key=lookKey(look),preset=presetIndex(look)
  if(preset>=0)return defaultLook(preset)
  if(local&&lookKey(local)===key)return local
  return loadShelf().find(x=>lookKey(x)===key)??look
}

export function choicesFor(selected:Look,count:number){
  const options=new Map<string,Look>()
  for(const look of [defaultLook(0),defaultLook(1),...(count>2?[defaultLook(2),defaultLook(3)]:[]),selected,...loadShelf()]){
    const key=lookKey(look)
    if(!options.has(key))options.set(key,look)
  }
  return [...options.values()]
}

export function takenInRoom(lobby:Lobby|undefined,seat:Seat){
  const keys=new Set<string>()
  lobby?.seats.forEach((joined,i)=>{
    if(joined&&i!==seat)keys.add(lookKey(lobby.looks?.[i]??defaultLook(i)))
  })
  return keys
}

export function characterCard(look:Look,selected:Look,unavailable:Set<string>,pick:(l:Look)=>void){
  const button=document.createElement('button'),image=document.createElement('img'),name=document.createElement('span')
  const preset=presetIndex(look),key=lookKey(look)
  button.className='characterCard '+(['pink','blue','purple','orange'][preset]??'purple')
  button.setAttribute('aria-pressed',String(key===lookKey(selected)))
  image.alt='';image.src=face(look);name.textContent=look.name
  button.append(image,name)
  if(unavailable.has(key)){
    const label=document.createElement('small')
    label.textContent='Taken'
    button.append(label);button.disabled=true
  }else button.onclick=()=>pick(look)
  return button
}
