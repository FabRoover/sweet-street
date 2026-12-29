import type {Look} from '../shared/look'
import type {Pupil} from './maths-round'
import type {QuizPass} from './maths-pass'
import type {CostumedLook,Headpiece,Backpiece,Footwear} from './costume-parts'

export const slots={head:'Hats',suit:'Clothes',back:'Wings',feet:'Shoes',friend:'Friends',scene:'Places'} as const
export type Slot=keyof typeof slots
export type Outfit=Partial<Record<Slot,string>>
type Suit=[Look['outfit'],string,string]
const suits:Record<string,Suit>={
  soda:['overalls','#16b9bc','#ffe05e'], sherbet:['dress','#ff518b','#ffda3d'],
  space:['hero','#6345df','#49ffd3'], beeSuit:['overalls','#ffb200','#3e245a'],
  frost:['dress','#66dbfa','#f1f6ff'], lagoonSuit:['hoodie','#0da896','#f3fe68'],
  midnight:['hero','#311c65','#f3416f'], disco:['overalls','#f644b9','#44fcfa'],
  fire:['hero','#e6353e','#ffb800'], royal:['dress','#7f3dcc','#ffdd56']
}
export type Gift={slot:Slot,id:string,name:string,stars:number,story:string}
function gift<S extends Slot>(stars:number,slot:S,id:S extends 'head'?Headpiece:S extends 'back'?Backpiece:S extends 'feet'?Footwear:string,name:string,story:string):Gift{
  return {slot,id,name,stars,story}
}
// Each threshold unlocks a permanent gift. Stars are never spent.
export const collection=[
  gift(0,'scene','park','Sprinkle Park','The trees here grow lollies. Ask the squirrels.'),
  gift(0,'suit','soda','Soda Pop','Pockets big enough for a whole picnic.'),
  gift(15,'head','frog','Sir Croaks-a-Lot','Your hat would like to be addressed as Sir.'),
  gift(35,'friend','toast','Toast Malone','Rolls out of bed already buttered.'),
  gift(55,'back','butterfly','Flutter Fantastic','One flap and it’s spring somewhere.'),
  gift(75,'feet','skates','Jam Rollers','No brakes. Excellent jam.'),
  gift(100,'suit','sherbet','Sherbet Swirl','A twirl will do nicely, thank you.'),
  gift(125,'scene','lagoon','Fizz Lagoon','Even the waves are fizzy.'),
  gift(155,'head','sundae','Brain Freeze','Three scoops. Zero spoons. One head.'),
  gift(185,'friend','pea','The Peatles','Three tiny singers. One very small tour bus.'),
  gift(220,'suit','space','Cosmic Cape','For school runs via Saturn.'),
  gift(255,'back','rocket','Pocket Rockets','Destination unknown. Packed lunch essential.'),
  gift(290,'feet','slippers','Snooze Patrol','Five more minutes, even at full speed.'),
  gift(330,'scene','moon','Marshmallow Moon','One small step. One enormous bounce.'),
  gift(370,'head','orbit','Planet Party','An entire solar system in your hair.'),
  gift(415,'friend','jelly','Jiggles','No bones. Still a brilliant dancer.'),
  gift(460,'back','bee','Buzz Business','A very important meeting with a daisy.'),
  gift(505,'suit','beeSuit','Honey Hustle','The queen bee has entered the race.'),
  gift(555,'scene','bloom','Blossom Boulevard','Pink petals. A suspicious smell of cake.'),
  gift(605,'feet','flippers','The Slap Flaps','Applause with every step.'),
  gift(655,'head','octopus','Professor Plop','Eight arms and still no idea where the keys are.'),
  gift(710,'friend','panda','Pip the Panda','Hides biscuits in that enormous tail.'),
  gift(765,'suit','frost','Frosting Queen','Dressed for a blizzard of icing sugar.'),
  gift(825,'scene','ice','Aurora Alley','The whole sky is doing a dance.'),
  gift(885,'feet','boots','Stomp Rockets','One small stomp for humankind.'),
  gift(945,'suit','lagoonSuit','Lime Fizz','Zingy enough to wake a sleeping lemon.'),
  gift(1010,'friend','axolotl','Axel Wobble','Waves hello with the sides of his head.'),
  gift(1075,'back','bat','Midnight Mischief','Flies by night. Naps by lunchtime.'),
  gift(1140,'suit','midnight','Count Snackula','A superhero with a strict bedtime.'),
  gift(1210,'feet','paws','Purr Patrol','Ideal for sneaking up on a sandwich.'),
  gift(1280,'head','unicorn','The Mane Event','Absolutely no bad hair days.'),
  gift(1350,'scene','castle','Cloud Castle','The drawbridge is made of sponge cake.'),
  gift(1425,'back','rainbow','Prism Parade','An emergency rainbow, just in case.'),
  gift(1500,'friend','comet','Twinkle Toes','A shooting star who stopped for snacks.'),
  gift(1575,'suit','disco','Disco Jelly','The dance floor follows you around.'),
  gift(1655,'feet','springs','Boing Machines','Banned from every trampoline park.'),
  gift(1735,'scene','lava','Lava Land','The volcano has the hiccups again.'),
  gift(1820,'friend','dino','Strawberry Rex','Short arms. Excellent hugs.'),
  gift(1905,'suit','fire','Chilli Champion','Too hot to handle. Too cool to stop.'),
  gift(1995,'head','dragon','The Toastmaster','Sneezes and breakfast is ready.'),
  gift(2090,'back','phoenix','Flame Feathers','A whole firework display on your shoulders.'),
  gift(2190,'suit','royal','Royal Razzle','Every street is your red carpet.')
]
export const gifts=collection.filter(g=>g.stars>0)
export const byId=(id?:string)=>collection.find(item=>item.id===id)
export function dress(look:Look,worn:Outfit):CostumedLook{
  const next:CostumedLook=worn.head?{...look,hat:'none',headpiece:worn.head as Headpiece}:{...look}
  if(worn.back)next.backpiece=worn.back as Backpiece
  if(worn.feet)next.footwear=worn.feet as Footwear
  if(worn.suit){
    const [outfit,color,accent]=suits[worn.suit]
    return {...next,outfit,color,accent}
  }
  return next
}

export const modes=['ducks','chaos','apocalypse'] as const
export type RewardMode=typeof modes[number]
export const medalNames=['','Bronze','Silver','Gold','Diamond']
export const medalGoals={
  ducks:[0,5,15,30],chaos:[0,10,25,45],apocalypse:[0,3,5,8]
}
export const medalPrizes=[6,10,15,25]
type RecordBook=Record<RewardMode,number>
export type Rewards={stars:number;games:number;worn:Outfit;day:string;today:RewardMode[];best:RecordBook;lastQuiz:number}
export function progress(stars:number){
  const index=gifts.findIndex(g=>g.stars>stars)
  const end=gifts.at(-1)!.stars
  const count=index<0?gifts.length+Math.floor((stars-end)/100):index
  const next=gifts[index]
  const from=next?(gifts[index-1]?.stars??0):end+(count-gifts.length)*100
  const to=next?.stars??from+100
  return {level:1+count,next,remaining:to-stars,percent:100*(stars-from)/(to-from)}
}
export function tier(mode:RewardMode,score:number){
  return medalGoals[mode].filter(mark=>score>=mark).length
}
export const rewardDay=(time=Date.now())=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',day:'2-digit',month:'2-digit',year:'numeric'}).format(time)
const key=(p:Pupil)=>'street.rewards.1.'+p
const session=new Map<Pupil,Rewards>()
const valid=(n:unknown):n is number=>Number.isSafeInteger(n)&&Number(n)>=0
export function readRewards(p:Pupil):Rewards{
  let r:Partial<Rewards>={}
  try{r=session.get(p)??JSON.parse(localStorage.getItem(key(p))||'{}')??{}}catch{}
  const stars=valid(r.stars)?r.stars:0
  const worn:Outfit={}
  for(const item of collection)if(item.stars<=stars&&r.worn?.[item.slot]===item.id)worn[item.slot]=item.id
  const best:RecordBook={ducks:-1,chaos:-1,apocalypse:-1}
  for(const m of modes){
    const n=r.best?.[m]
    if(valid(n))best[m]=n
  }
  const today=Array.isArray(r.today)?modes.filter(m=>r.today!.includes(m)):[]
  return {stars,worn,best,today,day:typeof r.day==='string'?r.day:'',games:valid(r.games)?r.games:0,lastQuiz:valid(r.lastQuiz)?r.lastQuiz:0}
}
export const temporaryRewards=(p:Pupil)=>session.has(p)
function save(p:Pupil,data:Rewards){
  try{localStorage.setItem(key(p),JSON.stringify(data));session.delete(p)}
  catch{session.set(p,data)}
}
export function equip(p:Pupil,item:Gift,remove=false){
  const data=readRewards(p)
  if(!collection.includes(item)||item.stars>data.stars)return data
  if(remove)delete data.worn[item.slot]
  else data.worn[item.slot]=item.id
  save(p,data)
  return data
}
export type Award=NonNullable<ReturnType<typeof awardGame>>
export function awardGame(pass:QuizPass|undefined,mode:RewardMode,score:number,day=rewardDay()){
  if(!pass||!valid(score))return
  const {pupil}=pass
  const data=readRewards(pupil)
  if(data.lastQuiz===pass.date)return
  const before=data.stars
  const parts:[string,number][]=[['Finished game',12]]
  if(pass.perfect)parts.push(['Quiz without a miss',4])
  if(pass.best)parts.push(['Maths personal best',4])
  const previous=data.best[mode]
  if(score>previous){
    if(previous>=0)parts.push(['New game best',5])
    data.best[mode]=score
    for(let i=tier(mode,previous);i<tier(mode,score);i++)parts.push([medalNames[i+1]+' medal',medalPrizes[i]])
  }
  if(data.day!==day){data.day=day;data.today=[]}
  if(!data.today.includes(mode)){
    data.today.push(mode)
    if(data.today.length===2)parts.push(['Two modes today',8])
    if(data.today.length===3)parts.push(['All three modes today',15])
  }
  data.games++
  data.lastQuiz=pass.date
  const total=parts.reduce((sum,[,value])=>sum+value,0)
  data.stars+=total
  save(pupil,data)
  return {pupil,before,parts,total,data,unlocks:gifts.filter(g=>g.stars>before&&g.stars<=data.stars)}
}
