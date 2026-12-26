import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {studyModel} from '../app/src/pack.ts'
import {links} from '../app/src/choiceLinks.ts'
import {standard,issueKey,targetKey} from '../app/src/drillPlan.ts'
import {questionMatchesFilter} from '../app/src/sourceFilters.ts'
import {planQuiz,quizRows,quizAnchors,counts} from '../app/src/quizPlan.ts'
import {reverseChoices,reversedChoice} from '../app/src/quizBank.ts'
import {compatible,createRun,transition} from '../app/src/drillSession.ts'
import {progress} from '../app/src/progress.ts'
import {currentQuestion} from '../app/src/retry.ts'
import {mixedBank,scopedQuestion} from '../app/src/mix.ts'
import {grade} from '../app/src/grade.ts'

function lesson(n:number){
 const pack=JSON.parse(readFileSync('course/books/'+String(n).padStart(2,'0')+'.json','utf8'))
 return studyModel({pack,id:pack.deckId,stamp:'test',rev:1,at:1,hash:'',personal:[],edits:[],archived:[],confirmed:{}})
}
test('All 20 lessons · only verified alternatives, balanced directions, no duplicate IDs or premature repeats',()=>{
 let forward=0,reverse=0
 for(let i=1;i<=20;i++){
  const m=lesson(i),rows=quizRows(m.bank)
  assert.ok(rows.reverse.length>=50)
  forward+=rows.forward.length;reverse+=rows.reverse.length
  for(const q of rows.reverse){
   const source=m.bank.find(x=>x.id===q.id.slice(3))!
   assert.ok(source.approved&&source.group!=='grammar')
   assert.equal(q.prompt,source.answers[0])
   assert.equal(q.answers[0],source.prompt)
   assert.ok(!q.prompt.includes(q.answers[0]))
   assert.equal(q.options.length,4)
   const approved=m.bank.filter(v=>v.form==='choice'&&v.approved)
   const extra=links[q.deckId].add[approved.indexOf(source)]
   assert.equal(new Set(q.options.map(o=>o.text)).size,q.options.length)
   assert.equal(q.options.filter(o=>grade(q,o.text).verdict==='right').length,1)
   for(const o of q.options){
    const term=m.bank.find(x=>x.itemId===o.id&&x.skill==='meaning'&&x.approved)!
    assert.equal(term.prompt,o.text)
    assert.equal(term.group,source.group)
    assert.ok(source.options.some(s=>s.text===term.answers[0])||[extra].flat().some(i=>approved[i]===term))
   }
  }
  for(const count of counts){
   for(const dir of ['forward','reverse','both'] as const){
    const run=planQuiz(rows,dir,count,93+i)
    assert.equal(run.length,count||(dir==='both'?rows.forward.length+rows.reverse.length:rows[dir].length))
    assert.equal(new Set(run.map(q=>q.id)).size,run.length)
    const backs=run.filter(reversedChoice).length
    assert.equal(backs,dir==='forward'?0:dir==='reverse'?run.length:count?Math.floor(count/2):rows.reverse.length)
    if(dir==='both'){
     const at=new Map<string,number>()
     run.forEach((q,j)=>{
      const k=q.itemId
      if(at.has(k))assert.ok(j-at.get(k)!>2)
      at.set(k,j)
     })
    }
   }
  }
 }
 assert.deepEqual([forward,reverse],[2798,2517])
})
test('Quiz filters · source, section and group must match the same reference in both directions',()=>{
 const m=lesson(1)
 for(const [source,section,group,n] of [
  ['s','s:end','',79],['s','s:end','1',30],['s','s:frame-notice','',2],
  ['w','','1',3],['k','','',1],['w','s:end','1',0]
 ] as const){
  const sf={source,section,group}
  const rows=quizRows(m.bank,standard,[],[],quizAnchors(m,sf))
  assert.deepEqual([rows.forward.length,rows.reverse.length],[n,n])
  const selected=planQuiz(rows,'both',0,42)
  assert.equal(selected.length,2*n)
  for(const q of selected)assert.ok(questionMatchesFilter(q,m,sf))
  if(n)assert.ok(compatible(createRun(selected,{...standard,quiz:true},m.deck,42),m.bank,m.deck))
 }
})
test('Quiz filters · multi-select, skills, starred, current and weak questions are lesson and direction specific',()=>{
 const m=lesson(11)
 const rows=quizRows(m.bank,{...standard,groups:['word','kanji'],skill:'meaning'})
 assert.equal(rows.forward.length,177)
 assert.ok(rows.forward.concat(rows.reverse).every(q=>q.skill==='meaning'&&q.group!=='grammar'))
 const kanji=quizRows(m.bank,{...standard,groups:['kanji']},[],[],quizAnchors(m,{source:'k',section:'',group:''}))
 assert.deepEqual([kanji.forward.length,kanji.reverse.length],[35,35])
 const grammar=quizRows(m.bank,{...standard,skill:'use'})
 assert.deepEqual([grammar.forward.length,grammar.reverse.length],[13,0])
 const q=kanji.reverse[0]
 const starred=quizRows(m.bank,{...standard,scope:'stars'},[targetKey(q)])
 assert.deepEqual(starred.reverse,[q])
 assert.deepEqual(quizRows(m.bank,{...standard,scope:'current',current:q.itemId}),starred)
 assert.deepEqual(quizRows(m.bank,{...standard,scope:'stars'},['other/'+q.itemId]),{forward:[],reverse:[]})
 assert.deepEqual(quizRows(m.bank,{...standard,scope:'weak'},[],[issueKey(q)]),{forward:[],reverse:[q]})
})
test('Reverse mistakes survive replay and multi-lesson validation, never trust a changed answer',()=>{
 const m=lesson(1),q=reverseChoices(m.bank)[0]
 const r=createRun([q],{...standard,quiz:true},m.deck,1)
 const miss=transition(r,{type:'grade',value:q.options[1].text})
 assert.ok(compatible(miss,m.bank,m.deck))
 assert.ok(progress(m.bank,[miss]).needs.has(q.itemId))
 assert.equal(currentQuestion(miss,q.id,m.bank)?.direction,'vi-ja')
 assert.equal(transition(miss,{type:'grade',value:q.answers[0]}),miss)
 const retry=transition(miss,{type:'next'})
 assert.equal(retry.order[retry.cursor],q.id)
 const fixed=transition(retry,{type:'grade',value:q.answers[0]})
 assert.equal(progress(m.bank,[fixed]).needs.size,0)
 const scoped=createRun([scopedQuestion(q)],standard,m.deck,1)
 assert.ok(compatible(scoped,mixedBank([m,lesson(2)]),m.deck))
 const altered=m.bank.map(x=>x.itemId===q.itemId?{...x,approved:false}:x)
 assert.ok(!compatible(miss,altered,m.deck))
 assert.equal(currentQuestion(miss,q.id,altered),undefined)
 miss.questions[0].answers=['fake']
 assert.ok(!compatible(miss,m.bank,m.deck))
})
