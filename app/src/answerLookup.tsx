import {useEffect,useId,useState} from 'react'
import {useLocation,useNavigate} from 'react-router-dom'
import {createPortal} from 'react-dom'
import {ChevronRight} from 'lucide-react'
import {findTarget,HanParts} from './hanAnalysis.tsx'
import {Gloss} from './gloss.tsx'
import {shortLessonLabel} from './librarySearch.ts'
import {Dialog} from './overlay.tsx'
import type {AnswerReading} from './hanAnswer.ts'
type Panel={owner:string,pageKey:string,index?:number}

// Mount only on a revealed face. Keep the dialog outside buttons, live regions and scroll containers.
export function AnswerLookup({data,term=false,separate=false}:{data:AnswerReading,term?:boolean,separate?:boolean}){
  const [owner]=useState(()=>'lookup-'+crypto.randomUUID())
  const loc=useLocation(),nav=useNavigate()
  const [chosen,choose]=useState<number>()
  const layer=loc.state?.answerPanel as Panel|undefined
  const open=layer?.owner===owner
  const {word,reading}=data
  function enter(index?:number){
    if(index===undefined)choose(undefined)
    const answerPanel:Panel={owner,pageKey:layer?.pageKey??loc.key,index}
    nav({pathname:loc.pathname,search:loc.search},{state:{...loc.state,answerPanel}})
  }
  useEffect(()=>()=>{
    // The question or display preference may change in another tab.
    const current=history.state?.usr?.answerPanel as Panel|undefined
    if(current?.owner===owner)history.go(current.index===undefined?-1:-2)
  },[owner])
  return <>
    {term&&<span className="hvTerm" lang="ja">{word.ja}</span>}
    <button id={owner} type="button" lang="vi" className={'hvRead'+(separate?' hvSeparate':'')} aria-haspopup="dialog"
      aria-label={(separate?'':reading.text+' · ')+'Phân tích Hán tự của '+word.ja}
      onClick={e=>{e.currentTarget.focus({preventScroll:true});enter()}}>
      {separate?'Phân tích Hán tự':<span className="hvLine" lang="vi">{reading.text}</span>}
      <ChevronRight size={16} aria-hidden="true"/>
    </button>
    {open&&createPortal(<LookupPanel data={data} chosen={chosen} choose={choose} index={layer.index} show={enter} close={()=>nav(-1)}/>,document.querySelector('.shell')??document.body)}
  </>
}

function LookupPanel({data,close,index,show,chosen,choose}:{
  data:AnswerReading,close:()=>void,index?:number,show:(index:number)=>void,chosen?:number,choose:(index?:number)=>void
}){
  const id=useId()
  const {word,reading,models}=data
  const target=index===undefined?undefined:findTarget(reading.parts,models,index)
  useEffect(()=>{
    if(index!==undefined&&!target)close()
  },[index,target,close])
  return <><Dialog title="Phân tích Hán tự" close={close}>
    <div className="hvPanel">
      <b lang="ja">{word.ja}</b>
      <div className="vWordMeta"><div className="vHanParts">
        <HanParts id={id} parts={reading.parts} models={models} chosen={chosen} choose={choose} show={show}/>
      </div></div>
    </div>
  </Dialog>
    {target&&models.includes(target.m)&&<Dialog title={'Kanji · '+shortLessonLabel(target.m)} close={close}>
      <Gloss x={target.x} pack={target.m.book.pack}/>
    </Dialog>}
  </>
}
