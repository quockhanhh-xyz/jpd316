import {sessionBank} from './quizBank.ts'
import type {Attempt,Run,Mistake} from './drillSession.ts'
import {currentQuestion,exact,origin,safeFrom} from './retry.ts'
import {ensure,type StudyModel} from './pack.ts'

// Only rewrite references proved by a previous, independently verified wrong answer.
export function repairReferences(stores:Record<string,unknown[]>,models:Map<string,StudyModel>){
  const runs=stores.runs as Run[],attempts=stores.attempts as Attempt[],errors=stores.mistakes as Mistake[]
  let repaired=0
  for(const r of runs){
    const m=r.edition&&models.get(r.edition)
    if(!m||r.filter.scope!=='errors')continue
    for(const q of r.questions){
      const old=r.contexts[q.id]
      if(!old||!q.origins?.length)continue
      const bad=!q.origins.some(p=>exact(p,old))
      const badFrom=r.from&&!safeFrom(m,r.from)&&r.from.item===old.item
      if(!bad&&!badFrom)continue
      const witness=runs.find(source=>{
        const previous=source.edition&&models.get(source.edition)
        if(!previous||previous.book.id!==m.book.id||previous.book.rev>=m.book.rev)return false
        const prior=source.questions.find(x=>x.id===q.id)
        return prior&&currentQuestion(source,q.id,m.bank)&&exact(prior,sessionBank(previous.bank,[prior]).find(x=>x.id===q.id))&&
          prior.origins?.some(p=>exact(p,bad?old:r.from))&&source.attempts.some(a=>a.question===q.id&&a.verdict==='wrong'&&exact(a.context,bad?old:r.from))&&
          (!badFrom||prior.origins?.some(p=>exact(p,r.from)))
      })
      ensure(witness,'nguồn cũ không có lượt sai tương ứng')
      const next=origin(q,old)
      if(badFrom)r.from=next
      if(bad){
        const records=[...r.attempts,...Object.values(r.first),...attempts,...errors.flatMap(x=>x.events)]
          .filter(a=>a.run===r.id&&a.question===q.id)
        ensure(records.every(a=>exact(a.context,old)),'các bản ghi lượt làm không đồng nhất')
        for(const a of records)a.context=next
        r.contexts[q.id]=next
      }
      repaired++
    }
  }
  return repaired
}
