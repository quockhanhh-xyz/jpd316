import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadDeck,initial,matches,parseLink,url,restore,type Deck} from '../app/src/model.ts'
import {parseCatalog,totals,filterRows,readCatalog,LIMIT} from '../app/src/catalog.ts'

const deck=loadDeck(JSON.parse(readFileSync(new URL('../app/src/demo/station.json',import.meta.url),'utf8')))
test('Demo có hội thoại, từ, ngữ pháp và Kanji nối đúng ngữ cảnh',()=>{
  for(const [kind,n] of [['word',6],['grammar',2],['kanji',3]] as const){
    assert.ok(deck.items.filter(x=>x.kind===kind).length>=n)
  }
  assert.deepEqual(deck.lesson.activity.dialogue.flatMap(s=>s.parts.filter(p=>p.item==='west').map(p=>p.occurrence)),
    ['suggest-west-1','confirm-west-1'])
})
const badDeck=(change:(d:Deck)=>void)=>{
  const bad=structuredClone(deck)
  change(bad)
  assert.throws(()=>loadDeck(bad))
}
test('Từ chối sai phiên bản, thiếu nghĩa, ID trùng và nguồn hỏng',()=>{
  assert.throws(()=>loadDeck({...deck,schemaVersion:0}))
  badDeck(d=>{d.items[0].vi=' '})
  badDeck(d=>{d.items[0].senseId=d.items[1].senseId})
  badDeck(d=>{d.items[0].source='missing'})
})
test('Từ chối ruby, okurigana, offset, liên kết và câu gốc sai',()=>{
  badDeck(d=>{d.lesson.activity.dialogue[0].parts[0].text='sai'})
  badDeck(d=>{d.lesson.activity.dialogue[0].parts.find(p=>p.segments)!.segments![0].text='sai'})
  badDeck(d=>{d.lesson.activity.dialogue[0].parts.find(p=>p.item)!.offset=0})
  badDeck(d=>{d.lesson.activity.dialogue[0].parts.find(p=>p.item)!.item='unknown'})
  badDeck(d=>{const x=d.items[0];if(x.kind==='word')x.kanji=['k-west']})
})
const spot={...initial(deck),sentence:'confirm',anchor:'confirm-west-1',offset:12,item:'k-gate'}
test('Đảo thứ tự câu và mục vẫn nhận đúng ID, tính lại offset',()=>{
  const d=structuredClone(deck)
  d.lesson.activity.dialogue.reverse()
  d.items.reverse()
  assert.deepEqual(parseLink(loadDeck(d),url(spot)),{place:spot,changed:false})
  assert.deepEqual(restore(d,{...spot,offset:-1}).place,spot)
})
test('Mục mất trả về đúng câu, từ chối phần thừa trên đường dẫn',()=>{
  const a=parseLink(deck,url({...spot,item:'missing'}))
  assert.ok(a.changed)
  assert.equal(a.place.item,undefined)
  assert.equal(a.place.sentence,spot.sentence)
  assert.ok(parseLink(deck,url(spot)+'/bad').changed)
})
test('Tìm mặt chữ, kana, katakana và nghĩa Việt không dấu',()=>{
  const x=deck.items.find(x=>x.id==='west')!
  for(const q of ['西口','にしぐち','ニシグチ','CỬA tây','cua tay'])assert.ok(matches(x,q))
  assert.ok(matches(deck.items.find(x=>x.id==='east')!,'cua dong'))
})

import {fixture} from './fixture.ts'
test('Danh mục tổng hợp tách lần xuất hiện với mã nghĩa, lọc theo nguồn và loại',()=>{
  const data=parseCatalog(fixture())
  assert.deepEqual(totals(data.items),{count:2,locations:2,eligible:0,senses:1})
  assert.equal(filterRows(data,'memo','vocabulary','','cay').length,2)
  assert.equal(filterRows(data,'','read','','木').length,0)
})
test('Chặn tệp sai phiên bản, kiểu dữ liệu, ID, tham chiếu và vị trí',()=>{
  const changes:((d:ReturnType<typeof fixture>)=>void)[]=[
    d=>{d.schemaVersion=2},d=>{d.items[0].order=-1},d=>{d.items[0].id='tree-b'},
    d=>{d.items[0].related=['none']},d=>{d.items[0].list='unknown'},
    d=>{d.items[0].locations[0].source='unknown'},d=>{d.items[0].locations[0].pdf=5},
    d=>{d.items[0].locations[0].pdf=6},d=>{d.items[0].locations[0].side='whole'},
    d=>{d.items[0].locations[0].side='right'},d=>{d.items[0].locations[0].printed=8},
    d=>{d.items[0].locations.push(d.items[0].locations[0])},
  ]
  for(const change of changes){const d=fixture();change(d);assert.throws(()=>parseCatalog(d))}
  assert.throws(()=>parseCatalog({...fixture(),lesson:'1'}))
})
test('Tệp rỗng, quá lớn, sai đuôi và JSON hỏng có thông báo',async()=>{
  for(const file of [new File([],'empty.json'),new File(['{'],'test.json'),new File(['{}'],'test.txt'),
    new File([new Uint8Array(LIMIT+1)],'test.json')])await assert.rejects(readCatalog(file))
})
