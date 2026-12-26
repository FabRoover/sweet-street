// Send just the game address and temporary room code. Never forward the
// player's address search, map name, nickname or other URL parameters.
export function roomInvite(origin:string,path:string,code:string){
  const link=new URL(path,origin)
  link.search='';link.hash=''
  link.searchParams.set('join',code)
  const text='Play Sweet Street with me! Open the link to join room '+code+'.'
  return {url:link.href,text,whatsapp:'https://wa.me/?text='+encodeURIComponent(text+'\n'+link.href)}
}
export function invitedRoom(url:URL){
  // Continue to accept QR codes and messages from earlier versions.
  const code=url.searchParams.get('join')??new URLSearchParams(url.hash.slice(1)).get('join')
  if(code===null)return
  return /^[a-z2-9]{6}$/i.test(code)?code.toUpperCase():''
}
