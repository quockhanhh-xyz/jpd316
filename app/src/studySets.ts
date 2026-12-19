import {z} from 'zod'
import {openStudy} from './storage.ts'
import type {StudyModel,Unit} from './pack.ts'
import type {Run} from './drillSession.ts'
import type {SessionSrs} from './reviewPlan.ts'

export const category=(x:Pick<Unit,'kind'>)=>x.kind==='lookup'?'word':x.kind==='read'?'kanji':x.kind
export const member=(m:StudyModel,x:Unit)=>({key:m.deck.id+'/'+x.id,sense:x.sense})
const ref=z.strictObject({key:z.string().min(1).max(500),sense:z.string().min(1).max(500)})
const members=z.array(ref).max(20000).refine(xs=>new Set(xs.map(x=>x.key)).size===xs.length)
const common={id:z.uuid(),rev:z.number().int().nonnegative(),updated:z.number().int().positive(),members}
export const setSchema=z.strictObject({...common,name:z.string().min(1).max(60).refine(n=>n===n.trim())})
export const flipSchema=z.strictObject({...common,scope:z.string().max(500),index:z.number().int().nonnegative(),back:z.boolean(),reverse:z.boolean()}).refine(x=>x.index<x.members.length)
export type StudySet=z.infer<typeof setSchema>
export type Flip=z.infer<typeof flipSchema>
export type Member=z.infer<typeof ref>
export const folded=(s:string)=>s.trim().normalize('NFC').toLocaleLowerCase('vi-VN')
export function validateSets(sets:StudySet[],flips:Flip[],books:StudyModel[]){
 const names=new Set(['đã gắn sao','cần luyện lại'])
 const ids=new Set<string>(),scopes=new Set<string>()
 const valid=new Set(books.flatMap(m=>m.units.map(x=>m.deck.id+'/'+x.id+'/'+x.sense)))
 const allowed=new Set(['stars','wrong',...books.flatMap(m=>['word','grammar','kanji','all'].map(t=>m.deck.id+':'+t))])
 for(const s of sets){
  const name=folded(s.name)
  if(names.has(name))throw Error('Tên bộ đã có.')
  names.add(name);allowed.add(s.id)
 }
 for(const s of [...sets,...flips]){
  if(ids.has(s.id)||s.members.some(m=>!valid.has(m.key+'/'+m.sense)))throw Error('Mục trong bộ không hợp lệ.')
  ids.add(s.id)
 }
 for(const f of flips){
  if(!allowed.has(f.scope)||scopes.has(f.scope))throw Error('Phiên lật thẻ không hợp lệ.')
  scopes.add(f.scope)
 }
}
export function runScope(r:Run){
 const f=r.filter
 const decks=r.editions?[...f.decks??Object.keys(r.editions)].sort().join(','):r.questions[0].deckId
 return JSON.stringify([f.quiz?'quiz':f.mode,f.collection??[r.editions?'mix':'single',decks,f.scope==='errors'||r.parent?'errors':f.scope==='stars'?'stars':'lesson']])
}
export const activeRun=(r:Run)=>!r.cancelled&&r.stage!=='done'&&r.questions.some(q=>q.skill!=='story')
export type Pending={kind:'runs'|'reviewSessions'|'flips',id:string,rev:number}
export function cancelRow(tx:IDBTransaction,key:Pending,fail:(message:string)=>void){
 const store=tx.objectStore(key.kind),req=store.get(key.id)
 req.onsuccess=()=>{
  const val=req.result
  if(!val||val.rev!==key.rev||val.ended||val.cancelled)return fail('Phiên đã thay đổi. Kiểm tra lại danh sách.')
  if(key.kind==='flips'){store.delete(key.id);return}
  if(key.kind==='runs'){
   const r:Run=val
   if(!r.attempts.length){store.delete(r.id);return}
   store.put({...r,rev:r.rev+1,cancelled:true,flags:[],drafts:{},flipped:[],selected:undefined,miss:undefined})
  }else{
   const s:SessionSrs=val
   store.put({id:s.id,updated:Date.now(),rev:s.rev+1,ended:true,cancelled:true,back:false,skipped:[]})
  }
 }
}
export type SetAction={type:'set',set:StudySet,remove?:boolean}|{type:'flip',flip:Flip,remove?:boolean,replace?:Flip}|{type:'cancel',rows:Pending[]}
export async function setsWrite(a:SetAction,stamps:Record<string,string>={}){
 const db=await openStudy()
 return new Promise<void>((ok,no)=>{
  const tx=db.transaction(['studySets','flips','runs','reviewSessions','heads'],'readwrite')
  let issue=''
  const fail=(message:string)=>{if(!issue){issue=message;tx.abort()}}
  tx.oncomplete=()=>ok()
  tx.onabort=()=>no(Error(issue||'Chưa lưu được. Kiểm tra dung lượng rồi thử lại.'))
  for(const [id,stamp] of Object.entries(stamps)){
   const check=tx.objectStore('heads').get(id)
   check.onsuccess=()=>{if(check.result?.stamp!==stamp)fail('Bài học đã thay đổi. Hãy mở lại bài.')}
  }
  if(a.type==='cancel'){for(const row of a.rows)cancelRow(tx,row,fail);return}
  const sets=tx.objectStore('studySets'),flips=tx.objectStore('flips')
  const read=sets.getAll(),snap=flips.getAll(),runs=tx.objectStore('runs').getAll()
  runs.onsuccess=()=>{
   const ss:StudySet[]=read.result,ff:Flip[]=snap.result
   const row=a.type==='set'?a.set:a.flip
   const table=a.type==='set'?sets:flips
   const old=(a.type==='set'?ss:ff).find(x=>x.id===row.id)
   if((old?.rev??-1)+1!==row.rev||(!old&&a.remove))return fail('Dữ liệu đã thay đổi ở tab khác. Hãy thử lại.')
   if(a.type==='set'){
    const n=folded(a.set.name)
    if(!setSchema.safeParse(a.set).success||['đã gắn sao','cần luyện lại'].includes(n)||ss.some(s=>s.id!==row.id&&folded(s.name)===n))return fail('Tên đã có hoặc không hợp lệ. Nhập tên khác.')
    if(a.remove&&(ff.some(f=>f.scope===row.id)||runs.result.some((r:Run)=>activeRun(r)&&r.filter.collection===row.id)))return fail('Bộ còn phiên dở. Hoàn tất hoặc hủy phiên trước khi xóa.')
   }else{
    if(!flipSchema.safeParse(a.flip).success||z.uuid().safeParse(a.flip.scope).success&&!ss.some(s=>s.id===a.flip.scope))return fail('Không tìm thấy bộ học. Kiểm tra lại danh sách.')
    const other=ff.find(f=>f.scope===a.flip.scope&&f.id!==row.id)
    if(other?.id!==a.replace?.id||other?.rev!==a.replace?.rev)return fail('Phiên đã thay đổi. Hãy mở lại danh sách.')
    if(other)flips.delete(other.id)
   }
   if(a.remove)table.delete(row.id)
   else table.put(row)
  }
 })
}
