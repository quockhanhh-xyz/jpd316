import {z} from 'zod'
import type {Book,Unit} from './pack.ts'
import {hanName} from './learningText.ts'
import {hanIdentity,hanPositions} from './hanVietScan.ts'
import {hanVietData} from './hanVietData.ts'

type Source={book:Book,units:readonly Unit[]}
type Options={stamp?:string,models?:readonly Source[]}
export type HanTarget={deckId:string,itemId:string,sense:string,stamp:string}
export type HanPart={
  glyph:string,start:number,end:number,index:number,repeatOf?:number,
  sound:string,meaning:string,on:string,kun:string,radical:string,strokes:number,target?:HanTarget
}
export type HanReading={text:string,parts:HanPart[]}
type Fingerprint=(text:string)=>string
const ja=z.string().regex(/^[ぁ-ゖァ-ヺー〜、]*$/u)
const card=z.tuple([
  z.string().regex(/^\p{Unified_Ideograph}$/u),
  z.string().regex(/^[A-ZÀ-ÖØ-ÞĂĐĨŨƠƯẠ-Ỹ]+$/u).refine(s=>s===s.toUpperCase()&&s===s.normalize('NFC')),
  z.string().regex(/^[\p{Script=Latin} ]+$/u),ja,ja,z.int().min(1).max(214),z.int().min(1).max(64)
])
const lesson=z.tuple([z.string().regex(/^jp-l\d\d$/),z.string().regex(/^[a-f0-9]{64}$/),
  z.string(),z.string(),z.string().regex(/^[0-9a-z.|]+$/)])
const schema=z.strictObject({schema:z.literal(1),cards:z.array(card).nonempty(),lessons:z.array(lesson).nonempty()})
type Entry=z.infer<typeof lesson>
type Index={book:Book,raw:Map<string,{unit:Unit,code:string}>,active:Map<string,Unit>,kanji:Map<string,Unit[]>}

function indexFor({book,units}:Source,entry:Entry,fingerprint:Fingerprint):Index|undefined{
  const codes=entry[4].split('|')
  if(codes.length!==book.pack.items.length||fingerprint(hanIdentity(book.pack))!==entry[3])return
  const raw=new Map(book.pack.items.map((unit,i)=>[unit.id,{unit,code:codes[i]}]))
  const active=new Map(units.map(u=>[u.id,u]))
  const kanji=new Map<string,Unit[]>()
  for(const u of units)if(u.kind==='kanji')kanji.set(u.ja,[...kanji.get(u.ja)??[],u])
  return {book,raw,active,kanji}
}

function targetIn(index:Index,key:string,sound:string,links:readonly string[]):HanTarget|undefined{
  const available=index.kanji.get(key)?.filter(k=>{
    const source=index.raw.get(k.id)?.unit
    return source?.kind==='kanji'&&source.ja===key&&k.ja===key&&source.sense===k.sense&&source.han===k.han&&
      source.vi===k.vi&&hanName(k.han).split('/').some(s=>{
        const name=s.trim().normalize('NFC').toUpperCase()
        return name===sound||(name==='KÍ'&&sound==='KÝ')||(name==='KĨ'&&sound==='KỸ')||(name==='KÌ'&&sound==='KỲ')
      })
  })
  const k=available?.find(k=>links.includes(k.id))??available?.[0]
  if(k)return {deckId:index.book.id,itemId:k.id,sense:k.sense,stamp:index.book.stamp}
}

// A reader belongs to one immutable model, never to the most recently opened
// lesson. Index lazily so importing, grading and restoring do not pay for a scan.
export function createHanViet(raw:unknown){
  let table:z.infer<typeof schema>|null|undefined
  const editions=new Map<string,Entry>()
  const cache=new WeakMap<readonly Unit[],Index|null>()
  function index(source:Source,fingerprint:Fingerprint){
    if(table===undefined){
      const parsed=schema.safeParse(raw)
      table=parsed.success?parsed.data:null
      if(table)for(const entry of table.lessons){
        if(editions.has(entry[0])){table=null;break}
        editions.set(entry[0],entry)
      }
    }
    const {book,units}=source
    const entry=editions.get(book.id)
    if(!table||!entry||book.pack.deckId!==book.id||book.hash!==entry[1]||book.pack.datasetVersion!==entry[2])return
    if(!cache.has(units))cache.set(units,indexFor(source,entry,fingerprint)??null)
    const result=cache.get(units)
    return result?.book===book?result:undefined
  }
  return (book:Book,units:readonly Unit[],fingerprint:Fingerprint)=>{
    const source={book,units}
    return (unit:Unit,options:Options={}):HanReading|undefined=>{
      if(!unit||(unit.kind!=='word'&&unit.kind!=='lookup')||
        (options.stamp!==undefined&&options.stamp!==book.stamp))return
      const local=index(source,fingerprint)
      const row=local?.raw.get(unit.id)
      if(!local||!table||!row?.code||local.active.get(unit.id)!==unit)return
      const base=row.unit
      if(base.kind!==unit.kind||base.sense!==unit.sense||base.ja!==unit.ja||
        base.kana!==unit.kana||base.vi!==unit.vi)return
      const positions=hanPositions(unit.ja),ids=row.code.split('.')
      if(!positions?.length||positions.length!==ids.length)return
      const parts:HanPart[]=[]
      for(const [i,{key,...position}] of positions.entries()){
        const data=table.cards[parseInt(ids[i],36)]
        if(!data||data[0]!==key)return
        const [,sound,meaning,on,kun,number,strokes]=data
        if(position.repeatOf!==undefined&&ids[position.repeatOf]!==ids[i])return
        const radical=number+' · '+String.fromCodePoint(0x2eff+number).normalize('NFKC')
        let target=targetIn(local,key,sound,base.links)
        if(!target&&options.models)for(const other of options.models){
          if(other.book.id===book.id)continue
          const idx=index(other,fingerprint)
          if(idx)target=targetIn(idx,key,sound,[])
          if(target)break
        }
        parts.push({...position,sound,meaning,on,kun,radical,strokes,target})
      }
      return {text:parts.map(p=>p.sound).join(' '),parts}
    }
  }
}
export const bindHanViet=createHanViet(hanVietData)
