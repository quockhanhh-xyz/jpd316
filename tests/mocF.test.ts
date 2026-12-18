import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {studyModel,type Book,type Unit} from '../app/src/pack.ts'
import {parseIndex,type Collection} from '../app/src/included.ts'
import {progress} from '../app/src/progress.ts'
import {normalizeQuery} from '../app/src/librarySearch.ts'
import {
  computeScopeStats,
  countExtraFilters,
  filterStudyRows,
  formatInLessonRow,
  formatKanjiMetaLine,
  formatKanjiReadings,
  formatProgressRatio,
  formatUnitListReading,
  lessonProgressState,
  resetDraftFilters,
  sanitizeDraftFilters
} from '../app/src/studyDisplay.ts'
import {sanitizeFilter} from '../app/src/sourceFilters.ts'

const indexRaw=JSON.parse(await readFile(resolve('course/index.json'),'utf8'))
const course:Collection=parseIndex(indexRaw)

const models=await Promise.all(course.lessons.map(async l=>{
  const file=String(l.number).padStart(2,'0')+'.json'
  const pack=JSON.parse(await readFile(resolve('course/books',file),'utf8'))
  const book:Book={
    id:l.id,stamp:`stamp-${l.id}`,rev:1,at:1700000000000+l.number,hash:l.hash,
    pack,edits:[],personal:[],archived:[],confirmed:{}
  }
  return studyModel(book)
}))

test('F1: đơn vị mục nhất quán và trạng thái Mở bài / Học tiếp theo lịch sử thật',()=>{
  const m1=models[0]
  const stats1=progress(m1.bank,[])
  const approvedNonStory=m1.bank.filter(q=>q.approved&&q.group!=='story')
  assert.equal(stats1.eligible.size,129,'Bài 1 phải giữ đúng 129 mục đủ điều kiện')
  assert.equal(approvedNonStory.length,249,'Bài 1 có đúng 249 câu đã duyệt ngoài story')

  assert.equal(formatProgressRatio(0,stats1.eligible.size),'0/129 mục')
  assert.equal(formatProgressRatio(12,stats1.eligible.size),'12/129 mục')
  assert.equal(formatProgressRatio(0,0),'Chỉ tra cứu')

  // Fresh profile: not started -> Mở bài, no redundant Mở đầu bài
  const fresh=lessonProgressState({
    hasReading:false,answeredCount:0,eligibleCount:129,
    resumeUrl:'/study/jp-l01/lesson-01/act-1/l-1/scene',
    firstUrl:'/study/jp-l01/lesson-01/act-1/l-1/scene'
  })
  assert.equal(fresh.started,false)
  assert.equal(fresh.actionLabel,'Mở bài')
  assert.equal(fresh.showStartLink,false)
  assert.equal(fresh.ratioText,'0/129 mục')

  // Studied at a deeper anchor -> Học tiếp + showStartLink=true
  const studied=lessonProgressState({
    hasReading:true,answeredCount:2,eligibleCount:129,
    resumeUrl:'/study/jp-l01/lesson-01/act-1/l-1/word/ref-1/u-1',
    firstUrl:'/study/jp-l01/lesson-01/act-1/l-1/scene'
  })
  assert.equal(studied.started,true)
  assert.equal(studied.actionLabel,'Học tiếp')
  assert.equal(studied.showStartLink,true)
  assert.equal(studied.ratioText,'2/129 mục')

  // Lookup-only pack -> Chỉ tra cứu
  const lookupOnly=lessonProgressState({
    hasReading:false,answeredCount:0,eligibleCount:0,
    resumeUrl:'/study/custom/l/a/s/scene',firstUrl:'/study/custom/l/a/s/scene'
  })
  assert.equal(lookupOnly.ratioText,'Chỉ tra cứu')
  assert.equal(lookupOnly.actionLabel,'Mở bài')
})

test('F2: lọc nháp, đếm nguồn Bài 1, Workbook Nhóm 1 (12 mục/3 luyện/7 câu/9 chỉ tra), 定員 và 参加',()=>{
  const m1=models[0]
  const stats1=progress(m1.bank,[])
  const wordTab=m1.units.filter(u=>u.kind==='word'||u.kind==='lookup')
  const baseArgs={
    units:wordTab,packSources:m1.book.pack.sources,deckId:m1.book.id,
    stars:[],seen:stats1.seen,answered:stats1.answered,eligible:stats1.eligible,
    cards:[],needs:stats1.needs,errors:[]
  }

  const allRows=filterStudyRows({...baseArgs,query:'',sf:{source:'',section:'',group:''},status:''})
  const sgkRows=filterStudyRows({...baseArgs,query:'',sf:{source:'s',section:'',group:''},status:''})
  const wbRows=filterStudyRows({...baseArgs,query:'',sf:{source:'w',section:'',group:''},status:''})
  const kRows=filterStudyRows({...baseArgs,query:'',sf:{source:'k',section:'',group:''},status:''})
  assert.equal(allRows.length,232)
  assert.equal(sgkRows.length,196)
  assert.equal(wbRows.length,106)
  assert.equal(kRows.length,1)

  // Fake-empty queries do not filter out items
  for(const raw of ['',' ','   ','\u3000']){
    const r=filterStudyRows({...baseArgs,query:raw,sf:{source:'',section:'',group:''},status:''})
    assert.equal(r.length,232)
  }

  // Draft isolation & reset
  const draft1=sanitizeDraftFilters('w',{section:'',group:'1',status:''},wordTab,m1.book.pack.sources)
  assert.deepEqual(draft1,{section:'',group:'1',status:''})
  assert.equal(countExtraFilters({section:draft1.section,group:draft1.group},draft1.status),1)
  assert.deepEqual(resetDraftFilters(),{section:'',group:'',status:''})

  // Invalid group for source gets sanitized away cleanly
  const badDraft=sanitizeDraftFilters('k',{section:'w:drill',group:'99',status:'Chỉ tra'},wordTab,m1.book.pack.sources)
  assert.deepEqual(badDraft,{section:'',group:'',status:'Chỉ tra'})

  // WB Nhóm 1 exact stats + 定員 in WB1, excluded in WB2, 参加 once
  const sfWb1=sanitizeFilter({source:'w',section:'',group:'1'},wordTab,m1.book.pack.sources)
  const wb1=filterStudyRows({...baseArgs,query:'',sf:sfWb1,status:''})
  const wb1Stats=computeScopeStats(wb1,m1.bank)
  assert.equal(wb1Stats.total,12)
  assert.equal(wb1Stats.trainable,3)
  assert.equal(wb1Stats.questions,7)
  assert.equal(wb1Stats.lookupOnly,9)
  assert.ok(wb1.some(u=>u.ja==='定員'),'定員 phải có ở Workbook Nhóm 1')
  assert.equal(wb1.filter(u=>u.ja==='参加').length,1,'参加 chỉ xuất hiện một lần')

  const sfWb2=sanitizeFilter({source:'w',section:'',group:'2'},wordTab,m1.book.pack.sources)
  const wb2=filterStudyRows({...baseArgs,query:'',sf:sfWb2,status:''})
  assert.equal(wb2.some(u=>u.ja==='定員'),false,'定員 không thuộc Workbook Nhóm 2')

  // Chỉ tra status -> 0 câu luyện
  const wb1Lookup=filterStudyRows({...baseArgs,query:'',sf:sfWb1,status:'Chỉ tra'})
  const wb1LookupStats=computeScopeStats(wb1Lookup,m1.bank)
  assert.equal(wb1LookupStats.total,9)
  assert.equal(wb1LookupStats.trainable,0)
  assert.ok(wb1LookupStats.summary.includes('0 câu luyện'))
})

test('F4: toàn bộ 970 chữ Kanji trong 20 bài không bao giờ hiện cách đọc cả từ ghép đứng một mình dưới chữ đơn',()=>{
  let kanjiChecked=0
  let readChecked=0
  for(const m of models){
    const stats=progress(m.bank,[])
    for(const u of m.units){
      if(u.kind==='kanji'){
        kanjiChecked++
        const reading=formatUnitListReading(u,true)
        assert.ok(reading,`Kanji ${u.ja} (${m.book.id}) phải có thông tin đọc hợp lệ khi bật Furigana`)
        assert.equal(formatUnitListReading(u,false),undefined,`Tắt Furigana phải ẩn dòng đọc của ${u.ja}`)
        for(const c of u.compounds){
          if(c.text!==u.ja&&c.read){
            assert.notEqual(
              reading.text,
              c.read,
              `LỖI: Kanji ${u.ja} (${m.book.id}) đang hiện cách đọc cụm "${c.read}" (${c.text}) đứng một mình!`
            )
          }
        }
      }else if(u.kind==='read'){
        readChecked++
        const reading=formatUnitListReading(u,true)
        assert.equal(reading?.text,u.kana,`Mục chỉ đọc ${u.ja} phải giữ cách đọc chính từ đó`)
        assert.equal(u.targets.length,0,`Mục chỉ đọc ${u.ja} không có câu luyện`)
        assert.equal(stats.eligible.has(u.id),false,`Mục chỉ đọc ${u.ja} không nằm trong eligible`)
      }
    }
  }
  assert.equal(kanjiChecked,970)
  assert.equal(readChecked,95)

  // Explicit F4 spot checks: 貯 (Bài 20), 叶える (Bài 20), 惣菜 (Bài 11), 肩 (Bài 12), シェフ (Bài 2)
  const cho=models[19].units.find(u=>u.ja==='貯'&&u.kind==='kanji')!
  const choRead=formatUnitListReading(cho,true)
  assert.equal(choRead?.kind,'onkun')
  assert.equal(choRead?.text,'チョ · た-める')
  assert.ok(!choRead?.text.includes('ちょきん'))

  const kanaeru=models[19].units.find(u=>u.ja==='叶える'&&u.kind==='read')!
  assert.equal(formatUnitListReading(kanaeru,true)?.text,'かなえる')

  const souzai=models[10].units.find(u=>u.ja==='惣菜'&&u.kind==='read')!
  assert.equal(formatUnitListReading(souzai,true)?.text,'そうざい')

  const chef=models[1].units.find(u=>u.ja==='シェフ'&&u.kind==='word')!
  assert.equal(formatUnitListReading(chef,true),undefined,'シェフ không lặp lại kana trùng mặt chữ')

  // Fallback synthetic Kanji without kana/on/kun -> must pair full compound text with reading
  const syntheticKanji:Pick<Unit,'kind'|'ja'|'kana'|'on'|'kun'|'compounds'>={
    kind:'kanji',ja:'貯',kana:'',on:'',kun:'',
    compounds:[{text:'貯金',read:'ちょきん',meaning:'tiền tiết kiệm'}]
  }
  const fb=formatUnitListReading(syntheticKanji,true)
  assert.equal(fb?.kind,'compound')
  assert.equal(fb?.text,'貯金（ちょきん）')
})

test('F4: tìm trong bài hiển thị đúng cụm khớp (米国/べいこく/nước Mỹ/nuoc my, 国際, 交流) và tôn trọng công tắc',()=>{
  const kome=models[10].units.find(u=>u.ja==='米'&&u.kind==='kanji')!
  for(const q of ['米国','べいこく','nước Mỹ','nuoc my']){
    const row=formatInLessonRow(kome,normalizeQuery(q),{vi:true,ruby:true})
    assert.equal(row.primaryJa,'米国',`Query ${q} phải hiện cụm 米国`)
    assert.equal(row.reading?.text,'べいこく')
    assert.equal(row.meaning,'nước Mỹ')
    assert.equal(row.matchedCompound,'米国')
    assert.ok(row.matchNote?.includes('Từ ghép của 米'))
    // Original kanji meaning untouched
    assert.equal(kome.vi,'gạo, Mỹ')
  }

  // Switches OFF hide reading / meaning cleanly while keeping match identity
  const noRuby=formatInLessonRow(kome,normalizeQuery('べいこく'),{vi:true,ruby:false})
  assert.equal(noRuby.reading,undefined)
  assert.equal(noRuby.meaning,'nước Mỹ')
  assert.ok(noRuby.matchNote?.includes('Khớp cách đọc'))

  const noVi=formatInLessonRow(kome,normalizeQuery('nuoc my'),{vi:false,ruby:true})
  assert.equal(noVi.meaning,undefined)
  assert.equal(noVi.reading?.text,'べいこく')
  assert.ok(noVi.matchNote?.includes('Khớp nghĩa Việt'))

  // Bài 1 Kanji: 国際 (際) and 交流 (流)
  const sai=models[0].units.find(u=>u.ja==='際'&&u.kind==='kanji')!
  const kokusai=formatInLessonRow(sai,normalizeQuery('国際'),{vi:true,ruby:true})
  assert.equal(kokusai.primaryJa,'国際')
  assert.equal(kokusai.matchedCompound,'国際')
  assert.ok(kokusai.matchNote?.includes('Từ ghép của 際'))

  const ryu=models[0].units.find(u=>u.ja==='流'&&u.kind==='kanji')!
  const kouryu=formatInLessonRow(ryu,normalizeQuery('交流'),{vi:true,ruby:true})
  assert.equal(kouryu.primaryJa,'交流')
  assert.equal(kouryu.matchedCompound,'交流')
  assert.ok(kouryu.matchNote?.includes('Từ ghép của 流'))

  // Kanji metadata never renders empty labels
  assert.equal(formatKanjiMetaLine({han:'Kiên',radical:'130 · 肉',strokes:8}),'Hán Việt: Kiên · Bộ 130 · 肉 · 8 nét')
  assert.equal(formatKanjiMetaLine({han:'Kiên',radical:'',strokes:0}),'Hán Việt: Kiên')
  assert.equal(formatKanjiMetaLine({han:'',radical:'',strokes:0}),'')
  assert.deepEqual(formatKanjiReadings({on:'チョ',kun:''}),[{label:'On',value:'チョ'}])
  assert.deepEqual(formatKanjiReadings({on:'',kun:''}),[])
})
