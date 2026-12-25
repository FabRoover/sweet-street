import fs from 'node:fs'
import {join,resolve} from 'node:path'
import {parseArgs} from 'node:util'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {game,root,sample,rotations} from './sample.mjs'
import {prepareGenerator} from './generate.mjs'
import {measure} from './measure.mjs'
import {openRenderer} from './render.mjs'
import {checkSeams} from './seams.mjs'
import {writeReport} from './report.mjs'
import {thumbnail,compare,summarise} from './compare.mjs'

const {values:options}=parseArgs({options:{offline:{type:'boolean'},round:{type:'string'},
  report:{type:'string'},layers:{type:'string'},'report-only':{type:'boolean'}}})
const offline=!!options.offline
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'))
function save(f,data){
  fs.mkdirSync(join(f,'..'),{recursive:true})
  fs.writeFileSync(f+'.new',JSON.stringify(data))
  fs.renameSync(f+'.new',f)
}
const state=join(root,'history.json'),snapshot=join(root,'latest.json')
const out=options.report?resolve(options.report):join(root,'report.html')
if(!out.toLowerCase().endsWith('.html'))throw Error('Use an HTML report path')
const history=fs.existsSync(state)?read(state):{known:{}}
const round=Number(options.round??(offline?(fs.existsSync(snapshot)?read(snapshot).round:history.round??0):(history.round??-1)+1))
const layers=Number(options.layers??(offline&&fs.existsSync(snapshot)?read(snapshot).layerBudget:24)??24)
if(!Number.isInteger(layers)||layers<0||layers>40)throw Error('Choose 0 to 40 extra surveys')
const sites=sample(round)
const cached=(folder,id)=>join(root,folder,id+'.json')
const image=id=>join(root,'images',id+'.jpg')
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const trim=e=>String(e.message||e).split('\n')[0].slice(0,210)
async function pool(jobs,n,fn){
  let index=0
  const step=async()=>{while(index<jobs.length)await fn(jobs[index++])}
  await Promise.all(Array.from({length:n},step))
}

async function screen(){
  const scan=await prepareGenerator(offline)
  const rows=sites.map(s=>({...s,metrics:{},sources:[],findings:[]}))
  console.log('Round '+round+' · '+rows.length+' sites · OpenFreeMap '+scan.version)
  let completed=0
  await pool(rows,2,async row=>{
    let town
    try{
      town=await scan.make(row.lat,row.lon)
    }catch(e){
      const msg=trim(e),sparse=msg.includes('Too few mapped streets'),down=msg.includes('unavailable')
      row.findings.push({level:sparse||down?'unavailable':'error',code:sparse?'few-streets':down?'source':'build',detail:msg})
      return
    }
    save(cached('maps',row.id),town)
    row.radius=town.radius
    row.hash=hash(town)
    try{Object.assign(row,await measure(town))}
    catch(e){row.findings.push({level:'error',code:'measure',detail:trim(e)})}
    if(++completed%100===0)console.log(completed+' maps generated')
  })
  console.log('Vector data',scan.stats())
  const built=rows.filter(r=>r.hash&&!r.findings.some(f=>f.level==='error'))
  // A fixed reference group, high priority candidates and rotating controls.
  // Cap the expensive imagery / terrain calls and never let a failed layer
  // replace a playable map with an empty scene.
  const priority=r=>r.findings.some(f=>/wet-|roof|sanctuary|water-mesh/.test(f.code))?0:
    r.findings.some(f=>f.code==='covered-streets')?1:r.findings.length?2:3
  const batch=[...new Set([...built.filter(r=>r.group==='landmark').slice(0,4),
    ...built.filter(r=>r.kind==='tower'||r.kind==='dense').slice(-4),...built.filter(r=>r.group==='rotating').slice(0,4),...built.slice().sort((a,b)=>priority(a)-priority(b)).slice(0,12),
    ...built.slice(4+round*7%Math.max(1,built.length-4)),...built])].slice(0,layers)
  if(offline&&fs.existsSync(snapshot)){
    const last=read(snapshot)
    if(last.round===round&&last.version===scan.version&&last.layerBudget===layers){
      const surveyed=new Set(last.rows.filter(r=>r.sources.length||r.layerNote).map(r=>r.id))
      batch.splice(0,batch.length,...built.filter(r=>surveyed.has(r.id)))
    }
  }
  let enhance
  if(!offline&&layers){
    execFileSync(process.execPath,[join(game,'node_modules/typescript/bin/tsc'),'-p','server/tsconfig.json'],{cwd:game,stdio:'inherit'})
    ;({enhance}=await import(pathToFileURL(join(game,'build/server/scenery.js')).href))
  }
  for(const row of batch){
    const file=cached('survey',row.id)
    try{
      let town
      if(offline){
        const known=fs.existsSync(file)&&read(file)
        if(!known||known.base!==row.hash){row.layerNote='No matching survey in cache';continue}
        town=known.town
      }else{
        town=await enhance(read(cached('maps',row.id)))
        save(file,{base:row.hash,town})
      }
      if(!town.scenery?.sources?.length){row.layerNote='No extra layers returned';continue}
      const check=await measure(town)
      row.baseFindings=row.findings
      row.sources=town.scenery.sources
      Object.assign(row,check)
    }catch(e){row.layerNote=trim(e)}
  }
  console.log('Detailed surveys',rows.filter(r=>r.sources.length).length,'of',batch.length)
  const renderer=await openRenderer()
  let count=0
  try{
    for(const row of rows){
      if(!row.hash)continue
      const town=row.sources.length?read(cached('survey',row.id)).town:read(cached('maps',row.id))
      try{
        if(row.metrics.seamRepairs){
          row.seams=await checkSeams(town,join(root,'tiles',scan.version))
          if(row.seams.checked!==row.metrics.seamRepairs||row.seams.checked!==row.seams.confirmed)
            row.findings.push({level:'review',code:'seam-check',detail:'A join could not be confirmed from both original tile outlines.'})
        }
        const file=image(row.id)
        row.view=await renderer.render(town,file)
        row.thumb=thumbnail(file)
        const prior=history.known[row.id]
        if(prior){
          compare(row,prior)
          const ref=join(root,'reference',row.id+'.jpg')
          if(row.change!=null&&fs.existsSync(ref)&&!fs.readFileSync(ref).equals(fs.readFileSync(file))){
            fs.mkdirSync(join(root,'previous'),{recursive:true})
            fs.copyFileSync(ref,join(root,'previous',row.id+'.jpg'))
            row.pair=true
          }
        }
        if(++count%50===0)console.log(count+' scenes rendered')
      }catch(e){row.findings.push({level:'error',code:'render',detail:trim(e)})}
    }
  }finally{await renderer.close()}
  return {date:new Date().toISOString(),version:scan.version,round,rotations,offline,layerBudget:layers,rows,summary:summarise(rows)}
}

// Only expire our own numbered tile files after three weeks. Never follow
// a link or remove a directory, the active release or a user-created file.
function expireTiles(version){
  const cache=join(root,'tiles'),expires=Date.now()-21*86400000
  for(const d of fs.readdirSync(cache,{withFileTypes:true})){
    if(!d.isDirectory()||d.name===version||!/^\d{8}_\w+$/.test(d.name))continue
    const dir=join(cache,d.name)
    for(const f of fs.readdirSync(dir,{withFileTypes:true})){
      if(!f.isFile()||!/^\d+-\d+\.pbf$/.test(f.name))continue
      const tile=join(dir,f.name)
      if(fs.lstatSync(tile).mtimeMs<expires)fs.unlinkSync(tile)
    }
  }
}

async function main(){
  const report=options['report-only']?read(snapshot):await screen()
  if(!options['report-only'])save(snapshot,report)
  console.log(JSON.stringify(report.summary))
  writeReport(report,out)
  console.log(out)
  const bad=report.summary.errors||report.summary.issues.source||report.summary.rendered<report.rows.length*.9||
    (report.layerBudget>0&&report.summary.enriched<report.layerBudget/2)
  if(!options['report-only']&&!offline&&!bad){
    // Only promote a complete run. Keep the prior view for side-by-side checks.
    for(const row of report.rows)if(row.thumb){
      const {id,lat,lon,metrics,thumb,sources}=row
      history.known[id]={lat,lon,metrics,thumb,sources}
      fs.mkdirSync(join(root,'reference'),{recursive:true})
      fs.copyFileSync(image(id),join(root,'reference',id+'.jpg'))
    }
    save(state,{round:report.round,known:history.known})
    expireTiles(report.version)
  }
  if(bad)process.exitCode=1
}
fs.mkdirSync(root,{recursive:true})
const lock=join(root,'busy')
fs.writeFileSync(lock,String(process.pid),{flag:'wx'})
try{await main()}finally{fs.unlinkSync(lock)}
