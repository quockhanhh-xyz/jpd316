import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {validateBackup} from '../app/src/backup.ts'
import {loadDeck} from '../app/src/model.ts'
import {compress} from '../app/src/history.ts'
import {studyModel,digest} from '../app/src/pack.ts'
import {quizRows} from '../app/src/quizPlan.ts'
import {fourChoices,optionKey} from '../app/src/choices.ts'
import {scopedQuestion,mixedBank} from '../app/src/mix.ts'
import {currentQuestion} from '../app/src/retry.ts'
import {progress} from '../app/src/progress.ts'
import {reverseChoices} from '../app/src/quizBank.ts'
import {standard,pool,issueKey,targetKey} from '../app/src/drillPlan.ts'
import {compatible,createRun,toMistakes,transition} from '../app/src/drillSession.ts'
import {grade} from '../app/src/grade.ts'

function lesson(n:number){
 const pack=JSON.parse(readFileSync('course/books/'+String(n).padStart(2,'0')+'.json','utf8'))
 return studyModel({pack,id:pack.deckId,stamp:'test',rev:1,at:1,hash:'',personal:[],edits:[],archived:[],confirmed:{}})
}
test('A–D · all 5,315 original keys and answers, four choices in the pool and run, no mutation',()=>{
 const keys:unknown[]=[]
 for(let n=1;n<=20;n++){
  const m=lesson(n)
  const snapshot=JSON.stringify([m.bank,...m.cards.values()])
  for(const [dir,rows] of Object.entries(quizRows(m.bank))){
   const r=createRun(rows,standard,m.deck,1900+n)
   assert.ok(compatible(r,m.bank,m.deck))
   for(const q of r.questions){
    keys.push([q.deckId,dir,q.group,q.skill,q.id,q.prompt,q.answers])
    assert.equal(q.options.length,4,q.prompt)
    assert.equal(new Set(q.options.map(o=>o.id)).size,4)
    assert.equal(new Set(q.options.map(o=>optionKey(o.text))).size,4)
    assert.deepEqual(q.options.map(o=>grade(q,o.text).verdict).sort(),['right','wrong','wrong','wrong'])
    assert.deepEqual(r.options[q.id].slice().sort(),q.options.map(o=>o.id).sort())
    assert.ok(q.options.every(o=>o.why.trim()&&o.text.trim()&&o.id.trim()))
   }
   assert.deepEqual(rows,r.questions)
  }
  assert.equal(JSON.stringify([m.bank,...m.cards.values()])===snapshot,true)
 }
 // Key order, deck, direction, group, skill, id, prompt and answers at main@81b2c6e.
 assert.equal(createHash('sha256').update(JSON.stringify(keys)).digest('hex'),'60f297ec6e1f8ffa6c3da678defe68edf0b03786fdb3bf92fff55d63886758bc')
})

test('Reviewed links, selected meanings and isolated scope, including the original two-option cases',()=>{
 for(const [n,prompts] of [[1,['新た','作る','〜において／〜における']],[5,['難']],[9,['必死','大事']],[11,['米']],[16,['ものすごい','前向き']]] as const){
  const m=lesson(n)
  for(const prompt of prompts){
   const base=m.bank.find(q=>q.form==='choice'&&q.prompt===prompt)!
   const selected=pool(m.bank,{...standard,scope:'stars',only:[base.id]},[targetKey(base)])
   assert.deepEqual(selected.map(q=>q.id),[base.id])
   const q=selected[0]
   assert.equal(q.options.length,4)
   assert.equal(issueKey(q),issueKey(base))
   assert.equal(q.presentation,'abcd-v1')
   if(n===9||n===16){
    assert.equal(base.options.length,2)
    assert.ok(!quizRows(m.bank).reverse.some(x=>x.itemId===q.itemId))
   }
   if(prompt==='新た')assert.ok(!q.options.some(o=>o.text==='mới mẻ'))
   if(prompt==='米')assert.deepEqual(q.options,base.options)
   const r=createRun(selected,standard,m.deck,17)
   const miss=transition(r,{type:'grade',value:q.options[3].text})
   assert.deepEqual([...progress(m.bank,[miss]).needs],[q.itemId])
   assert.equal(progress(m.bank,[miss]).answered.size,1)
   const cards=createRun([base],{...standard,mode:'cards'},m.deck,17)
   assert.deepEqual(cards.questions,[base])
  }
 }
})

test('No alternate spelling, homophone, synonym, partial sense, or ambiguous Kanji as a false answer',()=>{
 const m=lesson(1),q=m.bank.find(q=>q.form==='choice'&&q.prompt==='新た')!
 const empty={add:[],omit:[],readings:new Map<string,string>()}
 const extra=(text:string,id='extra')=>({id,text,why:'test'})
 assert.equal(optionKey(' カナ、Ａ '),optionKey('かなA'))
 assert.notEqual(optionKey('ma'),optionKey('má'))
 const input={...q,options:[...q.options.slice(1),extra('mới mẻ'),extra('quan   trọng！','copy'),extra('nóng tính','new'),q.options[0]]}
 assert.deepEqual(fourChoices(input,empty)?.options.map(o=>o.text),['mới','quan trọng','may mắn','nóng tính'])
 assert.equal(fourChoices({...q,options:[...q.options,extra('MỚI, khác')]},empty),undefined)
 const reverse=quizRows(m.bank).reverse[0]
 const readings=new Map(reverse.options.map(o=>[o.id,'かな']))
 assert.equal(fourChoices(reverse,{...empty,readings}),undefined)
 for(const [n,ja,other,vi] of [[17,'造','製','chế tạo'],[19,'論','議','bàn luận'],[12,'康','健','khỏe']] as const){
  const r=quizRows(lesson(n).bank)
  const item=r.forward.find(x=>x.prompt===ja)!
  assert.ok(!item.options.some(o=>o.text===vi))
  assert.ok(!r.reverse.find(x=>x.itemId===item.itemId)?.options.some(o=>o.text===other))
 }
 const target=m.units.find(x=>x.ja==='気が短い')!
 const edit={item:target.id,sense:target.sense,field:'vi' as const,base:target.vi,value:'mới',at:1,rev:1,deleted:false}
 const changed=studyModel({...m.book,edits:[edit]})
 assert.ok(!quizRows(changed.bank).forward.some(x=>x.id===q.id||x.itemId===target.id))
 assert.ok(pool(changed.bank,{...standard,mode:'cards'}).some(x=>x.id===q.id))
})

test('Seeded A through D, draft restoration, shuffled ID integrity, submit only once',()=>{
 const m=lesson(1),qs=quizRows(m.bank).forward.slice(0,3)
 const play=(s:number)=>createRun(qs,{...standard,mode:'exam'},m.deck,s)
 const id=qs[0].id
 const positions=new Set<number>()
 for(const seed of [0,101,202,505,707,919]){
  const r=play(seed)
  positions.add(r.options[id].indexOf(qs[0].options[0].id))
  assert.deepEqual(r.options,play(seed).options)
  const answer=qs[0].options.find(o=>o.id===r.options[id][3])!.text
  let d=transition(r,{type:'draft',value:answer})
  d=transition(d,{type:'flag'})
  assert.equal(d.attempts.length,0)
  assert.ok(compatible(JSON.parse(JSON.stringify(d)),m.bank,m.deck))
  const submitted=transition(transition(d,{type:'confirm'}),{type:'submit'})
  assert.equal(submitted.first[id].verdict,answer===qs[0].answers[0]?'right':'wrong')
  assert.equal(transition(submitted,{type:'submit'}),submitted)
  d.options[id].reverse()
  assert.ok(!compatible(d,m.bank,m.deck))
 }
 assert.equal(positions.size,4)
})

test('Mixed sources, legacy 2/3/4 choices, reverse, and old mistakes repaired by an A–D run',()=>{
 const a=lesson(1),b=lesson(9),c=lesson(11)
 const picked=[b.bank.find(q=>q.options.length===2)!,a.bank.find(q=>q.options.length===3)!,
  c.bank.find(q=>q.options.length===4)!,reverseChoices(a.bank)[0]]
 const bank=mixedBank([a,b,c])
 const rows=picked.map(scopedQuestion)
 // Reproduce the pre-upgrade pack-1 signature independently of the new projection.
 const old=createRun(rows,{...standard,mode:'cards'},a.deck,90)
 old.filter=standard
 old.signature=JSON.stringify(rows.map(q=>[q.id,q.signature,q.answers,q.rule,q.options.map(o=>o.text),q.approved]))
 assert.ok(compatible(old,bank,a.deck))
 assert.deepEqual(old.questions.map(q=>q.options.length),[2,3,4,3])
 for(const q of rows){
  const one={...old,order:[q.id]}
  const miss=transition(one,{type:'grade',value:q.options[1].text})
  const current=currentQuestion(miss,q.id,bank)!
  assert.equal(current.options.length,4)
  const retry=createRun([current],{...standard,scope:'errors'},a.deck,2)
  assert.ok(compatible(retry,bank,a.deck))
  assert.equal(issueKey(q),issueKey(current))
  const good=transition(retry,{type:'grade',value:q.answers[0]})
  const errors=toMistakes([],miss.attempts.concat(good.attempts))
  assert.equal(errors.length,1)
  assert.equal(errors[0].fixed,true)
 }
 const mix=createRun(rows,standard,a.deck,162)
 assert.ok(compatible(mix,bank,a.deck))
 assert.ok(mix.questions.every(q=>q.presentation==='abcd-v1'&&q.options.length===4))
 assert.ok(mix.questions[3].options.every(o=>a.units.some(x=>x.id===o.id&&x.ja===o.text&&x.kana)))
})

test('A single backup accepts old and new layouts but rejects changed contents even with a fresh checksum',async()=>{
 const demo=loadDeck(JSON.parse(readFileSync('app/src/demo/station.json','utf8')))
 const m=lesson(1),{id,pack}=m.book
 const stamp=crypto.randomUUID()
 const book={...m.book,stamp,hash:await digest(pack),at:Date.now()}
 const q=m.bank.find(q=>q.prompt==='作る'&&q.form==='choice')!
 const legacy={...createRun([q],{...standard,mode:'cards'},m.deck,1),filter:standard,edition:stamp}
 const fresh={...createRun([q],{...standard,mode:'exam'},m.deck,1),edition:stamp}
 const stores={books:compress([book]),heads:[{id,stamp,rev:1}],sessions:[],reading:[],runs:[legacy,fresh],
  attempts:[],mistakes:[],stars:[],cardStates:[],reviewEvents:[],reviewSessions:[],reviewSettings:[],flips:[],studySets:[]}
 const base={format:'jpd316-progress',version:4,database:6,exportedAt:Date.now(),display:{dark:false,ruby:true,vi:true},
  versions:{[id]:pack.datasetVersion},counts:Object.fromEntries(Object.entries(stores).map(([k,v])=>[k,v.length])),stores}
 const check=async(payload:typeof base)=>validateBackup(JSON.stringify({...payload,checksum:await digest(payload)}),demo)
 await check(base)
 for(const index of [0,1]){
  for(const corrupt of [
   (r:typeof fresh)=>r.questions[0].answers[0]='khác',
   (r:typeof fresh)=>r.questions[0].options[1].id='foreign',
   (r:typeof fresh)=>r.questions[0].deckId='jp-l02',
   (r:typeof fresh)=>r.options[q.id].pop(),
   (r:typeof fresh)=>r.questions[0].options[1].why='sai'
  ]){
   const copy:typeof base=JSON.parse(JSON.stringify(base))
   corrupt(copy.stores.runs[index])
   await assert.rejects(check(copy),/phiên luyện/)
  }
 }
 const shuffled=structuredClone(base)
 shuffled.stores.runs[1].options[q.id].reverse()
 await assert.rejects(check(shuffled),/phiên luyện/)
})
