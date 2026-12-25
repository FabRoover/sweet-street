import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {elevationFile} from '../build/server/elevation-range.js'

for(const mode of ['parallel ranges','raster crop'])test('survey timeout settles every pending read in a '+mode,async t=>{
  const body=await readFile(new URL('../server/uk_os_OSTN15_NTv2_OSGBtoETRS.tif',import.meta.url))
  const controller=new AbortController()
  let stalled=false
  t.mock.method(globalThis,'fetch',async(_url,{headers,signal})=>{
    if(stalled&&Number(new Headers(headers).get('Range').split('-')[0].slice(6))>=65536){
      controller.abort(new DOMException('Survey timed out','TimeoutError'))
      signal.throwIfAborted()
    }
    const [,first,last]=new Headers(headers).get('Range').match(/^bytes=(\d+)-(\d+)$/)
    const end=Math.min(+last,body.length-1)
    return new Response(body.subarray(+first,end+1),{status:206,headers:{
      'content-range':'bytes '+first+'-'+end+'/'+body.length
    }})
  })
  const file=await elevationFile('https://example.invalid/elevations.tif',controller.signal)
  stalled=true
  const reads=await Promise.allSettled(mode==='raster crop'?
    [(await file.getImage()).readRasters({window:[0,0,610,900],samples:[0],signal:controller.signal})]:
    Array.from({length:8},(_,i)=>
    file.source.fetch([{offset:(i+1)*65536,length:4096}],controller.signal)))
  assert.equal(reads.filter(r=>r.status==='rejected').length,mode==='raster crop'?1:8)
  // Flush pending callbacks. node:test fails on an unhandled rejection
  // even if the caller promises were all safely caught.
  await new Promise(resolve=>setTimeout(resolve,50))
})
