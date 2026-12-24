// Appearance is independent of the seat's colour, physics and controls.
export const seatColors = ['#ff5996','#31d5ee','#b890ff','#ffb43f']
export const choices = {
  species:['human','cat','bunny','fox','bear','dragon','robot','alien'],
  hair:['bun','bob','short','puffs','long','spikes','none'],
  hat:['none','flower','bow','cap','wizard','beanie','tiara','headphones'],
  glasses:['none','round','square','shades'],
  outfit:['dress','hoodie','overalls','hero']
} as const
const colours = ['skin','hairColor','eyes','color','accent'] as const
export type Look = {name:string} & {
  [K in keyof typeof choices]:typeof choices[K][number]
} & Record<typeof colours[number],string>

const defaults:Look[]=[
  {name:'Clara',species:'human',hair:'bun',hat:'flower',glasses:'none',outfit:'hoodie',
    skin:'#d99565',hairColor:'#47261c',eyes:'#351d19',color:'#ff3164',accent:'#ff8c9b'},
  {name:'Eloise',species:'human',hair:'bob',hat:'flower',glasses:'square',outfit:'hoodie',
    skin:'#ffcba8',hairColor:'#783e27',eyes:'#351d19',color:'#00ced0',accent:'#70ffe6'},
  {name:'Pip',species:'cat',hair:'none',hat:'cap',glasses:'none',outfit:'overalls',
    skin:'#9485c9',hairColor:'#fff4df',eyes:'#24406e',color:'#9c64ed',accent:'#47d7f5'},
  {name:'Sunny',species:'fox',hair:'none',hat:'bow',glasses:'none',outfit:'hoodie',
    skin:'#f68534',hairColor:'#fff2c6',eyes:'#50261a',color:'#ffb43f',accent:'#20dbcc'}
]

export function defaultLook(seat:number):Look {
  return {...(defaults[seat]??defaults[0])}
}

// Match the model drawn on screen, independent of private design names,
// object property order, colour casing and hairstyle controls hidden by the model.
export function lookKey(look:Look):string {
  const covered=['wizard','cap','beanie'].includes(look.hat)
  const hair=look.species!=='human'?'none':covered&&look.hair==='spikes'?'short':look.hair
  return [look.species,hair,look.hat,look.glasses,look.outfit,...colours.map(k=>look[k].toLowerCase())].join('|')
}
const presets=defaults.map(lookKey)
export function presetIndex(look:Look):number {
  return presets.indexOf(lookKey(look))
}

const fields=Object.keys(defaults[0])
export function cleanLook(input:unknown):Look|null {
  if(!input||typeof input!=='object'||Array.isArray(input))return null
  const value=input as Record<string,unknown>
  if(Object.keys(value).length!==fields.length||!fields.every(k=>Object.hasOwn(value,k)))return null
  if(typeof value.name!=='string'||value.name.length>48)return null
  const name=value.name.trim().normalize('NFC')
  if(!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} '’.-]{0,15}$/u.test(name))return null
  for(const [key,options] of Object.entries(choices)){
    const selected=value[key]
    if(typeof selected!=='string'||!(options as readonly string[]).includes(selected))return null
  }
  for(const key of colours){
    const colour=value[key]
    if(typeof colour!=='string'||!/^#[\da-fA-F]{6}$/.test(colour))return null
  }
  // Return a fresh plain object with predictable field order and no metadata.
  return {...defaultLook(0),...value,name} as Look
}
