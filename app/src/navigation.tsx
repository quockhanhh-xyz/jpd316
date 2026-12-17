import {useLayoutEffect,useState} from 'react'
import {useLocation,useNavigationType} from 'react-router-dom'

// Only identifiers travel in history. Search strings and positions live in this tab.
const cache=new Map<string,unknown>()
export function recall<T>(key:string){return cache.get(key) as T|undefined}
export function keep<T>(key:string,value:T){
  cache.delete(key);cache.set(key,value)
  if(cache.size>240)cache.delete(cache.keys().next().value!)
}
export function useField<T>(name:string,initial:T){
  const loc=useLocation(),key=loc.key+':'+loc.pathname+':'+name
  const [v,set]=useState(()=>recall<T>(key)??initial)
  useLayoutEffect(()=>keep(key,v),[v,key])
  return [v,set] as const
}
export function focusAt(n?:HTMLElement|null){
  if(!n)return
  if(!n.matches('a,button,input,textarea,select,summary,[tabindex]'))n.tabIndex=-1
  n.focus({preventScroll:true})
}
export const internal=(key?:string)=>!!key&&!!recall('route:'+key)&&window.history.state?.idx>0
type PageMark={pane?:number,top:number,index:number,open:number[],href?:string}
const interactive='a,button,summary,select,input,textarea,[tabindex]'
export function Navigation(){
  const {key,pathname}=useLocation(),type=useNavigationType()
  useLayoutEffect(()=>{
    const old=history.scrollRestoration
    history.scrollRestoration='manual'
    return ()=>{history.scrollRestoration=old}
  },[])
  useLayoutEffect(()=>{
    keep('route:'+key,pathname)
    if(/^\/(learn|study)\//.test(pathname))return
    const saved=type==='POP'?recall<PageMark>('page:'+pathname+':'+key):undefined
    const main=document.querySelector('main')
    if(!main)return
    const controls=()=>Array.from(main.querySelectorAll<HTMLElement>(interactive))
    const details=()=>Array.from(main.querySelectorAll('details'))
    const mark=saved??{top:0,index:-1,open:[]}
    if(saved)for(const i of saved.open){const d=details()[i];if(d)d.open=true}
    const pane=main.querySelector<HTMLElement>('.runContent,.srsCard')
    if(pane&&mark.pane!==undefined)pane.scrollTop=mark.pane
    const target=controls()[mark.index]
    if(type!=='REPLACE'||!main.contains(document.activeElement)){
      window.scrollTo(0,mark.top)
      focusAt(target&&(!mark.href||target.getAttribute('href')===mark.href)?target:main.querySelector('h1')??main)
    }
    function scroll(){mark.top=scrollY;if(pane)mark.pane=pane.scrollTop}
    pane?.addEventListener('scroll',scroll)
    function point(){
      const el=document.activeElement
      if(el instanceof HTMLElement&&main!.contains(el)){
        mark.index=controls().indexOf(el);mark.href=el.getAttribute('href')??undefined
        mark.open=details().flatMap((d,i)=>d.open?[i]:[])
      }
    }
    window.addEventListener('scroll',scroll)
    main.addEventListener('focusin',point)
    main.addEventListener('click',point,true)
    return ()=>{
      keep('page:'+pathname+':'+key,mark)
      pane?.removeEventListener('scroll',scroll)
      window.removeEventListener('scroll',scroll)
      main.removeEventListener('focusin',point)
      main.removeEventListener('click',point,true)
    }
  },[key,pathname,type])
  return null
}
