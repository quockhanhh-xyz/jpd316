import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {studyModel,type Book} from '../app/src/pack.ts'
import {parseIndex} from '../app/src/included.ts'
import {choose,pool,standard,type Filter,type Mode} from '../app/src/drillPlan.ts'
import {emptySourceFilter,unitMatchesFilter} from '../app/src/sourceFilters.ts'
import {
  countFieldLabelForMode,
  countSetupBreakdown,
  describeRunScope,
  formatAvailabilitySummary,
  formatMixPartNote,
  formatMixStatus,
  formatResumeRunLabel,
  formatReviewCompleteHeading,
  formatStartAction,
  groupDialogueLines,
  isCustomMixConfig,
  resolveEmptyReviewCta,
  shouldCollapseSourceWhy,
  unitLabelForMode,
} from '../app/src/practiceDisplay.ts'

async function loadLesson1(){
  const indexRaw=JSON.parse(await readFile(resolve('course/index.json'),'utf8'))
  const course=parseIndex(indexRaw)
  const l1=course.lessons[0]
  const pack=JSON.parse(await readFile(resolve('course/books',String(l1.number).padStart(2,'0')+'.json'),'utf8'))
  const book:Book={
    id:l1.id,
    stamp:'test-l1',
    rev:1,
    at:1700000000001,
    hash:l1.hash,
    pack,
    edits:[],
    personal:[],
    archived:[],
    confirmed:{},
  }
  return studyModel(book)
}

test('G2: Bài 1 giữ 129 mục, loại 4 hoạt động (không gộp 133 mục kiến thức) cùng bảng 5 chế độ WB1',async()=>{
  const m=await loadLesson1()
  const available=pool(m.bank,standard,[],[])
  const breakdown=countSetupBreakdown(available)
  assert.equal(breakdown.itemCount,129)
  assert.equal(m.book.pack.activities.length,4)
  assert.equal(m.book.pack.activities.flatMap(a=>a.questions).length,5)
  assert.equal(breakdown.storyCount,0)
  assert.equal(breakdown.questionCount,248-5)
  const summary=formatAvailabilitySummary(breakdown,'guide',available.length)
  assert.equal(summary,'129 mục · 243 câu khả dụng')
  assert.ok(!summary.includes('133'))

  // WB1 filter on vocab -> 12 items, 3 trainable, 7 questions
  const wb1Units=m.units.filter(u=>(u.kind==='word'||u.kind==='lookup')&&unitMatchesFilter(u,{source:'w',section:'',group:'1'},m.book.pack.sources))
  assert.equal(wb1Units.length,12)
  const wb1Ids=new Set(wb1Units.map(u=>u.id))
  const wb1Qs=m.bank.filter(q=>q.approved&&q.group!=='story'&&wb1Ids.has(q.itemId))
  assert.equal(new Set(wb1Qs.map(q=>q.itemId)).size,3)
  assert.equal(wb1Qs.length,7)
  const only=wb1Qs.map(q=>q.id)

  const expected:[Mode,number,number,string][]=[
    ['guide',7,5,'Bắt đầu 5 câu'],
    ['cards',3,3,'Học 3 thẻ'],
    ['write',12,5,'Bắt đầu 5 câu'],
    ['match',3,3,'Ghép 3 cặp'],
    ['exam',7,5,'Bắt đầu 5 câu'],
  ]
  for(const [mode,expAvail,expChosen,expCta] of expected){
    const f:Filter={...standard,mode,only,count:5,direction:'meaning'}
    const rows=pool(m.bank,f,[],[])
    const picked=choose(rows,f,42)
    assert.equal(rows.length,expAvail,`WB1 ${mode} available`)
    assert.equal(picked.length,expChosen,`WB1 ${mode} chosen`)
    assert.equal(formatStartAction(mode,picked.length),expCta)
    assert.ok(picked.every(q=>wb1Ids.has(q.itemId)),`WB1 ${mode} must stay inside WB1 itemIds`)
  }
})

test('G2: đơn vị câu/thẻ/cặp, nút bắt đầu, nhãn tiếp tục và bảo vệ Đề nhanh /mix',()=>{
  assert.equal(unitLabelForMode('guide'),'câu')
  assert.equal(unitLabelForMode('cards'),'thẻ')
  assert.equal(unitLabelForMode('match'),'cặp')
  assert.equal(countFieldLabelForMode('cards'),'Số thẻ')
  assert.equal(countFieldLabelForMode('match'),'Số cặp')
  assert.equal(countFieldLabelForMode('exam'),'Số câu')

  assert.equal(formatStartAction('guide',5),'Bắt đầu 5 câu')
  assert.equal(formatStartAction('cards',3),'Học 3 thẻ')
  assert.equal(formatStartAction('match',3),'Ghép 3 cặp')
  assert.equal(formatStartAction('guide',0),'Bắt đầu luyện')
  assert.equal(formatStartAction('guide',5,{locked:true}),'Bắt đầu luyện')
  assert.equal(formatStartAction('guide',5,{confirmNew:true}),'Bắt đầu phiên khác · 5 câu')

  assert.equal(formatMixStatus('match',120,6,6),'6 cặp ghép được (từ 120 ứng viên) · 6 bài đóng góp')
  assert.ok(!formatMixStatus('match',120,6,6).includes('120 cặp'))
  assert.equal(formatMixStatus('cards',45,10,8),'45 thẻ phù hợp · 10 thẻ trong lượt này · 8 bài đóng góp')
  assert.equal(formatMixPartNote('match',12,1,6,6),'12 ứng viên · 1 cặp được chọn')
  assert.equal(formatMixPartNote('cards',0,0,5,10),'Không có thẻ theo bộ lọc')

  const all=['l1','l2','l3']
  assert.equal(isCustomMixConfig(['l1','l2','l3'],all,emptySourceFilter,'all',[]),false)
  assert.equal(isCustomMixConfig(['l1','l2'],all,emptySourceFilter,'all',[]),true)
  assert.equal(isCustomMixConfig(all,all,{source:'w',section:'',group:''},'all',[]),true)
  assert.equal(isCustomMixConfig(all,all,emptySourceFilter,'weak',[]),true)
  assert.equal(isCustomMixConfig(all,all,emptySourceFilter,'all',['word']),true)

  assert.equal(formatResumeRunLabel({filter:{...standard,mode:'guide'},cursor:1,order:['a','b','c','d','e'],questions:[],matches:[],pairLeft:[]}),'Tiếp tục · câu 2/5')
  assert.equal(formatResumeRunLabel({filter:{...standard,mode:'cards'},cursor:0,order:['a','b','c'],questions:[],matches:[],pairLeft:[]}),'Tiếp tục thẻ · 1/3 thẻ')
  assert.equal(formatResumeRunLabel({filter:{...standard,mode:'match'},cursor:0,order:[],questions:[],matches:['a'],pairLeft:['a','b','c']}),'Tiếp tục ghép · 1/3 cặp')
  assert.equal(describeRunScope({filter:{...standard,only:['q1','q2']},questions:[{itemId:'u1'},{itemId:'u2'}] as never,editions:undefined}),'Phạm vi riêng · 2 mục')
})

test('G3: gộp nhãn người nói liên tiếp giống nhau mà giữ nguyên thứ tự và nội dung Nhật',()=>{
  const grouped=groupDialogueLines([
    {id:'1',speaker:'Đọc thông báo',ja:'お知らせ1'},
    {id:'2',speaker:'Đọc thông báo',ja:'お知らせ2'},
    {id:'3',speaker:'Đọc thông báo',ja:'お知らせ3'},
    {id:'4',speaker:'Đọc thông báo',ja:'お知らせ4'},
  ])
  assert.equal(grouped.length,1)
  assert.equal(grouped[0].speaker,'Đọc thông báo')
  assert.deepEqual(grouped[0].lines.map(l=>l.id),['1','2','3','4'])

  const alternating=groupDialogueLines([
    {id:'a',speaker:'A',ja:'はい'},
    {id:'b',speaker:'B',ja:'いいえ'},
    {id:'c',speaker:'A',ja:'そうですか'},
  ])
  assert.equal(alternating.length,3)
  assert.deepEqual(alternating.map(g=>g.speaker),['A','B','A'])
})

test('G4 & G5: tiêu đề hoàn thành ôn, CTA động khi chưa có thẻ và gom giải thích nguồn khi tắt công tắc',()=>{
  assert.equal(formatReviewCompleteHeading(0,0),'Chưa chấm thẻ nào')
  assert.equal(formatReviewCompleteHeading(2,2),'Đã ôn 2 thẻ · 2 lượt')
  assert.equal(formatReviewCompleteHeading(2,3),'Đã ôn 2 thẻ · 3 lượt')

  assert.deepEqual(resolveEmptyReviewCta([]),{label:'Nhập học liệu',to:'/import'})
  assert.deepEqual(
    resolveEmptyReviewCta([{id:'garden',title:'Khu vườn · Tự tạo',firstPath:'/study/garden/a/b'}]),
    {label:'Mở Khu vườn',to:'/study/garden/a/b'}
  )
  assert.deepEqual(
    resolveEmptyReviewCta(
      [
        {id:'jp-l01',title:'Bài 1 · 仲間とつながる',firstPath:'/study/jp-l01/1'},
        {id:'jp-l11',title:'Bài 11 · ライフスタイル',firstPath:'/study/jp-l11/1'},
      ],
      'jp-l11',
      '/study/jp-l11/recent'
    ),
    {label:'Mở Bài 11',to:'/study/jp-l11/recent'}
  )

  assert.equal(shouldCollapseSourceWhy({vi:true,ruby:true}),false)
  assert.equal(shouldCollapseSourceWhy({vi:false,ruby:true}),true)
  assert.equal(shouldCollapseSourceWhy({vi:true,ruby:false}),true)
  assert.equal(shouldCollapseSourceWhy({vi:false,ruby:false}),true)
})
