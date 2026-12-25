// Run from the game root with node art/boss-portraits.mjs after changing a
// rig. Bake the actual meshes for 2D lessons, cards and the canvas fallback.
// A phone never has to open a second WebGL context for a portrait.
import {chromium} from 'playwright'
import {build} from 'esbuild'
import {writeFileSync} from 'node:fs'

const {outputFiles}=await build({
  stdin:{contents:`
    import * as T from 'three'
    import {bossFigure} from './src/boss-figures'
    import {ANGLE,TILT} from './shared/play'
    const cell=160,frames=12
    const canvas=document.createElement('canvas')
    canvas.width=cell*frames;canvas.height=cell*4
    const pen=canvas.getContext('2d')
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
    renderer.setSize(cell*2,cell*2)
    const scene=new T.Scene()
    const sun=new T.DirectionalLight(0xffecd3,2.12)
    sun.position.set(-60,100,65)
    scene.add(new T.HemisphereLight(0xfff8ff,0xffd6ec,1.94),sun)
    const camera=new T.OrthographicCamera(-.85,.85,.85,-.85,.1,30)
    camera.position.set(Math.sin(ANGLE)*10,Math.tan(TILT)*10,Math.cos(ANGLE)*10)
    camera.lookAt(0,0,0)
    for(const [row,kind] of ['count','donut','jelly','ice'].entries()){
      const {group,pose}=bossFigure(kind)
      scene.add(group)
      for(let i=0;i<frames;i++){
        const phase=2*Math.PI*i/frames
        group.rotation.y=ANGLE+.16*Math.sin(phase)
        pose(phase/(kind==='jelly'?7:12))
        const rim=group.getObjectByName('boss:donut:wheel')
        if(rim)rim.rotation.z=phase
        renderer.render(scene,camera)
        pen.drawImage(renderer.domElement,i*cell,row*cell,cell,cell)
      }
      scene.remove(group)
    }
    window.sheet=canvas.toDataURL('image/webp',.93)
    renderer.dispose()
  `,resolveDir:process.cwd()},bundle:true,write:false
})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage()
  page.on('pageerror',err=>console.error(err.message))
  await page.addScriptTag({content:outputFiles[0].text})
  const sheet=await page.evaluate(()=>window.sheet)
  if(!sheet?.startsWith('data:image/webp;base64,'))throw Error('Missing portrait artwork')
  writeFileSync('public/icons/bosses.webp',Buffer.from(sheet.split(',')[1],'base64'))
}finally{await browser.close()}
