import {bindHanViet} from './hanViet.ts'
import {indexChoices} from './choices.ts'
import {registerWord} from './writing.ts'
import {pageKeys,pageMap} from './pageMap.ts'
import {z} from 'zod'
import type {Deck,Item,Place} from './model.ts'
import type {Question,Bank} from './demo/drills.ts'
import {normalize} from './grade.ts'
import {matchKanjiCompound} from './kanjiCard.ts'
import type {Templates} from './reviewCards.ts'

export const personalSource={id:'personal',title:'Cá nhân',pages:0,edition:'Bản cá nhân'}
export const limitPack=12*1024*1024
export function variant(text:string){
  let a=2166136261,b=0x9e3779b9
  for(const c of text){const n=c.codePointAt(0)!;a=Math.imul(a^n,16777619);b=Math.imul(b^n,2246822519)}
  return (a>>>0).toString(36)+'-'+(b>>>0).toString(36)
}
const key=z.string().regex(/^[a-z][a-z0-9-]{0,79}$/).refine(x=>!['constructor','prototype'].includes(x))
const unsafe=/<[!/a-z]|(?:^|\s)\.\.[\\/]|\b(?:ftp|ws|wss):|(?:^|\s)\/\/|(?:https?|data|javascript|file|blob|vbscript):|[\w]:[\\/]|\\\\|^\s*\/|\p{Cc}(?<![\n\r\t])/iu
export const safe=z.string().max(4000).refine(x=>!unsafe.test(x))
const value=safe.refine(x=>!!x.trim())
const order=z.number().int().min(0).max(100000)
const kana=z.string().regex(/^[ぁ-ゖァ-ヺー・ 〜]+$/u).max(120)
const segments=z.array(z.strictObject({text:value,kana:kana.optional()})).min(1).max(300).optional()
const sample=z.strictObject({ja:value,vi:value,parts:segments})
const ref=z.strictObject({id:key,source:key,label:value,group:order,order,form:value,places:z.array(z.strictObject({
  pdf:order.positive(),side:z.enum(['left','right','whole']),printed:z.union([order.positive(),z.string().regex(/^[ivxl]+$/)]).nullable(),zone:safe
})).max(50)})
const field=z.enum(['vi','kana','note','detail','example','translation'])
export const fields=field.options
export type Field=z.infer<typeof field>
const target=z.strictObject({id:key,equivalent:key.optional(),skill:z.enum(['meaning','reading','part','writing','use','gap','story']),
  task:value,prompt:value,answers:z.array(value).min(1).max(8),why:value,
  distractors:z.array(z.strictObject({text:value,why:value})).max(4),reverse:flag(),schedule:flag(),
  checked:flag(),reason:safe,semantic:key})
function flag(){return z.boolean()}
const unit=z.strictObject({id:key,sense:key,kind:z.enum(['word','grammar','kanji','lookup','read']),group:order,order,
  activity:key,activities:z.array(key).optional(),ja:value,kana:safe,vi:value,pos:safe,usage:safe,detail:safe,
  examples:z.array(sample).max(12),forms:z.array(value).max(18),wrongParts:segments,rightParts:segments,contrast:safe,wrong:safe,right:safe,why:safe,try:safe,
  han:safe,radical:safe,strokes:order,on:safe,kun:safe,compounds:z.array(z.strictObject({text:value,read:kana,meaning:value,parts:segments})).max(12),
  links:z.array(key).max(100),refs:z.array(ref).min(1).max(80),targets:z.array(target).max(16),reason:safe,
  derivedFrom:z.array(key).max(20).optional()})
const line=sample.extend({id:key,parts:z.array(z.strictObject({text:value,kana:kana.optional(),segments, item:key.optional(),anchor:key.optional()})).min(1).max(150)})
const activity=z.strictObject({id:key,title:value,role:value,goal:value,task:value,hint:value,answer:value,produce:value,model:value,modelParts:segments,
  criteria:z.array(value).max(8).optional(),application:z.strictObject({task:value,hint:value,answer:value,map:z.array(value).optional(),description:value,choices:z.array(value).optional()}).optional(),
  audio:value,lines:z.array(line).min(1).max(60),questions:z.array(target).min(1).max(20)})
const schema=z.strictObject({format:z.literal('jpd316-study-pack'),schemaVersion:z.literal(1),privacy:z.literal('private'),
  language:z.literal('ja-vi'),deckId:key.refine(s=>s!=='station-demo'),datasetVersion:z.string().regex(/^\d{1,6}\.\d{1,6}\.\d{1,6}$/),
  lesson:key,title:value,author:value,sources:z.array(z.strictObject({pageMap:pageMap.optional(),id:key,title:value,pages:order,sha256:z.string().regex(/^[a-f0-9]{64}$/).optional(),edition:value})).min(1).max(50),
  annotations:z.array(z.strictObject({text:value,parts:z.array(z.strictObject({text:safe.refine(t=>!!t),kana:kana.optional()})).min(1).max(300)})).max(10000).optional(),
  index:z.array(z.strictObject({id:key,title:value,status:value})).max(200),
  activities:z.array(activity).min(1).max(50),items:z.array(unit).min(1).max(3000)})
export type Pack=z.infer<typeof schema>
export type Unit=z.infer<typeof unit>
export type Target=z.infer<typeof target>
// Old packs can include accepted completions inside a longer instruction.
// Change the displayed hint only, keeping persisted question snapshots stable.
export function frontTask(q:Pick<Question,'task'|'answers'|'skill'>){
  if(q.skill!=='gap')return q.task
  return [...q.answers].sort((a,b)=>b.length-a.length)
    .reduce((hint,answer)=>answer?hint.replaceAll(answer,'…'):hint,q.task)
}
export type Activity=z.infer<typeof activity>
const patch=z.strictObject({item:key,sense:key,field,base:safe,value:safe,at:orderTime(),rev:order,deleted:flag()})
function orderTime(){return z.number().int().positive().max(8640000000000000)}
export type Patch=z.infer<typeof patch>
export const stateSchema=z.strictObject({id:key,rev:order,stamp:z.uuid(),at:orderTime(),pack:schema,hash:z.string().regex(/^[a-f0-9]{64}$/),
  edits:z.array(patch),confirmed:z.record(key,z.string()),preferred:z.record(key,z.string()).optional(),personal:z.array(unit),archived:z.array(key),previous:z.uuid().optional()})
export type Book=z.infer<typeof stateSchema>
export const canonical=(x:unknown)=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
export async function digest(x:unknown){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(x)))
  return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')
}
export function json(text:string){
  try{return JSON.parse(text,(k,v)=>{
    if(['__proto__','constructor','prototype'].includes(k))throw Error()
    return v
  })}catch{throw Error('JSON hỏng hoặc có khóa không an toàn. Hãy chọn lại bản gốc.')}
}
export function ensure(ok:unknown,label:string):asserts ok{
  if(!ok)throw Error('Kiểm tra lại '+label+'. Không ghi thay đổi.')
}
function unique(ids:string[],name:string){ensure(ids.length===new Set(ids).size,name+' bị trùng ID')}
export function validatePack(raw:unknown):Pack{
  const parsed=schema.safeParse(raw)
  if(!parsed.success)throw Error('Sai định dạng ở '+(parsed.error.issues[0].path.join('.')||'gói học')+'. Kiểm tra trường và phiên bản.')
  const p=parsed.data,items=new Map(p.items.map(x=>[x.id,x]))
  const lines=p.activities.flatMap(a=>a.lines)
  const refs=p.items.flatMap(x=>x.refs)
  const targets=[...p.items.flatMap(x=>x.targets),...p.activities.flatMap(a=>a.questions)]
  ensure(!['run','station-demo'].includes(p.deckId),'deckId')
  ensure(p.items.every(x=>x.refs.every(r=>r.source!=='personal'||x.id.startsWith('my-'))),'nguồn cá nhân')
  unique(p.sources.map(x=>x.id),'sources')
  unique(p.index.map(x=>x.id),'index')
  unique([...p.items,...p.activities,...lines,...refs,...targets].map(x=>x.id).concat(lines.flatMap(x=>x.parts.flatMap(t=>t.anchor?[t.anchor]:[]))),'mục hoặc điểm neo')
  function reading(text:string,parts?:{text:string,kana?:string}[]){
    if(parts)ensure(parts.map(x=>x.text).join('')===text&&parts.every(s=>s.kana?/^[\p{Script=Han}々〇]+$/u.test(s.text):!/[\p{Script=Han}]/u.test(s.text)),'phần đọc theo câu')
  }
  if(p.annotations){
    unique(p.annotations.map(a=>a.text),'cách đọc')
    for(const a of p.annotations)reading(a.text,a.parts)
  }
  for(const a of p.activities){
    reading(a.model,a.modelParts)
    ensure(a.questions.every(t=>t.skill==='story'&&!t.schedule&&t.distractors.length),'activities.questions')
    for(const l of a.lines){
      ensure(l.parts.map(x=>x.text).join('')===l.ja,'lines.parts')
      for(const s of l.parts){
        ensure(!!s.item===!!s.anchor&&(!s.item||items.has(s.item)),'lines.anchor')
        reading(s.text,s.segments)
        if(s.kana)ensure(/\p{Script=Han}/u.test(s.text)&&!/[ぁ-ゖ]$/u.test(s.text),'ruby')
      }
    }
  }
  const address=new Map(p.sources.map(s=>[s.id,pageKeys(s.pageMap,s.pages)]))
  for(const r of refs){
    const src=p.sources.find(s=>s.id===r.source)
    unique(r.places.map(canonical),'refs.places')
    ensure(src&&r.places.every(l=>l.pdf<=src.pages&&(!address.get(r.source)||address.get(r.source)!.has([l.pdf,l.side,l.printed].join('/'))))&&(!src.sha256||r.places.length),'refs.places')
  }
  for(const x of p.items){
    ensure(p.activities.some(a=>a.id===x.activity)&&x.links.every(k=>items.has(k)&&k!==x.id),'items.links')
    reading(x.wrong,x.wrongParts);reading(x.right,x.rightParts)
    for(const e of x.examples)reading(e.ja,e.parts)
    for(const c of x.compounds)reading(c.text,c.parts)
    if(x.activities)ensure(x.activities.includes(x.activity)&&x.activities.every(k=>p.activities.some(a=>a.id===k)),'hoạt động')
    unique(x.links,'items.links')
    ensure(x.targets.length||x.reason,'items.reason')
    ensure(!['read','lookup'].includes(x.kind)||!x.targets.length,'items.kind')
    unique(x.targets.map(t=>t.id),'targets')
    unique(x.targets.map(t=>canonical([t.skill,t.prompt,t.task])),'đề cùng kỹ năng')
    for(const t of x.targets){
      ensure(t.skill!=='story'&&(!t.reverse||t.skill==='meaning'),'targets.skill')
      if(t.skill==='part'||x.kind==='kanji'&&t.skill==='reading'){
        const c=x.compounds.find(c=>c.text===t.prompt)
        ensure(x.kind==='kanji'&&c&&c.text.includes(x.ja)&&t.answers.every(a=>t.skill==='part'?c.read.includes(a):a===c.read),'âm trong từ')
      }
      if(t.skill==='meaning')ensure(t.answers[0]===x.vi&&t.prompt===x.ja,'targets.meaning')
      if(t.skill==='reading'&&x.kind==='word')ensure(t.answers[0]===x.kana&&t.prompt===x.ja,'targets.reading')
      if(t.skill==='writing')ensure(t.answers[0]===x.ja,'targets.writing')
      if(t.skill==='gap')ensure(t.prompt.includes('＿'),'targets.gap')
    }
  }
  unique(p.items.filter(x=>x.kind==='word').map(x=>x.sense),'mã nghĩa từ')
  for(const t of targets){
    if(t.equivalent){
      const primary=targets.find(a=>a.id===t.equivalent)
      ensure(primary&&primary.equivalent===primary.id&&primary.skill==='reading'&&t.skill==='reading'&&t.checked&&primary.prompt===t.prompt&&canonical(primary.answers)===canonical(t.answers),'mục tiêu tương đương')
    }
    const reading=t.skill==='reading'||t.skill==='part'
    const answers=t.answers.map(a=>normalize(a,reading))
    ensure(!t.reverse||t.skill==='meaning','chiều hỏi')
    ensure(t.distractors.length||t.answers.every(a=>a.length<=160&&(!t.prompt.includes(a)||t.skill==='part')),'đáp án có trong đề hoặc quá dài')
    ensure(t.checked||!!t.reason,'targets.reason')
    ensure(!t.schedule||t.checked,'targets.checked')
    ensure(t.distractors.length?t.answers.length===1:!['meaning','use','story'].includes(t.skill),'targets.answers')
    unique([...answers,...t.distractors.map(o=>normalize(o.text,reading))].map(a=>a.normalize('NFKC').replace(/\s/g,'')),'đáp án')
    if(reading)ensure(answers.every(a=>/^[ぁ-ゖー]+$/u.test(a)&&!normalize(t.prompt+t.task,true).includes(a)),'targets.kana')
    if(t.skill==='writing')ensure(/[\p{Script=Han}]/u.test(t.answers[0])&&!t.prompt.includes(t.answers[0]),'targets.writing')
  }
  return p
}
export async function packFile(f:File){
  ensure(f.size>0&&f.size<=limitPack&&/\.json$/i.test(f.name),'tệp JSON tối đa 12 MiB')
  const raw=json(new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()))
  if(raw?.format==='jpd316-progress')throw Error('Đây là bản sao. Hãy mở Sao lưu và phục hồi.')
  if(raw?.lists&&raw?.coverage)throw Error('Đây là danh mục. Hãy chọn Xem danh mục đối chiếu.')
  const p=validatePack(raw)
  ensure(!p.sources.some(x=>x.id==='personal')&&!p.items.some(x=>x.id.startsWith('my-')),'ID dành riêng cho mục cá nhân')
  return p
}
export function valueOf(x:Unit,k:Field){
  return k==='note'?'':k==='example'?x.examples[0]?.ja??'':k==='translation'?x.examples[0]?.vi??'':x[k]
}
export function patched(x:Unit,edits:Patch[]){
  const result={...x,note:'',examples:x.examples.map(e=>({...e}))}
  for(const e of edits.filter(e=>e.item===x.id&&e.sense===x.sense)){
    const v=e.deleted?'':e.value
    if(e.field==='example'||e.field==='translation'){
      result.examples[0]??={ja:'',vi:''}
      if(e.field==='example'&&result.examples[0].ja!==v)delete result.examples[0].parts
      result.examples[0][e.field==='example'?'ja':'vi']=v
    }else result[e.field]=v
  }
  return result
}
export function activeUnits(b:Book){
  return [...b.pack.items,...b.personal].filter(x=>!b.archived.includes(x.id)).map(x=>{
    const u=patched(x,b.edits)
    if(x.kana!==u.kana||x.vi!==u.vi)u.targets=x.targets.map(t=>{
      if(t.skill==='reading'&&x.kind==='word'&&x.kana!==u.kana)return {...t,equivalent:undefined,answers:[u.kana],checked:kana.safeParse(u.kana).success&&!normalize(x.ja,true).includes(normalize(u.kana,true)),why:u.detail||u.vi||x.ja}
      if(t.skill==='meaning'&&x.vi!==u.vi)return {...t,answers:[u.vi],checked:!!u.vi.trim()&&!t.distractors.some(d=>normalize(d.text)===normalize(u.vi)),why:u.detail||u.vi}
      if(t.skill==='writing'&&(x.kana!==u.kana||x.vi!==u.vi)||x.kind==='grammar'&&u.vi!==x.vi)return {...t,checked:false}
      return t
    })
    return u
  })
}
export function semantic(x:Unit,t:Target){
  return canonical([x.sense,x.ja,t.skill,t.semantic,t.checked,t.distractors.length?'choice':'type',t.answers.map(a=>normalize(a,['reading','part'].includes(t.skill))).sort(),
    ['gap','part','writing','use'].includes(t.skill)?[x.forms,t.prompt.replace(/[。、！？，,.!? ]/g,'')]:null])
}
export const consent=(x:Unit,t:Target)=>canonical([semantic(x,t),t.task,t.prompt,t.distractors.map(d=>d.text).sort(),x.refs.map(r=>r.source).sort()])
export const missionSignature=(a:Activity,applied:boolean)=>canonical(applied?a.application??null:[a.task,a.produce,a.model,a.lines.map(l=>l.ja)])
export function placeFor(p:Pack,a:string,sentence:string,anchor?:string,item?:string):Place{
  return {deck:p.deckId,lesson:p.lesson,activity:a,sentence,anchor,item,tab:'scene',step:'read',offset:0,scroll:0,panelScroll:0}
}
export const deckPath=(deck:string,path:string)=>deck==='station-demo'?path:path+'/'+deck
export const studyModel=(b:Book)=>buildModel(b,false)
export const historicalModel=(b:Book)=>buildModel(b,true)
function buildModel(b:Book,historical:boolean){
  const p=b.pack,units=activeUnits(b),bank:Bank=[],cards:Templates=new Map()
  const places=new Map<string,Place[]>()
  const dialogue=p.activities.flatMap(a=>a.lines.map(l=>({...l,speaker:a.title,parts:l.parts.map(s=>{
    if(s.item)places.set(s.item,[...places.get(s.item)??[],placeFor(p,a.id,l.id,s.anchor,s.item)])
    return {...s,occurrence:s.anchor}
  })})))
  const items=units.map(x=>{
    for(const r of x.refs){
      const a=p.activities.find(a=>a.id===x.activity)!
      const part={text:r.form,item:x.id,occurrence:r.id,anchor:r.id}
      dialogue.push({id:r.id,ja:r.form,vi:x.vi,speaker:r.label,parts:[part]})
      places.set(x.id,[...places.get(x.id)??[],placeFor(p,a.id,r.id,r.id,x.id)])
    }
    const entry={id:x.id,source:x.refs[0].source,senseId:x.sense,status:'demo' as const,ja:x.ja,kana:x.kana,vi:x.vi}
    const examples=x.examples.map((e,i)=>({...e,id:'example-'+i,parts:e.parts??[{text:e.ja}]}))
    const item:Item=x.kind==='kanji'?{...entry,kind:'kanji',han:x.han,strokes:x.strokes,radical:x.radical,on:x.on,kun:x.kun,compounds:x.compounds,structure:x.detail,references:[]}:
      x.kind==='grammar'?{...entry,kind:'grammar',examples,form:x.forms.join(' · '),change:x.usage,nuance:x.detail,wrong:x.wrong,right:x.right,why:x.why}:
      {...entry,kind:'word',examples,pos:x.pos,collocation:{ja:x.usage,vi:x.detail},kanji:x.links}
    return item
  })
  function append(t:Target,a:Activity,x?:Unit){
    const list=x?places.get(x.id)!:[placeFor(p,a.id,a.lines[0].id)]
    const item=x?items.find(y=>y.id===x.id):undefined
    const direction=t.skill==='meaning'?'ja-vi':t.skill==='writing'?'vi-ja':t.skill==='gap'?'completion':['part','reading'].includes(t.skill)?'ja-kana':'context'
    const options=t.distractors.length?[{text:t.answers[0],why:t.why},...t.distractors].map((o,i)=>({...o,id:'option-'+i})):[]
    // A one-character prefix can reveal the complete missing form.
    const task=t.skill==='gap'&&t.answers.some(a=>t.task.includes(a))?
      t.task.replace(/\s*\(bắt đầu bằng [^()]+\)\.?$/u,'.'):t.task
    const q:Question={id:t.id,version:'pack-1',deckId:p.deckId,itemId:item?.id??a.id,senseId:x?.sense,activity:a.id,group:item?.kind??'story',
      skill:t.skill,direction,form:options.length?'choice':'type',rule:options.length?'choice':t.skill==='writing'?'kanji':t.skill==='gap'?'pattern':'kana',
      sentence:list[0].sentence,anchor:list[0].anchor,related:x?[list[0].sentence]:a.lines.map(l=>l.id),source:x?.refs[0].source??p.sources[0].id,
      prompt:t.prompt,task,answers:t.answers,why:t.why,options,approved:t.checked,reverse:t.reverse,section:x?.group??p.activities.indexOf(a)+1,
      origins:list,signature:x?semantic(x,t):canonical(t)}
    const base=x&&(b.pack.items.find(i=>i.id===x.id)??b.personal.find(i=>i.id===x.id))
    if(base&&x&&(base.vi!==x.vi&&t.skill==='meaning'||base.kana!==x.kana&&['reading','part'].includes(t.skill))&&!historical)q.approved=false
    if(historical&&x&&b.edits.some(e=>e.item===x.id&&e.sense===x.sense&&(
      e.field==='vi'&&t.skill==='meaning'||e.field==='kana'&&t.skill==='reading'))&&b.confirmed[t.id]!==consent(x,t))q.approved=false
    if(t.equivalent)q.equivalent=t.equivalent
    if(x&&base&&x.vi===base.vi&&x.kana===base.kana)registerWord(q,x)
    bank.push(q)
    if(!x||!item||!t.schedule||!t.checked||t.skill==='story')return
    const isKanjiReading=x.kind==='kanji'&&(t.skill==='reading'||t.skill==='part')
    const compound=isKanjiReading?matchKanjiCompound(x,{skill:t.skill,prompt:t.prompt,questionId:t.id,answers:t.answers,why:t.why}):undefined
    const meaning=isKanjiReading?(compound?.meaning??''):x.vi
    const reading=isKanjiReading?(compound?.read??''):x.kana
    const term=isKanjiReading?(compound?.text??t.prompt):x.ja
    for(const skill of t.reverse?[t.skill,'reverse' as const]:[t.skill]){
      const reverse=skill==='reverse',d=reverse?'vi-ja':direction
      const id=[p.deckId,x.id,x.sense,d,skill,t.id,variant(semantic(x,t))].join('/')
      cards.set(id,{id,family:t.equivalent,item,skill,direction:d,semantic:semantic(x,t),question:t.id,version:p.datasetVersion,source:q.source,places:list,
        front:reverse?x.vi:t.prompt,task:reverse?'Nhớ từ tiếng Nhật đã học theo nghĩa này.':frontTask(q),answer:reverse?x.ja:t.answers.join(' / '),why:t.why,reading,term,meaning,
        blocked:historical?b.confirmed[t.id]!==consent(x,t):!q.approved,deckTitle:p.title})
    }
  }
  for(const x of units)for(const t of x.targets)append(t,p.activities.find(a=>a.id===x.activity)!,x)
  if(historical)for(const a of p.activities)for(const t of a.questions)append(t,a)
  for(const c of cards.values())if(c.family)c.places=[...cards.values()].filter(t=>t.family===c.family).flatMap(t=>places.get(t.item.id)!)
  const a=p.activities[0]
  const deck:Deck={id:p.deckId,schemaVersion:1,datasetVersion:p.datasetVersion,status:'demo',source:p.sources[0].id,
    sources:p.sources.map(x=>({id:x.id,label:x.title})),items,lesson:{id:p.lesson,title:p.title,role:a.role,goal:a.goal,
      activity:{id:a.id,title:a.title,dialogue},practice:{id:a.id,title:a.title,ask:a.task,hint:a.hint,sample:dialogue[0],explain:a.answer}}}
  indexChoices(b,units,bank,variant)
  return {deck,bank,cards,units,places,book:b,hanViet:bindHanViet(b,units,variant)}
}
export type StudyModel=ReturnType<typeof studyModel>
