import {catalogFor,flashcards,project,role} from '../app/src/learningCatalog.ts'
import {rules} from '../app/src/learningRules.ts'
import {officialChoice,practiceChoice,optionKey} from '../app/src/choices.ts'
import {normalizeQuery} from '../app/src/librarySearch.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {changes} from '../app/src/books.ts'
import {studyModel,validatePack} from '../app/src/pack.ts'
import {searchLibrary} from '../app/src/librarySearch.ts'

async function lesson(n:number){
 const pack=validatePack(JSON.parse(readFileSync('course/books/'+String(n).padStart(2,'0')+'.json','utf8')))
 return studyModel((await changes(pack)).resolve({}))
}
const one=await lesson(1),five=await lesson(5)
for(const [m,query] of [[one,'そうです'],[five,'津波']] as const){
 test('One library concept for '+query,()=>{
  const result=searchLibrary([m],undefined,{query})
  assert.equal(result.hits.filter(h=>h.unit.ja===query).length,1)
 })
}
test('Equivalent input for the lesson 1 interval pattern',()=>{
 for(const query of ['から…にかけて','から...にかけて','から〜にかけて','から～にかけて','からにかけて']){
  assert.deepEqual(searchLibrary([one],undefined,{query,kind:'grammar'}).hits.map(h=>h.unit.ja),['〜から〜にかけて'])
 }
})

const models=await Promise.all(Array.from({length:20},(_,i)=>i===0?one:i===4?five:lesson(i+1)))
test('20 verified editions: every source ID is reachable and each graded item stays independent',()=>{
 let words=0,questions=0,choices=0,total=0,lookups=0
 for(const [i,m] of models.entries()){
  const c=catalogFor(m),ruleset=rules[m.book.id]
  assert.equal(m.book.hash,ruleset.hash)
  const raw=m.book.pack.items
  total+=raw.length
  lookups+=raw.filter(x=>x.kind==='lookup').length
  const linked=ruleset.groups.flat()
  assert.equal(linked.length,new Set(linked).size)
  for(const id of ruleset.supplement)assert.equal(c.byId.get(id)?.kind,'lookup')
  for(const ids of ruleset.groups){
   assert.ok(ids.length>1)
   for(const id of ids){
    const u=c.byId.get(id)!
    assert.equal(c.concept(u).main.id,ids[0])
    if(id!==ids[0])assert.equal(u.targets.length,0)
   }
  }
  assert.equal(c.missingWorkbook,i>=12)
  const visible:string[]=[]
  for(const tab of ['word','grammar','kanji'] as const){
   for(const extra of [false,true]){
    const list=c.units(tab,extra),rows=project(m,list)
    assert.equal(new Set(rows.map(r=>r.key)).size,rows.length)
    assert.deepEqual(flashcards(list.map(x=>({x,m}))).map(e=>e.x.id),rows.map(r=>r.unit.id))
    for(const r of rows){
     assert.ok(r.matched.every(x=>c.location(x).tab===tab&&c.location(x).extra===extra))
     visible.push(...r.matched.map(x=>x.id))
    }
    if(!extra)assert.deepEqual(rows.map(r=>r.unit.id),raw.filter(x=>x.kind===tab).map(x=>x.id))
    else assert.equal(rows.flatMap(r=>r.eligible).length,0)
   }
  }
  assert.deepEqual(visible.sort(),raw.map(x=>x.id).sort())
  const main=raw.filter(x=>x.kind==='word')
  words+=main.length
  for(const x of main){
   const results=searchLibrary([m],undefined,{query:x.ja}).hits
   assert.ok(results.some(h=>h.unit.id===x.id))
   const approved=m.bank.filter(q=>q.approved&&q.itemId===x.id)
   assert.deepEqual(approved.map(q=>q.id),x.targets.filter(t=>t.checked).map(t=>t.id))
   questions+=approved.length
  }
  for(const q of m.bank.filter(q=>q.approved&&officialChoice(q))){
   const options=practiceChoice(q)!.options
   assert.equal(options.length,4)
   assert.equal(new Set(options.map(o=>optionKey(o.text))).size,4)
   choices++
  }
 }
 assert.deepEqual({total,words,lookups,questions,choices},{total:5406,words:1713,lookups:2369,questions:3534,choices:2798})
})
test('A Workbook reference alone never grants primary training, even if a different source has a star',()=>{
 const xs=five.units.filter(x=>x.ja==='津波'&&x.kind!=='read')
 const [primary,,wb]=xs
 const rows=project(five,xs.slice().reverse(),['jp-l05/'+wb.id])
 assert.equal(rows.length,1)
 assert.equal(rows[0].unit,primary)
 assert.equal(rows[0].starred,true)
 assert.deepEqual(rows[0].eligible,[primary])
 assert.equal(five.bank.filter(q=>q.itemId===primary.id&&q.approved).length,3)
 assert.deepEqual(project(five,[wb])[0].eligible,[])
 assert.equal(project(five,[wb])[0].unit,wb)
 const archived=studyModel({...five.book,archived:[primary.id]})
 const hit=searchLibrary([archived],undefined,{query:'津波'}).hits[0]
 assert.equal(hit.unit.kind,'lookup')
 assert.ok(hit.lookupOnly)
 const custom=studyModel({...five.book,hash:'0'.repeat(64)})
 assert.equal(project(custom,custom.units.filter(x=>x.ja==='津波')).length,4)
 const own=studyModel({...five.book,edits:[{item:wb.id,sense:wb.sense,field:'vi',value:'Nghĩa riêng',at:1,rev:1,base:wb.vi,deleted:false}]})
 assert.equal(project(own,own.units.filter(x=>x.ja==='津波')).length,2)
})
test('Keep homographs, suffixes, readings, contexts and lesson boundaries distinct',()=>{
 const hits=(query:string)=>searchLibrary(models,undefined,{query}).hits.filter(h=>h.unit.ja===query)
 assert.deepEqual(hits('品').filter(h=>h.unit.kind==='word').map(h=>h.unit.kana),['ひん','しな'])
 assert.deepEqual(hits('かける').filter(h=>['jp-l03','jp-l08'].includes(h.deckId)).map(h=>h.unit.vi).sort(),['cất lời bắt chuyện','gây phiền','thắt nơ'].sort())
 for(const ja of ['大〜','〜室','〜名様','〜ほど','〜でございます'])assert.ok(hits(ja).some(h=>role(h.model,h.unit)==='Từ chính'))
 const sou=one.units.filter(x=>x.ja==='そうです')
 const other={...sou[0],id:'personal-example',sense:'another',vi:'Nghĩa riêng'}
 const model=studyModel({...one.book,personal:[other]})
 assert.equal(project(model,model.units.filter(x=>x.ja===other.ja)).length,2)
 const pattern=project(one,sou)
 assert.equal(pattern.length,1)
 assert.equal(pattern[0].matched.length,5)
 assert.equal(pattern[0].eligible.length,0)
 assert.equal(role(one,pattern[0].unit),'Mẫu bổ sung')
 assert.notEqual(normalizeQuery('が'),normalizeQuery('か'))
 assert.notEqual(normalizeQuery('しょ'),normalizeQuery('しよ'))
 assert.notEqual(normalizeQuery('コー'),normalizeQuery('コ'))
})
