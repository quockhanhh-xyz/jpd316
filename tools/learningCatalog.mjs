// Usage: node tools/learningCatalog.mjs > inventory.json (keep reports outside Git).
import {readFileSync} from 'node:fs'
import {changes} from '../app/src/books.ts'
import {studyModel,validatePack} from '../app/src/pack.ts'
import {catalogFor,flashcards,lanes,project,role} from '../app/src/learningCatalog.ts'
import {catalogVersion,rules} from '../app/src/learningRules.ts'
import {officialChoice,practiceChoice,optionKey} from '../app/src/choices.ts'
import assert from 'node:assert/strict'

const norm=s=>s.normalize('NFC').trim().replace(/\s+/gu,' ')
const inventory={catalogVersion,lessons:[],groups:[],sameFace:[],sameText:[],sameSense:[],mixed:[],different:[],review:[],lookup:[],signedWords:[]}
const vocab=[]
function duplicates(list,...keys){
 return Object.values(Object.groupBy(list,x=>JSON.stringify(keys.map(k=>norm(x[k]||''))))).filter(a=>a.length>1)
}
for(const [id,rule] of Object.entries(rules)){
 const lesson=Number(id.slice(-2))
 const p=validatePack(JSON.parse(readFileSync('course/books/'+id.slice(-2)+'.json','utf8')))
 const m=studyModel((await changes(p)).resolve({}))
 assert.equal(m.book.hash,rule.hash)
 const c=catalogFor(m),all=m.units
 const words=all.filter(x=>x.kind==='word'),v=all.filter(x=>['word','lookup'].includes(x.kind))
 const count=kind=>all.filter(x=>x.kind===kind).length
 const byRole=Object.fromEntries(Object.keys(lanes).flatMap(t=>lanes[t].map((name,i)=>[name,project(m,c.units(t,!!i)).length])))
 const mc=m.bank.filter(q=>q.approved&&officialChoice(q))
 for(const q of mc){
  const choice=practiceChoice(q)
  assert.equal(choice?.options.length,4)
  assert.equal(new Set(choice.options.map(o=>optionKey(o.text))).size,4)
 }
 inventory.lessons.push({lesson,all:all.length,before:v.length,word:words.length,lookup:count('lookup'),grammar:count('grammar'),kanji:count('kanji'),read:count('read'),...byRole,
  questions:m.bank.filter(q=>q.approved&&words.some(x=>x.id===q.itemId)).length,choices:mc.length,
  cards:flashcards(all.map(x=>({m,x}))).length,workbook:all.filter(x=>x.refs.some(r=>r.source==='w')).length})
 const row=x=>({lesson,id:x.id,sense:x.sense,ja:x.ja,kana:x.kana,vi:x.vi,kind:x.kind,role:role(m,x),main:c.concept(x).main.id,sources:x.refs.map(r=>r.label)})
 vocab.push(...v.map(row))
 function decision(xs){
  const reps=[...new Set(xs.map(x=>c.concept(x).main.id))]
  const same=reps.length===1,grammar=c.concept(xs[0]).tab==='grammar'
  const why=!same?'Tách theo nghĩa hoặc cách dùng. Xem bản dịch từng nguồn.':
   grammar?'Cùng chức năng trong bài. Giữ mẫu đánh số nếu có.':
   xs.some(x=>!x.kana)?'Đối chiếu chữ kana trên mặt từ và nghĩa trong bài. Không suy từ trường trống.':
   xs.every(x=>x.vi===xs[0].vi)?'Cùng chữ, cách đọc và nghĩa trong cùng bài.':'Cùng nghĩa trong ngữ cảnh bài, khác cách diễn đạt.'
  return {lesson,ja:xs[0].ja,reps,why,rows:xs.map(row)}
 }
 const same=duplicates(v,'ja')
 inventory.sameText.push(...same.map(decision))
 inventory.different.push(...same.filter(xs=>xs.some(x=>x.kana!==xs[0].kana||x.vi!==xs[0].vi)).map(decision))
 inventory.sameFace.push(...duplicates(v,'ja','kana','vi').map(decision))
 inventory.mixed.push(...duplicates(v,'ja','kana','vi').filter(xs=>xs.some(x=>x.kind==='word')).map(decision))
 inventory.sameSense.push(...duplicates(v,'ja','kana','vi','sense').map(decision))
 inventory.groups.push(...rule.groups.map(ids=>decision(ids.map(k=>c.byId.get(k)))))
 for(const x of v){
  const sign=/[〜～…＿]/u.test(x.ja)
  if(x.kind==='word'){if(sign)inventory.signedWords.push({...row(x),pos:x.pos});continue}
  const signal=x.pos==='Dấu hiệu ngữ pháp'||x.refs.some(r=>r.label==='Workbook · Dấu hiệu ngữ pháp')
  const pending=c.location(x).tab==='word'&&c.location(x).extra&&(sign||signal)
  const info={...row(x),signal,sign,pending}
  inventory.lookup.push(info)
  if(pending)inventory.review.push(info)
 }
}
inventory.crossLesson=duplicates(vocab,'ja').filter(xs=>new Set(xs.map(x=>x.lesson)).size>1)
console.log(JSON.stringify(inventory))
