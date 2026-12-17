import {test} from 'node:test'
import assert from 'node:assert/strict'
// @ts-expect-error Shared browser fixture.
import {example} from './packFixture.mjs'
import {changes,compareField} from '../app/src/books.ts'
import {validatePack,studyModel,consent,packFile,json,type Pack} from '../app/src/pack.ts'
import {standard,issueKey,targetKey} from '../app/src/drillPlan.ts'
import {compatible,createRun} from '../app/src/drillSession.ts'
import {quarantine} from '../app/src/reviewPlan.ts'
import type {Scheduled} from '../app/src/reviewPlan.ts'
import {model,library} from '../app/src/scheduler.ts'
import {grade} from '../app/src/grade.ts'
const make=(v=1,deck?:string):Pack=>validatePack(example(v,deck))
test('Gói học chặn dữ liệu không hợp lệ trước khi ghi',async()=>{
  for(const corrupt of [
    (p:Pack)=>p.items.push(p.items[0]),(p:Pack)=>p.activities[0].lines[0].parts[1].item='missing',
    (p:Pack)=>p.activities[0].lines[0].parts[1].kana='abc',(p:Pack)=>p.items[0].refs[0].places.push({pdf:99,printed:null,side:'left',zone:''}),
    (p:Pack)=>p.items[0].targets[0].answers=['う'],(p:Pack)=>p.items[0].targets[1].distractors[0].text=p.items[0].vi,
    (p:Pack)=>p.items[0].links=['missing'],(p:Pack)=>p.title='<b>abc</b>',(p:Pack)=>p.title='file:///x',
    (p:Pack)=>p.title='https://example.org/',(p:Pack)=>p.title='D:\\path',(p:Pack)=>p.title='javascript:alert(1)'
  ]){
    const p=make();corrupt(p);assert.throws(()=>validatePack(p))
  }
  assert.throws(()=>json('{"__proto__":{}}'))
  assert.throws(()=>validatePack({...make(),schemaVersion:99}))
  await assert.rejects(packFile(new File([new Uint8Array(13*1024*1024)],'big.json')))
  await assert.rejects(packFile(new File(['{'],'error.json')))
})
test('So ba phía, sửa trống và chỉ chấp nhận quyết định tường minh',async()=>{
  for(const [a,b,c,want] of [['a','b','a','accept'],['a','a','c','keep'],['a','b','b','accept'],['a','b','c','conflict'],['a','b','','conflict']])assert.equal(compareField(a,b,c),want)
  const b=(await changes(make())).resolve({})
  b.edits.push({item:'plant-0',field:'detail',sense:'meaning-0',base:b.pack.items[0].detail,value:'',deleted:true,at:Date.now(),rev:1})
  const incoming=await changes(make(2),b)
  assert.equal(incoming.conflicts.length,1)
  assert.throws(()=>incoming.resolve({}))
  const result=incoming.resolve({'plant-0/meaning-0/detail':'ghi riêng'})
  assert.equal(result.edits[0].value,'ghi riêng')
  assert.equal(result.previous,b.stamp)
  assert.ok((await changes(make(2),result)).same)
  await assert.rejects(changes(make(),result))
  await assert.rejects(changes({...make(2),title:'other'},result))
})
test('Hai gói trùng ID, ít thay đổi, mất neo, đổi đáp án, tách và gộp',async()=>{
  const b=(await changes(make())).resolve({})
  const x=b.pack.items[0],t=x.targets[0]
  b.confirmed[t.id]=consent(x,t)
  const a=studyModel(b),other=studyModel((await changes(make(1,'garden-two'))).resolve({}))
  const q=a.bank[0],r=createRun([q],standard,a.deck,7)
  const c=Array.from(a.cards.values())[0]
  assert.notEqual(issueKey(q),issueKey(other.bank[0]))
  assert.notEqual(targetKey(q),targetKey(other.bank[0]))
  assert.ok(!other.cards.has(c.id)&&!c.blocked)
  const p=make(2)
  p.items.reverse()
  p.activities[0].lines[0].parts[1].anchor='other'
  const m=studyModel((await changes(p,b)).resolve({}))
  assert.ok(compatible(r,m.bank,m.deck)&&m.cards.has(c.id))
  const u=p.items.at(-1)!
  u.kana='ばな';u.targets[0].answers=[u.kana]
  p.items[1].derivedFrom=['plant-4','plant-2'];p.items[2].derivedFrom=['plant-4']
  const diff=await changes(p,b)
  assert.equal(diff.split.length,1);assert.equal(diff.merged.length,1)
  const changed=studyModel(diff.resolve({}))
  assert.ok(!compatible(r,changed.bank,changed.deck)&&!changed.cards.has(c.id))
  assert.ok(quarantine({id:c.id,semantic:c.semantic,card:{cardId:c.id},library,model} as Scheduled,changed.cards))
  assert.equal(grade({...q,rule:'kanji',answers:['泳ぐ']},'泳ぐ').verdict,'right')
})
