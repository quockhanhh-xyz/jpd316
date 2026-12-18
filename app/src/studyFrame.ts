import {useLayoutEffect,useRef,type MutableRefObject} from 'react'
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

function isEditableElement(el:EventTarget|null):boolean{
  return el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement||el instanceof HTMLSelectElement||(el instanceof HTMLElement&&el.isContentEditable)
}

export function reveal(box:HTMLElement,node:HTMLElement){
  const r=node.getBoundingClientRect(),frame=box.getBoundingClientRect()
  const visTop=Math.max(frame.top,0)
  const visBottom=Math.min(frame.bottom,window.innerHeight)
  if(visBottom<=visTop)return
  if(r.height>=visBottom-visTop){
    if(r.top<visTop||r.top>visTop+2)box.scrollTop+=r.top-visTop
    return
  }
  if(r.top<visTop)box.scrollTop+=r.top-visTop
  else if(r.bottom>visBottom)box.scrollTop+=Math.min(r.top-visTop,r.bottom-visBottom)
}

function capture(box:HTMLElement,v:View){
  if(!box.clientHeight)return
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
  if(!box.clientHeight)return
  box.scrollTop=v.top
  if(v.anchor){
    const n=box.querySelector<HTMLElement>('[data-unit="'+CSS.escape(v.anchor)+'"],[data-sentence="'+CSS.escape(v.anchor)+'"]')
    if(n){
      const diff=n.getBoundingClientRect().top-box.getBoundingClientRect().top-(v.delta??0)
      if(Math.abs(diff)>=1)box.scrollTop+=diff
    }
  }
}

function filtersQueryChanged(a:Filters|undefined,b:Filters):boolean{
  if(!a)return false
  return a.query!==b.query||a.source!==b.source||a.section!==b.section||a.group!==b.group||a.status!==b.status
}

export function useStudyFrame(
  b:Book,
  p:Place,
  base:string,
  scope:string,
  entry:string,
  filters:Filters,
  initial:View|undefined,
  expanded:boolean,
  selected:string|undefined,
  rank:number,
  resume:Place|undefined,
  close:()=>void,
  hasOpenPopover?:MutableRefObject<boolean>,
  onStackedChange?:(stacked:boolean)=>void
){
  const loc=useLocation(),{mark}=useBooks()
  const list=useRef<HTMLDivElement>(null),detail=useRef<HTMLDivElement>(null),dialog=useRef<HTMLDialogElement>(null)
  const previous=useRef<string|undefined>(undefined)
  const snapshot=useRef<View|undefined>(initial)
  const lastRoute=useRef<{key:string,pathname:string,base:string,open:boolean}|undefined>(undefined)
  const latest=useRef(close)
  const stackedCallback=useRef(onStackedChange)
  const open=!!p.item

  useLayoutEffect(()=>{
    latest.current=close
    stackedCallback.current=onStackedChange
  })

  // Single breakpoint authority: read --stacked from @container desk on .panes.
  useLayoutEffect(()=>{
    const frame=list.current?.closest('.panes')
    if(!frame)return
    let lastModal:boolean|undefined
    const sync=()=>{
      const modal=getComputedStyle(frame).getPropertyValue('--stacked').trim()==='1'
      if(modal!==lastModal){
        lastModal=modal
        stackedCallback.current?.(modal)
      }
      const d=dialog.current
      if(!open||!d)return
      if(d.open&&modal===d.matches(':modal'))return
      const active=document.activeElement
      if(d.open)d.close()
      if(modal)d.showModal();else d.show()
      if(active instanceof HTMLElement&&d.contains(active))focusAt(active)
    }
    const resize=new ResizeObserver(sync)
    sync()
    resize.observe(frame)
    function esc(e:KeyboardEvent){
      if(!open||e.key!=='Escape'||e.isComposing||e.keyCode===229||e.defaultPrevented)return
      if(document.querySelector('dialog:modal'))return
      if(hasOpenPopover?.current)return
      if(isEditableElement(e.target))return
      e.preventDefault()
      latest.current()
    }
    document.addEventListener('keydown',esc)
    return ()=>{
      resize.disconnect()
      document.removeEventListener('keydown',esc)
      if(dialog.current?.open)dialog.current.close()
    }
  },[open,hasOpenPopover])

  useLayoutEffect(()=>{
    const box=list.current!,panel=detail.current
    const old=snapshot.current
    const prevRoute=lastRoute.current
    const routeChanged=!prevRoute||prevRoute.key!==loc.key||prevRoute.pathname!==loc.pathname
    const baseChanged=!prevRoute||prevRoute.base!==base
    const filtersChanged=!!old&&old.filters!==filters
    const criteriaChanged=filtersQueryChanged(old?.filters,filters)
    const closedNow=!open&&!!prevRoute?.open
    const filterOnlyUpdate=!routeChanged&&!baseChanged&&(filtersChanged||(!!old&&old.expanded!==expanded))

    if(filterOnlyUpdate){
      // Typing, picking filters, toggling grid/expanded must NEVER steal focus or alter detail panel.
      if(criteriaChanged)box.scrollTop=0
    }else if(!old||old.base!==base){
      const memory=recall<View>(entry)??initial
      if(memory?.base===base)restore(box,memory)
      else box.scrollTop=resume?.scroll??loc.state?.listY??0
    }else{
      restore(box,old)
    }

    const nodes=Array.from(box.querySelectorAll<HTMLElement>(trigger))
    const target=selected??previous.current??old?.selected
    const n=nodes.find(el=>code(el)===target)
    const stable=n?nodes.indexOf(n):-1
    const fallback=nodes[Math.min(old?.rank??0,nodes.length-1)]??document.querySelector<HTMLElement>('[aria-label="Tìm mục"]')??box.querySelector<HTMLElement>('.noMatch')
    const record:View={
      top:old?.top??0,
      anchor:old?.anchor,
      delta:old?.delta,
      filters,
      base,
      expanded,
      itemPath:open?loc.pathname:undefined,
      selected:target,
      rank:stable>=0?stable:rank<0?old?.rank:rank
    }
    snapshot.current=record
    lastRoute.current={key:loc.key,pathname:loc.pathname,base,open}

    const remember=()=>{
      if(dialog.current?.matches(':modal'))return
      capture(box,record)
      keep(entry,record);keep(scope,record)
    }

    if(!filterOnlyUpdate){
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
      }else if(closedNow||previous.current||(old?.selected&&!criteriaChanged)){
        const focusTarget=n??fallback
        if(focusTarget&&box.contains(focusTarget))reveal(box,focusTarget)
        focusAt(focusTarget)
      }else if(!old&&!box.closest('.sourcePane')?.contains(document.activeElement)){
        focusAt(document.querySelector<HTMLElement>('main h1'))
      }
      previous.current=selected
    }

    remember()

    let lastW=box.clientWidth,lastH=box.clientHeight
    const resize=new ResizeObserver(()=>{
      const w=box.clientWidth,h=box.clientHeight
      if(Math.abs(w-lastW)<1&&Math.abs(h-lastH)<1)return
      lastW=w;lastH=h
      if(snapshot.current!==record||dialog.current?.matches(':modal'))return
      restore(box,record)
      const focused=document.activeElement
      if(!open&&focused instanceof HTMLElement&&box.contains(focused)&&focused.matches(trigger)){
        reveal(box,focused)
      }
      remember()
    })
    resize.observe(box)
    box.addEventListener('scroll',remember)
    return ()=>{
      resize.disconnect();box.removeEventListener('scroll',remember)
      if(box.isConnected&&box.clientHeight&&!dialog.current?.matches(':modal'))remember()
    }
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
    let lastChildH=children.getBoundingClientRect().height
    const observer=new ResizeObserver(()=>{
      const h=children.getBoundingClientRect().height
      if(Math.abs(h-lastChildH)<1)return
      lastChildH=h
      const record=snapshot.current
      if(!record||dialog.current?.matches(':modal'))return
      restore(box,record)
      capture(box,record)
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
  },[loc.key,b.stamp,loc.pathname])

  return {list,detail,dialog}
}
