import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {initial,loadDeck} from '../app/src/model.ts'
import {contextOf,makeBank,validateBank} from '../app/src/demo/drills.ts'
import {choose,face,pool,standard,solution,type Filter} from '../app/src/drillPlan.ts'
import {compatible,createRun,question,toMistakes,totalsFor,transition} from '../app/src/drillSession.ts'
import {difference,grade} from '../app/src/grade.ts'
const deck=loadDeck(JSON.parse(readFileSync(new URL('../app/src/demo/station.json',import.meta.url),'utf8')))
const bank=makeBank(deck)
const q=(id:string)=>bank.find(x=>x.id===id)!
const west=q('read-west')
const match:Filter={...standard,mode:'match',count:6}
const exam:Filter={...standard,mode:'exam'}
const seed=93915
test('Ngân hàng phủ toàn bộ mục, ID và khóa đáp án không đổi khi đổi thứ tự',()=>{
  assert.equal(bank.length,28)
  assert.equal(bank.filter(x=>x.approved).length,28)
  assert.equal(new Set(bank.map(x=>x.itemId)).size,14)
  const other=structuredClone(deck)
  other.items.reverse()
  other.lesson.activity.dialogue.reverse()
  assert.deepEqual(makeBank(other),bank)
  for(const item of deck.items.filter(x=>x.kind==='word')){
    assert.ok(q('read-'+item.id)&&q('meaning-'+item.id))
  }
  for(const x of bank.filter(x=>x.form==='choice')){
    assert.equal(x.options.filter(o=>grade(x,o.text).verdict==='right').length,1)
    assert.equal(x.options.slice().reverse().filter(o=>grade(x,o.text).verdict==='right').length,1)
  }
})
test('Từ chối ID, nguồn, đáp án rỗng, tham chiếu, phương án trùng sau chuẩn hóa',()=>{
  const m=q('meaning-west')
  for(const rows of [[west,west],[{...west,source:'other'}],[{...west,answers:[' ']}],[{...west,senseId:'missing'}],
    [{...west,anchor:'plan-east-2'}],[{...west,task:''}],[{...m,options:[m.options[0],{...m.options[1],text:' '+m.options[0].text.toUpperCase()}]}]])
    assert.throws(()=>validateBank(rows,deck))
})
test('Đề mơ hồ bị tách khỏi điểm, sổ lỗi và phiên tự chọn',()=>{
  const x=q('use-check')
  const rows=validateBank([{...x,answers:x.options.map(o=>o.text)}],deck)
  assert.equal(pool(rows,exam).length,0)
  let r=createRun(rows,exam,deck,seed)
  r=transition(transition(r,{type:'confirm'}),{type:'submit'})
  assert.equal(totalsFor(r).excluded,1)
  assert.equal(totalsFor(r).total,0)
  assert.deepEqual(toMistakes([],r.attempts),[])
})
test('Biến thể kana, âm dài, âm đục, âm ngắt, kana nhỏ và dạng chữ',()=>{
  for(const a of ['にしぐち',' ニシグチ ','ﾆｼｸﾞﾁ','にしく\u3099ち'])assert.equal(grade(west,a).verdict,'right')
  for(const a of ['にしくち','にしっぐち','にしぐちー','にし ぐち','西口'])assert.equal(grade(west,a).verdict,'wrong')
  assert.equal(grade(q('read-works-now'),'こうじちゆう').verdict,'wrong')
  assert.equal(grade(q('read-works-now'),'こうじちゅ').verdict,'wrong')
  assert.equal(grade(q('read-clock'),'とけー').verdict,'wrong')
  assert.equal(grade(q('write-west'),'にしぐち').issue,'Cần viết bằng Kanji')
  assert.equal(grade(q('write-west'),'西口').verdict,'right')
  assert.equal(grade(q('part-k-gate'),'ぐち').verdict,'right')
  assert.equal(grade(q('part-k-gate'),'ひがしぐち').verdict,'wrong')
  assert.equal(grade(q('read-east'),'ひがしぐち').verdict,'right')
  assert.equal(grade(q('gap-check'),'デスネ').verdict,'wrong')
  assert.equal(grade(q('gap-suggestion'),'にしませんか').verdict,'right')
  assert.deepEqual(difference('にしくち','にしぐち',true),[['にし','く','ち'],['にし','ぐ','ち']])
})
test('Không lộ lời giải trên mặt gõ và mặt thẻ trước khi lật',()=>{
  for(const x of bank.filter(x=>x.form==='type')){
    const display=JSON.stringify(face(x,standard))
    assert.ok(!display.includes(x.answers[0])&&!display.includes(x.why))
  }
  for(const direction of ['meaning','reading','reverse'] as const){
    const f:Filter={...standard,mode:'cards',direction}
    for(const x of pool(bank,f)){
      const front=face(x,f)
      assert.deepEqual(front.choices,[])
      const hidden=solution(x,f).replace(/^〜/,'')
      assert.ok(!JSON.stringify(front).includes(hidden),x.id+' '+direction)
    }
  }
})
test('Hạt cố định, 0–3 mục, trùng nghĩa, ghép không khả thi và 6 cặp',()=>{
  const rows=pool(bank,match)
  for(const n of [0,1,2,3]){
    const small=rows.slice(0,n)
    assert.equal(choose(small,match,seed).length,n<2?0:n)
    assert.equal(choose(small,standard,seed).length,n)
    if(n<2)assert.throws(()=>createRun(small,match,deck,seed))
  }
  const same={...rows[1],answers:rows[0].answers}
  assert.equal(pool([rows[0],same],match).length,1)
  const picked=choose(rows,match,seed)
  assert.equal(picked.length,6)
  assert.deepEqual(picked,choose(rows,match,seed))
  const r=createRun(picked,match,deck,seed)
  assert.notDeepEqual(r.pairLeft,r.pairRight)
  const wrong=transition(transition(r,{type:'left',id:r.order[0]}),{type:'right',id:r.order[1]})
  assert.equal(wrong.attempts.length,1)
  assert.equal(toMistakes([],wrong.attempts).length,1)
  assert.equal(wrong.matches.length,0)
})
test('Mục hiện tại, đã đánh dấu, giới hạn kỹ năng và đề hỗn hợp',()=>{
  const f:Filter={...standard,current:'west',scope:'current'}
  assert.equal(pool(bank,f).length,3)
  assert.deepEqual(pool(bank,{...f,skill:'reading'}),[west])
  assert.equal(pool(bank,{...f,scope:'stars'},['west']).length,3)
  for(let i=0;i<45;i++){
    const rows=choose(bank,{...exam,count:10},i)
    assert.equal(new Set(rows.map(q=>q.id)).size,10)
    assert.equal(new Set(rows.map(q=>q.form)).size,2)
  }
})
test('Lật không sinh lượt. Tự đánh giá riêng với điểm tự động',()=>{
  const r=createRun([west],{...standard,mode:'cards',direction:'reading'},deck,seed)
  const flipped=transition(r,{type:'flip'})
  assert.equal(flipped.attempts.length,0)
  const rated=transition(flipped,{type:'rate',known:false})
  assert.equal(totalsFor(rated).total,0)
  assert.equal(totalsFor(rated).unknown,1)
  assert.deepEqual(toMistakes([],rated.attempts),[])
})
test('Học có hướng dẫn giãn cách hai câu và mỗi câu chỉ trở lại một lần',()=>{
  const r=createRun([west,q('read-east'),q('read-clock'),q('read-eki')],standard,deck,seed)
  let n=r
  for(let i=0;i<12&&n.stage!=='done';i++){
    n=transition(n,{type:'grade',value:'sai'})
    if(i===0)assert.deepEqual(n.order.slice(0,4),['read-west','read-east','read-clock','read-west'])
    n=transition(n,{type:'next'})
  }
  assert.equal(n.stage,'done')
  assert.equal(n.order.length,8)
  assert.equal(totalsFor(n).wrong,4)
  const short=transition(createRun([west],standard,deck,seed),{type:'grade',value:'x'})
  assert.deepEqual(short.order,[west.id,west.id])
})
test('Đề lấy đáp án cuối, chặn nộp hai lần, tách điểm sửa đúng và lỗi mở lại',()=>{
  let r=createRun(choose(bank,exam,seed),exam,deck,seed)
  for(let i=0;i<5;i++){
    r=transition(r,{type:'draft',value:'sai'})
    if(i)r=transition(r,{type:'draft',value:question(r).answers[0]})
    r=transition(r,{type:'next'})
  }
  r=transition(transition(r,{type:'confirm'}),{type:'submit'})
  assert.equal(transition(r,{type:'submit'}),r)
  assert.equal(totalsFor(r).right,4)
  assert.equal(totalsFor(r).wrong,1)
  assert.equal(totalsFor(r).total,5)
  const errors=toMistakes([],r.attempts)
  assert.equal(errors.length,1)
  const correction={...errors[0].events[0],id:'retake',verdict:'right' as const}
  const fixed=toMistakes(errors,[correction,correction])
  assert.ok(fixed[0].fixed)
  assert.equal(fixed[0].events.length,2)
  assert.equal(toMistakes(fixed,[{...correction,id:'other',verdict:'wrong'}])[0].fixed,false)
  assert.equal(totalsFor(r).right,4)
})
test('Bỏ trống tính vào mẫu số và không phát sinh lỗi',()=>{
  const r=transition(transition(createRun([west],exam,deck,seed),{type:'confirm'}),{type:'submit'})
  assert.equal(totalsFor(r).blank,1)
  assert.equal(totalsFor(r).total,1)
  assert.deepEqual(toMistakes([],r.attempts),[])
})
test('Cùng từ ở tin 3 và 6, không chấm lại với nội dung mới',()=>{
  const from={...initial(deck),sentence:'confirm',anchor:'confirm-west-1',item:'west'}
  assert.equal(contextOf(west,deck,from).offset,12)
  assert.equal(contextOf(west,deck).offset,5)
  const r=createRun([west],standard,deck,seed,from)
  assert.ok(compatible(r,bank,deck))
  assert.ok(!compatible(r,[{...west,why:'đã sửa'}],deck))
  assert.ok(!compatible(r,[],deck))
})
