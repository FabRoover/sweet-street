import { build } from 'esbuild'
import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const dir=resolve(process.argv[2]||'output/windows')
await mkdir(dir,{recursive:true})
const result=await build({
  entryPoints:['server/main.ts'],platform:'node',target:'node22',format:'esm',bundle:true,metafile:true,
  outfile:resolve(dir,'sweet-street.mjs'),
  banner:{js:"import {createRequire as createLocalRequire} from 'node:module';const require=createLocalRequire(import.meta.url);"},
  external:['bufferutil','utf-8-validate'],legalComments:'eof'
})
const deps=new Set()
for(const name of Object.keys(result.metafile.inputs)){
  const p=name.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)/)
  if(p)deps.add(p[1])
}
let text=''
for(const root of deps){
  const files=await readdir(root)
  const name=files.find(n=>/^licen[sc]e(\.(md|txt))?$/i.test(n))
  if(name)text+=root+'\n\n'+await readFile(root+'/'+name,'utf8')+'\n\n'
}
await writeFile(resolve(dir,'server-notices.txt'),text)
await cp('dist',resolve(dir,'dist'),{recursive:true})
await cp('server/maps-notes.md',resolve(dir,'maps-notes.md'))
await mkdir(resolve(dir,'server'),{recursive:true})
const codec='node_modules/@jsquash/webp/codec'
await cp(resolve(codec,'dec/webp_dec.wasm'),resolve(dir,'server/webp_dec.wasm'))
await cp(resolve(codec,'LICENSE.codec.md'),resolve(dir,'server/webp-LICENSE.md'))
for (const name of ['uk_os_OSTN15_NTv2_OSGBtoETRS.tif','OSTN15-LICENSE.txt']){
  await cp(resolve('server',name),resolve(dir,'server',name))
}
await cp('art/SOURCES.md',resolve(dir,'art-notes.md'))
await cp('windows',dir,{recursive:true})
const launcher=resolve(dir,'Play Sweet Street.cmd')
await writeFile(launcher,(await readFile(launcher,'utf8')).replace(/\r?\n/g,'\r\n'))
