import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {studyModel,historicalModel,variant,digest,type Book,type StudyModel,type Unit} from '../app/src/pack.ts'
import {createHanViet} from '../app/src/hanViet.ts'
import {hanPositions} from '../app/src/hanVietScan.ts'
import {hanVietData} from '../app/src/hanVietData.ts'
import {parseIndex} from '../app/src/included.ts'
import {hanName} from '../app/src/learningText.ts'

const catalog=parseIndex(JSON.parse(readFileSync('course/index.json','utf8')))
const models=catalog.lessons.map(l=>{
  const pack=JSON.parse(readFileSync('course/books/'+String(l.number).padStart(2,'0')+'.json','utf8'))
  return studyModel({pack,hash:l.hash,id:l.id,rev:1,at:1,stamp:crypto.randomUUID(),edits:[],personal:[],archived:[],confirmed:{}})
})
const first=models[0]
const item=(ja:string,m=first)=>m.units.find(u=>u.ja===ja&&(u.kind==='lookup'||u.kind==='word'))!
const line=(ja:string,n=1)=>models[n-1].hanViet(item(ja,models[n-1]))?.text
const snapshot=(m:StudyModel)=>JSON.stringify([m.book,m.units,m.bank,[...m.cards]])

test('HV-01 · checked decisions are complete, deterministic and package independent',()=>{
  const check=()=>JSON.parse(execFileSync(process.execPath,['tools/hanViet/build.mjs','--check'],{encoding:'utf8'}))
  const s=check()
  assert.deepEqual(check(),s)
  assert.equal(s.kanjiRecords,970)
  assert.deepEqual([s.needed,s.original,s.absent],[1170,817,489])
  assert.deepEqual([s.full,s.partial,s.none,s.multi,s.repeat],[972,1155,987,283,8])
  assert.deepEqual([s.total,s.checked,s.na,s.missing,s.ambiguous],[4082,3114,968,0,0])
})

test('HV-01 · all active and historical models, every code point, sound, reference and lookup boundary',async()=>{
  const rows=readFileSync('tools/hanViet/items.tsv','utf8').trimEnd().split(/\r?\n/).slice(1)
  const expected=new Map(rows.map(r=>{
    const [deck,id,sense,status,hv]=r.split('\t')
    return [deck+'/'+id+'/'+sense,status==='checked'?hv.toUpperCase():undefined]
  }))
  const byChar=new Map(readFileSync('tools/hanViet/glyphs.tsv','utf8').trimEnd().split(/\r?\n/).slice(1).map(r=>{
    const [glyph,hv,hint]=r.split('\t')
    return [glyph+hv.toUpperCase(),hint]
  }))
  const counts={word:[0,0],lookup:[0,0]}
  // Independent census from the 970 original cards, excluding conflicting
  // names even when the glyph alone matches.
  const catalogCards=new Map<string,Set<string>>()
  for(const m of models)for(const u of m.units)if(u.kind==='kanji'){
    const names=catalogCards.get(u.ja)??new Set()
    hanName(u.han).split('/').forEach(s=>names.add(s.trim().normalize('NFC').toUpperCase()))
    catalogCards.set(u.ja,names)
  }
  let occurrences=0,covered=0,references=0,repeats=0
  assert.equal(expected.size,4082)
  assert.equal(models.length,20)
  for(const m of models){
    const before=snapshot(m)
    const past=historicalModel(m.book)
    assert.equal(await digest(m.book.pack),m.book.hash)
    for(const [i,u] of m.units.entries()){
      const read=m.hanViet(u,{models})
      if(u.kind!=='word'&&u.kind!=='lookup'){assert.equal(read,undefined);continue}
      const key=m.deck.id+'/'+u.id+'/'+u.sense
      assert.ok(expected.has(key))
      assert.equal(read?.text,expected.get(key),key)
      expected.delete(key)
      assert.equal(past.hanViet(past.units[i],{stamp:m.book.stamp})?.text,read?.text)
      assert.equal(u.han,'')
      if(u.kind==='lookup'){
        assert.equal(u.targets.length,0)
        assert.ok(!m.bank.some(q=>q.itemId===u.id))
        assert.ok(![...m.cards.values()].some(c=>c.item.id===u.id))
      }
      const surface=u.ja.match(/[\p{Unified_Ideograph}々]/gu)??[]
      counts[u.kind][surface.length?0:1]++
      if(!surface.length){assert.equal(read,undefined);continue}
      assert.ok(read,key)
      assert.deepEqual(read.parts.map(p=>p.glyph),surface)
      assert.equal(read.text,read.parts.map(p=>p.sound).join(' '))
      assert.match(read.text,/^[\p{Script=Latin}]+( [\p{Script=Latin}]+)*$/u)
      assert.equal(read.text.normalize('NFC'),read.text)
      assert.doesNotMatch(JSON.stringify(read),/KANJIDIC|https?:|trường Vietnam|[A-Z]:\\/i)
      for(const [j,p] of read.parts.entries()){
        assert.equal(u.ja.slice(p.start,p.end),p.glyph)
        assert.equal(Array.from(u.ja)[p.index],p.glyph)
        if(p.glyph==='々'){repeats++;assert.equal(p.repeatOf,j-1);assert.equal(p.sound,read.parts[j-1].sound)}
        else assert.equal(p.repeatOf,undefined)
        const glyph=surface[p.repeatOf??j]
        assert.equal(byChar.get(glyph+p.sound),p.meaning)
        assert.ok(p.strokes>0&&p.radical.includes(' · '))
        occurrences++
        const names=catalogCards.get(glyph)
        if(names)covered++
        const equivalent=({KÝ:'KÍ',KỸ:'KĨ',KỲ:'KÌ'} as Record<string,string>)[p.sound]
        const expectedLink=!!names&&(names.has(p.sound)||names.has(equivalent))
        assert.equal(!!p.target,expectedLink,key+' '+glyph)
        if(p.target){
          const target=p.target
          const dest=models.find(m=>m.deck.id===target.deckId&&m.book.stamp===target.stamp)
          const k=dest?.units.find(x=>x.id===target.itemId&&x.sense===target.sense)
          assert.ok(k&&k.kind==='kanji'&&k.ja===glyph)
          assert.ok(hanName(k.han).toUpperCase().normalize('NFC').split('/').some(name=>name.trim()===p.sound||name.trim()===equivalent))
          references++
        }
      }
    }
    assert.ok(before===snapshot(m))
  }
  assert.equal(expected.size,0)
  assert.deepEqual(counts,{word:[1367,346],lookup:[1747,622]})
  assert.equal(repeats,8)
  assert.deepEqual([occurrences,covered,references],[6119,2938,2878])
})

test('HV-01 · forms, Japanese variants, context and iteration',()=>{
  for(const [ja,hv] of Object.entries({
    新た:'TÂN',完成する:'HOÀN THÀNH',参加費:'THAM GIA PHÍ',性格:'TÍNH CÁCH',掲示板:'YẾT THỊ BẢN',
    交流する:'GIAO LƯU',年々:'NIÊN NIÊN',事前予約:'SỰ TIỀN DỰ ƯỚC',お問い合わせ:'VẤN HỢP'
  }))assert.equal(line(ja),hv)
  assert.equal(line('ラッキー'),undefined)
  const cases:[string,string][]=[
    ['作戦','TÁC CHIẾN'],['選択する','TUYỂN TRẠCH'],['伝わる','TRUYỀN'],['振り仮名','CHẤN GIẢ DANH'],
    ['個々人','CÁ CÁ NHÂN'],['長さ','TRƯỜNG'],['店長','ĐIẾM TRƯỞNG'],['少女','THIẾU NỮ'],
    ['絵画','HỘI HỌA'],['企画する','XÍ HOẠCH'],['避難する','TỊ NẠN'],['困難（な）','KHỐN NAN'],
    ['復興する','PHỤC HƯNG'],['興味があったら、','HỨNG VỊ']
  ]
  for(const [ja,hv] of cases){
    const m=models.find(m=>item(ja,m))!
    assert.equal(m.hanViet(item(ja,m))?.text,hv,ja)
  }
  const fee=item('参加費')
  assert.deepEqual(first.hanViet(fee)?.parts.map(p=>p.target?.deckId),['jp-l01','jp-l01',undefined])
  const reading=first.hanViet(fee,{models})!
  assert.deepEqual(reading.parts.map(p=>p.target?.deckId),['jp-l01','jp-l01','jp-l04'])
  assert.equal(reading.parts[0].on.includes('サン'),true)
  assert.equal(reading.parts[0].strokes,8)
  reading.parts[0].sound='X'
  assert.equal(first.hanViet(fee)?.text,'THAM GIA PHÍ')
  assert.deepEqual(first.hanViet(item('お問い合わせ'))?.parts.map(p=>p.start),[1,3])
})

test('HV-01 · every contextual pair is anchored in a specific word and lesson',()=>{
  const examples:[number,string,string][]=[
    [2,'好評','HẢO BÌNH'],[11,'好む','HIẾU'],
    [13,'少女','THIẾU NỮ'],[16,'少子化','THIỂU TỬ HÓA'],
    [7,'店長','ĐIẾM TRƯỞNG'],[16,'長年','TRƯỜNG NIÊN'],
    [5,'避難する','TỊ NẠN'],[19,'難病','NAN BỆNH'],
    [11,'適当','THÍCH ĐÁNG'],[1,'当日','ĐƯƠNG NHẬT'],
    [20,'復興する','PHỤC HƯNG'],[7,'興味がありますか','HỨNG VỊ'],
    [13,'企画する','XÍ HOẠCH'],[4,'絵画','HỘI HỌA'],
    [4,'身分証明書','THÂN PHẬN CHỨNG MINH THƯ'],[16,'分析する','PHÂN TÍCH'],
    [7,'判断する','PHÁN ĐOÁN'],[4,'横断歩道','HOÀNH ĐOẠN BỘ ĐẠO'],
    [13,'散策する','TẢN SÁCH'],[12,'発散する','PHÁT TÁN'],
    [9,'強調する','CƯỜNG ĐIỆU'],[19,'協調する','HIỆP ĐIỀU'],
    [7,'親孝行する','THÂN HIẾU HẠNH'],[1,'行動する','HÀNH ĐỘNG'],
    [16,'要望','YÊU VỌNG'],[1,'重要','TRỌNG YẾU'],
    [8,'任せる','NHẬM'],[14,'責任','TRÁCH NHIỆM'],
    [10,'車両','XA LƯỢNG'],[20,'両者','LƯỠNG GIẢ'],
    [1,'活発（な）','HOẠT BÁT'],[11,'活発','HOẠT BÁT'],[8,'発表','PHÁT BIỂU'],
    [11,'首都圏','THỦ ĐÔ KHUYÊN'],[18,'酒蔵','TỬU TẠNG']
  ]
  const observed=new Set<string>()
  for(const [n,word,text] of examples){
    const m=models[n-1]
    const result=m.hanViet(item(word,m))
    assert.ok(result,word)
    assert.equal(result.text,text,word)
    for(const p of result.parts)observed.add(p.glyph+p.sound)
  }
  const rows=readFileSync('tools/hanViet/glyphs.tsv','utf8').trimEnd().split(/\r?\n/).slice(1).map(r=>r.split('\t'))
  const unique=new Set<string>(),multi=new Set<string>()
  for(const [glyph] of rows){
    if(unique.has(glyph))multi.add(glyph)
    unique.add(glyph)
  }
  assert.equal(multi.size,16)
  for(const [glyph,sound] of rows)if(multi.has(glyph))assert.ok(observed.has(glyph+sound.toUpperCase()),glyph+' '+sound)
})

test('HV-01 · code points, compatibility, selectors, separators and invalid repeat signs',()=>{
  const ja='お𠀀\u{E0100}と神-学々'
  const positions=hanPositions(ja)!
  assert.deepEqual(positions.map(p=>[p.index,p.start,p.end,p.key,p.repeatOf]),[
    [1,1,5,'𠀀',undefined],[4,6,7,'神',undefined],[6,8,9,'学',undefined],[7,9,10,'学',2]
  ])
  for(const p of positions)assert.equal(ja.slice(p.start,p.end),p.glyph)
  assert.deepEqual(hanPositions('らっきー㍿〆'),[])
  assert.equal(hanPositions('々'),undefined)
  assert.equal(hanPositions('年と々'),undefined)
  assert.equal(hanPositions('人々々'),undefined)
})

test('HV-01 · fail closed for missing, incomplete or unverified data without changing the word',()=>{
  const x=item('参加費')
  const before=snapshot(first)
  const data=structuredClone(hanVietData) as {schema:number,cards:unknown[][],lessons:string[][]}
  for(const bad of [undefined,null,{}, {...data,schema:0},{...data,cards:data.cards.slice(0,5)},
    {...data,lessons:[]},{...data,lessons:[...data.lessons,data.lessons[0]]}]){
    assert.equal(createHanViet(bad)(first.book,first.units,variant)(x),undefined)
  }
  assert.ok(snapshot(first)===before)
  assert.equal(x.ja,'参加費')
  assert.equal(x.kana,'さんかひ')
  assert.equal(x.vi,'phí tham dự')
})

test('HV-01 · model, stamp, copied ID, personal edits, archive, link fallback and stale result isolation',()=>{
  const x=item('参加費')
  const build=(edit:(b:Book)=>void)=>{
    const b=structuredClone(first.book)
    edit(b)
    return studyModel(b)
  }
  for(const edit of [
    (b:Book)=>{b.hash='0'.repeat(64)},(b:Book)=>{b.pack.datasetVersion='0.0.1'},
    (b:Book)=>{b.id='jp-l02'},(b:Book)=>{b.pack.items.find(u=>u.id===x.id)!.ja='別'},
    (b:Book)=>{b.pack.items.find(u=>u.id===x.id)!.sense='other'}
  ]){
    const m=build(edit)
    assert.equal(m.hanViet(m.units.find(u=>u.id===x.id)!),undefined)
  }
  const edit=(field:'vi'|'note'|'kana')=>build(b=>{
    b.stamp=crypto.randomUUID()
    b.edits.push({field,item:x.id,sense:x.sense,at:1,rev:1,deleted:false,base:field==='note'?'':x[field],value:field==='kana'?'べつ':'khác'})
  })
  for(const field of ['vi','kana'] as const){
    const edited=edit(field)
    assert.equal(edited.hanViet(item(x.ja,edited)),undefined)
    assert.equal(first.hanViet(item(x.ja,edited)),undefined)
  }
  const note=edit('note')
  assert.equal(note.hanViet(item(x.ja,note))?.text,'THAM GIA PHÍ')
  assert.equal(note.hanViet(item(x.ja,note),{stamp:first.book.stamp}),undefined)
  const added=build(b=>b.personal.push({...b.pack.items.find(u=>u.id===x.id)!,id:'my-test',targets:[]}))
  assert.equal(added.hanViet(added.units.find(u=>u.id==='my-test')!),undefined)
  const hidden=build(b=>b.archived.push(first.hanViet(x)!.parts[0].target!.itemId))
  const hiddenX=item(x.ja,hidden)
  assert.equal(hidden.hanViet(hiddenX)?.parts[0].target,undefined)
  assert.equal(hidden.hanViet(hiddenX,{models})?.parts[0].target?.deckId,'jp-l16')
  assert.equal(first.hanViet({...x,sense:'new'} as Unit),undefined)
  const other=models[1]
  for(let i=0;i<10;i++){
    assert.equal(first.hanViet(item('品'))?.text,'PHẨM')
    assert.equal(other.hanViet(item('品',other))?.text,'PHẨM')
    assert.equal(other.hanViet(item('品')),undefined)
    assert.equal(first.hanViet(item('ラッキー')),undefined)
  }
})
