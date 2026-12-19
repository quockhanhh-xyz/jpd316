import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
// @ts-expect-error Shared browser fixture
import {example} from './packFixture.mjs'
import {changes} from '../app/src/books.ts'
import {studyModel,historicalModel,validatePack,type Unit} from '../app/src/pack.ts'
import {standard,pool} from '../app/src/drillPlan.ts'
import {createRun} from '../app/src/drillSession.ts'
import {activeRun,runScope,member,setSchema,validateSets,category,folded} from '../app/src/studySets.ts'
import {entryNotes,notes,instructional} from '../app/src/learningText.ts'

const fixture=async()=>(await changes(validatePack(example()))).resolve({})
test('Cùng mục trong hai bộ chỉ tham chiếu một nghĩa, một khóa',async()=>{
 const m=studyModel(await fixture())
 const set={id:crypto.randomUUID(),name:'Ôn thi',rev:0,updated:1,members:[member(m,m.units[0])]}
 const other={...set,id:crypto.randomUUID(),name:'Tuần này'}
 assert.doesNotThrow(()=>validateSets([set,other],[],[m]))
 assert.throws(()=>validateSets([set,{...other,name:'ÔN THI'}],[],[m]))
 assert.throws(()=>validateSets([{...set,members:[{...set.members[0],sense:'bad'}]}],[],[m]))
 assert.throws(()=>validateSets([set],[{...set,id:crypto.randomUUID(),index:0,back:false,reverse:false,scope:other.id}],[m]))
 assert.equal(folded('  ÔN THI '),'ôn thi')
 for(const name of ['',' ', 'a'.repeat(61)])assert.equal(setSchema.safeParse({...set,name}).success,false)
 assert.equal(setSchema.safeParse({...set,members:[...set.members,...set.members]}).success,false)
})
test('Thiếu confirmed vẫn học được, sửa riêng chỉ cách ly đáp án bị ảnh hưởng',async()=>{
 const b=await fixture()
 assert.deepEqual(b.confirmed,{})
 const x=b.pack.items[0]
 for(const field of ['vi','kana','note'] as const){
  const value=field==='vi'?'bông hoa':field==='kana'?'か':'ghi riêng'
  const model=studyModel({...b,edits:[{item:x.id,sense:x.sense,base:field==='note'?'':x[field],field,value,at:1,rev:1,deleted:false}]})
  for(const q of model.bank.filter(q=>q.itemId===x.id)){
   const allowed=!(field==='vi'&&q.skill==='meaning'||field==='kana'&&q.skill==='reading')
   assert.equal(q.approved,allowed)
   assert.equal([...model.cards.values()].find(c=>c.question===q.id)?.blocked,!allowed)
   assert.equal(pool(model.bank,standard).some(v=>v.id===q.id),allowed)
  }
 }
})
test('Phiên cũ và khóa luyện độc lập với thứ tự, bộ lọc và số lượng',async()=>{
 const m=historicalModel(await fixture())
 const story=m.bank.find(q=>q.skill==='story')!,q=m.bank.find(q=>q.skill==='reading')!
 assert.equal(activeRun(createRun([story],standard,m.deck,1)),false)
 assert.equal(pool(m.bank,standard).some(q=>q.skill==='story'),false)
 const r=createRun([story,q],standard,m.deck,2)
 assert.equal(activeRun(r),true)
 assert.equal(activeRun({...r,cancelled:true}),false)
 assert.equal(runScope(r),runScope({...r,filter:{...standard,count:10,current:q.itemId}}))
 assert.notEqual(runScope(r),runScope({...r,filter:{...standard,quiz:true}}))
 assert.notEqual(runScope(r),runScope({...r,filter:{...standard,collection:'stars'}}))
 const multi={...r,editions:{a:'1',b:'2'}}
 assert.equal(runScope(multi),runScope({...multi,editions:{b:'2',a:'1'}}))
 assert.notEqual(runScope(multi),runScope({...multi,editions:{a:'1',b:'2',c:'3'}}))
})
test('Ghi chú từ vựng hiện một lần và chỉ lấy diễn giải học được',()=>{
 const entries=JSON.parse(readFileSync('course/books/01.json','utf8')).items as Unit[]
 const word=entries.find(x=>x.ja==='天気予報')!
 const grammar=entries.find(x=>x.kind==='grammar')!
 assert.equal(entryNotes(word).wordNote,'予報 dự báo trước, không phải tường thuật thời tiết đã qua.')
 for(const detail of ['',word.usage,word.vi,word.examples[0].vi,'Nguồn: SGK']){
  assert.equal(entryNotes({...word,detail}).wordNote,'')
 }
 const own=entryNotes({...word,detail:'Diễn giải cá nhân',why:'Diễn giải cá nhân',contrast:'Dễ nhầm'})
 assert.deepEqual(own,{wordNote:'Diễn giải cá nhân',extra:['Dễ nhầm']})
 assert.deepEqual(entryNotes(grammar),{wordNote:'',extra:notes(grammar,'')})
})
test('20 bài giữ cả mục tra cứu và chỉ đọc, ẩn chú thích biên tập đã đối chiếu',()=>{
 const dir='course/books/'
 const files=readdirSync(dir).filter(n=>n.endsWith('.json'))
 assert.equal(files.length,20)
 const count={word:0,grammar:0,kanji:0}
 const source=/SGK|Workbook|trang (?:in )?\d|Sách Kanji Tập|KANJIDIC|nguồn PDF/iu
 for(const file of files){
  const rows=JSON.parse(readFileSync(dir+file,'utf8')).items as Unit[]
  for(const x of rows){
   count[category(x)]++
   for(const t of notes(x,''))assert.doesNotMatch(t,source,x.id)
   for(const q of x.targets)for(const d of q.distractors)assert.doesNotMatch(instructional(d.why),source,x.id)
  }
 }
 assert.deepEqual(count,{word:4082,grammar:259,kanji:1065})
 assert.equal(instructional('Biên tập bài.'),'Biên tập bài.')
})
