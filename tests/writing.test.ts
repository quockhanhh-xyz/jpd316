import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {studyModel} from '../app/src/pack.ts'
import {standard,pool,choose,targetKey,issueKey,type Filter} from '../app/src/drillPlan.ts'
import {grade,normalize} from '../app/src/grade.ts'
import {createRun,compatible,transition} from '../app/src/drillSession.ts'
import {progress} from '../app/src/progress.ts'
import {currentQuestion} from '../app/src/retry.ts'
import {scopedQuestion,mixedBank,planMix} from '../app/src/mix.ts'
import {writingQuestions} from '../app/src/writing.ts'
import {questionMatchesFilter} from '../app/src/sourceFilters.ts'

function lesson(n:number){
  const pack=JSON.parse(readFileSync('course/books/'+String(n).padStart(2,'0')+'.json','utf8'))
  return studyModel({pack,id:pack.deckId,stamp:'test',rev:1,at:1,hash:'',personal:[],edits:[],archived:[],confirmed:{}})
}
const models=Array.from({length:20},(_,i)=>lesson(i+1))
const filter=(skill:Filter['skill']):Filter=>({...standard,groups:['word'],skill,mode:'write',count:0})
const m=models[0]
const all=models.flatMap(m=>m.bank.flatMap(writingQuestions))
test('20 lessons · both directions cover every approved word with no leaks or duplicate first pass',()=>{
  let total=0
  for(const model of models){
    const {bank,units}=model
    const words=units.filter(x=>x.kind==='word'),ids=new Set(words.map(x=>x.id))
    total+=ids.size
    for(const skill of ['toJa','toVi','meaning'] as const){
      const rows=pool(bank,filter(skill))
      assert.equal(rows.length,ids.size)
      assert.deepEqual(new Set(rows.map(q=>q.itemId)),ids)
      for(const q of rows){
        const x=words.find(w=>w.id===q.itemId)!
        assert.ok(q.writtenFrom&&q.form==='type'&&q.approved)
        assert.equal(grade(q,skill==='toVi'?x.vi:x.kana).verdict,'right',x.ja)
        if(skill==='toVi'){
          assert.ok(q.prompt.includes(x.ja))
          assert.ok(q.prompt.includes(normalize(x.kana,true)))
          assert.equal(grade(q,x.ja).verdict,'wrong')
        }else if(skill==='toJa'&&/\p{Script=Han}/u.test(x.ja)){
          assert.ok(q.prompt.includes(x.ja)&&q.prompt.includes(x.vi))
          assert.equal(grade(q,x.ja).verdict,'wrong')
        }else if(skill==='meaning')assert.equal(grade(q,x.ja).verdict,'right')
        for(const a of q.answers)assert.ok(!normalize(q.prompt,true).includes(normalize(a,true)),q.prompt+' '+a)
      }
    }
    const f=filter('parallel'),rows=pool(bank,f)
    assert.equal(rows.length,ids.size*2)
    for(const seed of [1,77,999]){
      const run=choose(rows,f,seed)
      assert.equal(new Set(run.map(q=>q.id)).size,rows.length)
      assert.deepEqual(new Set(run.slice(0,ids.size).map(q=>q.itemId)),ids)
      assert.deepEqual(new Set(run.slice(ids.size).map(q=>q.itemId)),ids)
      run.forEach((q,i)=>assert.equal(q.rule==='vietnamese',i%2===1))
    }
    const kanji=pool(bank,filter('writing'))
    assert.equal(kanji.length,words.filter(x=>/\p{Script=Han}/u.test(x.ja)).length)
    for(const q of kanji)assert.equal(grade(q,q.prompt.split(' · ')[0]).verdict,'wrong')
  }
  assert.equal(total,1713)
  assert.equal(pool(m.bank,standard).length,243)
  assert.equal(pool(m.bank,filter('parallel')).length,162)
  const sgk=m.bank.filter(q=>questionMatchesFilter(q,m,{source:'s',section:'s:end',group:''}))
  assert.equal(pool(sgk,filter('toVi')).length,79)
  assert.equal(pool(sgk,filter('parallel')).length,158)
})
test('All keys round-trip. Reject blanks, unrelated answers and loose substring matches',()=>{
  const byPrompt=new Map<string,string>()
  for(const q of all){
    const k=q.rule+'|'+q.prompt
    if(byPrompt.has(k))assert.equal(byPrompt.get(k),q.answers.join('/'),k)
    byPrompt.set(k,q.answers.join('/'))
    for(const a of q.answers){
      assert.equal(grade(q,'　'+a.normalize('NFD')+'  ').verdict,'right',q.prompt)
      if(q.rule==='vietnamese')assert.equal(grade(q,a.toUpperCase()).verdict,'right',a)
    }
    assert.equal(grade(q,'　 ').verdict,'blank')
    assert.equal(grade(q,'xxx123!').verdict,'wrong')
    assert.equal(grade(q,q.answers[0]+'xyz').verdict,'wrong')
    assert.equal(grade({...q,approved:false},q.answers[0]).verdict,'excluded')
  }
})
test('IME variants, romaji, homophones, loanwords, Vietnamese synonyms and sense boundaries',()=>{
  function check(rule:string,term:string,accept:string[],reject:string[]){
    const q=all.find(q=>q.rule===rule&&(q.prompt.split(' · ')[0]===term||q.answers[0]===term))!
    assert.ok(q,term)
    for(const s of accept)assert.equal(grade(q,s).verdict,'right',term+' '+s)
    for(const s of reject)assert.equal(grade(q,s).verdict,'wrong',term+' '+s)
  }
  check('kana','怒る',['おこる','いかる','ｲｶﾙ','okoru','ikaru'],['怒る','おこり'])
  check('kana','天気予報',['テンキヨホウ','てんきよほう','tenkiyohou'],['てんきよほ','天気予報'])
  check('japanese','ウェルカムパーティー',['ｳｪﾙｶﾑﾊﾟｰﾃｨｰ','うぇるかむぱーてぃー'],['ウェルカムパーティ'])
  check('japanese','できる',['dekiru','出来る'],['できた'])
  check('kana','〜談',['だん','〜だん','~だん'],['だん〜','だ'])
  check('kanji','４こま漫画',['4コマ漫画','四コマ漫画'],['よんこままんが','漫画'])
  check('kanji','越える',['越える'],['超える','こえる'])
  check('vietnamese','星空',['BẦU TRỜI ĐẦY SAO!','troi day sao','trời  đầy sao'],['trời','trời đầy sao, mưa','trời đây sao'])
  check('vietnamese','領収書',['hóa đơn','hoá đơn','hoa don','biên lai'],['hóa'])
  check('vietnamese','広場',['quảng trường','bãi rộng','bãi rộng, quảng trường'],['quảng','bãi'])
  check('vietnamese','できる',['có bạn mới','kết bạn'],['có thể'])
})
test('Filtered, mixed and legacy runs remain verifiable. Pending personal edits do not seed answers',()=>{
  const f=filter('parallel'),one=pool(m.bank,f)[0]
  const stars=pool(m.bank,{...f,scope:'stars'},[targetKey(one)])
  assert.equal(stars.length,2)
  const scoped=choose(stars,f,42).map(scopedQuestion)
  const run=createRun(scoped,f,m.deck,42)
  const again=transition(run,{type:'grade',value:'xxx123'})
  assert.ok(compatible(again,mixedBank([lesson(1)]),m.deck))
  assert.ok(currentQuestion(again,scoped[0].id,m.bank))
  const stats=progress(m.bank,[again])
  assert.ok(stats.weak.has(issueKey(scoped[0])))
  assert.equal(pool(m.bank,{...f,scope:'weak'},[],[...stats.weak]).length,1)
  const fixed=transition(transition(again,{type:'retry'}),{type:'grade',value:scoped[0].answers[0]})
  assert.ok(!progress(m.bank,[fixed]).weak.size)
  const legacy=m.bank.find(q=>q.skill==='reading')!
  assert.ok(compatible(createRun([legacy],filter('reading'),m.deck,1),lesson(1).bank,m.deck))
  run.questions[0].answers=['fake']
  assert.equal(compatible(run,mixedBank([lesson(1)]),m.deck),false)
  const x=m.units.find(x=>x.id===one.itemId)!
  for(const field of ['vi','kana'] as const){
    const edited=studyModel({...m.book,edits:[{item:x.id,sense:x.sense,field,base:x[field],value:'あああ',at:10,rev:1,deleted:false}]})
    assert.equal(pool(edited.bank,f).some(q=>q.itemId===x.id),false)
  }
  const mix=planMix(models,f,[],[],21)
  assert.equal(mix.available,3426)
  assert.equal(new Set(mix.questions.slice(0,20).map(q=>q.deckId)).size,20)
  mix.questions.forEach((q,i)=>assert.equal(q.rule==='vietnamese',i%2===1))
})
