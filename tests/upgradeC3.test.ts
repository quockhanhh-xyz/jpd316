import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {consent,packFile,studyModel,type Pack} from '../app/src/pack.ts'
import {changes} from '../app/src/books.ts'
import {sourceKey,sourceLabel,sourceVolumeName} from '../app/src/sourceFilters.ts'

const K2_SHA='16122973b16446cde616290bdbce62145e506b2d77bde6a4f238cf5dcf2d5d51'

test('Mốc C: đủ 352 chữ đích (№ 357–708) và 53 mục chỉ đọc trên Bài 11–20, tách bạch Tập 1/Tập 2 và bảo toàn 293 Kanji SGK',async()=>{
  const vol1Set=new Set<string>()
  for(let i=1;i<=10;i++){
    const pack=JSON.parse(readFileSync(`course/books/${String(i).padStart(2,'0')}.json`,'utf8')) as Pack
    for(const it of pack.items){
      if(it.kind==='kanji'&&it.refs.some(r=>r.source==='k'))vol1Set.add(it.ja)
    }
  }
  assert.equal(vol1Set.size,356)

  const vol2Nums=new Set<number>()
  const vol2Set=new Set<string>()
  let sgkCount=0,mergedCount=0,newK2Count=0,readCount=0
  for(let lesson=11;lesson<=20;lesson++){
    const name=`${String(lesson).padStart(2,'0')}.json`
    const pack=await packFile(new File([readFileSync(`course/books/${name}`)],name))
    const k2=pack.sources.find(s=>s.id==='k2')
    assert.ok(k2,`Bài ${lesson} phải có nguồn k2`)
    assert.equal(k2.pages,103)
    assert.equal(k2.sha256,K2_SHA)
    assert.equal(sourceKey('k2',pack.sources),'k')
    assert.equal(sourceLabel('k',pack.sources),'Sách Kanji')
    assert.ok(sourceVolumeName('k2',pack.sources).includes('中級2'))

    for(const it of pack.items){
      if(it.kind==='kanji'){
        const hasS=it.refs.some(r=>r.source==='s')
        const hasK2=it.refs.some(r=>r.source==='k2')
        if(hasS)sgkCount++
        if(hasS&&hasK2)mergedCount++
        if(!hasS&&hasK2)newK2Count++
        if(hasK2){
          vol2Set.add(it.ja)
          assert.equal(vol1Set.has(it.ja),false,`Không trùng Tập 1: ${it.ja}`)
          const ref=it.refs.find(r=>r.source==='k2')!
          const m=ref.places[0]?.zone.match(/^№ (\d+)$/)
          assert.ok(m,`Thiếu số thứ tự № cho ${it.ja}`)
          vol2Nums.add(Number(m[1]))
          assert.ok(it.han&&it.radical&&it.strokes>0&&it.vi,`Thiếu thông tin Kanji cho ${it.ja}`)
          assert.ok(it.targets.length>=2,`Chữ đích ${it.ja} phải có mục tiêu luyện`)
        }
      }
      if(it.kind==='read'&&it.refs.some(r=>r.source==='k2')){
        readCount++
        assert.equal(it.targets.length,0,`Mục chỉ đọc ${it.ja} không được có mục tiêu luyện/ôn`)
      }
    }
  }
  assert.equal(sgkCount,293,'Phải bảo toàn đủ 293 mục Kanji SGK cũ ở Bài 11–20')
  assert.equal(mergedCount,31)
  assert.equal(newK2Count,321)
  assert.equal(vol2Set.size,352)
  assert.equal(vol2Nums.size,352)
  for(let n=357;n<=708;n++)assert.ok(vol2Nums.has(n),`Thiếu chữ đích № ${n}`)
  assert.equal(readCount,53)
})

test('C3: nâng cấp an toàn giữ nguyên xác nhận thẻ khi chỉ bổ sung nguồn k2, tách lịch khi đổi nghĩa/đáp án, giữ bản sửa cá nhân',async()=>{
  const nextPack=await packFile(new File([readFileSync('course/books/11.json')],'11.json'))
  // Dựng gói cũ 1.0.1 giả lập (trước khi gộp k2): bỏ nguồn k2, bỏ unit u-kanji2-/u-read2-, bỏ ref k2 trên unit đã gộp
  const oldRaw=structuredClone(nextPack)
  oldRaw.datasetVersion='1.0.1'
  oldRaw.sources=oldRaw.sources.filter(s=>s.id!=='k2')
  oldRaw.items=oldRaw.items
    .filter(it=>!it.id.startsWith('u-kanji2-')&&!it.id.startsWith('u-read2-'))
    .map(it=>({...it,refs:it.refs.filter(r=>r.source!=='k2')}))
  const oldPack=await packFile(new File([JSON.stringify(oldRaw)],'11.json'))

  // Tìm một mục Kanji SGK cũ đã được gộp thêm ref k2 (ví dụ 居 trong Bài 11)
  const mergedNew=nextPack.items.find(it=>it.kind==='kanji'&&it.refs.some(r=>r.source==='s')&&it.refs.some(r=>r.source==='k2'))!
  const mergedOld=oldPack.items.find(it=>it.id===mergedNew.id)!
  assert.ok(mergedOld&&mergedNew)
  assert.equal(mergedOld.refs.some(r=>r.source==='k2'),false)
  assert.equal(mergedNew.refs.some(r=>r.source==='k2'),true)

  const target0=mergedOld.targets[0]
  assert.ok(target0)
  const oldPlan=await changes(oldPack)
  const oldBook=oldPlan.resolve({})
  oldBook.confirmed[target0.id]=consent(mergedOld,target0)
  oldBook.edits.push({item:mergedOld.id,sense:mergedOld.sense,field:'note',base:'',value:'Ghi chú học viên cũ',at:Date.now(),rev:1,deleted:false})

  // 1. Nâng cấp lên gói mới 1.1.0 (chỉ thêm ref k2 + mục mới): confirmed phải được di chuyển tự động, giữ nguyên card.id và thẻ không bị khóa
  const oldModel=studyModel(oldBook)
  const oldCard=[...oldModel.cards.values()].find(c=>c.question===target0.id)
  assert.ok(oldCard&&!oldCard.blocked)
  const upgradePlan=await changes(nextPack,oldBook)
  assert.equal(upgradePlan.same,false)
  const upgradedBook=upgradePlan.resolve({})
  assert.equal(upgradedBook.confirmed[target0.id],consent(mergedNew,mergedNew.targets.find(t=>t.id===target0.id)!))
  const upgradedModel=studyModel(upgradedBook)
  const card=upgradedModel.cards.get(oldCard.id)
  assert.ok(card&&!card.blocked,'Thẻ FSRS đã xác nhận phải giữ nguyên ID và không bị khóa khi chỉ bổ sung nguồn k2')
  assert.equal(upgradedBook.edits.some(e=>e.value==='Ghi chú học viên cũ'),true,'Phải giữ nguyên ghi chú cá nhân')

  // 2. Cài lại đúng gói 1.1.0 lần nữa là idempotent
  const repeatPlan=await changes(nextPack,upgradedBook)
  assert.equal(repeatPlan.same,true)

  // 3. Nếu nghĩa/đáp án thực sự thay đổi, KHÔNG tự di chuyển confirmed (bắt buộc xác nhận lại)
  const changedRaw=structuredClone(nextPack)
  changedRaw.datasetVersion='1.2.0'
  const changedUnit=changedRaw.items.find(it=>it.id===mergedNew.id)!
  const changedTarget=changedUnit.targets.find(t=>t.id===target0.id)!
  if(changedTarget.skill==='meaning'){
    changedUnit.vi=changedUnit.vi+' (đổi nghĩa)'
    changedTarget.answers=[changedUnit.vi]
  }else{
    changedTarget.task='Đề đã đổi nội dung'
  }
  const changedPack=await packFile(new File([JSON.stringify(changedRaw)],'11.json'))
  const strictPlan=await changes(changedPack,upgradedBook)
  const strictBook=strictPlan.resolve({})
  assert.notEqual(strictBook.confirmed[target0.id],consent(changedUnit,changedTarget))
  const strictModel=studyModel(strictBook)
  const strictCard=[...strictModel.cards.values()].find(c=>c.question===target0.id)
  assert.ok(strictCard&&!strictCard.blocked,'Mục tiêu mới đã kiểm có thể dùng ngay')
  assert.notEqual(strictCard.semantic,oldCard.semantic,'Không dùng lịch cũ cho đáp án đã thay đổi')
})
