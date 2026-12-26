// Build from the pinned editorial decisions, never from the first candidate.
// Node 24, offline. The raw dictionaries and QA report are not build inputs.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {digest,variant,validatePack,studyModel} from '../../app/src/pack.ts'
import {hanPositions,hanIdentity} from '../../app/src/hanVietScan.ts'
import {createHanViet} from '../../app/src/hanViet.ts'
import {hanName} from '../../app/src/learningText.ts'

const dir='tools/hanViet/',local='local/han-viet/HV-01/'
const source='app/src/hanVietData.ts'
const approved='db5796663e5e953857cc1ed2ed096176cde829369e1b6a483c68091f30dbca5f'
const sha=b=>createHash('sha256').update(b).digest('hex')
const index=readFileSync('course/index.json')
assert.equal(sha(index),approved,'Reconcile the editorial decisions with this new catalog before building')
const catalog=JSON.parse(index)
const check=process.argv.includes('--check')
const report=process.argv.includes('--report')
const rows=(name,header)=>{
  const [head,...lines]=readFileSync(dir+name+'.tsv','utf8').trimEnd().split(/\r?\n/)
  assert.equal(head,header.replaceAll(' ','\t'))
  return lines.map((line,i)=>{
    const cols=line.split('\t')
    assert.equal(cols.length,head.split('\t').length,name+' line '+(i+2))
    assert.ok(cols.every(c=>c&&c.trim()===c&&c.normalize('NFC')===c),line)
    return cols
  })
}
const entries=rows('items','deck id sense status hv rule')
const choices=rows('glyphs','glyph hv hint on kun radical strokes source reason')
const cards=[],lessons=[],models=[],sources=new Map(),decisions=new Map(),ids=new Map()
const books=[],audit=[],exceptions=[],counts=[],needed=new Set(),seen=new Set()
const jp=text=>text==='-'?'':[...new Set(text.replaceAll('.','').replaceAll('-','〜').split('、'))].join('、')
for(const [c,hv,hint,on,kun,num,strokes,from] of choices){
  const key=c+hv
  assert.ok(!ids.has(key)&&/^\p{Unified_Ideograph}$/u.test(c)&&/^[\p{Script=Latin}]+$/u.test(hv)&&hv===hv.toLowerCase(),key)
  assert.match(from,/^(K(-JP|-y|:\p{Unified_Ideograph})?|P|T|VT)$/u)
  ids.set(key,cards.length)
  cards.push([c,hv.toUpperCase(),hint,jp(on),jp(kun),Number(num),Number(strokes)])
}
for(const [deck,item,sense,status,text,rule] of entries){
  const key=deck+'/'+item
  assert.ok(!decisions.has(key),key)
  assert.match(status,/^(checked|review|na)$/)
  decisions.set(key,{sense,status,text,rule})
}
let kanjiRecords=0
for(const l of catalog.lessons){
  const bytes=readFileSync('course/books/'+String(l.number).padStart(2,'0')+'.json')
  assert.equal(sha(bytes),l.sha256)
  assert.equal(bytes.length,l.bytes)
  const pack=validatePack(JSON.parse(bytes))
  assert.equal(await digest(pack),l.hash)
  assert.equal(pack.deckId,l.id)
  assert.equal(pack.datasetVersion,l.version)
  const book={pack,id:l.id,hash:l.hash,edits:[],personal:[],archived:[],confirmed:{},stamp:l.hash,at:1,rev:1}
  books.push(book)
  for(const x of pack.items)if(x.kind==='kanji'){
    kanjiRecords++
    const candidates=sources.get(x.ja)??[]
    candidates.push({deckId:l.id,itemId:x.id,readings:hanName(x.han).split('/').map(s=>s.trim().normalize('NFC').toLowerCase())})
    sources.set(x.ja,candidates)
  }
}
for(const [glyph,reading,,,,,,from] of choices)if(from==='P')
  assert.ok(sources.get(glyph)?.some(c=>c.readings.includes(reading)),glyph)
const rule=/^(basic|sense(-\p{Unified_Ideograph}+)?|jp|name|surface|closing|variant|repeat)$/u
for(const book of books){
  const pack=book.pack
  const stats={}
  for(const kind of ['word','lookup']){
    const tally={deck:book.id,kind,total:0,withHan:0,checked:0,missing:0,ambiguous:0,na:0,full:0,partial:0,none:0,multi:0,repeat:0}
    stats[kind]=tally
    counts.push(tally)
  }
  const codes=pack.items.map(u=>{
    if(u.kind!=='word'&&u.kind!=='lookup')return ''
    const key=book.id+'/'+u.id,decision=decisions.get(key),t=stats[u.kind]
    assert.ok(decision&&!seen.has(key),key)
    seen.add(key)
    assert.equal(decision.sense,u.sense,key)
    assert.equal(u.han,'')
    const parts=hanPositions(u.ja)
    assert.ok(parts,key)
    const raw=u.ja.match(/\p{Unified_Ideograph}/gu)??[]
    assert.deepEqual(parts.filter(p=>p.repeatOf===undefined).map(p=>p.key),raw,key)
    for(const c of raw)needed.add(c)
    const {status,text,rule:why}=decision
    t.total++
    if(report)audit.push({key,kind:u.kind,ja:u.ja,kana:u.kana,vi:u.vi,...decision,
      version:pack.datasetVersion,hash:book.hash,
      parts:parts.map((p,i)=>({...p,choice:choices[ids.get(p.key+text.split(' ')[i])]?.slice(7)}))})
    if(!parts.length){
      t.na++
      assert.ok(status==='na'&&text==='-'&&why==='kana',key)
      return ''
    }
    t.withHan++
    const matched=raw.filter(c=>sources.has(c))
    if(matched.length===raw.length){
      t.full++
      if(raw.some(c=>new Set(sources.get(c).flatMap(s=>s.readings)).size>1))t.multi++
    }else if(!matched.length)t.none++
    else t.partial++
    if(u.ja.includes('々'))t.repeat++
    if(status==='review'){
      assert.ok(text==='-'&&['missing','ambiguous'].includes(why))
      t[why]++
      exceptions.push({key,ja:u.ja,why})
      return ''
    }
    assert.ok(status==='checked'&&rule.test(why),key)
    assert.equal(why==='repeat',u.ja.includes('々'),key)
    const syllables=text.split(' ')
    assert.equal(syllables.length,parts.length,key)
    const sequence=parts.map(({key:c,repeatOf},i)=>{
      if(repeatOf!==undefined)assert.equal(syllables[i],syllables[repeatOf],key)
      const id=ids.get(c+syllables[i])
      assert.notEqual(id,undefined,key+' '+c+' '+syllables[i])
      return id.toString(36)
    })
    t.checked++
    return sequence.join('.')
  })
  lessons.push([book.id,book.hash,pack.datasetVersion,variant(hanIdentity(pack)),codes.join('|')])
}
assert.equal(seen.size,decisions.size)
const table={schema:1,cards,lessons}
const auditById=new Map(audit.map(row=>[row.key,row]))
const bind=createHanViet(table)
for(const b of books)models.push(studyModel(b))
for(const m of models){
  const read=bind(m.book,m.units,variant)
  for(const u of m.units){
    const key=m.book.id+'/'+u.id,row=decisions.get(key),result=read(u,{models})
    assert.equal(result?.text,row?.status==='checked'?row.text.toUpperCase():undefined,key)
    if(report&&result){
      const record=auditById.get(key)
      for(const [i,p] of result.parts.entries()){
        const part=record.parts[i]
        part.sound=p.sound
        part.meaning=p.meaning
        if(p.target)part.target=p.target.deckId+'/'+p.target.itemId
        else if(sources.has(part.key))part.conflict=true
      }
    }
  }
}
const sums=group=>Object.fromEntries(Object.keys(counts[0]).slice(2).map(k=>[k,counts.filter(t=>!group||group===t.kind).reduce((sum,t)=>sum+t[k],0)]))
const summary={kanjiRecords,original:sources.size,needed:needed.size,absent:[...needed].filter(c=>!sources.has(c)).sort().join(''),
  word:sums('word'),lookup:sums('lookup'),both:sums(),counts,exceptions}
const emit=list=>list.map(x=>'  '+JSON.stringify(x)).join(',\n')
const output='// Generated by npm run han:build. KANJIDIC2 adaptation, CC BY-SA 4.0. See docs/HAN_VIET.md.\n'+
  'export const hanVietData:unknown={schema:1,cards:[\n'+emit(cards)+'\n],lessons:[\n'+emit(lessons)+'\n]}\n'
if(check)assert.ok(readFileSync(source,'utf8').replaceAll('\r\n','\n')===output,'Run npm run han:build and review the diff')
else writeFileSync(source,output)
if(report){
  mkdirSync(local,{recursive:true})
  const save=(f,x)=>writeFileSync(local+f+'.json',JSON.stringify(x,null,2)+'\n')
  save('inventory',summary)
  save('candidates',Object.fromEntries(sources))
  save('audit',audit)
  save('exceptions',exceptions)
  // Separate resolved special cases from actually blocked items.
  const special=audit.filter(row=>!['basic','kana','sense'].includes(row.rule)||
    row.parts.some(part=>part.conflict||part.choice?.[0]!=='K'))
  save('special',special)
  const groups=Object.groupBy(audit.filter(row=>row.status==='checked'),row=>row.ja)
  save('different-senses',Object.values(groups).filter(rows=>new Set(rows.map(r=>r.vi)).size>1))
}
console.log(JSON.stringify({sha256:sha(output),kanjiRecords,original:sources.size,needed:needed.size,absent:[...summary.absent].length,...summary.both}))
if(check&&exceptions.length)process.exitCode=1
