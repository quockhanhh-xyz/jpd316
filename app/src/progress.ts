import type {Run,Attempt} from './drillSession.ts'
import {issueKey} from './drillPlan.ts'
import {equivalent} from './retry.ts'
import type {Bank,Question} from './demo/drills.ts'
import type {Journey,Reading} from './books.ts'
import type {StudyModel} from './pack.ts'
import {unitMatchesFilter} from './sourceFilters.ts'

export function progress(bank:Bank,runs:Run[],track?:Reading,token?:string){
  const current=new Map(bank.filter(q=>q.approved).map(q=>[q.id,q]))
  const eligible=new Set([...current.values()].filter(q=>q.group!=='story').map(q=>q.itemId))
  const tried=new Set<string>(),answered=new Set<string>(token?[]:track?.answered)
  const unknown=new Map<string,{q:Question,a:Attempt}>()
  const wrong=new Map<string,Attempt>(),fixed=new Set<string>(),self=new Set<string>()
  const last=new Map<string,number>()
  let blank=0
  const ordered=runs.filter(r=>!token||r.filter.journey===token).slice().reverse().flatMap(r=>{
    const before=new Map(r.questions.map(q=>[q.id,q]))
    let clock=0
    return r.attempts.flatMap(a=>{
      clock=Math.max(clock,a.when)
      const old=before.get(a.question),q=current.get(old?.localId??a.question)
      return q&&old&&equivalent(old,q)?[{q,a,clock}]:[]
    })
  }).sort((x,y)=>x.clock-y.clock)
  for(const {q,a} of ordered){
    const key=issueKey(q)
    if(a.verdict==='blank'){blank++;continue}
    if(a.verdict==='excluded')continue
    if(a.mode==='cards')self.add(key)
    if(a.verdict==='unknown'){unknown.set(key,{q,a});continue}
    if(a.verdict==='known'){unknown.delete(key);continue}
    answered.add(q.itemId);tried.add(key);last.set(q.id,a.when)
    if(a.verdict==='wrong'){wrong.set(key,a);fixed.delete(key)}
    else {unknown.delete(key);if(wrong.delete(key))fixed.add(key)}
  }
  const weak=new Set([...wrong.keys(),...unknown.keys()])
  const needs=new Set(bank.filter(q=>weak.has(issueKey(q))).map(q=>q.itemId))
  const remaining=[...eligible].filter(k=>!answered.has(k))
  const seen=new Set(track?.seen)
  return {eligible,tried,answered,blank,unknown,wrong,fixed,self,weak,needs,remaining,seen,last}
}
export function resumePlace(track:Reading,model?:StudyModel){
  const j=track.journey,id=j?.ids[j.index]
  if(!id||track.place.item===id)return track.place
  const list=model?.places.get(id)
  return list?.find(p=>p.activity===j.activity)??list?.[0]??track.place
}
export const stageLabel=(p:Journey)=>p.index<0?'Đọc tình huống':p.index===p.ids.length?'Tổng kết':'Mục '+(p.index+1)+'/'+p.ids.length
export const studyGroups=['Học mục chưa xem','Đã xem nhưng chưa tự trả lời','Cần luyện lại','Tự chọn'] as const
export function candidates(m:StudyModel,stats:ReturnType<typeof progress>,scope:{activity:string,source?:string,section?:string,group?:string,kind?:string},mode:string){
  const {activity,group,source,section,kind}=scope
  const sf={source:source??'',section:section??'',group:group??''}
  const bySource=!!(sf.source||sf.section||sf.group)
  return m.units.filter(x=>stats.eligible.has(x.id)&&(!kind||x.kind===kind)&&
    (bySource?unitMatchesFilter(x,sf,m.book.pack.sources):(x.activities??[x.activity]).includes(activity))&&
    (mode===studyGroups[0]?!stats.seen.has(x.id)&&!stats.answered.has(x.id)&&!stats.needs.has(x.id)&&!x.targets.some(t=>m.bank.some(q=>q.id===t.id&&stats.self.has(issueKey(q)))):
    mode===studyGroups[1]?stats.seen.has(x.id)&&!stats.answered.has(x.id):mode===studyGroups[2]?stats.needs.has(x.id):true))
}
