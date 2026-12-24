import test from 'node:test'
import assert from 'node:assert/strict'
import {extractPostcode,lookupPostcode} from '../build/shared/postcode.js'

test('a full UK postcode can appear anywhere in an address',()=>{
  for(const [text,code] of [
    ['London, sw1a1aa, UK','SW1A 1AA'],['M1  1ae, Manchester','M1 1AE'],
    ['Edinburgh EH12 9DN','EH12 9DN'],['(W1A 1AA)','W1A 1AA'],
    ['EC1A\t1BB','EC1A 1BB'],['bt1 5gs','BT1 5GS'],['gir0aa','GIR 0AA']
  ])assert.equal(extractPostcode(text),code)
  for(const bad of ['','London','12345','SW1A','XSW1A1AA','SW1A 1AAX','EC1A 1CI'])
    assert.equal(extractPostcode(bad),undefined)
})

test('the optional request sends only the postcode and returns an approximate area',async t=>{
  const {signal}=new AbortController()
  const fetch=t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'https://api.postcodes.io/postcodes/SW1A1AA')
    assert.deepEqual(options,{method:'GET',signal,credentials:'omit',referrerPolicy:'no-referrer',
      cache:'no-store',redirect:'error'})
    return Response.json({result:{postcode:'SW1A 1AA',latitude:51.501,longitude:-.142}})
  })
  const address='Example house, SW1A 1AA, London'
  for(const bad of [address,'London','SW1A1AA?room=ABC','SW1A1AA/extra'])
    await assert.rejects(lookupPostcode(bad,signal),/postcode on its own/)
  assert.equal(fetch.mock.callCount(),0)
  const place=await lookupPostcode(extractPostcode(address),signal)
  assert.deepEqual(place,{lat:51.501,lon:-.142,label:'SW1A 1AA (approximate postcode area)'})
  assert.equal(fetch.mock.callCount(),1)
})

test('postcode errors distinguish missing data, outages and cancellation',async t=>{
  const ctrl=new AbortController()
  let response
  const fetch=t.mock.method(globalThis,'fetch',async()=>response)
  const run=()=>lookupPostcode('sw1a1aa',ctrl.signal)
  response=new Response(null,{status:404})
  await assert.rejects(run(),/not found/)
  for(const result of [null,{latitude:null,longitude:-.1},{latitude:0,longitude:0},
    {latitude:51.5,longitude:-.1,postcode:'SW1A 2AA'}]){
    response=Response.json({result})
    await assert.rejects(run(),/No map position/)
  }
  for(response of [new Response(null,{status:503}),new Response('invalid json')])
    await assert.rejects(run(),/unavailable/)
  fetch.mock.mockImplementation(async()=>{throw Error('connection failed')})
  await assert.rejects(run(),/unavailable/)
  ctrl.abort()
  await assert.rejects(run(),{name:'AbortError'})
})
