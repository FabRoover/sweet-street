// Natural Earth 5.1.1 Admin 0 countries (1:10m, ISO_A2_EH).
// Public domain, https://www.naturalearthdata.com/about/terms-of-use/
// Polygons sorted smallest bounds first. Rings store delta pairs in thousandths
// of a degree. Simplify each polygon with topology preservation and
// tolerance clamp(sqrt(area in deg²)/10, .006°, .016°).
type Border=[code:string,west:number,south:number,east:number,north:number,...rings:number[][]]

// Load the same bundled asset for every map. No coordinates leave the device.
export async function countryAt(lon:number,lat:number):Promise<string>{
  if(!Number.isFinite(lon)||!Number.isFinite(lat)||Math.abs(lon)>180||Math.abs(lat)>90)return ''
  const x=lon*1000,y=lat*1000
  const data=await import('./countries.json').catch(()=>null)
  if(!data)return ''
  // Coastal streets can fall just outside a simplified outline. Use nearest
  // land up to ~2 km away only when no polygon contains the point.
  const scale=Math.cos(lat*Math.PI/180),margin=18
  let nearest='',distance=margin**2
  for(const polygon of data.default as unknown as Border[]){
    const [code,west,south,east,north]=polygon
    if(x<west-margin/scale||x>east+margin/scale||y<south-margin||y>north+margin)continue
    const [,,,,,...rings]=polygon
    let inside=false
    for(const ring of rings){
      let a=ring[0],b=ring[1]
      for(let i=2;i<=ring.length;i+=2){
        const u=i===ring.length?ring[0]:a+ring[i]
        const v=i===ring.length?ring[1]:b+ring[i+1]
        // Crossing an inner ring cancels the containing ring.
        if((b>y)!==(v>y)&&x<a+(u-a)*(y-b)/(v-b))inside=!inside
        const dx=(u-a)*scale,dy=v-b,px=(x-a)*scale,py=y-b
        const t=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy||1)))
        const d=(px-t*dx)**2+(py-t*dy)**2
        if(d<distance){distance=d;nearest=code}
        a=u;b=v
      }
    }
    if(inside)return code
  }
  return nearest
}
