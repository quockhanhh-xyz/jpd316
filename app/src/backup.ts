import {sessionBank} from './quizBank.ts'
import {setSchema,flipSchema,validateSets} from './studySets.ts'
import {archiveLimit,readArchive} from './archive.ts'
import {mixedBank} from './mix.ts'
import {repairReferences} from './repair.ts'
import {waitPractice} from './drillStore.ts'
import {compress,rebuild,type Delta} from './history.ts'
import {headSchema,code,pathSchema,draftSchema} from './books.ts'
import {missionSignature,personalSource,stateSchema,validatePack,historicalModel,studyModel,json,digest,type StudyModel} from './pack.ts'
import {templates} from './reviewCards.ts'
import {z} from 'zod'
import {bookStores,displayOptions,loadOptions,oldStores,openStudy,reviewStores,storeOptions} from './storage.ts'
import {steps,tabs,restore,type Deck} from './model.ts'
import {makeBank} from './demo/drills.ts'
import {compatible,type Run} from './drillSession.ts'
import {issueKey,targetKey} from './drillPlan.ts'
import {day,due,zone,type ReviewEvent,type Scheduled} from './reviewPlan.ts'
import {library,model,parseDates,scheduler,type Engine} from './scheduler.ts'
import {readAll} from './reviewStore.ts'
import {grade} from './grade.ts'

export const backupLimit=64*1024*1024

const priorStores=[...oldStores,...reviewStores],v5Stores=[...priorStores,...bookStores],allStores=[...v5Stores,'studySets','flips']
const displayKey='jpd316:display'
const id=z.string().min(1).max(500)
const n=z.number().int().nonnegative()
const utc=n.positive().max(8640000000000000)
const ids=z.array(id)
const flag=z.boolean()
const strings=z.record(id,z.string())
const place=z.strictObject({deck:id,lesson:id,activity:id,sentence:id,tab:z.enum(tabs),step:z.enum(steps),
  item:id.optional(),anchor:id.optional(),offset:n,scroll:z.number(),panelScroll:z.number()})
const mode=z.enum(['cards','guide','write','match','exam'])
const attempt=z.strictObject({id,run:id,question:id,source:z.literal('free'),mode,when:utc,input:z.string(),key:id,
  context:place,retry:flag,verdict:z.enum(['right','wrong','blank','excluded','known','unknown']),issue:z.string()})
const run=z.strictObject({
  id,cancelled:flag.optional(),editions:z.record(id,z.uuid()).optional(),edition:z.uuid().optional(),version:id,rev:n,updated:utc,from:place.optional(),source:z.literal('free'),
  filter:z.strictObject({mode,quiz:flag.optional(),collection:id.optional(),decks:ids.optional(),groups:ids,skill:id,scope:z.enum(['all','current','weak','stars','errors']),
    count:n,direction:z.enum(['meaning','reverse','reading']),current:id.optional(),only:ids.optional(),journey:z.uuid().optional()}),
  questions:z.array(z.looseObject({id})).min(1),signature:z.string(),contexts:z.record(id,place),
  order:ids,options:z.record(id,ids),cursor:n,stage:z.enum(['ask','answer','confirm','done']),
  drafts:strings,flags:ids,first:z.record(id,attempt),attempts:z.array(attempt),round:n,flipped:ids,
  pairLeft:ids,pairRight:ids,matches:ids,selected:id.optional(),miss:id.optional(),parent:id.optional(),ended:utc.optional()
})
const settings=z.strictObject({id:z.literal('preferences'),rev:n,newLimit:n.nullable(),oldLimit:n.nullable(),
  retention:z.number().gt(0).lt(1),extra:z.iso.date().optional()})
const session=z.strictObject({id,cancelled:flag.optional(),rev:n,updated:utc,current:id.optional(),cardRev:n.optional(),back:flag,
  skipped:ids,lastItem:id.optional(),undo:id.optional(),ended:flag})
const scheduled=z.strictObject({id,semantic:z.string().min(1).max(100000),version:id,rev:n,paused:flag,anchor:id,library:z.literal(library),
  model:z.literal(model),config:z.looseObject({desiredRetention:z.looseObject({1:z.number().gt(0).lt(1)})}),
  card:z.looseObject({cardId:id,state:n.max(3),dueAt:z.date(),lastReviewAt:z.date().nullable(),reps:n,lapses:n,
    learningStep:n,stability:z.number(),stabilityFast:z.number(),difficulty:z.number(),scheduleStatus:id,scheduledDays:z.number()})})
const common={id,session:id,source:z.literal('srs'),zone:z.literal(zone),at:utc,day:z.iso.date(),cardId:id,
  before:scheduled,after:scheduled,prior:session,oldDue:utc,settings}
const event=z.discriminatedUnion('type',[
  z.strictObject({...common,type:z.literal('grade'),rating:n.min(1).max(4),log:z.looseObject({reviewTime:z.date()})}),
  z.strictObject({...common,type:z.literal('undo'),target:id})
])
const legacy={sessions:z.array(place),runs:z.array(run),attempts:z.array(attempt),mistakes:z.array(z.strictObject({
  key:id,events:z.array(attempt).min(1),fixed:flag})),stars:z.array(z.strictObject({key:id}))}
const full=z.strictObject({...legacy,cardStates:z.array(scheduled),reviewSessions:z.array(session),
  reviewEvents:z.array(event),reviewSettings:z.array(settings).max(1)})
const header=z.strictObject({format:z.literal('jpd316-progress'),version:z.literal(1),database:z.union([z.literal(2),z.literal(3)]),
  exportedAt:utc,display:z.strictObject({dark:flag,vi:flag,ruby:flag}),stores:z.record(id,z.array(z.unknown()))})
function check(valid:unknown):asserts valid{
  if(!valid)throw Error('Sai tham chiếu hoặc trạng thái trong bản sao.')
}
const canonical=(x:unknown)=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b)
function distinct(list:string[]){check(new Set(list).size===list.length)}
function validateMode(r:Run){
  const mode=r.filter.mode,done=r.stage==='done',id=r.order[r.cursor]
  for(const xs of [r.pairLeft,r.pairRight,r.matches,r.flags,r.flipped])distinct(xs)
  check([r.pairLeft,r.pairRight].every(x=>x.length===r.questions.length))
  check(!r.flags.length||mode==='exam')
  check(!r.flipped.length||mode==='cards')
  check(r.stage!=='confirm'||mode==='exam')
  check(r.stage!=='answer'||mode==='guide'||mode==='write')
  check(mode==='match'||(!r.matches.length&&!r.selected&&!r.miss))
  check(mode==='write'||r.round===0)
  if(mode!=='guide')distinct(r.order)
  const seen=new Set<string>()
  for(const a of r.attempts){
    const q=r.questions.find(q=>q.id===a.question)
    check(q&&same(a.context,r.contexts[q.id])&&a.retry===seen.has(q.id))
    seen.add(q.id)
    if(mode==='cards')check(!a.retry&&!a.input&&['known','unknown'].includes(a.verdict))
    else if(a.verdict==='unknown'){
      check((mode==='guide'||mode==='write')&&q.origins&&q.approved&&a.input===''&&a.issue==='')
    }else{
      const g=grade(q,a.input)
      check(g.verdict===a.verdict&&g.issue===a.issue)
    }
  }
  if(mode==='match'){
    check(r.order.length>=2&&(!done||r.matches.length===r.order.length))
    check(!r.selected||!r.matches.includes(r.selected))
    check(!r.miss||(r.selected&&r.miss!==r.selected&&!r.matches.includes(r.miss)))
    check(same(r.matches,r.attempts.filter(a=>a.verdict==='right').map(a=>a.question)))
    check(r.attempts.every(a=>r.questions.some(q=>q.answers[0]===a.input)))
  }
  if(mode==='exam')check(done?r.attempts.length===r.questions.length&&r.questions.every(q=>r.first[q.id]?.input===(r.drafts[q.id]??'')):!r.attempts.length)
  if(mode==='guide'||mode==='write'){
    if(mode==='write')check(r.questions.every(q=>q.form==='type'))
    const count=r.cursor+Number(done||r.stage==='answer')
    const attempts=mode==='guide'?r.attempts:r.attempts.filter(a=>!a.retry)
    if(mode==='write'){
      const retrying=r.stage==='ask'&&r.first[id]
      check(attempts.length===count+Number(!!retrying))
      for(let i=0;i<r.attempts.length;i++){
        const a=r.attempts[i],prev=r.attempts[i-1]
        if(a.retry)check(prev?.question===a.question&&prev.verdict!=='right')
      }
      if(retrying)check(r.attempts.at(-1)?.verdict!=='right')
    }
    check(!done||count===r.order.length)
    check(r.attempts.length===count+r.round)
    check(same(attempts.map(a=>a.question),r.order.slice(0,attempts.length)))
    if(done||r.stage==='answer'){
      const last=r.attempts.at(-1)
      check(last&&last.question===id&&(r.cancelled||last.input===r.drafts[id]))
    }
    if(mode==='guide')for(const q of r.questions)check(r.order.filter(k=>k===q.id).length===(['wrong','unknown'].includes(r.first[q.id]?.verdict)?2:1))
  }
}
function validateFree(rows:z.infer<typeof full>,demo:Deck,models:Map<string,StudyModel>){
  const originals=makeBank(demo)
  const catalog=[...models.values()]
  const runs=rows.runs as Run[]
  const attempts=new Map(rows.attempts.map(a=>[a.id,a]))
  const bookmarks=rows.sessions.slice()
  const used:string[]=[]
  for(const r of runs){
    const model=r.edition?models.get(r.edition):undefined
    const deck=model?.deck??demo
    const mixed:StudyModel[]=[]
    if(r.editions){
      check(!r.edition&&!r.from&&!r.filter.journey&&!r.filter.current&&r.version==='pack-1')
      const ids=new Set(r.questions.map(q=>q.deckId))
      check(ids.size===Object.keys(r.editions).length&&ids.size>0)
      for(const [key,stamp] of Object.entries(r.editions)){
        const m=models.get(stamp)
        check(m&&m.deck.id===key&&ids.has(key))
        mixed.push(m)
      }
    }
    // The saved edition can represent either the historical consent rules or the
    // current per-answer checks. Match the complete bank, never a blend of both.
    let bank=r.editions?mixedBank(mixed):model?.bank??originals
    if((model||mixed.length)&&!compatible(r,bank,deck)){
      bank=model?studyModel(model.book).bank:mixedBank(mixed.map(m=>studyModel(m.book)))
    }
    check(!r.edition||model)
    check(z.uuid().safeParse(r.id).success)
    check(compatible(r,bank,deck))
    bank=sessionBank(bank,r.questions)
    if(r.parent){
      const parent=runs.find(x=>x.id===r.parent)
      check(parent&&parent!==r&&parent.ended)
      if(r.editions||parent.editions)check(r.filter.scope==='errors'&&r.questions.every(q=>parent.attempts.some(a=>a.verdict==='wrong'&&a.key===issueKey(q))))
      else check(parent.questions[0].deckId===deck.id)
    }
    check((r.stage==='done')===!!r.ended&&r.attempts.every(a=>a.when<=r.updated)&&(!r.ended||r.ended<=r.updated))
    check(!r.filter.current||deck.items.some(x=>x.id===r.filter.current))
    if(r.cancelled)check(!r.ended&&r.attempts.length&&!Object.keys(r.drafts).length&&!r.flipped.length&&!r.flags.length&&!r.selected&&!r.miss)
    if(r.filter.quiz)check(r.filter.mode==='guide'&&r.questions.every(q=>q.form==='choice'&&q.skill!=='story'))
    if(r.filter.decks){distinct(r.filter.decks);check(r.editions&&Object.keys(r.editions).every(d=>r.filter.decks?.includes(d))&&r.filter.decks.every(d=>catalog.some(m=>m.deck.id===d)))}
    validateMode(r)
    if(r.from){
      if(model)check(validPlace(model,r.from))
      else bookmarks.push(r.from)
    }
    const keys=r.questions.map(q=>q.id)
    distinct(keys)
    const refs=[...r.order,...r.pairLeft,...r.pairRight,...r.matches,...r.flags,...r.flipped,...Object.keys(r.drafts),
      ...Object.keys(r.first),...Object.keys(r.contexts),...Object.keys(r.options)]
    check(refs.every(k=>keys.includes(k))&&(!r.selected||keys.includes(r.selected))&&(!r.miss||keys.includes(r.miss)))
    for(const q of r.questions){
      check(r.contexts[q.id]&&r.options[q.id]&&r.order.includes(q.id))
      check(same(q,bank.find(x=>x.id===q.id)))
      if(q.presentation)check(r.attempts.every(a=>a.question!==q.id||!a.input||q.options.some(o=>o.text===a.input)))
      if(model||r.editions)check(q.origins?.some(p=>same(p,r.contexts[q.id])))
      else bookmarks.push(r.contexts[q.id])
      distinct(r.options[q.id])
      check(r.options[q.id].length===q.options.length&&q.options.every(o=>r.options[q.id].includes(o.id)))
      check(same(r.first[q.id],r.attempts.find(a=>a.question===q.id)))
    }
    for(const a of r.attempts){
      const q=r.questions.find(q=>q.id===a.question)
      check(q&&a.run===r.id&&a.mode===r.filter.mode&&a.key===issueKey(q)&&same(a,attempts.get(a.id)))
      used.push(a.id)
    }
  }
  distinct(used)
  check(used.length===attempts.size)
  for(const p of bookmarks)check(p.deck===demo.id&&!restore(demo,p).changed&&restore(demo,p).place.offset===p.offset)
  for(const m of rows.mistakes){
    distinct(m.events.map(a=>a.id))
    check(m.events.every(a=>a.key===m.key&&same(a,attempts.get(a.id)))&&m.fixed===(m.events.at(-1)?.verdict==='right'))
  }
  const stars=new Set([...originals,...catalog.flatMap(m=>m.bank)].map(targetKey))
  for(const m of catalog)for(const u of m.units)stars.add(m.deck.id+'/'+u.id)
  for(const x of demo.items)stars.add(x.id)
  check(rows.stars.every(s=>stars.has(s.key)))
}
// Recomputed FSRS estimates and intervals can differ by a few floating-point
// units across JS engines. Never round persisted data or relax log continuity.
function replayMatches(expected:object,recorded:object){
  const copy={...expected} as Record<string,unknown>
  for(const key of ['difficulty','stability','stabilityFast','scheduledDays']){
    const a=copy[key],b=(recorded as Record<string,unknown>)[key]
    if(typeof a==='number'&&typeof b==='number'&&Number.isFinite(a)&&Number.isFinite(b)
      &&Math.abs(a-b)<=4*Number.EPSILON*Math.abs(a))copy[key]=b
  }
  return same(copy,recorded)
}
async function validateSchedule(rows:z.infer<typeof full>){
  const cards=rows.cardStates as Scheduled[],events=rows.reviewEvents as ReviewEvent[]
  const engines=new Map<number,Engine>()
  const ids=new Set(cards.map(c=>c.id))
  const sessions=new Map(rows.reviewSessions.map(s=>[s.id,s]))
  const log=new Map(events.map(e=>[e.id,e]))
  const chains=new Map<string,ReviewEvent[]>()
  for(const e of events){
    if(!chains.has(e.cardId))chains.set(e.cardId,[])
    chains.get(e.cardId)!.push(e)
  }
  const undone=new Set<string>()
  const prior=(s:z.infer<typeof session>)=>{
    if(s.cancelled)check(s.ended&&!s.current&&!s.undo&&!s.back&&!s.skipped.length)
    check(s.ended||s.current)
    if(s.current)check(ids.has(s.current)&&s.cardRev!==undefined&&cards.some(c=>c.id===s.current&&c.rev>=s.cardRev!))
    distinct(s.skipped)
    check(s.skipped.every(k=>ids.has(k)))
    if(s.undo)check(log.get(s.undo)?.type==='grade'&&log.get(s.undo)?.session===s.id)
  }
  for(const c of cards){
    const chain=(chains.get(c.id)??[]).sort((a,b)=>a.before.rev-b.before.rev)
    let last:Scheduled|undefined
    for(const x of [c,...chain.flatMap(e=>[e.before,e.after])]){
      const goal=x.config.desiredRetention[1]
      if(!engines.has(goal))engines.set(goal,await scheduler(goal))
      const engine=engines.get(goal)!
      check(same(engine.config,x.config)&&x.id===c.id&&x.card.cardId===c.id&&x.semantic===c.semantic)
      check(due(x)>0)
      if(x.card.reps===0)check(same(x.card,engine.newCard({cardId:x.id,now:x.card.dueAt})))
    }
    for(const e of chain){
      const {before,after}=e
      prior(e.prior)
      check((sessions.get(e.session)?.rev??-1)>e.prior.rev&&e.prior.id===e.session)
      check(day(e.at)===e.day&&e.oldDue===due(before)&&after.rev===before.rev+1&&!before.paused&&!after.paused)
      check(last?last.rev<=before.rev&&same(last.card,before.card):before.card.reps===0)
      if(e.type==='grade'){
        check(e.at>=e.oldDue&&e.prior.current===c.id&&e.prior.cardRev===before.rev&&e.prior.back&&!e.prior.ended)
        const engine=engines.get(e.settings.retention)
        check(engine&&same(after.config,engine.config))
        const expected=engine.review({card:before.card,now:new Date(e.at),grade:e.rating})
        check(replayMatches(expected.card,after.card)&&replayMatches(expected.revlog,e.log))
      }else{
        const target=chain.find(g=>g.id===e.target)
        check(target?.type==='grade'&&target.session===e.session&&e.prior.undo===target.id&&!undone.has(e.target))
        check(target.after.rev===before.rev&&same(target.before.card,after.card)&&same(target.before.config,after.config))
        undone.add(e.target)
      }
      last=after
    }
    check(last?last.rev<=c.rev&&same(last.card,c.card):c.card.reps===0)
  }
  check(events.every(e=>ids.has(e.cardId)))
  for(const s of rows.reviewSessions){
    prior(s)
    check(!s.undo||!undone.has(s.undo))
    check(!s.current||!s.skipped.includes(s.current))
    check(!s.back||!!s.current)
  }
}
const modern=header.extend({database:z.literal(4),version:z.literal(2),counts:z.record(id,n),versions:z.record(id,id),checksum:z.string()})
const compact=modern.extend({database:z.literal(5),version:z.literal(3)})
const extended=compact.extend({database:z.literal(6),version:z.literal(4),display:header.shape.display.extend({auto:flag.optional(),hanViet:flag.optional(),hanVietInList:flag.optional()})})
const additions=z.strictObject({heads:z.array(headSchema),reading:z.array(z.strictObject({
  spoken:ids.optional(),written:ids.optional(),drafts:z.array(draftSchema).optional(),journey:pathSchema.optional(),id,place,at:utc,seen:ids,answered:ids}))})
function validPlace(m:StudyModel,p:z.infer<typeof place>){
  if(p.deck!==m.deck.id||p.lesson!==m.deck.lesson.id)return false
  if(p.item)return m.places.get(p.item)?.some(x=>x.activity===p.activity&&p.anchor===x.anchor&&x.sentence===p.sentence)
  return !p.anchor&&m.book.pack.activities.some(a=>a.id===p.activity&&a.lines.some(l=>l.id===p.sentence))
}
const counts=(stores:Record<string,unknown[]>)=>Object.fromEntries(Object.entries(stores).map(([k,v])=>[k,v.length]))
function versions(stores:Record<string,unknown[]>){
  const books=stores.books as Delta[]
  return Object.fromEntries((stores.heads as {id:string,stamp:string}[]).map(h=>[h.id,books.find(x=>x.pack&&x.hash===books.find(b=>b.stamp===h.stamp)?.hash)?.pack?.datasetVersion]))
}
function dates(row:unknown){
  const {card}=row as {card:Record<string,unknown>}
  for(const k of ['dueAt','lastReviewAt'])card[k]=parseDates(k,card[k])
}
export class BackupIssue extends Error {}
export async function validateBackup(text:string,deck:Deck,repair=false){
  let section='định dạng, dung lượng hoặc mã kiểm tra'
  try{
    return await inspectBackup(text,deck,repair,value=>{section=value})
  }catch{
    throw new BackupIssue(section)
  }
}
export async function checkArchive(file:Blob,deck:Deck,rescue=false){
 const text=await readArchive(file,rescue)
 let section='mục lục hoặc băm hồ sơ lớn'
 try{return await inspectBackup(text,deck,false,value=>{section=value},true)}
 catch{throw new BackupIssue(section)}
}
async function inspectBackup(text:string,deck:Deck,repair:boolean,stage:(value:string)=>void,large=false){
  check(new Blob([text]).size<=(large?archiveLimit:backupLimit))
  const raw=json(text)
  if(large)check(raw?.version===3&&raw?.database===5||raw?.version===4&&raw?.database===6)
  const input=raw?.version===4?extended.parse(raw):raw?.version===3?compact.parse(raw):raw?.version===2?modern.parse(raw):header.parse(raw)
  if(input.version!==1){
    const {checksum,...payload}=input
    check(checksum===await digest(payload)&&same(input.counts,counts(input.stores))&&same(input.versions,versions(input.stores)))
  }
  stage('cấu trúc kho và dữ liệu phiên')
  const stores=input.stores
  check(same(Object.keys(stores).sort(),[...input.database===2?oldStores:input.database===3?priorStores:input.database===6?allStores:v5Stores].sort()))
  for(const name of allStores)stores[name]??=[]
  for(const c of stores.cardStates)dates(c)
  for(const e of stores.reviewEvents as {before:unknown,after:unknown,log?:Record<string,unknown>}[]){
    dates(e.before);dates(e.after)
    if(e.log)e.log.reviewTime=parseDates('reviewTime',e.log.reviewTime)
  }
  const {heads,books,reading,studySets,flips,...old}=stores
  const rows=full.parse(old)
  for(const table of Object.values(rows))distinct(table.map(x=>'id' in x?x.id:'deck' in x?x.deck:x.key))
  stage('phiên bản học liệu, ghi chú hoặc điểm dừng')
  if(input.database===4)stores.books=compress(z.array(stateSchema).parse(books))
  const extra={...additions.parse({heads,reading}),books:rebuild(stores.books,true)}
  distinct(extra.books.map(b=>b.stamp));distinct(extra.heads.map(h=>h.id));distinct(extra.reading.map(h=>h.id))
  const models=new Map<string,StudyModel>()
  const hashes=new Set<string>()
  const needed=new Set([...rows.runs.flatMap(r=>r.editions?Object.values(r.editions):[r.edition]),...extra.heads.map(h=>h.stamp)])
  const representatives=new Set<string>()
  for(const b of extra.books){
    const h=extra.heads.find(h=>h.id===b.id)
    check(b.id===b.pack.deckId&&h&&b.rev>0&&b.rev<=h.rev)
    if(b.previous)check(extra.books.some(x=>x.id===b.id&&x.stamp===b.previous&&x.rev<b.rev))
    if(!hashes.has(b.hash)){
      check(b.hash===await digest(b.pack))
      validatePack(b.pack);hashes.add(b.hash)
    }
    if(b.personal.length)validatePack({...b.pack,items:[...b.pack.items,...b.personal],sources:[...b.pack.sources,...b.personal.length?[personalSource]:[]]})
    distinct(b.edits.map(code));distinct(b.archived)
    check(b.archived.every(id=>b.personal.some(x=>x.id===id)))
    check(b.edits.every(e=>extra.books.some(x=>x.id===b.id&&[...x.pack.items,...x.personal].some(u=>u.id===e.item&&u.sense===e.sense))))
    // No copy of the complete question bank for a note-only revision.
    const key=canonical([b.hash,b.personal,b.archived,b.edits.filter(e=>['kana','vi'].includes(e.field)),
      rows.cardStates.filter(c=>c.id.startsWith(b.id+'/')).map(c=>b.confirmed[c.id.split('/')[5]])])
    if(needed.has(b.stamp)||!representatives.has(key))models.set(b.stamp,historicalModel(b))
    representatives.add(key)
  }
  for(const h of extra.heads){
    const b=models.get(h.stamp)?.book
    const revisions=extra.books.filter(x=>x.id===h.id).map(x=>x.rev)
    distinct(revisions.map(String))
    check(b?.id===h.id&&b.rev===h.rev&&h.rev===revisions.length)
  }
  const all=[...models.values()]
  stage('bộ học và phiên lật thẻ')
  const sets=z.array(setSchema).parse(studySets)
  validateSets(sets,z.array(flipSchema).parse(flips),all)
  for(const r of rows.runs)if(r.filter.collection&&!r.ended&&!r.cancelled)check(['stars','wrong',...sets.map(s=>s.id)].includes(r.filter.collection))
  for(const r of extra.reading){
    const group=all.filter(m=>m.deck.id===r.id)
    check(group.some(m=>validPlace(m,r.place)))
    const path=r.journey
    if(path){
      const saved=extra.books.find(b=>b.id===r.id&&b.stamp===path.stamp)
      distinct(path.ids)
      distinct(path.visited??[])
      check(path.visited?.every(k=>path.ids.includes(k))??true)
      check(saved&&path.index<=path.ids.length&&saved.pack.activities.some(a=>a.id===path.activity)&&path.ids.every(id=>[...saved.pack.items,...saved.personal].some(x=>x.id===id)))
    }
    distinct((r.drafts??[]).map(d=>canonical([d.activity,d.signature,d.applied])))
    for(const d of r.drafts??[]){
      const a=extra.books.find(b=>b.id===r.id&&b.stamp===d.stamp)?.pack.activities.find(a=>a.id===d.activity)
      check(a&&d.signature===missionSignature(a,d.applied))
    }
    distinct(r.seen);distinct(r.answered)
    for(const ids of [r.spoken??[],r.written??[]]){
      distinct(ids)
      check(ids.every(k=>r.answered.includes(k)&&group.some(m=>m.book.pack.activities.some(a=>a.id===k))))
    }
    check([...r.seen,...r.answered].every(id=>group.some(m=>m.places.has(id)||m.book.pack.activities.some(a=>a.id===id))))
  }
  stage('thẻ ôn và liên kết tới học liệu')
  const original=templates(deck,makeBank(deck)).result
  const accepted=new Set<string>()
  if(rows.cardStates.length)for(const m of all){
    if(!rows.cardStates.some(c=>m.cards.has(c.id)))continue
    for(const t of studyModel(m.book).cards.values())if(!t.blocked)accepted.add(t.id+'@'+t.version)
  }
  if(input.version!==1)for(const c of rows.cardStates){
    check([original,...all.map(m=>m.cards)].some(map=>{
      const t=map.get(c.id)
      return t&&(!t.blocked||accepted.has(c.id+'@'+c.version))&&t.semantic===c.semantic&&t.version===c.version&&[original,...all.map(m=>m.cards)].some(x=>x.get(c.id)?.places.some(p=>p.anchor===c.anchor))
    }))
  }
  stage('liên kết luyện lại chưa đủ bằng chứng để sửa')
  const repaired=repair?repairReferences(stores,models):0
  stage('phiên luyện, câu trả lời hoặc Sổ lỗi')
  validateFree(repaired?full.parse(old):rows,deck,models)
  stage('lịch ôn, hạn hoặc nhật ký chấm')
  await validateSchedule(rows)
  return {...input,repaired}
}
export async function checkedFile(text:string,deck:Deck){
  const input=await validateBackup(text,deck,true)
  if(!input.repaired)return {text,input}
  const payload=JSON.parse(text)
  payload.database=6;payload.version=4
  payload.stores=input.stores
  payload.counts=counts(input.stores)
  payload.versions=versions(input.stores)
  delete payload.checksum
  payload.checksum=await digest(payload)
  const corrected=JSON.stringify(payload)
  const checked=await validateBackup(corrected,deck)
  return {text:corrected,input:{...checked,repaired:input.repaired}}
}

async function oldDatabase(version:2|3|4){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const r=indexedDB.open('jpd316-study')
    r.onupgradeneeded=()=>r.transaction?.abort()
    r.onerror=()=>reject(Error('Không mở được hồ sơ cũ.'))
    r.onsuccess=()=>{
      const db=r.result
      if(db.version!==version){db.close();reject(Error('Cần hồ sơ v'+version+'.'));return}
      resolve(db)
    }
  })
}
export class OversizeBackup extends Error {
  readonly archive:Blob
  constructor(raw:string){
    super('Vượt dung lượng')
    this.archive=new Blob([raw],{type:'application/octet-stream'})
  }
}
export async function exportProgress(legacy?:2|3|4,compatible=false){
  if(!legacy)await waitPractice()
  const db=await (legacy?oldDatabase(legacy):openStudy())
  const names=legacy===2?oldStores:legacy===3?priorStores:legacy===4?v5Stores:allStores
  try{
    const options=loadOptions(),{dark,ruby,vi,auto}=options
    // The original v4 reader accepts auto but rejects unknown display fields.
    const display=legacy?{dark,vi,ruby}:compatible?{dark,vi,ruby,auto}:options
    const stores=await new Promise<Record<string,unknown[]>>((resolve,reject)=>{
      const tx=db.transaction(names)
      let rows:Record<string,unknown[]>
      readAll(tx,names,data=>{rows=data})
      tx.oncomplete=()=>resolve(rows)
      tx.onabort=()=>reject(tx.error)
    })
    if(legacy===4)stores.books=compress(stores.books as StudyModel['book'][])
    const prior=legacy===2||legacy===3
    const base={format:'jpd316-progress',version:prior?1:legacy?3:4,database:prior?db.version:legacy?5:6,exportedAt:Date.now(),display,stores}
    const payload={...base,versions:prior?{}:versions(stores),counts:counts(stores)}
    const text=JSON.stringify(prior?base:{...payload,checksum:await digest(payload)})
    if(new Blob([text]).size>backupLimit)throw new OversizeBackup(text)
    return text
  }finally{if(legacy)db.close()}
}
export async function restoreProgress(input:Awaited<ReturnType<typeof validateBackup>>){
  const db=await openStudy()
  return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(allStores,'readwrite')
    let changed=false,occupied=false
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>{
      try{if(changed)localStorage.removeItem(displayKey)}finally{
        reject(Error(occupied?'Chỉ phục hồi vào hồ sơ trống. Dữ liệu hiện có được giữ nguyên.':'Ghi thất bại. Đã hủy giao dịch.'))
      }
    }
    readAll(tx,allStores,current=>{
      try{
        occupied=Object.values(current).some(rows=>rows.length)||localStorage.getItem(displayKey)!==null
        if(occupied){tx.abort();return}
        for(const name of allStores)for(const row of input.stores[name])tx.objectStore(name).add(row)
        storeOptions(displayOptions(input.display));changed=true
      }catch{tx.abort()}
    })
  })
}
