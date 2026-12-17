import {z} from 'zod'
import {canonical,ensure,stateSchema,type Book,type Patch} from './pack.ts'

// parent is the preceding edit. previous points to the prior content edition.
const delta=stateSchema.partial({pack:true,archived:true,personal:true,edits:true,confirmed:true}).extend({
  parent:z.uuid().optional(),removed:z.array(z.string()).optional(),forgot:z.array(z.string()).optional(),order:z.array(z.string()).optional()
})
export type Delta=z.infer<typeof delta>
const key=(e:Patch)=>[e.item,e.sense,e.field].join('/')
const same=(a:unknown,b:unknown)=>a===b||canonical(a)===canonical(b)
export function difference(b:Book,old?:Book,known=false):Delta{
  const {pack,personal,edits,archived,confirmed,...d}=b
  const next:Delta={...d,parent:old?.stamp}
  if(!known)next.pack=pack
  if(!same(old?.archived,archived))next.archived=archived
  if(!same(old?.personal,personal))next.personal=personal
  const prior=new Map(old?.edits.map(e=>[key(e),e]))
  const removed=[...prior.keys()].filter(k=>!edits.some(e=>key(e)===k))
  const changed=edits.filter(e=>!same(e,prior.get(key(e))))
  if(removed.length)next.removed=removed
  if(changed.length)next.edits=changed
  if(changed.length||removed.length||!same(old?.edits.map(key)??[],edits.map(key)))next.order=edits.map(key)
  const forgot=Object.keys(old?.confirmed??{}).filter(k=>!(k in confirmed))
  const added=Object.entries(confirmed).filter(([k,v])=>old?.confirmed[k]!==v)
  if(added.length)next.confirmed=Object.fromEntries(added)
  if(forgot.length)next.forgot=forgot
  return next
}
export function compress(input:Book[]){
  const last=new Map<string,Book>(),used=new Map<string,Book['pack']>()
  return input.slice().sort((a,b)=>a.rev-b.rev).map(b=>{
    const base=used.get(b.hash),old=last.get(b.id)
    ensure(!base||same(base,b.pack),'nội dung lặp')
    ensure(b.rev===(old?.rev??0)+1,'thứ tự bản cũ')
    last.set(b.id,b);used.set(b.hash,b.pack)
    return difference(b,old,!!base)
  }).sort((a,b)=>a.stamp<b.stamp?-1:1)
}
export function rebuild(input:unknown[],verify=false){
  const last=new Map<string,Book>(),used=new Map<string,Book['pack']>()
  const rows=verify?z.array(delta).parse(input):input as Delta[]
  return rows.slice().sort((a,b)=>a.rev-b.rev).map(r=>{
    const {pack:base,confirmed:patch,personal,edits:changes,archived,removed,forgot,order,parent,...meta}=r
    const old=last.get(r.id)
    ensure(parent===old?.stamp&&r.rev===(old?.rev??0)+1,'chuỗi bản lưu')
    if(base){ensure(!used.has(r.hash),'bản nền trùng');used.set(r.hash,base)}
    const pack=used.get(r.hash)
    ensure(pack&&pack.deckId===r.id,'bản nền')
    const map=new Map(old?.edits.map(e=>[key(e),e]))
    for(const k of removed??[])ensure(map.delete(k),'gỡ chỉnh sửa')
    for(const e of changes??[])map.set(key(e),e)
    const edits=order?order.map(k=>map.get(k)!):[...map.values()]
    ensure(edits.length===map.size&&edits.every(Boolean),'thứ tự chỉnh sửa')
    const confirmed={...old?.confirmed,...patch}
    for(const k of forgot??[]){ensure(Object.hasOwn(confirmed,k),'xác nhận');delete confirmed[k]}
    const b:Book={...meta,pack,confirmed,edits,personal:personal??old?.personal??[],archived:archived??old?.archived??[]}
    last.set(b.id,b)
    return b
  })
}
