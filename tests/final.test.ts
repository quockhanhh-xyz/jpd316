import {test} from 'node:test'
import assert from 'node:assert/strict'
// @ts-expect-error independent demo data
import {example} from './packFixture.mjs'
import {validatePack,studyModel} from '../app/src/pack.ts'
import {changes} from '../app/src/books.ts'
import {planMix} from '../app/src/mix.ts'
import {standard} from '../app/src/drillPlan.ts'
import {backupLimit,validateBackup} from '../app/src/backup.ts'
const model=async (id:string)=>studyModel((await changes(validatePack(example(1,id)))).resolve({}))
test('Ghép có thể đổi đại diện, tránh trùng cả hai phía',async()=>{
 const [a,b]=await Promise.all(['lake','hill'].map(model))
 const row=(m:typeof a,prompt:string,answer:string)=>({...m.bank.find(q=>q.skill==='reading')!,prompt,answers:[answer],id:m.deck.id+prompt,task:'Đọc trong cụm '+prompt+(answer==='うん'||answer==='から'?'の中':'の色')})
 a.bank=[row(a,'空','そら'),row(a,'雲','くも')]
 b.bank=[row(b,'空','から')]
 for(const models of [[a,b],[b,a]])for(const seed of [0,1961,17,34567]){
  const {questions}=planMix(models,{...standard,mode:'match',direction:'reading',count:2},[],[],seed)
  assert.equal(new Set(questions.map(q=>q.deckId)).size,2)
  assert.equal(new Set(questions.map(q=>q.prompt)).size,2)
 }
 a.bank=[row(a,'雲','くも'),row(a,'蜘蛛','くも'),row(a,'雲','うん')]
 assert.equal(planMix([a],{...standard,mode:'match',direction:'reading'},[],[],0).questions.length,2)
})
test('Cùng chữ, cùng nhiệm vụ chỉ hỏi một lần, riêng nghĩa theo ngữ cảnh vẫn hỏi được',async()=>{
 const [a,b]=await Promise.all(['lake','hill'].map(model))
 for(const m of [a,b])m.bank=[{...m.bank.find(q=>q.skill==='meaning')!,prompt:'明',task:'Nghĩa trong 明るい',answers:[m===a?'sáng':'sáng sủa']}]
 assert.equal(planMix([a,b],standard,[],[],0).questions.length,1)
 b.bank[0].task='Nghĩa trong 明日'
 assert.equal(planMix([a,b],standard,[],[],0).questions.length,2)
})
test('Không nhận bản cứu qua đường JSON chuẩn',async()=>{
 const deck=(await model('lake')).deck
 await assert.rejects(validateBackup('x'.repeat(backupLimit+1),deck))
})
