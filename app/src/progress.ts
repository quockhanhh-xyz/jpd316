import {reversedChoice,reverseChoices} from './quizBank.ts'
import type {Run,Attempt} from './drillSession.ts'
import {issueKey} from './drillPlan.ts'
import {equivalent} from './retry.ts'
import type {Bank,Question} from './demo/drills.ts'
import type {Journey,Reading} from './books.ts'
import {placeFor,type StudyModel} from './pack.ts'
import type {Place} from './model.ts'
import {hasSourceFilter,matchingRefs,primaryRef,sanitizeFilter,unitMatchesFilter,type SourceFilter} from './sourceFilters.ts'

export function progress(bank:Bank,runs:Run[],track?:Reading,token?:string){
  const hasReverse=runs.some(r=>r.questions.some(q=>q.deckId===bank[0]?.deckId&&reversedChoice(q)))
  const available=hasReverse?bank.concat(reverseChoices(bank)):bank
  const current=new Map(available.filter(q=>q.approved&&q.skill!=='story').map(q=>[q.id,q]))
  const eligible=new Set([...current.values()].filter(q=>q.group!=='story').map(q=>q.itemId))
  const tried=new Set<string>(),answered=new Set<string>(token?[]:track?.answered.filter(k=>eligible.has(k)))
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
  const needs=new Set(available.filter(q=>weak.has(issueKey(q))).map(q=>q.itemId))
  const remaining=[...eligible].filter(k=>!answered.has(k))
  const seen=new Set(track?.seen.filter(k=>!k.startsWith('act-')))
  return {available,eligible,tried,answered,blank,unknown,wrong,fixed,self,weak,needs,remaining,seen,last}
}
export function journeyFilter(j:Pick<Journey,'source'|'section'|'group'>):SourceFilter{
  return {source:j.source??'',section:j.section??'',group:j.group??''}
}
export function journeyScopeMissing(m:StudyModel,j:Pick<Journey,'source'|'section'|'group'|'kind'>):boolean{
  const sf=journeyFilter(j)
  if(!hasSourceFilter(sf))return false
  const units=m.units.filter(x=>!j.kind||x.kind===j.kind)
  const sanitized=sanitizeFilter(sf,units,m.book.pack.sources)
  if(sanitized.source!==sf.source||sanitized.section!==sf.section||sanitized.group!==sf.group)return true
  return !units.some(x=>unitMatchesFilter(x,sf,m.book.pack.sources))
}
export function journeyPlace(m:StudyModel,j:Journey):Place|undefined{
  const pack=m.book.pack,a=pack.activities.find(x=>x.id===j.activity)??pack.activities[0]
  const id=j.ids[j.index]
  if(!id)return placeFor(pack,a.id,a.lines[0].id)
  const places=m.places.get(id)
  const sf=journeyFilter(j)
  if(hasSourceFilter(sf)){
    const unit=m.units.find(x=>x.id===id)
    const ref=unit?primaryRef(unit,sf,pack.sources):undefined
    if(!ref)return undefined
    return places?.find(p=>p.anchor===ref.id)
  }
  return places?.find(p=>p.activity===a.id)??places?.[0]??placeFor(pack,a.id,a.lines[0].id)
}
export function resumePlace(track:Reading,model?:StudyModel){
  const j=track.journey,id=j?.ids[j.index]
  if(!id)return track.place
  if(model&&j){
    const sf=journeyFilter(j)
    if(track.place.item===id){
      if(!hasSourceFilter(sf))return track.place
      const unit=model.units.find(x=>x.id===id)
      if(unit&&track.place.anchor&&matchingRefs(unit,sf,model.book.pack.sources).some(r=>r.id===track.place.anchor))return track.place
      return journeyPlace(model,j)??track.place
    }
    return journeyPlace(model,j)??track.place
  }
  if(track.place.item===id)return track.place
  return track.place
}
export const stageLabel=(p:Journey)=>p.index<0?'Bắt đầu':p.index===p.ids.length?'Tổng kết':'Mục '+(p.index+1)+'/'+p.ids.length
export const studyGroups=['Học mục chưa xem','Đã xem nhưng chưa tự trả lời','Cần luyện lại','Tự chọn'] as const
export function candidates(m:StudyModel,stats:ReturnType<typeof progress>,scope:{activity:string,source?:string,section?:string,group?:string,kind?:string},mode:string){
  const {activity,group,source,section,kind}=scope
  const sf={source:source??'',section:section??'',group:group??''}
  const bySource=hasSourceFilter(sf)
  if(bySource&&journeyScopeMissing(m,scope))return []
  const rows=m.units.filter(x=>stats.eligible.has(x.id)&&(!kind||x.kind===kind)&&
    (bySource?unitMatchesFilter(x,sf,m.book.pack.sources):!activity||(x.activities??[x.activity]).includes(activity))&&
    (mode===studyGroups[0]?!stats.seen.has(x.id)&&!stats.answered.has(x.id)&&!stats.needs.has(x.id)&&!x.targets.some(t=>m.bank.some(q=>q.id===t.id&&stats.self.has(issueKey(q)))):
    mode===studyGroups[1]?stats.seen.has(x.id)&&!stats.answered.has(x.id):mode===studyGroups[2]?stats.needs.has(x.id):true))
  if(bySource){
    rows.sort((a,b)=>{
      const ra=primaryRef(a,sf,m.book.pack.sources),rb=primaryRef(b,sf,m.book.pack.sources)
      return (ra?.group??a.group)-(rb?.group??b.group)||(ra?.order??a.order)-(rb?.order??b.order)||a.id.localeCompare(b.id)
    })
  }
  return rows
}
