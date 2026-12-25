import type {Board} from './extras'
import type {GameMode} from '../shared/play'
import type {Look} from '../shared/look'

export type Setup={game:GameMode;count:number;look:Look}
export type Recent={id:string;time:number;setup:Setup}&({saved:string}|{board:Board;label:string})
const limit=6

// Keep the cache independent of the saved-map DB. Older, open versions
// of the game can continue to use their existing map store.
export function courseKey(board:Board){
  const g=board.town.grid,p=board.place
  if(g)return g.x.toFixed(5)+','+g.y.toFixed(5)
  return p?p.lat.toFixed(6)+','+p.lon.toFixed(6):'demo'
}
export const mapChanges=new EventTarget()
export function mapsChanged(){mapChanges.dispatchEvent(new Event('change'))}

async function cache<T>(mode:IDBTransactionMode,action:(s:IDBObjectStore)=>IDBRequest<T>){
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open('sweet-street-recent',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('courses',{keyPath:'id'}).createIndex('time','time')
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
  try{
    return await new Promise<T>((resolve,reject)=>{
      const tx=db.transaction('courses',mode)
      const r=action(tx.objectStore('courses'))
      tx.oncomplete=()=>resolve(r.result)
      tx.onabort=()=>reject(tx.error)
    })
  }finally{db.close()}
}
export async function recentMaps(){
  return (await cache<Recent[]>('readonly',s=>s.index('time').getAll())).reverse()
}
export async function clearRecent(){
  await cache('readwrite',s=>s.clear())
  mapsChanged()
}
export async function forgetCourse(board:Board){
  await cache('readwrite',s=>s.delete(courseKey(board)))
}
export async function linkSaved(board:Board){
  // Once a course has been saved, never cache a second copy of it.
  const id=courseKey(board)
  await cache('readwrite',s=>{
    const read=s.get(id)
    read.onsuccess=()=>{
      const old:Recent|undefined=read.result
      if(old&&'board' in old)s.put({id,saved:board.saved,time:old.time,setup:old.setup})
    }
    return read
  })
}

export function rememberRun(board:Board,label:string,setup:Setup){
  // Never copy invitations, room keys, nicknames or other players' details.
  const {saved,town,place,stamp}=board
  const record:Recent={id:courseKey(board),time:Date.now(),setup,
    ...(saved?{saved}:{label,board:{town,place,stamp}})}
  void cache('readwrite',s=>{
    // Serialize visits across tabs, even if the clock moves backwards.
    const index=s.index('time'),latest=index.openKeyCursor(null,'prev')
    latest.onsuccess=()=>{
      record.time=Math.max(record.time,Number(latest.result?.key||0)+1)
      s.put(record)
      const keys=index.getAllKeys()
      keys.onsuccess=()=>{for(const id of keys.result.slice(0,-limit))s.delete(id)}
    }
    return latest
  }).then(mapsChanged).catch(()=>{}) // Optional storage must never interrupt play.
}
