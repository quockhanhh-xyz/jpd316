import type {StudyModel,Unit} from './pack.ts'
import {rules} from './learningRules.ts'

export const lanes={
 word:['Từ chính','Mở rộng'],
 grammar:['Mẫu chính','Mẫu bổ sung'],
 kanji:['Chữ chính','Đọc thêm']
} as const
export type Tab=keyof typeof lanes
type Concept={key:string,main:Unit,members:Unit[],tab:Tab,extra:boolean}
const cache=new WeakMap<StudyModel,ReturnType<typeof build>>()

// Membership is pinned to the original edition. Notes stay with each
// record. An edited meaning, reading or context gets its own visible row.
function build(m:StudyModel){
 const rule=rules[m.deck.id]
 const verified=rule?.hash===m.book.hash&&m.book.pack.deckId===m.deck.id
 const supplemental=new Set(verified?rule.supplement:[])
 const byId=new Map(m.units.map(x=>[x.id,x]))
 const edited=new Set(m.book.edits.filter(e=>e.field!=='note'&&byId.get(e.item)?.sense===e.sense).map(e=>e.item))
 const byUnit=new Map<string,Concept>()
 const approved=new Set(m.bank.filter(q=>q.approved&&q.group!=='story').map(q=>q.itemId))
 const originals=new Map(m.book.pack.items.map(u=>[u.id,u]))
 const add=(members:Unit[],key:string)=>{
  const main=members[0]
  if(!main)return
  const tab=main.kind==='read'?'kanji':main.kind==='lookup'?(supplemental.has(main.id)?'grammar':'word'):main.kind
  const concept={key:m.deck.id+'/'+key,main,members,tab,extra:main.kind==='lookup'||main.kind==='read'}
  for(const x of members)byUnit.set(x.id,concept)
 }
 if(verified)for(const ids of rule.groups){
  if(originals.get(ids[0])?.kind==='grammar')for(const id of ids)supplemental.add(id)
  const members=ids.flatMap(id=>!edited.has(id)&&originals.has(id)?byId.get(id)??[]:[])
  if(members.length)add(members,edited.has(ids[0])?members[0].id:ids[0])
 }
 for(const x of m.units)if(!byUnit.has(x.id))add([x],x.id)
 const concept=(x:Unit)=>byUnit.get(x.id)!
 const location=(x:Unit)=>x.kind==='read'?{tab:'kanji' as const,extra:true}:concept(x)
 const parts=new Map<string,Unit[]>()
 for(const x of m.units){
  const {tab,extra}=location(x)
  const key=tab+Number(extra)
  if(!parts.has(key))parts.set(key,[])
  parts.get(key)!.push(x)
 }
 // A lookup can precede its numbered grammar pattern in the source.
 const order=new Map(m.units.map((x,i)=>[x.id,i]))
 for(const list of parts.values())if(list[0]?.kind!=='read')list.sort((a,b)=>order.get(concept(a).main.id)!-order.get(concept(b).main.id)!)
 const missingWorkbook=verified&&!m.book.pack.items.some(u=>u.refs.some(r=>r.source==='w'))
 return {concept,location,approved,byId,missingWorkbook,units:(tab:Tab,extra=false)=>parts.get(tab+Number(extra))??[]}
}
export function catalogFor(m:StudyModel){
 let result=cache.get(m)
 if(!result){result=build(m);cache.set(m,result)}
 return result
}

// Only matching members may contribute a card or an exercise.
export function project(m:StudyModel,units:Unit[],stars:readonly string[]=[]){
 const {concept,approved}=catalogFor(m)
 const matches=new Map<Concept,Unit[]>()
 for(const x of units){
  const c=concept(x)
  if(!matches.has(c))matches.set(c,[])
  matches.get(c)!.push(x)
 }
 return Array.from(matches,([c,matched])=>{
  const unit=c.members.find(x=>matched.includes(x))!
  return {...c,unit,matched,eligible:matched.filter(x=>approved.has(x.id)),starred:c.members.some(x=>stars.includes(m.deck.id+'/'+x.id))}
 })
}

type Entry={m:StudyModel,x:Unit}
export function groupEntries(entries:Entry[]){
 const grouped=new Map<Concept,{m:StudyModel,concept:Concept,matched:Unit[]}>()
 for(const {m,x} of entries){
  const concept=catalogFor(m).concept(x)
  if(!grouped.has(concept))grouped.set(concept,{m,concept,matched:[]})
  grouped.get(concept)!.matched.push(x)
 }
 return Array.from(grouped.values(),({m,concept,matched})=>({m,x:concept.members.find(x=>matched.includes(x))!,matched}))
}
export function flashcards(entries:Entry[]){
 return groupEntries(entries.filter(({x})=>x.ja.trim()&&x.vi.trim()))
}
export function role(m:StudyModel,x:Unit){
 const {tab,extra}=catalogFor(m).location(x)
 return lanes[tab][Number(extra)]
}
export function sourceName(x:Unit){
 const r=x.refs[0]
 return r?[r.label,r.group?'Nhóm '+r.group:'',r.order?'Mục '+r.order:''].filter(Boolean).join(' · '):'Cá nhân'
}
