// Give the phone Back button one in-game step at a time without leaving
// stale races, room codes or duplicate home screens in browser history.
export function closeDialog(box:HTMLDialogElement){
  if(box.requestClose)box.requestClose()
  else if(box.dispatchEvent(new Event('cancel',{cancelable:true})))box.close()
}

export function installBack(back:()=>void){
  const topDialog=()=>document.activeElement?.closest<HTMLDialogElement>('dialog[open]')??
    Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]')).at(-1)
  const veil=document.getElementById('veil')!
  const inMenu=()=>document.body.dataset.state!=='home'||document.body.matches('.pickingMap,.browsingMaps')||
    !veil.hidden||!!topDialog()
  let returning=false
  function sync(){
    if(returning)return
    if(inMenu()){
      if(!history.state?.streetMenu)history.pushState({streetMenu:true},'')
    }else if(history.state?.streetMenu){
      returning=true
      history.back()
    }
  }
  window.addEventListener('popstate',()=>{
    if(returning)returning=false
    else if(!history.state?.streetMenu&&inMenu()&&!location.hash){
      const dialog=topDialog()
      if(dialog)closeDialog(dialog)
      else back()
    }
    sync()
  })
  // Native dialogs (including the creator, library and practice) can
  // open and close independently of the main game's mode and popup.
  const observer=new MutationObserver(sync)
  observer.observe(document.body,{attributes:true,attributeFilter:['data-state','open'],subtree:true})
  observer.observe(veil,{attributes:true,attributeFilter:['hidden','open'],subtree:false})
  sync()
}
