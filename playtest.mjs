import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const url=process.env.GAME_URL||'http://127.0.0.1:2589/'
const browser=await chromium.launch({channel:process.env.CHANNEL||(existsSync(chromium.executablePath())?undefined:'chrome'),args:['--enable-unsafe-swiftshader','--disable-renderer-backgrounding','--disable-background-timer-throttling']})
const errors=[]
mkdirSync('output/playwright',{recursive:true})
async function open(phone){
  const p=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1366,height:768},isMobile:phone,hasTouch:phone,deviceScaleFactor:1})
  p.on('pageerror',e=>{console.log('Page error',e);errors.push(e.message)})
  p.on('console',m=>{if(['error','warning'].includes(m.type()))console.log('Console',m.text().slice(0,200))})
  await p.goto(url)
  return p
}
const stage=(p,state,timeout=15000)=>p.locator('body[data-state="'+state+'"]').waitFor({timeout})
async function shot(p,name){
  await p.waitForTimeout(350)
  await p.screenshot({path:'output/playwright/'+(process.env.PREFIX||'')+name+'.png'})
}
try{
  const a=await open(false),b=await open(true)
  await shot(a,'home');await shot(b,'phone')
  await a.getByRole('button',{name:'Try Covent Garden, London'}).click()
  await stage(a,'preview');await shot(a,'town')
  await a.getByRole('button',{name:'Pip',exact:true}).click()
  await a.getByRole('button',{name:'Invite a friend'}).click()
  await stage(a,'waiting');await shot(a,'host')
  const code=await a.locator('#roomCode').textContent()
  assert.match(code,/^[A-Z2-9]{6}$/)
  console.log('Room ready')
  if(process.env.LINK==='1')await b.goto(url+'#join='+code)
  else{
    await b.getByRole('button',{name:'Join with a code'}).tap()
    await b.getByRole('textbox',{name:'Six-character room code'}).fill(code)
    await b.getByRole('button',{name:'Join game'}).tap()
  }
  await stage(b,'waiting');await shot(b,'joined')
  await b.locator('#ready').tap();await a.locator('#ready').click()
  await Promise.all([stage(a,'play'),stage(b,'play')])
  console.log('Playing')
  await shot(a,'count');await shot(b,'count-m')
  await a.locator('#dash:enabled').waitFor()
  await shot(a,'match');await shot(b,'match-m')
  await a.keyboard.down('ArrowLeft')
  await b.touchscreen.tap(202,315)
  await a.keyboard.press('Space')
  await b.locator('#dash').tap()
  await a.waitForTimeout(650)
  await a.keyboard.up('ArrowLeft')
  console.log('Dash',await a.locator('#dash').textContent(),await b.locator('#dash').textContent())
  await shot(a,'run');await shot(b,'run-m')
  if(process.env.FULL==='1'){
    const dirs=['ArrowRight','ArrowDown','ArrowLeft','ArrowUp']
    for(let i=0;i<38&&await a.locator('#play').isVisible();i++){
      await a.keyboard.press(dirs[(i*3+1)%4])
      await b.touchscreen.tap(178+Math.round(Math.cos(i)*118),420+Math.round(Math.sin(i)*130))
      if(i%3===0)await a.keyboard.press('Space')
      if(i%3===1&&await b.locator('#dash').isEnabled())await b.locator('#dash').tap({timeout:1000}).catch(()=>{})
      await a.waitForTimeout(1880)
      if(i%10===0)console.log('Remaining',await a.locator('#timer').textContent(),await a.locator('#scores').innerText())
    }
    await Promise.all([stage(a,'result',45000),stage(b,'result',45000)])
    await shot(a,'end');await shot(b,'end-m')
    for(const id of ['#result0','#result1'])assert.equal(await a.locator(id).textContent(),await b.locator(id).textContent())
    console.log('Result',await a.locator('#result').innerText())
    await a.locator('#again').click();await b.locator('#again').tap()
    await Promise.all([stage(a,'play'),stage(b,'play')])
    console.log('Rematch started')
  }
  await b.locator('#exit').tap()
  await b.getByRole('dialog').getByRole('button',{name:'Leave game',exact:true}).tap()
  await Promise.all([stage(a,'home'),stage(b,'home')])
  await b.locator('#demo').tap();await stage(b,'preview');await shot(b,'phone-preview')
  assert.deepEqual(errors,[])
  console.log('Pass')
}finally{await browser.close()}

