import type {Place} from './types.js'

// Keep the optional backup separate from free-text address search.
const uk=/\b(?:GIR\s*0AA|[A-PR-UWYZ][A-HK-Y]?\d[\dA-Z]?\s*\d[ABD-HJLNP-UW-Z]{2})\b/i

export function extractPostcode(query:string):string|undefined {
  const code=query.match(uk)?.[0].replace(/\s/g,'').toUpperCase()
  if(code)return code.slice(0,-3)+' '+code.slice(-3)
}

type Reply={result?:{postcode?:string;latitude?:number;longitude?:number}|null}

// Call only after opting in. Reject whole addresses at the network boundary.
export async function lookupPostcode(postcode:string,signal:AbortSignal):Promise<Place> {
  const code=extractPostcode(postcode)
  if(!code||postcode.replace(/\s/g,'').toUpperCase()!==code.replace(' ',''))
    throw Error('Enter a complete UK postcode on its own.')
  let reply:Reply|null
  try{
    signal.throwIfAborted()
    const response=await fetch('https://api.postcodes.io/postcodes/'+code.replace(' ',''),{
      method:'GET',signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error'
    })
    if(response.status===404||response.status===400)reply=null
    else if(response.ok)reply=await response.json()
    else throw Error()
  }catch{
    signal.throwIfAborted()
    throw Error('Postcode lookup is unavailable. Try again later or enter coordinates.')
  }
  if(!reply)throw Error('Postcode not found. Check the postcode or enter coordinates.')
  const {latitude:lat,longitude:lon,postcode:found}=reply.result??{}
  if(typeof lat!=='number'||typeof lon!=='number'||!(lat>=48&&lat<=62&&lon>=-10&&lon<=3)||
    (found!==undefined&&(typeof found!=='string'||extractPostcode(found)!==code)))
    throw Error('No map position is available for this postcode. Try coordinates.')
  return {lat,lon,label:code+' (approximate postcode area)'}
}
