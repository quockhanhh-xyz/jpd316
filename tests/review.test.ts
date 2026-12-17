import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DefaultScheduler,State} from 'ts-fsrs'
import {loadDeck} from '../app/src/model.ts'
import {makeBank} from '../app/src/demo/drills.ts'
import {templates,cardKey,preferred} from '../app/src/reviewCards.ts'
import {scheduler,library,model,fresh,grades,predict,applyGrade,parseDates} from '../app/src/scheduler.ts'
import {defaultsSrs,day,dayLength,due,queue,timing,zone,effective,type Graded,type Scheduled,type ReviewData,type SessionSrs} from '../app/src/reviewPlan.ts'
import {validateBackup} from '../app/src/backup.ts'

const deck=loadDeck(JSON.parse(readFileSync(new URL('../app/src/demo/station.json',import.meta.url),'utf8')))
const bank=makeBank(deck)
const {result:map,excluded}=templates(deck,bank)
const west=[...map.values()].filter(t=>t.item.id==='west')
const now=Date.parse('2026-12-14T01:00:00.000Z')
const engine=await scheduler(.9)
const native=await DefaultScheduler()
const create=(i:number,t=now):Scheduled=>{
  const row=west[i]
  return {id:row.id,semantic:row.semantic,version:row.version,anchor:row.places[0].anchor!,rev:0,paused:false,
    config:engine.config,library,model,card:fresh(engine,row.id,t)}
}
function data(...cards:Scheduled[]):ReviewData{
  return {settings:{...defaultsSrs},cards,events:[],sessions:[]}
}
const session:SessionSrs={id:'session',rev:1,updated:now,skipped:[],current:west[0].id,cardRev:0,back:true,ended:false}
function grade(before:Scheduled,at=now,rating:1|2|3|4=3):Graded{
  const {card,revlog}=native.review({card:before.card,now:new Date(at),grade:rating})
  return {id:'event',session:session.id,cardId:before.id,type:'grade',oldDue:due(before),settings:defaultsSrs,prior:session,
    at,before,after:{...before,rev:before.rev+1,card},log:revlog,source:'srs',zone,day:day(at),rating}
}
test('Ánh xạ hai chiều, từ ghép, loại đọc hiểu và câu thiếu căn cứ',()=>{
  assert.equal(bank.filter(x=>x.approved&&x.form==='choice').length,14)
  assert.equal(bank.filter(x=>x.approved&&x.form==='type').length,14)
  assert.equal(map.size,32)
  assert.deepEqual(['meaning','reverse','reading','writing','part','use','gap'].map(k=>[...map.values()].filter(t=>t.skill===k).length),[8,8,8,1,3,2,2])
  assert.equal(excluded.length,4)
  assert.ok(excluded.every(x=>x.q.skill==='story'))
  const a=west[0]
  assert.deepEqual(a.places.map(p=>p.anchor),['suggest-west-1','confirm-west-1'])
  assert.equal(preferred(a,'confirm-west-1').sentence,'confirm')
  assert.equal(new Set(west.map(x=>x.id)).size,4)
  assert.equal(west[1].direction,'vi-ja')
  assert.ok(!west[1].front.includes('にしぐち'))
  const q=bank.find(x=>x.id===a.question)!
  assert.notEqual(a.id,cardKey({...q,senseId:'second'},'meaning','ja-vi'))
  assert.notEqual(cardKey(q,'part','ja-kana','east'),cardKey(q,'part','ja-kana','west'))
  assert.equal(templates(deck,[{...q,approved:false}]).result.size,0)
  assert.equal(templates(deck,[{...q,answers:['a','b']}]).result.size,0)
  const origin=structuredClone(deck)
  origin.lesson.activity.dialogue.reverse()
  origin.items.reverse()
  const after=templates(origin,[{...q,why:q.why+'!'}]).result.get(a.id)!
  assert.equal(a.semantic,after.semantic)
  for(const t of map.values()){
    assert.ok(t.places.length&&t.answer&&t.why&&t.source&&t.version)
    if(['reading','part'].includes(t.skill))assert.ok(!(t.front+t.task).includes(t.answer))
  }
})
test('FSRS-7 khớp API bản cài ở cả 4 trạng thái và cả 4 mức, có ôn muộn',()=>{
  assert.deepEqual(engine.config,native.config)
  assert.equal(engine.config.weights.length,34)
  let card=fresh(engine,'test',now)
  assert.deepEqual(card,native.newCard({cardId:'test',now:new Date(now)}))
  const states=new Set<number>()
  for(const [i,rating] of ([1,2,3,4,1,3,4,3] as const).entries()){
    const t=card.dueAt.getTime()+(i===4?7*dayLength:0)
    const original=structuredClone(card)
    states.add(card.state)
    const preview=predict(engine,card,t)
    assert.deepEqual(preview,[...native.preview({card:original,now:new Date(t)})])
    for(const n of grades){
      const expected=native.review({card:original,grade:n,now:new Date(t)})
      const actual=applyGrade(engine,card,n,t)
      assert.deepEqual(actual,expected)
      assert.deepEqual(preview[n-1].card,expected.card)
      assert.deepEqual(preview[n-1].revlog,expected.revlog)
      assert.deepEqual(JSON.parse(JSON.stringify(actual),parseDates),expected)
      assert.deepEqual(card,original)
    }
    card=applyGrade(engine,card,rating,t).card
  }
  assert.deepEqual([...states].sort(),[0,1,2,3])
})
test('Mục tiêu thay đổi từ lần chấm sau, không biến đổi lịch cũ',async()=>{
  const c=create(0),copy=structuredClone(c)
  const high=await scheduler(.95)
  assert.ok(+applyGrade(high,c.card,3,now).card.dueAt<+applyGrade(engine,c.card,3,now).card.dueAt)
  assert.deepEqual(c,copy)
  assert.throws(()=>scheduler(0))
  assert.throws(()=>scheduler(1))
})
test('Đúng hạn đến mili giây, vắng 7 ngày, không kéo thẻ tương lai về nửa đêm',()=>{
  const a=grade(create(0),now,1).after
  const b=grade(create(1),now,4).after
  const rows=data(a,b)
  assert.equal(queue(rows,map,due(a)-1).ready.length,0)
  for(const t of [due(a),due(a)+1,due(a)+7*dayLength]){
    const q=queue(rows,map,t)
    assert.deepEqual(q.ready,[a])
    assert.deepEqual(q.future,[b])
    assert.equal(q.overdue.length,t===due(a)+7*dayLength?1:0)
  }
  assert.equal(queue(rows,map,due(a)).forecast[0].count,1)
  assert.equal(queue(rows,map,due(a)+7*dayLength).forecast[0].count,0)
  assert.equal(timing(grade(a,due(a),1)),'onTime')
  assert.equal(timing(grade(a,due(a)+dayLength)),'late')
})
test('Thứ tự học lại, học, ôn cũ, mới. Cách ly, tạm dừng, bỏ qua và giãn mục',()=>{
  const a=grade(create(0)).after,b=grade(create(1),now,1).after,c=grade(create(2)).after
  const replay=grade(c,due(c),1).after,d=create(3)
  const t=due(replay)
  const rows=data(a,b,replay,d)
  assert.deepEqual(queue(rows,map,t).ready.map(c=>c.card.state),[3,1,2,0])
  rows.settings.newLimit=rows.settings.oldLimit=0
  assert.deepEqual(queue(rows,map,t).ready,[replay,b])
  assert.equal(queue(rows,map,t).limited.length,2)
  b.paused=true
  replay.semantic='another'
  const q=queue(rows,map,t)
  assert.equal(q.held.length,1)
  assert.equal(q.paused.length,1)
  assert.equal(q.ready.length,0)
  const other=[...map.values()].find(t=>t.item.id==='east')!
  const east={...create(1),id:other.id,semantic:other.semantic,card:fresh(engine,other.id,now+1)}
  const s={...session,lastItem:'west'}
  assert.equal(queue(data(d,east),map,now+1,s).next,east)
  assert.equal(queue(data(d,east),map,now+1,{...s,skipped:[east.id]}).next,d)
})
test('Giới hạn 0, 1, mở thêm, không giới hạn, bù lượt và 23:59 → 00:01 Việt Nam',()=>{
  const t=Date.parse('2026-12-14T16:59:00Z')
  assert.equal(day(t),'2026-12-14')
  assert.equal(day(t+120000),'2026-12-15')
  const rows=data(create(0),create(1),create(2))
  rows.settings.newLimit=1
  const e=grade(rows.cards[0],t)
  rows.cards[0]=e.after
  rows.events.push(e)
  assert.equal(queue(rows,map,t).limited.length,2)
  assert.equal(queue(rows,map,t+120000).ready.length,1)
  assert.equal(queue(rows,map,t+120000).future.length,1)
  rows.settings.extra=day(t)
  assert.equal(queue(rows,map,t).ready.length,2)
  assert.equal(queue(rows,map,t+120000).ready.length,1)
  const reversal={...e,id:'void',type:'undo' as const,target:e.id}
  rows.events.push(reversal)
  assert.equal(effective(rows.events).length,0)
  rows.cards[0]=e.before
  delete rows.settings.extra
  assert.equal(queue(rows,map,t).newCount,0)
  rows.settings.newLimit=null
  assert.equal(queue(rows,map,t).ready.length,3)
  rows.cards=rows.cards.map(c=>grade(c).after)
  rows.settings.oldLimit=1
  const dueNow=due(rows.cards[0])
  const old={...grade(rows.cards[0],dueNow,1),id:'old-review'}
  rows.cards[0]=old.after
  rows.events.push(old)
  assert.equal(queue(rows,map,dueNow).oldCount,1)
  assert.equal(queue(rows,map,dueNow).ready.length,0)
  assert.equal(queue(rows,map,due(old.after)).ready[0].card.state,State.Relearning)
})
test('Bản sao kiểm tra phiên bản, ID, khóa trùng, UTC, trạng thái, nhật ký và liên kết',async()=>{
  const e=grade(create(0))
  const draft={format:'jpd316-progress',version:1,database:3,exportedAt:now,display:{dark:false,vi:true,ruby:true},stores:{
    sessions:[],attempts:[],stars:[],mistakes:[],runs:[],cardStates:[e.after],reviewEvents:[e],
    reviewSessions:[{...session,rev:2,undo:e.id,ended:true}],reviewSettings:[defaultsSrs]}}
  const moved=structuredClone(draft)
  const estimate=moved.stores.reviewEvents[0].after.card
  estimate.difficulty+=Number.EPSILON*estimate.difficulty
  estimate.scheduledDays+=Number.EPSILON*estimate.scheduledDays
  assert.notEqual(estimate.scheduledDays,e.after.card.scheduledDays)
  assert.notEqual(estimate.difficulty,e.after.card.difficulty)
  const roundTrip=await validateBackup(JSON.stringify(moved),deck)
  assert.deepEqual(roundTrip.stores.cardStates,moved.stores.cardStates)
  estimate.difficulty+=1e-9
  await assert.rejects(validateBackup(JSON.stringify(moved),deck))
  estimate.difficulty=e.after.card.difficulty
  estimate.dueAt=new Date(estimate.dueAt.getTime()+1)
  await assert.rejects(validateBackup(JSON.stringify(moved),deck))
  const valid=await validateBackup(JSON.stringify(draft),deck)
  assert.deepEqual(valid.stores.cardStates,[e.after])
  for(const alter of [
    (d:typeof draft)=>d.version++,
    (d:typeof draft)=>d.stores.cardStates.push(e.after),
    (d:typeof draft)=>d.stores.reviewEvents[0].session='missing',
    (d:typeof draft)=>d.stores.reviewEvents[0].log.rating=4,
    (d:typeof draft)=>d.stores.cardStates[0].card.stabilityFast++,
    (d:typeof draft)=>d.stores.cardStates[0].card.dueAt=new Date(NaN),
    (d:typeof draft)=>d.stores.reviewSessions[0].current='missing'
  ]){
    const bad=structuredClone(draft);alter(bad)
    await assert.rejects(validateBackup(JSON.stringify(bad),deck))
  }
})
