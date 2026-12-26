import type {Pupil} from './maths-round'

// This is a parent control in the current installation. It is independent
// of multiplayer nicknames, accounts and the public race leaderboards.
const key='street.maths'
type Profile={pupil:Pupil;salt:string;check:string;misses?:number;retry?:number}

export function enrolment():Profile|undefined{
  try{
    const data=JSON.parse(localStorage.getItem(key)??'null')
    if(data?.pupil==='Clara'||data?.pupil==='Eloise')return data
  }catch{}
}
function encode(bytes:Uint8Array){return btoa(String.fromCharCode(...bytes))}
async function derive(pin:string,salt:string){
  const raw=new TextEncoder().encode(pin)
  const secret=await crypto.subtle.importKey('raw',raw,'PBKDF2',false,['deriveBits'])
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',iterations:600000,hash:'SHA-256',
    salt:Uint8Array.from(atob(salt),c=>c.charCodeAt(0))},secret,256)
  return encode(new Uint8Array(bits))
}

export async function newProfile(pupil:Pupil,pin:string):Promise<Profile>{
  const salt=encode(crypto.getRandomValues(new Uint8Array(16)))
  return {pupil,salt,check:await derive(pin,salt)}
}
export function saveProfile(p?:Profile){
  if(p)localStorage.setItem(key,JSON.stringify(p))
  else localStorage.removeItem(key)
}
export async function unlock(p:Profile,pin:string):Promise<Profile|string>{
  const wait=Math.ceil(((p.retry??0)-Date.now())/1000)
  if(wait>0)return 'Try again in '+wait+'s.'
  const check=await derive(pin,p.salt)
  const {salt,pupil}=p
  const updated={salt,pupil,check:p.check}
  const now=enrolment()
  if(now?.check!==p.check||now.pupil!==pupil)return 'Settings changed. Reopen this screen.'
  if(check===p.check){saveProfile(updated);return updated}
  const misses=(now.misses??0)+1
  if(misses<5){
    saveProfile({...updated,misses})
    return 'Incorrect PIN. Please try again.'
  }
  saveProfile({...updated,retry:Date.now()+30000})
  return 'Incorrect PIN. Try again in 30s.'
}
