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
async function freshRound(p){
  await stage(p,'play')
  assert.equal(await p.locator('#timer').textContent(),'2:00')
  assert.deepEqual(await p.locator('#scores .score:visible b').allTextContents(),['0.0s','0.0s','0.0s'])
  assert.equal(await p.locator('#transfer').count(),1)
  assert.equal(await p.locator('#jumpTime').isVisible(),false)
  assert.equal(await p.locator('#dash span').textContent(),'Dash')
  assert.equal(await p.getByRole('button',{name:/chase/i}).count(),0)
}
async function transfer(p){
  await p.locator('#jumpTime').waitFor({state:'visible',timeout:15000})
  assert.match(await p.locator('#jumpTime').textContent(),/^\d+s$/)
}
async function recharging(p){
  await p.locator('#dash.sprinting').waitFor({timeout:3000})
  await p.locator('#dash.cooling').waitFor({timeout:6000})
  assert.ok(parseFloat(await p.locator('#dash small').textContent())>0)
  assert.equal(await p.locator('#dash').isEnabled(),false)
  assert.equal(await p.locator('#dash span').textContent(),'Ready in')
}
async function shot(p,name){
  await p.waitForTimeout(350)
  await p.screenshot({path:'output/playwright/'+(process.env.PREFIX||'')+name+'.png'})
}
try{
  const a=await open(false),b=await open(true)
  await shot(a,'home');await shot(b,'phone')
  await a.getByRole('button',{name:'London, Covent Garden'}).click()
  await stage(a,'preview');await shot(a,'town')
  await a.locator('#chooseRunner').click()
  await a.locator('#choices button:nth-child(2)').click()
  await a.locator('#choosePlayers').click()
  await a.locator('#party [data-count="2"]').click()
  await a.locator('#create').click()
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
  await Promise.all([freshRound(a),freshRound(b)])
  console.log('Playing')
  await shot(a,'count');await shot(b,'count-m')
  await a.locator('#dash:enabled').waitFor()
  // Neither the old shortcut nor waiting for the game to start should
  // send a runner towards the crown. Leave the second player untouched.
  await a.keyboard.press('c')
  await a.waitForFunction(()=>document.querySelector('#timer').textContent<='1:58')
  for(const p of [a,b]){
    assert.deepEqual(await p.locator('#scores .score:visible:not([data-cpu=true]) b').allTextContents(),['0.0s','0.0s'])
    // The jump clock counts down even before either player takes the crown.
    await transfer(p)
  }
  // On the Covent Garden start, the crown is to Eloise's right.
  await a.keyboard.press('ArrowRight')
  await Promise.all([a,b].map(p=>p.locator('#scores .holder').waitFor({timeout:10000})))
  await shot(a,'match');await shot(b,'match-m')
  await a.keyboard.down('ArrowLeft')
  await b.touchscreen.tap(202,315)
  await Promise.all([a.locator('#dash:enabled').waitFor(),b.locator('#dash:enabled').waitFor()])
  await Promise.all([a.keyboard.press('Space'),b.locator('#dash').tap()])
  await Promise.all([recharging(a),recharging(b)])
  await a.waitForTimeout(650)
  await a.keyboard.up('ArrowLeft')
  console.log('Dash',await a.locator('#dash').textContent(),await b.locator('#dash').textContent())
  await shot(a,'run');await shot(b,'run-m')
  if(process.env.FULL==='1'){
    const dirs=['ArrowRight','ArrowDown','ArrowLeft','ArrowUp']
    const interval=1880
    for(let i=0;i<Math.ceil(120000/interval)&&await a.locator('body[data-state=play]').count();i++){
      await a.keyboard.press(dirs[(i*3+1)%4])
      await b.touchscreen.tap(178+Math.round(Math.cos(i)*118),420+Math.round(Math.sin(i)*130))
      if(i%3===0)await a.keyboard.press('Space')
      if(i%3===1&&await b.locator('#dash').isEnabled())await b.locator('#dash').tap({timeout:1000}).catch(()=>{})
      await a.waitForTimeout(interval)
      if(i%10===0)console.log('Remaining',await a.locator('#timer').textContent(),await a.locator('#scores').innerText())
    }
    await Promise.all([stage(a,'result',75000),stage(b,'result',75000)])
    await shot(a,'end');await shot(b,'end-m')
    for(const id of ['#result0','#result1','#result2'])assert.equal(await a.locator(id).textContent(),await b.locator(id).textContent())
    console.log('Result',await a.locator('#result').innerText())
    await a.locator('#again').click()
    await b.locator('#again').tap()
    await Promise.all([freshRound(a),freshRound(b)])
    console.log('Rematch started')
  }
  await b.locator('#exit').tap()
  await b.locator('#endRoom').tap()
  await b.locator('#goHome').tap()
  await a.locator('#confirm').click()
  await Promise.all([stage(a,'home'),stage(b,'home')])
  await b.locator('#demo').tap();await stage(b,'preview');await shot(b,'phone-preview')
  assert.deepEqual(errors,[])
  console.log('Pass')
}finally{await browser.close()}
