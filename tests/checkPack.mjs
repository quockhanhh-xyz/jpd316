import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {validatePack,canonical,studyModel,limitPack,json} from '../app/src/pack.ts'
import {changes} from '../app/src/books.ts'
const {JPD_CATALOG,JPD_PACK,JPD_TOTALS}=process.env
if(!JPD_CATALOG||!JPD_PACK)throw Error('Cần JPD_PACK và JPD_CATALOG.')
const bytes=await readFile(JPD_PACK)
assert.ok(bytes.length<=limitPack)
const p=validatePack(json(bytes.toString('utf8')))
const manifest=json(await readFile(JPD_CATALOG,'utf8'))
const model=studyModel((await changes(p)).resolve({}))
const ids=new Map(manifest.items.map(x=>[x.id,x]))
const known=new Set(['end','notice','invite','weather','intro','traits','extra','task','gloss'])
const lexical=manifest.items.filter(x=>known.has(x.list))
const check=new Set([...known,'wm','kanji','read','grammar','trace'])
const totals=[ids.size,manifest.items.reduce((n,r)=>n+r.locations.length,0),manifest.items.filter(r=>r.reviewEligible).length,lexical.length,new Set(lexical.map(r=>r.senseId)).size,...['grammar','kanji','read','wm'].map(k=>manifest.items.filter(x=>x.list===k).length)]
if(JPD_TOTALS)assert.deepEqual(totals,JSON.parse(JPD_TOTALS))
for(const s of p.sources)assert.ok(s.sha256===manifest.sources[s.id].sha256&&s.pages===manifest.sources[s.id].pdfPages)
assert.equal(p.index.length,manifest.coverage.length)
const linked=new Map(),senses=new Map()
for(const u of p.items){
  for(const r of u.refs){
    const id=ids.has(r.id)?r.id:r.id.slice(0,-2)
    const original=ids.get(id)
    assert.ok(original&&original.ja===r.form&&original.group===r.group&&original.order===r.order&&u.sense===original.senseId)
    const wanted=original.locations.filter(l=>l.source===r.source).map(({pdf,side,printed,zone})=>({pdf,side,printed,zone}))
    assert.ok(canonical(wanted)===canonical(r.places))
    const prev=linked.get(id)
    assert.ok(!prev||prev===u)
    linked.set(id,u)
    if(known.has(original.list)){
      assert.ok(!senses.has(u.sense)||senses.get(u.sense)===u.id)
      senses.set(u.sense,u.id)
    }
    if(original.list==='end')assert.ok(u.kind==='word'&&u.pos&&u.kana&&u.usage&&u.detail&&u.examples.length>=2&&u.targets.some(t=>t.skill==='meaning'))
    if(original.list==='grammar')assert.ok(u.wrong&&u.right&&u.why&&u.contrast&&u.try&&u.examples.length>=3&&canonical(u.forms)===canonical(original.connections)&&['use','gap'].every(s=>u.targets.some(t=>t.skill===s)))
    if(original.list==='kanji')assert.ok(u.strokes&&u.han&&u.radical&&u.compounds.length>=2&&['part','reading'].every(s=>u.targets.some(t=>t.skill===s)))
    if(original.list==='read')assert.ok(u.kind==='read'&&!u.targets.length&&u.kana===original.reading)
  }
}
assert.ok(manifest.items.every(x=>!check.has(x.list)||linked.has(x.id)&&x.locations.every(l=>linked.get(x.id).refs.some(r=>r.id.startsWith(x.id)&&r.source===l.source))))
for(const t of model.cards.values())assert.ok(t.blocked&&t.places.length&&t.answer)
console.log('PASS totals',totals.join(','),'linked',linked.size,'index',ids.size-linked.size,'items',model.units.length,'questions',model.bank.length,'templates',model.cards.size,'bytes',bytes.length)
