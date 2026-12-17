import {useLayoutEffect,useRef} from 'react'
import {useLocation} from 'react-router-dom'
import {focusAt,keep,recall} from './navigation.tsx'
import type {Place} from './model.ts'
import type {Book} from './pack.ts'
import {useBooks} from './bookContext.tsx'

export type Filters={query:string,group:string,status:string,source:string,section:string,grid:boolean}
export type View={filters:Filters,base:string,top:number,anchor?:string,delta?:number,selected?:string,rank?:number,answer?:boolean,itemPath?:string,expanded?:boolean}
type DetailPosition={y:number,details:number[],focus:number}
const trigger='[data-unit],[data-anchor]'
const code=(n:HTMLElement)=>n.dataset.unit??n.dataset.anchor
export function reveal(box:HTMLElement,node:HTMLElement){
  const r=node.getBoundingClientRect(),frame=box.getBoundingClientRect()
  if(r.top<frame.top)box.scrollTop+=r.top-frame.top
  else if(r.bottom>frame.bottom)box.scrollTop+=Math.min(r.top-frame.top,r.bottom-frame.bottom)
}
function capture(box:HTMLElement,v:View){
  const top=box.getBoundingClientRect().top
  const nodes=box.querySelectorAll<HTMLElement>('[data-unit],[data-sentence]')
  const active=box.querySelector<HTMLElement>('[data-unit][aria-current]')
  const rect=active?.getBoundingClientRect()
  const n=active&&rect&&rect.top>=top&&rect.bottom<=top+box.clientHeight?active:Array.from(nodes).find(el=>el.getBoundingClientRect().bottom>top)
  v.anchor=n?.dataset.unit??n?.dataset.sentence
  v.delta=n?n.getBoundingClientRect().top-top:0
  v.top=box.scrollTop
  v.answer=!!box.querySelector('.modelAnswer')
}
function restore(box:HTMLElement,v:View){
  box.scrollTop=v.top
  if(v.anchor){
    const n=box.querySelector<HTMLElement>('[data-unit="'+CSS.escape(v.anchor)+'"],[data-sentence="'+CSS.escape(v.anchor)+'"]')
    if(n)box.scrollTop+=n.getBoundingClientRect().top-box.getBoundingClientRect().top-(v.delta??0)
  }
}
export function useStudyFrame(b:Book,p:Place,base:string,scope:string,entry:string,filters:Filters,initial:View|undefined,expanded:boolean,
  selected:string|undefined,rank:number,resume:Place|undefined,close:()=>void){
  const loc=useLocation(),{mark}=useBooks()
  const list=useRef<HTMLDivElement>(null),detail=useRef<HTMLDivElement>(null),dialog=useRef<HTMLDialogElement>(null)
  const previous=useRef<string|undefined>(undefined)
  const snapshot=useRef<View|undefined>(initial)
  const latest=useRef(close)
  const open=!!p.item
  useLayoutEffect(()=>{latest.current=close})
  // Container query owns the breakpoint. Switch modality without remounting the source.
  useLayoutEffect(()=>{
    const d=dialog.current,frame=list.current?.closest('.panes')
    if(!open||!d||!frame)return
    const adapt=()=>{
      const modal=getComputedStyle(frame).getPropertyValue('--stacked').trim()==='1'
      if(d.open&&modal===d.matches(':modal'))return
      const active=document.activeElement
      if(d.open)d.close()
      if(modal)d.showModal();else d.show()
      if(active instanceof HTMLElement&&d.contains(active))focusAt(active)
    }
    const resize=new ResizeObserver(adapt)
    adapt();resize.observe(frame)
    function esc(e:KeyboardEvent){
      if(e.key==='Escape'&&!e.isComposing&&!e.defaultPrevented&&!document.querySelector('dialog:modal')){
        e.preventDefault();latest.current()
      }
    }
    document.addEventListener('keydown',esc)
    return ()=>{resize.disconnect();document.removeEventListener('keydown',esc);d.close()}
  },[open])
  useLayoutEffect(()=>{
    const box=list.current!,panel=detail.current
    const old=snapshot.current
    const switched=old&&old.filters!==filters
    if(!old||old.base!==base||switched){
      const memory=recall<View>(entry)??initial
      if(memory?.base===base&&!switched)restore(box,memory)
      else box.scrollTop=resume?.scroll??loc.state?.listY??0
    }else restore(box,old)
    const nodes=Array.from(box.querySelectorAll<HTMLElement>(trigger))
    const target=selected??previous.current??old?.selected
    const n=nodes.find(el=>code(el)===target)
    const stable=n?nodes.indexOf(n):-1
    const fallback=nodes[Math.min(old?.rank??0,nodes.length-1)]??document.querySelector<HTMLElement>('[aria-label="Tìm mục"]')
    const record:View={top:0,filters,base,expanded,itemPath:open?loc.pathname:undefined,selected:target,rank:stable>=0?stable:rank<0?old?.rank:rank}
    snapshot.current=record
    const remember=()=>{
      capture(box,record)
      keep(entry,record);keep(scope,record)
    }
    if(open&&n){
      const a=n.getBoundingClientRect(),r=box.getBoundingClientRect()
      if(a.bottom<=r.top||a.top>=r.bottom||loc.state?.stepping)reveal(box,n)
    }
    if(!open&&loc.state?.focus==='origin'){
      const sentence=box.querySelector<HTMLElement>('[data-sentence="'+CSS.escape(p.sentence)+'"]')
      if(sentence)reveal(box,sentence)
    }
    if(open&&panel){
      const position=recall<DetailPosition>('detail:'+loc.key+':'+loc.pathname)
      const sections=panel.querySelectorAll('details')
      if(position)for(const i of position.details)if(sections[i])sections[i].open=true
      panel.scrollTop=position?.y??resume?.panelScroll??0
      const control=position&&panel.querySelectorAll<HTMLElement>('button,a,input,textarea,summary,select')[position.focus]
      if(control)focusAt(control)
      else if(!dialog.current?.matches(':modal')&&n&&loc.state?.row)focusAt(n)
      else if(!dialog.current?.contains(document.activeElement)||document.activeElement===dialog.current||document.activeElement?.matches(':disabled'))focusAt(panel)
    }else if(previous.current||old?.selected&&!switched){
      if(!n&&fallback&&box.contains(fallback))reveal(box,fallback)
      focusAt(n??fallback)
    }else if(!old)focusAt(document.querySelector<HTMLElement>('main h1'))
    previous.current=selected
    remember()
    const resize=new ResizeObserver(()=>{
      if(snapshot.current===record){restore(box,record);remember()}
    })
    resize.observe(box)
    box.addEventListener('scroll',remember)
    return ()=>{
      resize.disconnect();box.removeEventListener('scroll',remember)
      // When the route has unmounted React has already removed the children.
      // Use the last position captured while the node was connected.
      if(box.isConnected&&box.clientHeight)remember()
    }
  // Changes of typography are anchored by the observer below.
  },[loc.key,loc.pathname,filters,base,expanded])
  useLayoutEffect(()=>{
    const panel=detail.current
    if(!panel||!open)return
    const state:DetailPosition={y:panel.scrollTop,details:[],focus:-1}
    function remember(){
      state.y=panel!.scrollTop
      state.details=Array.from(panel!.querySelectorAll('details')).flatMap((d,i)=>d.open?[i]:[])
      state.focus=Array.from(panel!.querySelectorAll('button,a,input,textarea,summary,select')).indexOf(document.activeElement!)
      keep('detail:'+loc.key+':'+loc.pathname,state)
    }
    remember()
    panel.addEventListener('scroll',remember);panel.addEventListener('focusin',remember);panel.addEventListener('toggle',remember,true)
    return ()=>{panel.removeEventListener('scroll',remember);panel.removeEventListener('focusin',remember);panel.removeEventListener('toggle',remember,true)}
  },[loc.key,loc.pathname,open])
  useLayoutEffect(()=>{
    const box=list.current!,children=box.firstElementChild
    if(!children)return
    const observer=new ResizeObserver(()=>{
      const record=snapshot.current
      if(record){restore(box,record);capture(box,record)}
    })
    observer.observe(children)
    return ()=>observer.disconnect()
  },[base])
  useLayoutEffect(()=>{
    if(loc.state?.returnTo)return
    const box=list.current!,panel=detail.current
    let timer:number|undefined
    const save=()=>{
      if(document.visibilityState==='hidden'||!box.isConnected||location.hash!=='#'+loc.pathname)return
      mark(b,{...p,step:box.querySelector('.modelAnswer')?'sample':'read',scroll:box.scrollTop,panelScroll:panel?.scrollTop??0})
    }
    const defer=()=>{clearTimeout(timer);timer=window.setTimeout(save,180)}
    save()
    box.addEventListener('scroll',defer);panel?.addEventListener('scroll',defer)
    return ()=>{clearTimeout(timer);box.removeEventListener('scroll',defer);panel?.removeEventListener('scroll',defer)}
  // Each entry has one writer. A stale timer cannot update the next place.
  },[loc.key,b.stamp,loc.pathname])
  return {list,detail,dialog}
}
