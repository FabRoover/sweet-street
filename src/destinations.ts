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
export const destinations:{title:string;places:Destination[]}[]=[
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
  const picks=destinations.flatMap(group=>group.places)
  const filter=document.getElementById('regionFilter') as HTMLSelectElement
  for(const region of regions)filter.add(new Option(region,region))

  function render(){
    const region=filter.value
    const groups=region
      ? [{title:region,places:picks.filter(place=>place.region===region)}]
      : destinations
    list.replaceChildren()
    for(const {title,places} of groups){
      const group=document.createElement('section')
      const heading=document.createElement('h3')
      heading.textContent=region?places.length+' places in '+(region==='Americas'?'the ':'')+region:title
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
