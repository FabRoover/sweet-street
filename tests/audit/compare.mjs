// A small block thumbnail smooths antialiasing differences from the browser.
// This catches big visual changes, not whether the change is an improvement.
import jpeg from 'jpeg-js'
import fs from 'node:fs'
export function thumbnail(file){
  const {width,height,data}=jpeg.decode(fs.readFileSync(file),{useTArray:true})
  const sum=new Float64Array(16*16*3),count=new Uint32Array(16*16)
  for(let y=0;y<height;y+=3)for(let x=0;x<width;x+=3){
    const k=Math.floor(y*16/height)*16+Math.floor(x*16/width)
    count[k]++
    for(let c=0;c<3;c++)sum[3*k+c]+=data[(y*width+x)*4+c]
  }
  return Buffer.from(sum.map((v,i)=>Math.round(v/count[Math.floor(i/3)]))).toString('base64')
}
export function difference(a,b){
  const l=Buffer.from(a,'base64'),r=Buffer.from(b,'base64')
  if(l.length!==768||r.length!==l.length)throw Error('Invalid visual reference')
  return +(l.reduce((s,v,i)=>s+Math.abs(v-r[i]),0)/l.length/2.55).toFixed(2)
}
export function compare(row,prior){
  if(!prior||prior.lat!==row.lat||prior.lon!==row.lon)return
  if(!row.thumb||!prior.thumb)return
  if(row.sources.join(',')!==prior.sources.join(',')){
    row.layersChanged=true
    return
  }
  const delta=difference(row.thumb,prior.thumb)
  row.change=delta
  if(delta>=4)row.findings.push({level:'review',code:'visual-change',detail:'Large change in the rendered view ('+delta+'% of colour range). Check the two images.'})
  for(const [key,label] of [['roadMetres','Playable road length'],['buildings','Building count']]){
    const n=row.metrics[key],p=prior.metrics[key]
    if(p>20&&n<p*.65)row.findings.push({level:'review',code:'lost-'+key,detail:label+' fell from '+p+' to '+n+'. Check the crop and source data.'})
  }
}
export function summarise(rows){
  const tally={}
  for(const r of rows)for(const f of r.findings)tally[f.code]=(tally[f.code]||0)+1
  const count=fn=>rows.filter(fn).length
  return {sites:rows.length,regions:new Set(rows.map(r=>r.country)).size,
    rendered:count(r=>r.thumb),enriched:count(r=>r.sources.length),
    errors:count(r=>r.findings.some(f=>f.level==='error')),unavailable:count(r=>r.findings.some(f=>f.level==='unavailable')),
    review:count(r=>r.thumb&&r.findings.some(f=>f.level==='review')),
    joined:rows.reduce((s,r)=>s+(r.metrics.seamRepairs||0),0),joinedSites:count(r=>r.metrics.seamRepairs>0),
    compared:count(r=>r.change!=null),issues:tally}
}
