import {hasSources} from './availability.ts'
import {initial,url,type Deck,type Place} from './model.ts'
import {placeFor,type StudyModel} from './pack.ts'
import {resumePlace,stageLabel} from './progress.ts'
import {queue,type ReviewData,type SessionSrs} from './reviewPlan.ts'
import type {Template} from './reviewCards.ts'
import type {Run} from './drillSession.ts'
import type {Reading} from './books.ts'
import type {Collection} from './included.ts'
import {modes} from './drillPlan.ts'

export type TargetKind='flip'|'review'|'drill'|'reading'|'start-lesson'|'demo'|'empty'|'loading'

export type TargetAction={
  to:string
  state?:Record<string,unknown>
  label:string
  contextTitle:string
  contextDetail:string
  kind:TargetKind
  isDemo:boolean
  deckId?:string
}

export type ResumePlan={
  primary:TargetAction
  secondaryOngoing?:TargetAction
  dueCount:number
  ongoingReview?:SessionSrs
  ongoingDrill?:Run
  latestReading?:{model:StudyModel,reading:Reading,place:Place}
  currentModel?:StudyModel
}

export type ResumeInput={
  models:StudyModel[]
  library?:Collection
  reading:Reading[]
  flip?:{id:string,updated:number,index:number,members:unknown[],title:string}
  runs:Run[]
  reviewData:ReviewData
  reviewTemplates:Map<string,Template>
  reviewLoaded:boolean
  now:number
  demo:Deck
  demoSaved?:Place
  ready?:boolean
  hasCourseSignal?:boolean
}

export function firstPlaceOf(m:StudyModel):Place{
  const p=m.book.pack,a=p.activities[0]
  return {...placeFor(p,a.id,a.lines[0].id),tab:'word'}
}

export function lessonDisplay(m:StudyModel,library?:Collection){
  const entry=library?.lessons.find(l=>l.id===m.deck.id)
  const num=entry?.number??Number((m.book.pack.lesson.match(/\d+/)??[])[0]||0)
  const shortNum=num?`Bài ${num}`:m.book.pack.title
  const customTitle=entry&&entry.hash===m.book.hash?entry.ja:m.book.pack.title
  const subtitle=entry&&entry.hash===m.book.hash?entry.vi:''
  return {num,shortNum,ja:customTitle,vi:subtitle,full:m.book.pack.title}
}

export function runAccessible(r:Run,models:StudyModel[],demoId:string){
  if(r.cancelled||r.questions.some(q=>q.skill==='story')||r.ended||r.stage==='done')return false
  const modelIds=new Set(models.map(m=>m.deck.id))
  if(r.editions){
    const ids=Object.keys(r.editions)
    return hasSources(ids,models.map(m=>m.deck))
  }
  const deckId=r.questions[0]?.deckId
  if(!deckId)return false
  if(models.length>0)return modelIds.has(deckId)
  return deckId===demoId
}

function sessionAccessible(s:SessionSrs,templates:Map<string,Template>,models:StudyModel[],demoId:string){
  if(s.ended)return false
  if(!s.current)return true
  const tpl=templates.get(s.current)
  if(!tpl)return false
  const deckId=s.current.split('/')[0]
  if(models.length>0)return models.some(m=>m.deck.id===deckId)||deckId===demoId
  return deckId===demoId
}

function drillAction(run:Run,models:StudyModel[],library?:Collection,demo?:Deck):TargetAction{
  const step=`Câu ${run.cursor+1}/${run.order.length}`
  const isMixed=!!run.editions
  const deckId=run.questions[0]?.deckId
  const m=deckId?models.find(x=>x.deck.id===deckId):undefined
  const info=m?lessonDisplay(m,library):undefined
  const title=isMixed?`Luyện nhiều bài · ${Object.keys(run.editions!).length} bài`:info?`${info.shortNum} · ${info.ja}`:demo?.lesson.title??'Phiên luyện'
  return {
    to:'/practice/run/'+run.id,
    label:`Tiếp tục luyện · ${step}`,
    contextTitle:title,
    contextDetail:`Phiên luyện dở · ${run.filter.quiz?'Trắc nghiệm':modes[run.filter.mode]} · ${step}`,
    kind:'drill',
    isDemo:!isMixed&&deckId===demo?.id,
    deckId:isMixed?undefined:deckId
  }
}

function reviewAction(session:SessionSrs,dueCount:number):TargetAction{
  return {
    to:'/review/run/'+session.id,
    label:'Tiếp tục ôn',
    contextTitle:'Đang ôn theo lịch',
    contextDetail:dueCount>0?`Phiên ôn chưa kết thúc · ${dueCount} thẻ đến hạn`:'Phiên ôn chưa kết thúc',
    kind:'review',
    isDemo:false
  }
}

export function computeResumePlan(input:ResumeInput):ResumePlan{
  const {models,library,reading,runs,reviewData,reviewTemplates,reviewLoaded,now,demo,demoSaved,ready=true,hasCourseSignal=false}=input
  const dueCount=reviewLoaded?queue(reviewData,reviewTemplates,now).ready.length:0

  const ongoingReview=reviewData.sessions
    .filter(s=>sessionAccessible(s,reviewTemplates,models,demo.id))
    .sort((a,b)=>b.updated-a.updated)[0]

  const ongoingDrill=runs
    .filter(r=>runAccessible(r,models,demo.id))
    .sort((a,b)=>b.updated-a.updated)[0]

  const latestRow=reading
    .filter(r=>models.some(m=>m.deck.id===r.id))
    .sort((a,b)=>b.at-a.at)[0]

  const latestModel=latestRow?models.find(m=>m.deck.id===latestRow.id):undefined
  const latestReading=latestRow&&latestModel
    ?{model:latestModel,reading:latestRow,place:resumePlace(latestRow,latestModel)}
    :undefined

  const firstModel=models.find(m=>m.deck.id===library?.lessons[0]?.id)??models[0]
  const currentModel=latestModel??firstModel

  // Priority 1: Unfinished review session
  if(ongoingReview){
    return {
      primary:reviewAction(ongoingReview,dueCount),
      secondaryOngoing:ongoingDrill?drillAction(ongoingDrill,models,library,demo):undefined,
      dueCount,
      ongoingReview,
      ongoingDrill,
      latestReading,
      currentModel
    }
  }

  const f=input.flip
  if(f&&f.updated>Math.max(ongoingDrill?.updated??0,latestReading?.reading.at??0))return {
    primary:{to:'/flip/'+f.id,label:'Tiếp tục',kind:'flip',contextTitle:f.title,contextDetail:'Thẻ '+(f.index+1)+' / '+f.members.length,isDemo:false},
    latestReading,currentModel,dueCount
  }
  // Priority 2: Unfinished drill newer than latest reading (strict > matches existing tie rule)
  if(ongoingDrill&&ongoingDrill.updated>(latestReading?.reading.at??0)){
    return {
      primary:drillAction(ongoingDrill,models,library,demo),
      dueCount,
      ongoingDrill,
      latestReading,
      currentModel
    }
  }

  // Priority 3: Valid latest reading position
  if(latestReading){
    const info=lessonDisplay(latestReading.model,library)
    const activeActivity=latestReading.model.units.find(x=>x.id===latestReading.place.item)?.ja
    const detail=latestReading.reading.journey
      ?`Học mới · ${stageLabel(latestReading.reading.journey)}`
      :activeActivity??'Vị trí đang đọc gần nhất'
    return {
      primary:{
        to:url(latestReading.place),
        state:{resume:true},
        label:'Tiếp tục học',
        contextTitle:info.vi?`${info.shortNum} · ${info.ja}`:info.full,
        contextDetail:info.vi?`${info.vi} · ${detail}`:detail,
        kind:'reading',
        isDemo:false,
        deckId:latestReading.model.deck.id
      },
      secondaryOngoing:ongoingDrill?drillAction(ongoingDrill,models,library,demo):undefined,
      dueCount,
      ongoingDrill,
      latestReading,
      currentModel
    }
  }

  // Priority 4: First valid lesson in course / saved library
  if(firstModel){
    const info=lessonDisplay(firstModel,library)
    const firstPlace=firstPlaceOf(firstModel)
    return {
      primary:{
        to:url(firstPlace),
        state:{resume:true},
        label:info.num?`Bắt đầu ${info.shortNum}`:'Mở bài',
        contextTitle:info.vi?`${info.shortNum} · ${info.ja}`:info.full,
        contextDetail:info.vi||'Mở đầu bài học',
        kind:'start-lesson',
        isDemo:false,
        deckId:firstModel.deck.id
      },
      secondaryOngoing:ongoingDrill?drillAction(ongoingDrill,models,library,demo):undefined,
      dueCount,
      ongoingDrill,
      currentModel
    }
  }

  // Loading state in course mode: do not flash demo or empty
  if(!ready){
    return {
      primary:{
        to:'/',
        label:'Đang tải học liệu…',
        contextTitle:'Đang mở thư viện',
        contextDetail:'Vui lòng chờ kiểm tra dữ liệu',
        kind:'loading',
        isDemo:false
      },
      dueCount
    }
  }

  // Real course mode with genuinely 0 lessons available (e.g. fetch failed / empty)
  if(hasCourseSignal){
    return {
      primary:{
        to:'/import',
        label:'Nhập học liệu từ máy',
        contextTitle:'Chưa có bài học trong hồ sơ',
        contextDetail:'Tải lại để thử bộ có sẵn hoặc nhập tệp JSON từ máy.',
        kind:'empty',
        isDemo:false
      },
      dueCount
    }
  }

  // Explicit demo mode (no bundled course and no imported books)
  const demoPlace=demoSaved??initial(demo)
  return {
    primary:{
      to:url(demoPlace),
      state:{resume:!!demoSaved},
      label:demoSaved?'Tiếp tục học':'Vào học thử',
      contextTitle:demo.lesson.title,
      contextDetail:'Bài học thử · Tự biên soạn',
      kind:'demo',
      isDemo:true,
      deckId:demo.id
    },
    secondaryOngoing:ongoingDrill?drillAction(ongoingDrill,models,library,demo):undefined,
    dueCount,
    ongoingDrill
  }
}
