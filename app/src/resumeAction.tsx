import {useMemo} from 'react'
import {Link} from 'react-router-dom'
import {ArrowRight} from 'lucide-react'
import {useBooks} from './bookContext.tsx'
import {useDrills} from './drillContext.tsx'
import {useReview} from './reviewContext.tsx'
import {useStudy} from './ui.tsx'
import {signal} from './included.ts'
import {computeResumePlan,type ResumePlan} from './resumeTarget.ts'

export function useResumeTarget():ResumePlan{
  const {library,models,reading,demo,ready}=useBooks()
  const {allRuns,flips,sets}=useDrills()
  const {data,result,now,loaded}=useReview()
  const {saved}=useStudy()
  const f=flips.slice().sort((a,b)=>b.updated-a.updated)[0]
  const lesson=f&&models.find(m=>m.deck.id===f.scope.split(':')[0])?.book.pack.title.split(' · ')[0]
  const title=sets.find(s=>s.id===f?.scope)?.name??(
    f?.scope==='stars'?'Đã gắn sao':f?.scope==='wrong'?'Cần luyện lại':
    lesson?'Thẻ ghi nhớ · '+lesson:'Thẻ ghi nhớ'
  )
  return useMemo(()=>computeResumePlan({
    flip:f&&{...f,title},
    models,
    library,
    reading,
    runs:allRuns,
    reviewData:data,
    reviewTemplates:result,
    reviewLoaded:loaded,
    now,
    demo,
    demoSaved:saved,
    ready,
    hasCourseSignal:!!signal
  }),[f,title,models,library,reading,allRuns,data,result,loaded,now,demo,saved,ready])
}

export function ResumeAction({mark=false,showSecondary=false}:{mark?:boolean,showSecondary?:boolean}){
  const plan=useResumeTarget()
  const p=plan.primary
  if(p.kind==='loading')return <span role="status" className="muted">{p.label}</span>
  return <>
    <Link
      className="primary"
      to={p.to}
      state={p.state}
      {...(mark?{'data-resume-study':''}:{})}
    >
      {p.label} <ArrowRight size={18}/>
    </Link>
    {showSecondary&&plan.secondaryOngoing&&<Link className="secondary" to={plan.secondaryOngoing.to} state={plan.secondaryOngoing.state}>
      {plan.secondaryOngoing.label}
    </Link>}
  </>
}
