import { networkInterfaces } from 'node:os'
import { randomBytes } from 'node:crypto'
import { readFile,writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const candidates=Object.entries(networkInterfaces()).flatMap(([name,ips])=>
  (ips||[]).filter(x=>x.family==='IPv4'&&!x.internal&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address))
    .map(x=>({name,address:x.address})))
const nic=candidates.find(a=>/^(Wi-Fi|Ethernet)(\s*\d+)?$/i.test(a.name))||candidates[0]
const host=nic?.address||'127.0.0.1'
const port=2588
const link='http://'+host+':'+port+'/'
console.log('Sweet Street    '+link)
console.log(nic?'Play solo or open this link on up to four devices on the same network.':'Play solo now. Connect to Wi-Fi and restart to play on a second device.')
process.env.PORT=String(port)
process.env.HOST=host
let existing=false
try{
  const check=await fetch(link+'health',{signal:AbortSignal.timeout(1500)})
  existing=check.ok&&check.headers.get('X-Sweet-Street')==='1'
}catch{}
if(!existing){
  // Keep signatures valid when this local installation restarts.
  if(!process.env.STREET_KEY){
    try{
      try{await writeFile('.street-key',randomBytes(32).toString('hex'),{flag:'wx',mode:0o600})}
      catch(e){if(e.code!=='EEXIST')throw e}
      const key=await readFile('.street-key','utf8')
      if(/^[0-9a-f]{64}$/.test(key))process.env.STREET_KEY=key
    }catch{console.log('Saved maps from this session will only support solo play after restart.')}
  }
  if(process.argv.includes('--temporary'))process.env.STREET_IDLE_EXIT='yes'
  await import('./sweet-street.mjs')
  console.log('Keep this window open during your game. Close it when you finish.')
}
if(process.argv.includes('--open')&&process.platform==='win32'){
  spawn('rundll32.exe',['url.dll,FileProtocolHandler',link],{stdio:'ignore',windowsHide:true})
}
