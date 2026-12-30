// Two isolated devices. Read the WhatsApp draft URL without opening a
// messaging app. Only join a room created by this test and never post a score.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const published=process.argv.includes('--published')
const base=published?'https://fabroover.github.io/sweet-street/':process.argv[2]||'http://127.0.0.1:5173/'
if(!published)assert.ok(['127.0.0.1','localhost'].includes(new URL(base).hostname))
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const errors=[]
async function phone(width,height){
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,serviceWorkers:'block'})
  page.setDefaultTimeout(published?125000:18000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>{
    const u=new URL(r.request().url())
    if(u.hostname==='wa.me'||/\/api\/(score|team-status)/.test(u.pathname)){
      errors.push(u.pathname)
      return r.abort()
    }
    return r.continue()
  })
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'share',{value:async data=>window.shared=data})
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async url=>window.copied=url}})
  })
  return page
}
const tap=(p,s)=>p.locator(s).tap()
const both=(pages,fn)=>Promise.all(pages.map(fn))
try{
  const pages=await Promise.all([phone(360,740),phone(825,815)])
  const [host,guest]=pages
  await host.goto(base+'?flat',{waitUntil:'domcontentloaded'})
  await host.waitForFunction(()=>!!document.querySelector('#demo')?.onclick)
  await tap(host,'#demo')
  await tap(host,'#chooseMode')
  await tap(host,'#games [data-game=chaos]')
  await tap(host,'#choosePlayers')
  await tap(host,'[data-count="2"]')
  await tap(host,'#create')
  await host.locator('#whatsapp').waitFor()
  const code=await host.innerText('#roomCode')
  const wa=new URL(await host.locator('#whatsapp').getAttribute('href'))
  assert.equal(wa.origin,'https://wa.me')
  const link=wa.searchParams.get('text').split('\n').at(-1)
  assert.equal(link,base+'?join='+code)
  for(const [width,height] of [[320,568],[740,360],[390,844]]){
    await host.setViewportSize({width,height})
    const button=host.locator('#whatsapp')
    await button.scrollIntoViewIfNeeded()
    assert.ok(await button.evaluate(el=>{
      const b=el.getBoundingClientRect()
      return b.height>=44&&b.width>=120&&b.right<=innerWidth&&el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
    }),'WhatsApp invite inaccessible at '+width)
    if(process.env.STREET_TEST_SHOTS)await host.screenshot({path:process.env.STREET_TEST_SHOTS+'/invite-'+width+'.png'})
  }
  await tap(host,'#sendInvite');await tap(host,'#share')
  assert.deepEqual(await host.evaluate(()=>[window.shared.url,window.copied]),[link,link])
  await guest.goto(link,{waitUntil:'domcontentloaded'})
  await both(pages,async p=>{
    await p.locator('#paired').waitFor()
    assert.equal(await p.textContent('#roomCode'),code)
    assert.match(await p.textContent('#roomGame'),/Chaos/)
    assert.equal(new URL(p.url()).searchParams.has('join'),false)
  })
  assert.ok(!await guest.isVisible('#roomCapacity'))
  for(const n of [4,3,4]){
    await tap(host,'#roomCapacity [data-size="'+n+'"]')
    await both(pages,p=>p.waitForFunction(n=>document.getElementById('waitingTitle').textContent==='2 of '+n+' people',n))
    assert.equal(await host.innerText('#roomCode'),code)
  }
  assert.equal(await host.innerText('#shrinkRoom'),'Start with 2')
  assert.ok(!await guest.isVisible('#shrinkRoom'))
  if(process.env.STREET_TEST_SHOTS)await host.screenshot({path:process.env.STREET_TEST_SHOTS+'/start-with-two.png'})
  await tap(host,'#shrinkRoom')
  await both(pages,p=>p.locator('#paired').waitFor())
  await host.waitForFunction(()=>document.getElementById('ready').textContent==='Undo ready')
  await tap(guest,'#ready')
  await both(pages,p=>p.locator('body[data-state=play] #dash').waitFor())
  await both(pages,async p=>{
    assert.equal(await p.locator('#scores .score').count(),3)
    assert.equal(await p.locator('#scores .score[data-cpu=true] small').getAttribute('aria-label'),'Pip · CPU')
  })
  await both(pages,p=>p.waitForFunction(()=>document.querySelector('#timer')?.textContent==='1:49'))
  if(process.env.STREET_TEST_SHOTS)await host.screenshot({path:process.env.STREET_TEST_SHOTS+'/chaos.png'})
  assert.deepEqual(errors,[])
  console.log('Invite, host resize, Start with 2, guest Ready and Chaos passed. No messages or scores sent.')
}finally{await browser.close()}
