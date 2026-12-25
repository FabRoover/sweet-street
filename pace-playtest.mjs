// Use a built copy. Exercise the actual slider, saved solo preference,
// host speed and a second device joining with a different local setting.
import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {mkdirSync} from 'node:fs'

const url=process.argv[2]||'http://127.0.0.1:2589/'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--disable-renderer-backgrounding','--disable-background-timer-throttling']})
const errors=[]
mkdirSync('output/playwright',{recursive:true})
async function open(width,height){
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true})
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(url)
  return page
}
async function choose(page,speed){
  const slider=page.locator('#speed')
  const box=await slider.boundingBox()
  assert.ok(box)
  await page.touchscreen.tap(box.x+15.5+(box.width-31)*(speed-.5),box.y+box.height*.5)
  assert.equal(await slider.inputValue(),String(speed))
  assert.equal(await page.locator('#paceValue').innerText(),speed+'×')
}
const shot=(p,s)=>p.screenshot({path:'output/playwright/pace-'+s+'.png'})
try{
  const a=await open(390,844)
  assert.equal(await a.locator('#paceBadge').innerText(),'0.8×')
  await a.tap('#paceButton')
  await choose(a,1.5)
  await a.tap('[data-pace="0.8"]')
  assert.equal(await a.locator('#speed').inputValue(),'0.8')
  assert.match(await a.locator('#paceInfo').innerText(),/always last 2 minutes/)
  await choose(a,.7)
  await shot(a,'slider')
  await a.tap('#speedDone')
  await a.reload()
  assert.equal(await a.locator('#paceBadge').innerText(),'0.7×')
  await a.tap('#demo')
  await a.tap('#solo')
  await a.locator('#dash:enabled').waitFor()
  await a.waitForTimeout(950)
  await shot(a,'race')
  await a.tap('#exit')
  const clock=await a.locator('#timer').textContent()
  await a.tap('#pauseSettings')
  await choose(a,1.4)
  await a.tap('#speedDone')
  await shot(a,'pause')
  assert.equal(await a.locator('#timer').textContent(),clock)
  await a.tap('#resume')
  await a.waitForFunction(t=>document.querySelector('#timer').textContent!==t,clock)
  await a.tap('#exit')
  await a.tap('#pick')
  await a.tap('#goHome')
  await a.tap('#paceButton')
  await choose(a,1.2)
  await a.tap('#speedDone')
  await a.tap('#choosePlayers')
  await a.tap('[data-count="2"]')
  await a.tap('#create')
  await a.locator('#roomCode').waitFor({timeout:130000})
  const code=await a.locator('#roomCode').textContent()
  const b=await open(872,810)
  await b.tap('#paceButton')
  await choose(b,.5)
  await b.tap('#speedDone')
  await b.goto(url+'#join='+code)
  for(const page of [a,b]){
    await page.locator('#iam').filter({hasText:'Game speed 1.2×'}).waitFor({timeout:20000})
    await page.tap('#ready')
  }
  await Promise.all([a,b].map(page=>page.locator('#dash:enabled').waitFor()))
  await a.waitForTimeout(1400)
  await shot(b,'online')
  const times=await Promise.all([a,b].map(page=>page.locator('#timer').innerText()))
  assert.equal(times[0],times[1])
  await a.tap('#exit')
  await a.tap('#endRoom')
  await a.tap('#goHome')
  await b.locator('#home').waitFor()
  assert.equal(await b.locator('#paceBadge').innerText(),'0.5×')
  assert.deepEqual(errors,[])
  console.log('Solo slider, pause, saved speed, 1.2× room, shared clock and guest preference passed.')
}finally{await browser.close()}
