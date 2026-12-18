import type {Question} from './demo/drills.ts'
import type {Pack,StudyModel,Unit} from './pack.ts'

export type Ref=Unit['refs'][number]
export type SourceFilter={source:string,section:string,group:string}
export const emptySourceFilter:SourceFilter={source:'',section:'',group:''}
export type SourceOption={key:string,label:string}
export type SectionOption={key:string,label:string,advanced?:boolean}
export type GroupOption={key:string,label:string,value:number}

const standardOrder:Record<string,number>={s:1,w:2,k:3,personal:90}
const standardNames:Record<string,string>={s:'SGK',w:'Workbook',k:'Sách Kanji',personal:'Cá nhân'}

function isStandardSource(id:string,packSources?:Pack['sources']){
  if(id==='personal')return true
  const info=packSources?.find(x=>x.id===id)
  if(!info)return id==='s'||id==='w'||id==='k'||/^k\d+$/.test(id)
  const title=info.title
  if(id==='s')return /できる日本語|SGK|Giáo trình|本冊/i.test(title)&&!/ワークブック|Workbook/i.test(title)
  if(id==='w')return /ワークブック|Workbook|Bài tập/i.test(title)
  if(id==='k'||/^k\d+$/.test(id))return /漢字|Kanji/i.test(title)
  return false
}

export function sourceKey(sourceId:string,packSources?:Pack['sources']):string{
  if(sourceId==='personal')return 'personal'
  if(isStandardSource(sourceId,packSources)){
    if(sourceId==='s'||sourceId==='w')return sourceId
    if(sourceId==='k'||/^k\d+$/.test(sourceId))return 'k'
  }
  return sourceId
}

export function sourceLabel(key:string,packSources?:Pack['sources']):string{
  if(key in standardNames&&(!packSources||packSources.some(s=>sourceKey(s.id,packSources)===key&&isStandardSource(s.id,packSources))||key==='personal'))
    return standardNames[key]
  return packSources?.find(s=>s.id===key)?.title??standardNames[key]??key
}

export function sourceLabelForRef(r:Pick<Ref,'source'>,packSources?:Pack['sources']):string{
  const key=sourceKey(r.source,packSources)
  return sourceLabel(key,packSources)
}

export function sourceVolumeName(sourceId:string,packSources?:Pack['sources']):string{
  return packSources?.find(s=>s.id===sourceId)?.title??sourceLabel(sourceKey(sourceId,packSources),packSources)
}

export function groupLabel(group:number|string):string{
  const n=Number(group)
  return n===0?'Mở đầu':'Nhóm '+n
}

const sectionAliases:Record<string,{key:string,label:string,advanced?:boolean}>={
  'SGK · Cuối bài':{key:'s:end',label:'Từ cuối bài'},
  'SGK · Từ cuối bài':{key:'s:end',label:'Từ cuối bài'},
  'SGK · Khung biểu đạt':{key:'s:expr',label:'Khung biểu đạt'},
  'SGK · Khung thời tiết':{key:'s:frame-weather',label:'Khung thời tiết'},
  'SGK · Khung thông báo':{key:'s:frame-notice',label:'Khung thông báo'},
  'SGK · Khung giới thiệu':{key:'s:frame-intro',label:'Khung giới thiệu'},
  'SGK · Khung lời mời':{key:'s:frame-invite',label:'Khung lời mời'},
  'SGK · Khung tính cách':{key:'s:frame-trait',label:'Khung tính cách'},
  'SGK · Mẫu câu':{key:'s:pattern-clause',label:'Mẫu câu'},
  'SGK · Mẫu đánh số':{key:'s:pattern-num',label:'Mẫu đánh số'},
  'SGK · Đọc thêm':{key:'s:reading',label:'Đọc thêm'},
  'SGK · Từ đọc mở rộng':{key:'s:reading-ext',label:'Từ đọc mở rộng'},
  'Từ trong SGK':{key:'s:in-text',label:'Từ trong SGK'},
  'Kanji biên soạn theo từ trong bài · Tra từ điển':{key:'s:kanji-sgk',label:'Kanji theo từ SGK'},
  'Workbook · Bài tập':{key:'w:exercise',label:'Bài tập'},
  'Workbook · Luyện tập':{key:'w:drill',label:'Luyện tập'},
  'Workbook · Cụm luyện':{key:'w:phrase',label:'Cụm luyện'},
  'Workbook · Chú thích':{key:'w:note',label:'Chú thích'},
  'Workbook · Dấu hiệu':{key:'w:marker',label:'Dấu hiệu ngữ pháp'},
  'Workbook · Dấu hiệu ngữ pháp':{key:'w:marker',label:'Dấu hiệu ngữ pháp'},
  'Kanji · Chữ đích':{key:'k:target',label:'Chữ cần học'},
  'Kanji · Chỉ đọc':{key:'k:read',label:'Chỉ đọc'},
  'Cá nhân':{key:'personal:own',label:'Tự thêm'},
}

export function sectionOf(r:Pick<Ref,'source'|'label'>,packSources?:Pack['sources']):SectionOption{
  const raw=r.label.trim()
  if(/^Đường tra liên nguồn/u.test(raw))return {key:'cross-link',label:'Liên kết trong bài',advanced:true}
  const hit=sectionAliases[raw]
  if(hit)return hit
  const srcKey=sourceKey(r.source,packSources)
  return {key:'raw:'+srcKey+':'+raw,label:raw}
}

export function hasSourceFilter(f:SourceFilter):boolean{
  return f.source!==''||f.section!==''||f.group!==''
}

export function refMatches(r:Ref,f:SourceFilter,packSources?:Pack['sources']):boolean{
  if(f.source!==''&&sourceKey(r.source,packSources)!==f.source)return false
  if(f.section!==''&&sectionOf(r,packSources).key!==f.section)return false
  if(f.group!==''&&String(r.group)!==f.group)return false
  return true
}

export function matchingRefs(u:Pick<Unit,'refs'>,f:SourceFilter,packSources?:Pack['sources']):Ref[]{
  if(!hasSourceFilter(f))return u.refs
  return u.refs.filter(r=>refMatches(r,f,packSources))
}

export function unitMatchesFilter(u:Pick<Unit,'refs'>,f:SourceFilter,packSources?:Pack['sources']):boolean{
  if(!hasSourceFilter(f))return true
  return u.refs.some(r=>refMatches(r,f,packSources))
}

export function primaryRef(u:Pick<Unit,'refs'>,f:SourceFilter,packSources?:Pack['sources']):Ref|undefined{
  const hits=matchingRefs(u,f,packSources)
  if(!hits.length)return undefined
  if(!hasSourceFilter(f))return hits[0]
  return hits.slice().sort((a,b)=>
    (standardOrder[sourceKey(a.source,packSources)]??50)-(standardOrder[sourceKey(b.source,packSources)]??50)||
    a.group-b.group||a.order-b.order||a.id.localeCompare(b.id)
  )[0]
}

export function questionMatchesFilter(q:Question,model:StudyModel|undefined,f:SourceFilter):boolean{
  if(!hasSourceFilter(f))return true
  if(q.group==='story')return false
  const unit=model?.units.find(u=>u.id===q.itemId)
  if(!unit)return false
  return unitMatchesFilter(unit,f,model?.book.pack.sources)
}

export function sourceOptions(units:Pick<Unit,'refs'>[],packSources?:Pack['sources']):SourceOption[]{
  const seen=new Map<string,string>()
  for(const u of units){
    for(const r of u.refs){
      const key=sourceKey(r.source,packSources)
      if(!seen.has(key))seen.set(key,sourceLabel(key,packSources))
    }
  }
  return [...seen.entries()]
    .map(([key,label])=>({key,label}))
    .sort((a,b)=>(standardOrder[a.key]??50)-(standardOrder[b.key]??50)||a.label.localeCompare(b.label,'vi'))
}

export function sectionOptions(units:Pick<Unit,'refs'>[],source:string,packSources?:Pack['sources']):SectionOption[]{
  const seen=new Map<string,SectionOption>()
  for(const u of units){
    for(const r of u.refs){
      if(source!==''&&sourceKey(r.source,packSources)!==source)continue
      const sec=sectionOf(r,packSources)
      if(!seen.has(sec.key))seen.set(sec.key,sec)
    }
  }
  return [...seen.values()].sort((a,b)=>
    Number(!!a.advanced)-Number(!!b.advanced)||a.label.localeCompare(b.label,'vi')
  )
}

export function groupOptions(units:Pick<Unit,'refs'>[],source:string,section:string,packSources?:Pack['sources']):GroupOption[]{
  const values=new Set<number>()
  for(const u of units){
    for(const r of u.refs){
      if(source!==''&&sourceKey(r.source,packSources)!==source)continue
      if(section!==''&&sectionOf(r,packSources).key!==section)continue
      values.add(r.group)
    }
  }
  return [...values].sort((a,b)=>a-b).map(v=>({key:String(v),label:groupLabel(v),value:v}))
}

export function sanitizeFilter(f:SourceFilter,units:Pick<Unit,'refs'>[],packSources?:Pack['sources']):SourceFilter{
  const srcs=sourceOptions(units,packSources)
  const source=f.source!==''&&srcs.some(s=>s.key===f.source)?f.source:''
  const secs=sectionOptions(units,source,packSources)
  const section=f.section!==''&&secs.some(s=>s.key===f.section)?f.section:''
  const grps=groupOptions(units,source,section,packSources)
  const group=f.group!==''&&grps.some(g=>g.key===f.group)?f.group:''
  return {source,section,group}
}

export function describeSourceFilter(f:SourceFilter,units:Pick<Unit,'refs'>[],packSources?:Pack['sources']){
  const parts:{field:keyof SourceFilter,label:string}[]=[]
  if(f.source!==''){
    const label=sourceOptions(units,packSources).find(s=>s.key===f.source)?.label??sourceLabel(f.source,packSources)
    parts.push({field:'source',label})
  }
  if(f.section!==''){
    const label=sectionOptions(units,f.source,packSources).find(s=>s.key===f.section)?.label
      ??Object.values(sectionAliases).find(s=>s.key===f.section)?.label
      ??(f.section==='cross-link'?'Liên kết trong bài':f.section)
    parts.push({field:'section',label})
  }
  if(f.group!=='')parts.push({field:'group',label:groupLabel(f.group)})
  return parts
}

export function multiPackSources(models:StudyModel[]):Pack['sources']{
  const map=new Map<string,Pack['sources'][number]>()
  for(const m of models){
    for(const s of m.book.pack.sources)if(!map.has(s.id))map.set(s.id,s)
  }
  return [...map.values()]
}

export type PracticeHandoff={
  deckId:string,stamp:string,tab:string,filter:SourceFilter,status:string,hasQuery:boolean,
  itemIds:string[],label:string,backPath:string
}
