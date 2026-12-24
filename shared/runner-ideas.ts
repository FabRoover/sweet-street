import {cleanLook,defaultLook,type Look} from './look.js'
import {inferStyle} from './style-model.js'

type Ink='skin'|'hairColor'|'eyes'|'color'|'accent'
type Option='species'|'hair'|'hat'|'glasses'|'outfit'
type Changes={-readonly [K in keyof Look]?:Look[K]}
type Feature={key:Option,value:string,ink:Ink}
const inks:Record<Option,Ink>={species:'skin',hair:'hairColor',hat:'accent',glasses:'accent',outfit:'color'}
const vocabulary:Partial<Record<string,Feature>>=Object.create(null)
function words<T extends Option>(key:T,groups:Record<Look[T],string>){
  for(const [value,names] of Object.entries<string>(groups)){
    for(const word of names.split(' '))vocabulary[word]={key,value,ink:inks[key]}
  }
}
words('species',{
  human:'human girl boy person woman man kid child fille garcon nina nino humano humana chica chico',
  cat:'cat kitten cats kitty kittycat feline gato gata gatito chat chaton kawaiicat 猫',
  bunny:'bunny rabbit hare bunnies lapin conejo conejito 兔',
  fox:'fox vixen foxes foxy renard zorro zorra 狐',
  bear:'bear teddy panda koala teddybear ours oso 熊',
  dragon:'dragon drake dragonet dragons dragona 龍',
  robot:'robot robots bot droid robotito robo ロボット',
  alien:'alien aliens spacealien extraterrestrial martian extraterrestre'
})
words('hair',{
  bun:'bun topknot updo chignon mono',
  bob:'bob bobbed straight shoulderlength carre liso lisa',
  short:'short shorter cropped crop pixiecut buzzcut shorthair courte courts corto cortos corta',
  puffs:'puffs pigtails curly curlier curls curled afro ponytails twintails buns braids curlyhair frizzy boucles boucle rizado rizada',
  long:'long longer longhair flowing wavy ponytail plait braid locks longue longs largo larga largos',
  spikes:'spikes spike spiky spikey mohawk punkhair crest erisse pointus puntiagudo',
  none:'bald hairless shaved baldheaded chauve calvo'
})
words('hat',{
  none:'hatless bareheaded',
  flower:'flower flowers daisy blossom sunflower floral rosette rosebud fleur flor',
  bow:'bow bows ribbon bowtie hairbow bowknot noeud ruban lazo',
  cap:'cap baseballcap peaked visor hat headwear gorra casquette sombrero chapeau',
  wizard:'wizardhat witchhat wizard witch pointyhat wizards sorcerer sorcier bruja mago',
  beanie:'beanie bonnet bobblehat knitcap winterhat woollyhat toque gorro',
  tiara:'tiara crown diadem coronet corona couronne',
  headphones:'headphones headset earphones earmuffs casque auriculares'
})
words('glasses',{
  none:'glassesless',
  round:'roundglasses glasses spectacles specs lunettes gafas anteojos',
  square:'squareglasses rectangular rectangularframes',
  shades:'sunglasses shades sunnies'
})
words('outfit',{
  dress:'dress dresses skirt gown sundress tutu robe vestido falda',
  hoodie:'hoodie hoody jacket jumper sweater sweatshirt shirt tshirt jersey hood pull sudadera chaqueta',
  overalls:'overalls overall dungarees dungaree jumpsuit trousers salopette peto',
  hero:'hero cape superhero supersuit armour armor suit costume capa superheroe'
})
const targets:Partial<Record<string,Ink>>=Object.create(null)
for(const [ink,names] of Object.entries({
  eyes:'eye eyes eyeColor irises iris yeux ojos',
  skin:'skin complexion face coat body fur scales tone skinned shell peau piel fourrure pelaje cuerpo',
  hairColor:'hair haired mane fringe bangs highlights tips streaks ears markings haircolour haircolor cheveux pelo cabello',
  color:'outfit outfitcolor clothes clothing colour color main top clothes ropa tenue vetements',
  accent:'accent accents trim accessories details detail hat accessory shoes scarf boots collar secondary accentcolor'
}))for(const token of names.toLowerCase().split(' '))targets[token]=ink as Ink

const paints:Partial<Record<string,string>>=Object.create(null)
const pigments=[
  '191527 black jetblack ebony noir noire noirs negro negra negros','fcfbff white ivory blanc blanche blancs blanco blanca',
  'e93547 red rouge roja rojo cramoisi','a01e3a crimson maroon wine darkred burgundy',
  'ff7844 orange tangerine naranja','f7a279 peach apricot','fa686f coral salmon',
  'ffda31 yellow jaune amarillo amarilla','ffb31c gold golden dorado dore',
  '4db948 green emerald vert verte verts vertes verde verdes','0c6442 darkgreen forestgreen','8add49 lime lightgreen',
  '1cb4aa teal turquoise turquoiseblue','64ecc0 mint mintgreen','20dcef aqua cyan',
  '277cf4 blue bleu bleus bleue bleues azul azules','72ccfc lightblue skyblue babyblue celeste',
  '232f7b darkblue navy navyblue midnightblue','9548e2 purple violet violette mauve morado morada',
  'b397f9 lavender lilac pastelpurple lightpurple','5825a2 darkpurple indigo',
  'ff5b9e pink rose rosa hotpink','ffaccf lightpink pastelPink blush','df2399 magenta fuchsia',
  '705442 brown brunette brun bruns brune marron marrones castano castana','542d24 chestnut auburn darkbrown chocolate',
  'b47b4c lightbrown caramel hazel','f7c558 blonde blond blondes rubia rubio blondinette',
  'ce5727 ginger redhead copper','dfb895 tan beige sand','d89667 bronze mediumskin',
  '965a3b darkskin deep complexionbrown','6a3829 deepskin','ffd6b5 pale fair lightskin',
  'babdd3 silver argent argente plateado','89869a gray grey gris grise','fff4da cream'
]
for(const line of pigments){
  const [hex,...names]=line.toLowerCase().split(' ')
  for(const name of names)paints[name]='#'+hex
}

const speciesPaint:Partial<Record<Look['species'],[string,string]>>={
  cat:['#fbb265','#ffefdb'],bunny:['#fff4f5','#ff9fc1'],fox:['#ef7734','#fff3c5'],
  bear:['#a66a46','#f8c98f'],robot:['#a6c7de','#526a94'],alien:['#80e786','#ba8df1'],
  dragon:['#67cb8e','#ffbd4a']
}

// Supply a recognisable starting coat when the user changes animal.
// A later colour instruction always wins, including non-natural colours.
export function speciesLook(base:Look,species:Look['species']):Look{
  if(base.species===species)return {...base}
  const [skin,hairColor]=speciesPaint[species]??[defaultLook(0).skin,defaultLook(0).hairColor]
  const hair=species==='human'&&base.hair==='none'?'bob':base.hair
  return {...base,species,skin,hairColor,hair}
}

function shade(hex:string,light:boolean){
  const channel=(n:number)=>{
    const x=parseInt(hex.slice(n,n+2),16)
    return Math.round(light?x+(255-x)*.33:x*.7).toString(16).padStart(2,'0')
  }
  return '#'+channel(1)+channel(3)+channel(5)
}
function normalise(text:string){
  return text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'')
    .replace(/\b(?:don['’]?t want|take off|get rid of)\b/g,'remove')
    .replace(/\b(remove|no|without) (?:the |her |his |their )?(hat|glasses|cap|bow|headphones|sunglasses) and (?:the |her |his |their )?(hat|glasses|cap|bow|headphones|sunglasses)\b/g,'$1 $2 or $3')
    .replace(/\b(?:long straight|straight long|long flowing) hair\b/g,'long hair')
    .replace(/\b(?:short straight|straight short) hair\b/g,'short hair')
    .replace(/\b(?:light|dark|medium|deep|fair|pale)[ -]+(?:skin|skinned|complexion)\b/g,s=>s.split(/[- ]/)[0]+'skin')
    .replace(/\b(?:fairskin|paleskin)\b/g,'lightskin')
    .replace(/\b(eyes?|hair|fur|body|skin|hat|ear|accent) colou?r\b/g,'$1')
    .replace(/\b(?:light|dark|baby|navy|sky|midnight|hot)[ -]+(?:blue|brown|green|pink|purple|red)\b/g,s=>s.replace(/[ -]+/g,''))
    .replace(/\b(?:witch|wizard|winter|woolly|pointy|bobble)['’s]*[ -]+hat\b/g,s=>s.split(/['’ -]/)[0]+'hat')
    .replace(/\b(?:sun glasses|baseball cap|pig tails|head phones|ice cream|over alls|t shirt|super hero|top knot)\b/g,s=>s.replace(' ',''))
    .replace(/\b(?:round|circular|square|rectangular)[ -]+(?:framed? )?(?:glasses|specs|frames|spectacles)\b/g,
      s=>/^(?:round|circular)/.test(s)?'roundglasses':'squareglasses')
    .replace(/\b(?:and|but|then|with|also|in|wearing|avec|et|con|y|mais)\b/g,',')
    .replace(/[;.!?\n]/g,',')
    .match(/#[a-f\d]{6}\b|#[a-f\d]{3}\b|[\p{L}\p{N}]+|,/gu)?.slice(0,100)??[]
}

type Target={at:number,ink:Ink}
type Dye={at:number,paint:string}
const hairPaint=/^(?:blond\w*|ginger|brunette|redhead|rubio|rubia)$/
const skinPaint=/^(?:\w*skin|fair|pale|tan)$/
function paintMatch(tokens:string[],points:Target[],at:number){
  const word=tokens[at]
  if(skinPaint.test(word))return 'skin'
  if(hairPaint.test(word))return 'hairColor'
  let best=-Infinity,target:Ink|undefined
  for(const {ink,at:i} of points){
    const distance=Math.abs(at-i)
    if(distance>5)continue
    const between=tokens.slice(Math.min(i,at)+1,Math.max(i,at))
    if(between.some(token=>token===','||paints[token]||token[0]==='#'))continue
    const score=(i>at?.45:0)-distance+(between.some(x=>['to','is','are','into'].includes(x))?2:0)
    if(score>best){best=score;target=ink}
  }
  return target
}
function readName(base:Look,text:string,patch:Partial<Look>){
  return text.replace(/\b(?:named|called|name(?:\s+is)?|rename|call|appelle|nomme|llama)\s+(?:(?:it|her|him|them|me|to)\s+)?["“']?([\p{L}\p{N}][\p{L}\p{M}\p{N}'’.-]*(?:\s+(?!(?:with|and|in|who|wearing|has|is|avec|et|con|y)\b)[\p{L}\p{N}'’.-]+)?)/iu,
    (_,value:string)=>{
      const name=value.replace(/[.']+$/,'')
      if(/^(?:her|him|them|it|me|is|to)$/i.test(name))return ','
      const result=cleanLook({...base,name})
      if(result)patch.name=result.name
      return ','
    })
}
const negated=/^(?:no|without|remove|drop|delete|lose|off|sans|sin|not)$/
const keep=/^(?:keep|retain|preserve|same|unchanged)$/
const instructions=new Set('her him his them she their these those that like give make turn change now for just swap remove wearing please all everything big tiny small tall same new again else only use instead edit some with more less add want look character darker lighter keep accessories person would into put clothes name make need human style different completely replace cuteish'.split(' '))

// Learn a broad style, then bind named attributes to nearby colours.
// Explicit changes override style suggestions. Unmentioned fields survive.
export function imagine(base:Look,prompt:string){
  const patch:Changes={},ideas:string[]=[],locked=new Set<keyof Look>()
  const points:Target[]=[],dyes:Dye[]=[]
  const tokens=normalise(readName(base,prompt.trim().slice(0,420),patch))
  let remove=false,protect=false,colourOnly=false
  for(let i=0;i<tokens.length;i++){
    const t=tokens[i],prev=tokens[i-1],next=tokens[i+1]
    if(t===','){remove=false;protect=false;continue}
    if(negated.test(t)){remove=true;continue}
    if(keep.test(t)){protect=true;continue}
    if(t==='only')colourOnly=true
    const hex=paints[t]??(t[0]==='#'?(t.length===4?'#'+t.slice(1).replace(/./g,x=>x+x):t):undefined)
    if(hex||t==='lighter'||t==='darker'||t==='brighter'){
      if(!remove)dyes.push({at:i,paint:hex??t})
      continue
    }
    const option=vocabulary[t]
    let ink=option?.ink??targets[t]
    // "Blue-haired girl" and "girl with blue hair" colour the hair, not the skin.
    if(option?.value==='human'&&(prev==='hair'||prev==='haired'||next==='hair'))ink='hairColor'
    if(ink)points.push({at:i,ink})
    if(protect&&ink){locked.add(ink);if(option)locked.add(option.key);if(ink==='hairColor')locked.add('hair');continue}
    if(remove||next==='off'){
      if(option?.key==='hat'||t==='accessories'||t==='accessory')patch.hat='none'
      if(option?.key==='glasses')patch.glasses='none'
      if(option?.key==='hair'||t==='hair')patch.hair='none'
      if(option?.key==='outfit')patch.outfit='hoodie'
      continue
    }
    if(option){
      if(t==='hat'&&(patch.hat||base.hat!=='none'&&!['a','add','new'].includes(prev)))continue
      if(t==='glasses'&&base.glasses!=='none'&&prev!=='add')continue
      let value=option.value
      if(t==='glasses'&&['square','rectangular'].includes(prev))value='square'
      Object.assign(patch,{[option.key]:value})
    }
    // Keep ordinary component edits out of the style model.
    if(!instructions.has(t)&&((!option&&!ink)||['wizard','witch','superhero','martian','panda'].includes(t)))ideas.push(t)
  }
  const style=inferStyle(ideas)
  const suggestion:Partial<Look>=style?{...style.look}:{}
  if(colourOnly||tokens.some(t=>['palette','colours','colors'].includes(t))){
    for(const field of ['species','hat','outfit','glasses','hair','skin','hairColor'] as const)delete suggestion[field]
  }
  if(patch.species&&suggestion.species&&patch.species!==suggestion.species){
    delete suggestion.skin;delete suggestion.hairColor
  }
  if(tokens.includes('panda')){patch.skin='#fff9eb';patch.hairColor='#252335'}
  const next=speciesLook(base,patch.species??suggestion.species??base.species)
  Object.assign(next,suggestion,patch)
  let previous:Ink|undefined
  for(const {at,paint} of dyes){
    const ink:Ink=paintMatch(tokens,points,at)??(previous==='color'?'accent':'color')
    next[ink]=paint.startsWith('#')?paint:shade(next[ink],paint!=='darker')
    previous=ink
  }
  for(const key of locked)Object.assign(next,{[key]:base[key]})
  const look=cleanLook(next)??{...base}
  const changed=(Object.keys(base) as (keyof Look)[]).filter(key=>look[key]!==base[key])
  return {look,changed,style:style?.title}
}
