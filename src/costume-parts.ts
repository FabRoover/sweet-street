import * as T from 'three'
import type {Look} from '../shared/look'
import type {Sculpt} from './figures'

export type Headpiece='sundae'|'frog'|'orbit'|'octopus'|'unicorn'|'dragon'
export type Backpiece='butterfly'|'rocket'|'bee'|'bat'|'rainbow'|'phoenix'
export type Footwear='skates'|'slippers'|'flippers'|'boots'|'paws'|'springs'
export type CostumedLook=Look & {headpiece?:Headpiece;backpiece?:Backpiece;footwear?:Footwear}

// All ornaments are baked into their wearer's animated head or jacket. No
// separate materials or draw calls, and portrait and Canvas use the same mesh.
const sides=[-1,1]
const white=0xfffcf1,navy=0x23153f,rose=0xff688d,gold=0xffc523
const {sin,cos,PI}=Math

function cap(s:Sculpt,cloth:number,trim:number){
  const points=[[.285,.492],[.291,.548],[.34,.558],[.475,.52],
    [.565,.45],[.65,.326],[.705,.188],[.721,0]]
  s.add(new T.LatheGeometry(points.map(([y,r])=>new T.Vector2(r,y)),22),cloth,0,0,-.041)
  s.add(new T.TorusGeometry(.535,.048,6,24),trim,0,.302,-.041,0,PI/2)
}
function eyes(s:Sculpt,x:number,y:number,z:number,r=.056){
  for(const side of sides){
    s.oval(navy,x*side,y,z,r,r*1.26,r*.65,0,0,side*.32)
    s.oval(white,x*side-r*.25,y+r*.43,z+r*.56,r*.32)
  }
}
function smile(s:Sculpt,y:number,z:number){
  s.line(navy,.015,[[-.065,y+.016,z-.01],[0,y-.015,z],[.065,y+.016,z-.01]])
}

export function drawHeadpiece(s:Sculpt,id:Headpiece){
  switch(id){
    case 'sundae':{
      // Strawberry scoop, waffle band, running fudge and a cherry.
      cap(s,0xff80ad,0xd37224)
      s.add(new T.CylinderGeometry(.566,.525,.099,22),0xffc158,0,.317,-.041)
      for(let i=0;i<20;i++){
        const a=i*PI/10
        s.oval(0xd26d24,.55*sin(a),.313,.55*cos(a)-.041,.02,.07,.02,.63,0,a,6)
      }
      for(let i=0;i<12;i++){
        const a=i*PI/6
        s.oval(0xff8bb6,.495*sin(a),.388,.495*cos(a)-.041,.149,.083,.103,0,0,a)
      }
      eyes(s,.143,.518,.45,.048)
      smile(s,.463,.503)
      s.oval(0x6f2632,0,.658,-.056,.377,.092,.367,0,0,0,16)
      for(let i=0;i<9;i++){
        const a=i*2*PI/9+.24
        s.oval(0x772838,.329*sin(a),.625,.329*cos(a)-.041,.124,i%3?.064:.115,.087,0,0,a)
        s.oval([0xffed78,0x66ffe5,white][i%3],.271*sin(a),.718,.271*cos(a)-.041,.019,.02,.056,.05,.29,a+.86,7)
      }
      s.oval(white,0,.742,-.028,.189,.073,.158)
      s.oval(0xeb1447,0,.816,-.013,.124)
      s.oval(white,-.052,.866,.08,.027)
      s.line(0x375c27,.014,[[0,.89,0],[.049,.956,.007],[.111,.992,.004]])
      s.oval(0x49c459,.134,.939,.01,.09,.034,.05,-.24)
      return
    }
    case 'frog':
      cap(s,0x54da40,0xcfff5b)
      for(const side of sides){
        s.oval(0x56de38,side*.302,.636,.103,.194,.2,.177)
        s.oval(white,side*.297,.65,.214,.157,.157,.115)
        s.oval(rose,side*.293,.429,.402,.072,.035,.035,0,0,side*.57)
        s.oval(0x208c51,side*.06,.558,.426,.017,.027,.014,0,.44)
        s.oval(0x129e57,side*.171,.565,-.43,.084,.064,.055)
      }
      eyes(s,.27,.655,.313,.084)
      s.line(0x125228,.019,[[-.218,.468,.455],[-.09,.42,.497],[0,.414,.501],[.09,.42,.497],[.218,.468,.455]])
      s.oval(0xff5b82,.096,.391,.507,.055,.061,.031,.32)
      return
    case 'orbit':
      cap(s,0x7028dc,0x431188)
      s.oval(0x4b11a7,0,.41,-.033,.713,.125,.689,0,0,0,24)
      s.oval(0xa060ff,0,.453,-.033,.697,.108,.678,0,0,0,24)
      for(let i=0;i<14;i++){
        const a=i*PI/7
        s.oval(i%2?0xfff966:0x37fff1,.699*sin(a),.424,.681*cos(a)-.033,.065,.045,.032,0,0,a,8)
      }
      s.oval(0x10d5e5,0,.51,-.032,.453,.351,.458,0,0,0,20)
      s.oval(0x1561ab,0,.543,-.032,.476,.054,.469,0,0,0,20)
      eyes(s,.156,.692,.335,.058)
      smile(s,.634,.399)
      s.oval(0xb6ffff,-.177,.78,.184,.078,.024,.049,.36,.53)
      s.line(0x49238c,.024,[[.299,.673,-.11],[.421,.815,-.1],[.468,.864,-.08]])
      s.add(new T.OctahedronGeometry(.101),gold,.474,.882,-.081)
      return
    case 'octopus':
      cap(s,0xad37ef,0x7621b5)
      s.oval(0xcc54ff,0,.541,-.024,.491,.36,.479,0,0,0,18)
      for(let i=0;i<8;i++){
        const a=i*PI/4+PI/8
        s.line(0xc34aff,.089,[[.39*sin(a),.42,.39*cos(a)-.026],
          [.537*sin(a),.33,.537*cos(a)-.026],[.615*sin(a+.11),.316,.615*cos(a+.11)-.026],
          [.637*sin(a+.16),.394,.637*cos(a+.16)-.026]])
        s.oval(0xff8ce5,.637*sin(a+.16),.394,.637*cos(a+.16)-.026,.088)
        s.oval(white,.685*sin(a+.16),.419,.685*cos(a+.16)-.026,.04,.058,.044)
      }
      eyes(s,.18,.603,.423,.068)
      for(const side of sides)s.oval(rose,side*.266,.51,.38,.06,.039,.032,0,0,side*.6)
      s.oval(navy,0,.522,.482,.075,.07,.024)
      s.add(new T.TorusGeometry(.069,.034,7,14),0xff87cb,0,.519,.501)
      for(let i=0;i<3;i++)s.oval(0xffa4fc,-.26+i*.089,.793+i*.026,.2-i*.016,.037+i*.007)
      return
    case 'unicorn':{
      cap(s,white,0x8a54f9)
      for(const side of sides){
        s.oval(white,side*.386,.686,-.023,.111,.195,.099,-side*.53)
        s.oval(0xff7cba,side*.391,.7,.036,.06,.145,.063,-side*.53)
        s.line(navy,.02,[[.152*side,.514,.422],[.23*side,.49,.425],[.306*side,.556,.378]])
      }
      s.oval(0xff9cca,0,.397,.487,.17,.093,.071)
      for(const side of sides)s.oval(0x983263,side*.063,.397,.552,.02,.028,.01)
      // Candy-coloured mane down the back and a curled forelock.
      const mane=[0xf942a0,0x9050f3,0x22deeb,0xffc533]
      for(let i=0;i<7;i++){
        const a=i*.35-.64
        s.oval(mane[i%4],.051*cos(i*PI),.362+.37*cos(a),-.091-.447*sin(a),.176,.117,.129,-.31)
      }
      for(let i=0;i<4;i++)s.add(new T.CylinderGeometry(.094-i*.031,.139-i*.031,.103,12),
        i%2?0xffdb47:0xff9b19,0,.681+.081*i,.254+i*.023,-.09,.25)
      return
    }
    case 'dragon':
      cap(s,0x0cad9b,0x046c83)
      for(const side of sides){
        s.add(new T.ConeGeometry(.112,.336,12),gold,side*.345,.727,-.011,-side*.496,-.343)
        for(let i=0;i<3;i++)s.oval(i===1?0xff8e28:gold,side*.526,.425+.069*i,-.123+i*.092,.162,.062,.073,side*(.15+i*.29))
        s.oval(white,side*.224,.552,.38,.105,.116,.076,-side*.251)
        s.oval(0x0c796d,side*.218,.652,.369,.143,.046,.068,side*.29)
        s.add(new T.ConeGeometry(.052,.147,9),white,side*.15,.32,.521,PI)
      }
      eyes(s,.213,.548,.45,.053)
      s.oval(0x3be691,0,.415,.465,.24,.109,.139)
      for(const side of sides)s.oval(0x0b4561,side*.098,.442,.588,.037,.031,.018)
      for(let i=0;i<4;i++){
        const a=i*.429
        s.add(new T.ConeGeometry(.107,.223,8),0xff6922,0,.406+.355*cos(a),-.029-.444*sin(a),0,-a)
      }
  }
}

// Split the wings either side of the head so both their colour and their
// silhouette read when the camera is high above a runner coming towards us.
export function drawBackpiece(s:Sculpt,id:Backpiece){
  const z=-.365
  for(const d of sides){
    switch(id){
      case 'butterfly':
        for(const lower of [false,true]){
          const a=d*(lower?-.41:.696),x=d*(lower?.547:.604),y=lower?-.182:.168
          const w=lower?.347:.474,h=lower?.185:.242
          s.oval(0x361358,x,y,z,w,h,.07,a,0,0,16)
          s.oval(lower?0xff7335:0xff30b5,x,y,z,w*.86,h*.77,.083,a,0,0,14)
          s.oval(lower?0xffcc40:0xff9fe6,x*1.134,y*1.25,z,.1,.108,.093,a)
          for(const front of sides){
            s.oval(white,d*(lower?.786:.91),lower?-.303:.358,z+front*.036,.035)
            s.oval(white,d*(lower?.758:.843),lower?-.245:.447,z+front*.041,.026)
          }
        }
        break
      case 'rocket':{
        // Twin booster tanks with outward-angled fins and hot exhaust.
        const x=d*.56
        s.oval(0xd72c49,d*.698,-.122,z,.092,.21,.091,d*.481)
        s.add(new T.CylinderGeometry(.137,.149,.384,14),white,x,.027,z)
        s.oval(0xfc244b,x,.243,z,.15,.196,.149)
        s.add(new T.CylinderGeometry(.162,.153,.068,12),0x263d88,x,-.148,z)
        s.oval(0xff6716,x,-.293,z,.114,.215,.119)
        s.oval(0xffec39,x,-.253,z,.079,.142,.131)
        for(const front of sides){
          s.oval(0x233763,x,.053,z+.127*front,.089,.089,.036)
          s.oval(0x22ecff,x,.053,z+.15*front,.06,.06,.031)
          s.oval(white,x-.02,.075,z+.176*front,.017)
        }
        s.box(0x4550ae,d*.297,-.005,z,.36,.171,.116,.052)
        break
      }
      case 'bee':
        for(const lower of [false,true]){
          const x=d*(lower?.528:.592),y=lower?-.145:.165,a=d*(lower?-.253:.637)
          const w=lower?.358:.465,h=lower?.144:.213
          s.oval(0x158fdc,x,y,z,w,h,.055,a,0,0,14)
          s.oval(0x72f6ff,x,y,z,w*.887,h*.825,.073,a,0,0,14)
          s.oval(0xe5ffff,x*1.246,y+.06,z,w*.43,h*.312,.081,a)
        }
        break
      case 'bat':{
        const web=new T.Shape()
        web.moveTo(d*.105,.014)
        web.quadraticCurveTo(d*.435,.421,d*.742,.471)
        web.quadraticCurveTo(d*.761,.347,d*1.04,.283)
        web.quadraticCurveTo(d*.909,.008,d*.924,-.16)
        web.quadraticCurveTo(d*.722,-.052,d*.66,-.322)
        web.quadraticCurveTo(d*.506,-.18,d*.393,-.379)
        web.lineTo(d*.1,-.136)
        s.add(new T.ExtrudeGeometry(web,{depth:.054,curveSegments:5,bevelEnabled:false}),0x8131d6,0,0,z-.027)
        s.line(navy,.042,[[d*.11,0,z],[d*.538,.406,z],[d*.742,.471,z],[d*.831,.365,z],[d*1.04,.283,z]])
        for(const [x,y] of [[.924,-.16],[.66,-.322],[.393,-.379]]){
          s.line(0x3f147e,.037,[[d*.742,.45,z],[d*(.48+.37*x),.23,z],[d*x,y,z]])
        }
        s.oval(0xff75ff,d*.742,.465,z,.066)
        break
      }
      case 'rainbow':
        for(const [i,colour] of [0xff2263,0xff9e13,0xffed34,0x42e894,0x13abfd,0xa946fc].entries()){
          const r=.443-.059*i
          s.line(colour,.037,Array.from({length:9},(_,j)=>{
            const a=j*PI/8
            return [d*(.557-r*cos(a)),-.084+r*sin(a),z]
          }))
        }
        for(let i=-1;i<=1;i++)s.oval(white,d*(.849+.117*i),-.14+(i===0?.046:0),z,.12,i===0?.14:.084,.096)
        for(const i of sides)s.add(new T.OctahedronGeometry(.053).scale(.86,1.476,1),i===1?gold:0x54e9ff,
          d*(.84+.082*i),-.318-.048*i,z)
        break
      case 'phoenix':
        for(let i=0;i<6;i++){
          const a=d*(.77-i*.248)
          s.oval(i%2?0xff3123:0xd6103e,d*(.598-i*.028),.238-i*.104,z,.521-i*.036,.095,.045,a)
          s.oval(i%2?0xffab14:0xff7012,d*(.538-i*.028),.162-i*.081,z,.385-i*.023,.075,.067,a)
          s.oval(0xffe72f,d*(.453-i*.023),.101-i*.048,z,.221-i*.011,.056,.078,a)
        }
    }
  }
  if(id==='bee'){
    s.oval(0x321938,0,-.056,z,.216,.301,.239)
    for(const y of [.072,-.126])s.oval(gold,0,y,z,.216,.093,.256)
    s.add(new T.ConeGeometry(.065,.15,8),navy,0,-.349,z,PI)
  }else{
    s.oval(navy,0,-.04,-.236,.202,.172,.205)
    s.add(new T.OctahedronGeometry(.132),id==='bat'?0xff75ff:gold,0,-.056,-.43)
  }
}

// The leg pivot sits .509 above the road. Keep wheels, springs and soles
// at the original sneaker height, with bulky toes splayed away from the other leg.
export function drawFootwear(s:Sculpt,id:Footwear,d:number){
  const x=.019*d
  switch(id){
    case 'skates':
      s.oval(0x16c8ff,x,-.293,.033,.123,.114,.168)
      s.oval(white,x,-.209,0,.128,.042,.128)
      s.box(navy,x,-.374,.032,.246,.05,.334,.022)
      s.oval(gold,x,-.268,.175,.076,.039,.046)
      for(const front of sides){
        const z=.043+.105*front
        s.add(new T.CylinderGeometry(.021,.021,.135,7),navy,x,-.435,z,PI/2)
        for(const wheel of sides)s.add(new T.CylinderGeometry(.062,.062,.069,12),0xfb227e,
          x+wheel*.086,-.435,z,PI/2)
        s.oval(gold,d*.149,-.435,z,.012,.033,.033)
      }
      break
    case 'slippers':
      s.oval(0xf655a9,x,-.396,.047,.142,.105,.207)
      s.oval(0xffbdd4,x,-.372,.135,.137,.105,.139)
      for(const ear of sides){
        s.oval(0xffc9e0,x+ear*.066,-.257,.162,.041,.114,.033,-ear*.32)
        s.oval(rose,x+ear*.067,-.251,.181,.021,.082,.019,-ear*.32)
        s.oval(navy,x+ear*.051,-.354,.258,.016,.021,.012)
      }
      s.oval(0xdd2464,x,-.387,.275,.02,.015,.013)
      s.oval(white,x,-.35,-.126,.073)
      break
    case 'flippers':
      s.oval(0x075992,x,-.368,.032,.117,.112,.157)
      s.oval(gold,x,-.272,0,.126,.036,.12)
      s.oval(0x00c5ac,x,-.44,.084,.119,.051,.225,0,0,d*.117)
      for(let i=-1;i<=1;i++){
        s.oval(i===0?0xffe323:gold,d*(.076+i*.089),-.44,.265,.077,.043,.178,0,0,d*(.22+i*.233))
        s.oval(0x048d98,d*(.083+i*.094),-.408,.315,.017,.015,.092,0,0,d*(.22+i*.233))
      }
      break
    case 'boots':
      s.oval(0x7c22ea,x,-.3,-.009,.121,.144,.127)
      s.oval(gold,x,-.205,-.009,.131,.044,.13)
      s.oval(0xffa20e,x,-.377,.043,.137,.107,.184)
      s.oval(0x47108e,x,-.451,.049,.136,.043,.184)
      for(let i=0;i<3;i++)s.oval(i===1?0xffd937:white,d*(.173+i*.031),-.233-i*.055,-.044,
        .046,.11,.049,-d*(.66+i*.31),-.44)
      s.oval(0xf72171,d*.143,-.313,.026,.044)
      s.add(new T.OctahedronGeometry(.064),white,x,-.335,.212)
      break
    case 'paws':
      s.oval(0xf36b07,x,-.338,.019,.13,.142,.143)
      s.oval(0xffad18,x,-.386,.073,.146,.112,.146)
      s.oval(navy,x,-.299,.016,.132,.025,.144,.172*d)
      for(let i=-1;i<=1;i++){
        const toe=x+i*.089,z=i===0?.191:.165
        s.oval(0xffc649,toe,-.398,z,.063,.079,.092)
        s.oval(white,toe,-.39,z+.08,.026,.032,.04)
        s.oval(0x6a243f,toe,-.465,z,.036,.016,.044)
      }
      s.oval(0x6a243f,x,-.483,.031,.088,.015,.085)
      break
    case 'springs':
      s.oval(0xe52da4,x,-.258,.037,.136,.087,.174)
      s.oval(0xffdf2b,x,-.294,.042,.139,.046,.181)
      s.line(0x20faea,.024,Array.from({length:20},(_,i)=>{
        const a=i*6*PI/19
        return [x+.093*cos(a),-.32-i*.007,.052+.104*sin(a)]
      }))
      s.oval(0x5222c1,x,-.463,.053,.133,.032,.144)
      s.oval(0xfffc2e,x,-.233,.19,.049)
  }
}
