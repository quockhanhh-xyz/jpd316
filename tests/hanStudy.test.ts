import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {loadDeck} from '../app/src/model.ts'
import {digest,studyModel} from '../app/src/pack.ts'
import {parseIndex} from '../app/src/included.ts'
import {defaults,displayOptions,oldStores,reviewStores,bookStores} from '../app/src/storage.ts'
import {validateBackup} from '../app/src/backup.ts'
import {formatSearchHitDisplay,normalizeQuery,searchLibrary} from '../app/src/librarySearch.ts'
import {filterStudyRows,formatInLessonRow} from '../app/src/studyDisplay.ts'

const read=(path:string)=>JSON.parse(readFileSync(path,'utf8'))
const catalog=parseIndex(read('course/index.json'))
const models=catalog.lessons.map(l=>studyModel({
  pack:read('course/books/'+String(l.number).padStart(2,'0')+'.json'),id:l.id,hash:l.hash,rev:1,stamp:crypto.randomUUID(),
  at:1,edits:[],personal:[],archived:[],confirmed:{}
}))
const model=models[0]
const query=(q:string)=>searchLibrary(models,catalog,{query:q})
const inLesson=(q:string,status='')=>filterStudyRows({model,units:model.units.filter(u=>u.kind==='word'||u.kind==='lookup'),
  query:q,status,deckId:model.deck.id,stars:[],cards:[],errors:[],sf:{source:'',section:'',group:''},
  seen:new Set(),answered:new Set(),needs:new Set(),eligible:new Set()})

test('HV-02 · old settings keep existing switches and get independent defaults',()=>{
  assert.deepEqual(displayOptions(null),defaults)
  const old={vi:false,ruby:false,dark:true,auto:false}
  assert.deepEqual(displayOptions(old),{...old,hanViet:true,hanVietInList:false})
  for(const hanViet of [false,true])for(const hanVietInList of [false,true]){
    assert.deepEqual(displayOptions({...old,hanViet,hanVietInList}),{...old,hanViet,hanVietInList})
  }
})

test('HV-02 · strict display schemas for all backup generations, with and without the optional switches',async()=>{
  const demo=loadDeck(read('app/src/demo/station.json'))
  for(const database of [2,3,4,5,6]){
    const version=Math.max(1,database-2)
    const names=[...oldStores,...database>=3?reviewStores:[],...database>=4?bookStores:[],...database===6?['studySets','flips']:[]]
    async function check(extra:Record<string,unknown>){
      const input={database,version,format:'jpd316-progress',exportedAt:Date.now(),
        display:{dark:true,vi:false,ruby:false,...extra},stores:Object.fromEntries(names.map(n=>[n,[]]))}
      const modern={...input,versions:{},counts:Object.fromEntries(names.map(n=>[n,0]))}
      return validateBackup(JSON.stringify(version===1?input:{...modern,checksum:await digest(modern)}),demo)
    }
    const old=await check({})
    assert.deepEqual(displayOptions(old.display),{...defaults,dark:true,vi:false,ruby:false})
    const flags={hanViet:false,hanVietInList:true}
    if(database===6){
      assert.deepEqual(displayOptions((await check({...flags,auto:false})).display),{...flags,dark:true,vi:false,ruby:false,auto:false})
      assert.equal(displayOptions((await check({hanViet:false})).display).hanVietInList,false)
    }else await assert.rejects(check(flags))
    await assert.rejects(check({hanViet:1}))
    await assert.rejects(check({hanVietInList:'true'}))
    await assert.rejects(check({unknown:true}))
  }
})

test('HV-02 · search exact and partial sounds, filters, accented Vietnamese, kana, metadata and hidden results',()=>{
  for(const q of ['THAM GIA PHÍ','  tham   Gia　phi ','Tham gia phí'.normalize('NFD'),'tham gia ph']){
    const hit=query(q).hits[0]
    assert.equal(hit.unit.ja,'参加費')
    assert.equal(hit.reason.kind,'hanViet')
    assert.equal(inLesson(q)[0].id,hit.unit.id)
    assert.equal(inLesson(q,'Chỉ tra').length,0)
    for(const hanViet of [true,false])for(const hanVietInList of [false,true]){
      const options={...defaults,vi:false,ruby:false,hanViet,hanVietInList}
      const display=formatSearchHitDisplay(hit,options)
      const local=formatInLessonRow(hit.unit,normalizeQuery(q),options,model)
      for(const row of [display,local]){
        assert.equal(row.sound,hanViet&&hanVietInList?'THAM GIA PHÍ':undefined)
        assert.equal(row.reading,undefined)
        assert.equal(row.meaning,undefined)
        if(!row.sound)assert.doesNotMatch(JSON.stringify(row),/THAM GIA PHÍ/)
      }
    }
  }
  for(const q of ['さんかひ','参加費','phí tham dự'])assert.equal(query(q).hits[0].unit.ja,'参加費')
  assert.equal(normalizeQuery('ĐƯƠNG　NHẬT'),'duong nhat')
  assert.ok(query('duong nhat').hits.some(h=>h.unit.ja==='当日'))
  for(const q of ['KANJIDIC','trường Vietnam'])assert.equal(query(q).total,0)
  assert.equal(inLesson('su tien du uoc','Chỉ tra')[0].ja,'事前予約')
  const exact=query('THAM GIA').hits
  assert.ok(exact.findIndex(h=>h.unit.ja==='参加')<exact.findIndex(h=>h.unit.ja==='参加費'))
  const count=query('日')
  assert.deepEqual([count.total,count.lessonCount],[52,17])
})

test('HV-02 · indexed readings belong only to the matching model, including lookup-only entries',()=>{
  let checked=0
  for(const m of models){
    for(const kind of ['word','lookup']){
      const x=m.units.find(u=>u.kind===kind&&m.hanViet(u))
      assert.ok(x)
      const q=m.hanViet(x)!.text
      const hits=searchLibrary(models,catalog,{query:q,deckId:m.deck.id,kind}).hits
      assert.ok(hits.some(h=>h.unit===x&&h.reason.exact))
      assert.ok(hits.every(h=>h.unit.kind===kind&&h.model===m))
      checked++
    }
  }
  assert.equal(checked,40)
  const copy=studyModel({...model.book,hash:'0'.repeat(64)})
  assert.equal(searchLibrary([copy],catalog,{query:'tham gia phi'}).total,0)
  assert.equal(query('tham gia phi').hits[0].unit.ja,'参加費')
})
