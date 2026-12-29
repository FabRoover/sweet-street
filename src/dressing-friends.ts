// The dressing room, gift reveals and tiny collection tiles use the same art.
// Keep paint servers local even when two copies of the same friend are visible.
const ink='#281540',cream='#fff8dc',blush='#ff7892'
type Paint=(light:string,mid:string,shade:string)=>string
let serial=0
export function dressingFriend(id:string):string{
  const friends:Record<string,(paint:Paint)=>string>={toast,pea,jelly,panda,axolotl,comet,dino}
  if(!Object.hasOwn(friends,id))return ''
  const defs:string[]=[]
  const prefix='streetFriend'+(++serial)+'-'
  const body=friends[id]((light,mid,shade)=>{
    const key=prefix+defs.length
    defs.push(`<radialGradient id="${key}" cx=".32" cy=".18" r=".9"><stop stop-color="${light}"/><stop offset=".58" stop-color="${mid}"/><stop offset="1" stop-color="${shade}"/></radialGradient>`)
    return 'url(#'+key+')'
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" aria-hidden="true" focusable="false"><defs>${defs.join('')}</defs><g transform="translate(3 3) scale(.97)" stroke="none" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`
}

const pen=(width:number,stroke:string)=>width?` stroke="${stroke}" stroke-width="${width}"`:''
const path=(d:string,fill:string,width=5.4,stroke=ink)=>`<path fill="${fill}" d="${d}"${pen(width,stroke)}/>`
const line=(d:string,stroke=ink,width=4)=>path(d,'none',width,stroke)
const oval=(x:number,y:number,w:number,h:number,fill:string,width=0,stroke=ink)=>
  `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${fill}"${pen(width,stroke)}/>`
const dot=(x:number,y:number,r:number,fill='white',width=0)=>oval(x,y,r,r,fill,width)
const group=(transform:string,body:string)=>`<g transform="${transform}">${body}</g>`
const at=(x:number,y:number,angle:number,size:number,body:string)=>group(`translate(${x} ${y}) rotate(${angle}) scale(${size})`,body)
const mirror=(x:number,body:string)=>body+group(`translate(${2*x}) scale(-1 1)`,body)
const eye=(x:number,y:number,scale=1)=>at(x,y,0,scale,
  oval(0,0,11.5,14.5,ink,3.5,'#ffffed')+oval(1,6,7.8,5.2,'#77447e')+
  dot(-3.2,-5,4.9)+dot(4.8,4.7,2.4))
const smile=(x:number,y:number,scale=1)=>at(x,y,0,scale,
  path('M-14 -2Q0 2 14 -2C12 19 -12 19 -14 -2Z',ink,2.4)+
  path('M-9 7Q0 1 9 7Q1 17 -9 7Z','#ff7391',0))
const sparkle=(x:number,y:number,r:number,fill='#fff37d')=>at(x,y,0,r/10,
  path('M0 -12Q2 -2 10 0Q2 2 0 12Q-2 2 -10 0Q-2 -2 0 -12',fill,2.6))

function toast(paint:Paint){
  const crust=paint('#ffca62','#f18029','#ae3e24')
  const bread=paint('#fffde8','#ffe59d','#fca94c')
  const skate=paint('#9dfff6','#25daca','#227bbe')
  const shoe=path('M-12 -14H12V-6Q24 -6 26 5Q26 12 18 12H-13Q-19 12 -16 1Z',skate,4.6)+
    line('M-12 -5L10 -5',cream,4)+line('M-12 8H21',ink,3)+
    dot(-9,16,6.4,'#ff547e',3.7)+dot(16,16,6.4,'#ff547e',3.7)+dot(-10,15,2)+dot(15,15,2)
  return line('M62 129L58 155M130 130L133 157',ink,13)+
    at(55,157,9,1,shoe)+at(133,159,-14,1,shoe)+
    line('M42 103Q34 122 19 122M151 99Q166 100 178 82',ink,10)+
    path('M23 113C16 107 15 116 17 118C2 114 3 133 15 134Q29 136 31 122Z M168 84C161 77 169 73 174 78C173 65 191 66 191 81Q189 97 174 93Z',cream,4.6)+
    group('rotate(-6 97 88)',
      path('M36 75C10 63 15 23 50 20Q73 16 96 21C145 12 176 29 174 55Q174 70 160 77L157 131Q156 150 137 151L55 149Q35 148 36 131Z',crust)+
      path('M46 69C21 58 32 31 55 31Q76 27 96 33C127 24 165 33 162 54Q162 64 150 69L146 126Q146 139 135 139L59 137Q47 137 47 125Z',bread,3.4,'#c96524')+
      line('M37 48Q39 39 55 37M62 37L65 37','#fff',4.5)+
      path('M75 50C57 50 63 62 74 63L93 65V71Q99 81 104 70V63C126 63 138 50 112 46Z','#ffbc27',0)+
      path('M71 39L110 30L122 42V51L83 60L71 49Z','#ffba18',3.6,'#a44921')+
      path('M71 39L110 30L122 42L83 51Z','#fff256',2.3,'#c87820')+line('M79 40L108 34','white',3)+
      dot(59,67,3,'#e69742')+dot(67,58,2,'#e69742')+dot(141,116,2.4,'#dd8949')+
      oval(63,103,10,6,blush)+oval(133,103,10,6,blush)+eye(75,89)+eye(121,89)+smile(98,104)+
      line('M66 73Q70 69 75 71M119 71Q125 69 129 73',ink,3))+
    sparkle(17,21,8)+sparkle(175,148,9)
}

function pea(paint:Paint){
  const bean=paint('#efff8e','#a0ed36','#31b856')
  const pod=paint('#adff79','#2bdf83','#06888a')
  const sprout=path('M0 1Q-27 5 -23 -16Q-7 -19 0 -5Q9 -19 20 -13Q17 5 0 1Z',pod,4)
  return line('M168 113C178 83 200 43 171 38C156 35 156 55 167 51',ink,9)+
    line('M168 113C178 83 200 43 171 38C156 35 156 55 167 51','#47ec8e',3.7)+
    path('M7 88Q76 125 193 82Q160 196 84 164Q25 157 7 88Z','#057563')+
    at(40,69,-28,.64,sprout)+at(155,68,27,.64,sprout)+
    dot(49,99,36,bean,5)+dot(151,99,36,bean,5)+
    group('rotate(10 49 99)',
      line('M22 91Q25 79 37 75','#fcffb2',4)+
      oval(25,103,6,4,blush)+eye(35,90,.66)+eye(58,91,.65)+oval(51,103,4.3,5.3,ink))+
    group('rotate(-13 151 99)',
      line('M160 73Q169 77 173 83','#fbffae',4)+
      line('M135 95Q141 83 148 95M158 95Q166 83 172 95',ink,4.3)+
      smile(153,101,.65)+oval(175,100,6,4,blush))+
    at(101,37,4,1,sprout)+dot(99,76,41,bean,5.4)+
    line('M70 61Q74 51 86 48','white',5)+dot(94,46,2.8)+
    eye(82,73,.86)+eye(117,73,.86)+oval(70,86,8,5,blush)+oval(128,86,8,5,blush)+smile(100,87,.88)+
    path('M7 88C53 145 151 144 193 82C187 142 143 178 99 178C54 178 13 146 7 88Z',pod)+
    line('M28 119C69 152 143 148 174 117','#a3ff79',6)+
    line('M71 154Q101 169 134 153','#007e86',3.5)+
    at(77,122,14,1,oval(0,0,10,8,bean,4))+at(122,122,-12,1,oval(0,0,10,8,bean,4))+
    sparkle(35,42,7)+sparkle(174,162,9)
}

function jelly(paint:Paint){
  const bell=paint('#e7ffff','#50e7ff','#3874f5')
  const skirt=paint('#ffb1fa','#ca77ff','#6636c2')
  const strand=paint('#a8fcff','#69a7f9','#8357e5')
  const tentacle=(d:string,color:string)=>line(d,ink,21)+line(d,color,12)
  const left=tentacle('M45 112C57 143 15 140 35 163',strand)+tentacle('M69 114C87 142 50 155 72 176',skirt)
  const pearl=dot(0,0,8,'#86f7ff',2.8)+dot(-2,-3,2.7)
  return mirror(100,left)+tentacle('M97 117C123 147 83 151 103 182',strand)+
    path('M23 112C17 141 49 152 61 135Q78 154 100 136Q121 154 138 135C154 153 183 139 177 112Z',skirt)+
    path('M22 104C22 54 54 22 100 22C146 22 178 54 178 104C179 127 156 138 141 119C129 138 110 134 100 120C88 135 68 137 58 119C43 139 20 126 22 104Z',bell)+
    line('M39 74Q45 51 72 42','#edffff',9)+dot(86,39,4.4)+
    dot(44,101,5,'#89f8ff')+dot(56,111,3,'#99fbff')+dot(156,103,5,'#89f8ff')+
    oval(57,99,12,6,'#ef8fdc')+oval(143,99,12,6,'#ef8fdc')+
    eye(74,84,1.12)+eye(126,84,1.12)+line('M89 99Q100 113 111 99',ink,4.7)+
    at(145,42,26,.9,path('M0 0Q-28 -31 -30 -4Q-32 20 0 5Q31 22 30 -4Q28 -30 0 0Z','#ff6db1',5)+
      line('M-20 -8L-14 -5M12 1L17 1','#ffc7ea',4)+dot(0,1,9,'#ffd624',4))+
    at(27,36,0,.9,pearl)+at(50,16,0,.56,pearl)+at(182,61,0,.64,pearl)+sparkle(183,20,6)
}

function panda(paint:Paint){
  const fur=paint('#ffcb62','#ff7a33','#bf312f')
  const paw=paint('#975051','#582c46','#351c38')
  const tail='M99 159C162 185 186 140 160 107'
  const ear=path('M28 61C15 49 11 14 23 13Q41 10 63 36Z',cream)+
    path('M30 52Q19 22 26 22Q44 22 54 40Z',paw,0)
  return line(tail,ink,52)+line(tail,'#f8792c',41)+
    `<path d="${tail}" fill="none" stroke="#883034" stroke-width="42" stroke-dasharray="15 21" stroke-linecap="butt"/>`+
    line('M164 96Q174 102 175 112','#ffce70',4.2)+
    oval(81,138,50,44,paw,5.4)+oval(82,140,31,37,fur)+
    path('M60 141Q81 133 103 141L88 121H72Z',cream,0)+
    at(39,165,26,1,oval(0,0,21,25,paw,5)+oval(-1,5,9,7,'#f88884')+dot(-8,-6,3,blush)+dot(2,-8,3,blush))+
    at(118,165,-22,1,oval(0,0,21,25,paw,5)+oval(1,5,9,7,'#f88884')+dot(8,-6,3,blush)+dot(-2,-8,3,blush))+
    at(56,132,-47,1,oval(0,0,14,24,paw,4.6))+
    group('rotate(-7 79 83)',mirror(79,ear)+
      path('M16 81C17 44 38 27 73 27Q77 16 89 15L86 25Q116 23 133 50Q140 62 142 81L148 93L140 92C135 114 108 126 79 126C51 126 26 114 18 92L10 93Z',fur)+
      mirror(79,path('M22 81Q33 96 51 88Q65 84 79 100V121Q30 120 22 81',cream,0)+
        path('M32 78C35 65 65 57 65 83Q60 106 40 111Q45 101 36 96Q30 91 32 78',paw,0)+
        line('M40 59Q45 51 55 53',cream,8))+
      oval(79,100,25,17,cream)+oval(32,95,8,5,blush)+oval(126,95,8,5,blush)+
      eye(51,80,.91)+eye(107,80,.91)+
      path('M70 89Q79 84 88 89Q79 105 70 89',ink,2)+
      line('M79 94V99M67 100Q71 108 79 99Q86 108 91 100',ink,3.6))+
    at(125,125,29,1,oval(0,0,15,23,paw,4.4)+oval(0,0,7,6,'#ffa797')+
      dot(-6,-9,2.7,blush)+dot(2,-11,2.7,blush))+
    sparkle(168,66,9)
}

function axolotl(paint:Paint){
  const pink=paint('#fff1de','#ffbad9','#f67fb1')
  const coral=paint('#ff9fb0','#ff4c8d','#c32c70')
  const frill=path('M53 56C42 19 15 12 14 32Q13 46 34 58C-2 40 -2 79 31 78C1 82 12 116 42 92L57 79Z',coral,4.8)+
    line('M44 55L26 35M35 70L15 64M37 82L23 92','#ffb69f',4)
  return path('M99 164C126 150 155 157 162 135Q165 122 180 117C199 133 190 163 171 173Q143 189 109 181Z',coral)+
    path('M81 107Q98 94 123 107C133 124 123 167 159 155Q173 150 180 137C187 163 152 193 107 179C70 181 52 161 81 107Z',pink,5)+
    oval(101,144,23,25,'#fff4e3')+
    path('M80 158Q55 155 58 176C59 191 82 187 91 174M112 173Q118 193 137 185Q148 173 126 162',pink,4.6)+
    path('M72 112C38 106 44 138 63 140L83 132M119 120Q140 103 153 114Q166 130 127 141',pink,5)+
    group('rotate(4 100 85)',mirror(100,frill)+
      path('M37 79C36 39 70 27 100 27C130 27 164 39 163 79C165 112 133 128 100 128C67 128 35 112 37 79Z',pink)+
      line('M56 55Q61 46 79 42','#fff',6)+dot(90,41,3)+
      oval(58,95,12,6,'#ff679a')+oval(142,95,12,6,'#ff679a')+
      eye(70,78,1.06)+eye(130,78,1.06)+
      dot(96,85,1.9,'#ad426b')+dot(104,85,1.9,'#ad426b')+
      line('M80 95Q99 115 120 95',ink,4.4)+
      line('M51 94L53 91M57 96L59 93M139 94L141 91M145 96L147 93','#ffd7dd',2.5))+
    sparkle(28,142,9)+sparkle(42,157,5)
}

function comet(paint:Paint){
  const gold=paint('#fffda8','#ffdc27','#ff871f')
  const wing=paint('white','#f2ffff','#90dfff')
  const plume=path('M61 103Q38 85 20 60C5 40 -4 83 21 104C5 95 8 125 36 130C26 135 42 151 63 134Z',wing,4.8)+
    line('M20 76Q27 92 39 96M22 108Q31 116 42 117','#8bd5ff',4.6)
  return mirror(100,plume)+
    group('rotate(12 104 31)',oval(104,31,52,14,'none',13)+oval(104,31,52,14,'none',6,'#fff156'))+
    group('rotate(-8 100 114)',
      path('M83 62Q100 18 117 62L129 85L164 92Q188 96 171 116L146 140L150 168Q154 195 127 183L100 169L73 183Q46 195 50 168L54 140L29 116Q12 96 36 92L71 85Z',gold)+
      line('M85 78Q94 54 100 54M42 102L54 100','#fffbd3',6)+
      line('M58 164L58 170Q58 181 72 172M119 169L132 176Q143 181 142 169','#ffbb26',5)+
      eye(74,114)+line('M114 115Q127 99 139 115',ink,6)+
      oval(58,132,11,5.8,'#ff9166')+oval(142,132,11,5.8,'#ff9166')+smile(100,130,1.1)+
      dot(59,158,3)+dot(143,151,3))+
    sparkle(36,24,9)+sparkle(171,56,6,'#ffe457')+sparkle(172,161,10,'#5af6ff')+sparkle(18,150,6,'#ffa4e5')
}

function dino(paint:Paint){
  const mint=paint('#c3ff83','#47e498','#0baf88')
  const berry=paint('#ff8591','#ff335d','#b61552')
  const spike=path('M0 19C-36 9 -17 -20 0 -24C18 -20 36 9 0 19Z',berry,5)+
    line('M-8 -11L-7 -8M3 -16L4 -13M9 -6L9 -3','#ffdd87',3.8)+
    path('M-18 14L-9 5L-3 12L7 5L10 13L20 9L16 23L-12 26Z','#8fe950',3.7)
  return at(86,30,3,1,spike)+at(124,45,41,1,spike)+at(143,84,68,.94,spike)+
    at(145,121,38,.68,spike)+at(166,136,7,.52,spike)+
    path('M66 104C42 153 62 183 114 178C165 184 194 151 190 126C174 141 153 148 138 120L124 87Z',mint)+
    oval(92,143,28,31,'#fff5a4')+
    path('M72 117Q45 109 43 133Q44 143 53 140L67 133M112 119Q91 121 94 138Q100 146 108 139L122 132',mint,4.4)+
    path('M68 158Q47 156 45 174Q44 184 75 183Q88 182 85 168M120 155Q94 155 95 177Q94 189 128 186Q147 186 142 165',mint,5.2)+
    line('M54 177L57 173M66 178L69 174M106 179L109 174M119 179L122 175',cream,4.4)+
    dot(143,151,5,'#019979')+dot(158,155,3,'#019979')+
    path('M16 84C8 72 22 57 39 58Q40 28 88 27C129 27 149 54 139 93C134 119 105 125 61 119C22 115 7 106 16 84Z',mint)+
    line('M54 52Q60 39 84 39','#eaffb5',6)+
    path('M14 92Q59 104 95 89Q95 117 51 115Q20 113 14 92Z',ink,2.8)+
    path('M42 110Q55 98 74 110Q57 116 42 110Z','#ff8098',0)+
    path('M69 98L81 95Q78 116 69 98',cream,0)+
    dot(27,78,3,ink)+dot(42,76,3,ink)+
    eye(59,68,.8)+eye(106,66,1.08)+oval(113,92,11,6,blush)+
    line('M109 90L107 94M116 90L114 94','#ffe2bd',2.5)+
    sparkle(22,39,8)+sparkle(169,59,6)
}
