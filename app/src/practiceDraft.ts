import {z} from 'zod'
import type {Filter} from './drillPlan.ts'

// Keep only configuration, versioned references and a seed. A question list,
// a handoff's contents and search text must never enter sessionStorage.
const key=z.string().min(1).max(256)
const ref=z.object({id:key,stamp:key})
const target=z.object({id:key,stamp:key,entry:key.optional(),write:z.boolean().optional()})
export type PracticeTarget=z.infer<typeof target>
const point=z.object({
 deck:key,lesson:key,activity:key,sentence:key,anchor:key.optional(),item:key.optional(),
 tab:z.enum(['scene','word','grammar','kanji']),step:z.enum(['read','say','hint','sample']),
 offset:z.number(),scroll:z.number(),panelScroll:z.number()
})
const entry=z.object({
 from:point.optional(),single:z.boolean().optional(),handoff:key.optional(),
 backKey:key.optional(),backPath:z.string().regex(/^\/study\/[\w/-]+$/).optional(),
 journey:key.optional(),groupSize:z.number().int().nonnegative().optional(),topic:key.optional(),
 section:z.string().optional(),limited:z.boolean().optional()
})
const config=z.object({
 f:z.object({
  mode:z.enum(['guide','cards','write','match','exam']),
  direction:z.enum(['meaning','reverse','reading']),
  scope:z.enum(['all','current','weak','stars']),
  groups:z.array(z.enum(['word','grammar','kanji'])).max(3),
  skill:z.enum(['all','meaning','reading','writing','use','gap','part','toJa','toVi','parallel']),
  count:z.number().int().min(0).max(50),current:key.optional()
 }),
 sf:z.object({source:z.string().max(256),section:z.string().max(256),group:z.string().max(256)}),
 seed:z.number().int(),advanced:z.boolean()
})
export const drafts={
 target,
 single:config.extend({lesson:ref,entry,cleared:z.boolean(),restricted:z.boolean()}),
 mix:config.extend({selection:z.array(ref),expanded:z.boolean()})
}
export type DraftEntry=z.infer<typeof entry>
export function parseEntry(value:unknown){
 return entry.safeParse(value).data
}
export function sameSelection(ids:string[],selected:string[]){
 const set=new Set(selected)
 return ids.length>0&&new Set(ids).size===ids.length&&ids.length===set.size&&ids.length===selected.length&&ids.every(id=>set.has(id))
}
export function validRefs(refs:z.infer<typeof ref>[],versions:Map<string,string>){
 return refs.every(r=>versions.get(r.id)===r.stamp)&&new Set(refs.map(r=>r.id)).size===refs.length
}
export function practiceKey(deck:string,locationKey:string,returnKey?:string){
 return 'single:'+deck+':'+(returnKey||locationKey)
}
export function resolveTarget(recent:PracticeTarget|undefined,lessons:Map<string,string>,reading?:string){
 if(recent&&lessons.get(recent.id)===recent.stamp)return recent
 const id=reading&&lessons.has(reading)?reading:lessons.keys().next().value
 return id?{id,stamp:lessons.get(id)!} as PracticeTarget:undefined
}
export function displayedCount(f:Pick<Filter,'mode'|'count'>,actual:number){
 if(!actual)return -1
 return f.count===0&&f.mode!=='match'?0:actual
}

export function selectMode(f:Filter,mode:Filter['mode'],hasWords:boolean):Filter{
 if(f.mode===mode)return f
 return {...f,mode,skill:mode==='write'&&hasWords&&f.scope!=='weak'?'parallel':'all',count:5,direction:'meaning'}
}

const prefix='jpd316:practice:v1:'
const memory=new Map<string,string>()
export function hasDraft(name:string){
 try{return memory.has(prefix+name)||sessionStorage.getItem(prefix+name)!==null}
 catch{return memory.has(prefix+name)}
}
export function readDraft<T>(name:string,schema:z.ZodType<T>):T|undefined{
 const k=prefix+name
 try{
  const raw=memory.get(k)??sessionStorage.getItem(k)
  if(raw)return schema.safeParse(JSON.parse(raw)).data
 }catch{/* The tab may block storage or contain an incomplete record. */}
}
const entriesSchema=z.array(key.regex(/^single:[^:]+:.+$/)).max(40)
const pointers=z.array(z.object({deck:key,name:key})).max(40)
// A pointer outliving its draft means "expired", never "use an older draft".
export function latestPractice(deck:string){
 const index=readDraft('latest',pointers)
 const names=readDraft('entries',entriesSchema)
 if(!index&&hasDraft('latest')||!names&&hasDraft('entries'))return 'expired'
 const prefix=practiceKey(deck,'')
 const dest=index?.find(p=>p.deck===deck)?.name??names?.slice().reverse().find(n=>n.startsWith(prefix))
 return dest&&!dest.startsWith(prefix)?'expired':dest
}
export function restorePractice(deck:string,name:string,exact:boolean,source?:string){
 const own=readDraft(name,drafts.single)
 if(own)return {prior:own,source:name,missing:false}
 if(exact||hasDraft(name))return {missing:true}
 if(source===undefined)return {missing:false}
 if(!key.safeParse(source).success)return {missing:true}
 const prior=source.startsWith(practiceKey(deck,''))?readDraft(source,drafts.single):undefined
 return {prior,source,missing:!prior}
}
export function writeDraft<T>(name:string,schema:z.ZodType<T>,value:unknown){
 const parsed=schema.safeParse(value)
 if(!parsed.success)return
 const k=prefix+name,raw=JSON.stringify(parsed.data)
 const single=name.startsWith('single:')
 if(memory.get(k)===raw&&(!single||readDraft('entries',entriesSchema)?.at(-1)===name))return
 memory.set(k,raw)
 try{sessionStorage.setItem(k,raw)}catch{/* Use the in-memory copy for this tab. */}
 // Limit the number of past entries retained even after reloads.
 if(single){
  const singleDraft=drafts.single.safeParse(parsed.data)
  if(!singleDraft.success)return
  const deck=singleDraft.data.lesson.id
  const other=(readDraft('latest',pointers)??[]).filter(x=>x.deck!==deck)
  writeDraft('latest',pointers,[...other.slice(-39),{deck,name}])
  const entries=[...(readDraft('entries',entriesSchema)??[]).filter(v=>v!==name),name]
  for(const stale of entries.slice(0,-40)){
   memory.delete(prefix+stale)
   try{sessionStorage.removeItem(prefix+stale)}catch{/* Storage unavailable. */}
  }
  writeDraft('entries',entriesSchema,entries.slice(-40))
 }
}
