import type {Place} from '../shared/types'

// Camera target in local metres and the width of the landscape thumbnail.
// This framing is only for the cards and setup, never the playable course.
export type DestinationFrame=[x:number,y:number,width:number]
type Destination={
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
    {id:'rome',frame:[10,-23,318],city:'Rome',landmark:'Colosseum',point:[41.8902,12.4922]},
    {id:'barcelona',frame:[-24,-67,395],city:'Barcelona',landmark:'Sagrada Família',point:[41.403420,2.174160]},
    {id:'istanbul',frame:[-8,-113,270],city:'Istanbul',landmark:'Hagia Sophia',point:[41.007792,28.980021]}
  ]},
  {title:'Cut through the gardens',places:[
    {id:'paris',frame:[-69,-114,555],city:'Paris',landmark:'Eiffel Tower',point:[48.8584,2.2945]},
    {id:'agra',frame:[-7,-14,243],city:'Agra',landmark:'Taj Mahal',point:[27.175,78.042]},
    {id:'newYork',frame:[-15,6,185],city:'New York',landmark:'Washington Square',point:[40.731234,-73.997104]}
  ]},
  {title:'Dash by the water',places:[
    {id:'operaHouse',frame:[74,-183,283],city:'Sydney',landmark:'Opera House',point:[-33.858597,151.214435]},
    {id:'amsterdam',frame:[-13,-23,245],city:'Amsterdam',landmark:'Canal Ring',point:[52.3745,4.8839]},
    {id:'venice',frame:[46,-13,282],city:'Venice',landmark:'St Mark’s Square',point:[45.434200,12.339252]}
  ]},
  {title:'Weave through the streets',places:[
    {id:'london',frame:[-3,-37,182],city:'London',landmark:'Covent Garden'},
    {id:'dubrovnik',frame:[62,7,271],city:'Dubrovnik',landmark:'Old Town',point:[42.641,18.109]},
    {id:'garnier',frame:[9,-77,251],city:'Paris',landmark:'Palais Garnier',point:[48.871233,2.331560]}
  ]}
]

export const quickPicks={london:'demo',paris:'quickParis',rome:'quickRome'}

export function mountDestinations(open:(place:Place|undefined,frame:DestinationFrame)=>void){
  const rail=document.getElementById('homeRail')!
  const list=document.getElementById('destinations')!
  function card({city,landmark,id,point,frame}:Destination,quick?:string){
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
    button.onclick=()=>open(point?{label:landmark+', '+city,lat:point[0],lon:point[1]}:undefined,frame)
    return button
  }
  for(const {title,places} of destinations){
    const group=document.createElement('section')
    const heading=document.createElement('h3')
    heading.textContent=title
    const grid=document.createElement('div')
    grid.className='cityPicks'
    for(const place of places)grid.append(card(place))
    group.append(heading,grid)
    list.append(group)
  }
  const picks=destinations.flatMap(group=>group.places)
  for(const [id,quick] of Object.entries(quickPicks)){
    rail.append(card(picks.find(place=>place.id===id)!,quick))
  }
}
