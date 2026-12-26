import type {Place} from '../shared/types'

// Camera target in local metres and the width of the landscape thumbnail.
// This framing is only for the cards and setup, never the playable course.
export type DestinationFrame=[x:number,y:number,width:number]
export const regions=['Africa','Americas','Asia','Europe','Oceania'] as const
export type Destination={
  country:string
  region:typeof regions[number]
  frame:DestinationFrame
  id:string
  city:string
  landmark:string
  point?:[lat:number,lon:number]
}

// Each pin selects the playable streets, so keep the game-view thumbnail
// in public/places in sync when moving it. London is bundled for offline use.
type Collection={title:string;places:Destination[];recent?:boolean}
export const destinations:Collection[]=[
  {title:'Race through history',recent:true,places:[
    {id:'budapest',country:'Hungary',frame:[-81,-35,414],city:'Budapest',landmark:'Parliament',point:[47.5072,19.046531],region:'Europe'},
    {id:'cairo',country:'Egypt',frame:[-12,-21,204],city:'Cairo',landmark:'The Citadel',point:[30.0288,31.2599],region:'Africa'},
    {id:'seoul',country:'South Korea',frame:[-84,-92,322],city:'Seoul',landmark:'Gyeongbokgung',point:[37.578708,126.97768],region:'Asia'},
    {id:'guanajuato',country:'Mexico',frame:[-63,-83,311],city:'Guanajuato',landmark:'Historic Centre',point:[21.015,-101.2525],region:'Americas'},
    {id:'washington',country:'USA',frame:[-20,-44,297],city:'Washington',landmark:'US Capitol',point:[38.8899,-77.009],region:'Americas'},
    {id:'florence',country:'Italy',frame:[35,-53,315],city:'Florence',landmark:'Duomo',point:[43.773,11.256],region:'Europe'}
  ]},
  {title:'Take the scenic route',recent:true,places:[
    {id:'marrakesh',country:'Morocco',frame:[-39,-37,335],city:'Marrakesh',landmark:'Koutoubia',point:[31.6237,-7.993],region:'Africa'},
    {id:'rotorua',country:'New Zealand',frame:[35,-50,331],city:'Rotorua',landmark:'Government Gardens',point:[-38.1355,176.257],region:'Oceania'},
    {id:'curitiba',country:'Brazil',frame:[-14,80,263],city:'Curitiba',landmark:'Jardim Botânico',point:[-25.442304,-49.2388],region:'Americas'},
    {id:'kyoto',country:'Japan',frame:[-12,12,234],city:'Kyoto',landmark:'Yasaka Shrine',point:[35.0038,135.7784],region:'Asia'},
    {id:'goree',country:'Senegal',frame:[8,-42,432],city:'Dakar',landmark:'Gorée Island',point:[14.667,-17.3988],region:'Africa'},
    {id:'brisbane',country:'Australia',frame:[87,-25,274],city:'Brisbane',landmark:'South Bank',point:[-27.478071,153.022],region:'Oceania'}
  ]},
  {title:'Loop the landmarks',places:[
    {id:'seattle',country:'USA',frame:[-45,-89,306],city:'Seattle',landmark:'Space Needle',point:[47.6205,-122.3493],region:'Americas'},
    {id:'angkor',country:'Cambodia',frame:[-6,-16,311],city:'Siem Reap',landmark:'Angkor Wat',point:[13.4125,103.867],region:'Asia'},
    {id:'rome',country:'Italy',frame:[10,-23,318],city:'Rome',landmark:'Colosseum',point:[41.8902,12.4922],region:'Europe'},
    {id:'paris',country:'France',frame:[-69,-114,555],city:'Paris',landmark:'Eiffel Tower',point:[48.8584,2.2945],region:'Europe'},
    {id:'barcelona',country:'Spain',frame:[-24,-67,395],city:'Barcelona',landmark:'Sagrada Família',point:[41.403420,2.174160],region:'Europe'},
    {id:'istanbul',country:'Türkiye',frame:[-8,-113,270],city:'Istanbul',landmark:'Hagia Sophia',point:[41.007792,28.980021],region:'Europe'}
  ]},
  {title:'Dash by the water',places:[
    {id:'brunei',country:'Brunei',frame:[33,58,337],city:'Brunei',landmark:'Water Village',point:[4.88289,114.933677],region:'Asia'},
    {id:'saintLouis',country:'Senegal',frame:[5,25,440],city:'Saint-Louis',landmark:'Guet Ndar',point:[16.020475,-16.508692],region:'Africa'},
    {id:'wellington',country:'New Zealand',frame:[-14,39,319],city:'Wellington',landmark:'Waterfront',point:[-41.2888,174.779],region:'Oceania'},
    {id:'operaHouse',country:'Australia',frame:[74,-183,283],city:'Sydney',landmark:'Opera House',point:[-33.858597,151.214435],region:'Oceania'},
    {id:'amsterdam',country:'Netherlands',frame:[-13,-23,245],city:'Amsterdam',landmark:'Canal Ring',point:[52.3745,4.8839],region:'Europe'},
    {id:'venice',country:'Italy',frame:[46,-13,282],city:'Venice',landmark:'St Mark’s Square',point:[45.434200,12.339252],region:'Europe'}
  ]},
  {title:'Follow the canals',recent:true,places:[
    {id:'strasbourg',country:'France',frame:[-59,70,298],city:'Strasbourg',landmark:'Petite France',point:[48.581229,7.741251],region:'Europe'},
    {id:'losAngeles',country:'USA',frame:[20,-7,293],city:'Los Angeles',landmark:'Venice Canals',point:[33.983,-118.468],region:'Americas'},
    {id:'hoiAn',country:'Vietnam',frame:[-28,60,234],city:'Hội An',landmark:'Ancient Town',point:[15.8771,108.3268],region:'Asia'}
  ]},
  {title:'Tour the harbours',recent:true,places:[
    {id:'perth',country:'Australia',frame:[2,74,297],city:'Perth',landmark:'Elizabeth Quay',point:[-31.958086,115.856],region:'Oceania'},
    {id:'victoria',country:'Canada',frame:[38,-30,280],city:'Victoria',landmark:'Inner Harbour',point:[48.4232,-123.3695],region:'Americas'},
    {id:'auckland',country:'New Zealand',frame:[-60,-52,292],city:'Auckland',landmark:'Viaduct Harbour',point:[-36.8437,174.761893],region:'Oceania'}
  ]},
  {title:'Cut through the gardens',places:[
    {id:'singapore',country:'Singapore',frame:[-14,-56,255],city:'Singapore',landmark:'Gardens by the Bay',point:[1.2816,103.8639],region:'Asia'},
    {id:'quito',country:'Ecuador',frame:[7,101,267],city:'Quito',landmark:'La Alameda',point:[-0.21304,-78.502],region:'Americas'},
    {id:'capeTown',country:'South Africa',frame:[-46,-5,259],city:'Cape Town',landmark:'Company’s Garden',point:[-33.928,18.4167],region:'Africa'},
    {id:'agra',country:'India',frame:[-7,-14,243],city:'Agra',landmark:'Taj Mahal',point:[27.175,78.042],region:'Asia'},
    {id:'christchurch',country:'New Zealand',frame:[-39,7,358],city:'Christchurch',landmark:'Botanic Gardens',point:[-43.53048,172.6222],region:'Oceania'},
    {id:'newYork',country:'USA',frame:[-15,6,185],city:'New York',landmark:'Washington Square',point:[40.731234,-73.997104],region:'Americas'}
  ]},
  {title:'Weave through the streets',places:[
    {id:'zanzibar',country:'Tanzania',frame:[-3,-53,270],city:'Zanzibar',landmark:'Stone Town',point:[-6.162,39.189],region:'Africa'},
    {id:'panama',country:'Panama',frame:[-42,-7,292],city:'Panama City',landmark:'Casco Viejo',point:[8.952,-79.535],region:'Americas'},
    {id:'bangkok',country:'Thailand',frame:[10,-22,258],city:'Bangkok',landmark:'Wat Pho',point:[13.7465,100.493],region:'Asia'},
    {id:'dubrovnik',country:'Croatia',frame:[62,7,271],city:'Dubrovnik',landmark:'Old Town',point:[42.641,18.109],region:'Europe'},
    {id:'london',country:'United Kingdom',frame:[-3,-37,182],city:'London',landmark:'Covent Garden',region:'Europe'},
    {id:'newOrleans',country:'USA',frame:[18,10,214],city:'New Orleans',landmark:'Jackson Square',point:[29.9575,-90.063],region:'Americas'}
  ]},
  {title:'Race inside the walls',recent:true,places:[
    {id:'khiva',country:'Uzbekistan',frame:[23,2,248],city:'Khiva',landmark:'Itchan Kala',point:[41.3782,60.3592],region:'Asia'},
    {id:'carcassonne',country:'France',frame:[-15,-56,297],city:'Carcassonne',landmark:'La Cité',point:[43.2063,2.3633],region:'Europe'},
    {id:'cartagena',country:'Colombia',frame:[-5,67,251],city:'Cartagena',landmark:'Walled City',point:[10.4231,-75.5507],region:'Americas'}
  ]},
  {title:'Explore old towns',recent:true,places:[
    {id:'galle',country:'Sri Lanka',frame:[33,50,281],city:'Galle',landmark:'Galle Fort',point:[6.0277,80.2172],region:'Asia'},
    {id:'djerba',country:'Tunisia',frame:[100,-105,254],city:'Djerba',landmark:'Houmt Souk',point:[33.876,10.8588],region:'Africa'},
    {id:'patan',country:'Nepal',frame:[4,13,212],city:'Patan',landmark:'Durbar Square',point:[27.673614,85.325],region:'Asia'}
  ]},
  {title:'Run rings around town',recent:true,places:[
    {id:'bath',country:'United Kingdom',frame:[-23,68,342],city:'Bath',landmark:'Royal Crescent',point:[51.387814,-2.367596],region:'Europe'},
    {id:'astana',country:'Kazakhstan',frame:[-7,28,273],city:'Astana',landmark:'Baiterek',point:[51.128596,71.4304],region:'Asia'},
    {id:'lucca',country:'Italy',frame:[-38,23,198],city:'Lucca',landmark:'Piazza Anfiteatro',point:[43.8456,10.5067],region:'Europe'}
  ]},
  {title:'Loop around the ponds',recent:true,places:[
    {id:'nairobi',country:'Kenya',frame:[-57,17,316],city:'Nairobi',landmark:'Uhuru Park',point:[-1.2899,36.8175],region:'Africa'},
    {id:'boston',country:'USA',frame:[-3,9,298],city:'Boston',landmark:'Public Garden',point:[42.354539,-71.069971],region:'Americas'},
    {id:'kanazawa',country:'Japan',frame:[-53,-54,313],city:'Kanazawa',landmark:'Kenroku-en',point:[36.5622,136.6626],region:'Asia'}
  ]},
  {title:'Race through the plazas',places:[
    {id:'samarkand',country:'Uzbekistan',frame:[-15,-62,272],city:'Samarkand',landmark:'Registan',point:[39.654486,66.9758],region:'Asia'},
    {id:'abuDhabi',country:'UAE',frame:[-19,-21,420],city:'Abu Dhabi',landmark:'Grand Mosque',point:[24.413114,54.475],region:'Asia'},
    {id:'recife',country:'Brazil',frame:[15,-28,269],city:'Recife',landmark:'Marco Zero',point:[-8.0632,-34.8713],region:'Americas'}
  ]},
  {title:'Sprint past the domes',places:[
    {id:'delhi',country:'India',frame:[-9,-23,176],city:'Delhi',landmark:'Humayun’s Tomb',point:[28.5933,77.2507],region:'Asia'},
    {id:'melbourne',country:'Australia',frame:[-25,-19,303],city:'Melbourne',landmark:'Carlton Gardens',point:[-37.8047,144.9717],region:'Oceania'},
    {id:'garnier',country:'France',frame:[9,-77,251],city:'Paris',landmark:'Palais Garnier',point:[48.871233,2.331560],region:'Europe'}
  ]},
  {title:'Cut across the squares',recent:true,places:[
    {id:'krakow',country:'Poland',frame:[0,-18,263],city:'Kraków',landmark:'Market Square',point:[50.0617,19.9373],region:'Europe'},
    {id:'cusco',country:'Peru',frame:[32,23,291],city:'Cusco',landmark:'Plaza de Armas',point:[-13.5165,-71.979147],region:'Americas'},
    {id:'austin',country:'USA',frame:[-19,-56,276],city:'Austin',landmark:'Texas Capitol',point:[30.2744,-97.7404],region:'Americas'}
  ]},
  {title:'Zigzag through the parks',recent:true,places:[
    {id:'taichung',country:'Taiwan',frame:[-7,50,267],city:'Taichung',landmark:'Taichung Park',point:[24.1445,120.684],region:'Asia'},
    {id:'copenhagen',country:'Denmark',frame:[11,2,297],city:'Copenhagen',landmark:'Tivoli Gardens',point:[55.6735,12.5681],region:'Europe'},
    {id:'atlanta',country:'USA',frame:[35,12,322],city:'Atlanta',landmark:'Olympic Park',point:[33.7604,-84.3931],region:'Americas'}
  ]},
  {title:'Climb the hills',places:[
    {id:'santiago',country:'Chile',frame:[4,-22,316],city:'Santiago',landmark:'Santa Lucía Hill',point:[-33.4401,-70.6439],region:'Americas'},
    {id:'algiers',country:'Algeria',frame:[-20,-10,223],city:'Algiers',landmark:'Casbah',point:[36.7859,3.0602],region:'Africa'},
    {id:'quebec',country:'Canada',frame:[-24,-73,278],city:'Québec',landmark:'Old Québec',point:[46.811461,-71.205],region:'Americas'}
  ]},
  {title:'Circle the lakes and moats',places:[
    {id:'sanFrancisco',country:'USA',frame:[-17,-14,267],city:'San Francisco',landmark:'Palace of Fine Arts',point:[37.8029,-122.4484],region:'Americas'},
    {id:'osaka',country:'Japan',frame:[-19,-1,407],city:'Osaka',landmark:'Castle Park',point:[34.6873,135.5262],region:'Asia'},
    {id:'buenosAires',country:'Argentina',frame:[-4,-19,241],city:'Buenos Aires',landmark:'Japanese Garden',point:[-34.575,-58.409],region:'Americas'}
  ]}
]

export const quickPicks={london:'demo',brunei:'quickBrunei',seattle:'quickSeattle'}

const picks=destinations.flatMap(group=>group.places)

export function collectionsFor(filter:string):Collection[]{
  if(!filter)return destinations
  if(filter==='new')return destinations.filter(group=>group.recent)
  const places=picks.filter(place=>place.region===filter)
  return [{title:places.length+' places in '+(filter==='Americas'?'the ':'')+filter,places}]
}

export function mountDestinations(open:(place:Place|undefined,destination:Destination)=>void){
  const rail=document.getElementById('homeRail')!
  const list=document.getElementById('destinations')!
  function card(destination:Destination,quick?:string){
    const {city,landmark,id,point}=destination
    const button=document.createElement('button')
    button.id=quick??id
    button.setAttribute('aria-label',city+', '+landmark)
    const image=document.createElement('img')
    image.alt=''
    if(!quick)image.loading='lazy'
    image.src='./places/'+id+'.webp'
    button.append(image,city)
    if(!quick){
      const name=document.createElement('small')
      name.textContent=landmark
      button.append(name)
    }
    button.onclick=()=>open(point?{label:landmark+', '+city,lat:point[0],lon:point[1]}:undefined,destination)
    return button
  }
  const filter=document.getElementById('regionFilter') as HTMLSelectElement
  filter.add(new Option('New maps','new'))
  for(const region of regions)filter.add(new Option(region,region))

  function render(){
    list.replaceChildren()
    for(const {title,places,recent} of collectionsFor(filter.value)){
      const group=document.createElement('section')
      const heading=document.createElement('h3')
      heading.textContent=title
      if(recent&&!filter.value){
        const badge=document.createElement('span')
        badge.textContent='New'
        heading.prepend(badge)
      }
      const grid=document.createElement('div')
      grid.className='cityPicks'
      for(const place of places)grid.append(card(place))
      group.append(heading,grid)
      list.append(group)
    }
    document.getElementById('alternatives')!.scrollTop=0
  }
  filter.onchange=render
  render()
  for(const [id,quick] of Object.entries(quickPicks)){
    rail.append(card(picks.find(place=>place.id===id)!,quick))
  }
}
