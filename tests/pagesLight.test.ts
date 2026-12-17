import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {parseIndex,hasImages} from '../app/src/included.ts'
import {packFile,digest,studyModel} from '../app/src/pack.ts'
import {changes} from '../app/src/books.ts'
import {resolveLegacyPage} from '../app/src/legacyPage.ts'

const sha=(buf:Buffer)=>createHash('sha256').update(buf).digest('hex')
const approved=readFileSync('tools/pages.mjs','utf8').match(/approved='([a-f0-9]{64})'/)?.[1]

test('Chỉ mục bản nhẹ hợp lệ (21 tệp, 5.406 mục, đủ 4 nguồn w/s/k/k2) và từ chối pages rỗng / sai schema / sai băm',async()=>{
  const rawBuf=readFileSync('course/index.json')
  assert.equal(sha(rawBuf),approved,'SHA-256 của course/index.json phải khớp khóa phát hành')
  const raw=JSON.parse(rawBuf.toString('utf8'))
  const parsed=parseIndex(raw)
  assert.equal(parsed.version,'12.0')
  assert.equal(parsed.mode,'knowledge')
  assert.equal(parsed.schema,2)
  assert.equal(hasImages(parsed),false)
  assert.equal(parsed.lessons.length,20)
  assert.deepEqual(Object.fromEntries(parsed.sources.map(s=>[s.id,s.totalPages])),{w:198,s:155,k:108,k2:103})

  // Từ chối mảng pages giả/rỗng trong bản nhẹ
  const fakePages=structuredClone(raw)
  fakePages.sources[0].pages=[]
  assert.throws(()=>parseIndex(fakePages),/Chỉ mục không hợp lệ/)

  // Từ chối trang start vượt quá totalPages
  const outOfRange=structuredClone(raw)
  outOfRange.lessons[0].origins[0].start=999
  assert.throws(()=>parseIndex(outOfRange),/Sai chỉ mục/)

  // Từ chối mã bài trùng
  const dupLesson=structuredClone(raw)
  dupLesson.lessons[1].id=dupLesson.lessons[0].id
  assert.throws(()=>parseIndex(dupLesson),/Sai chỉ mục/)

  // Vẫn chấp nhận chỉ mục đời trước có ảnh (cho gói cục bộ cũ)
  const legacy=parseIndex({
    version:'11.0',
    sources:[{id:'s',title:'SGK',ja:'本冊',note:'Ghi chú',toc:1,sha256:raw.sources[1].sha256,
      pages:[{number:1,bytes:100,sha256:raw.sources[1].sha256,label:'Mục lục',width:100,height:100}]}],
    lessons:[{...raw.lessons[0],origins:[{source:'s',start:1,status:'Có trong bản quét',detail:''}]}]
  })
  assert.equal(hasImages(legacy),true)

  // Đối chiếu đúng 20 tệp gói trong course/books/, đủ 5.032 mục, băm byte + nội dung chuẩn hóa khớp
  const bookFiles=readdirSync('course/books').sort()
  assert.equal(bookFiles.length,20)
  let totalItems=0
  let totalBytes=rawBuf.length
  for(const [i,lesson] of parsed.lessons.entries()){
    const name=String(i+1).padStart(2,'0')+'.json'
    assert.equal(bookFiles[i],name)
    const data=readFileSync('course/books/'+name)
    totalBytes+=data.length
    assert.equal(data.length,lesson.bytes,name)
    assert.equal(sha(data),lesson.sha256,name)
    const pack=await packFile(new File([data],name))
    assert.equal(await digest(pack),lesson.hash,name)
    assert.equal(pack.deckId,lesson.id)
    assert.equal(pack.datasetVersion,lesson.version)
    assert.equal(pack.lesson,lesson.lesson)
    totalItems+=pack.items.length
  }
  assert.equal(totalItems,5406)
  assert.ok(totalBytes<15*1024*1024,'Tổng dữ liệu bản nhẹ phải dưới 15 MiB')
})

test('resolveLegacyPage ánh xạ đúng trang 1 bài, trang chung 2 bài và trang không xác định',async()=>{
  const library=parseIndex(JSON.parse(readFileSync('course/index.json','utf8')))
  const models=[]
  for(let i=1;i<=20;i++){
    const name=String(i).padStart(2,'0')+'.json'
    const pack=await packFile(new File([readFileSync('course/books/'+name)],name))
    const book=(await changes(pack)).resolve({})
    models.push(studyModel(book))
  }

  // Ánh xạ chắc chắn 1 bài
  const s3=resolveLegacyPage('s',3,models,library)
  assert.equal(s3.validPage,true)
  assert.deepEqual(s3.matches.map(m=>m.lesson?.number),[1])

  const s8=resolveLegacyPage('s',8,models,library)
  assert.deepEqual(s8.matches.map(m=>m.lesson?.number),[1])
  assert.ok(s8.matches[0].items.length>0)

  const w198=resolveLegacyPage('w',198,models,library)
  assert.equal(w198.validPage,true)
  assert.deepEqual(w198.matches.map(m=>m.lesson?.number),[12])
  assert.ok(w198.matches[0].items.length>0)

  // Trang đôi giao giữa 2 bài (s/27 = cuối Bài 4 / đầu Bài 5; s/9 = cuối Bài 1 / đầu Bài 2; k/59 = Bài 5 / Bài 6)
  const s27=resolveLegacyPage('s',27,models,library)
  assert.deepEqual(s27.matches.map(m=>m.lesson?.number),[4,5])

  const s9=resolveLegacyPage('s',9,models,library)
  assert.deepEqual(s9.matches.map(m=>m.lesson?.number),[1,2])

  const k59=resolveLegacyPage('k',59,models,library)
  assert.deepEqual(k59.matches.map(m=>m.lesson?.number),[5,6])

  // Kanji Tập 2 (k2): trang bảng Bài 11 và cuối Bài 20
  const k2Start=resolveLegacyPage('k2',7,models,library)
  assert.equal(k2Start.validPage,true)
  assert.deepEqual(k2Start.matches.map(m=>m.lesson?.number),[11])
  assert.ok(k2Start.matches[0].items.length>=9)

  const k2End=resolveLegacyPage('k2',94,models,library)
  assert.equal(k2End.validPage,true)
  assert.deepEqual(k2End.matches.map(m=>m.lesson?.number),[20])
  assert.ok(k2End.matches[0].items.length>=8)

  // Trang không gắn trực tiếp bài nào / ngoài biên / nguồn lạ
  const k108=resolveLegacyPage('k',108,models,library)
  assert.equal(k108.validPage,true)
  assert.deepEqual(k108.matches,[])

  const w999=resolveLegacyPage('w',999,models,library)
  assert.equal(w999.validPage,false)
  assert.deepEqual(w999.matches,[])

  const unknown=resolveLegacyPage('unknown',1,models,library)
  assert.equal(unknown.validPage,true)
  assert.deepEqual(unknown.matches,[])
})
