import type {Bank,Question} from './demo/drills.ts'
import {pool,shuffled,standard,type Filter} from './drillPlan.ts'
import {reverseChoices} from './quizBank.ts'
import {hasSourceFilter,primaryRef,type SourceFilter} from './sourceFilters.ts'
import type {StudyModel} from './pack.ts'

export const directions={forward:'Nhật → Việt',reverse:'Việt → Nhật',both:'Cả hai chiều'}
export type Direction=keyof typeof directions
export const counts=[5,10,20,30,50,0]
export function quizAnchors(m:StudyModel,source:SourceFilter){
  if(!hasSourceFilter(source))return
  const matches=new Map<string,string>()
  for(const unit of m.units){
    const ref=primaryRef(unit,source,m.book.pack.sources)
    if(ref)matches.set(unit.id,ref.id)
  }
  return matches
}

export function quizRows(bank:Bank,f:Filter=standard,stars:string[]=[],weak:string[]=[],anchors?:Map<string,string>){
  const filter={...f,quiz:true}
  // Derive verified distractors from the entire lesson, then filter question targets
  // before pool deduplicates equivalent goals. Even one item can be quizzed in reverse.
  const select=(rows:Bank)=>pool(anchors?rows.filter(q=>anchors.has(q.itemId)):rows,filter,stars,weak)
  return {forward:select(bank),reverse:select(reverseChoices(bank))}
}

export function planQuiz(rows:ReturnType<typeof quizRows>,direction:Direction,count:number,seed:number){
  const forward=shuffled(rows.forward,seed),reverse=shuffled(rows.reverse,seed+79)
  if(direction!=='both'){
    const list=direction==='forward'?forward:reverse
    return list.slice(0,count||list.length)
  }
  const n=Math.min(count||Infinity,forward.length+reverse.length)
  const back=Math.max(n-forward.length,Math.min(reverse.length,Math.floor(n/2)))
  const word=(q:Question)=>q.direction==='vi-ja'?q.answers[0]:q.prompt
  const chosen=reverse.slice(0,back)
  const used=new Set(chosen.map(word))
  // Prefer unseen terms. For "all" the second direction comes in a later pass.
  forward.sort((a,b)=>Number(used.has(word(a)))-Number(used.has(word(b))))
  const first:Bank=[],second:Bank=[],seen=new Set<string>()
  for(const q of shuffled([...chosen,...forward.slice(0,n-back)],seed+139)){
    const term=word(q)
    if(seen.has(term))second.push(q)
    else {first.push(q);seen.add(term)}
  }
  const order=new Map(first.map((q,i)=>[word(q),i]))
  second.sort((a,b)=>order.get(word(a))!-order.get(word(b))!)
  // A word and a Kanji entry can share the same spelling. Spread all of
  // their extra occurrences, even when they fall at the end of the quiz.
  for(const q of second){
    let i=first.length
    while(i>0&&first.slice(Math.max(0,i-2),i+2).some(x=>word(x)===word(q)))i--
    first.splice(i,0,q)
  }
  return first
}
