import { Map, setWorkerUrl, setWorkerCount, type StyleSpecification, type LayerSpecification } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { position, zoomAt } from '../shared/mercator'
import type { Point, Town } from '../shared/types'

setWorkerUrl(workerUrl)
setWorkerCount(2)
const shell = document.getElementById('baseMap')!
const margin = 128
const ids = ['race-roads','race-paths']

async function cartography(town:Town,signal:AbortSignal){
  const res=await fetch('https://tiles.openfreemap.org/styles/liberty',{signal})
  if(!res.ok)throw Error('Map style unavailable')
  const style:StyleSpecification=await res.json()
  // Keep actual footprint geometry at street zooms. One-way arrows describe
  // driving restrictions, while the game lets both runners turn around.
  style.layers=style.layers.filter(l=>l.type!=='fill-extrusion'&&!l.id.startsWith('road_one_way_arrow'))
  for(const l of style.layers){
    if(l.id==='building'&&l.type==='fill'){
      delete l.maxzoom
      l.paint={'fill-color':'#e0d9d3','fill-outline-color':'#bcb0a8'}
    }
    if(l.type==='symbol'&&l['source-layer']==='transportation_name'&&l.paint){
      l.paint['text-color']='#3e394a'
      l.paint['text-halo-width']=1.8
    }
  }
  const paths=town.nodes.map(p=>position(town.grid!,p))
  const routes:LayerSpecification[]=[]
  for(const [i,id] of ids.entries()){
    const trail=i===1
    const coordinates=town.edges.filter(e=>(e.kind==='path')===trail).map(e=>[paths[e.a],paths[e.b]])
    style.sources[id]={type:'geojson',tolerance:0, maxzoom:18,
      data:{type:'MultiLineString',coordinates}}
    routes.push({id,type:'line',source:id,layout:{'line-cap':'round','line-join':'round'},paint:{
      'line-color':trail?'#e78620':'#ffa31a','line-opacity':.92,
      'line-width':['interpolate',['linear'],['zoom'],14,1.4,16,trail?1.9:3,18,trail?3.8:5.5,21,trail?7:11]
    }})
  }
  // Put street names and local landmarks above the connected playable network.
  const label=style.layers.findIndex(l=>l.type==='symbol')
  style.layers.splice(label,0,...routes,{
    id:'street-numbers',type:'symbol',source:'openmaptiles','source-layer':'housenumber',minzoom:17.8,
    layout:{'text-field':['get','housenumber'],'text-font':['Noto Sans Regular'],'text-size':11},
    paint:{'text-color':'#766659','text-halo-color':'#faf6eb','text-halo-width':1.2}
  })
  // A named civic building should be easier to locate than one of its shops.
  // Use a single label at its mapped point, with normal street collision tests.
  const kinds=new Set(['arts_centre','museum','library','university','theatre','castle','town_hall','school',
    'marketplace','hospital','stadium','gallery','courthouse','place_of_worship'])
  const landmarks=(town.landmarks||[]).filter(p=>kinds.has(p.kind))
  style.sources['local-landmarks']={type:'geojson',data:{type:'FeatureCollection',
    features:landmarks.map(p=>({type:'Feature',properties:{name:p.name},
      geometry:{type:'Point',coordinates:position(town.grid!,p)}}))}}
  style.layers.push({
    id:'local-landmarks',type:'symbol',source:'local-landmarks',minzoom:15,
    layout:{'text-field':['get','name'],'text-font':['Noto Sans Bold'],
      'text-size':12,'text-max-width':10,'text-padding':8},
    paint:{'text-color':'#604784','text-halo-color':'#fffdf8','text-halo-width':1.6}
  })
  return style
}

export class StreetMap {
  private map?:Map
  private controller=new AbortController()
  private style?:StyleSpecification
  private loaded=false
  private broken=false
  private w=0
  private h=0
  private anchor?:Point
  private scale=0
  private routes=true
  private racing=false
  private pending?:Point
  private cursor:Point={x:0,y:0}
  constructor(private town:Town,private invalidate:()=>void){
    cartography(town,this.controller.signal).then(style=>{
      if(this.controller.signal.aborted)return
      this.style=style
      invalidate()
    }).catch(()=>this.fail())
  }
  private fail(){
    if(this.controller.signal.aborted||this.broken)return
    this.broken=true
    shell.dataset.map='fallback'
    this.hide()
    this.invalidate()
  }
  hide(){shell.style.visibility='hidden'}
  dispose(){
    this.controller.abort()
    this.map?.remove()
    this.hide()
    delete shell.dataset.map
  }
  private align(){
    if(!this.anchor)return
    const dx=(this.anchor.x-this.cursor.x)*this.scale-margin
    const dy=(this.anchor.y-this.cursor.y)*this.scale-margin
    shell.style.transform='translate3d('+dx+'px,'+dy+'px,0)'
  }
  // Overscan lets the map slide under the camera at game speed without
  // asking a second WebGL renderer to repaint thousands of labels every tick.
  get ready(){return this.loaded&&!this.broken}
  show(center:Point,scale:number,w:number,h:number,routes:boolean,racing:boolean){
    if(!this.style||this.broken)return false
    const resized=w!==this.w||h!==this.h
    if(resized){
      this.w=w;this.h=h
      shell.style.width=w+2*margin+'px'
      shell.style.height=h+2*margin+'px'
    }
    this.cursor=center
    const zoom=zoomAt(this.town.grid!,scale)
    const view={center:position(this.town.grid!,center),zoom}
    if(!this.map){
      try{
        const map=this.map=new Map({container:shell,style:this.style,...view,
          maxZoom:25,interactive:false,attributionControl:false,trackResize:false,
          pixelRatio:Math.min(devicePixelRatio||1,1.6),fadeDuration:0,refreshExpiredTiles:false})
        this.anchor=center;this.scale=scale
        map.on('load',()=>{
          if(this.broken||this.controller.signal.aborted)return
          this.loaded=true
          shell.dataset.map='ready'
          this.invalidate()
        })
        map.on('render',()=>{
          if(this.pending){this.anchor=this.pending;this.pending=undefined;this.align()}
        })
        map.on('error',e=>{
          const source='sourceId' in e?String(e.sourceId):''
          if(source==='openmaptiles'||ids.includes(source)||e.error?.message?.includes('/planet'))this.fail()
        })
        map.on('webglcontextlost',()=>this.fail())
      }catch{this.fail();return false}
    }else{
      if(resized)this.map.resize()
      const ref=this.pending||this.anchor!
      if(resized||scale!==this.scale||Math.max(Math.abs(ref.x-center.x),Math.abs(ref.y-center.y))*scale>margin*.65){
        this.pending=center;this.scale=scale
        this.map.jumpTo(view)
      }
    }
    if(!this.loaded)return false
    if(this.racing!==racing){
      if(this.map.getLayer('poi_r20'))this.map.setLayoutProperty('poi_r20','visibility',racing?'none':'visible')
      this.racing=racing
    }
    if(this.routes!==routes){
      for(const id of ids)this.map.setLayoutProperty(id,'visibility',routes?'visible':'none')
      this.routes=routes
    }
    this.align()
    shell.style.visibility='visible'
    return true
  }
}
