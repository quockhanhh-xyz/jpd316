import type {Question} from './demo/drills.ts'
import type {Mode} from './drillPlan.ts'
import type {Run} from './drillSession.ts'
import type {SourceFilter} from './sourceFilters.ts'

export type SetupBreakdown={
  itemCount:number
  storyCount:number
  questionCount:number
}

export function unitLabelForMode(mode:Mode):'câu'|'thẻ'|'cặp'{
  if(mode==='match')return 'cặp'
  if(mode==='cards')return 'thẻ'
  return 'câu'
}

export function countFieldLabelForMode(mode:Mode):string{
  if(mode==='match')return 'Số cặp'
  if(mode==='cards')return 'Số thẻ'
  return 'Số câu'
}

export function countSetupBreakdown(questions:readonly Pick<Question,'itemId'|'group'>[]):SetupBreakdown{
  const items=new Set<string>()
  const stories=new Set<string>()
  for(const q of questions){
    if(q.group==='story')stories.add(q.itemId)
    else items.add(q.itemId)
  }
  return {itemCount:items.size,storyCount:stories.size,questionCount:questions.length}
}

export function formatAvailabilitySummary(breakdown:SetupBreakdown,mode:Mode,availableCount?:number):string{
  const unit=unitLabelForMode(mode)
  const count=availableCount??breakdown.questionCount
  const parts:string[]=[]
  if(breakdown.itemCount>0)parts.push(`${breakdown.itemCount} mục`)
  if(breakdown.storyCount>0)parts.push(`${breakdown.storyCount} hoạt động`)
  parts.push(`${count} ${unit} khả dụng`)
  return parts.join(' · ')
}

export function formatStartAction(mode:Mode,count:number,opts?:{confirmNew?:boolean,locked?:boolean}):string{
  if(opts?.locked||count<=0)return 'Bắt đầu luyện'
  const unit=unitLabelForMode(mode)
  if(opts?.confirmNew)return `Bắt đầu phiên khác · ${count} ${unit}`
  if(mode==='cards')return `Học ${count} thẻ`
  if(mode==='match')return `Ghép ${count} cặp`
  return `Bắt đầu ${count} câu`
}

export function formatResumeRunLabel(run:Pick<Run,'filter'|'cursor'|'order'|'questions'|'matches'|'pairLeft'>):string{
  if(run.filter.mode==='match'){
    const total=run.pairLeft?.length||run.questions.length
    const done=run.matches?.length||0
    return `Tiếp tục ghép · ${done}/${total} cặp`
  }
  const total=run.order?.length||run.questions.length
  const step=Math.min((run.cursor??0)+1,Math.max(1,total))
  if(run.filter.mode==='cards')return `Tiếp tục thẻ · ${step}/${total} thẻ`
  if(run.filter.mode==='exam')return `Tiếp tục kiểm tra · câu ${step}/${total}`
  return `Tiếp tục · câu ${step}/${total}`
}

export function describeRunScope(run:Pick<Run,'filter'|'questions'|'editions'>):string{
  if(run.editions){
    const decks=Object.keys(run.editions).length
    return `${decks} bài đã trộn`
  }
  if(run.filter.only?.length){
    const items=new Set(run.questions.map(q=>q.itemId)).size
    return `Phạm vi riêng · ${items} mục`
  }
  if(run.filter.scope==='current')return 'Mục đang xem'
  if(run.filter.scope==='stars')return 'Đã đánh dấu'
  if(run.filter.scope==='weak')return 'Cần luyện lại'
  return 'Cả bài'
}

export function formatMixStatus(mode:Mode,available:number,selectedCount:number,contributingLessons:number):string{
  const unit=unitLabelForMode(mode)
  if(mode==='match'){
    return `${selectedCount} cặp ghép được (từ ${available} ứng viên) · ${contributingLessons} bài đóng góp`
  }
  return `${available} ${unit} phù hợp · ${selectedCount} ${unit} trong lượt này · ${contributingLessons} bài đóng góp`
}

export function formatMixPartNote(mode:Mode,candidates:number,selectedInDeck:number,totalSelected:number,targetCount:number):string{
  const unit=unitLabelForMode(mode)
  if(!candidates)return `Không có ${unit} theo bộ lọc`
  const picked=selectedInDeck?`${selectedInDeck} ${unit} được chọn`:
    totalSelected>=targetCount?`Đã đủ số ${unit}`:'Trùng thẻ hoặc thiếu ngữ cảnh'
  return `${candidates} ứng viên · ${picked}`
}

export function isCustomMixConfig(selectedIds:readonly string[],allIds:readonly string[],sf:SourceFilter,scope:string,groups:readonly string[]):boolean{
  const allSelected=allIds.length>0&&selectedIds.length===allIds.length&&allIds.every(id=>selectedIds.includes(id))
  const hasSource=!!(sf.source||sf.section||sf.group)
  return !allSelected||hasSource||scope!=='all'||groups.length>0
}

export type DialogueLineLike={speaker?:string}

export function groupDialogueLines<T extends DialogueLineLike>(lines:readonly T[]):{speaker:string,lines:T[]}[]{
  const out:{speaker:string,lines:T[]}[]=[]
  for(const line of lines){
    const speaker=(line.speaker??'').trim()
    const prev=out[out.length-1]
    if(prev&&prev.speaker===speaker){
      prev.lines.push(line)
    }else{
      out.push({speaker,lines:[line]})
    }
  }
  return out
}

export function formatReviewCompleteHeading(distinctCards:number,totalAttempts:number):string{
  if(distinctCards<=0)return 'Chưa chấm thẻ nào'
  return `Đã ôn ${distinctCards} thẻ · ${totalAttempts} lượt`
}

export function shouldCollapseSourceWhy(options:{vi:boolean,ruby:boolean}):boolean{
  return !options.vi||!options.ruby
}

export type EmptyReviewLesson={id:string,title:string,firstPath:string}

export function resolveEmptyReviewCta(
  lessons:readonly EmptyReviewLesson[],
  recentDeckId?:string,
  recentPath?:string
):{label:string,to:string}{
  if(!lessons.length)return {label:'Nhập học liệu',to:'/import'}
  const recent=recentDeckId?lessons.find(l=>l.id===recentDeckId):undefined
  const chosen=recent??lessons[0]
  const rawTitle=chosen.title.trim()
  const shortTitle=rawTitle.split(/[·—–:]/)[0]?.trim()||rawTitle
  return {
    label:`Mở ${shortTitle}`,
    to:recent&&recentPath?recentPath:chosen.firstPath
  }
}
