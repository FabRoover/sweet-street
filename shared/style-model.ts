import type {Look} from './look.js'

// A small supervised text classifier. Each row supplies one style target
// and original training examples. Character features let the model share
// evidence across related words, novel compounds and spelling variations.
type Style = {title:string,examples:string,look:Partial<Look>}
function style(title:string,examples:string,color:string,accent:string,extras:Partial<Look>):Style {
  return {title,examples,look:{color:'#'+color,accent:'#'+accent,...extras}}
}

const styles:Style[]=[
  style('Moon mission','astronaut cosmic orbit planet stellar space galactic stardust galaxy nebula astronauta lunar astral celestial stars satellite moon moonlit comet rocket spaceman interstellar spacefaring astronautique etoile galaxie estrella 宇宙','5656d4','7ef3ff',{outfit:'hero',hat:'headphones',hairColor:'#8a75ef'}),
  style('Deep sea','ocean underwater coral reef oceanic waves aquatic mermaid water swimming swimmer sailor seashell sea marine lagoon dolphin shark siren beach oceano sirena mar plage marin vague sirene 水 海','0cbab9','ff8ec9',{hairColor:'#4356cd',outfit:'dress',hat:'flower'}),
  style('Winter magic','winter ice snowy frosty blizzard arctic glacier frozen chilly snowflakes snow polar cold wintry hielo nieve frio hiver glace neige froid 雪','6ecbf9','faffff',{hat:'beanie',outfit:'hoodie',hairColor:'#c9eeff'}),
  style('Fire trail','fire flaming lava fierce inferno volcanic ember volcano fiery flames wildfire phoenix spicy burning flame heat sunset blazing fuego flamme feu volcan 火','fc472c','ffcb36',{hairColor:'#bf3527',outfit:'hero',hair:'spikes'}),
  style('Garden party','woodland forest garden grassy mushroom jungle wildflower plant tree leafy foliage moss nature gardener leaves floral botanist forested dryad bosque jardin foret fleur 森','39a871','ffd751',{outfit:'overalls',hat:'flower',hairColor:'#694226'}),
  style('Fairy dust','fairy magical glitter sparkle enchanted unicorn pixie glittery dreamy shimmer pastel butterfly winged sparkling fairyland faerie magic fantasy mystical elf ethereal licorne feerique fee hada 妖精','d785fb','ffda54',{hat:'tiara',hairColor:'#f697d5',outfit:'dress',hair:'long'}),
  style('Royal court','princess prince queen king royal palace empress emperors duchess castle regal majestic royalty princesses princesse reine roi princesa reina rey 王子','7d4edd','ffcf35',{hat:'tiara',outfit:'dress'}),
  style('Wizard school','sorcerer spells wizard wizardry sorceress witch cauldron potion mage magician witchcraft charms warlock sorcier sorciere magicien brujo mago hechicera','5d419e','ffce4b',{hat:'wizard',glasses:'round',outfit:'dress'}),
  style('Night flight','gothic goth midnight moody shadow night spooky ghost haunted vampire halloween mysterious bat creepy skull skeleton darkness ninja stealth assassin fantome noirceur noche sombra','302747','ac6bea',{outfit:'hero',hairColor:'#252030',glasses:'shades'}),
  style('Pop star','singer popstar concert musical musician melody disco dance dj dancer music rockstar rock punk guitar guitarist band festival headphones nightclub rave chanter musique chanteuse cantante musica baile disco','ed3887','6fffea',{hat:'headphones',outfit:'dress',hairColor:'#772b98'}),
  style('Arcade','gaming gamer computer coding hacker cyberpunk electronic game pixel videogame streamer arcade futuristic digital neon cyber tech techno virtual gaming console ordinateur robotique videojuego','343270','3cffee',{outfit:'hoodie',hat:'headphones',hairColor:'#fc6093',glasses:'square'}),
  style('Track star','sports athlete speedy race racing sporty skateboard skater soccer running football champion basketball baseball player tennis sprint runner track fast swift rapid rapide course atleta carrera correr','158dd5','ffda3b',{hat:'cap',outfit:'hoodie',hair:'short'}),
  style('Super speed','strong powers brave fearless superhuman superpower superheroine heroic rescue warrior lightning thunder knight defender superhero bolt heroism action heroine courage superheros relampago','2759e1','ff4537',{outfit:'hero',hair:'spikes'}),
  style('Sweet shop','candy gummy sweets sugar marshmallow cupcake cake bakery dessert icecream strawberry chocolate lollipop vanilla bubblegum pastry sprinkle donut peachy bakery chef bonbon patisserie pastelito dulce','ff7ab5','9bffed',{hat:'bow',hairColor:'#7d4130',outfit:'overalls'}),
  style('Sunshine','sunny summer summerday bright sunshine sunflower cheerful joyful happy warm smile tropical sun yellowish cheerful happy solaire soleil alegre verano felicidad sol 太陽','ffba24','fc6682',{hat:'flower',outfit:'overalls'}),
  style('Story time','scholar student librarian scientist professor inventor clever smart nerdy geek reader school bookish reading explorer detective adventure adventurer books chercheur savant aventurier cientifico escuela','166985','ffc951',{glasses:'round',outfit:'overalls',hair:'bun'}),
  style('Ballet','ballerina ballet dancing tutu graceful elegant ribbon pretty stylish chic fashion fashionista glamorous fancy danseuse bailarina','ff90ad','fff4ce',{outfit:'dress',hair:'bun',hat:'bow'}),
  style('Cosy club','cosy cozy sleepy fluffy snuggly comfortable cuddle pillow soft sleepy bedtime fluffy plush cute kawaii cuddly adorable comfy mignon lindo tierno','8f94ed','ffd8b7',{hat:'beanie',outfit:'hoodie'}),
  style('Dinosaur','dinosaur lizard monster dinosaurio dino trex reptile crocodile prehistoric dinosaur dragonfly chomper t-rex wyvern dinosaure dinosaurio 恐竜','f99c27','ffea72',{species:'dragon',skin:'#54b968',hairColor:'#d9f873',hat:'none'}),
  style('Little pup','puppy dog doggy doggo wolf werewolf pup canine husky coyote corgi shiba chien chiot loup perro perrito','2385af','ffe158',{species:'fox',skin:'#c48253',hairColor:'#ffead1',hat:'none'}),
  style('Safari','tiger leopard lion cheetah tiger cub panther feline lioness lynx tigre leon lionne','d88e20','ffdf4c',{species:'cat',skin:'#eba142',hairColor:'#fff2c8',hat:'none'}),
  style('Andromeda','martian extraterrestrial invader ufo antenna creature alienoid extraterrestre martien espacial extraterrestre','8152f4','ffdc62',{species:'alien',skin:'#56dd9c',hairColor:'#ffe29c',hat:'none'}),
  style('Mecha','cyborg android machine metallic metal steampunk robotic mechanical automaton bionic machine automata','5c79a4','98fff6',{species:'robot',skin:'#a3bccf',hairColor:'#ffe274',hat:'none'}),
  style('Colour burst','colourful colorful multicoloured multicolored rainbow kaleidoscope vibrant dazzling kaleidoscopic confetti carnival carnaval colore arcoiris','ec46ab','ffde27',{hairColor:'#7953ee',hat:'headphones',outfit:'hero'}),
  style('Treasure hunt','pirate treasure ship captain parrot treasure chest buccaneer swashbuckling seafarer treasurehunter compass pirates pirata bateau capitaine','9a2038','ffcf32',{outfit:'hero',hat:'beanie',glasses:'shades'}),
  style('Circus','clown funny circus silly comic playful tricks joker goofy mime jester acrobat trickster clowning cirque circo payaso','16accb','ff402d',{hairColor:'#ff4a65',outfit:'overalls',hair:'puffs',hat:'flower'}),
]

// A one-layer softmax network. Rows of weights correspond to sparse
// subword features, columns to styles. Train once per session, only on
// the included examples. User prompts never update the model.
type Vector = {weights:Float32Array}[]
const weights=new Map<string,Float32Array>()
const examples=(word:string,train=false):Vector=>{
  const text='^'+word+'$',v:Vector=[]
  for(const n of [3,4])for(let i=0;i<=text.length-n;i++){
    const gram=text.slice(i,i+n)
    let row=weights.get(gram)
    if(!row&&train){row=new Float32Array(styles.length);weights.set(gram,row)}
    if(row)v.push({weights:row})
  }
  return v
}
function logits(v:Vector){
  const out=new Float32Array(styles.length),scale=1/Math.sqrt(v.length)
  for(const r of v)for(let i=0;i<out.length;i++)out[i]+=scale*r.weights[i]
  return out
}
function train(){
  const samples=styles.flatMap(({examples:words},label)=>
    [...new Set(words.split(' '))].map(word=>({label,v:examples(word,true)})))
  // Seeded shuffle makes training independent of play order.
  let seed=1777
  for(let epoch=0;epoch<5;epoch++){
    for(let i=samples.length-1;i>0;i--){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const j=seed%(i+1)
      ;[samples[i],samples[j]]=[samples[j],samples[i]]
    }
    for(const {v,label} of samples){
      const p=logits(v)
      let sum=0
      for(let k=0;k<p.length;k++)sum+=p[k]=Math.exp(p[k])
      const rate=1.1/Math.sqrt(v.length)
      for(let k=0;k<p.length;k++){
        const delta=rate*(Number(k===label)-p[k]/sum)
        for(const r of v)r.weights[k]+=delta
      }
    }
  }
}

export function inferStyle(words:string[]):Style|undefined {
  if(!weights.size)train()
  let best=0,style:Style|undefined
  for(const word of new Set(words)){
    if(word.length<3&&!/[\u3040-\u9fff]/.test(word))continue
    const v=examples(word)
    // Reject weak matches instead of filling in arbitrary traits.
    if(v.length<Math.max(1,(2*word.length-1)*(word.length<=4?1:.55)))continue
    const values=logits(v)
    let first=-Infinity,second=-Infinity,index=-1
    for(let i=0;i<values.length;i++){
      const x=values[i]
      if(x>first){second=first;first=x;index=i}
      else if(x>second)second=x
    }
    const score=first*Math.min(1,Math.sqrt(v.length/(2*word.length-1)))
    if(first-second>1.15&&score>2.35&&score>best){style=styles[index];best=score}
  }
  return style
}
