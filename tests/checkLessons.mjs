import {createHash} from 'node:crypto'
import {dirname,join} from 'node:path'
import {bounds} from './rules.mjs'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {parseCatalog} from '../app/src/catalog.ts'
import {validatePack,studyModel,canonical,digest,json} from '../app/src/pack.ts'
import {pool,standard,solution} from '../app/src/drillPlan.ts'
import {grade} from '../app/src/grade.ts'
import {changes} from '../app/src/books.ts'
async function input(name){
 if(!process.env[name])throw Error('Thiếu '+name)
 return json(await readFile(process.env[name],'utf8'))
}
const pairs=process.argv.slice(2)
if(pairs.length%2)throw Error('Cần cặp tên biến danh mục và gói.')
if(!pairs.length)pairs.push('JPD_CATALOG','JPD_PACK_UPDATE','JPD_CATALOG_02','JPD_PACK_02')
const decks=new Set()
while(pairs.length){
 const catalog=pairs.shift(),ref=await input(catalog),d=parseCatalog(ref),name=pairs.shift(),p=validatePack(await input(name))
 assert.equal(p.lesson,'lesson-'+String(d.lesson).padStart(2,'0'))
 assert.ok(!decks.has(p.deckId));decks.add(p.deckId)
 assert.ok(d.items.every(x=>!x.reviewEligible))
 if(name==='JPD_PACK_UPDATE'){
   const old=validatePack(await input('JPD_PACK'))
   assert.equal(p.deckId,old.deckId)
   assert.ok((await changes(p,(await changes(old)).resolve({}))).diffs.every(x=>x.a&&x.b))
   assert.ok(p.datasetVersion!==old.datasetVersion)
 }
 const cfg=ref.config
 const base=dirname(process.env[catalog])
 const current=d.lesson>=11||d.lesson>=5&&p.datasetVersion!=='1.0.0'
 const pin=process.env['JPD_RULES_'+name]
 const revision10=!!pin||d.lesson>=17
 const bytes=await readFile(join(base,revision10?'rules-10.json':current?'rules-09.json':d.lesson<=4?'rules-07.json':'rules-08.json'))
 if(revision10)assert.equal(createHash('sha256').update(bytes).digest('hex'),pin,'Thiếu hoặc sai băm chuẩn đối chiếu')
 const rules=JSON.parse(bytes)
 if(current){
   assert.equal(rules.revision,revision10?10:9)
   assert.equal(p.datasetVersion,rules.version)
   for(const [key,variable] of [['catalogHash',catalog],['packHash',name]])assert.equal(createHash('sha256').update(await readFile(process.env[variable])).digest('hex'),rules[key])
 }
 assert.equal(rules.lesson,d.lesson)
 for(const variable of [name,catalog]){
    const expected=/^JPD_(?:CATALOG|PACK)_(\d\d)(?:_07)?$/.exec(variable)
    if(expected)assert.equal(d.lesson,Number(expected[1]),'Sai bài của '+variable)
 }
 const historical=rules.version!==p.datasetVersion
 if(historical){
   const legacy=JSON.parse(await readFile(join(base,'../tools08/legacy.json'),'utf8'))
   assert.equal(createHash('sha256').update(await readFile(process.env[name])).digest('hex'),legacy[p.deckId+'@'+p.datasetVersion],'Sai phiên bản đối chiếu')
   assert.ok(!name.endsWith('_07'))
 }else bounds(d,p,rules)
 console.log('OK',p.deckId,p.datasetVersion,historical?'legacy SHA-256':'full bounds')
  for(const src of p.sources)assert.ok(d.sources[src.id].sha256===src.sha256&&d.sources[src.id].pdfPages===src.pages)
 if(cfg){
   assert.deepEqual(p.activities.map(a=>a.id).sort(),cfg.activities.slice().sort())
   for(const k of ['end','grammar','kanji','read']){
     if(!cfg[k])continue
     const counts=cfg[k].map(n=>Array.isArray(n)?n.reduce((a,b)=>a+b,0):n)
     assert.deepEqual(counts.map((_,i)=>d.items.filter(x=>x.group===i+1&&x.list===k).length),counts)
   }
   if(cfg.workbook?.length)assert.deepEqual(d.sources.w.pdfByPrintedPage.slice(rules.start-1,rules.start-1+cfg.workbook.length),cfg.workbook)
   assert.ok((cfg.footer??[]).every(n=>d.sources.w.footerOnly.includes(n)))
   for(const k in d.lists)assert.equal(d.lists[k].expected,d.items.filter(x=>x.list===k).length)
 }
 const linked=new Set(),look=new Map(d.items.map(x=>[x.id,x]))
 let ruby=0
 for(const x of p.items){
   for(const e of x.examples)if(/\p{Script=Han}/u.test(e.ja)){assert.ok(e.parts?.some(t=>t.kana));ruby++}
   for(const c of x.compounds)assert.ok(c.parts)
   for(const r of x.refs){
     const o=look.get(r.id)??look.get(r.id.slice(0,-2))
     assert.ok(o&&o.group===r.group&&o.order===r.order&&o.ja===r.form&&o.senseId===x.sense)
     const places=o.locations.filter(l=>l.source===r.source).map(({pdf,side,printed,zone})=>({pdf,side,printed,zone}))
     assert.ok(canonical(places)===canonical(r.places))
     linked.add(o.id)
   }
   if(x.kind==='word')assert.ok(x.kana&&x.pos&&x.detail&&x.usage&&x.examples.length>=2&&x.targets.some(t=>t.skill==='meaning'))
   if(x.kind==='grammar')assert.ok(x.examples.length>=3&&x.forms.length&&x.try&&x.contrast&&x.why&&x.right&&x.wrong&&['use','gap'].every(k=>x.targets.some(t=>t.skill===k)))
   if(x.kind==='kanji')assert.ok(x.compounds.length>=2&&x.strokes&&x.radical&&x.han&&(d.lesson>=11?x.targets.some(t=>t.skill==='reading'):['reading','part'].every(k=>x.targets.some(t=>t.skill===k))))
 }
 if(cfg)assert.ok(d.items.every(x=>!cfg.wordLists.concat(['kanji','read','grammar']).includes(x.list)||linked.has(x.id)))
 const m=studyModel((await changes(p)).resolve({}))
 for(const q of m.bank)for(const a of q.answers){
   assert.equal(grade(q,a).verdict,'right')
   assert.ok(solution(q,standard).includes(a))
 }
 for(const c of m.cards.values())assert.ok(c.blocked&&c.places.length)
 const cards=new Set([...m.cards.values()].map(t=>t.family??t.id))
 console.log('PASS',name,d.items.length,'rows',d.items.reduce((n,x)=>n+x.locations.length,0),'addresses',p.items.length,'units',ruby,'ruby',m.bank.length,'questions',pool(m.bank,standard).length,'distinct',m.cards.size,'templates',cards.size,'unique', (await digest(p)).slice(0,12))
}
