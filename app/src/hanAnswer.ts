import type {Question} from './demo/drills.ts'
import type {Run} from './drillSession.ts'
import type {StudyModel,Unit} from './pack.ts'
import type {Template} from './reviewCards.ts'
import {equivalent} from './retry.ts'
import {reverseChoices} from './quizBank.ts'
import {writingQuestions} from './writing.ts'

// Reconstruct only official goals. Options, submitted text and neighbouring items are never keys.
const indexes=new WeakMap<StudyModel,Map<string,Question>>()
function questions(m:StudyModel){
  let rows=indexes.get(m)
  if(!rows){
    rows=new Map([...m.bank,...reverseChoices(m.bank),...m.bank.flatMap(writingQuestions)].map(q=>[q.id,q]))
    indexes.set(m,rows)
  }
  return rows
}

export function readingFor(m:StudyModel,word:Unit,models:StudyModel[]){
  const reading=m.hanViet(word,{stamp:m.book.stamp,models})
  if(reading)return {word,reading,models,key:[m.book.id,m.book.stamp,word.id,word.sense].join('/')}
}
export type AnswerReading=NonNullable<ReturnType<typeof readingFor>>

export function questionReading(r:Run,q:Question,models:StudyModel[]){
  if(!q.origins||q.group!=='word'||!q.approved||r.cancelled||r.version!=='pack-1')return
  const stamp=r.editions?r.editions[q.deckId]:r.edition
  if(!stamp||r.contexts[q.id]?.deck!==q.deckId||r.contexts[q.id]?.item!==q.itemId)return
  const m=models.find(s=>s.deck.id===q.deckId&&s.book.stamp===stamp)
  if(!m)return
  const prefix=r.editions?q.deckId+'/':''
  const original=questions(m).get(q.localId??q.id)
  if(!original||q.id!==prefix+original.id||q.localId!==(prefix?original.id:undefined)||
    q.writtenFrom!==(original.writtenFrom?prefix+original.writtenFrom:undefined)||
    original.group!==q.group||original.prompt!==q.prompt||!equivalent(original,q))return
  const x=m.units.find(u=>u.kind==='word'&&u.id===original.itemId&&u.sense===original.senseId)
  if(x)return readingFor(m,x,models)
}

export function scheduledReading(t:Template,models:StudyModel[]){
  if(t.item.kind!=='word'||t.blocked||t.duplicate||t.hidden)return
  const m=models.find(s=>s.cards.has(t.id)),original=m?.cards.get(t.id)
  if(!m||!original||original.blocked||original.item!==t.item||original.semantic!==t.semantic||
    original.question!==t.question||original.version!==t.version||original.term!==t.term||
    original.skill!==t.skill||original.front!==t.front||original.answer!==t.answer)return
  const x=m.units.find(u=>u.kind==='word'&&u.id===t.item.id&&u.ja===t.term)
  if(x)return readingFor(m,x,models)
}
