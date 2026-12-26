import type {Bank} from './demo/drills.ts'
import type {Pack,StudyModel,Unit} from './pack.ts'
import {matchUnitWithReason,normalizeQuery} from './librarySearch.ts'
import {hasSourceFilter,primaryRef,sanitizeFilter,unitMatchesFilter,type SourceFilter} from './sourceFilters.ts'

export function formatProgressRatio(answeredCount:number,eligibleCount:number):string{
  if(eligibleCount<=0)return 'Chỉ tra cứu'
  return `${answeredCount}/${eligibleCount} mục`
}

export function lessonProgressState(opts:{
  hasReading:boolean
  answeredCount:number
  eligibleCount:number
  resumeUrl:string
  firstUrl:string
}){
  const started=opts.hasReading||opts.answeredCount>0
  const completed=started&&opts.eligibleCount>0&&opts.answeredCount>=opts.eligibleCount
  return {
    started,
    actionLabel:started?'Học tiếp':'Mở bài',
    showStartLink:started&&opts.resumeUrl!==opts.firstUrl,
    statusLabel:completed?'Hoàn thành':started?'Đang học':'Chưa học',
    ratioText:formatProgressRatio(opts.answeredCount,opts.eligibleCount)
  }
}

export type DraftFilters={
  section:string
  group:string
  status:string
}

export const emptyDraftFilters:DraftFilters={section:'',group:'',status:''}

export function countExtraFilters(sf:Pick<SourceFilter,'section'|'group'>,status:string):number{
  return [sf.section,sf.group,status].filter(Boolean).length
}

export function sanitizeDraftFilters(
  source:string,
  draft:DraftFilters,
  tabUnits:Pick<Unit,'refs'>[],
  packSources?:Pack['sources']
):DraftFilters{
  const next=sanitizeFilter({source,section:draft.section,group:draft.group},tabUnits,packSources)
  return {section:next.section,group:next.group,status:draft.status}
}

export function resetDraftFilters():DraftFilters{
  return {section:'',group:'',status:''}
}

export function filterStudyRows(opts:{
  units:Unit[]
  model?:StudyModel
  query:string
  sf:SourceFilter
  status:string
  packSources?:Pack['sources']
  deckId:string
  stars:string[]
  seen:Set<string>
  answered:Set<string>
  eligible:Set<string>
  cards:{id:string}[]
  needs:Set<string>
  errors:{fixed?:boolean,key:string}[]
}):Unit[]{
  const {units,query,sf,status,packSources,deckId,stars,seen,answered,eligible,cards,needs,errors}=opts
  const key=normalizeQuery(query)
  const exact=new Set<Unit>()
  const rows=units.filter(u=>{
    const reason=matchUnitWithReason(u,key,opts.model)
    if(!reason)return false
    if(reason.exact)exact.add(u)
    if(!unitMatchesFilter(u,sf,packSources))return false
    if(!status)return true
    const fullKey=deckId+'/'+u.id
    if(status==='Sao')return stars.includes(fullKey)
    if(status==='Đã xem')return seen.has(u.id)
    if(status==='Đã trả lời')return answered.has(u.id)
    if(status==='Chưa trả lời')return eligible.has(u.id)&&!answered.has(u.id)
    if(status==='Đã chọn')return cards.some(c=>c.id.startsWith(fullKey+'/'))
    if(status==='Cần luyện lại')return needs.has(u.id)
    if(status==='Chỉ tra')return !u.targets.length
    return errors.some(e=>!e.fixed&&e.key.startsWith(fullKey+'/'))
  })
  if(hasSourceFilter(sf)){
    rows.sort((a,b)=>(primaryRef(a,sf,packSources)?.order??a.order)-(primaryRef(b,sf,packSources)?.order??b.order))
  }
  if(exact.size)rows.sort((a,b)=>Number(exact.has(b))-Number(exact.has(a)))
  return rows
}

export type ScopeStats={
  total:number
  trainable:number
  questions:number
  lookupOnly:number
  locked:number
  summary:string
}

export function computeScopeStats(rows:Unit[],bank:Bank):ScopeStats{
  const rowIds=new Set(rows.map(u=>u.id))
  const qs=bank.filter(q=>q.approved&&q.group!=='story'&&rowIds.has(q.itemId))
  const trainableIds=new Set(qs.map(q=>q.itemId))
  const lookupOnly=rows.filter(u=>!u.targets.length).length
  const locked=rows.filter(u=>!!u.targets.length&&!trainableIds.has(u.id)).length
  const trainable=trainableIds.size
  const questions=qs.length
  const summary=!rows.length
    ?'0 mục'
    :!trainable
      ?[rows.length+' mục',lookupOnly?lookupOnly+' chỉ tra':'',locked?locked+' đang khóa':'','0 câu luyện'].filter(Boolean).join(' · ')
      :[
        rows.length+' mục',
        (trainable<rows.length?trainable+' luyện được · ':'')+questions+' câu',
        lookupOnly?lookupOnly+' chỉ tra':'',
        locked?locked+' đang khóa':''
      ].filter(Boolean).join(' · ')
  return {total:rows.length,trainable,questions,lookupOnly,locked,summary}
}

export type ListReadingDisplay={
  kind:'kana'|'onkun'|'compound'
  text:string
  ariaLabel?:string
}

// Never present a multi-character compound reading alone under a single Kanji.
export function formatUnitListReading(
  u:Pick<Unit,'kind'|'ja'|'kana'|'on'|'kun'|'compounds'>,
  showRuby:boolean
):ListReadingDisplay|undefined{
  if(!showRuby)return undefined
  if(u.kind==='kanji'){
    const ownKana=u.kana?.trim()
    if(ownKana&&ownKana!==u.ja){
      return {kind:'kana',text:ownKana}
    }
    const on=u.on?.trim()
    const kun=u.kun?.trim()
    if(on||kun){
      const text=[on,kun].filter(Boolean).join(' · ')
      const aria=[on?`Âm On: ${on}`:'',kun?`Âm Kun: ${kun}`:''].filter(Boolean).join(', ')
      return {kind:'onkun',text,ariaLabel:aria}
    }
    const exact=u.compounds.find(c=>c.text===u.ja&&c.read?.trim())
    if(exact){
      return {kind:'kana',text:exact.read.trim()}
    }
    const first=u.compounds.find(c=>c.text?.trim()&&c.read?.trim())
    if(first){
      return {
        kind:'compound',
        text:`${first.text.trim()}（${first.read.trim()}）`,
        ariaLabel:`Từ ghép ${first.text.trim()}, đọc ${first.read.trim()}`
      }
    }
    return undefined
  }
  const kana=u.kana?.trim()
  if(kana&&kana!==u.ja)return {kind:'kana',text:kana}
  return undefined
}

export type InLessonRowDisplay={
  primaryJa:string
  sound?:string
  reading?:ListReadingDisplay
  meaning?:string
  matchNote?:string
  matchedCompound?:string
}

export function formatInLessonRow(
  u:Unit,
  normalizedQuery:string,
  options:{vi:boolean,ruby:boolean,hanViet?:boolean,hanVietInList?:boolean},
  model?:StudyModel
):InLessonRowDisplay{
  const reason=normalizedQuery?matchUnitWithReason(u,normalizedQuery,model):undefined
  if(reason?.kind==='compound'&&reason.compound){
    const c=reason.compound
    const extras=reason.extraCompounds?` · +${reason.extraCompounds} từ ghép khác`:''
    const hiddenHint=c.matchedBy==='read'&&!options.ruby
      ?' · Khớp cách đọc'
      :c.matchedBy==='meaning'&&!options.vi
        ?' · Khớp nghĩa Việt'
        :''
    return {
      primaryJa:c.text,
      reading:options.ruby&&c.read?{kind:'kana',text:c.read}:undefined,
      meaning:options.vi&&c.meaning?c.meaning:undefined,
      matchNote:`Từ ghép của ${u.ja}${extras}${hiddenHint}`,
      matchedCompound:c.text
    }
  }
  let matchNote=''
  const sound=options.hanViet&&options.hanVietInList?model?.hanViet(u)?.text:undefined
  if(reason?.kind==='hanViet'&&!sound)matchNote='Khớp âm Hán Việt'
  else if(reason?.kind==='han'&&reason.matchedText)matchNote=`Âm Hán: ${reason.matchedText}`
  else if(reason?.kind==='on')matchNote=options.ruby&&reason.matchedText?`Âm On: ${reason.matchedText}`:'Khớp âm On'
  else if(reason?.kind==='kun')matchNote=options.ruby&&reason.matchedText?`Âm Kun: ${reason.matchedText}`:'Khớp âm Kun'
  else if(reason?.kind==='form'&&reason.matchedText)matchNote=`Dạng trong bài: ${reason.matchedText}`
  return {
    primaryJa:u.ja,sound,
    reading:formatUnitListReading(u,options.ruby),
    meaning:options.vi&&u.vi?u.vi:undefined,
    matchNote:matchNote||undefined
  }
}

export function formatKanjiMetaLine(u:Pick<Unit,'han'|'radical'|'strokes'>):string{
  return [
    u.han?.trim()?`Hán Việt: ${u.han.trim()}`:'',
    u.radical?.trim()?`Bộ ${u.radical.trim()}`:'',
    u.strokes>0?`${u.strokes} nét`:''
  ].filter(Boolean).join(' · ')
}

export function formatKanjiReadings(u:Pick<Unit,'on'|'kun'>):{label:string,value:string}[]{
  const out:{label:string,value:string}[]=[]
  if(u.on?.trim())out.push({label:'On',value:u.on.trim()})
  if(u.kun?.trim())out.push({label:'Kun',value:u.kun.trim()})
  return out
}
