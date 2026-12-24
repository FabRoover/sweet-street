export type Entry={name:string;points:number;mode:number}
export type SavedBoard={town:import('./types.js').Town;stamp?:string}
export function displayName(raw:unknown){
  if(typeof raw!=='string'||raw.length>60)return ''
  const name=raw.normalize('NFC').trim()
  // A single short nickname, never a URL, phone number or email address.
  if(!/^\p{L}[\p{L}\p{M}0-9'’\-]{0,13}$/u.test(name)||/\d{4}/.test(name))return ''
  const word=name.toLowerCase().replace(/[^a-z]/g,'')
  if(/fuck|shit|bitch|cunt|nigg|porn|pussy|dickhead|asshole|wanker|faggot|retard|sex|slut/.test(word))return ''
  return name
}
