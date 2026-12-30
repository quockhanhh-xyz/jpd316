import {catalogFor,project} from './learningCatalog.ts'
import {hanName} from './learningText.ts'
import {fold} from './model.ts'
import type {Book,StudyModel,Unit} from './pack.ts'
import type {Collection} from './included.ts'

export const SEARCH_PAGE_SIZE=20

export const kindLabels:Record<string,string>={
  word:'Từ vựng',
  grammar:'Ngữ pháp',
  kanji:'Kanji',
  read:'Đọc thêm',
  lookup:'Chỉ tra'
}

export const kindOrder=['word','grammar','kanji','read','lookup'] as const

export function normalizeQuery(raw:string):string{
  return fold(raw).normalize('NFC').replace(/\s+/g,' ')
}

export type BookOriginKind='bundled'|'bundled-edited'|'bundled-outdated'|'custom-newer'|'personal'|'neutral'

export type BookOrigin={
  kind:BookOriginKind
  label:string
}

export function classifyBookOrigin(book:Book,library?:Collection,hasCourseManifest?:boolean):BookOrigin{
  const entry=library?.lessons.find(l=>l.id===book.id)
  const hasLocalMods=book.edits.length>0||book.personal.length>0||book.archived.length>0
  if(!entry){
    if(library||hasCourseManifest===false)return {kind:'personal',label:'Gói cá nhân'}
    return {kind:'neutral',label:'Học liệu đã lưu'}
  }
  if(book.hash===entry.hash){
    return hasLocalMods
      ?{kind:'bundled-edited',label:'Bộ có sẵn · Đã sửa'}
      :{kind:'bundled',label:'Bộ có sẵn'}
  }
  const cmp=book.pack.datasetVersion.localeCompare(entry.version,'en',{numeric:true})
  if(cmp<0){
    return {kind:'bundled-outdated',label:hasLocalMods?'Bộ có sẵn (bản cũ · Đã sửa)':'Bộ có sẵn (bản cũ)'}
  }
  if(cmp>0){
    return {kind:'custom-newer',label:'Gói cá nhân mới hơn'}
  }
  return {kind:'neutral',label:hasLocalMods?'Đã chỉnh sửa':'Khác bản đi kèm'}
}

export type MatchReasonKind='direct'|'compound'|'han'|'hanViet'|'on'|'kun'|'form'|'filter'

export type MatchedCompound={
  text:string
  read:string
  meaning:string
  matchedBy:'text'|'read'|'meaning'
}

export type MatchReason={
  kind:MatchReasonKind
  exact?:boolean
  compound?:MatchedCompound
  extraCompounds?:number
  matchedText?:string
}

export type LibrarySearchHit={
  key:string
  deckId:string
  lessonLabel:string
  deckTitle:string
  model:StudyModel
  unit:Unit
  lookupOnly:boolean
  reason:MatchReason
}

export type LibrarySearchResult={
  normalized:string
  active:boolean
  total:number
  lessonCount:number
  hits:LibrarySearchHit[]
}

function rankCompound(c:Unit['compounds'][number],key:string):{score:number,matchedBy:'text'|'read'|'meaning'}|undefined{
  const t=normalizeQuery(c.text),r=normalizeQuery(c.read),m=normalizeQuery(c.meaning)
  if(t===key)return {score:100,matchedBy:'text'}
  if(r===key)return {score:95,matchedBy:'read'}
  if(m===key)return {score:90,matchedBy:'meaning'}
  if(t.startsWith(key))return {score:80,matchedBy:'text'}
  if(r.startsWith(key))return {score:75,matchedBy:'read'}
  if(m.startsWith(key))return {score:70,matchedBy:'meaning'}
  if(t.includes(key))return {score:60,matchedBy:'text'}
  if(r.includes(key))return {score:55,matchedBy:'read'}
  if(m.includes(key))return {score:50,matchedBy:'meaning'}
  return undefined
}

// Keep searchable readings separate from both the learner's display settings and answer matching.
const forms=new WeakMap<Unit,{ja:string,kana:string,vi:string}>()
function searchable(u:Unit){
 let value=forms.get(u)
 if(!value){
  value={ja:normalizeQuery(u.ja),kana:normalizeQuery(u.kana||''),vi:normalizeQuery(u.vi||'')}
  forms.set(u,value)
 }
 return value
}
// Match whole patterns only. Never strip long vowels or voicing.
function pattern(text:string){
 return text.replace(/〜|~|\.{3}|_{2,}/gu,'')
}
const soundKeys=new WeakMap<StudyModel,WeakMap<Unit,string>>()
function soundKey(m:StudyModel,u:Unit){
  let keys=soundKeys.get(m)
  if(!keys){keys=new WeakMap();soundKeys.set(m,keys)}
  const saved=keys.get(u)
  if(saved!==undefined)return saved
  const value=normalizeQuery(m.hanViet(u)?.text??'')
  keys.set(u,value)
  return value
}
export function matchUnitWithReason(u:Unit,normalizedKey:string,m?:StudyModel):MatchReason|undefined{
  if(!normalizedKey)return {kind:'filter'}
  const {ja,kana,vi}=searchable(u)
  const direct=ja.includes(normalizedKey)||kana.includes(normalizedKey)||vi.includes(normalizedKey)

  if(ja===normalizedKey||kana===normalizedKey||vi===normalizedKey)return {kind:'direct',exact:true}
  if(m&&catalogFor(m).location(u).tab==='grammar'&&pattern(normalizedKey).length>=2&&
   ja.split('/').some(form=>pattern(form)===pattern(normalizedKey)))return {kind:'form',matchedText:u.ja}
  const hv=m&&(u.kind==='word'||u.kind==='lookup')&&/^[a-z ]+$/.test(normalizedKey)?soundKey(m,u):''
  if(hv===normalizedKey)return {kind:'hanViet',exact:true}
  const han=normalizeQuery(hanName(u.han))
  const on=u.on?normalizeQuery(u.on):''
  const kun=u.kun?normalizeQuery(u.kun):''

  const matchedCompounds=u.compounds
    .map(c=>({c,rank:rankCompound(c,normalizedKey)}))
    .filter((x):x is {c:Unit['compounds'][number],rank:{score:number,matchedBy:'text'|'read'|'meaning'}}=>!!x.rank)
    .sort((a,b)=>b.rank.score-a.rank.score)

  // Prioritize direct headword/kana/meaning hit when headword itself matches,
  // unless an exact compound match is strictly stronger on a Kanji unit (e.g. searching 米国 won't hit 米 directly anyway).
  if(direct)return {kind:'direct'}

  if(matchedCompounds.length>0){
    const top=matchedCompounds[0]
    return {
      kind:'compound',
      compound:{text:top.c.text,read:top.c.read,meaning:top.c.meaning,matchedBy:top.rank.matchedBy},
      extraCompounds:matchedCompounds.length-1
    }
  }

  if(hv.includes(normalizedKey))return {kind:'hanViet'}
  if(han.includes(normalizedKey))return {kind:'han',matchedText:hanName(u.han)}
  if(on.includes(normalizedKey))return {kind:'on',matchedText:u.on}
  if(kun.includes(normalizedKey))return {kind:'kun',matchedText:u.kun}

  const formHit=u.refs.find(r=>r.form&&normalizeQuery(r.form).includes(normalizedKey))
  if(formHit)return {kind:'form',matchedText:formHit.form}

  return undefined
}

export function availableKinds(models:StudyModel[],deckId=''):{value:string,label:string}[]{
  const found=new Set<string>()
  for(const m of models){
    if(deckId&&m.deck.id!==deckId)continue
    for(const u of m.units)found.add(u.kind)
  }
  const ordered=kindOrder.filter(k=>found.has(k))
  const extra=[...found].filter(k=>!ordered.includes(k as typeof kindOrder[number]))
  return [...ordered,...extra].map(k=>({value:k,label:kindLabels[k]??k}))
}

export function shortLessonLabel(m:StudyModel,library?:Collection):string{
  const entry=library?.lessons.find(l=>l.id===m.deck.id)
  if(entry)return `Bài ${entry.number}`
  const match=m.book.pack.lesson.match(/\d+/)
  return match?`Bài ${Number(match[0])}`:m.book.pack.title
}

export function searchLibrary(
  models:StudyModel[],
  library:Collection|undefined,
  opts:{query:string,deckId?:string,kind?:string,tab?:string}
):LibrarySearchResult{
  const normalized=normalizeQuery(opts.query)
  const deckId=opts.deckId??''
  const kind=opts.kind??''
  const active=normalized.length>0||kind.length>0
  if(!active){
    return {normalized,active:false,total:0,lessonCount:0,hits:[]}
  }
  const seen=new Set<string>()
  const hits:LibrarySearchHit[]=[]
  const lessons=new Set<string>()
  for(const m of models){
    if(deckId&&m.deck.id!==deckId)continue
    const lessonLabel=shortLessonLabel(m,library)
    const sortedUnits=m.units.slice().sort((a,b)=>a.order-b.order)
    const reasons=new Map<Unit,MatchReason>()
    const catalog=catalogFor(m)
    for(const u of sortedUnits){
      if(kind&&u.kind!==kind||opts.tab&&catalog.location(u).tab!==opts.tab)continue
      const reason=matchUnitWithReason(u,normalized,m)
      if(reason)reasons.set(u,reason)
    }
    for(const row of project(m,[...reasons.keys()])){
      const u=kind||opts.tab&&catalog.location(row.main).tab!==opts.tab?row.unit:row.main
      const key=m.deck.id+'/'+u.id
      if(seen.has(key))continue
      const reason=reasons.get(u)??reasons.get(row.unit)!
      seen.add(key)
      lessons.add(m.deck.id)
      hits.push({
        key,
        deckId:m.deck.id,
        lessonLabel,
        deckTitle:m.book.pack.title,
        model:m,
        unit:u,
        lookupOnly:u.targets.length===0,
        reason
      })
    }
  }
  hits.sort((a,b)=>Number(!!b.reason.exact)-Number(!!a.reason.exact))
  return {normalized,active:true,total:hits.length,lessonCount:lessons.size,hits}
}

export function formatSearchHitDisplay(
  hit:LibrarySearchHit,
  options:{vi:boolean,ruby:boolean,hanViet?:boolean,hanVietInList?:boolean}
):{
  primaryJa:string
  sound?:string
  reading?:string
  meaning?:string
  subline:string
  badge:string
}{
  const {unit:u,reason,lessonLabel,lookupOnly}=hit
  const kLabel=kindLabels[u.kind]??u.kind
  if(reason.kind==='compound'&&reason.compound){
    const c=reason.compound
    const extras=reason.extraCompounds?` · +${reason.extraCompounds} từ ghép khác`:''
    const hiddenHint=c.matchedBy==='read'&&!options.ruby?' · Khớp cách đọc'
      :c.matchedBy==='meaning'&&!options.vi?' · Khớp nghĩa Việt'
      :''
    return {
      primaryJa:c.text,
      reading:options.ruby&&c.read?c.read:undefined,
      meaning:options.vi&&c.meaning?c.meaning:undefined,
      subline:`Từ ghép của ${u.ja} · ${lessonLabel}${extras}${hiddenHint}`,
      badge:lookupOnly?`${kLabel} · Chỉ tra`:kLabel
    }
  }
  let reasonHint=''
  const sound=options.hanViet&&options.hanVietInList?hit.model.hanViet(u)?.text:undefined
  if(reason.kind==='hanViet'&&!sound)reasonHint='Khớp âm Hán Việt'
  else if(reason.kind==='han'&&reason.matchedText)reasonHint=`Âm Hán: ${reason.matchedText}`
  else if(reason.kind==='on')reasonHint=options.ruby&&reason.matchedText?`Âm On: ${reason.matchedText}`:'Khớp âm On'
  else if(reason.kind==='kun')reasonHint=options.ruby&&reason.matchedText?`Âm Kun: ${reason.matchedText}`:'Khớp âm Kun'
  else if(reason.kind==='form'&&reason.matchedText)reasonHint=`Dạng trong bài: ${reason.matchedText}`
  return {
    primaryJa:u.ja,sound,
    reading:options.ruby&&u.kana&&u.kana!==u.ja?u.kana:undefined,
    meaning:options.vi&&u.vi?u.vi:undefined,
    subline:[lessonLabel,reasonHint].filter(Boolean).join(' · '),
    badge:lookupOnly?`${kLabel} · Chỉ tra`:kLabel
  }
}
