import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'

const url=process.env.GAME_URL||'http://127.0.0.1:2589/'
const browser=await chromium.launch({
  channel:process.env.CHANNEL||(existsSync(chromium.executablePath())?undefined:'chrome'),
  args:['--enable-unsafe-swiftshader','--disable-renderer-backgrounding','--disable-background-timer-throttling']
})
const errors=[]
mkdirSync('output/playwright',{recursive:true})
const full=process.env.FULL==='1'
const phone=process.env.PHONE!=='0'
const p=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1366,height:768},
  isMobile:phone,hasTouch:phone,deviceScaleFactor:1})
const stage=(s,t=15000)=>p.locator('body[data-state="'+s+'"]').waitFor({timeout:t})
const shot=async name=>{
  await p.waitForTimeout(300)
  await p.screenshot({path:'output/playwright/'+(process.env.PREFIX||'')+'solo-'+name+'.png'})
}
const hit=async id=>phone?p.locator(id).tap():p.locator(id).click()
const gameRequests=[]
const names=['Clara','Eloise']
async function freshRound(){
  await stage('play')
  assert.equal(await p.locator('#timer').textContent(),'2:00')
  assert.deepEqual(await p.locator('#scores .score b').allTextContents(),['0.0s','0.0s'])
  assert.equal(await p.locator('#transfer').count(),1)
  assert.equal(await p.locator('#jumpTime').isVisible(),false)
  assert.equal(await p.locator('#dash span').textContent(),'Dash')
  assert.equal(await p.getByRole('button',{name:/chase/i}).count(),0)
}
p.on('pageerror',e=>{console.log('Page error',e);errors.push(e.message)})
p.on('websocket',s=>gameRequests.push(s.url()))
p.on('request',r=>{if(/\/(api\/|health|matchmake)/.test(new URL(r.url()).pathname))gameRequests.push(r.url())})
async function runner(i){
  await hit('#chooseRunner')
  await hit('#choices button:nth-child('+(i+1)+')')
  assert.equal(await p.locator('#choices button[aria-pressed=true]').textContent(),names[i])
  assert.ok((await p.locator('#opponent').textContent()).includes(names[1-i]))
  await hit('#solo')
  await freshRound()
  assert.equal(await p.locator('#p'+i+' small').textContent(),names[i]+' · YOU')
  assert.equal(await p.locator('#p'+(1-i)+' small').textContent(),names[1-i]+' · CPU')
  await shot(names[i]+'-count')
}
try{
  await p.goto(url)
  await shot('home')
  await hit('#demo')
  await stage('preview')
  await shot('preview')
  await runner(0)
  // The retired C shortcut must leave Clara idle. The CPU takes the crown.
  await p.keyboard.press('c')
  await p.waitForFunction(()=>parseFloat(document.querySelector('#p1 b').textContent)>0,{},{timeout:16000})
  await p.locator('#jumpTime').waitFor({state:'visible',timeout:5000})
  assert.equal(await p.locator('#p0 b').textContent(),'0.0s')
  console.log('Eloise scored while Clara waited')
  await shot('cpu')
  await hit('#exit')
  await p.locator('#resume').waitFor()
  const time=await p.locator('#timer').textContent()
  await shot('paused')
  await p.waitForTimeout(1200)
  assert.equal(time,await p.locator('#timer').textContent())
  await hit('#resume')
  await p.waitForFunction(t=>document.querySelector('#timer').textContent!==t,time)
  await hit('#exit')
  await hit('#pick')
  await hit('#goHome')
  await stage('preview')
  await runner(1)
  // At the Covent Garden starting line the crown is just right of centre.
  if(phone)await p.touchscreen.tap(248,430)
  else await p.keyboard.press('ArrowRight')
  await p.locator('#dash:enabled').waitFor({timeout:15000})
  if(phone)await hit('#dash')
  else await p.keyboard.press('Space')
  await p.locator('#dash.sprinting').waitFor({timeout:3000})
  await p.locator('#dash.cooling').waitFor({timeout:6000})
  assert.ok(parseFloat(await p.locator('#dash small').textContent())>0)
  assert.equal(await p.locator('#dash').isEnabled(),false)
  assert.equal(await p.locator('#dash span').textContent(),'Dash')
  await p.waitForFunction(()=>parseFloat(document.querySelector('#p1 b').textContent)>0)
  await shot('run')
  console.log('Eloise dashed and scored under human control')
  await p.waitForFunction(()=>parseFloat(document.querySelector('#p0 b').textContent)>0,{},{timeout:48000})
  console.log('Clara scored under computer control')
  if(full){
    await stage('result',190000)
    await shot('result')
    console.log('Final scores',await p.locator('#result0').textContent(),await p.locator('#result1').textContent())
    await p.locator('#leaveRoom').waitFor({timeout:30000})
    assert.ok(await p.locator('#resultSetup').isVisible())
    await hit('#again')
    await freshRound()
    assert.equal(await p.locator('#p1 small').textContent(),'Eloise · YOU')
    console.log('Solo rematch started')
  }
  assert.deepEqual(gameRequests,[])
  await hit('#exit')
  if(process.env.INVITE==='1'){
    await hit('#pick')
    await hit('#goHome')
    await hit('#choosePlayers')
    await hit('[data-count="2"]')
    await hit('#create')
    await stage('waiting',140000)
    const b=await browser.newPage()
    b.on('pageerror',e=>errors.push(e.message))
    await b.goto(url+'#join='+await p.locator('#roomCode').textContent())
    await p.locator('#paired').waitFor()
    await b.locator('#ready').click()
    await hit('#ready')
    await freshRound()
    await b.locator('#play').waitFor()
    assert.equal(await p.locator('#p1 small').textContent(),'Eloise · YOU')
    assert.equal(await p.locator('#p0 small').textContent(),'Clara')
    assert.equal(await b.locator('#p0 small').textContent(),'Clara · YOU')
    console.log('Switched to a real two-browser match with the same runner')
    await hit('#exit')
    await hit('#endRoom')
    await hit('#goHome')
    await b.locator('body[data-state=home]').waitFor()
  }else{
    await hit('#quitSolo')
    await hit('#goHome')
  }
  await stage('home')
  assert.deepEqual(errors,[])
  console.log('Solo tests passed')
} catch(e){
  await shot('failed')
  throw e
} finally{await browser.close()}
