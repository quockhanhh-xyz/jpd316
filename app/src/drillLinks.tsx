import {activeRun} from './studySets.ts'
import {useResumeTarget} from './resumeAction.tsx'
import {drafts,resolveTarget,readDraft,type PracticeTarget} from './practiceDraft.ts'
import {Link,useLocation} from 'react-router-dom'
import {BookMarked,ChevronRight,History,NotebookPen,Play} from 'lucide-react'
import {useBooks} from './bookContext.tsx'
import {deckPath} from './pack.ts'
import {useStudy} from './ui.tsx'
import {useDrills} from './drillContext.tsx'
import {modes} from './drillPlan.ts'
import {formatResumeRunLabel} from './practiceDisplay.ts'
export const runPath=(id:string)=>'/practice/run/'+id
export const resultPath=(id:string)=>'/results/'+id
export function PracticeSwitch({mode,origin}:{mode:'single'|'multi',origin?:PracticeTarget}){
  const {models}=useBooks()
  const loc=useLocation(),plan=useResumeTarget()
  if(!models.length)return null
  const versions=new Map(models.map(m=>[m.deck.id,m.book.stamp]))
  const previous=drafts.target.safeParse(loc.state?.practiceOrigin).data
  const recent=previous??readDraft('last',drafts.target)
  const target=recent?.entry&&versions.has(recent.id)?recent:resolveTarget(recent,versions,plan.currentModel?.deck.id)
  const here=loc.pathname+loc.search
  const single=target?'/practice/'+target.id+(target.write?'?mode=write':''):'/choose-practice'
  return <nav className="practiceSwitch" aria-label="Phạm vi bài luyện">
    <Link to={mode==='single'?here:single} state={target?.entry?{practiceKey:target.entry}:undefined}
      onClick={e=>{if(mode==='single')e.preventDefault()}} aria-current={mode==='single'?'page':undefined}>Một bài</Link>
    <Link to="/mix" state={mode==='single'?{practiceOrigin:origin}:undefined} onClick={e=>{if(mode==='multi')e.preventDefault()}} aria-current={mode==='multi'?'page':undefined}>Nhiều bài</Link>
  </nav>
}
export function DrillLinks({home=false,hideDrafts=false}:{home?:boolean,hideDrafts?:boolean}){
  const {runs,errors}=useDrills()
  const {deck}=useStudy()
  const {models}=useBooks()
  const title=(id:string)=>models.find(m=>m.book.id===id)?.book.pack.title??'Học thử'
  const drafts=hideDrafts?[]:runs.filter(activeRun)
  const finished=runs.find(r=>r.stage==='done')
  return <div className={'drillLinks '+(home?'homeDrills':'')}>
    {home&&<Link to={models.length?'/choose-practice':'/practice'} className="drillDoor"><span className="tileIcon"><NotebookPen size={23}/></span><span><strong>Luyện tập</strong><small>Thẻ ghi nhớ, luyện viết, ghép cặp và kiểm tra</small></span><ChevronRight size={18}/></Link>}
    {drafts.map(draft=><Link key={draft.id} className="secondary" to={runPath(draft.id)}><Play size={16}/>{models.length?(draft.editions?'Nhiều bài':title(draft.questions[0].deckId))+' · '+modes[draft.filter.mode]+' · '+formatResumeRunLabel(draft):'Tiếp tục luyện'}</Link>)}
    {finished&&<Link className="textlink" to={resultPath(finished.id)}><History size={17}/>Kết quả gần nhất</Link>}
    {Array.from(new Set(errors.map(e=>e.key.split('/')[0]||deck.id))).map(id=><Link key={id} className="textlink" to={deckPath(id,'/errors')}><BookMarked size={17}/>Sổ lỗi{models.length>1?' · '+title(id):''}</Link>)}
  </div>
}
