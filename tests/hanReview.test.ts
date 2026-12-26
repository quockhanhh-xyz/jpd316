import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scopedQuestion,sources} from '../app/src/mix.ts'
import type {Question} from '../app/src/demo/drills.ts'
import {readFileSync} from 'node:fs'
import {studyModel} from '../app/src/pack.ts'
import {quizRows} from '../app/src/quizPlan.ts'
import {writingQuestions} from '../app/src/writing.ts'
import {parseIndex} from '../app/src/included.ts'
import {standard} from '../app/src/drillPlan.ts'
import {createRun} from '../app/src/drillSession.ts'
import {questionReading,scheduledReading} from '../app/src/hanAnswer.ts'
const json=(x:string)=>JSON.parse(readFileSync(x,'utf8'))
const ms=parseIndex(json('course/index.json')).lessons.map(l=>studyModel({pack:json('course/books/'+String(l.number).padStart(2,'0')+'.json'),hash:l.hash,id:l.id,rev:1,at:1,stamp:crypto.randomUUID(),edits:[],personal:[],archived:[],confirmed:{}}))
const m=ms[0],a=m.units.find(x=>x.ja==='参加費')!,{forward:f,reverse:b}=quizRows(m.bank)

const fee=f.find(q=>q.itemId===a.id)!
const run=(rows:Question[])=>({...createRun(rows,{...standard,mode:'cards'},m.deck,3),edition:m.book.stamp})

test('HV-03 · each approved question, writing derivation, historical choice and scheduled skill resolves against its own unit',()=>{
 const counts=[0,0]
 let readings=0,scheduled=0,writes=0
 for(const source of ms){
  const {forward,reverse}=quizRows(source.bank)
  counts[0]+=forward.length
  counts[1]+=reverse.length
  const derived=source.bank.flatMap(writingQuestions)
  writes+=derived.length
  for(const items of [[...forward,...reverse,...derived],source.bank]){
   const r={...createRun(items,{...standard,mode:'cards'},source.deck,1),edition:source.book.stamp}
   const snapshot=JSON.stringify(r)
   for(const q of r.questions){
    const x=source.units.find(u=>u.id===q.itemId)
    const expected=q.approved&&x?.kind==='word'?source.hanViet(x):undefined
    const got=questionReading(r,q,ms)
    assert.equal(got?.reading.text,expected?.text,q.id)
    if(got){
     assert.equal(got.word,x)
     if(items!==source.bank)readings++
    }
   }
   assert.equal(JSON.stringify(r),snapshot)
  }
  for(const t of source.cards.values()){
   const data=scheduledReading(t,ms)
   const x=source.units.find(u=>u.id===t.item.id)
   assert.equal(data?.reading.text,x&&!t.blocked?source.hanViet(x)?.text:undefined,t.id)
   if(data)scheduled++
  }
 }
 assert.deepEqual(counts,[2798,2517])
 assert.deepEqual([writes,readings,scheduled],[6168,8196,3703])
})

test('HV-03 · mismatched sense, ID, stamp, direction, prompt, signature, edited units, filtered and mixed runs fail closed',()=>{
 const one=run([fee])
 for(const bad of [{itemId:m.units[1].id},{senseId:'moved'},{direction:'vi-ja' as const},{prompt:'参加'},{signature:'different'},
  {localId:fee.id},{deckId:ms[1].book.id},{approved:false},{answers:['khác']},{writtenFrom:fee.id}]){
  assert.equal(questionReading(one,{...fee,...bad},ms),undefined)
 }
 for(const edition of [undefined,'unavailable',ms[1].book.stamp])assert.equal(questionReading({...one,edition},fee,ms),undefined)
 const modified=studyModel({...m.book,edits:[{item:a.id,sense:a.sense,field:'vi',value:'khác',base:a.vi,at:1,deleted:false,rev:1}]})
 assert.equal(questionReading(one,fee,[modified]),undefined)
 const other=ms[1].bank.find(q=>q.group==='word'&&q.approved&&ms[1].hanViet(ms[1].units.find(x=>x.id===q.itemId)!))!
 const rev=b.find(q=>q.itemId===a.id)!
 for(const row of [fee,rev,...writingQuestions(m.bank.find(x=>x.id===fee.id)!)]){
  const rows=[row,other].map(scopedQuestion)
  const mixed={...createRun(rows,{...standard,mode:'cards'},m.deck,1),editions:sources(rows,ms)}
  assert.equal(questionReading(mixed,rows[0],ms)?.reading.text,'THAM GIA PHÍ')
  assert.equal(questionReading(mixed,rows[1],ms)?.word.id,other.itemId)
  assert.equal(questionReading(mixed,{...rows[0],writtenFrom:'other'},ms),undefined)
  assert.equal(questionReading({...mixed,editions:{[m.deck.id]:ms[1].book.stamp}},rows[0],ms),undefined)
 }
 const t=[...m.cards.values()].find(c=>c.item.id===a.id)!
 for(const bad of [{blocked:true},{term:'参加'},{hidden:true},{semantic:'changed'},{item:{...t.item}},{answer:'changed'}]){
  assert.equal(scheduledReading({...t,...bad},ms),undefined)
 }
})

test('HV-03 · character hints convey the intended sense independently of the stored syllable',()=>{
 for(const [ja,hints] of [
  ['参加費',['tham dự','thêm','chi phí']],
  ['完成する',['trọn vẹn','thành tựu']],
  ['事前予約',['việc','trước','trước','hẹn']]
 ] as const){
  const x=m.units.find(u=>u.ja===ja)!
  assert.deepEqual(m.hanViet(x)?.parts.map(p=>p.meaning),hints)
 }
})
