import assert from 'node:assert/strict'
import {vocabulary,totals} from '../app/src/catalog.ts'
export function bounds(d,p,r){
 const check=(ok,msg)=>{if(!ok)throw Error('Đối chiếu lại '+msg)}
 check(d.lesson===r.lesson&&p.deckId===r.deck&&p.title.includes(r.title)&&p.datasetVersion===r.version,'tên, mã hoặc phiên bản')
 const all=totals(d.items),words=vocabulary(d)
 assert.deepEqual([all.count,all.locations,words.count,words.senses],r.counts)
 assert.deepEqual(Object.keys(d.sources).sort(),p.sources.map(x=>x.id).sort())
 const rows=k=>d.items.filter(x=>x.list===k)
 for(const [key,list] of [['end',r.end],['kanji',r.kg??[9,9,9,9]],['read',r.read]]){
   assert.deepEqual(list.map((_,i)=>rows(key).filter(x=>x.group===i+1).length),list)
 }
 if(d.config){
   assert.deepEqual(d.config.end.map(ns=>ns.reduce((a,b)=>a+b,0)),r.end)
   for(const [k,v] of Object.entries(d.lists))assert.equal(rows(k).length,v.expected)
 }
 if(r.revision===10){
   assert.equal(r.deck,'jp-l'+String(r.lesson).padStart(2,'0'))
   if(r.lesson>=17){
    assert.equal(r.rows.length,r.end.length)
    assert.equal(r.gs.length,r.act.length)
    assert.equal(r.gs.length,r.kg.length)
    assert.equal(r.gs.length,r.anchors.length)
    assert.deepEqual(d.config.activities,p.activities.map(a=>a.id))
    assert.deepEqual(r.maps.s.pages,[...Array.from({length:r.text[1]-r.text[0]+1},(_,i)=>r.text[0]+i),r.syllabus].map(v=>[Math.floor((v-8)/2),v%2?'right':'left',v]))
    assert.deepEqual(rows('activity').map(x=>x.locations[0].printed),r.act)
    assert.deepEqual(r.gs,r.gs.map((_,i)=>rows('grammar').filter(x=>x.group===i+1).length))
    assert.equal(rows('end').length,[...r.opening,...r.end].reduce((a,b)=>a+b,0))
    for(const [group,ns] of [r.opening,...r.rows].entries()){
     const zones=ns.flatMap((n,j)=>Array.from({length:n},(_,i)=>'ことば · hàng '+(j+1)+' · ô '+(i+1)))
     assert.deepEqual(rows('end').filter(x=>x.group===group).map(x=>x.locations[0].zone),zones)
    }
    for(const x of p.items.filter(x=>x.kind==='word'||x.kind==='grammar'))assert.ok(x.group<=r.gs.length)
    for(const a of p.activities)assert.ok(a.criteria?.length&&a.questions.length&&a.modelParts)
    assert.ok(p.activities.at(-1).application)
   }
 }
 if(r.revision>=9){
   assert.equal(d.datasetVersion,p.datasetVersion)
   assert.equal(d.schemaVersion,1)
   assert.deepEqual(d.config.grammar,r.gs)
   assert.deepEqual(d.config.opening,r.opening)
   assert.deepEqual(d.config.end,r.rows)
   assert.deepEqual(d.config.workbook,r.workbook)
   assert.deepEqual(d.config.kanji,r.kg)
   assert.deepEqual(d.config.read,r.read)
   assert.deepEqual(rows('end').map(x=>x.ja),r.forms)
   assert.deepEqual(rows('grammar').map(x=>x.ja),r.patterns)
   assert.deepEqual(rows('kanji').map(x=>x.ja),r.letters)
   for(const src of p.sources){
     assert.equal(src.sha256,r.hashes[src.id])
     assert.deepEqual(src.pageMap,d.sources[src.id].pageMap)
     assert.deepEqual(src.pageMap,r.maps[src.id])
   }
   if(r.lesson>=11){
     check(!d.sources.k&&r.kanjiStatus==='absent','nguồn chữ')
     check(r.workbookStatus===(r.lesson===11?'complete':r.lesson===12?'partial':'index'),'nguồn luyện')
     check(r.workbook.length===(r.lesson===11?8:r.lesson===12?5:0),'số trang luyện')
     if(r.workbook.length)assert.deepEqual(r.maps.w.pages,r.workbook.map((pdf,i)=>[pdf,'whole',r.start+i]))
     else check(!d.sources.w,'trang sách bài tập vắng')
   }
 }
 if(r.revision===8){
   assert.deepEqual(d.config.opening,r.opening)
   assert.deepEqual(d.config.end,r.rows)
   assert.deepEqual(d.config.grammar,r.gs)
   assert.deepEqual(d.config.kanji,r.kg)
   assert.deepEqual(d.config.read,r.read)
   assert.deepEqual(d.config.workbook,r.workbook)
   assert.deepEqual(rows('kanji').map(x=>x.ja),[...r.chars.join('')])
   assert.deepEqual(rows('read').map(x=>x.ja),r.only.map(s=>s.split(' ')[0]))
   assert.equal(rows('end').filter(x=>!x.group).length,r.opening.reduce((a,b)=>a+b,0))
   const pages={k:[r.index,...Object.entries(r.print).map(([n,a])=>[Math.floor(a/2),a%2?'right':'left',Number(n)])],
     s:[...Array.from({length:r.text[1]-r.text[0]+1},(_,i)=>r.text[0]+i),r.syllabus].map(n=>[Math.floor((n-8)/2),n%2?'right':'left',n]),
     w:r.workbook.flatMap((pdf,i)=>r.footer.includes(pdf)?[]:[[pdf,'whole',r.start+i]])}
   for(const src of p.sources){
     assert.deepEqual(src.pageMap,{status:src.id==='k'&&r.groups.includes(null)?'partial':'complete',pages:pages[src.id]})
     assert.equal(src.sha256,r.hashes[src.id])
     assert.deepEqual(src.pageMap,d.sources[src.id].pageMap)
   }
 }
 const grammar=rows('grammar')
 assert.equal(grammar.length,r.grammar.length)
 for(const x of d.items)for(const l of x.locations){
   const {source:s,pdf,side,printed:n,zone}=l
   check(zone.trim()||r.lesson===1&&['theme','activity','can','box','extension','wt','wg','kt','kc'].includes(x.list),'vùng')
   if(r.special?.includes([s,pdf,side,String(n)].join('/')))continue
   if(s==='w'){check(side==='whole'&&r.workbook[n-r.start]===pdf&&!r.footer?.includes(pdf),'trang rời');continue}
   if(s==='k'&&r.revision>=8){
     if(typeof n==='string'){assert.deepEqual([pdf,side,n],r.index);continue}
     check(n>=r.kanji[0]&&n<=r.kanji[1]&&r.print[n]===2*pdf+Number(side==='right'),'trang chữ')
     if(['kanji','read'].includes(x.list))check(r.groups[x.group-1]===pdf&&side==='right','nhóm chữ')
     continue
   }
   if(s==='k'&&pdf===9&&side==='right'&&n==='xxi')continue
   check(n===2*pdf+(s==='s'?8:-24)+Number(side==='right'),'số in')
   if(s==='s'&&n===r.syllabus){check(!['kanji','read','end','task','gloss'].includes(x.list),'chương trình');continue}
   const [lo,hi]=s==='s'?r.text:r.kanji
   check(n>=lo&&n<=hi,'biên bài')
   if(x.list==='end')check(s==='s'&&n===hi&&side==='left','bảng từ')
   if(x.list==='grammar')check(s==='s'&&n===r.grammar[grammar.indexOf(x)],'dòng mẫu')
   if(r.revision>=9&&r.lesson>=11&&x.list==='kanji'){
     check(s==='s'&&n===hi&&x.origin==='editorial'&&rows('end').some(t=>t.ja.includes(x.ja)&&t.locations.some(l=>l.zone===zone)),'chữ tự biên trong từ')
   }else if(['kanji','read'].includes(x.list))check(s==='k'&&n===lo+2+4*(x.group-1),'nhóm chữ')
 }
 check(p.activities.length===(r.gs?.length??r.end.length),'số hoạt động')
 const units=new Map(p.items.map(x=>[x.id,x]))
 for(const x of p.items){
    for(const ref of x.refs){
     const row=d.items.find(v=>v.id===ref.id||v.id===ref.id.slice(0,-2))
     check(row&&row.senseId===x.sense,'mã nghĩa')
     assert.deepEqual(ref.places,row.locations.filter(t=>t.source===ref.source).map(({pdf,side,printed,zone})=>({pdf,side,printed,zone})))
   }
   check(x.links.every(id=>units.get(id)?.links.includes(x.id)),'đường về')
   if(r.lesson>=3)for(const ref of x.refs){
     const source=d.items.find(y=>y.id===ref.id)
     check(source&&source.lookup===x.ja&&source.vi===x.vi&&source.senseId===x.sense&&source.activities.includes(x.activity)&&source.related.length===x.links.length&&source.related.every(id=>x.links.includes('u-'+id)),'nghĩa và liên kết')
   }
 }
 for(const [i,a] of p.activities.entries()){
   const parts=a.lines.flatMap(l=>l.parts)
   check(parts.filter(t=>t.anchor).length>=r.anchors[i],'số điểm neo')
   for(const t of parts){
     if(t.item&&r.lesson>=3)check(units.get(t.item)?.activities.includes(a.id),'đúng hoạt động')
     for(const seg of t.segments??[t])if(/\p{Script=Han}/u.test(seg.text))check(seg.kana,'ruby tình huống')
   }
 }
}
