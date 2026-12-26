import {useEffect,useId,useRef,useState,type ReactNode} from 'react'
import {ChevronDown,ChevronRight} from 'lucide-react'
import {useLocation,useNavigate} from 'react-router-dom'
import type {HanReading} from './hanViet.ts'
import type {StudyModel,Unit} from './pack.ts'
import {Dialog} from './overlay.tsx'
import {shortLessonLabel} from './librarySearch.ts'

// Only mount after the host view has decided that the answer can be shown.
// The extra history entry keeps the reader mounted, including drafts and scroll.
export function HanAnalysis({word,reading,models,renderCard}:{
  word:Unit,reading:HanReading,models:StudyModel[],renderCard:(card:Unit,m:StudyModel)=>ReactNode
}){
  const id=useId(),loc=useLocation(),nav=useNavigate()
  const trigger=useRef<HTMLButtonElement>(null)
  const parts=reading.parts
  const saved=loc.state?.hanCard
  const active=saved?.word===word.id&&saved?.sense===word.sense?saved.index:undefined
  const [expanded,expand]=useState(active!==undefined)
  const [chosen,choose]=useState<number|undefined>(active)
  const view=active===undefined?undefined:findTarget(parts,models,active)
  const current=view&&view.m.book.stamp===saved.stamp&&view.x.id===saved.item?view:undefined
  useEffect(()=>{
    if(!expanded)return
    const dismiss=(e:KeyboardEvent)=>{
      if(e.key!=='Escape'||e.defaultPrevented||e.isComposing||document.querySelector('dialog[open]')||
        (e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable]')))return
      e.preventDefault()
      if(chosen!==undefined){
        document.getElementById(id+'-part-'+chosen)?.focus({preventScroll:true})
        choose(undefined)
      }else{
        trigger.current?.focus({preventScroll:true})
        expand(false)
      }
    }
    document.addEventListener('keydown',dismiss,true)
    return ()=>document.removeEventListener('keydown',dismiss,true)
  },[expanded,chosen,id])
  return <>
    <button type="button" ref={trigger} className="vHanToggle" aria-expanded={expanded} aria-controls={id}
      onClick={()=>{choose(undefined);expand(!expanded)}}>
      {expanded?<ChevronDown aria-hidden="true"/>:<ChevronRight aria-hidden="true"/>}Phân tích Hán tự
    </button>
    <div hidden={!expanded} id={id} className="vHanParts">
      {expanded&&<HanParts id={id} parts={parts} models={models} chosen={chosen} choose={choose} show={(i,to)=>{
        nav(loc.pathname,{state:{...loc.state,hanCard:{word:word.id,sense:word.sense,index:i,item:to.x.id,stamp:to.m.book.stamp}}})
      }}/>}
    </div>
    {current&&<Dialog title={'Kanji · '+shortLessonLabel(current.m)} close={()=>nav(-1)}>
      {renderCard(current.x,current.m)}
    </Dialog>}
  </>
}

export function findTarget(parts:HanReading['parts'],models:StudyModel[],i:number){
  const p=parts[i],target=p?.target
  if(!target)return
  const m=models.find(v=>v.deck.id===target.deckId&&v.book.stamp===target.stamp)
  const x=m?.units.find(u=>u.id===target.itemId&&u.kind==='kanji'&&u.sense===target.sense&&u.ja===parts[p.repeatOf??i].glyph)
  if(m&&x)return {m,x}
}

export function HanParts({id,parts,models,chosen,choose,show}:{
  id:string,parts:HanReading['parts'],models:StudyModel[],chosen?:number,choose:(n?:number)=>void,
  show:(index:number,to:{m:StudyModel,x:Unit})=>void
}){
  return <>
    {parts.map((p,i)=>{
      const open=chosen===i,letter=parts[p.repeatOf??i].glyph
      const to=findTarget(parts,models,i)
      return <div className="vHanPart" key={p.start}>
        <button type="button" id={id+'-part-'+i} aria-expanded={open} aria-controls={id+'-info-'+i}
          onClick={()=>choose(open?undefined:i)}>
          <b lang="ja">{p.glyph}</b><strong lang="vi">{p.sound}</strong>
          <span>{p.repeatOf!==undefined?'Lặp lại '+letter:p.meaning}</span>
          {open?<ChevronDown aria-hidden="true"/>:<ChevronRight aria-hidden="true"/>}
        </button>
        <div className="vHanInfo" id={id+'-info-'+i} hidden={!open}>
          {open&&<>
            <dl>
              {p.on&&<><dt>On</dt><dd lang="ja">{p.on}</dd></>}
              {p.kun&&<><dt>Kun</dt><dd lang="ja">{p.kun}</dd></>}
              <dt>Bộ</dt><dd>{p.radical}</dd>
              <dt>Số nét</dt><dd>{p.strokes}</dd>
            </dl>
            {to&&<button type="button" className="vBare" aria-haspopup="dialog" onClick={e=>{
              e.currentTarget.focus({preventScroll:true})
              show(i,to)
            }}>Xem chữ <span lang="ja">{letter}</span><ChevronRight aria-hidden="true"/></button>}
          </>}
        </div>
      </div>
    })}
  </>
}
