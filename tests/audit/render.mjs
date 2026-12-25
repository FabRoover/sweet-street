import {build} from 'esbuild'
import {chromium} from 'playwright'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {dirname} from 'node:path'
import {fileURLToPath} from 'node:url'

const viewport={width:448,height:424}

// Runs synchronously inside Chrome. Capture the map before Chrome clears the
// WebGL back buffer. Labels and the pin live on a second canvas and could hide
// missing land or buildings, so the audit deliberately omits that layer.
function snapshot(json){
  const view=window.auditView
  view.setTown(JSON.parse(json))
  view.explore(true)
  view.render(0,0)
  const surface=document.getElementById('town'),gl=surface.getContext('webgl2')
  const triangles=view.renderer?.info.render.triangles
  if(!triangles||!gl||gl.isContextLost()||gl.getError()!==gl.NO_ERROR){
    throw Error('3D map render failed or WebGL context lost')
  }
  const {width,height}=surface
  const out=document.createElement('canvas')
  out.width=width;out.height=height
  const ctx=out.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(surface,0,0)
  const pixels=ctx.getImageData(0,0,width,height).data
  const bins=new Set()
  let count=0
  for(let i=0;i<pixels.length;i+=4){
    if(pixels[i+3]<245)continue
    count++
    bins.add((pixels[i]>>4)*256+(pixels[i+1]>>4)*16+(pixels[i+2]>>4))
  }
  const coverage=count/(width*height),colors=bins.size
  if(coverage<.03||colors<5)throw Error('Blank 3D frame ('+colors+' colours, '+Math.round(coverage*100)+'% filled)')
  ctx.globalCompositeOperation='destination-over'
  ctx.fillStyle='#85d9fe'
  ctx.fillRect(0,0,width,height)
  return {width,height,triangles,coverage,colors,jpeg:out.toDataURL('image/jpeg',.9)}
}

// Bundle the actual game from source, including uncommitted fixes. Never load
// a hosted copy, make a room or write to the user's browser profile.
export async function openRenderer(){
  const {outputFiles}=await build({
    entryPoints:[fileURLToPath(new URL('../../src/view.ts',import.meta.url))],
    bundle:true,write:false,format:'iife',globalName:'Street',
    loader:{'.css':'empty'},define:{'import.meta.env.BASE_URL':"'./'"}
  })
  const html=(await readFile(new URL('../../index.html',import.meta.url),'utf8'))
    .replace(/<script [^>]*src="\.\/src\/main.ts"[^>]*><\/script>/,'<script src="/game.js"></script>')
  const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--enable-unsafe-swiftshader']})
  let page
  async function initialise(){
    await page?.close()
    page=await browser.newPage({viewport,serviceWorkers:'block'})
    const origin='http://127.0.0.1/'
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.route('**/*',route=>{
      const url=route.request().url()
      if(url===origin)return route.fulfill({contentType:'text/html',body:html})
      if(url===origin+'game.js')return route.fulfill({contentType:'text/javascript',body:outputFiles[0].text})
      return route.abort()
    })
    await page.goto(origin)
    if(errors.length)throw Error(errors[0])
    await page.evaluate(()=>{
      window.auditView=new Street.View()
      if(!window.auditView.renderer)throw Error('Chrome must support WebGL 2 to audit 3D maps')
    })
  }
  try{await initialise()}catch(e){await browser.close();throw e}
  return {
    async render(town,filename){
      const json=JSON.stringify(town)
      if(!page||page.isClosed())await initialise()
      let result,timer
      try{
        result=await Promise.race([page.evaluate(snapshot,json),new Promise((_,reject)=>{
          timer=setTimeout(()=>reject(Error('3D map took over 30 seconds')),30000)
        })])
      }catch(e){
        // A bad mesh or a failed WebGL context should not taint later maps.
        await page.close().catch(()=>{})
        throw e
      }finally{clearTimeout(timer)}
      const {jpeg,...metrics}=result
      if(!jpeg.startsWith('data:image/jpeg;base64,'))throw Error('Could not encode map')
      await mkdir(dirname(filename),{recursive:true})
      await writeFile(filename,Buffer.from(jpeg.split(',')[1],'base64'))
      return metrics
    },
    close:()=>browser.close()
  }
}
