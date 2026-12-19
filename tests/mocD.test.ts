import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {MemoryRouter} from 'react-router-dom'
import {createServer} from 'vite'
import {studyModel,consent,digest,type Book,type Pack} from '../app/src/pack.ts'
import {loadDeck} from '../app/src/model.ts'
import {pathSchema,type Journey,type Reading} from '../app/src/books.ts'
import {validateBackup} from '../app/src/backup.ts'
import {compress} from '../app/src/history.ts'
import {candidates,journeyPlace,journeyScopeMissing,progress,resumePlace,studyGroups} from '../app/src/progress.ts'
import {matchKanjiCompound,reviewAnswerDisplay} from '../app/src/kanjiCard.ts'
import {choose,pool,standard} from '../app/src/drillPlan.ts'
import {batchBanner} from '../app/src/batchState.ts'
import {matchingRefs,primaryRef,sectionOf,unitMatchesFilter,type SourceFilter} from '../app/src/sourceFilters.ts'
import type {Scheduled} from '../app/src/reviewPlan.ts'
import type {Template} from '../app/src/reviewCards.ts'

function loadLesson(n:number){
  const pack=JSON.parse(readFileSync(`course/books/${String(n).padStart(2,'0')}.json`,'utf8')) as Pack
  const book:Book={
    id:pack.deckId,rev:1,stamp:'00000000-0000-4000-8000-0000000000'+String(n).padStart(2,'0'),
    at:1,pack,hash:'0'.repeat(64),edits:[],confirmed:{},personal:[],archived:[]
  }
  return studyModel(book)
}

test('D1: toàn bộ 20 bài (1.641 thẻ Kanji reading/part) dùng đúng nghĩa cụm, giữ nguyên ID/semantic/consent/đáp án và không lộ mặt trước',()=>{
  let total=0,matched=0,diffCount=0
  for(let i=1;i<=20;i++){
    const m=loadLesson(i)
    for(const c of m.cards.values()){
      if(c.item.kind==='kanji'&&(c.skill==='reading'||c.skill==='part')){
        total++
        const u=m.units.find(x=>x.id===c.item.id)!
        const target=u.targets.find(t=>t.id===c.question)!
        const expected=u.compounds.find(cp=>cp.text===c.front)!
        assert.ok(expected,`L${i} ${u.ja} front=${c.front} phải tìm thấy cụm`)
        if(expected.meaning!==u.vi)diffCount++
        const resolved=matchKanjiCompound(u,{skill:c.skill,prompt:c.front,questionId:c.question,answers:target.answers,why:c.why})
        assert.deepEqual(resolved,expected)
        const d=reviewAnswerDisplay(c,u,{vi:true,ruby:true})
        assert.equal(d.subMeaning,expected.meaning)
        assert.equal(d.answer,target.answers.join(' / '))
        assert.equal(c.meaning,expected.meaning)
        assert.equal(c.reading,expected.read)
        assert.equal(c.term,expected.text)
        assert.ok(!c.front.includes(c.answer),'Mặt trước không được chứa đáp án')
        assert.equal(c.blocked,!target.checked,'Thẻ gốc hợp lệ không cần xác nhận')
        assert.ok(consent(u,target).length>0)
        if(c.skill==='part'){
          assert.equal(d.showReading,d.answer!==expected.read)
          if(d.showReading)assert.equal(d.readingPrefix,'Cả từ · ')
        }
        matched++
      }
    }
  }
  assert.equal(total,1641)
  assert.equal(matched,1641)
  assert.equal(diffCount,1457)

  // Kiểm đích danh 米 (米国), 際 (国際), 流 (交流)
  const m11=loadLesson(11)
  const bei=[...m11.cards.values()].filter(c=>c.item.ja==='米'&&(c.skill==='reading'||c.skill==='part'))
  assert.equal(bei.length,2)
  for(const c of bei){
    assert.equal(c.front,'米国')
    assert.equal(c.meaning,'nước Mỹ')
    assert.equal(c.answer,c.skill==='reading'?'べいこく':'べい')
  }
  const m1=loadLesson(1)
  const sai=[...m1.cards.values()].find(c=>c.item.ja==='際'&&c.skill==='reading')!
  assert.equal(sai.front,'国際')
  assert.equal(sai.meaning,'quốc tế')
  const ryu=[...m1.cards.values()].find(c=>c.item.ja==='流'&&c.skill==='reading')!
  assert.equal(ryu.front,'交流')
  assert.equal(ryu.meaning,'giao lưu')
})

test('D1 render thực: cụm thứ hai, cụm không khớp, trùng mặt chữ, tắt nghĩa/furigana và thẻ không phải Kanji',async()=>{
  const vite=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'silent'})
  try{
    const [{Explanation},{Context},{BooksContext},{DrillsContext},{WorkedExample}]=await Promise.all([
      vite.ssrLoadModule('/src/review.tsx'),
      vite.ssrLoadModule('/src/ui.tsx'),
      vite.ssrLoadModule('/src/bookContext.tsx'),
      vite.ssrLoadModule('/src/drillContext.tsx'),
      vite.ssrLoadModule('/src/drillReview.tsx')
    ])

    const m11=loadLesson(11)
    const beiUnit=m11.units.find(u=>u.ja==='米')!
    const beiReadingCard=[...m11.cards.values()].find(c=>c.item.id===beiUnit.id&&c.skill==='reading')!
    const beiPartCard=[...m11.cards.values()].find(c=>c.item.id===beiUnit.id&&c.skill==='part')!
    const m1=loadLesson(1)
    const wordUnit=m1.units.find(u=>u.ja==='参加')!
    const wordReadingCard=[...m1.cards.values()].find(c=>c.item.id===wordUnit.id&&c.skill==='reading')!
    const wordReverseCard=[...m1.cards.values()].find(c=>c.item.kind==='word'&&c.skill==='reverse')!
    assert.ok(wordReverseCard)

    const fakeScheduled=(t:Template):Scheduled=>({
      id:t.id,semantic:t.semantic,version:t.version,anchor:t.places[0].anchor!,rev:0,paused:false,
      library:'ts-fsrs@6.0.1',model:'FSRS-7',config:{desiredRetention:{1:0.9}},
      card:{cardId:t.id,state:0,dueAt:new Date(1700000000000),lastReviewAt:null,reps:0,lapses:0,learningStep:0,stability:0,stabilityFast:0,difficulty:0,scheduleStatus:'new',scheduledDays:0}
    } as unknown as Scheduled)

    const renderExplanation=(t:Template,models:ReturnType<typeof loadLesson>[],opts:{vi:boolean,ruby:boolean},compact:boolean)=>{
      const studyVal={deck:models[0].deck,options:{dark:false,...opts},toggle:()=>{},saved:undefined}
      const booksVal={models,demo:models[0].deck,reading:[],stored:[],ready:true,error:'',ensure:async()=>[],install:async()=>{},draft:()=>{},save:async()=>true,mark:()=>{}}
      return renderToStaticMarkup(
        React.createElement(MemoryRouter,{initialEntries:['/review/run/test']},
          React.createElement(Context.Provider,{value:studyVal},
            React.createElement(BooksContext.Provider,{value:booksVal},
              React.createElement(Explanation,{t,c:fakeScheduled(t),compact})
            )
          )
        )
      )
    }

    // 1. Cụm thứ hai (米国 là compounds[1] của 米): compact và đầy đủ
    const htmlBeiCompact=renderExplanation(beiReadingCard,[m11],{vi:true,ruby:true},true)
    assert.ok(htmlBeiCompact.includes('<h2 lang="ja">べいこく</h2>'))
    assert.ok(htmlBeiCompact.includes('<p class="srsSub">nước Mỹ</p>'))
    assert.ok(!htmlBeiCompact.includes('<p class="srsSub">gạo, Mỹ</p>'))
    assert.ok(!htmlBeiCompact.includes('>gạo</p>'))

    const htmlBeiFull=renderExplanation(beiReadingCard,[m11],{vi:true,ruby:true},false)
    assert.ok(htmlBeiFull.includes('米国（べいこく）'))
    assert.ok(htmlBeiFull.includes('nước Mỹ'))

    // Kỹ năng part (âm một chữ べい khác cách đọc cả cụm べいこく)
    const htmlBeiPart=renderExplanation(beiPartCard,[m11],{vi:true,ruby:true},true)
    assert.ok(htmlBeiPart.includes('<h2 lang="ja">べい</h2>'))
    assert.ok(htmlBeiPart.includes('Cả từ · <span lang="ja">べいこく</span>'))
    assert.ok(htmlBeiPart.includes('<p class="srsSub">nước Mỹ</p>'))

    // 2. Tắt nghĩa (vi=false) và tắt Furigana (ruby=false)
    const htmlBeiNoVi=renderExplanation(beiReadingCard,[m11],{vi:false,ruby:true},true)
    assert.ok(!htmlBeiNoVi.includes('srsSub'))
    assert.ok(!htmlBeiNoVi.includes('Nghĩa của chữ'))
    const htmlBeiPartNoRuby=renderExplanation(beiPartCard,[m11],{vi:true,ruby:false},true)
    assert.ok(!htmlBeiPartNoRuby.includes('srsReading'))
    assert.ok(!htmlBeiPartNoRuby.includes('<rt>'))
    const htmlBeiFullNoViNoRuby=renderExplanation(beiReadingCard,[m11],{vi:false,ruby:false},false)
    assert.ok(htmlBeiFullNoViNoRuby.includes('<p><b lang="ja">米国</b></p>'))
    assert.ok(!htmlBeiFullNoViNoRuby.includes('</b> · nước Mỹ'))
    assert.ok(!htmlBeiFullNoViNoRuby.includes('<rt>'))

    // 3. Cụm không khớp: KHÔNG lấy compounds[0] ("米 · gạo"), ghi rõ "Nghĩa của chữ 米"
    const unmatchedCard:Template={...beiReadingCard,front:'米飯',term:'米飯',question:'missing-q',answer:'べいはん',meaning:'',reading:''}
    const htmlUnmatched=renderExplanation(unmatchedCard,[m11],{vi:true,ruby:true},true)
    assert.ok(htmlUnmatched.includes('<p class="srsSub">Nghĩa của chữ 米: gạo, Mỹ</p>'))
    assert.ok(!htmlUnmatched.includes('>gạo</p>'))
    assert.ok(!htmlUnmatched.includes('こめ'))
    const htmlUnmatchedNoVi=renderExplanation(unmatchedCard,[m11],{vi:false,ruby:true},true)
    assert.ok(!htmlUnmatchedNoVi.includes('srsSub'))

    // 4. Trùng mặt chữ (homographs trong compounds):
    // 4a. Phân biệt được qua cách đọc -> lấy đúng cụm khớp
    const homographPack=structuredClone(m11.book.pack)
    const homoUnit=homographPack.items.find(u=>u.id===beiUnit.id)!
    homoUnit.compounds=[
      {text:'上手',read:'じょうず',meaning:'giỏi'},
      {text:'上手',read:'うわて',meaning:'bề trên'}
    ]
    const homoModel=studyModel({...m11.book,pack:homographPack})
    const homoCardDistinct:Template={...beiReadingCard,front:'上手',term:'上手',question:'q-homo-1',answer:'うわて',meaning:'',reading:'',why:'Cách đọc là うわて.'}
    const htmlHomoDistinct=renderExplanation(homoCardDistinct,[homoModel],{vi:true,ruby:true},true)
    assert.ok(htmlHomoDistinct.includes('<p class="srsSub">bề trên</p>'))
    assert.ok(!htmlHomoDistinct.includes('giỏi'))

    // 4b. Trùng mặt chữ mơ hồ (không khớp duy nhất) -> KHÔNG lấy cụm đầu tiên
    const ambigPack=structuredClone(m11.book.pack)
    const ambigUnit=ambigPack.items.find(u=>u.id===beiUnit.id)!
    ambigUnit.compounds=[
      {text:'上手',read:'うわて',meaning:'bề trên'},
      {text:'上手',read:'うわて',meaning:'tay phải (sân khấu)'}
    ]
    const ambigModel=studyModel({...m11.book,pack:ambigPack})
    const ambigCard:Template={...beiReadingCard,front:'上手',term:'上手',question:'q-homo-2',answer:'うわて',meaning:'',reading:'',why:'Cùng mặt chữ.'}
    const htmlHomoAmbig=renderExplanation(ambigCard,[ambigModel],{vi:true,ruby:true},true)
    assert.ok(htmlHomoAmbig.includes('<p class="srsSub">Nghĩa của chữ 米: gạo, Mỹ</p>'))
    assert.ok(!htmlHomoAmbig.includes('bề trên'))
    assert.ok(!htmlHomoAmbig.includes('tay phải'))

    // 5. Thẻ không phải Kanji (Từ vựng + chiều ngược Việt → Nhật + chỉnh sửa cá nhân)
    const editedM1=studyModel({...m1.book,edits:[{item:wordUnit.id,sense:wordUnit.sense,field:'vi',base:wordUnit.vi,value:'tham gia (ghi chú riêng)',at:Date.now(),rev:1,deleted:false}]})
    const editedWordCard=[...editedM1.cards.values()].find(c=>c.item.id===wordUnit.id&&c.skill==='reading')!
    const htmlWord=renderExplanation(editedWordCard,[editedM1],{vi:true,ruby:true},true)
    assert.ok(htmlWord.includes('<h2 lang="ja">さんか</h2>'))
    assert.ok(htmlWord.includes('<p class="srsSub">tham gia (ghi chú riêng)</p>'))
    const htmlReverse=renderExplanation(wordReverseCard,[m1],{vi:true,ruby:false},true)
    assert.ok(htmlReverse.includes('<h2 lang="ja">'+wordReverseCard.answer+'</h2>'))
    assert.ok(htmlReverse.includes('<p class="srsReading"><span lang="ja">'+wordReverseCard.reading+'</span></p>'))
    assert.ok(wordReadingCard.front==='参加')

    // 6. WorkedExample trên drillReview.tsx cho cụm thứ hai (米国) và cụm không khớp
    const beiQ=m11.bank.find(q=>q.itemId===beiUnit.id&&q.skill==='reading')!
    const renderWorked=(q:typeof beiQ,opts:{vi:boolean,ruby:boolean})=>{
      const studyVal={deck:m11.deck,options:{dark:false,...opts},toggle:()=>{},saved:undefined}
      const drillsVal={sources:[m11],bank:m11.bank,runs:[],stars:[],errors:[],star:()=>{},create:()=>{},send:()=>{}}
      return renderToStaticMarkup(
        React.createElement(MemoryRouter,null,
          React.createElement(Context.Provider,{value:studyVal},
            React.createElement(DrillsContext.Provider,{value:drillsVal},
              React.createElement(WorkedExample,{q})
            )
          )
        )
      )
    }
    const htmlWorked=renderWorked(beiQ,{vi:true,ruby:true})
    assert.ok(htmlWorked.includes('米国'))
    assert.ok(htmlWorked.includes('べいこく'))
    assert.ok(htmlWorked.includes('nước Mỹ'))
    assert.ok(!htmlWorked.includes('こめ'))
    assert.equal(renderWorked({...beiQ,id:'unmatched',prompt:'米飯',answers:['べいはん']},{vi:true,ruby:true}),'')
  }finally{
    await vite.close()
  }
})

test('D2: Học mới giữ Phần, khớp đúng ref/anchor qua các nhóm liên tiếp, tương thích bản sao cũ/mới và cảnh báo khi nguồn mất',async()=>{
  const m1=loadLesson(1)
  const sources=m1.book.pack.sources
  const stats0=progress(m1.bank,[])
  const noticeScope={activity:'act-1',source:'s',section:'s:frame-notice',group:'',kind:''}
  const list1=candidates(m1,stats0,noticeScope,studyGroups[0])
  assert.deepEqual(list1.map(u=>u.ja),['先着','定員'])

  // Nhóm 1 (1 mục)
  const j1:Journey={
    activity:'act-1',source:'s',section:'s:frame-notice',group:'',kind:'',
    ids:[list1[0].id],started:1700000000000,token:'11111111-1111-4111-8111-111111111111',
    size:1,visited:[],index:-1,stamp:m1.book.stamp
  }
  assert.equal(pathSchema.parse(j1).section,'s:frame-notice')
  // Trước khi vào mục: giữ hoạt động mở đầu
  const pIntro=journeyPlace(m1,j1)!
  assert.equal(pIntro.activity,'act-1')
  assert.equal(pIntro.item,undefined)

  // Vào mục đầu tiên: 先着 với đúng anchor Khung thông báo (không phải Từ cuối bài)
  const j1Item:Journey={...j1,index:0,visited:[list1[0].id]}
  const p1=journeyPlace(m1,j1Item)!
  assert.equal(p1.item,list1[0].id)
  assert.equal(p1.anchor,'notice-4c4bcae408')
  const ref1=list1[0].refs.find(r=>r.id===p1.anchor)!
  assert.equal(sectionOf(ref1,sources).key,'s:frame-notice')

  // Kiểm resumePlace sửa neo sai nếu place trỏ nhầm ref cũ
  const track1:Reading={id:m1.book.id,place:p1,seen:[list1[0].id],answered:[],at:1700000001000,journey:j1Item}
  assert.equal(resumePlace(track1,m1).anchor,'notice-4c4bcae408')
  const wrongAnchorTrack:Reading={...track1,place:{...p1,anchor:'end-f9af389679',sentence:'end-f9af389679'}}
  assert.equal(resumePlace(wrongAnchorTrack,m1).anchor,'notice-4c4bcae408')

  // Tổng kết -> nhóm 2 vẫn giữ section s:frame-notice -> ra 定員, không tràn sang Từ cuối bài
  const statsAfter1=progress(m1.bank,[],track1)
  const j1Done:Journey={...j1Item,index:1}
  const more1=candidates(m1,statsAfter1,j1Done,studyGroups[0]).filter(x=>!j1Done.ids.includes(x.id)).slice(0,j1Done.size??5)
  assert.deepEqual(more1.map(u=>u.ja),['定員'])

  const j2:Journey={...j1Done,ids:[more1[0].id],index:0,visited:[more1[0].id]}
  const p2=journeyPlace(m1,j2)!
  assert.equal(p2.item,more1[0].id)
  assert.equal(p2.anchor,'notice-211cc248fb')
  const ref2=more1[0].refs.find(r=>r.id===p2.anchor)!
  assert.equal(sectionOf(ref2,sources).key,'s:frame-notice')

  // Nhóm 3 hết mục trong Khung thông báo -> rỗng, không mở rộng âm thầm
  const track2:Reading={...track1,place:p2,seen:[list1[0].id,more1[0].id],journey:{...j2,index:1}}
  const statsAfter2=progress(m1.bank,[],track2)
  assert.equal(candidates(m1,statsAfter2,track2.journey!,studyGroups[0]).length,0)

  // Hồ sơ cũ không có section: parse hợp lệ và KHÔNG suy ra section
  const legacyJourney={activity:'act-1',source:'s',group:'',kind:'',ids:[list1[0].id],started:1700000000000,stamp:m1.book.stamp,index:0}
  const parsedLegacy=pathSchema.parse(legacyJourney)
  assert.equal(parsedLegacy.section,undefined)

  // Không lọc theo nguồn -> giữ quy tắc theo tình huống
  const actJourney:Journey={activity:'act-1',source:'',group:'',kind:'',ids:[list1[0].id],started:1700000000000,stamp:m1.book.stamp,index:0}
  assert.equal(journeyScopeMissing(m1,actJourney),false)
  assert.equal(journeyPlace(m1,actJourney)?.activity,'act-1')

  // Nguồn/phần không còn sau cập nhật -> báo thiếu, không mở rộng âm thầm
  const removedPack=structuredClone(m1.book.pack)
  removedPack.items=removedPack.items.map(u=>({...u,refs:u.refs.filter(r=>sectionOf(r,sources).key!=='s:frame-notice')}))
    .filter(u=>u.refs.length>0)
  const removedModel=studyModel({...m1.book,stamp:'22222222-2222-4222-8222-222222222222',pack:removedPack})
  assert.equal(journeyScopeMissing(removedModel,j1Done),true)
  assert.deepEqual(candidates(removedModel,progress(removedModel.bank,[]),j1Done,studyGroups[0]),[])

  // Kiểm bản sao (validateBackup) đọc được cả bản mới có section lẫn bản cũ không có section
  const demo=loadDeck(JSON.parse(readFileSync('app/src/demo/station.json','utf8')))
  const realHash=await digest(m1.book.pack)
  const realBook:Book={...m1.book,hash:realHash}
  const makeBackup=async(journey:Journey)=>{
    const stores={
      sessions:[],runs:[],attempts:[],mistakes:[],stars:[],
      cardStates:[],reviewSessions:[],reviewEvents:[],reviewSettings:[],
      heads:[{id:realBook.id,stamp:realBook.stamp,rev:1}],
      books:compress([realBook]),
      reading:[{id:realBook.id,place:p1,seen:[list1[0].id],answered:[],at:1700000001000,journey}]
    }
    const payload={
      format:'jpd316-progress' as const,version:3 as const,database:5 as const,exportedAt:1700000002000,
      display:{dark:false,vi:true,ruby:true},stores,
      versions:{[realBook.id]:realBook.pack.datasetVersion},
      counts:Object.fromEntries(Object.entries(stores).map(([k,v])=>[k,v.length]))
    }
    const checksum=await digest(payload)
    return JSON.stringify({...payload,checksum})
  }
  const newBackup=await validateBackup(await makeBackup(j1Item),demo)
  assert.equal((newBackup.stores.reading[0] as Reading).journey?.section,'s:frame-notice')
  const oldBackup=await validateBackup(await makeBackup(parsedLegacy),demo)
  assert.equal((oldBackup.stores.reading[0] as Reading).journey?.section,undefined)

  // Hồi quy 定員 (WB nhóm 1 có, nhóm 2 không), 参加 (1 lần), Nhóm 0, Bài 11 (SGK/k2 + chỉ đọc), Bài 20 (貯)
  const teiin=m1.units.find(u=>u.ja==='定員')!
  assert.equal(unitMatchesFilter(teiin,{source:'w',section:'',group:'1'},sources),true)
  assert.equal(unitMatchesFilter(teiin,{source:'w',section:'',group:'2'},sources),false)
  assert.equal(m1.units.filter(u=>u.ja==='参加').length,1)

  const m11=loadLesson(11)
  const m11Stats=progress(m11.bank,[])
  const m11Read=m11.units.filter(u=>u.kind==='read')
  assert.ok(m11Read.length>0)
  for(const r of m11Read)assert.equal(m11Stats.eligible.has(r.id),false,'Mục chỉ đọc không vào ứng viên Học mới')
  const k2Filter:SourceFilter={source:'k',section:'k:target',group:''}
  const m11K2Cands=candidates(m11,m11Stats,{activity:'act-1',...k2Filter,kind:'kanji'},studyGroups[0])
  assert.ok(m11K2Cands.length>0)
  for(const u of m11K2Cands){
    const j:Journey={activity:'act-1',...k2Filter,kind:'kanji',ids:[u.id],started:1,stamp:m11.book.stamp,index:0}
    const pl=journeyPlace(m11,j)!
    assert.ok(matchingRefs(u,k2Filter,m11.book.pack.sources).some(r=>r.id===pl.anchor))
  }

  const m20=loadLesson(20)
  const cho=m20.units.find(u=>u.ja==='貯')!
  assert.ok(cho)
  assert.equal(unitMatchesFilter(cho,{source:'k',section:'k:target',group:''},m20.book.pack.sources),true)
  const choPlace=journeyPlace(m20,{activity:'act-1',source:'k',section:'k:target',group:'',kind:'kanji',ids:[cho.id],started:1,stamp:m20.book.stamp,index:0})!
  assert.equal(choPlace.anchor,primaryRef(cho,{source:'k',section:'k:target',group:''},m20.book.pack.sources)!.id)

  // Kiểm Nhóm 0 trên bài có mở đầu
  const all20=Array.from({length:20},(_,i)=>loadLesson(i+1))
  const mWith0=all20.find(m=>m.units.some(u=>u.targets.some(t=>t.checked)&&u.refs.some(r=>r.group===0)))!
  assert.ok(mWith0)
  const g0Filter:SourceFilter={source:'',section:'',group:'0'}
  const g0Cands=candidates(mWith0,progress(mWith0.bank,[]),{activity:mWith0.book.pack.activities[0].id,...g0Filter},studyGroups[0])
  assert.ok(g0Cands.length>0)
  for(const u of g0Cands){
    const pl=journeyPlace(mWith0,{activity:mWith0.book.pack.activities[0].id,...g0Filter,ids:[u.id],started:1,stamp:mWith0.book.stamp,index:0})!
    assert.equal(u.refs.find(r=>r.id===pl.anchor)?.group,0)
  }
})

test('D3: phạm vi lọc Bài 1 Workbook Nhóm 1 (12 mục -> 3 luyện được -> 7 câu, 9 chỉ tra), chỉ tra và 1 mục không đủ ghép',()=>{
  const m1=loadLesson(1)
  const sources=m1.book.pack.sources
  const wb1=m1.units.filter(u=>(u.kind==='word'||u.kind==='lookup')&&unitMatchesFilter(u,{source:'w',section:'',group:'1'},sources))
  assert.equal(wb1.length,12)
  const lookupOnly=wb1.filter(u=>!u.targets.length)
  assert.equal(lookupOnly.length,9)
  const wb1Ids=new Set(wb1.map(u=>u.id))
  const handoffQs=m1.bank.filter(q=>q.approved&&q.group!=='story'&&wb1Ids.has(q.itemId))
  assert.equal(handoffQs.length,7)
  assert.equal(new Set(handoffQs.map(q=>q.itemId)).size,3)

  // Không bao giờ lấy câu ngoài phạm vi dù yêu cầu 10 câu
  const f10={...standard,only:handoffQs.map(q=>q.id),count:10}
  const picked=choose(pool(m1.bank,f10),f10,42)
  assert.equal(picked.length,7)
  assert.ok(picked.every(q=>wb1Ids.has(q.itemId)))

  // Chỉ tra: 0 câu khả dụng
  const lookupIds=new Set(lookupOnly.map(u=>u.id))
  const lookupQs=m1.bank.filter(q=>q.approved&&q.group!=='story'&&lookupIds.has(q.itemId))
  assert.equal(lookupQs.length,0)
  assert.equal(pool(m1.bank,{...standard,only:[]}).length,0)

  // Một mục duy nhất không đủ ghép cặp nhưng vẫn luyện được bằng hướng dẫn
  const oneId=wb1.find(u=>u.targets.some(t=>t.checked))!.id
  const oneQs=m1.bank.filter(q=>q.approved&&q.itemId===oneId)
  const matchF={...standard,mode:'match' as const,only:oneQs.map(q=>q.id),count:6}
  assert.equal(choose(pool(m1.bank,matchF),matchF,1).length,0)
  const guideF={...standard,mode:'guide' as const,only:oneQs.map(q=>q.id),count:5}
  const oneGuide=choose(pool(m1.bank,guideF),guideF,1)
  assert.ok(oneGuide.length>0&&oneGuide.every(q=>q.itemId===oneId))
})

test('D4: phân loại đầy đủ 8 trạng thái nhập lô, role status/alert và không bao giờ gắn tiêu đề lỗi cho kết quả bình thường',()=>{
  assert.equal(batchBanner({kind:'idle'},0,0,20,false),null)

  const busy=batchBanner({kind:'busy',label:'Đang xử lý lô…'},0,0,20,false)!
  assert.equal(busy.role,'status')
  assert.equal(busy.isError,false)

  const upToDate=batchBanner({kind:'upToDate',message:'Tất cả bài đã ở bản mới nhất.'},0,0,20,false)!
  assert.equal(upToDate.role,'status')
  assert.equal(upToDate.isError,false)
  assert.equal(upToDate.heading,'Đã ở bản mới nhất')
  assert.ok(!/Chưa thể|Không thể|Chưa lưu/.test(upToDate.heading))

  const skipped=batchBanner({kind:'skippedNewer',message:'Giữ nguyên gói cá nhân mới hơn (1 bài). Không có bài nào cần cập nhật.'},0,0,20,false)!
  assert.equal(skipped.role,'status')
  assert.equal(skipped.isError,false)
  assert.ok(!/Chưa thể|Không thể|Chưa lưu/.test(skipped.heading))

  const saved=batchBanner({kind:'saved',count:10},0,0,20,false)!
  assert.equal(saved.role,'status')
  assert.equal(saved.isError,false)
  assert.equal(saved.heading,'Đã lưu 10 bài · 20 bài sẵn sàng học')
  assert.ok(!/Chưa thể|Không thể|Chưa lưu/.test(saved.heading))

  const previewZero=batchBanner({kind:'preview'},3,0,20,false)!
  assert.equal(previewZero.role,'status')
  assert.equal(previewZero.isError,false)
  assert.ok(previewZero.body.includes('Không có thay đổi'))

  const previewChanges=batchBanner({kind:'preview'},10,10,20,false)!
  assert.equal(previewChanges.role,'status')
  assert.equal(previewChanges.isError,false)
  assert.equal(previewChanges.heading,'Xem trước 10 tệp · 10 thay đổi')

  const inputErr=batchBanner({kind:'inputError',message:'Chọn tối đa 20 gói, tổng 48 MiB.'},0,0,20,false)!
  assert.equal(inputErr.role,'alert')
  assert.equal(inputErr.isError,true)
  assert.equal(inputErr.heading,'Không thể xem trước lô')

  const commitErr=batchBanner({kind:'commitError',message:'Không ghi được lô.'},3,3,20,false)!
  assert.equal(commitErr.role,'alert')
  assert.equal(commitErr.isError,true)
  assert.equal(commitErr.heading,'Chưa lưu được lô')
})
