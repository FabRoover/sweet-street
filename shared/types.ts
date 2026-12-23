export type Point = { x: number; y: number }
export type Street = { a: number; b: number; name?: string; kind?: 'road' | 'path' | 'shortcut' }
export type Town = {
  nodes: Point[]; edges: Street[]
  parks: Point[][]; water: Point[][]; buildings: Point[][]
  radius: number  // approximate half-width in metres
  attribution: string
}
export type Place = { label:string; lat:number; lon:number }

