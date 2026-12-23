import ot from 'opentype.js'
import { readFileSync, writeFileSync } from 'node:fs'

const font=ot.parse(Uint8Array.from(readFileSync('node_modules/@fontsource/luckiest-guy/files/luckiest-guy-latin-400-normal.woff')).buffer)
let s = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 600 310" stroke-linejoin="round" stroke-linecap="round">
<defs>
<linearGradient id="gold" x2="0" y2="1"><stop stop-color="#ffff9a"/><stop offset=".51" stop-color="#ffe737"/><stop offset=".52" stop-color="#ffcf28"/><stop offset="1" stop-color="#ffb119"/></linearGradient>
<linearGradient id="ice" x2="0" y2="1"><stop stop-color="white"/><stop offset=".52" stop-color="#faffff"/><stop offset=".53" stop-color="#ffe1e8"/><stop offset="1" stop-color="#ffaccd"/></linearGradient>
<path id="spark" d="M0 -24 Q3 -4 17 0 Q3 4 0 24 Q-3 4 -17 0 Q-3 -4 0 -24"/>
</defs>`
function row(word, layout, front, lip, depth, highlight){
  let paths = ''
  for(let [i,[x,y,w,h,angle]] of layout.entries()){
    const p=font.getPath(word[i],0,0,174)
    const b=p.getBoundingBox()
    paths+=`<path transform="translate(${x} ${y}) rotate(${angle}) scale(${w/(b.x2-b.x1)} ${h/(b.y2-b.y1)}) translate(${-(b.x1+b.x2)/2} ${-(b.y1+b.y2)/2})" d="${p.toPathData({flipY:false,decimalPlaces:2})}"/>`
  }
  s+=`<defs><g id="${word}">${paths}</g></defs>`
  const layer=(y,fill,stroke,weight)=>s+=`<use xlink:href="#${word}" y="${y}" fill="${fill}" stroke="${stroke}" stroke-width="${weight}"/>`
  for(const d of [17,7,0])layer(d,'#28134c','#28134c',26)
  for(const d of [13,7,0])layer(d,depth,depth,13)
  layer(4,lip,lip,10)
  layer(0,highlight,highlight,8)
  layer(3,front,'none',0)
}
row('SWEET',[[96,95,96,112,-12],[203,79,127,114,-6],[314,74,86,114,-1],[404,78,86,115,5],[502,92,103,114,12]],'url(#gold)','#ff9721','#da4623','#fff4a3')
row('STREET',[[71,214,81,115,-10],[158,199,90,113,-6],[255,194,97,114,-2],[349,194,79,114,2],[433,200,79,113,6],[525,214,94,115,10]],'url(#ice)','#ff6eae','#ba215d','#fff')
s+='<g fill="#fff"><use xlink:href="#spark" transform="translate(82 55) scale(.9)"/><use xlink:href="#spark" transform="translate(475 166) scale(.84)"/><use xlink:href="#spark" transform="translate(159 224) scale(.52)"/></g></svg>'
writeFileSync('public/title.svg',s)
