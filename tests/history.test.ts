import {test} from 'node:test'
import assert from 'node:assert/strict'
// @ts-expect-error Shared browser fixture.
import {example} from './packFixture.mjs'
import {changes} from '../app/src/books.ts'
import {validatePack,studyModel,patched,canonical,type Book} from '../app/src/pack.ts'
import {standard} from '../app/src/drillPlan.ts'
import {createRun} from '../app/src/drillSession.ts'
import {currentQuestion,origin} from '../app/src/retry.ts'
import {compress,rebuild} from '../app/src/history.ts'

const base=async()=>(await changes(validatePack(example()))).resolve({})
test('Bản gọn dựng từng lần thêm, xóa, sắp thứ tự và quay lại',async()=>{
 const a=await base()
 const edit={item:a.pack.items[0].id,sense:a.pack.items[0].sense,field:'note' as const,base:'',value:'note',at:Date.now(),rev:1,deleted:false}
 const b:Book={...a,rev:2,stamp:crypto.randomUUID(),confirmed:{first:'a'},edits:[edit,{...edit,field:'vi',base:a.pack.items[0].vi}]}
 const c:Book={...b,rev:3,stamp:crypto.randomUUID(),confirmed:{second:'b'},edits:b.edits.slice().reverse()}
 const d=(await changes(validatePack(example(2)),c)).resolve({})
 const e=(await changes(a.pack,d,true)).resolve({})
 const all=[a,b,c,d,e],rows=compress(all)
 assert.equal(rows.filter(x=>x.pack).length,2)
 assert.equal(canonical(rebuild(rows,true)),canonical(all))
 assert.throws(()=>rebuild(rows.filter(x=>x.rev!==2),true))
 assert.throws(()=>rebuild(rows.map(x=>x.rev===2?{...x,parent:e.stamp}:x),true))
})
test('Đảo thứ tự, mất neo, tách, gộp, mất mục và đổi nghĩa chỉ chặn câu liên quan',async()=>{
 const a=await base(),m=studyModel(a),old=[m.bank[0],m.bank[2]]
 const r=createRun(old,standard,m.deck,1)
 const p=validatePack(example(2))
 p.items.reverse()
 p.activities[0].lines[0].parts[1].anchor='new-anchor'
 const next=studyModel({...a,pack:validatePack(p)})
 const q=currentQuestion(r,old[0].id,next.bank)!
 assert.equal(origin(q,r.contexts[q.id]).anchor,'new-anchor')
 p.activities[0].lines[0].parts=[{text:p.activities[0].lines[0].ja}]
 assert.equal(origin(studyModel({...a,pack:p}).bank.find(x=>x.id===q.id)!,r.contexts[q.id]).anchor,'ref-0')
 const item=p.items.pop()!
 p.items[0].derivedFrom=[item.id]
 p.items[2].derivedFrom=[item.id,p.items[1].id]
 const changeset=await changes(validatePack(p),a)
 assert.deepEqual(changeset.split,[item.id])
 assert.equal(changeset.merged.length,1)
 const altered=studyModel(changeset.resolve({}))
 assert.equal(currentQuestion(r,q.id,altered.bank),undefined)
 assert.ok(currentQuestion(r,old[1].id,altered.bank))
 p.items.push({...item,sense:'different'})
 assert.equal(currentQuestion(r,q.id,studyModel({...a,pack:p}).bank),undefined)
 assert.equal(r.contexts[q.id].anchor,'red')
})
test('Không áp ruby cũ khi người học sửa câu và chặn cách đọc sai đoạn',async()=>{
 const p=(await base()).pack
 const x=p.items[0]
 x.examples=[{ja:'花',vi:'hoa',parts:[{text:'花',kana:'はな'}]}]
 assert.ok(validatePack(p))
 const result=patched(x,[{item:x.id,sense:x.sense,field:'example',base:'花',value:'庭',at:Date.now(),rev:1,deleted:false}])
 assert.equal(result.examples[0].parts,undefined)
 x.examples[0].parts![0].text='庭'
 assert.throws(()=>validatePack(p))
})
