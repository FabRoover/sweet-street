// Run against the local preview. All requests for map data are fixtures, including tiles.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'

const url=process.argv[2]||'http://127.0.0.1:5173/'
assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname))
const town=JSON.parse(readFileSync(new URL('./server/maps-example.json',import.meta.url)))
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--enable-unsafe-swiftshader']})
const errors=[]
async function run(width,height){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,serviceWorkers:'block'})
  p.setDefaultTimeout(10000)
  p.on('pageerror',e=>errors.push(e.message))
  const requests=[]
  await p.route('**/*',route=>{
    const req=route.request(),path=new URL(req.url())
    if(path.hostname==='tile.openstreetmap.org')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'})
    if(path.origin!==new URL(url).origin)return route.abort()
    if(path.pathname==='/api/build'){
      requests.push(req.postDataJSON())
      return route.fulfill({json:{town,stamp:'mock'}})
    }
    if(path.pathname==='/api/search')return route.fulfill({json:{results:[
      {label:'Venice, Italy',lat:45.44,lon:12.32},{label:'Venice, California',lat:33.98,lon:-118.46}
    ]}})
    if(req.method()!=='GET')return route.abort()
    return route.continue()
  })
  const tap=s=>p.locator(s).tap()
  const shown=s=>p.locator(s).waitFor()
  const back=async target=>{
    await p.goBack({waitUntil:'commit'})
    await shown(target)
  }
  const visible=async s=>{
    await shown(s)
    assert.ok(await p.locator(s).evaluate(b=>{
      const r=b.getBoundingClientRect()
      return r.height>=44&&[r.top+5,r.bottom-5].every(y=>b.contains(document.elementFromPoint(r.left+r.width/2,y)))
        &&r.left>=0&&r.right<=innerWidth
    }),s+' clipped at '+width+' × '+height)
  }
  async function save(name){
    await tap('#saveMap')
    await p.fill('[placeholder="Map name"]',name)
    await tap('.extraBox[open] form button')
    await shown('body:not(:has(dialog[open])) #saveMap.saved')
  }
  try{
    await p.goto(url,{waitUntil:'domcontentloaded'})
    await p.waitForFunction(()=>!!document.querySelector('#demo')?.onclick)
    await tap('#demo')
    await shown('#preview')
    await tap('#chooseMode')
    await tap('[data-game=chaos]')
    await tap('#choosePlayers')
    await tap('[data-count="3"]')
    await tap('#chooseRunner')
    await tap('#choices .blue')
    await p.fill('#playerName','MintFox')
    await p.locator('#playerName').blur()
    await visible('#shiftPin')
    await visible('#changeMap')
    await tap('#changeMap')
    await visible('#returnToMap')
    await back('#preview')
    await save('Original')
    await tap('#shiftPin')
    await shown('#playArea')
    await tap('#jumpCity button:nth-child(2)')
    await tap('#earthPlus')
    const pin=()=>p.locator('#pinReadout').getAttribute('title')
    const outline=()=>p.locator('#playArea').evaluate(n=>n.style.width)
    const [centre,size]=await Promise.all([pin(),outline()])
    await tap('#playHere')
    await shown('#preview')
    assert.equal(requests.length,1)
    assert.equal(await p.locator('#saveMap').innerText(),'Save new')
    await visible('#undoMap')
    assert.ok(await p.locator('#mapSwitch').evaluate(row=>row.scrollWidth<=row.clientWidth))
    await visible('#changeMap')
    await visible('#shiftPin')
    await back('#playArea')
    assert.equal(await pin(),centre)
    assert.equal(await outline(),size)
    await tap('#closeMap')
    await tap('#returnToMap')
    await save('New spot')
    // Populate only this disposable browser's library so it has a search box
    // and enough matching entries to scroll, including on a foldable.
    await p.evaluate(()=>new Promise((resolve,reject)=>{
      const open=indexedDB.open('sweet-street')
      open.onerror=reject
      open.onsuccess=()=>{
        const db=open.result
        const tx=db.transaction('maps','readwrite')
        tx.oncomplete=()=>{db.close();resolve()}
        tx.onabort=reject
        for(let i=0;i<9;i++)tx.objectStore('maps').add({
          id:'fixture'+i,name:'Original '+i,added:Date.now()+i,
          town:{water:[],nodes:[],edges:[],radius:220}
        })
      }
    }))
    await tap('#changeMap')
    await tap('#myMaps')
    await shown('.mapList .mapItem[aria-label="Open map New spot"]')
    const query='input[aria-label="Find a saved map"]'
    await p.fill(query,'orig')
    const top=await p.locator('.mapList').evaluate(list=>{list.scrollTop=list.scrollHeight;return list.scrollTop})
    assert.ok(top>0)
    await tap('.mapItem[aria-label="Open map Original"]')
    await shown('#preview')
    await back('.mapItem[aria-label="Open map Original"]')
    assert.equal(await p.inputValue(query),'orig')
    assert.equal(await p.locator('.mapList').evaluate(list=>list.scrollTop),top)
    await tap('.extraBox[open] header button')
    await tap('#returnToMap')
    await tap('#undoMap')
    assert.equal(await p.locator('#placeName').textContent(),'New spot')
    await tap('#undoMap')
    assert.equal(await p.locator('#placeName').textContent(),'Original')
    assert.equal(requests.length,1,'Undo must not rebuild a town')
    assert.equal(await p.locator('#selectedMode').textContent(),'Chaos')
    assert.equal(await p.locator('#selectedPlayers').textContent(),'3 players')
    assert.equal(await p.locator('#selectedRunner').textContent(),'Eloise')
    assert.equal(await p.inputValue('#playerName'),'MintFox')
    await tap('#changeMap')
    await tap('#morePlaces')
    await p.selectOption('#regionFilter','Asia')
    await tap('#osaka')
    await shown('#preview')
    await back('#regionFilter')
    assert.equal(await p.inputValue('#regionFilter'),'Asia')
    await tap('#close')
    await p.fill('#query','Venice')
    await tap('#build')
    await tap('#places button:first-child')
    await shown('#preview')
    await back('#places button:first-child')
    assert.equal(await p.inputValue('#query'),'Venice')
    assert.equal(await p.locator('#places button').count(),2)
    console.log('Map controls, Back, save as new, setup retention and Undo passed at '+width+' × '+height)
  }finally{await p.close()}
}
try{
  for(const [w,h] of [[320,568],[740,360],[840,800]])await run(w,h)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
