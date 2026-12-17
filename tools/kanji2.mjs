// Reproducible generator for Milestone C: integrate verified Kanji Vol 2 (Lessons 11–20)
// into course/books/11.json..20.json and course/index.json without altering PDFs or scan images.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import {packFile,digest} from '../app/src/pack.ts'
import {normalize} from '../app/src/grade.ts'

const K2_SHA='16122973b16446cde616290bdbce62145e506b2d77bde6a4f238cf5dcf2d5d51'
const K2_SOURCE={
  id:'k2',
  title:'「できる日本語」準拠 漢字たまご 中級2',
  pages:103,
  edition:'Chưa xác minh phiên bản',
  sha256:K2_SHA,
}

const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const isHan=ch=>/[\p{Script=Han}々〇]/u.test(ch)
const toHira=s=>s.replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60))

function bumpMinor(ver){
  const [maj,min]=ver.split('.').map(Number)
  return `${maj}.${min+1}.0`
}

function cleanRead(r){
  return r.split(/[/／]/)[0].trim()
}

function segmentParts(text,read){
  const runs=[]
  for(const ch of text){
    const han=isHan(ch)
    if(!runs.length||runs[runs.length-1].han!==han)runs.push({han,text:ch})
    else runs[runs.length-1].text+=ch
  }
  const hanRuns=runs.filter(r=>r.han)
  if(!hanRuns.length)return [{text}]
  if(runs.length===1&&runs[0].han)return [{text,kana:read}]
  // Digit + Han or non-kana non-Han mixed: skip parts (optional in schema) if uncertain
  if(/[0-9０-９]/.test(text))return undefined
  // Single Han run with optional non-Han prefix/suffix
  if(hanRuns.length===1){
    let r=read
    const first=runs[0],last=runs[runs.length-1]
    if(!first.han){
      const p=toHira(first.text)
      if(r.startsWith(p))r=r.slice(p.length)
      else return undefined
    }
    if(!last.han){
      const s=toHira(last.text)
      if(r.endsWith(s))r=r.slice(0,r.length-s.length)
      else return undefined
    }
    if(!r)return undefined
    return runs.map(x=>x.han?{text:x.text,kana:r}:{text:x.text})
  }
  // Multi Han runs separated by non-Han kana: match literal kana separators in order
  let pos=0
  const out=[]
  for(let i=0;i<runs.length;i++){
    const cur=runs[i]
    if(!cur.han){
      const lit=toHira(cur.text)
      if(i===0){
        if(!read.startsWith(lit))return undefined
        pos=lit.length
        out.push({text:cur.text})
      }else{
        out.push({text:cur.text})
      }
      continue
    }
    const next=runs[i+1]
    if(!next){
      const kana=read.slice(pos)
      if(!kana)return undefined
      out.push({text:cur.text,kana})
      pos=read.length
    }else{
      const sep=toHira(next.text)
      const isLastSep=(i+1===runs.length-1)
      const idx=isLastSep?read.lastIndexOf(sep):read.indexOf(sep,pos+1)
      if(idx<=pos)return undefined
      const kana=read.slice(pos,idx)
      if(!kana)return undefined
      out.push({text:cur.text,kana})
      pos=idx+sep.length
    }
  }
  if(pos!==read.length)return undefined
  return out
}

const RENDAKU={
  か:'が',き:'ぎ',く:'ぐ',け:'げ',こ:'ご',
  さ:'ざ',し:'じ',す:'ず',せ:'ぜ',そ:'ぞ',
  た:'だ',ち:'ぢ',つ:'づ',て:'で',と:'ど',
  は:'ばぱ',ひ:'びぴ',ふ:'ぶぷ',へ:'べぺ',ほ:'ぼぽ',
}
function candidateReadings(onStr,kunStr){
  const raw=[...onStr.split(/[、,・\s]+/),...kunStr.split(/[、,・\s]+/)].map(x=>x.trim()).filter(Boolean)
  const stems=new Set()
  for(const item of raw){
    const h=toHira(item)
    const base=h.split('-')[0].replace(/[^ぁ-ゖー]/gu,'')
    if(!base)continue
    stems.add(base)
    const r0=RENDAKU[base[0]]
    if(r0)for(const alt of r0)stems.add(alt+base.slice(1))
    if(base.length>=2&&/[つくき]$/.test(base)){
      const gem=base.slice(0,-1)+'っ'
      stems.add(gem)
      if(r0)for(const alt of r0)stems.add(alt+gem.slice(1))
    }
  }
  return [...stems].sort((a,b)=>b.length-a.length)
}

function extractPartReading(ja,compText,compRead,onStr,kunStr){
  if(compText.length<=1)return null
  const cands=candidateReadings(onStr,kunStr)
  const idx=compText.indexOf(ja)
  if(idx<0)return null
  const atStart=(idx===0)
  const atEnd=(idx===compText.length-1)
  for(const cand of cands){
    if(atStart&&compRead.startsWith(cand)&&cand!==compRead)return cand
    if(atEnd&&compRead.endsWith(cand)&&cand!==compRead)return cand
  }
  for(const cand of cands){
    if(compRead.includes(cand)&&cand!==compRead)return cand
  }
  return null
}

async function main(){
  const verified=JSON.parse(await readFile('local/hoc-on/C/kanji2-verified.json','utf8'))
  const newMeta=JSON.parse(await readFile('local/hoc-on/C/kanji2-meta.json','utf8'))
  const extraWords=JSON.parse(await readFile('local/hoc-on/C/kanji2-words.json','utf8'))

  // Build lookup tables from original 01..20 packs (read before modification)
  // Note: to keep generator idempotent on re-runs, only trust non-kanji2 items for existing lookup
  const knownKanji=new Map()
  const knownWord=new Map()
  for(let i=1;i<=20;i++){
    const pack=JSON.parse(await readFile(`course/books/${String(i).padStart(2,'0')}.json`,'utf8'))
    for(const it of pack.items){
      if(it.id.startsWith('u-kanji2-')||it.id.startsWith('u-read2-'))continue
      if(it.kind==='kanji'&&!knownKanji.has(it.ja)&&it.han&&it.radical&&it.strokes){
        knownKanji.set(it.ja,{han:it.han,radical:it.radical,strokes:it.strokes,vi:it.vi})
      }
      if(it.vi&&it.ja&&!knownWord.has(it.ja))knownWord.set(it.ja,it.vi)
      for(const c of (it.compounds||[])){
        if(c.text&&c.meaning&&!knownWord.has(c.text))knownWord.set(c.text,c.meaning)
      }
    }
  }
  for(const [k,v] of Object.entries(extraWords))knownWord.set(k,v)
  for(const [ja,[han,radical,strokes,vi]] of Object.entries(newMeta)){
    if(!knownKanji.has(ja))knownKanji.set(ja,{han,radical,strokes,vi})
  }

  const indexData=JSON.parse(await readFile('course/index.json','utf8'))
  const inventoryRows=[]
  const groupStats=[]
  let totalMerged=0,totalNewKanji=0,totalReadAdded=0,totalTargetsAdded=0,totalSgkPreserved=0

  for(let lesson=11;lesson<=20;lesson++){
    const fname=`course/books/${String(lesson).padStart(2,'0')}.json`
    const pack=JSON.parse(await readFile(fname,'utf8'))
    const alreadyHasK2=pack.sources.some(s=>s.id==='k2')

    // Idempotency: strip any prior kanji2-generated items/refs if re-running generator
    const cleanItems=[]
    for(const it of pack.items){
      if(it.id.startsWith('u-kanji2-')||it.id.startsWith('u-read2-'))continue
      it.refs=it.refs.filter(r=>r.source!=='k2')
      cleanItems.push(it)
    }
    pack.items=cleanItems
    pack.sources=pack.sources.filter(s=>s.id!=='k2')
    pack.sources.push({...K2_SOURCE})

    const existingSgkKanji=new Map()
    for(const it of pack.items){
      if(it.kind==='kanji')existingSgkKanji.set(it.ja,it)
    }
    totalSgkPreserved+=existingSgkKanji.size

    const existingReadSet=new Set(pack.items.filter(x=>x.kind==='read').map(x=>x.ja))
    const wordItems=pack.items.filter(x=>x.kind==='word')
    const primaryWordReadings=new Map()
    for(const w of wordItems){
      for(const t of w.targets){
        if(t.skill==='reading'&&t.checked&&t.equivalent===t.id){
          primaryWordReadings.set(t.prompt+'|'+t.answers[0],t.id)
        }
      }
    }

    const lessonPages=verified.filter(p=>p.lesson===lesson)
    assert.equal(lessonPages.length,4,`Lesson ${lesson} must have 4 groups`)

    // Pre-collect all Vol 2 kanji in this lesson for distractor pool
    const lessonKanjiPool=[]
    for(const p of lessonPages){
      for(const row of p.targets){
        const meta=knownKanji.get(row.ja)
        assert(meta,`Missing kanji meta for ${row.ja}`)
        const c0=row.compounds[0]
        lessonKanjiPool.push({ja:row.ja,vi:meta.vi,comp:c0?c0.text:row.ja,compVi:knownWord.get(c0?.text)||meta.vi})
      }
    }

    let orderBase=Math.max(0,...pack.items.filter(x=>x.kind==='kanji').map(x=>x.order))+1

    for(const page of lessonPages){
      const actId=pack.activities[Math.min(page.group-1,pack.activities.length-1)].id
      let gMerged=0,gNew=0,gRead=0,gTargets=0

      for(let idx=0;idx<page.targets.length;idx++){
        const row=page.targets[idx]
        const meta=knownKanji.get(row.ja)
        assert(meta,`Missing meta for ${row.ja}`)

        // Build clean compounds list
        const compList=[]
        const seenComp=new Set()
        const rawComps=[...row.compounds]
        if(row.ja==='湾'){
          rawComps.unshift({text:'富山湾',read:'とやまわん'},{text:'湾',read:'わん'})
        }
        if(row.ja==='庁'){
          rawComps.unshift({text:'気象庁',read:'きしょうちょう'})
        }
        for(const rc of rawComps){
          const read=cleanRead(rc.read)
          if(seenComp.has(rc.text))continue
          seenComp.add(rc.text)
          const meaning=knownWord.get(rc.text)||knownWord.get(rc.text.replace(/^〜|〜$/g,''))||meta.vi
          const parts=segmentParts(rc.text,read)
          const obj={text:rc.text,read,meaning}
          if(parts)obj.parts=parts
          compList.push(obj)
        }

        const k2Ref={
          id:`ref-k2-${row.num}`,
          source:'k2',
          label:'Kanji · Chữ đích',
          group:page.group,
          order:idx+1,
          form:row.ja,
          places:[{pdf:page.pdf,side:'right',printed:page.printed,zone:`№ ${row.num}`}],
        }

        const linkedWords=wordItems.filter(w=>w.ja.includes(row.ja)).map(w=>w.id).slice(0,20)
        const existing=existingSgkKanji.get(row.ja)

        if(existing){
          // Same-lesson merge: preserve id, sense, existing s ref, and all existing targets!
          existing.refs.push(k2Ref)
          for(const c of compList){
            if(existing.compounds.length<12&&!existing.compounds.some(ec=>ec.text===c.text)){
              existing.compounds.push(c)
            }
          }
          for(const lw of linkedWords){
            if(existing.links.length<100&&!existing.links.includes(lw))existing.links.push(lw)
          }
          if(!existing.on&&row.on)existing.on=row.on
          if(!existing.kun&&row.kun)existing.kun=row.kun
          gMerged++
          totalMerged++
          inventoryRows.push({
            lesson,group:page.group,num:row.num,ja:row.ja,source:'k2+s',pdf:page.pdf,side:'right',
            printed:page.printed,confidence:'verified',existingId:existing.id,action:'merge-same-lesson',
          })
          continue
        }

        // Choose primary trainable compound (pure hiragana read, no 〜; prefer non-digit all-kanji)
        const trainable=compList.filter(c=>
          c.text.includes(row.ja)&&
          !/[〜～/／]/.test(c.text)&&
          /^[ぁ-ゖー]+$/u.test(c.read)
        )
        const primaryComp=
          trainable.find(c=>!/[0-9０-９]/.test(c.text)&&c.text.length>=2&&[...c.text].every(isHan))||
          trainable.find(c=>!/[0-9０-９]/.test(c.text)&&c.text.length>=2)||
          trainable.find(c=>!/[0-9０-９]/.test(c.text))||
          trainable[0]
        assert(primaryComp,`No trainable compound for № ${row.num} ${row.ja}`)

        const unitId=`u-kanji2-${row.num}`
        const targets=[]

        // 1. Reading target
        const readTask='Đọc cả cụm bằng kana.'
        if(!normalize(primaryComp.text+readTask,true).includes(normalize(primaryComp.read,true))){
          const eq=primaryWordReadings.get(primaryComp.text+'|'+primaryComp.read)
          const tRead={
            id:`q-${unitId}-reading`,
            skill:'reading',
            task:readTask,
            prompt:primaryComp.text,
            answers:[primaryComp.read],
            why:`${primaryComp.text}（${primaryComp.read}）· ${primaryComp.meaning}.`,
            distractors:[],
            checked:true,
            reason:'',
            semantic:'v1',
            schedule:true,
            reverse:false,
          }
          if(eq)tRead.equivalent=eq
          targets.push(tRead)
        }

        // 2. Part target (exact reading of this kanji inside a 2+ char compound)
        const partComp=trainable.find(c=>c.text.length>=2&&extractPartReading(row.ja,c.text,c.read,row.on,row.kun))
        if(partComp){
          const partAns=extractPartReading(row.ja,partComp.text,partComp.read,row.on,row.kun)
          const partTask=`Chỉ gõ âm của ${row.ja} trong cụm, bỏ đuôi kana.`
          if(partAns&&/^[ぁ-ゖー]+$/u.test(partAns)&&partComp.read.includes(partAns)&&!normalize(partComp.text+partTask,true).includes(normalize(partAns,true))){
            targets.push({
              id:`q-${unitId}-part`,
              skill:'part',
              task:partTask,
              prompt:partComp.text,
              answers:[partAns],
              why:`Trong ${partComp.text}（${partComp.read}）, ${row.ja} ứng với ${partAns}.`,
              distractors:[],
              checked:true,
              reason:'',
              semantic:'v1',
              schedule:true,
              reverse:false,
            })
          }
        }

        // 3. Meaning target with 2–3 distinct distractors from same lesson
        const distractors=[]
        const usedNorm=new Set([normalize(meta.vi,false).normalize('NFKC').replace(/\s/g,'')])
        for(let off=1;off<lessonKanjiPool.length&&distractors.length<3;off++){
          const cand=lessonKanjiPool[(row.num+off*7)%lessonKanjiPool.length]
          if(cand.ja===row.ja)continue
          const normKey=normalize(cand.vi,false).normalize('NFKC').replace(/\s/g,'')
          if(usedNorm.has(normKey))continue
          usedNorm.add(normKey)
          distractors.push({
            text:cand.vi,
            why:`“${cand.vi}” là nghĩa của ${cand.ja} (${cand.comp} · ${cand.compVi}), không phải ${row.ja}.`,
          })
        }
        assert(distractors.length>=2,`Not enough distractors for ${row.ja}`)
        targets.push({
          id:`q-${unitId}-meaning`,
          skill:'meaning',
          task:`Chọn nghĩa của ${row.ja} trong ${primaryComp.text}.`,
          prompt:row.ja,
          answers:[meta.vi],
          why:`${row.ja}（${meta.han}）nghĩa là ${meta.vi}. Từ trong bài: ${primaryComp.text}（${primaryComp.read} · ${primaryComp.meaning}）.`,
          distractors,
          checked:true,
          reason:'',
          semantic:'v1',
          schedule:true,
          reverse:false,
        })

        const newUnit={
          id:unitId,
          sense:`sn-kanji2-${row.num}`,
          kind:'kanji',
          group:page.group,
          order:orderBase++,
          activity:actId,
          activities:[actId],
          ja:row.ja,
          kana:'',
          vi:meta.vi,
          pos:'',
          usage:'',
          detail:`Sách Kanji Tập 2 · Bài ${lesson} · Nhóm ${page.group} (${page.topic}) · ${primaryComp.text}（${primaryComp.read}）: ${primaryComp.meaning}.`,
          examples:[],
          forms:[],
          contrast:'',
          wrong:'',
          right:'',
          why:'',
          try:'',
          han:meta.han,
          radical:meta.radical,
          strokes:meta.strokes,
          on:row.on,
          kun:row.kun,
          compounds:compList.slice(0,12),
          links:linkedWords,
          refs:[k2Ref],
          targets,
          reason:'',
        }
        pack.items.push(newUnit)
        gNew++
        totalNewKanji++
        gTargets+=targets.length
        totalTargetsAdded+=targets.length

        inventoryRows.push({
          lesson,group:page.group,num:row.num,ja:row.ja,source:'k2',pdf:page.pdf,side:'right',
          printed:page.printed,confidence:'verified',existingId:'',action:'new-k2',
        })
      }

      // Add 読める read-only entries
      for(let yIdx=0;yIdx<page.yomeru.length;yIdx++){
        const y=page.yomeru[yIdx]
        if(existingReadSet.has(y.text))continue
        existingReadSet.add(y.text)
        const meaning=knownWord.get(y.text)||knownWord.get(y.text.replace(/^〜|〜$/g,''))||'Từ chỉ đọc trong bài'
        const readUnit={
          id:`u-read2-${lesson}-${page.group}-${yIdx+1}`,
          sense:`sn-read2-${lesson}-${page.group}-${yIdx+1}`,
          kind:'read',
          group:page.group,
          order:100+yIdx+1,
          activity:actId,
          activities:[actId],
          ja:y.text,
          kana:cleanRead(y.read),
          vi:meaning,
          pos:'',
          usage:'',
          detail:`Từ chỉ đọc · Sách Kanji Tập 2 · Bài ${lesson} · Nhóm ${page.group} (${page.topic}).`,
          examples:[],
          forms:[],
          contrast:'',
          wrong:'',
          right:'',
          why:'',
          try:'',
          han:'',
          radical:'',
          strokes:0,
          on:'',
          kun:'',
          compounds:[],
          links:[],
          refs:[{
            id:`ref-read2-${lesson}-${page.group}-${yIdx+1}`,
            source:'k2',
            label:'Kanji · Chỉ đọc',
            group:page.group,
            order:100+yIdx+1,
            form:y.text,
            places:[{pdf:page.pdf,side:'right',printed:page.printed,zone:'読める'}],
          }],
          targets:[],
          reason:'Chỉ đọc theo ngữ cảnh nguồn, không tách âm hoặc tạo lịch.',
        }
        pack.items.push(readUnit)
        gRead++
        totalReadAdded++
      }

      groupStats.push({
        lesson,group:page.group,topic:page.topic,pdf:page.pdf,printed:page.printed,
        totalVol2:page.targets.length,merged:gMerged,added:gNew,readOnly:gRead,targetsAdded:gTargets,
      })
    }

    if(!alreadyHasK2){
      pack.datasetVersion=bumpMinor(pack.datasetVersion)
    }

    const serialized=JSON.stringify(pack)
    const buf=Buffer.from(serialized,'utf8')
    // Strictly validate pack through app/src/pack.ts
    const validated=await packFile(new File([buf],`${String(lesson).padStart(2,'0')}.json`))
    const packHash=await digest(validated)
    const packSha=sha(buf)
    await writeFile(fname,buf)

    // Update course/index.json lesson metadata
    const entry=indexData.lessons[lesson-1]
    assert.equal(entry.number,lesson)
    entry.version=validated.datasetVersion
    entry.bytes=buf.length
    entry.sha256=packSha
    entry.hash=packHash
    entry.origins=entry.origins.map(o=>o.source==='k'
      ?{source:'k2',title:entry.ja,start:lessonPages[0].startPdf,status:'Đầy đủ',detail:''}
      :o
    )
    console.log(`Lesson ${lesson}: v${entry.version} · ${validated.items.length} items · ${(buf.length/1024).toFixed(1)} KiB · sha=${packSha.slice(0,12)}`)
  }

  // Update index.json version & sources
  indexData.version='12.0'
  const k1=indexData.sources.find(s=>s.id==='k')
  if(k1)k1.note='Chương 01–10. Thiếu trang in 172–173.'
  indexData.sources=indexData.sources.filter(s=>s.id!=='k2')
  indexData.sources.push({
    id:'k2',
    title:'Kanji · Tập 2',
    ja:'漢字たまご 中級2',
    note:'Chương 11–20 (№ 357–708).',
    sha256:K2_SHA,
    totalPages:103,
  })

  const indexBuf=Buffer.from(JSON.stringify(indexData),'utf8')
  const indexSha=sha(indexBuf)
  await writeFile('course/index.json',indexBuf)

  // Compute total items across all 20 lessons
  let totalItems20=0,totalBytes20=indexBuf.length
  for(let i=1;i<=20;i++){
    const b=await readFile(`course/books/${String(i).padStart(2,'0')}.json`)
    totalBytes20+=b.length
    const p=JSON.parse(b.toString('utf8'))
    totalItems20+=p.items.length
  }

  await writeFile('local/hoc-on/C/inventory.json',JSON.stringify({
    summary:{
      indexSha,totalItems20,totalBytes20,totalSgkPreserved,totalMerged,totalNewKanji,totalReadAdded,totalTargetsAdded,
    },
    groups:groupStats,
    rows:inventoryRows,
  },null,2))

  console.log('\n=== KANJI VOL 2 INTEGRATION COMPLETE ===')
  console.log('course/index.json SHA-256:', indexSha)
  console.log('Total items (20 lessons):', totalItems20)
  console.log('Total course/ bytes:', totalBytes20, `(${(totalBytes20/1048576).toFixed(2)} MiB)`)
  console.log('Existing L11-20 SGK kanji preserved:', totalSgkPreserved)
  console.log('Merged same-lesson (k2+s):', totalMerged)
  console.log('New Vol 2 kanji units:', totalNewKanji)
  console.log('New Vol 2 read-only units:', totalReadAdded)
  console.log('New targets added:', totalTargetsAdded)
}

main().catch(e=>{console.error(e);process.exit(1)})
