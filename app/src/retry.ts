import {practiceChoice} from './choices.ts'
import {knowledgeBank} from './quizBank.ts'
import type {Bank,Question} from './demo/drills.ts'
import type {Place} from './model.ts'
import type {Run} from './drillSession.ts'
import {canonical,type StudyModel} from './pack.ts'

export function equivalent(a:Question,b:Question){
  return a.deckId===b.deckId&&a.itemId===b.itemId&&(a.localId??a.id)===(b.localId??b.id)&&a.senseId===b.senseId&&
    a.skill===b.skill&&a.direction===b.direction&&a.rule===b.rule&&a.form===b.form&&canonical(a.answers.slice().sort())===canonical(b.answers.slice().sort())&&a.signature===b.signature&&a.approved&&b.approved
}
export function currentQuestion(run:Run|undefined,id:string,bank:Bank){
  const old=run?.questions.find(q=>q.id===id)
  const current=old&&knowledgeBank(bank,[old]).find(q=>equivalent(old,q))
  return current&&practiceChoice(current)
}
export function origin(q:Question,old:Place){
  if(!q.origins)return old
  return q.origins.find(x=>x.anchor===old.anchor&&x.sentence===old.sentence&&x.activity===old.activity)
    ??q.origins.find(x=>x.anchor===old.anchor)??q.origins.find(x=>x.sentence===old.sentence&&x.activity===old.activity)??q.origins[0]
}
export function safeFrom(m:StudyModel,old?:Place){
  if(!old||old.deck!==m.deck.id||old.lesson!==m.deck.lesson.id)return
  if(old.item){
    const found=m.places.get(old.item)?.find(x=>x.anchor===old.anchor&&x.sentence===old.sentence&&x.activity===old.activity)
    return found?old:undefined
  }
  if(!old.anchor&&m.book.pack.activities.some(a=>a.id===old.activity&&a.lines.some(l=>l.id===old.sentence)))return old
}
export const exact=(a:unknown,b:unknown)=>canonical(a)===canonical(b)
