import test from 'node:test'
import assert from 'node:assert/strict'
import {createLookup,publicSearch} from '../build/shared/places.js'

const backup='https://opengeocoder.net/api/v1/geocode'
const text='10 Downing Street, London, United Kingdom'
const feature={properties:{housenumber:'10',street:'Downing Street',city:'London',country:'United Kingdom'},
  geometry:{coordinates:[-.127603,51.50333]}}
const result={lat:51.50333,lon:-.127603,display_name:'10 Downing Street, London, SW1A 2AA, United Kingdom',
  type:'building',source:'geoapify'}
const match={label:result.display_name,lat:result.lat,lon:result.lon,via:'geoapify'}
const success={results:[result],provider:{name:'geoapify'}}

// No real fetch, even for a surprise retry. Record requests outside the
// mock so that provider failure handling cannot swallow test assertions.
function offline(t,...responses){
  const requests=[]
  t.mock.method(globalThis,'fetch',async(input,options)=>{
    const req=new Request(input,options)
    const next=responses[requests.length]
    requests.push(req)
    if(next===undefined)throw Error('Unexpected request')
    if(typeof next==='function')return next(req)
    return next instanceof Response?next:Response.json(next)
  })
  const lookup=createLookup()
  const endpoints=()=>requests.map(r=>r.url.split('?')[0])
  assert.deepEqual(endpoints(),[])
  return {lookup,requests,endpoints}
}

test('coordinates and invalid input never leave the device',async t=>{
  const {lookup,endpoints}=offline(t)
  assert.deepEqual(await lookup(' 51.51, -0.12 '),[{label:'51.51, -0.12',lat:51.51,lon:-.12}])
  for(const bad of ['','a','x'.repeat(181),'90, 0','0, -181'])await assert.rejects(lookup(bad))
  assert.deepEqual(endpoints(),[])
})

test('one valid Photon result bypasses the backup and ignores duplicates and invalid coordinates',async t=>{
  const {lookup,requests,endpoints}=offline(t,{features:[feature,feature,
    {...feature,geometry:{coordinates:[30,40]}},
    {...feature,properties:{name:'Another label'}},
    {properties:{name:'Off map'},geometry:{coordinates:[190,51]}}]})
  const hits=await lookup(' 10   Downing Street,\tLondon, U.K. ')
  assert.deepEqual(hits,[{label:text,lat:result.lat,lon:result.lon}])
  assert.deepEqual(endpoints(),['https://photon.komoot.io/api/'])
  assert.equal(new URL(requests[0].url).searchParams.get('q'),text)
})

for(const [reason,response] of [
  ['network failure',()=>{throw new TypeError('Offline')}],
  ['service outage',new Response(null,{status:503})],
  ['malformed JSON',new Response('not JSON')],
  ['invalid response shape',{}],
  ['empty result',{features:[]}],
  ['off-map result',{features:[{...feature,geometry:{coordinates:[1,91]}}]}]
]){
  test('Photon fallback on '+reason+' makes one backup request without credentials or a referrer',async t=>{
    const {lookup,requests,endpoints}=offline(t,response,success)
    const notify=t.mock.fn()
    assert.deepEqual(await lookup(' 10 Downing  Street, London, UK ',publicSearch,{},notify),[match])
    assert.equal(notify.mock.callCount(),1)
    assert.deepEqual(endpoints(),[publicSearch,backup])
    for(const req of requests){
      assert.equal(new URL(req.url).searchParams.get('q'),text)
      assert.equal(req.referrerPolicy,'no-referrer')
      assert.equal(req.credentials,'omit')
      assert.equal(req.cache,'no-store')
      assert.equal(new URL(req.url).hash,'')
    }
  })
}

test('a successful backup result is reused without submitting the address again',async t=>{
  const {lookup,endpoints}=offline(t,{features:[]},success)
  assert.deepEqual(await lookup(text),[match])
  assert.deepEqual(await lookup('  10   Downing Street, London, United Kingdom  '),[match])
  assert.deepEqual(endpoints(),[publicSearch,backup])
})

test('a stalled provider times out without cancelling the submitted search',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const caller=new AbortController()
  const {lookup,endpoints}=offline(t,req=>new Promise((_,reject)=>{
    req.signal.addEventListener('abort',()=>reject(req.signal.reason),{once:true})
  }),success)
  const pending=lookup(text,publicSearch,{signal:caller.signal})
  assert.deepEqual(endpoints(),[publicSearch])
  t.mock.timers.tick(4000)
  assert.deepEqual(await pending,[match])
  assert.equal(caller.signal.aborted,false)
  assert.deepEqual(endpoints(),[publicSearch,backup])
})

test('numbered searches flag street-level results and retain fallback attribution',async t=>{
  const street={geometry:feature.geometry,properties:{type:'street',name:'Downing Street'}}
  const primary=offline(t,{features:[street]})
  assert.deepEqual(await primary.lookup(text),[{label:'Downing Street',lat:result.lat,lon:result.lon,approximate:true}])
  assert.deepEqual(primary.endpoints(),[publicSearch])
  const alternative=offline(t,{features:[]},{results:[
    {lat:result.lat,lon:result.lon,display_name:'Downing Street',addresstype:'road'}
  ]})
  assert.deepEqual(await alternative.lookup(text),[{
    label:'Downing Street',lat:result.lat,lon:result.lon,via:'opengeocoder',approximate:true
  }])
})

test('a new search too soon is throttled locally rather than silently sent to the backup',async t=>{
  t.mock.method(Date,'now',()=>1800000000000)
  const {lookup,endpoints}=offline(t,{features:[feature]},success)
  await lookup(text)
  await assert.rejects(lookup('Covent Garden, London'))
  assert.deepEqual(endpoints(),[publicSearch])
})

test('backup labels and coordinates are unique, valid and credited to the provider',async t=>{
  const good={...result,source:'opencage'}
  const {lookup,endpoints}=offline(t,{features:[]},{provider:{name:'opencage'},results:[
    good,{...good,lat:52},{...good,display_name:'Another label'},
    {...good,display_name:'Out of range',lat:91,lon:12},
    {...good,display_name:'Bad longitude',lat:52,lon:185},
    {...good,display_name:'Missing latitude',lat:null,lon:7}
  ]})
  assert.deepEqual(await lookup(text),[{...match,via:'opencage'}])
  assert.deepEqual(endpoints(),[publicSearch,backup])
})

test('caller cancellation during Photon never discloses the query to a backup',async t=>{
  const controller=new AbortController()
  const {lookup,requests,endpoints}=offline(t,()=>{
    controller.abort()
    throw controller.signal.reason
  },success)
  await assert.rejects(lookup(text,publicSearch,{signal:controller.signal}))
  assert.deepEqual(endpoints(),[publicSearch])
  assert.equal(requests[0].signal.aborted,true)
})

test('a configured Photon URL keeps queries private even during an outage',async t=>{
  const custom='https://private.example/api/'
  const {lookup,endpoints}=offline(t,new Response(null,{status:502}),success)
  await assert.rejects(lookup(text,custom))
  assert.deepEqual(endpoints(),[custom])
})

test('an empty result from a custom search stays with that provider',async t=>{
  const custom='https://private.example/api/'
  const {lookup,endpoints}=offline(t,{features:[]},success)
  assert.deepEqual(await lookup(text,custom),[])
  assert.deepEqual(endpoints(),[custom])
})

test('a 429 from Photon uses the backup once without retrying Photon',async t=>{
  const {lookup,endpoints}=offline(t,new Response(null,{status:429}),success)
  assert.deepEqual(await lookup(text),[match])
  assert.deepEqual(endpoints(),[publicSearch,backup])
})

test('a 429 from the backup ends the submission without another request',async t=>{
  const {lookup,endpoints}=offline(t,new Response(null,{status:503}),new Response(null,{status:429}),success)
  await assert.rejects(lookup(text))
  assert.deepEqual(endpoints(),[publicSearch,backup])
})

test('Retry-After applies across searches and lets Photon resume once the wait expires',async t=>{
  let now=1800000000000
  t.mock.method(Date,'now',()=>now)
  const busy=new Response(null,{status:429,headers:{'Retry-After':'90'}})
  const {lookup,endpoints}=offline(t,busy,success,{results:[]},{features:[feature]})
  assert.deepEqual(await lookup(text),[match])
  now+=70_000
  assert.deepEqual(await lookup('Somewhere else'),[])
  assert.deepEqual(endpoints(),[publicSearch,backup,backup])
  now+=20_000
  assert.equal((await lookup('Downing Street, London'))[0].label,text)
  assert.deepEqual(endpoints(),[publicSearch,backup,backup,publicSearch])
})

test('repeated submissions use a short-lived cache and search again after expiry',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1800000000000})
  const {lookup,endpoints}=offline(t,{features:[]},success,{features:[feature]})
  assert.deepEqual(await lookup(text),[match])
  t.mock.timers.tick(599999)
  assert.deepEqual(await lookup(text),[match])
  t.mock.timers.tick(1)
  assert.equal((await lookup(text))[0].label,text)
  assert.deepEqual(endpoints(),[publicSearch,backup,publicSearch])
})

test('the backup receives at most 30 new searches per minute',async t=>{
  let now=1800000000000
  t.mock.method(Date,'now',()=>now)
  const {lookup,endpoints}=offline(t,new Response(null,{status:503,headers:{'Retry-After':'120'}}),...Array(31).fill(success))
  for(let i=0;i<30;i++){
    await lookup('Street '+i)
    now+=1500
  }
  await assert.rejects(lookup('Another address'),/wait/)
  assert.equal(endpoints().filter(x=>x===backup).length,30)
  now+=15000
  assert.deepEqual(await lookup('Another address'),[match])
})
