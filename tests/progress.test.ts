import {test} from 'node:test'
import assert from 'node:assert/strict'
// @ts-expect-error Browser fixture.
import {example} from './packFixture.mjs'
import {changes} from '../app/src/books.ts'
import {validatePack,studyModel} from '../app/src/pack.ts'
import {standard,choose,pool} from '../app/src/drillPlan.ts'
import {createRun,transition,totalsFor,toMistakes} from '../app/src/drillSession.ts'
import {progress,candidates,studyGroups} from '../app/src/progress.ts'
const fixture=async()=>studyModel((await changes(validatePack(example()))).resolve({}))
test('Chưa nhớ, trống, thử lại và tự đánh giá là các sự kiện riêng',async()=>{
  const {bank,deck}=await fixture(),q=bank[0]
  const start=createRun([q],{...standard,mode:'write'},deck,9)
  for(const action of [{type:'unknown'} as const,{type:'grade',value:''} as const]){
    const r=transition(start,action),s=progress(bank,[r])
    assert.equal(s.unknown.size,Number(action.type==='unknown'))
    assert.equal(s.blank,1-s.unknown.size)
    assert.equal(s.tried.size,0)
    const good=transition(transition(r,{type:'retry'}),{type:'grade',value:q.answers[0]})
    assert.equal(totalsFor(good).right,0)
    assert.equal(progress(bank,[good]).tried.size,1)
    assert.equal(progress(bank,[good]).unknown.size,0)
    const earlier=structuredClone(good)
    earlier.attempts[1].when=earlier.attempts[0].when-100
    assert.equal(progress(bank,[earlier]).unknown.size,0)
    assert.equal(toMistakes([],good.attempts).length,0)
    assert.equal(progress([{...q,senseId:'changed'}],[good]).tried.size,0)
    assert.equal(progress(bank,[good],undefined,'other').tried.size,0)
  }
  const self=transition(transition(createRun([q],{...standard,mode:'cards'},deck,1),{type:'flip'}),{type:'rate',known:true})
  assert.equal(progress(bank,[self]).answered.size,0)
  const guided=transition(createRun([q,bank[2],bank[4]],standard,deck,1),{type:'unknown'})
  assert.deepEqual(guided.order,[q.id,bank[2].id,bank[4].id,q.id])
})
test('Phủ nhóm 0, 1, 2, 5, hơn 5 mục, bộ lọc và 100 hạt giống',async()=>{
  const m=await fixture(),bank=m.bank
  for(const n of [0,1,2,5,6]){
    const expanded=bank.concat({...bank[0],id:"sixth",itemId:"sixth",equivalent:undefined})
    const rows=expanded.filter(q=>[...new Set(expanded.map(t=>t.itemId))].slice(0,n).includes(q.itemId))
    for(const count of [3,5,9]){
      const f={...standard,count,only:rows.map(x=>x.id)}
      for(let i=1;i<=100;i++)assert.equal(new Set(choose(pool(expanded,f),f,i).map(q=>q.itemId)).size,Math.min(n,count))
    }
  }
  for(const n of [0,1,2,5]){
    const stats=progress(m.bank,[])
    m.units.slice(n).forEach(x=>stats.seen.add(x.id))
    assert.equal(candidates(m,stats,{activity:'outside'},studyGroups[0]).length,n)
  }
  const rows=[{...bank[0],equivalent:'shared'},bank[1],{...bank[2],equivalent:'shared'},{...bank[4],approved:false}]
  const f={...standard,only:rows.map(q=>q.id)}
  assert.deepEqual(new Set(pool(rows,f).map(q=>q.itemId)),new Set([bank[0].itemId,bank[2].itemId]))
  assert.equal(choose(pool(rows,{...f,mode:'match'}),{...f,mode:'match'},2).length,0)
})
