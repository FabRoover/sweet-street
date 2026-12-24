export type Point = { x: number; y: number }
export type Street = {
  a: number; b: number; name?: string; kind?: 'road' | 'path'; width?:number
  bridge?:boolean; surface?:'paved'|'unpaved'|'steps'|'crossing'
}
export type ContextLine = {a:Point;b:Point;width:number;name?:string;kind?:string}
export type BuildingInfo = {
  height?:number;base?:number;holes?:Point[][];colour?:number
  name?:string;kind?:string;material?:string;levels?:number
  roofShape?:string;roofColour?:number;roofMaterial?:string;roofRise?:number
  // Image-derived estimates are separate from mapped colours and heights.
  imageColour?:number
  survey?:{height:number;rise?:number;form?:'gabled'|'hipped';cross?:boolean;steps?:[number,number,number,number,number][]}
  group?:number // index of the main part of a multipart building
  landmark?:number // index in Town.landmarks
}
export type Landmark = Point & {
  name:string;kind:string
  building?:number // main part in Town.buildings
  footprint?:Point[] // complete mapped outline, when available
}
export type Scenery = {
  sources: ('sentinel'|'canopy'|'ign'|'ea'|'usgs'|'dem'|'bdtopo'|'overture')[]
  // Ground elevations in metres relative to the pin, row-major from NW to SE.
  terrain?: {size:number;heights:number[]}
  date: string
  // Open land, then denser vegetation. First ring is exterior, rest are holes.
  lawns: Point[][][]
  groves: Point[][][]
  trees: (Point & {height:number})[]
}
export type Town = {
  scenery?: Scenery
  via?:Place['via']
  // Centre in fractional z14 Mercator tiles and local metres per tile.
  grid?: Point & {width:number}
  nodes: Point[]; edges: Street[]
  parks: Point[][]; water: Point[][]; buildings: Point[][]
  buildingInfo?: BuildingInfo[]
  plazas?: Point[][]
  context?: ContextLine[]
  landmarks?: Landmark[]
  radius: number  // approximate half-width in metres
  attribution: string
}
export type Place = {
  label:string; lat:number; lon:number; approximate?:boolean
  via?:'geoapify'|'opencage'|'opengeocoder'
}
