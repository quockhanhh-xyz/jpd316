import {linkChoice} from './choices.ts'
import {alternateWriting,scopeWord,writingQuestions} from './writing.ts'
import {reverseChoices} from './quizBank.ts'
import {pairs} from './pairs.ts'
import {frontTask} from './pack.ts'
import type {Question,Bank} from './demo/drills.ts'
import type {StudyModel} from './pack.ts'
import type {Run} from './drillSession.ts'
import {normalize} from './grade.ts'
import {issueKey,pool,shuffled,type Filter} from './drillPlan.ts'
import {emptySourceFilter,hasSourceFilter,questionMatchesFilter,type SourceFilter} from './sourceFilters.ts'

export function scopedQuestion(q:Question):Question{
  if(q.localId)return q
  return linkChoice(q,scopeWord(q,{...q,localId:q.id,id:q.deckId+'/'+q.id,...q.writtenFrom?{writtenFrom:q.deckId+'/'+q.writtenFrom}:{}}))
}
export const sourceStamp=(r:Run|undefined,id:string)=>r?.editions?.[id]??r?.edition
export const bookNumber=(q:Question)=>q.deckId.replace(/^jp-l/,'')
const clean=(s:string)=>normalize(s,true).replace(/\s+/g,' ').trim().toLowerCase()
export const goal=(q:Question)=>q.group==='story'?q.deckId+'/'+(q.localId??q.id):
 JSON.stringify([q.skill,q.direction,clean(frontTask(q)),clean(q.prompt),q.skill==='reading'?q.answers.map(clean).sort():null])

export function mixedBank(models:StudyModel[]){
  return models.flatMap(m=>m.bank.map(scopedQuestion))
}
export function sources(rows:Bank,models:StudyModel[]){
  const ids=new Set(rows.map(q=>q.deckId))
  const map=Object.fromEntries(models.filter(m=>ids.has(m.deck.id)).map(m=>[m.deck.id,m.book.stamp]))
  if(Object.keys(map).length!==ids.size)throw Error('Thiếu phiên bản nguồn.')
  return map
}
export function planMix(models:StudyModel[],f:Filter,stars:string[],weak:string[],seed:number,sf:SourceFilter=emptySourceFilter){
  const activeSource=hasSourceFilter(sf)
  const byDeck=shuffled(models,seed).map(m=>{
    const candidates=f.scope==='weak'&&f.mode==='guide'?m.bank.concat(reverseChoices(m.bank),m.bank.flatMap(writingQuestions)):m.bank
    const bank=activeSource?candidates.filter(q=>questionMatchesFilter(q,m,sf)):candidates
    const rows=shuffled(pool(bank,f,stars,weak,true),seed+17)
    return {id:m.deck.id,rows:rows.sort((a,b)=>Number(weak.includes(issueKey(b)))-Number(weak.includes(issueKey(a))))}
  })
  const report=(questions:Bank,available:number)=>({available,questions,parts:models.map(m=>({
    id:m.deck.id,candidates:byDeck.find(b=>b.id===m.deck.id)!.rows.length,
    count:questions.filter(q=>q.deckId===m.deck.id).length
  }))})
  if(f.mode==='match'){
    const edges=byDeck.flatMap(b=>b.rows)
    const chosen=pairs(edges,f.count)
    return report(chosen.map(scopedQuestion),edges.length)
  }
  // Assign one independent goal per deck where possible before distributing extras.
  const owners=new Map<string,typeof byDeck[number]>(),first=new Map<string,Question>()
  const visit=(b:typeof byDeck[number],seen:Set<string>):boolean=>{
    for(const q of b.rows){
      const key=goal(q)
      if(seen.has(key))continue
      seen.add(key)
      const prev=owners.get(key)
      if(!prev||visit(prev,seen)){
        owners.set(key,b);first.set(b.id,q);return true
      }
    }
    return false
  }
  for(const b of byDeck)visit(b,new Set())
  const queue=byDeck.map(({id,rows})=>{
    const sorted=first.has(id)?[first.get(id)!,...rows.filter(q=>q!==first.get(id))]:rows
    const items=new Set<string>(),head:Bank=[],tail:Bank=[]
    for(const q of sorted){
      const item=q.group==='story'?q.id:q.itemId
      if(items.has(item))tail.push(q)
      else {head.push(q);items.add(item)}
    }
    return {id,head,tail}
  })
  const used=new Set<string>(),accepted:Bank=[]
  for(const key of ['head','tail'] as const){
    let more=true
    while(more){
      more=false
      for(const part of queue){
        while(part[key].length){
          const q=part[key].shift()!
          const a=goal(q)
          if(used.has(a))continue
          used.add(a)
          accepted.push(scopedQuestion(q));more=true;break
        }
      }
    }
  }
  const sorted=f.mode==='write'&&f.skill==='parallel'?alternateWriting(accepted):accepted
  return report(sorted.slice(0,f.count||sorted.length),sorted.length)
}
