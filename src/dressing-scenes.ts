// Keep the middle of the stage clear for the runner and podium. Each instance
// owns its gradients and motifs so previews can sit beside wardrobe thumbnails.
let sequence=0
const path=(ink:string,d:string)=>`<path fill="${ink}" d="${d}"/>`
const line=(ink:string,width:number,d:string)=>`<path fill="none" stroke="${ink}" stroke-width="${width}" d="${d}"/>`
const oval=(ink:string,x:number,y:number,rx:number,ry=rx)=>`<ellipse fill="${ink}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`
const at=(art:string,x:number,y:number,k=1,angle=0)=>`<g transform="translate(${x} ${y}) rotate(${angle}) scale(${k})">${art}</g>`
const rows=(n:number,draw:(index:number)=>string)=>Array.from({length:n},(_,i)=>draw(i)).join('')
const flip=(art:string)=>`<g transform="translate(600 0) scale(-1 1)">${art}</g>`
const fade=(alpha:number,art:string)=>`<g opacity="${alpha}">${art}</g>`
const sky={
  park:['#47bfff','#85e9ff','#fff9c9'],
  lagoon:['#764ced','#ff75be','#ffce78'],
  bloom:['#81d0ff','#ffd8dd','#fff1b8'],
  moon:['#201252','#5336aa','#c363ca'],
  ice:['#263a9c','#497fca','#e0b3ff'],
  castle:['#7659ed','#66dfff','#ffe6f7'],
  lava:['#362064','#c44377','#ffb750'],
}

export function dressingScene(id:string):string{
  const prefix='street-scene-'+(++sequence)+'-'
  let count=0,defs='',scene=''
  const name=()=>prefix+(++count)
  function wash(...inks:string[]){
    const key=name()
    defs+=`<linearGradient id="${key}" x2="0" y2="1">`+
      inks.map((ink,i)=>`<stop offset="${i/(inks.length-1)}" stop-color="${ink}"/>`).join('')+'</linearGradient>'
    return `url(#${key})`
  }
  function motif(art:string){
    const key=name()
    defs+=`<g id="${key}">${art}</g>`
    return (x:number,y:number,k=1,angle=0)=>`<use href="#${key}" transform="translate(${x} ${y}) rotate(${angle}) scale(${k})"/>`
  }
  const colours=Object.hasOwn(sky,id)?sky[id as keyof typeof sky]:sky.park
  const skyFill=wash(...colours)
  const sparkle=motif(path('#fffed8','M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10'))
  const cloud=motif(path(wash('#fff','#fffaf1','#dbdbfe'),'M-53 0C-79 0-72-32-48-28Q-36-50-17-40C1-81 43-60 43-30Q68-35 72-14Q99-6 72 0Z')+
    path('#fff','M-51-22Q-43-44-21-36Q-36-37-51-22M-14-41Q6-72 30-49Q6-63-14-41'))
  const sun=(x:number,y:number,r:number)=>fade(.13,oval('#fff9b3',x,y,r*1.65)+oval('#fff9b3',x,y,r*1.29))+oval(wash('#fffde1','#ffdf69'),x,y,r)
  const ripples=(x:number,y:number,w:number,n:number,ink:string)=>fade(.65,rows(n,i=>
    oval(ink,x+((i*71)%w),y+(i*17)%61,4+(i*19)%23,i%2+1)))
  const flower=motif(rows(5,i=>at(oval('#fffdef',0,-6,4,6),0,0,1,i*72))+oval('#ffb524',0,0,4))
  const stars=()=>fade(.85,rows(57,i=>oval(i%3?'#fff':'#8cfbff',(31+i*113)%600,(39+i*i*7+i*67)%296,i%4===0?2:1)))+
    rows(15,i=>sparkle((24+i*133)%600,42+(i*i*31+i*53)%244,.45+i%3*.28))

  switch(id){
    case 'lagoon':{
      const palm=motif(path('#703457','M-15 0Q29-82 7-184Q52-99 14 0Z')+
        path('#c36157','M-12 0Q28-82 7-184Q42-92 0 0Z')+
        line('#793155',4,'M1-32l17 2M12-65l13 3M17-96l10 2M17-123l8 1')+
        rows(6,i=>at(path(i%2?'#146989':'#17486c','M0 0Q26-60 112-11Q88-17 74-11L63-20L66-10L51-7L42-16L43-6Q17-5 0 0Z')+
          path(i%2?'#43c9ac':'#229d99','M0 0Q26-60 112-11Q43-36 0 0'),7,-183,i===2?.86:1,[-33,6,48,142,176,214][i]))+
        oval('#663253',2,-176,11)+oval('#a84e56',18,-179,10)+oval('#ff9b65',15,-182,4,3))
      const shell=motif(path('#f26383','M-7 10C-35-2-21-16-13-12Q0-26 12-12C26-18 32 2 7 10Z')+
        line('#ffe1ab',3,'M0 5V-11M-5 6L-15-6M5 6L15-6'))
      scene=sun(129,210,63)+fade(.47,cloud(26,159,.75)+cloud(234,177,.48)+cloud(502,124,1.12))+
        path('#bb659f','M0 249Q55 213 88 239L132 251Q160 222 201 252L415 256Q470 157 505 216Q551 171 600 199V270H0Z')+
        path(wash('#4277ca','#31dcda','#9bfdd6'),'M0 251H600V423H0Z')+
        path('#2e7198','M406 267Q456 235 494 252Q508 223 543 228Q568 205 600 214V269Z')+
        ripples(0,264,610,39,'#d5faff')+ripples(79,254,98,16,'#fff9b2')+
        path('#e6ffeb','M0 331Q78 354 145 339T302 338T469 335T600 320V500H0Z')+
        path(wash('#ffea94','#ffb573','#ee7566'),'M0 344Q78 369 149 351T305 350T468 347T600 336V500H0Z')+
        oval('#e99270',482,359,77,7)+line('#ac6d68',6,'M489 358l-14-64')+
        at(path('#fc5267','M-57 0Q-21-50 24-30Q44-23 57 0Q44 9 29 0Q14 10 0 0Q-15 10-30 0Q-43 10-57 0Z')+
          path('#fffbe0','M-30 0Q-24-23-4-34Q-10-16 0 0Q-15 10-30 0M29 0Q27-22 2-34Q41-28 57 0Q44 9 29 0'),475,300,1,-12)+
        palm(21,377,1.14,13)+flip(palm(14,382,1.32,9))+shell(99,394,.85,26)+shell(514,452,1,-27)+
        path('#067984','M0 500V393Q42 403 49 454Q53 406 89 399Q88 442 66 469Q104 436 153 460Q132 492 91 500Z')+
        flip(path('#215984','M0 500V386Q41 401 37 449Q66 420 93 430Q71 472 44 478Q98 457 137 500Z'))+
        sparkle(184,294,.8)+sparkle(103,272,.6)+sparkle(417,311)
      break
    }
    case 'bloom':{
      const bloom=motif(path(wash('#fff0ed','#ffb8d6','#e762a0'),'M-50 14Q-75-6-49-26Q-50-53-17-42Q7-73 29-37Q61-42 54-16Q87 6 53 23Q48 52 16 37Q-7 57-28 34Q-56 41-50 14Z')+
        path('#fff0ee','M-49-26Q-46-51-17-42Q5-67 23-42Q4-51-12-26Q-29-35-49-26')+
        flower(-28,-14,.58)+flower(31,-10,.43)+flower(8,4,.61))
      const cherry=motif(path('#7b4567','M-24 4Q11-65-7-122L-70-188L-5-146L-12-226L11-154L74-219L34-150L105-166L27-134Q1-71 28 4Z')+
        line('#b76475',6,'M-7-6Q8-50 2-112L7-137')+
        bloom(-37,-177)+bloom(16,-210,1.26)+bloom(77,-184,1.08)+bloom(113,-148,.72)+
        bloom(39,-149,.94)+bloom(-32,-127,.86))
      const bridge=path('#95375b','M52 329Q120 251 215 329H191Q123 284 73 331Z')+
        line('#e93d5e',7,'M48 307Q121 233 218 307')+line('#ff9163',4,'M52 323Q121 248 215 323')+
        rows(5,i=>at(line('#dc4051',6,'M0-5V19')+oval('#ffcb68',0,-6,4),65+i*33,271+6*(i-2)**2))
      scene=sun(443,175,51)+fade(.55,cloud(142,150,.74)+cloud(521,148,.62))+
        path('#bea2ce','M0 285L132 180L178 210L232 154L358 249L454 215L490 233L600 155V354H0Z')+
        path('#fff0e2','M181 207L232 154L294 201L259 190L254 203L228 183L218 195L211 186Z')+
        path('#8293bf','M0 280Q105 211 174 253T336 258T513 261L600 227V360H0Z')+
        path('#a7d685','M0 300Q90 242 217 289T441 278Q533 243 600 296V424H0Z')+
        path(wash('#5ba7d4','#76e6dd'),'M0 329Q132 310 290 321T600 312V454H0Z')+
        ripples(56,343,511,21,'#fff7f3')+bridge+
        path('#479b74','M151 337Q166 317 195 319Q227 312 244 337Q202 344 151 337Z')+
        path('#9bd957','M150 336Q170 321 187 324Q216 319 244 336Q203 331 150 336Z')+
        flower(175,326,.54)+flower(221,324,.48)+
        path(wash('#bfe985','#4bb584'),'M0 312Q73 302 120 366Q316 451 434 375Q525 282 600 314V500H0Z')+
        oval('#41967b',49,343,57,10)+cherry(33,342,.99)+flip(cherry(47,372,1.15))+
        at(bloom(-18,0,.9)+bloom(48,-10,.68),19,480)+at(bloom(26,0,1.14)+bloom(-52,12,.83),553,459)+
        rows(29,i=>at(path(i%2?'#ff91bd':'#fff5e4','M-7 0Q-1-10 7 0Q-1 6-7 0'),(41+93*i)%600,83+(53*i+7*i*i)%354,.7+i%3*.24,i*79))
      break
    }
    case 'moon':{
      const planet=motif(oval(wash('#ffeb98','#ffa345','#f25882','#9d42be'),0,0,67)+
        path('#ffecd3','M-65-15Q-15 5 64-21L66-10Q-4 14-67-4ZM-53 40Q-12 55 55 38L49 46Q-6 66-44 50Z')+
        path('#ff8384','M-65 13Q6 30 67 4L65 15Q0 40-61 26Z')+
        oval('#fff7cf',-22,-45,12,5)+oval('#fff7cf',-40,-36,5,3))
      const sweet=motif(path('#7de5ef','M0 0L-32-14L-28 0L-32 14ZM0 0L32-14L28 0L32 14Z')+
        oval(wash('#ffdbef','#ff5fbe','#8f49d6'),0,0,16)+line('#fff1bc',4,'M-8-12Q4-6-2 13M3-14Q14-7 10 10'))
      scene=fade(.2,path('#9d96ff','M0 232Q81 88 315 116T600 10V112Q491 170 277 167T0 316Z')+
        path('#e092ff','M0 297Q81 110 332 143T600 35V160Q453 214 273 196T0 394Z'))+
        stars()+at(line('#bb75eb',10,'M-105 0A105 17 0 1 1 105 0')+planet(0,0)+
          line('#ffe684',10,'M-105 0A105 17 0 0 0 105 0')+line('#fffcde',3,'M-95 6Q-22 27 90 8'),99,193,.96,-21)+
        at(oval(wash('#a8fff2','#29d2d2','#3863b9'),0,0,47)+
          path(wash('#b76bb4','#703979'),'M-47 0A47 47 0 0 1 47 0Q36-18 31 4Q24 13 20-4Q15-12 7-2Q-4 17-12 2Q-17-11-28 2Q-36 14-38 0Z')+
          line('#ffd3a9',4,'M-22-18l6-6M0-38l6 5M13-14l3-6M25-25l7 4')+oval('#bdfff7',-24,16,5),501,153,1.15,22)+
        sweet(142,292,.8,19)+sweet(535,272,.68,-31)+sweet(434,85,.5,-18)+sparkle(159,134)+sparkle(438,199,.82)+
        line('#ffb6e0',3,'M178 107l61-39')+sparkle(177,108,.84)+
        path(wash('#d3c2ff','#9678dc','#5845ad'),'M0 363Q165 309 326 372Q508 414 600 330V500H0Z')+
        path('#8261cf','M0 392Q83 371 189 395Q47 390 0 431ZM600 363Q575 381 498 404Q552 402 600 379Z')+
        rows(9,i=>{const x=(31+i*211)%610,y=409+(41*i)%97,r=12+(17*i)%31
          return oval('#d5adf5',x,y+4,r,r*.32)+oval('#5e419d',x,y,r,r*.32)})+
        sweet(510,412,1.16,-17)+sparkle(477,401)
      break
    }
    case 'ice':{
      const peak=motif(path(wash('#8ebdff','#635ecc'),'M-134 0L-58-110L-41-107L0-180L89-59L100-63L148 0Z')+
        path('#92e4ff','M-134 0L-58-110L-41-107L0-180L-45-45L-59-54L-69 0Z')+
        path('#fffaff','M-67-98L-58-110L-41-107L0-180L55-105L14-132L12-109L-4-132L-44-83L-47-98Z'))
      const tree=motif(path('#4c51aa','M-4 0V-21L-34-17L-19-42L-26-41L-12-66L-19-65L0-103L20-66L12-67L27-41L20-41L35-17L5-21V0Z')+
        path('#f4ffff','M-19-65L0-103L20-66L0-74ZM-26-41L-12-66L0-72L24-43L1-52ZM-34-17L-19-42L0-50L34-17L0-26Z')+
        path('#9cdfef','M0-103L20-66L0-74L8-78ZM0-72L24-43L1-52L9-56ZM0-50L34-17L0-26L14-31Z'))
      const aurora=wash('#526ed3','#39f4cc','#bcffd9')
      scene=fade(.56,path(aurora,'M-5-50Q89 116 260 42Q390-18 620 21V89Q474 37 324 128T-5 86Z'))+
        fade(.52,path(aurora,'M-5 38Q140 149 296 78T600 57V205Q523 88 302 160T-5 95Z'))+
        fade(.46,line('#95fff2',6,'M-5 100Q140 228 343 135T610 172'))+
        stars()+oval('#f3fffd',449,161,30)+
        peak(112,327,1.07)+peak(260,348,.76)+flip(peak(53,339,1.19)+peak(177,344,.79))+
        path(wash('#dfedff','#8ab8ff'),'M0 273Q126 299 275 338T600 272V500H0Z')+
        tree(153,331,.58)+tree(115,333,.42)+tree(472,338,.75)+tree(437,339,.5)+
        path(wash('#5194ed','#b2f6ff'),'M0 346Q206 323 600 357V441H0Z')+ripples(25,347,587,31,'#d0f5ff')+
        path(wash('#fff','#a4ceff'),'M0 365Q46 343 139 394T419 391T600 359V500H0Z')+
        tree(45,387,1.48)+tree(96,405,1.05)+tree(564,388,1.15)+tree(522,408,.88)+
        path('#d3f5ff','M0 400Q55 361 148 448T384 430Q548 371 600 435V500H0Z')+
        sparkle(121,405,1.3)+sparkle(457,414)+sparkle(523,447,.67)+sparkle(14,437,.71)
      break
    }
    case 'castle':{
      const tower=motif(path(wash('#ffd2c6','#fff7da','#ffc991'),'M-21 0V-78H21V0Z')+
        path('#dd97ab','M11 0V-78H21V0Z')+
        line('#a84d84',3,'M0-126V-163')+path('#ff4e85','M1-163L33-155L1-146Z')+
        path(wash('#ffba91','#fb507d','#cf2980'),'M-28-75L0-141L28-75Z')+
        path('#ffd996','M-28-76L0-141L-15-76Z')+
        line('#ffea84',6,'M-28-74H28M-22-25H22')+
        path('#7748af','M-6-36V-51A6 8 0 0 1 6-51V-36Z')+line('#f9caf8',3,'M-3-44V-51'))
      const palace=motif(path(wash('#8960cf','#513b9a'),'M-84 0L-56 37L-21 42L-2 73L20 39L61 19L82 0Z')+
        path('#af66d0','M-57 3L-31 36L-55 22ZM1 0L26 8L-2 69Z')+
        oval('#73d98f',0,0,85,14)+tower(0,-25,1.09)+
        path('#fff5ca','M-54 0V-52H54V0Z')+
        rows(5,i=>path('#fff5ca',`M${i*20-47}-50v-14h12v14Z`))+
        path('#ab60b4','M-15 3V-19A15 15 0 0 1 15-19V3Z')+
        path('#854688','M0-33A14 14 0 0 1 14-19V3H0Z')+
        tower(-53,-1,.86)+tower(52,-1,.76)+
        cloud(-59,32,.65)+cloud(38,24,.45))
      scene=fade(.71,rows(5,i=>line(['#ff809a','#ffbc6b','#fff891','#70ffc0','#cfa2fc'][i],13,`M-25 ${309+i*13}Q245 ${-119+i*15} 639 ${280+i*13}`)))+
        fade(.72,cloud(35,185,.9)+cloud(153,211,.72)+cloud(433,227,.85)+cloud(581,188,.56))+
        palace(106,311,.96)+palace(493,267,.68)+
        sparkle(59,134)+sparkle(174,217,1.12)+sparkle(427,245,.9)+sparkle(538,146,.8)+sparkle(119,364,.9)+
        cloud(7,379,1.2)+cloud(575,363,1.29)+cloud(465,389,.81)+
        path(wash('#ffe7fc','#ad89f4'),'M0 353Q74 360 92 397Q157 368 197 420Q394 342 476 391Q533 333 600 360V500H0Z')+
        cloud(51,476,1.5)+cloud(569,463,1.39)+
        path(wash('#fff7fb','#ffc9e7'),'M0 423Q50 403 87 441Q168 402 197 456Q388 421 448 450Q535 377 600 440V500H0Z')
      break
    }
    case 'lava':{
      const smoke=motif(path(wash('#995596','#61316b'),'M-30 12Q-55-18-19-22C-23-46 23-47 26-22Q59-20 40 14Q34 24 17 20Q-9 44-30 12Z'))
      const rock=motif(path(wash('#71417c','#322558'),'M-40 0L-34-22L-8-34L25-25L43 0Z')+
        path('#ad526f','M-40 0L-34-22L-8-34L25-25L-8-24Z'))
      scene=sun(445,228,53)+
        path('#9a3c73','M0 272L128 219L205 246L283 221L410 279L523 188L600 269V375H0Z')+
        path('#693673','M0 289L75 229L165 235L276 317L435 285L514 235L538 245L600 198V358H0Z')+
        smoke(52,83,1.23)+smoke(144,81,.94)+smoke(116,119,.76)+smoke(94,152,.48)+
        path(wash('#ff4853','#ffbd4f'),'M89 197Q94 136 61 130Q93 124 107 166Q124 116 146 136Q125 139 118 196Z')+
        line('#fff28d',5,'M100 199Q97 163 84 148M104 190Q115 167 116 149')+
        path(wash('#bf4e58','#673263','#452c65'),'M-18 308Q59 233 73 190L130 191Q164 256 265 328H0Z')+
        path('#49255c','M130 193L123 236L163 284L170 268L206 318L257 332Q162 250 130 193Z')+
        path('#ff672e','M73 190H129Q136 211 165 241L132 227L136 257L118 233Q103 209 96 231L61 278L73 231L28 260Z')+
        line('#ffd866',5,'M68 208Q84 196 95 209T129 206M76 248L108 213L127 236M62 224L81 197')+
        oval('#ffef93',101,192,30,5)+
        path(wash('#ffac40','#f33654','#ffb92e'),'M0 318H600V500H0Z')+
        ripples(12,322,590,35,'#ffda53')+
        path('#ff961f','M0 345L82 352L147 383L114 443L0 480ZM600 324L521 353L413 395L447 481L600 452Z')+
        path('#4b2b66','M0 350L93 368L136 382L40 412L103 442L202 500H0ZM600 323L502 370L439 385L498 408L427 470L389 500H600Z')+
        line('#ff8357',5,'M6 363L107 384L70 395M596 339L456 386L480 397')+
        rock(506,330,.86)+rock(565,333,1.41)+rock(34,344,1.21)+rock(78,353,.73)+
        rock(33,472,1.5)+rock(558,456,1.25)+rock(510,474,.86)+
        rows(36,i=>at(oval(i%3?'#ffc84f':'#fff4a0',0,0,1+i%3,3+i%4),(53*i+17)%600,120+(67*i)%263,1,-19))+
        sparkle(164,206,.75)+sparkle(457,316,.63)
      break
    }
    default:{
      const house=(roof:string,walls:string)=>path(walls,'M-39 0V-57L0-91L39-57V0Z')+
        path('#ce6388','M30-65L40-58V0H30Z')+
        path(roof,'M-47-58L-8-97Q0-105 9-97L48-58Q56-43 43-43L0-80L-42-43Q-56-43-47-58Z')+
        line('#fff6e3',7,'M-46-54L-8-93Q0-101 8-93L45-56')+
        line('#ffd463',4,'M-31-61L-26-60M-4-87L-1-85M18-72L22-74')+
        oval('#fffbdb',0,-58,12)+oval('#56c3db',0,-58,8)+
        path('#ae507d','M-10 0V-23A10 10 0 0 1 10-23V0Z')+
        line('#fffbee',4,'M-26-17V-31H-17V-17ZM17-17V-31H26V-17Z')
      const pop=motif(line('#ad7087',9,'M0 0V90')+line('#fff5d5',5,'M-2 0V89')+
        oval(wash('#ff89b5','#e8307e'),0,0,32)+
        line('#fff7cf',7,'M0 0Q9-5 8 5C7 17-15 15-15-2C-15-25 19-27 23-4Q26 11 11 22')+
        oval('#fff',-13,-21,6,3))
      const bush=motif(path(wash('#99ec43','#22af67','#048c72'),'M-50 4Q-60-23-36-23Q-34-52-2-44Q27-60 34-26Q62-22 50 4Z')+
        line('#d2f974',5,'M-28-32l6-5M6-39l6 1')+oval('#ffaf2c',-20,-14,5)+oval('#fc4d81',18,-24,6))
      scene=sun(452,119,43)+cloud(77,142,1.1)+cloud(207,89,.6)+cloud(566,176,.91)+
        path('#62c6ae','M0 265Q92 119 223 226T420 232T600 205V361H0Z')+
        path('#b0ee65','M0 283Q113 212 251 274T516 269L600 238V385H0Z')+
        at(house('#8b63d6','#ffdf85'),149,294,.73)+at(house('#ff537e','#ffcda0'),67,303,1.04)+
        at(house('#ff785f','#fff3b6'),507,298,.98)+at(house('#7664d6','#ffd7d3'),587,286,.7)+
        path(wash('#c6ef57','#68d964','#2ab282'),'M0 283Q128 322 280 307T600 278V500H0Z')+
        path('#ffe39b','M493 295C455 309 407 344 482 362Q549 372 600 367V441Q384 426 408 352Q416 321 493 295Z')+
        bush(103,310,.61)+bush(540,306,.76)+pop(37,237,1.32,-12)+pop(551,258,.98,10)+
        bush(8,370,1.22)+bush(69,381,.92)+bush(588,357,.93)+
        rows(17,i=>flower((i*107+12)%600,326+(i*53)%137,.5+i%3*.22,i*45))+
        bush(38,490,1.61)+bush(111,509,1.31)+bush(569,488,1.42)+bush(481,524,1.61)+
        flower(92,469,1.3)+flower(560,451,1.05)+flower(524,468,.8)+sparkle(156,173,.95)+sparkle(481,177,1.08)
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">`+
    `<defs>${defs}</defs><g fill="none" stroke="none" stroke-linejoin="round" stroke-linecap="round">`+
    path(skyFill,'M0 0H600V500H0Z')+scene+'</g></svg>'
}
