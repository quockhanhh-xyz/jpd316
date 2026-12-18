import {normalize} from './grade.ts'
import type {Target,Unit} from './pack.ts'
import type {Template} from './reviewCards.ts'

export type CompoundLike={
  text:string
  read:string
  meaning:string
  parts?:{text:string,kana?:string}[]
}

export type KanjiSubject={
  kind:string
  ja:string
  vi:string
  kana?:string
  compounds?:readonly CompoundLike[]
  targets?:readonly Target[]
}

export type CompoundQuery={
  skill:string
  prompt:string
  questionId?:string
  answers?:readonly string[]
  answer?:string
  why?:string
}

export function matchKanjiCompound(subject:KanjiSubject|undefined,opts:CompoundQuery):CompoundLike|undefined{
  if(!subject||subject.kind!=='kanji'||(opts.skill!=='reading'&&opts.skill!=='part'))return undefined
  const compounds=subject.compounds??[]
  if(!compounds.length)return undefined
  const target=opts.questionId?subject.targets?.find(t=>t.id===opts.questionId):undefined
  const promptText=(target?.prompt??opts.prompt).trim()
  if(!promptText)return undefined
  const exact=compounds.filter(c=>c.text===promptText)
  if(!exact.length)return undefined
  const rawAnswers=target?.answers??opts.answers??(opts.answer?opts.answer.split(' / ').map(s=>s.trim()).filter(Boolean):[])
  const normAnswers=rawAnswers.map(a=>normalize(a,true)).filter(Boolean)
  const byRead=normAnswers.length?exact.filter(c=>{
    const nr=normalize(c.read,true)
    return opts.skill==='part'?normAnswers.some(a=>nr.includes(a)):normAnswers.some(a=>nr===a)
  }):exact
  if(byRead.length===1)return byRead[0]
  if(byRead.length>1){
    const whyText=target?.why??opts.why??''
    if(whyText){
      const byWhy=byRead.filter(c=>whyText.includes('（'+c.read+'）')||whyText.includes('('+c.read+')'))
      if(byWhy.length===1)return byWhy[0]
    }
  }
  return undefined
}

export type ReviewDisplay={
  isKanjiCompound:boolean
  compound?:CompoundLike
  answer:string
  term:string
  reading:string
  headerReading:string
  readingPrefix:string
  showReading:boolean
  showHeaderReading:boolean
  subMeaning:string
  showSubMeaning:boolean
  kanjiNote:string
}

export function reviewAnswerDisplay(
  t:Template,
  unit:Unit|undefined,
  options:{vi:boolean,ruby:boolean}
):ReviewDisplay{
  const subject:KanjiSubject=unit??t.item
  const isKanjiCompound=subject.kind==='kanji'&&(t.skill==='reading'||t.skill==='part')
  if(!isKanjiCompound){
    const term=unit?.ja??t.term
    const reading=unit?.kana??t.reading
    const meaning=unit?.vi??t.meaning
    const showReading=!!reading&&reading!==term&&reading!==t.answer&&reading!==t.front&&(t.skill==='reverse'||options.ruby)
    const showHeaderReading=!!reading&&reading!==term&&(t.skill==='reverse'||options.ruby)
    const showSubMeaning=options.vi&&!!meaning&&meaning!==t.answer&&meaning!==t.front
    return {
      isKanjiCompound:false,
      answer:t.answer,
      term,
      reading,
      headerReading:reading,
      readingPrefix:'',
      showReading,
      showHeaderReading,
      subMeaning:meaning,
      showSubMeaning,
      kanjiNote:''
    }
  }

  const compound=matchKanjiCompound(subject,{
    skill:t.skill,
    prompt:t.front,
    questionId:t.question,
    answer:t.answer,
    why:t.why
  })
  const isDemoContext=!unit&&t.source==='original'&&t.term===t.front&&!!t.meaning&&t.meaning!==t.item.vi
  const term=compound?.text??(isDemoContext?t.term:t.front)
  const fullReading=compound?.read??(isDemoContext?t.reading:'')
  const resolvedMeaning=isDemoContext?t.meaning:(compound?.meaning??'')
  const fallbackNote=!resolvedMeaning&&subject.vi?'Nghĩa của chữ '+subject.ja+': '+subject.vi:''
  const subMeaning=resolvedMeaning||fallbackNote
  const showReading=!!fullReading&&fullReading!==t.answer&&fullReading!==t.front&&options.ruby
  const showHeaderReading=!!fullReading&&fullReading!==term&&options.ruby
  const showSubMeaning=options.vi&&!!subMeaning&&subMeaning!==t.answer&&subMeaning!==t.front
  const kanjiNote=options.vi&&!!resolvedMeaning&&!!subject.vi&&subject.vi!==resolvedMeaning?'Nghĩa của chữ '+subject.ja+': '+subject.vi:''
  return {
    isKanjiCompound:true,
    compound,
    answer:t.answer,
    term,
    reading:fullReading,
    headerReading:fullReading,
    readingPrefix:t.skill==='part'&&showReading?'Cả từ · ':'',
    showReading,
    showHeaderReading,
    subMeaning,
    showSubMeaning,
    kanjiNote
  }
}
