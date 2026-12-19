import assert from 'node:assert/strict'
import {test} from 'node:test'
// @ts-expect-error Shared independent browser fixture
import {example} from './packFixture.mjs'
import {validatePack,studyModel} from '../app/src/pack.ts'
import {changes} from '../app/src/books.ts'
import {planMix,scopedQuestion,sources} from '../app/src/mix.ts'
import {issueKey,standard,targetKey} from '../app/src/drillPlan.ts'
import {createRun,transition} from '../app/src/drillSession.ts'

const garden=async (id:string)=>studyModel((await changes(validatePack(example(1,id)))).resolve({}))
test('Cùng mã cục bộ vẫn có hai ngữ cảnh, sao, lỗi và câu trả lời riêng',async()=>{
 const models=await Promise.all(['orchid','rose'].map(garden))
 for(const order of [models,models.slice().reverse()]){
  const rows=order.map(m=>scopedQuestion(m.bank.find(q=>q.form==='choice'&&q.skill!=='story')!))
  const [a,b]=rows
  assert.equal(a.localId,b.localId)
  assert.notEqual(issueKey(a),issueKey(b))
  assert.notEqual(targetKey(a),targetKey(b))
  let r=createRun(rows,{...standard,mode:'exam'},order[0].deck,2)
  r.editions=sources(rows,models)
  r=transition(r,{type:'draft',value:a.answers[0]})
  r=transition(r,{type:'next'})
  r=transition(r,{type:'draft',value:b.options.find(o=>o.text!==b.answers[0])!.text})
  r=transition(transition(r,{type:'confirm'}),{type:'submit'})
  assert.equal(r.first[a.id].verdict,'right')
  assert.equal(r.first[b.id].verdict,'wrong')
  for(const q of rows)assert.equal(r.contexts[q.id].deck,q.deckId)
 }
})
test('Lọc rỗng, một đích, hai bài, cặp có hai vế khác nhau và không lặp cách đọc',async()=>{
 const models=await Promise.all(['west','north'].map(garden))
 const q=models[0].bank.find(t=>t.skill==='reading')!
 const f={...standard,skill:q.skill}
 assert.equal(planMix([],f,[],[],0).available,0)
 assert.equal(planMix(models,{...f,scope:'weak'},[],[issueKey(q)],2).available,1)
 assert.equal(planMix(models,{...f,scope:'stars'},[targetKey(q)],[],3).available,1)
 assert.equal(planMix(models,{...standard,skill:'gap'},[],[],3).available,0)
 for(let seed=0;seed<100;seed++){
  const rows=planMix(models,f,[],[],seed)
  assert.equal(rows.available,5)
  assert.equal(rows.parts.filter(x=>x.count).length,2)
  assert.deepEqual(rows,planMix(models,f,[],[],seed))
  const m=planMix(models,{...standard,mode:'match'},[],[],seed)
  for(const values of [m.questions.map(q=>q.prompt),m.questions.map(q=>q.answers[0])])assert.equal(new Set(values).size,values.length)
 }
})
test('Năm hoạt động và bốn nhóm từ dùng hai trục độc lập',async()=>{
 const p=validatePack(example())
 p.activities=Array.from({length:5},(_,i)=>{
  const a=structuredClone(p.activities[0])
  if(i){a.id+='-'+i;a.lines[0].id+='-'+i;a.lines[0].parts=[{text:a.lines[0].ja}];a.questions[0].id+='-'+i;a.questions[0].task='Ở luống '+i+', hoa màu gì?'}
  return a
 })
 p.items.forEach((x,i)=>{x.group=x.refs[0].group=i%4+1})
 const m=studyModel((await changes(validatePack(p))).resolve({}))
 assert.equal(m.book.pack.activities.length,5)
 assert.equal(new Set(m.units.map(x=>x.group)).size,4)
})
