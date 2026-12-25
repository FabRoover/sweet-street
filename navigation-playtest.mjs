// Run against the loopback preview. Nothing is posted to the leaderboard.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const url=process.argv[2]||'http://127.0.0.1:5173/'
assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname))
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--enable-unsafe-swiftshader']})
const errors=[]
async function run(width,height){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,serviceWorkers:'block'})
  p.setDefaultTimeout(12000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',route=>{
    const req=route.request()
    return req.method()==='GET'&&new URL(req.url()).origin===new URL(url).origin?route.continue():route.abort()
  })
  const tap=s=>p.locator(s).tap()
  const back=async target=>{
    await p.goBack({waitUntil:'commit'})
    await p.locator(target).waitFor()
  }
  async function visible(s){
    // Check clipping before tap() gets a chance to auto-scroll.
    await p.locator(s).waitFor()
    assert.ok(await p.locator(s).evaluate(b=>{
      const r=b.getBoundingClientRect()
      return r.height>=44&&[r.top+4,r.bottom-4].every(y=>b.contains(document.elementFromPoint(r.left+r.width/2,y)))
    }),s+' must be tappable without scrolling at '+width+'×'+height)
  }
  try{
    await p.goto(url,{waitUntil:'domcontentloaded'})
    await p.waitForFunction(()=>!!document.querySelector('#demo')?.onclick)
    await tap('#demo')
    await tap('#openPreview')
    await visible('#atlasHome')
    await back('#preview')
    await tap('#chooseRunner')
    await tap('#library')
    await tap('#newCharacter')
    await p.locator('.cr-studio').waitFor()
    await back('#wardrobe[open]')
    await p.locator('.cr-studio').waitFor({state:'hidden'})
    await back('body:not(:has(dialog[open])) #preview')
    await p.locator('#setupOptions').evaluate(el=>el.scrollTop=el.scrollHeight)
    await visible('#change')
    await tap('#solo')
    await back('#resume')
    await tap('#pauseSettings')
    await tap('#speedDone')
    await visible('#quitSolo')
    await tap('#quitSolo')
    await back('body:not(:has(dialog[open])) #resume')
    await tap('#resume')
    await tap('#exit')
    await tap('#pick')
    await tap('#goHome')
    await visible('#change')
    await p.keyboard.press('Escape')
    await p.locator('#demo').waitFor()
    await p.waitForFunction(()=>!history.state?.streetMenu)
    assert.equal(p.url(),url)
    console.log('Back, menu and leave checks passed on '+width+'×'+height)
  }finally{await p.close()}
}
try{
  for(const [w,h] of [[320,568],[740,360],[840,800]])await run(w,h)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
