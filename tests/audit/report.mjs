import fs from 'node:fs'
import {dirname,join} from 'node:path'
import {root} from './sample.mjs'
const jpeg=(folder,id)=>'data:image/jpeg;base64,'+fs.readFileSync(join(root,folder,id+'.jpg')).toString('base64')

export function writeReport(data,out){
  const bundle={...data,rows:data.rows.map(({thumb,...r})=>({...r,
    image:thumb?jpeg('images',r.id):null,previous:r.pair?jpeg('previous',r.id):null}))}
  fs.mkdirSync(dirname(out),{recursive:true})
  fs.writeFileSync(out+'.new',page.replace('/*DATA*/',()=>JSON.stringify(bundle).replaceAll('<','\\u003c')))
  fs.renameSync(out+'.new',out)
}

const page=String.raw`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Sweet Street · World map review</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f5ed;color:#182942;font:16px/1.45 "Segoe UI",system-ui,sans-serif}
header{background:#19274a;color:white;padding:26px 0 34px;border-bottom:6px solid #ffc956}
main,.wrap,footer{width:min(1240px,92%);margin:auto}.top,.row,nav,section,.key{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.top,.row{justify-content:space-between}.top,.kicker{font-size:12px;letter-spacing:.1em;font-weight:800;text-transform:uppercase}
.top{color:#b9caee}.top b{color:#ffda81;font-size:15px}h1,h2,p{margin:0}h1{margin:21px 0 4px;letter-spacing:-.05em;font-size:clamp(34px,5vw,58px);line-height:1.1}
header p{color:#d4dcf2;max-width:800px}.stats{margin:24px 0 0;display:grid;grid-template-columns:repeat(5,1fr);gap:12px}
.stats div{padding-left:15px;border-left:2px solid #516289;color:#d4dcf2;font-size:14px}.stats strong{display:block;font-size:30px;line-height:1.1;color:#fff}
#insight{margin:22px 0;padding:17px 21px;background:#dbeddf;border-radius:14px;color:#164d3d;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
#insight p{flex:1 1 300px}button,input,select,a{font:inherit;color:inherit}
button,input,select{border-radius:12px;background:#fff;border:1px solid #cacdd0;padding:10px 14px;min-height:45px;font-weight:650;font-size:14px}
button,select{cursor:pointer}input{flex:1 1 220px;min-width:0}button[aria-pressed=true],#insight button{color:white;background:#21355d;border-color:#21355d}
button:hover{border-color:#142844;box-shadow:0 2px 6px #14284424}button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #ec8637;outline-offset:3px}nav{margin-bottom:10px}section{margin-bottom:22px}#count{padding:0 4px;color:#495874;font-size:14px}
#grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(260px,100%),1fr));gap:18px}
.card{padding:0;overflow:hidden;display:flex;flex-direction:column;align-items:stretch;border-radius:16px;text-align:left}
.photo{position:relative;background:#dbe6eb;aspect-ratio:1.16;display:grid;place-items:center}.photo img{width:100%;height:100%;position:absolute;object-fit:cover}
.badge{border-radius:7px;padding:5px 9px;font-size:12px;font-weight:750;background:#e3f7e8;color:#0f5c46}.photo .badge{position:absolute;left:12px;top:12px;box-shadow:0 1px 3px #17284833}
.review{color:#7e3f00;background:#fff1c8}.unavailable{color:#464d68;background:#e2e6f1}.error{color:#891732;background:#ffdbe1}
.info{padding:15px;display:grid;gap:4px}.name{font-size:18px;line-height:1.26;letter-spacing:-.02em}.meta{color:#526079;font-size:13px;font-weight:500}.flag{color:#935015;font-size:13px}
footer{padding:32px 0 60px;color:#495874;font-size:14px}footer p+p,dialog p{margin-top:9px}
dialog{border:0;color:inherit;padding:22px;width:min(1000px,96%);max-height:94dvh;border-radius:18px}
dialog::backdrop{background:#14203dbb}.dialoghead{position:sticky;top:-22px;background:#fff;padding:8px 0 12px;z-index:1}
.views{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:14px}.views div{flex:1 1 275px;max-width:448px}
.views img{width:100%;border-radius:12px;display:block;margin-top:6px}
#detail a{display:inline-block;padding:9px 0;font-weight:bold;color:#285196}#detail .notice{background:#fff2d7;padding:10px 16px;border-radius:10px}
@media(max-width:700px){.stats{grid-template-columns:repeat(3,1fr);gap:16px 4px}.stats div{font-size:12px;padding-left:7px}.stats strong{font-size:24px}nav{gap:6px}nav button{padding:8px 10px}select{width:100%}.photo{aspect-ratio:1.08}dialog{padding:14px}.dialoghead{top:-14px}h2{font-size:20px}}
</style></head><body><header><div class="wrap"><div class="top"><b>Sweet Street</b><span id="date"></span></div>
<h1>World map review</h1><p id="lead"></p><div class="stats" id="stats"></div></div></header>
<main><div id="insight"><p></p><button type="button">See repaired maps</button></div>
<nav id="filters" aria-label="Results"></nav>
<section><input type="search" id="search" aria-label="Search maps" placeholder="Search place, country code or feature">
<select id="category" aria-label="Filter by finding"><option value="">All findings</option></select><span id="count" aria-live="polite"></span></section>
<div id="grid"></div></main>
<dialog><div class="row dialoghead"><h2></h2><button type="button" id="close">Close ×</button></div><div id="detail"></div></dialog>
<footer><p>Checks look for suspicious geometry, missing layers and visual changes. Some differences are real, including piers, covered markets and homes on stilts. A clean check does not certify a likeness. Select any map to see its evidence and compare it with OpenStreetMap.</p>
<p>City points from <a href="https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/">Natural Earth</a>. Street data from <a href="https://openfreemap.org/">OpenFreeMap</a> · © <a href="https://openmaptiles.org/">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>. Extra survey sources are listed with each scene.</p></footer>
<script>
const data=/*DATA*/, rows=data.rows,s=data.summary
const $=q=>document.querySelector(q)
function esc(v){return String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')}
const labels={'no-buildings':'No buildings mapped','few-streets':'Too few streets','sparse-routes':'Limited turns','wet-buildings':'Buildings over water','covered-streets':'Streets under buildings','wet-streets':'Roads in water','steep-road':'Steep roads','roof-form':'Missing roof shape','flat-sanctuary':'Flat landmark roof','water-mesh':'Coastline mismatch','seam-check':'Check building joins','visual-change':'Large visual change','source':'Data unavailable'}
const fixed=r=>r.metrics.seamRepairs>0||r.metrics.edgeFragments>0||r.metrics.roofRepairs>0
const label=k=>labels[k]||k.replaceAll('-',' ')
const state=r=>['error','unavailable','review'].find(l=>r.findings.some(f=>f.level===l))||'ok'
const title={ok:'No flags',review:'Review',unavailable:'No map',error:'Error'}
const stats=[[s.sites,'Pins tested'],[s.regions,'Countries & territories'],[s.rendered,'3D maps'],[s.review,'For review'],[s.errors,'Errors']]
$('#date').textContent='Round '+(data.round+1)+' · '+new Date(data.date).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})+(data.offline?' · cached inputs':'')
$('#lead').textContent='The game rendered '+s.rendered+' street maps. '+s.enriched+' include extra survey layers. '+s.unavailable+' locations could not produce a course.'
$('#stats').innerHTML=stats.map(([n,k])=>'<div><strong>'+n+'</strong>'+k+'</div>').join('')
const tally=k=>rows.reduce((n,r)=>n+(r.metrics[k]||0),0)
$('#insight p').innerHTML='<strong>'+s.joined+' split buildings rejoined across '+s.joinedSites+' maps.</strong> Corrected '+tally('roofRepairs')+' roof surfaces and removed '+tally('edgeFragments')+' clipped tower fragments. Roads stayed in place.'
const match={All:()=>true,Review:r=>state(r)==='review',Errors:r=>state(r)==='error','No map':r=>!r.image,Repaired:fixed,'Tower fragments':r=>r.metrics.edgeFragments>0,'Roof fixes':r=>r.metrics.roofRepairs>0,'Extra layers':r=>r.sources.length,'Before & after':r=>r.previous}
let active='All'
function choose(key){active=key;$('#category').value='';$('#search').value='';draw()}
for(const key of Object.keys(match)){
 const btn=document.createElement('button');btn.textContent=key+' '+rows.filter(match[key]).length;btn.dataset.key=key;btn.onclick=()=>choose(key);$('#filters').append(btn)
}
for(const [key,count] of Object.entries(s.issues).sort((a,b)=>b[1]-a[1]))$('#category').add(new Option(label(key)+' ('+count+')',key))
$('#insight button').onclick=()=>choose('Repaired')
$('#category').onchange=()=>{active='All';draw()}
$('#search').oninput=()=>draw()
function draw(){
 for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b.dataset.key===active))
 const list=rows.filter(r=>match[active](r)&&[r.name,r.id,r.country,r.kind,r.group].join(' ').toLowerCase().includes($('#search').value.trim().toLowerCase())&&(!$('#category').value||r.findings.some(f=>f.code===$('#category').value)))
 $('#count').textContent=list.length+' of '+rows.length
 $('#grid').replaceChildren()
 for(const r of list){
   const card=document.createElement('button');card.className='card';card.onclick=()=>openMap(r)
   const k=state(r)
   card.innerHTML='<span class="photo">'+(r.image?'<img loading="lazy" alt="">':'No playable map')+'<span class="badge '+k+'">'+title[k]+'</span></span><span class="info"><span class="kicker">'+esc(r.country+' · '+r.kind)+'</span><span class="name">'+esc(r.name)+'</span><span class="meta">'+esc([r.sources.length?'Survey layers':'Street data',r.metrics.seamRepairs?r.metrics.seamRepairs+' joined':'',r.metrics.edgeFragments?'Tower fixed':'',r.metrics.roofRepairs?'Roof fixed':'',r.previous?'Compare':''].filter(Boolean).join(' · '))+'</span><span class="flag">'+esc(r.findings.map(f=>label(f.code)).join(' · '))+'</span></span>'
   if(r.image)card.querySelector('img').src=r.image
   $('#grid').append(card)
 }
}
const sources={sentinel:'Sentinel-2',canopy:'Tree cover',mapterhorn:'Mapterhorn',overture:'Overture Maps Foundation',bdtopo:'IGN BD TOPO',ea:'Environment Agency LiDAR',ign:'IGN',usgs:'USGS',dem:'Terrain DEM'}
function openMap(r){
 $('h2').textContent=r.name
 const m=r.metrics, box=$('#detail')
 box.innerHTML='<span class="kicker">'+esc(r.country+' · '+r.kind+' · '+r.group)+'</span><div class="views"></div>'
 for(const [src,name] of [[r.previous,'Previous view'],[r.image,'Current view']])if(src){
   const div=document.createElement('div'),img=new Image()
   div.textContent=name;img.alt=r.name+' · '+name;img.src=src;div.append(img);box.querySelector('.views').append(div)
 }
 if(r.image){
   box.insertAdjacentHTML('beforeend','<p><b>'+esc([2*r.radius+' m across',m.buildings+' buildings',m.junctions+' junctions',m.loops+' loops'].join(' · '))+'</b></p>')
   if(m.seamRepairs)box.insertAdjacentHTML('beforeend','<p>'+m.seamRepairs+(m.seamRepairs===1?' building':' buildings')+' joined across tile edges.'+(r.seams?' Original outlines confirmed '+r.seams.confirmed+' of '+r.seams.checked+' joins.':'')+'</p>')
   if(m.roofRepairs)box.insertAdjacentHTML('beforeend','<p>Repaired '+m.roofRepairs+(m.roofRepairs===1?' roof surface':' roof surfaces')+' to follow the walls and courtyards.</p>')
   if(m.edgeFragments)box.insertAdjacentHTML('beforeend','<p>'+(m.edgeFragments===1?'Removed a clipped tower fragment':'Removed '+m.edgeFragments+' clipped tower fragments')+' at the edge of the view.</p>')
 }
 for(const f of r.findings)box.insertAdjacentHTML('beforeend','<p class="notice"><b>'+esc(label(f.code))+'</b> · '+esc(f.detail)+'</p>')
 if(r.layerNote)box.insertAdjacentHTML('beforeend','<p>'+esc(r.layerNote)+'</p>')
 const info=['OpenFreeMap '+data.version,'© OpenMapTiles','© OpenStreetMap contributors',...r.sources.map(k=>sources[k]||k)].join(' · ')
 box.insertAdjacentHTML('beforeend','<p class="meta">'+esc(info)+'</p><a target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/?mlat='+r.lat+'&amp;mlon='+r.lon+'#map=17/'+r.lat+'/'+r.lon+'">Open in OpenStreetMap ↗</a>')
 $('dialog').showModal();$('dialog').scrollTop=0
}
$('#close').onclick=()=>$('dialog').close()
draw()
</script></body></html>`
