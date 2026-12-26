import {DURATION, dashDuration, type Award, type Notice, type GameMode} from './play.js'

// Keep the whole race's highlights beside the simulation. A frame's short
// list of recent effects can miss an early feat, especially on reconnect.
export class Highlights {
  metres=0
  deadEnds=0
  junctions=new Set<number>()
  food={apple:0,berry:0,broccoli:0,carrot:0}
  pulls=0
  count={follow:0,deliver:0,snatch:0,protect:0,scatter:0,grab:0,steal:0,block:0,collect:0,jump:0,drop:0,hit:0,save:0,fruit:0,veg:0,dash:0,smash:0,power:0,heal:0,wave:0,splat:0,slip:0,fake:0,travel:0}
  chocolates=0
  private streak=0
  combo=0
  doubles=0
  private dropped=-Infinity
  recovery=Infinity
  lastGrab=-Infinity
  dashGrabs=0
  firstGrab=Infinity
  private lastDash=-Infinity

  note(event:Notice, time:number){
    const {what,snack,sweet}=event
    this.count[what]++
    if(snack)this.pulls++
    switch(what){
      case 'dash': this.streak=0;this.lastDash=time;break
      case 'smash':
        if(sweet==='choco')this.chocolates++
        if(time-this.lastDash>dashDuration)break
        this.combo=Math.max(++this.streak,this.combo)
        if(this.streak===2)this.doubles++
        break
      case 'drop': this.dropped=time;break
      case 'steal':
      case 'grab':
        this.lastGrab=time
        if(time-this.lastDash<=dashDuration)this.dashGrabs++
        this.firstGrab=Math.min(time,this.firstGrab)
        this.recovery=Math.min(this.recovery,time-this.dropped)
        break
    }
  }
}

type Candidate=Award & {priority:number;seat:number}

// Rare feats take precedence over routine pickups. Allocate each title
// once, giving the strongest performance first dibs when styles overlap.
export function raceAwards(highlights:Highlights[],players:{score:number}[],mode:GameMode='classic'):Award[]{
  const choices:Candidate[]=[]
  highlights.forEach((h,seat)=>{
    const {count:c,food:f}=h, score=players[seat].score
    const add=(priority:number, title:string, reason:string)=>{
      choices.push({seat,priority,title,reason})
    }
    if(h.metres===0){
      const reason=mode==='apocalypse'?'Kept watch at the starting line!':score?'Wore the crown without taking a step!':'Guarded the start for two whole minutes.'
      if(score)add(125,'The Royal Couch Potato',reason)
      for(const title of ['The Undercover Bench','Captain Statue','The Lamppost Whisperer','The Secret Traffic Cone'])
        add(1,title,reason)
      return
    }
    if(h.lastGrab>=DURATION-5)
      add(128,'The Last-Second Llama','Scooped up the crown in the final 5 seconds!')
    if(c.steal)add(101+Math.min(18,5*c.steal),'The Tiara Bandit',c.steal===1?'Dashed off with the crown!':`Stole the crown with ${c.steal} perfectly timed dashes!`)
    if(c.block)add(104+Math.min(18,5*c.block),'Knight of the Round Vegetable',c.block===1?'Saved the crown with a crunchy shield!':`Blocked ${c.block} attempted crown thefts with vegetables!`)
    if(c.heal)add(89+5*c.heal,'The Heart Baker',c.heal===1?'Brought back a team heart!':`Brought back ${c.heal} team hearts!`)
    if(c.slip)add(94+4*c.slip,'The Banana Ballerina',c.slip===1?'Took a spin on a banana skin!':`Slipped on ${c.slip} banana skins!`)
    if(c.power>=3)add(65+3*c.power,'Professor Pick-Me-Up',`Unleashed ${c.power} ridiculous powers!`)
    if(c.splat>=2)add(90,'The Pancake Stunt Double',`Got splatted ${c.splat} times!`)
    if(h.combo===2&&h.doubles>=2)
      add(117,'The Bonbon Bowling Ball',`Bowled over two sweets per dash ${h.doubles} times!`)
    if(h.combo>=2)
      add(100+7*h.combo,h.combo>=3?'The Pick ’n’ Mix Wrecking Ball':'The Double Bonk Biscuit',
        `Smashed ${h.combo} sweets in a single dash!`)
    if(h.recovery<=3)
      add(84-h.recovery,'The Boomerang Bonnet',`Got a dropped crown back in ${h.recovery.toFixed(1)}s!`)
    if(h.dashGrabs)
      add(91+4*h.dashGrabs,'The Supersonic Hat Rack',h.dashGrabs===1?'Caught the crown mid-dash!':`Caught ${h.dashGrabs} crowns mid-dash!`)
    if(c.save)add(82+7*c.save,'The Broccoli Bodyguard',c.save===1?'Blocked a sweet with a veg shield!':`Blocked ${c.save} sweets with veg shields!`)
    if(c.collect-c.power>=2)add(66+3*(c.collect-c.power),'The Pocket Hoarder',`Finished with ${c.collect-c.power} unopened powers!`)
    if(h.pulls>=2)add(63+4*h.pulls,h.pulls>=8?'The Bottomless Lunchbox':'The Snackuum Cleaner',`Hoovered up ${h.pulls} snacks with Royal Vacuum!`)
    if(h.chocolates>=2)add(71+6*h.chocolates,'The Chocolate Grater',`Smashed ${h.chocolates} chocolate bars!`)
    if(c.smash)add(57+4*c.smash,'The Bonbon Bulldozer',c.smash===1?'Turned a sweet into crumbs!':`Sent ${c.smash} sweets flying!`)
    if(c.dash>=5)add(48+2*c.dash,c.dash>=15?'The Rocket in Socks':'Sir Zooms-a-Lot',`Hit the turbo ${c.dash} times!`)
    if(c.dash===1&&c.smash===1)add(73,'The One-Bonk Wonder','One dash. One sweet smashed!')
    if(h.deadEnds>=3)add(54+Math.min(36,4*h.deadEnds),h.deadEnds>=8?'The U-Turn Unicorn':'The Cul-de-Sac Acrobat',`Bounced back from ${h.deadEnds} dead ends!`)
    if(h.junctions.size>=7)add(49+Math.min(36,2*h.junctions.size),'The Human Sat Nav',`Visited ${h.junctions.size} different junctions!`)
    if(f.berry>=3)add(65+4*f.berry,'The Jam Bandit',`Scoffed ${f.berry} berries!`)
    if(f.carrot>=3)add(65+4*f.carrot,'The Bunny in Disguise',`Crunched through ${f.carrot} carrots!`)
    if(f.apple>=3)add(65+4*f.apple,'The Walking Apple Crumble',`Munched ${f.apple} apples!`)
    if(f.broccoli>=3)add(65+4*f.broccoli,'The Tiny Tree Gobbler',`Ate ${f.broccoli} pieces of broccoli!`)
    if(Object.values(f).every(Boolean))add(84,'The Lunchbox Legend','Tried all four kinds of fruit and veg!')
    if(c.fruit+c.veg>=3)add(42+2*(c.fruit+c.veg),'The Tummy on Tour',`Ate ${c.fruit+c.veg} snacks on the run!`)
    if(h.firstGrab<2)add(86-h.firstGrab,'The Crown Pouncer',`Scooped up the crown in ${h.firstGrab.toFixed(1)}s!`)
    if(c.grab>=3)add(49+4*c.grab,'The Hat Collector',`Picked the crown up ${c.grab} times!`)
    if(score>=30)add(49+score*.58,'The Velvet Hat Stand',`Kept the crown warm for ${Math.floor(score)} seconds!`)
    if(c.hit+c.drop>=3)add(39+Math.min(22,2*(c.hit+c.drop)),'The Walking Sweet Shop',`Met ${c.hit+c.drop} sweets up close!`)
    if(c.dash)add(30+c.dash,'The Turbo Teapot',c.dash===1?'Let off steam with one big dash!':`Let off steam with ${c.dash} dashes!`)
    if(c.veg)add(34,'The Salad Sorcerer','Turned a vegetable into a shield!')
    if(c.fruit)add(34,'The Fruit Bat in Trainers','Ran on fruit power!')
    if(score)add(32,'The Fancy Hat Tester','Took the crown for a spin!')
    // Even identical, uneventful runs have four distinct titles available.
    const route=`Ran ${Math.ceil(h.metres).toLocaleString('en-GB')} metres around town!`
    for(const title of ['The Pavement Penguin','The Galloping Gherkin','The Road-Trip Rascal','The Tarmac Tornado'])
      add(1,title,route)
  })
  const awards:Award[]=[],used=new Set<string>()
  for(const {seat,title,reason} of choices.sort((a,b)=>b.priority-a.priority)){
    if(awards[seat]||used.has(title))continue
    awards[seat]={title,reason}
    used.add(title)
  }
  return awards
}
