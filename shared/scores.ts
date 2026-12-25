import type {Frame,GameMode} from './play.js'

export type SurvivalResult={millis:number;wave:number}
export type Entry={name:string;points:number;mode:number;names?:string[]}&Partial<SurvivalResult>
export type ScoreReply={entries:Entry[];pending?:false}|{pending:true;joined:number;total:number;waiting:number[]}
export function survivalResult(frame:Pick<Frame,'team'|'time'>):SurvivalResult|undefined{
  if(frame.team)return {millis:Math.round(frame.time*1000),wave:frame.team.wave}
}
export function compareRanks(a:Entry,b:Entry){
  return (b.millis??0)-(a.millis??0)||b.points-a.points
}
export function survivalTime(millis:number){
  const seconds=String(Math.floor(millis/1000)%60).padStart(2,'0')
  return Math.floor(millis/60000)+':'+seconds+'.'+String(millis%1000).padStart(3,'0')
}
export function boardPoints(f:Frame,seat:number){
  if(f.mode==='ducks')return f.players[seat].score
  return f.team?f.players.reduce((total,p)=>total+(p.smashes??0),0):Math.round(f.players[seat].score*100)
}
export function validGame(game:unknown):game is GameMode{
  return game==='ducks'||game==='classic'||game==='chaos'||game==='apocalypse'
}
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
