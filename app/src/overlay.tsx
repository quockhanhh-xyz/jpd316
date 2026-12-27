import {useLayoutEffect,useRef,type ReactNode} from 'react'
import {X} from 'lucide-react'
export function Dialog({title,close,children}:{title:string,close:()=>void,children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null)
 useLayoutEffect(()=>{
  const d=ref.current!,back=document.activeElement as HTMLElement
  d.showModal()
  d.querySelector<HTMLElement>('[data-dialog-focus],input[type=text]')?.focus({preventScroll:true})
  return ()=>{d.close();back?.focus?.({preventScroll:true})}
 },[])
 // Replacing the step can remove the focused control while the dialog stays open.
 useLayoutEffect(()=>{
  const d=ref.current!
  if(!d.open||document.activeElement!==document.body||d.querySelector('dialog[open]'))return
  d.querySelector<HTMLElement>('[data-dialog-focus],input[type=text]')?.focus()
 })
 return <dialog ref={ref} className="vDialog" aria-label={title} onCancel={e=>{e.preventDefault();close()}} onKeyDown={e=>e.stopPropagation()}>
  <div className="vSpace"><h2>{title}</h2><button type="button" className="icon" aria-label="Đóng" onClick={close}><X/></button></div>
  {children}
 </dialog>
}
