import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {studyModel,type Book,type Pack} from '../app/src/pack.ts'
import {pool,standard} from '../app/src/drillPlan.ts'
import {planMix} from '../app/src/mix.ts'
import {
  emptySourceFilter,
  groupLabel,
  groupOptions,
  matchingRefs,
  primaryRef,
  questionMatchesFilter,
  sanitizeFilter,
  sectionOf,
  sectionOptions,
  sourceKey,
  sourceLabel,
  sourceOptions,
  unitMatchesFilter,
  type SourceFilter
} from '../app/src/sourceFilters.ts'

function loadLesson(n:number){
  const pack=JSON.parse(readFileSync(`course/books/${String(n).padStart(2,'0')}.json`,'utf8')) as Pack
  const book:Book={
    id:pack.deckId,rev:1,stamp:'00000000-0000-4000-8000-0000000000'+String(n).padStart(2,'0'),
    at:1,pack,hash:'0'.repeat(64),edits:[],confirmed:{},personal:[],archived:[]
  }
  return studyModel(book)
}

test('Ánh xạ nguồn chuẩn, dự trù hai tập Kanji và giữ tên gốc cho nguồn lạ hoặc gói nhập mã trùng',()=>{
  const stdSources:Pack['sources']=[
    {id:'s',title:'できる日本語 中級 本冊',pages:155,edition:'2e'},
    {id:'w',title:'できる日本語 中級 ことば・表現ワークブック',pages:198,edition:'1e'},
    {id:'k',title:'「できる日本語」準拠 漢字たまご 中級1',pages:108,edition:'1e'},
    {id:'k2',title:'「できる日本語」準拠 漢字たまご 中級2',pages:103,edition:'1e'},
    {id:'self',title:'Sân nhà',pages:0,edition:'Tự viết'},
  ]
  assert.equal(sourceKey('s',stdSources),'s')
  assert.equal(sourceKey('w',stdSources),'w')
  assert.equal(sourceKey('k',stdSources),'k')
  assert.equal(sourceKey('k2',stdSources),'k')
  assert.equal(sourceKey('self',stdSources),'self')
  assert.equal(sourceLabel('s',stdSources),'SGK')
  assert.equal(sourceLabel('w',stdSources),'Workbook')
  assert.equal(sourceLabel('k',stdSources),'Sách Kanji')
  assert.equal(sourceLabel('self',stdSources),'Sân nhà')

  // Gói nhập riêng dùng mã trùng 's' nhưng là sách khác: giữ tên gốc của gói
  const customSources:Pack['sources']=[{id:'s',title:'Sổ tay riêng',pages:0,edition:'1e'}]
  assert.equal(sourceKey('s',customSources),'s')
  assert.equal(sourceLabel('s',customSources),'Sổ tay riêng')

  assert.equal(groupLabel(0),'Mở đầu')
  assert.equal(groupLabel('0'),'Mở đầu')
  assert.equal(groupLabel(2),'Nhóm 2')
})

test('Ánh xạ phần đồng nghĩa, không gom Khung thời tiết và không biến đường tra S/W/K thành nguồn phụ',()=>{
  assert.equal(sectionOf({source:'s',label:'SGK · Cuối bài'}).key,sectionOf({source:'s',label:'SGK · Từ cuối bài'}).key)
  assert.equal(sectionOf({source:'s',label:'SGK · Cuối bài'}).label,'Từ cuối bài')
  assert.notEqual(sectionOf({source:'s',label:'SGK · Khung thời tiết'}).key,sectionOf({source:'s',label:'SGK · Từ cuối bài'}).key)
  assert.equal(sectionOf({source:'w',label:'Workbook · Dấu hiệu'}).key,sectionOf({source:'w',label:'Workbook · Dấu hiệu ngữ pháp'}).key)
  assert.equal(sectionOf({source:'k',label:'Kanji · Chữ đích'}).label,'Chữ cần học')
  assert.equal(sectionOf({source:'k',label:'Kanji · Chỉ đọc'}).label,'Chỉ đọc')
  for(const tag of ['Đường tra liên nguồn · S','Đường tra liên nguồn · W','Đường tra liên nguồn · K']){
    const sec=sectionOf({source:tag.slice(-1).toLowerCase(),label:tag})
    assert.equal(sec.key,'cross-link')
    assert.equal(sec.label,'Liên kết trong bài')
    assert.equal(sec.advanced,true)
  }
})

test('A5 Bài 1: đếm chính xác nguồn, khớp cùng một ref cho 定員 và không nhân đôi 参加',()=>{
  const m=loadLesson(1)
  const sources=m.book.pack.sources
  const words=m.units.filter(u=>u.kind==='word'||u.kind==='lookup')
  assert.equal(words.length,232)
  assert.equal(words.filter(u=>u.targets.length>0).length,81)
  assert.equal(words.filter(u=>u.targets.length===0).length,151)

  const count=(src:string)=>{
    const list=words.filter(u=>unitMatchesFilter(u,{source:src,section:'',group:''},sources))
    return [list.length,list.filter(u=>u.targets.length>0).length]
  }
  assert.deepEqual(count('s'),[196,81])
  assert.deepEqual(count('w'),[106,12])
  assert.deepEqual(count('k'),[1,1])

  assert.deepEqual(sourceOptions(words,sources).map(x=>x.label),['SGK','Workbook','Sách Kanji'])

  const teiin=words.find(u=>u.ja==='定員')!
  assert.equal(unitMatchesFilter(teiin,{source:'w',section:'',group:'2'},sources),false)
  assert.equal(unitMatchesFilter(teiin,{source:'w',section:'',group:'1'},sources),true)
  const wbRef=primaryRef(teiin,{source:'w',section:'',group:'1'},sources)
  assert.equal(wbRef?.source,'w')
  assert.equal(wbRef?.group,1)

  const sanka=words.filter(u=>u.ja==='参加')
  assert.equal(sanka.length,1)
  assert.equal(matchingRefs(sanka[0],emptySourceFilter,sources).length,3)
})

test('A5+C: Bài 20 tách bạch Kanji từ SGK với Sách Kanji Tập 2 (k2), giữ nhóm 0 và kiểm đủ 20 bài + planMix',()=>{
  const m20=loadLesson(20)
  const k20=m20.units.filter(u=>u.kind==='kanji'||u.kind==='read')
  assert.ok(k20.length>0)
  assert.deepEqual(sourceOptions(k20,m20.book.pack.sources).map(x=>x.key),['s','k'])
  // Các mục Kanji chỉ có nguồn SGK ở Bài 20 không tự gắn nguồn Sách Kanji
  const sgkOnly20=k20.filter(u=>u.refs.every(r=>r.source==='s'))
  assert.ok(sgkOnly20.length>0)
  assert.deepEqual(sourceOptions(sgkOnly20,m20.book.pack.sources).map(x=>x.key),['s'])
  // Tập 2 (k2) hiển thị nhãn 'Sách Kanji' nhưng vẫn giữ tên tập riêng 漢字たまご 中級2
  const k2Units20=k20.filter(u=>u.refs.some(r=>r.source==='k2'))
  assert.equal(k2Units20.filter(u=>u.kind==='kanji').length,35)
  assert.ok(m20.book.pack.sources.find(s=>s.id==='k2')?.title.includes('中級2'))

  let hasGroup0=false
  const allModels=Array.from({length:20},(_,i)=>loadLesson(i+1))
  for(const [idx,m] of allModels.entries()){
    const n=idx+1
    const srcs=m.book.pack.sources
    const allGroups=groupOptions(m.units,'','',srcs)
    if(allGroups.some(g=>g.key==='0')){
      hasGroup0=true
      const f0:SourceFilter={source:'',section:'',group:'0'}
      assert.deepEqual(sanitizeFilter(f0,m.units,srcs),f0)
      assert.ok(m.units.some(u=>unitMatchesFilter(u,f0,srcs)))
    }
    for(const src of sourceOptions(m.units,srcs)){
      for(const sec of sectionOptions(m.units,src.key,srcs)){
        for(const grp of groupOptions(m.units,src.key,sec.key,srcs)){
          const f:SourceFilter={source:src.key,section:sec.key,group:grp.key}
          assert.deepEqual(sanitizeFilter(f,m.units,srcs),f)
          const unitIds=new Set(m.units.filter(u=>unitMatchesFilter(u,f,srcs)).map(u=>u.id))
          assert.ok(unitIds.size>0,`Lesson ${n} combo ${JSON.stringify(f)} must have units`)
          const filteredBank=m.bank.filter(q=>questionMatchesFilter(q,m,f))
          for(const q of filteredBank)assert.ok(unitIds.has(q.itemId))
          const available=pool(filteredBank,{...standard,mode:'guide'},[],[])
          for(const q of available)assert.ok(unitIds.has(q.itemId))
        }
      }
    }
  }
  assert.ok(hasGroup0,'Course must preserve valid group 0 (Mở đầu)')

  // Kiểm lọc theo nguồn trong Luyện nhiều bài (planMix) trước bước phân bổ câu
  const wbMix=planMix(allModels.slice(0,5),{...standard,count:15},[],[],42,{source:'w',section:'',group:''})
  assert.ok(wbMix.questions.length>0)
  for(const q of wbMix.questions){
    const model=allModels.find(m=>m.deck.id===q.deckId)!
    const unit=model.units.find(u=>u.id===q.itemId)!
    assert.ok(unit.refs.some(r=>r.source==='w'),`Mix question ${q.id} must have Workbook ref`)
  }
})
