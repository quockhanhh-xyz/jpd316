import {identity,resolveRange,withinRange} from '../app/src/journeyScope.ts'
import {latestPractice,restorePractice,selectMode} from '../app/src/practiceDraft.ts'
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {displayedCount,drafts,parseEntry,practiceKey,readDraft,resolveTarget,sameSelection,validRefs,writeDraft} from '../app/src/practiceDraft.ts'
import {standard} from '../app/src/drillPlan.ts'

const one={id:'jp-l01',stamp:'first'},eight={id:'jp-l08',stamp:'eighth'}
const versions=new Map([one,eight].map(r=>[r.id,r.stamp]))
const origin={...eight,entry:'enter8',write:true}
const config={seed:123,f:{...standard,count:10},sf:{source:'s',section:'',group:''},advanced:true}
test('Practice target prioritizes the explicit selection over the current reading',()=>{
 assert.deepEqual(resolveTarget(origin,versions,one.id),origin)
 assert.deepEqual(resolveTarget(undefined,versions,eight.id),eight)
 assert.deepEqual(resolveTarget({...origin,stamp:'expired'},versions,one.id),one)
 assert.deepEqual(resolveTarget(undefined,versions,'missing'),one)
 assert.equal(resolveTarget(origin,new Map()),undefined)
 assert.notEqual(practiceKey(one.id,'A'),practiceKey(one.id,'B'))
 assert.notEqual(practiceKey(one.id,'A'),practiceKey(eight.id,'A'))
 assert.equal(practiceKey(eight.id,'B','A'),practiceKey(eight.id,'A'))
})
test('Practice stores separate configurations and strips question data and search text',()=>{
 const key=practiceKey(eight.id,'word')
 const single={...config,lesson:eight,restricted:true,cleared:false,entry:{handoff:'list',backPath:'/study/jp-l08'}}
 writeDraft(key,drafts.single,{...single,entry:{...single.entry,query:'private',only:['unit']},f:{...config.f,only:['id']},answers:['sample']})
 const mix={...config,expanded:false,selection:[one,eight]}
 writeDraft('mix',drafts.mix,mix)
 assert.deepEqual(readDraft(key,drafts.single),single)
 assert.deepEqual(readDraft('mix',drafts.mix),mix)
 assert.equal(readDraft(practiceKey(eight.id,'new'),drafts.single),undefined)
 assert.equal(parseEntry({backPath:'//example.org'}),undefined)
 assert.equal(drafts.mix.safeParse({...mix,selection:[{id:one.id}]}).success,false)
 assert.equal(drafts.single.safeParse({...single,f:{...config.f,count:-1}}).success,false)
})
test('Lesson ranges require the same unique lessons and current versions',()=>{
 assert.equal(sameSelection(['B','A'],['A','B']),true)
 for(const ids of [['A'],['A','A'],['A','B','C'],['B','C']])assert.equal(sameSelection(ids,['A','B']),false)
 assert.equal(sameSelection([],[]),false)
 assert.equal(validRefs([eight,one],versions),true)
 assert.equal(validRefs([eight,eight],versions),false)
 assert.equal(validRefs([{...eight,stamp:'old'}],versions),false)
 assert.equal(validRefs([one],new Map()),false)
})
test('Count uses actual questions and preserves requested limits and All',()=>{
 const f={...standard,mode:'write' as const,skill:'parallel' as const}
 assert.equal(displayedCount(f,1),1)
 assert.equal(displayedCount(f,0),-1)
 assert.equal(displayedCount(f,4),4)
 assert.equal(displayedCount(f,5),5)
 assert.equal(f.count,5)
 assert.equal(displayedCount({...f,count:0},14),0)
 assert.equal(displayedCount({mode:'match',count:0},6),6)
})


test('Group scope needs the exact tab, deck, edition, filter and token',()=>{
 const context=identity('eight','v8','token',{kind:'word',source:'s',section:'a',group:'1'})
 const live={context,range:['b','a','c']}
 const eligible=[{id:'a'},{id:'outside'},{id:'b'}]
 assert.equal(resolveRange(context),undefined)
 assert.deepEqual(resolveRange(context,{context,range:[]}),[])
 for(const k of Object.keys(context))assert.equal(resolveRange({...context,[k]:'other'},live),undefined)
 assert.equal(resolveRange({...context,token:''},live),undefined)
 assert.deepEqual(withinRange(resolveRange(context,live),eligible),[{id:'b'},{id:'a'}])
 assert.deepEqual(withinRange([],eligible),[])
 assert.deepEqual(withinRange(undefined,eligible),[])
 assert.deepEqual(withinRange('all',eligible),eligible)
})
test('Reselecting any mode is an identity operation including parallel writing and all items',()=>{
 for(const mode of ['match','guide','exam','cards','write'] as const){
  const f={...standard,mode,count:mode==='match'?4:0,only:['id'],skill:'parallel' as const}
  assert.equal(selectMode(f,mode,true),f)
 }
 assert.equal(selectMode(standard,'write',true).skill,'parallel')
 assert.equal(selectMode({...standard,scope:'weak'},'write',true).skill,'all')
 assert.equal(selectMode({...standard,count:10},'exam',true).count,5)
})
test('Explicit requests, exact history and per-lesson copies stay independent with a 40-entry cache',()=>{
 const source=practiceKey(eight.id,'A'),copy=practiceKey(eight.id,'B')
 const original={...config,lesson:eight,entry:{},cleared:false,restricted:false}
 writeDraft(source,drafts.single,original)
 assert.equal(latestPractice(eight.id),source)
 assert.deepEqual(restorePractice(eight.id,copy,false),{missing:false})
 assert.equal(restorePractice(eight.id,copy,true,source).missing,true)
 assert.equal(restorePractice(one.id,'other',false,source).missing,true)
 assert.deepEqual(restorePractice(eight.id,copy,false,source).prior,original)
 writeDraft(copy,drafts.single,{...original,seed:654})
 assert.equal(restorePractice(eight.id,copy,true,source).prior?.seed,654)
 assert.equal(readDraft(source,drafts.single)?.seed,123)
 for(let i=1;i<=40;i++)writeDraft(practiceKey(one.id,'n'+i),drafts.single,{...original,lesson:one})
 assert.equal(latestPractice(eight.id),copy)
 assert.equal(restorePractice(eight.id,'new',false,copy).missing,true)
 assert.ok(readDraft(practiceKey(one.id,'n1'),drafts.single))
 assert.equal(readDraft(copy,drafts.single),undefined)
})
