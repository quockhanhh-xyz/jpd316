import type {Bank,Question} from './demo/drills.ts'
import type {Book,Unit} from './pack.ts'
import {links} from './choiceLinks.ts'
import {vietnamese} from './writing.ts'
import {normalize} from './grade.ts'

type Option=Question['options'][number]
type Source={add:Bank,omit:Bank,readings:Map<string,string>}
const sources=new WeakMap<Question,Source>()
const cache=new WeakMap<Question,Question|null>()
export const choice=(q:Question)=>q.form==='choice'&&q.rule==='choice'&&q.skill!=='story'
export const officialChoice=(q:Question)=>choice(q)&&/^jp-l(?:0[1-9]|1\d|20)$/.test(q.deckId)
export const optionKey=(text:string)=>normalize(text,true).toLowerCase().replace(/[\p{P}\p{S}\s]+/gu,'')
const meanings=(ja:string,vi:string)=>{
  const accepted=vietnamese(ja,vi)
  if(ja==='新た'&&vi==='mới')accepted.push('mới mẻ')
  return accepted.map(optionKey).filter(Boolean)
}

// Resolve links once per edition, before scope or direction filtering. A personal
// edit or archive can remove an eligible source but must never shift the indices.
export function indexChoices(book:Book,units:Unit[],bank:Bank,fingerprint:(s:string)=>string){
  const {pack}=book
  const table=links[pack.deckId]
  if(!table||table.version!==pack.datasetVersion)return
  const raw=pack.items.flatMap(x=>x.targets.filter(t=>t.checked&&t.distractors.length).map(t=>
    [x.id,x.kana,t.id,t.prompt,t.task,t.answers,t.distractors.map(d=>d.text)] as const))
  if(raw.length!==table.add.length||fingerprint(JSON.stringify(raw))!==table.key)return
  const byId=new Map(bank.filter(q=>choice(q)&&q.approved).map(q=>[q.id,q]))
  const readings=new Map(units.map(x=>[x.id,x.kana]))
  const rows=raw.map(([item,kana,id,prompt,,answers])=>{
    const q=byId.get(id)
    return q&&q.itemId===item&&q.prompt===prompt&&q.answers[0]===answers[0]&&readings.get(item)===kana?q:undefined
  })
  rows.forEach((q,i)=>{
    if(!q)return
    const added=table.add[i]
    const resolve=(ids:number[])=>ids.flatMap(j=>rows[j]??[])
    const omit=table.omit.filter(([target])=>target===i).map(([,source])=>source)
    const excluded=resolve(omit)
    if(omit.length===excluded.length)sources.set(q,{readings,omit:excluded,add:resolve(Array.isArray(added)?added:[added])})
  })
}

// Scoped IDs and reverse questions keep their own lesson's source index.
export function linkChoice(q:Question,other:Question){
  const source=sources.get(q)
  if(source)sources.set(other,source)
  return other
}

// v1 is a presentation only. Neither the authored choices, reverse eligibility,
// semantic signature nor the scheduled card is changed.
export function fourChoices(q:Question,source:Source):Question|undefined{
  if(!choice(q)||!q.approved||q.answers.length!==1)return
  const back=q.direction==='vi-ja'
  const target=q.options.find(o=>o.text===q.answers[0])
  if(!target)return
  const options:Option[]=[],ids=new Set<string>(),seen=new Set<string>()
  function accept(o:Option){
    if(options.length===4||!o.id||!o.why.trim()||ids.has(o.id))return
    const text=optionKey(o.text)
    if(!text)return
    const reading=back?optionKey(source.readings.get(o.id)??''):''
    const keys=back?[text,reading].filter(Boolean):q.group==='grammar'?[text]:meanings(o===target?q.prompt:'',o.text)
    if(!keys.length||keys.some(k=>seen.has(k)))return
    ids.add(o.id)
    for(const k of keys)seen.add(k)
    options.push(o)
  }
  accept(target)
  if(!options.length)return
  for(const o of q.options){
    if(o===target||source.omit.some(other=>back?o.id===other.itemId:o.text===other.answers[0]))continue
    accept(o)
  }
  for(const other of source.add){
    if(!other.approved||other.deckId!==q.deckId||other.group!==q.group||other.skill!==q.skill||
       other.itemId===q.itemId||other.answers.length!==1||!choice(other))continue
    const vi=other.answers[0],ja=other.prompt
    if(back&&meanings(ja,vi).some(k=>meanings(q.answers[0],q.prompt).includes(k)))continue
    accept({id:other.itemId,text:back?ja:vi,why:q.group==='grammar'?'Đây là chức năng của '+ja+'.':ja+' nghĩa là “'+vi+'”.'})
  }
  return options.length===4?{...q,options,presentation:'abcd-v1'}:undefined
}

export function practiceChoice(q:Question):Question|undefined{
  if(!officialChoice(q))return q
  if(cache.has(q))return cache.get(q)??undefined
  const source=sources.get(q)
  const result=source&&fourChoices(q,source)
  cache.set(q,result??null)
  if(result){
    linkChoice(q,result)
    cache.set(result,result)
  }
  return result
}
