import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'

// Run against a built copy of the game. Use actual multi-touch input so
// Chromium decides which finger gets a compatibility click.
const url=process.argv[2]||'http://127.0.0.1:2589/'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--disable-renderer-backgrounding','--disable-background-timer-throttling']})
const out='output/playwright/thumbs-'
const errors=[]
async function check(width,height,online){
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true})
  let friend
  page.setDefaultTimeout(18000)
  page.on('pageerror',e=>errors.push(e.message))
  const cdp=await page.context().newCDPSession(page)
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints})
  const centre=async(id,number)=>{
    const box=await page.locator('#'+id).boundingBox()
    return {id:number,x:Math.round(box.x+box.width*.5),y:Math.round(box.y+box.height*.5)}
  }
  const dash=page.locator('#dash')
  const endpoint=online?'together':'solo'
  await page.goto(url)
  await page.waitForFunction(()=>!!document.querySelector('#demo')?.onclick)
  await page.locator('#demo').tap()
  if(online){
    await page.tap('#chooseMode')
    await page.locator('#games [data-game="apocalypse"]').tap()
    await page.tap('#choosePlayers')
    await page.locator('[data-count="2"]').tap()
    await page.tap('#chooseRunner')
    await page.locator('#choices button').nth(1).tap()
    await page.locator('#create').tap()
    await page.locator('#roomCode').waitFor({timeout:125000})
    const code=await page.locator('#roomCode').textContent()
    friend=await browser.newPage({viewport:{width:410,height:900},isMobile:true,hasTouch:true})
    friend.on('pageerror',e=>errors.push(e.message))
    await friend.goto(url+'#join='+code)
    await friend.locator('#ready').tap()
    await page.locator('#ready').tap()
  }else await page.locator('#solo').tap()
  await page.locator('#play').waitFor()
  assert.equal(await page.locator('body').getAttribute('data-game'),online?'apocalypse':'classic')
  const d=await centre('dash',2)
  const left={x:Math.round(width*.15),y:Math.round(height*.69),id:1}
  const moved={...left,x:left.x+50,y:left.y-43}
  assert.equal(await page.getByRole('button',{name:/chase/i}).count(),0)
  for(const id of ['dash','audio','exit']){
    const box=await page.locator('#'+id).boundingBox()
    assert.ok(box.x>width/2 && box.y+box.height<=height && box.x+box.width<=width,id+' should be on the right')
  }
  await page.evaluate(()=>{
    // Sample the game clock when the button changes phases. Real elapsed
    // time can vary with rendering speed, network latency and input buffering.
    const button=document.querySelector('#dash')
    let sprinting=false
    window.presses=[]
    new MutationObserver(()=>{
      const next=button.classList.contains('sprinting')
      if(next===sprinting)return
      sprinting=next
      const seconds=parseFloat(button.querySelector('small').textContent)
      if(next)window.presses.push({sprint:seconds,label:button.querySelector('span').textContent})
      else if(button.classList.contains('cooling'))window.presses.at(-1).cooldown=seconds
    }).observe(button,{attributes:true,attributeFilter:['class']})
    window.orders=[]
    document.addEventListener('pointerdown',e=>window.orders.push([e.target.closest('button')?.id||e.target.id,e.isPrimary]))
  })
  await page.locator('#dash:enabled').waitFor()
  await touch('Start',left)
  await touch('Move',moved)
  await touch('Start',moved,d)
  await page.locator('#dash.sprinting').waitFor({timeout:2200})
  await touch('End',d)
  await touch('Move',{...moved,x:moved.x+18})
  await touch('End')
  await page.locator('#dash.cooling').waitFor()
  assert(await dash.isDisabled())
  // An extra tap on cooldown must not restart or queue a sprint.
  await touch('Start',d)
  await touch('End')
  assert(await dash.isDisabled())
  await page.screenshot({path:out+width+'-'+endpoint+'.png'})
  assert.equal(await page.locator(online?'#p1 small':'#p0 small').textContent(),(online?'Eloise':'Clara')+' · YOU')
  await page.locator('#dash:enabled').waitFor()
  await touch('Start',d)
  await touch('Start',d,left)
  await touch('Move',d,moved)
  await page.locator('#dash.sprinting').waitFor({timeout:2200})
  await touch('End',d)
  await touch('Move',{...moved,x:moved.x+20})
  await touch('End')
  await page.locator('#dash.cooling').waitFor()
  const result=await page.evaluate(()=>({presses:window.presses,orders:window.orders}))
  console.log(endpoint,width,height,result)
  assert(result.orders.some(([target,primary])=>target==='dash'&&!primary))
  assert(result.orders.some(([target,primary])=>target==='town'&&!primary))
  assert.equal(result.presses.length,2)
  for(const {sprint,cooldown,label} of result.presses){
    assert.equal(label,'Dash')
    // Allow one slow solo frame or skipped online snapshots at either end.
    assert.ok(sprint>=1.2&&sprint<=1.5,'expected a 1.5s sprint, saw '+sprint)
    assert.ok(cooldown>=3.2&&cooldown<=3.5,'expected 3.5s remaining on the 5s cooldown, saw '+cooldown)
  }
  if(online){
    await page.locator('#exit').tap()
    await page.locator('#endRoom').tap()
    await page.locator('#goHome').tap()
    await friend.locator('#home').waitFor()
    await friend.close()
  }
  await page.close()
}
try{
  await check(390,844,false)
  await check(872,810,true)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
