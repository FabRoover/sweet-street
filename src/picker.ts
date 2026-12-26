import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './picker.css'
import type { Place } from '../shared/types'
import {gridFor} from '../shared/mercator'

export type PinView=Pick<Place,'lat'|'lon'> & {zoom?:number}

const cities:[string,number,number][]=[
  ['London',51.51174,-.12268],['Paris',48.8584,2.2945],['New York',40.74844,-73.98565],
  ['Tokyo',35.6813,139.7671],['Sydney',-33.86,151.21],['Rio',-22.907,-43.18]
]

const get=(id:string)=>document.getElementById(id)!
const button=(id:string)=>get(id) as HTMLButtonElement
const locationLabel=(lat:number,lon:number)=>Math.abs(lat).toFixed(5)+'° '+(lat<0?'S':'N')+'  ·  '+
  Math.abs(lon).toFixed(5)+'° '+(lon<0?'W':'E')

// The pin is always at the geographic centre of the visible map. No forward
// or reverse geocoder, geolocation permission or persisted location needed.
export function openPicker(play:(place:Place,view:PinView)=>void,start?:PinView){
  const surface=get('earth')
  const map=L.map(surface,{
    zoomControl:false,attributionControl:false,minZoom:0,maxZoom:19,
    zoomSnap:.25,zoomAnimation:false,worldCopyJump:true,boxZoom:false,
    doubleClickZoom:'center',trackResize:false
  })
  const zoomOut=button('earthMinus'),zoomIn=button('earthPlus'),closer=button('closer'),confirm=button('playHere')
  const pin=get('mapPin'),caption=get('pinReadout'),cityStrip=get('jumpCity')
  const area=get('playArea')
  get('pinBoard').querySelector('h2')!.textContent=start?'Move pin':'Drop a pin'
  const base=L.tileLayer(import.meta.env.VITE_PIN_TILES||'https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    minZoom:0,maxZoom:19,referrerPolicy:'origin',updateWhenIdle:true,keepBuffer:1
  })
  // Street tiles carry few labels at world scale. These unobtrusive
  // continent names are only shown on the initial overview.
  const labels=L.layerGroup()
  const continents:[string,number,number][]=[
    ['North America',49,-107],['South America',-17,-58],['Europe',54,16],
    ['Africa',8,20],['Asia',43,94],['Australia',-25,133]
  ]
  for(const [name,lat,lon] of continents){
    const icon=L.divIcon({className:'continent',iconSize:[68,34],html:name})
    L.marker([lat,lon],{icon,interactive:false,keyboard:false}).addTo(labels)
  }
  let missing=false,chosen=false,resetting=false
  const note=get('tileNote')
  note.hidden=true
  base.on('loading',()=>{missing=false})
  base.on('tileerror',()=>{missing=true;note.hidden=false})
  base.on('load',()=>{note.hidden=!missing})
  const baseZoom=()=>Math.max(0,Math.floor(4*Math.log2(Math.min(surface.clientWidth,surface.clientHeight*2.1)/256))/4)
  function point(){
    const p=map.getCenter().wrap()
    return {lat:p.lat,lon:p.lng}
  }
  // Match the server's initial square in Web Mercator. The final crop may
  // grow for sparse streets or shrink for very dense street networks.
  function areaPixels(lat:number,zoom:number){
    const {width}=gridFor(lat,0)
    return 2*Math.min(220,Math.floor(width*.98))/width*256*2**(zoom-14)
  }
  function outline(){
    const size=areaPixels(map.getCenter().lat,map.getZoom())
    area.hidden=!chosen||size<12
    area.style.width=size+'px'
    return size
  }
  function refresh(){
    const {lat,lon}=point(),zoom=map.getZoom()
    const polar=Math.abs(lat)>85
    zoomIn.disabled=closer.disabled=zoom>=19
    zoomOut.disabled=zoom<=map.getMinZoom()
    confirm.disabled=!chosen||polar
    pin.classList.toggle('placed',chosen)
    get('pinWindow').classList.toggle('overview',!chosen)
    if(!chosen&&zoom<2.5)labels.addTo(map)
    else labels.remove()
    const size=outline()
    caption.title=locationLabel(lat,lon)
    caption.textContent=polar?'Move the pin closer to the equator.':
      !chosen?'Tap the world to zoom in, or jump to a city.':
      size<12?'Zoom in to see the play area.':
      size>Math.min(surface.clientWidth,surface.clientHeight)?'Zoom out to see the whole play area.':
      'Shaded square ≈ play area. Size adjusts to streets.'
  }
  function earth(){
    resetting=true
    const z=baseZoom()
    map.setMinZoom(z)
    map.setView([22,0],z,{animate:false})
    chosen=false
    resetting=false
    refresh()
  }
  const resetView={animate:false,reset:true}
  function setPoint(lat:number,lon:number,z:number){
    chosen=true
    map.setView([lat,lon],z,resetView)
    refresh()
  }
  if(start){
    map.setMinZoom(baseZoom())
    const fit=Math.min(surface.clientWidth,surface.clientHeight)*.66
    setPoint(start.lat,start.lon,start.zoom??14+Math.log2(fit/areaPixels(start.lat,14)))
  }else earth()
  base.addTo(map)
  map.on('click',(e:L.LeafletMouseEvent)=>setPoint(e.latlng.lat,e.latlng.lng,map.getZoom()+(chosen?0:3)))
  map.on('movestart',()=>{if(!resetting)chosen=true;pin.classList.add('moving')})
  map.on('move',outline)
  map.on('moveend',()=>{pin.classList.remove('moving');refresh()})
  const resize=new ResizeObserver(()=>{
    if(!surface.clientWidth)return
    // invalidateSize clears Leaflet's exact centre, even on the initial
    // observer callback where nothing resized. Keep the restored pin exact.
    const size=map.getSize()
    if(size.x===surface.clientWidth&&size.y===surface.clientHeight)return
    const centre=map.getCenter()
    resetting=true
    map.invalidateSize({pan:true,animate:false})
    if(!chosen)earth()
    else {
      map.setMinZoom(baseZoom())
      map.setView(centre,map.getZoom(),resetView)
    }
    resetting=false
    refresh()
  })
  resize.observe(surface)
  zoomIn.onclick=()=>map.zoomIn()
  zoomOut.onclick=()=>map.zoomOut()
  button('earthReset').onclick=earth
  closer.onclick=()=>map.zoomIn(Math.min(4,19-map.getZoom()))
  confirm.onclick=()=>{
    // Leaflet's stop() can round the centre to a whole pixel.
    const view={...point(),zoom:map.getZoom()}
    map.stop()
    if(!confirm.disabled)play({lat:view.lat,lon:view.lon,label:'Dropped pin'},view)
  }
  cityStrip.replaceChildren()
  for(const [name,lat,lon] of cities){
    const jump=document.createElement('button')
    jump.textContent=name
    jump.onclick=()=>setPoint(lat,lon,15)
    cityStrip.append(jump)
  }
  surface.focus({preventScroll:true})
  return ()=>{
    resize.disconnect()
    map.remove()
    cityStrip.replaceChildren()
    zoomIn.onclick=zoomOut.onclick=button('earthReset').onclick=closer.onclick=confirm.onclick=null
    pin.classList.remove('moving','placed')
  }
}
