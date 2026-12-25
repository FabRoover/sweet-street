import {fromCustomClient,type BaseClient} from 'geotiff'

// Each survey has one deadline. Read ranges directly so all rejections
// belong to the calling crop. The optional GeoTIFF block cache can leave
// sibling promises unobserved when a group times out mid-request.
export function elevationFile(url:string,signal:AbortSignal){
  const stop=new AbortController()
  const active=AbortSignal.any([signal,stop.signal])
  const client:BaseClient={
    url,
    async request(options){
      active.throwIfAborted()
      try{
        const requested=/^bytes=(\d+)-(\d+)$/.exec(new Headers(options?.headers).get('Range')??'')
        if(!requested||+requested[2]-+requested[1]>=8*1024*1024)throw Error('Invalid survey range')
        const r=await fetch(url,{headers:options?.headers,signal:active})
        const range=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(r.headers.get('Content-Range')??'')
        if(r.status!==206||!range||range[1]!==requested[1]||+range[2]!==Math.min(+requested[2],+range[3]-1)){
          await r.body?.cancel()
          throw Error('Elevation source did not return the requested bytes')
        }
        const data=await r.arrayBuffer()
        if(data.byteLength!==+range[2]-+range[1]+1)throw Error('Invalid survey data')
        return {
          ok:r.ok,status:r.status,getHeader:key=>r.headers.get(key)??undefined,
          getData:async()=>data
        }
      }catch(e){
        stop.abort()
        throw e
      }
    }
  }
  return fromCustomClient(client,{allowFullFile:false},active)
}
