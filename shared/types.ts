export type Point = { x: number; y: number }
export type Street = { a: number; b: number; name?: string; kind?: 'road' | 'path'; width?:number }
export type ContextLine = {a:Point;b:Point;width:number;name?:string;kind?:string}
export type BuildingInfo = {height?:number;base?:number;holes?:Point[][];name?:string;colour?:number}
export type Landmark = Point & {name:string;kind:string}
export type Town = {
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
export type Place = { label:string; lat:number; lon:number }

