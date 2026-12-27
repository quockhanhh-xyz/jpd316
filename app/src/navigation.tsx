import {useEffect,useRef,useLayoutEffect,useState} from 'react'
import {useLocation,useNavigationType} from 'react-router-dom'

// Only identifiers travel in history. Search strings and positions live in this tab.
const cache=new Map<string,unknown>()
export function recall<T>(key:string){return cache.get(key) as T|undefined}
export function keep<T>(key:string,value:T){
  cache.delete(key);cache.set(key,value)
  if(cache.size>240)cache.delete(cache.keys().next().value!)
}
// A lookup is a step in browser history, not a new page. Reuse the owner's
// cache and scroll identity while navigating between the two dialog layers.
export function pageKey(loc:ReturnType<typeof useLocation>){
  return loc.state?.lessonPicker??loc.state?.answerPanel?.pageKey??loc.key
}
export function useField<T>(name:string,initial:T){
  const loc=useLocation(),key=pageKey(loc)+':'+loc.pathname+':'+name
  const [state,setState]=useState<{key:string,value:T}>(()=>({key,value:recall<T>(key)??initial}))
  const value=state.key===key?state.value:(recall<T>(key)??initial)
  useLayoutEffect(()=>{
    keep(key,value)
  },[key,value])
  const set=(next:T|((prev:T)=>T))=>{
    setState(cur=>{
      const base=cur.key===key?cur.value:(recall<T>(key)??initial)
      const resolved=typeof next==='function'?(next as (prev:T)=>T)(base):next
      keep(key,resolved)
      return {key,value:resolved}
    })
  }
  return [value,set] as const
}
export function focusAt(n?:HTMLElement|null){
  if(!n)return
  if(!n.matches('a,button,input,textarea,select,summary,[tabindex]'))n.tabIndex=-1
  n.focus({preventScroll:true})
}
export const internal=(key?:string)=>!!key&&!!recall('route:'+key)&&window.history.state?.idx>0

export function immediatelyBefore(key?:string,path?:string){
  return !!key&&!!path&&internal(key)&&recall('route:'+key)===path&&recall('index:'+key)===history.state?.idx-1
}

export type PageMark={
  pane?:number
  top:number
  index:number
  open:number[]
  href?:string
  navKey?:string
  relTop?:number
  resultIndex?:number
}

const interactive='a,button,summary,select,input,textarea,[tabindex]'

function escapeAttr(value:string){
  return typeof CSS!=='undefined'&&typeof CSS.escape==='function'
    ?CSS.escape(value)
    :value.replace(/["\\]/g,'\\$&')
}

export function Navigation(){
  const loc=useLocation(),key=pageKey(loc),{pathname}=loc
  const navigationType=useNavigationType()
  const entryType=useRef(navigationType)
  useLayoutEffect(()=>{entryType.current=navigationType},[navigationType])
  const layer=loc.state?.answerPanel
  useEffect(()=>{
    // Forward after advancing or disabling readings must not revive a stale answer.
    if(layer&&!document.getElementById(layer.owner)){
      history.go(layer.index===undefined?-1:-2)
    }
  },[layer])
  useLayoutEffect(()=>{
    const old=history.scrollRestoration
    history.scrollRestoration='manual'
    return ()=>{history.scrollRestoration=old}
  },[])
  useLayoutEffect(()=>{
    const type=entryType.current
    keep('route:'+key,pathname)
    keep('index:'+key,history.state?.idx)
    if(/^\/(learn|study)\//.test(pathname))return
    const saved=type==='POP'?recall<PageMark>('page:'+pathname+':'+key):undefined
    const main=document.querySelector('main')
    if(!main)return
    const controls=()=>Array.from(main.querySelectorAll<HTMLElement>(interactive))
    const details=()=>Array.from(main.querySelectorAll('details'))
    const mark:PageMark=saved?{...saved}:{top:0,index:-1,open:[]}
    if(saved)for(const i of saved.open){const d=details()[i];if(d)d.open=true}
    const pane=main.querySelector<HTMLElement>('.runContent,.srsCard')
    if(pane&&mark.pane!==undefined)pane.scrollTop=mark.pane

    let restored=false
    if(saved&&mark.navKey){
      const byKey=main.querySelector<HTMLElement>(`[data-nav-key="${escapeAttr(mark.navKey)}"]`)
      if(byKey){
        window.scrollTo(0,mark.top)
        if(mark.relTop!==undefined){
          const drift=byKey.getBoundingClientRect().top-mark.relTop
          if(Math.abs(drift)>1)window.scrollTo(0,Math.max(0,window.scrollY+drift))
        }
        const rect=byKey.getBoundingClientRect()
        if(rect.top<8||rect.bottom>window.innerHeight-8){
          byKey.scrollIntoView({block:'nearest'})
        }
        focusAt(byKey)
        restored=true
      }else{
        window.scrollTo(0,mark.top)
        const results=Array.from(main.querySelectorAll<HTMLElement>('[data-nav-key^="search-result:"]'))
        const fallback=results.length
          ?results[Math.min(Math.max(mark.resultIndex??0,0),results.length-1)]
          :main.querySelector<HTMLElement>('input[type="search"]')??main.querySelector<HTMLElement>('h1')??main
        focusAt(fallback)
        window.dispatchEvent(new CustomEvent('jpd-nav-missing',{detail:{pathname,navKey:mark.navKey}}))
        restored=true
      }
    }

    if(!restored&&(type!=='REPLACE'||!main.contains(document.activeElement))){
      const target=controls()[mark.index]
      window.scrollTo(0,mark.top)
      focusAt(target&&(!mark.href||target.getAttribute('href')===mark.href)?target:main.querySelector('h1')??main)
    }

    function scroll(){
      mark.top=scrollY
      if(pane)mark.pane=pane.scrollTop
      if(mark.navKey){
        const cur=main!.querySelector<HTMLElement>(`[data-nav-key="${escapeAttr(mark.navKey)}"]`)
        if(cur)mark.relTop=Math.round(cur.getBoundingClientRect().top)
      }
    }
    pane?.addEventListener('scroll',scroll)
    function point(e?:Event){
      const clicked=e?.type==='click'&&e.target instanceof Element?e.target.closest<HTMLElement>(interactive):null
      const el=clicked??(document.activeElement instanceof HTMLElement?document.activeElement:null)
      if(el&&main!.contains(el)){
        mark.top=scrollY
        mark.index=controls().indexOf(el)
        mark.href=el.getAttribute('href')??undefined
        mark.navKey=el.getAttribute('data-nav-key')??undefined
        if(mark.navKey){
          mark.relTop=Math.round(el.getBoundingClientRect().top)
          const results=Array.from(main!.querySelectorAll<HTMLElement>('[data-nav-key^="search-result:"]'))
          const idx=results.indexOf(el)
          mark.resultIndex=idx>=0?idx:undefined
        }else{
          mark.relTop=undefined
          mark.resultIndex=undefined
        }
        mark.open=details().flatMap((d,i)=>d.open?[i]:[])
      }
    }
    function keyActivate(e:KeyboardEvent){
      if(e.key==='Enter'||e.key===' ')point(e)
    }
    window.addEventListener('scroll',scroll)
    main.addEventListener('focusin',point)
    main.addEventListener('click',point,true)
    main.addEventListener('keydown',keyActivate,true)
    return ()=>{
      keep('page:'+pathname+':'+key,mark)
      pane?.removeEventListener('scroll',scroll)
      window.removeEventListener('scroll',scroll)
      main.removeEventListener('focusin',point)
      main.removeEventListener('click',point,true)
      main.removeEventListener('keydown',keyActivate,true)
    }
  },[key,pathname])
  return null
}
