import {WritingModes} from './writingModes.tsx'
import {writingQuestions} from './writing.ts'
import {Cancel} from './quick.tsx'
import {activeRun} from './studySets.ts'
import { progress } from './progress.ts'
import { safeFrom } from './retry.ts'
import { useBooks } from './bookContext.tsx'
import { DrillLinks,PracticeSwitch,runPath,resultPath } from './drillLinks.tsx'
import { useEffect,useLayoutEffect,useMemo,useRef,useState } from 'react'
import { Link,useLocation,useNavigate } from 'react-router-dom'
import { ArrowLeft,ArrowRight,BookOpenCheck,Check,ChevronRight,ClipboardList,Layers3,PencilLine,Play,Shuffle,Star,X } from 'lucide-react'
import { type Place,url } from './model.ts'
import { useStudy } from './ui.tsx'
import { useDrills } from './drillContext.tsx'
import { createRun,type Run } from './drillSession.ts'
import { modes,standard,pool,choose,type Filter,type Mode } from './drillPlan.ts'
import { skills,subjects,type Group,type Skill } from './demo/drills.ts'
import {displayedCount,drafts,parseEntry,practiceKey,restorePractice,selectMode,writeDraft} from './practiceDraft.ts'
import { immediatelyBefore,pageKey,recall,keep } from './navigation.tsx'
import { describeSourceFilter,groupOptions,hasSourceFilter,questionMatchesFilter,sanitizeFilter,sectionOptions,sourceOptions,unitMatchesFilter,type PracticeHandoff,type SourceFilter } from './sourceFilters.ts'
import { countSetupBreakdown,describeRunScope,formatAvailabilitySummary,formatResumeRunLabel,formatStartAction,unitLabelForMode } from './practiceDisplay.ts'
export {runPath,resultPath} from './drillLinks.tsx'

export const icons={guide:BookOpenCheck,cards:Layers3,write:PencilLine,match:Shuffle,exam:ClipboardList}
const info={guide:'Nhận diện trước, tự trả lời sau, nhắc lại câu sai.',
  cards:'Tự nhớ, lật thẻ rồi tự đánh giá mức độ thuộc.',
  write:'Gõ đúng dạng chữ và đối chiếu ngay phần khác nhau.',
  match:'Ghép từ với nghĩa hoặc cách đọc, tối đa 6 cặp.',
  exam:'Làm theo thứ tự tùy ý, sửa bài trước khi nộp.'}
export function ReturnReading({place,backPath,backKey}:{place?:Place,backPath?:string,backKey?:string}){
  const nav=useNavigate()
  const target=backPath??(place?url(place):undefined)
  if(!target)return null
  return <Link className="textlink" to={target} state={{resume:true,focus:'origin',tabReturn:!!backPath}} onClick={e=>{
    if(backPath&&immediatelyBefore(backKey,backPath)&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();nav(-1)}
  }}><ArrowLeft size={16}/>{backPath?'Về danh sách đã lọc':'Về chỗ đang đọc'}</Link>
}
export function Sessions({list}:{list:Run[]}){
  return <details className="archive"><summary>Các phiên đã lưu ({list.filter(r=>r.stage==='done'||activeRun(r)).length})</summary>
    {list.filter(r=>r.stage==='done'||activeRun(r)).map(r=><Link key={r.id} to={r.stage==='done'?resultPath(r.id):runPath(r.id)}>
      <strong>{modes[r.filter.mode]}</strong><span>{r.stage==='done'?'Xem kết quả':'Đang làm'} · {describeRunScope(r)} · {new Date(r.updated).toLocaleString('vi-VN')}</span><ChevronRight size={16}/></Link>)}</details>
}
export function Setup(){
  const loc=useLocation()
  const {deck}=useStudy()
  const owner=pageKey(loc)+(new URLSearchParams(loc.search).get('mode')==='write'?':write':'')
  return <LessonSetup key={deck.id+':'+owner} entryKey={loc.state?.practiceKey??owner}/>
}
function LessonSetup({entryKey}:{entryKey:string}){
  const loc=useLocation()
  const {deck,saved}=useStudy()
  const {bank,runs,stars,errors,create}=useDrills()
  const {models,reading}=useBooks()
  const activeBook=models.find(m=>m.deck.id===deck.id)
  const key=practiceKey(deck.id,entryKey)
  // Only the first visit through Đổi bài may copy a different entry.
  const [restored]=useState(()=>restorePractice(deck.id,key,
    !!loc.state?.practiceKey||history.state?.configured===key,loc.state?.switchDraft))
  const prior=activeBook?restored.prior:undefined
  const stamp=activeBook?.book.stamp
  const request=parseEntry(loc.state)
  const entry=prior?.entry??request??{}
  const badReturn=!!entry.backPath&&!entry.backPath.startsWith('/study/'+deck.id+'/')
  const state=badReturn?{...entry,backPath:undefined,backKey:undefined}:entry
  const origin:Place|undefined=activeBook?safeFrom(activeBook,prior?state.from:state.from??saved):state.from??saved
  const journey=reading.find(r=>r.id===deck.id)?.journey
  const sameGroup=journey&&journey.stamp===stamp&&!!journey.token&&journey.token===state.journey&&
    journey.ids.length===state.groupSize&&journey.activity===state.topic&&journey.ids.every(id=>activeBook?.places.has(id))
  const [only]=useState<string[]|undefined>(()=>state.limited?
    (sameGroup?bank.filter(q=>journey.ids.includes(q.itemId)).map(q=>q.id):undefined):
    (loc.state?.only??recall<string[]>((restored.source??key)+':only')))
  const restricted=prior?.restricted??!!(state.limited||only)
  const outdated=prior&&(prior.lesson.id!==deck.id||prior.lesson.stamp!==stamp)
  const badConfig=prior&&(
    (prior.f.scope==='current'&&!prior.f.current)||prior.f.current!==origin?.item||
    (prior.f.mode==='match'?![2,3,4,5,6].includes(prior.f.count):![0,1,2,3,5,10].includes(prior.f.count))||
    prior.f.mode!=='write'&&['toVi','toJa','parallel'].includes(prior.f.skill)||
    new Set(prior.f.groups).size!==prior.f.groups.length||
    prior.cleared&&!state.handoff||prior.restricted&&!state.limited&&!only)
  const expired=!!(outdated||badConfig||badReturn||restored.missing||state.from&&!origin&&activeBook||
    !prior&&loc.state&&!request||loc.state?.single&&!state.single||
    state.limited&&!sameGroup&&restricted||state.journey&&!state.limited||
    state.single&&!origin?.item||restricted&&!only?.length||
    only?.some(id=>!bank.some(q=>q.id===id)))
  const item=deck.items.find(x=>x.id===origin?.item)
  const local=state.single&&item
  const handoffKey=state.handoff
  const [handoffCleared,clearHandoff]=useState(prior?.cleared??false)
  const rawHandoff=handoffKey&&!handoffCleared?recall<PracticeHandoff>('handoff:'+handoffKey):undefined
  const handoff=rawHandoff&&rawHandoff.deckId===deck.id&&rawHandoff.stamp===stamp?rawHandoff:undefined
  const invalidSource=prior&&activeBook&&!handoffKey&&hasSourceFilter(prior.sf)&&
    !activeBook.units.some(u=>u.targets.some(t=>t.checked)&&(!prior.f.groups.length||prior.f.groups.some(g=>g===u.kind))&&
      unitMatchesFilter(u,prior.sf,activeBook.book.pack.sources))
  const handoffLost=expired||invalidSource||!handoffCleared&&(!!handoffKey&&(!handoff||!activeBook||handoff.stamp!==activeBook.book.stamp||
    !handoff.itemIds.length||handoff.itemIds.some(id=>!activeBook.places.has(id))))
  const singleSkill=local&&item.kind==='word'&&bank.some(q=>q.itemId===item.id&&q.skill==='reading'&&q.approved)?'reading':'all'
  const directWrite=!!activeBook&&!local&&new URLSearchParams(loc.search).get('mode')==='write'
  const [f,set]=useState<Filter>(prior?{...prior.f,only:restricted?only:undefined}:{...standard,only,current:item?.id,scope:local?'current':'all',
    mode:directWrite||local&&item.kind!=='grammar'&&bank.some(q=>q.itemId===item.id&&q.approved&&(q.form==='type'||writingQuestions(q).length))?'write':'guide',
    skill:directWrite?'parallel':local&&item.kind==='word'&&bank.some(q=>q.itemId===item.id&&writingQuestions(q).length)?'toJa':singleSkill})
  const [modePickerOpen,setModePickerOpen]=useState(false)
  const modeDialogRef=useRef<HTMLDialogElement>(null)
  const modeBtnRef=useRef<HTMLButtonElement>(null)
  const navigate=useNavigate()
  const [seed]=useState(()=>prior?.seed??crypto.getRandomValues(new Uint32Array(1))[0])
  const stats=useMemo(()=>progress(bank,runs),[bank,runs])
  const weak=useMemo(()=>[...new Set([...stats.weak,...errors.filter(x=>!x.fixed).map(x=>x.key)])],[stats.weak,errors])
  const [sfState,setSf]=useState<SourceFilter>(()=>prior?.sf??{source:'',section:'',group:state.section??''})
  const [advanced,expand]=useState(prior?.advanced??false)
  useLayoutEffect(()=>{
    if(!stamp)return
    const lesson={id:deck.id,stamp}
    if(handoffLost)return
    if(history.state?.configured!==key)history.replaceState({...history.state,configured:key},'')
    writeDraft('last',drafts.target,{...lesson,entry:entryKey,write:directWrite})
    if(f.only&&!state.limited)keep(key+':only',f.only)
    writeDraft(key,drafts.single,{lesson,entry:{...state,from:origin},restricted:!!f.only,cleared:handoffCleared,
      f,sf,seed,advanced})
  })
  const activity=''
  const packSources=activeBook?.book.pack.sources
  const eligibleUnits=useMemo(()=>activeBook?activeBook.units.filter(u=>u.targets.some(t=>t.checked)&&(!f.groups.length||f.groups.includes(u.kind as Group))):[],[activeBook,f.groups])
  const sf=useMemo(()=>sanitizeFilter(sfState,eligibleUnits,packSources),[sfState,eligibleUnits,packSources])
  const srcOpts=useMemo(()=>sourceOptions(eligibleUnits,packSources),[eligibleUnits,packSources])
  const secOpts=useMemo(()=>sectionOptions(eligibleUnits,sf.source,packSources),[eligibleUnits,sf.source,packSources])
  const grpOpts=useMemo(()=>groupOptions(eligibleUnits,sf.source,sf.section,packSources),[eligibleUnits,sf.source,sf.section,packSources])
  const activeChips=useMemo(()=>describeSourceFilter(sf,eligibleUnits,packSources),[sf,eligibleUnits,packSources])
  const updateSf=(patch:Partial<SourceFilter>)=>{setSf(sanitizeFilter({...sf,...patch},eligibleUnits,packSources))}
  useEffect(()=>{
    const dlg=modeDialogRef.current
    if(!dlg)return
    if(modePickerOpen){
      if(!dlg.open)dlg.showModal()
    }else if(dlg.open){
      dlg.close()
      modeBtnRef.current?.focus()
    }
  },[modePickerOpen])
  const handoffInfo=useMemo(()=>{
    if(!handoff||handoffLost)return undefined
    const setIds=new Set(handoff.itemIds)
    const qs=bank.filter(q=>q.approved&&q.group!=='story'&&setIds.has(q.itemId))
    const trainable=new Set(qs.map(q=>q.itemId))
    const selectedUnits=activeBook?activeBook.units.filter(u=>setIds.has(u.id)):[]
    const lookupOnly=selectedUnits.filter(u=>!u.targets.length).length
    const locked=selectedUnits.filter(u=>!!u.targets.length&&!trainable.has(u.id)).length
    return {questionIds:qs.map(q=>q.id),trainable:trainable.size,selected:handoff.itemIds.length,lookupOnly,locked}
  },[handoff,handoffLost,bank,activeBook])
  const effectiveFilter=useMemo<Filter>(()=>handoffInfo?{...f,only:handoffInfo.questionIds,scope:'all',groups:[]}:f,[f,handoffInfo])
  const filteredBank=useMemo(()=>{
    if(handoffLost)return []
    if(handoffInfo)return bank
    const useSource=hasSourceFilter(sf)
    const candidates=f.scope==='weak'&&f.mode==='guide'?stats.available:bank
    return candidates.filter(q=>
      (!useSource||questionMatchesFilter(q,activeBook,sf))&&
      (!activity||q.activity===activity||activeBook?.units.find(x=>x.id===q.itemId)?.activities?.includes(activity))
    )
  },[bank,activeBook,sf,activity,handoffInfo,handoffLost,stats.available,f.scope,f.mode])
  const available=useMemo(()=>handoffLost?[]:pool(filteredBank,effectiveFilter,stars,weak),[handoffLost,filteredBank,effectiveFilter,stars,weak])
  const selected=useMemo(()=>handoffLost?[]:choose(available,effectiveFilter,seed,stats.last),[handoffLost,available,effectiveFilter,seed,stats.last])
  const altModes=useMemo(()=>{
    if(selected.length||handoffLost)return [] as Mode[]
    return (['guide','cards','write','match','exam'] as Mode[]).filter(m=>{
      if(m===f.mode)return false
      const probe:Filter={...effectiveFilter,mode:m,skill:'all',direction:'meaning',count:m==='match'?6:5}
      const rows=pool(filteredBank,probe,stars,weak)
      return choose(rows,probe,seed,stats.last).length>0
    })
  },[selected.length,handoffLost,f.mode,effectiveFilter,filteredBank,stars,weak,seed,stats.last])
  const hasWords=!!activeBook&&bank.some(q=>(!effectiveFilter.only||effectiveFilter.only.includes(q.id))&&
    (!f.groups.length||f.groups.includes('word'))&&(f.scope!=='current'||q.itemId===f.current)&&writingQuestions(q).length)
  function pickMode(mode:Mode){
    if(mode!==f.mode)set(selectMode(f,mode,hasWords))
    if(modePickerOpen)setModePickerOpen(false)
  }
  const wordPicker=f.mode==='write'&&activeBook&&(f.scope!=='current'||item?.kind==='word')
  const matching=f.mode==='match'
  const directed=matching||f.mode==='cards'
  const active=runs.filter(r=>!r.editions&&activeRun(r))
  const edit=(update:Partial<Filter>)=>{set({...f,...update})}
  const breakdown=useMemo(()=>countSetupBreakdown(available),[available])
  const label=unitLabelForMode(f.mode)
  const picked=displayedCount(f,selected.length)
  const counts=matching?[2,3,4,5,6]:[1,2,3,5,10,0]
  const scopes:[Filter['scope'],string][]=[['all','Cả bài'],['current','Mục đang xem'],['stars','Đã gắn sao'],['weak','Cần luyện lại']]
  const scopeLabel=handoff?handoff.label:[
    scopes.find(([k])=>k===f.scope)?.[1]??'Cả bài',
    ...(f.scope==='current'&&item?[item.ja]:[]),
    ...activeChips.map(c=>c.label),
    ...(activity?[activeBook?.book.pack.activities.find(a=>a.id===activity)?.title??activity]:[]),
    ...f.groups.map(g=>subjects[g])
  ].join(' · ')
  const ModeIcon=icons[f.mode]
  function goBack(){
    if(state.backPath&&immediatelyBefore(state.backKey,state.backPath)){navigate(-1);return}
    if(state.backPath){navigate(state.backPath,{state:{tabReturn:true}});return}
    if(origin)navigate(url(origin),{state:{resume:true,focus:'origin'}})
  }
  function begin(){
    if(!selected.length||handoffLost)return

    const topicId=activity||state.topic
    const contexts=Object.fromEntries(selected.flatMap(q=>{
      const o=q.origins?.find(v=>v.activity===topicId)
      return o?[[q.id,o]]:[]
    }))
    const runFilter=effectiveFilter.only&&state.journey?{...effectiveFilter,journey:state.journey}:effectiveFilter
    const r=createRun(selected,runFilter,deck,seed,origin,undefined,contexts)
    create(r)

  }
  const custom=!!(activity||sf.source||sf.section||sf.group||f.groups.length||(directed&&f.direction==='reading'))
  return <main className="page drillPage">
    <div className="setupTopRow">
      <div className="setupTopLeft">
        <PracticeSwitch mode="single" origin={stamp?{id:deck.id,stamp,entry:entryKey,write:directWrite}:undefined}/>
        <h1>Luyện tập</h1>
      </div>
      <div className="setupTopRight">
        {!handoff&&<ReturnReading place={origin} backPath={state.backPath} backKey={state.backKey}/>}
        <DrillLinks hideDrafts/>
      </div>
    </div>
    {deck.id==='station-demo'&&<p className="muted setupDemoNote">{deck.lesson.title} · Bài học thử tự biên soạn</p>}
    {!!active.length&&<section className="card resumeRunCard" aria-label="Phiên luyện đang làm">
      <div className="resumeRunCopy">
        <span className="kicker">Đang tạm dừng</span>
        <strong>{modes[active[0].filter.mode]} · {describeRunScope(active[0])}</strong>
        {active.length>1&&<small className="muted">Còn {active.length-1} phiên dở khác trong danh sách đã lưu.</small>}
      </div>
      <Link className="primary" to={runPath(active[0].id)}><Play size={16}/>{formatResumeRunLabel(active[0])}</Link>
      <Cancel rows={[{kind:"runs",id:active[0].id,rev:active[0].rev}]}/><Link className="vBare" to="/sessions">Phiên đang dở</Link>
    </section>}
    {handoffLost&&<div className="card handoffBar warning" role="alert">
      <p>Không thể khôi phục thiết lập của bài này. Hãy chọn lại phạm vi luyện.</p>
      <div className="srsActions">
        {(state.backPath||origin)&&<button type="button" className="secondary" onClick={goBack}>Quay lại chọn phạm vi</button>}
        <button type="button" className="textlink" onClick={()=>navigate(loc.pathname,{replace:true,state:{newPractice:true}})}>Xóa phạm vi, luyện cả bài</button>
      </div>
    </div>}
    <div className="setupGrid">
      <div className="modeList" aria-label="Chế độ luyện">
        {(['guide','cards','write','match','exam'] as Mode[]).map(k=>{
          const Icon=icons[k]
          return <button key={k} type="button" aria-pressed={f.mode===k} onClick={()=>pickMode(k)}>
            <Icon size={21}/>{modes[k]}<ChevronRight size={16}/></button>
        })}
      </div>
      <section className="card configuration">
        <div className="practiceLaunch">
          <div className="setupLaunchHead">
            <div className="setupLaunchTitle">
              <ModeIcon size={20}/>
              <h2>{modes[f.mode]}</h2>
            </div>
            <button type="button" ref={modeBtnRef} className="secondary modeChangeBtn" aria-haspopup="dialog" aria-expanded={modePickerOpen} onClick={()=>setModePickerOpen(true)}>Đổi chế độ</button>
          </div>
          {handoff&&handoffInfo?<div className="handoffBar compactHandoff" role="region" aria-label="Phạm vi đang luyện">
            <div className="handoffMeta"><strong>{handoff.label}</strong>
              <p className="muted">{handoffInfo.trainable}/{handoffInfo.selected} mục luyện được · {f.mode==='write'?available.length:handoffInfo.questionIds.length} câu{handoffInfo.lookupOnly?' · '+handoffInfo.lookupOnly+' chỉ tra':''}{handoffInfo.locked?' · '+handoffInfo.locked+' đang khóa':''}</p></div>
            <div className="handoffLinks">
              <button type="button" className="secondary" onClick={goBack}>Đổi bộ lọc</button>
              <button type="button" className="textlink" onClick={()=>{clearHandoff(true)}}>Xóa phạm vi</button>
            </div>
          </div>:<p className="setupScopeLine"><span>Phạm vi:</span> <strong>{scopeLabel}</strong></p>}
          <div className="availability" role="status">
            <strong>{formatAvailabilitySummary(breakdown,f.mode,available.length)}</strong>
            {effectiveFilter.only&&!handoff&&<p>Đề bao phủ {new Set(selected.map(q=>q.itemId)).size}/{state.groupSize??breakdown.itemCount} mục.</p>}
            {selected.length>0?null:
              handoffLost?<p>Chọn lại phạm vi hoặc xóa phạm vi để tiếp tục.</p>:
              handoffInfo&&!handoffInfo.trainable?<p>Phạm vi này chỉ có mục tra cứu hoặc đang khóa, chưa có câu luyện. <button type="button" className="textlink" onClick={goBack}>Quay lại đọc</button></p>:
              <><p>{matching&&available.length<=1?'Ghép cặp cần ít nhất hai cặp khác nhau trong phạm vi này.':
                f.mode==='write'?'Chưa có câu phù hợp. Hãy đổi chiều viết, chọn Tổng hợp hoặc đổi bộ lọc.':
                f.scope==='weak'&&!weak.length?'Bạn chưa có lỗi đang mở. Hãy chọn Cả bài.':f.scope==='stars'&&!stars.length?'Hãy đánh dấu sao trong Thẻ ghi nhớ hoặc chuyển sang Cả bài.':
                'Chưa có câu phù hợp ở chế độ này.'}</p>
                {!!altModes.length&&<div className="altModes"><span>Thử chế độ khác:</span>{altModes.slice(0,3).map(m=><button key={m} type="button" className="secondary" onClick={()=>edit({mode:m,skill:'all',direction:'meaning',count:m==='match'?6:5})}>Dùng {modes[m]}</button>)}</div>}
              </>}
          </div>
          <div className="drillActions launchActions">
            <button type="button" className="primary startPracticeBtn" data-start-practice="" disabled={!selected.length||handoffLost} onClick={begin}>
              {formatStartAction(f.mode,selected.length,{confirmNew:false,locked:handoffLost})}<ArrowRight size={17}/>
            </button>
          </div>
        </div>
        {wordPicker?<WritingModes skill={f.skill} onChange={skill=>edit({skill})}/>:<p className="muted setupModeInfo">{info[f.mode]}</p>}
        {!handoff&&!handoffLost&&<>
          <fieldset><legend>Phạm vi</legend><div className="chips">
            {scopes.map(([k,t])=><button type="button" className="pick" key={k} aria-pressed={f.scope===k} disabled={k==='current'&&!item}
              onClick={()=>k!==f.scope&&edit({scope:k,groups:[],...f.mode==='write'&&k==='current'&&item?.kind!=='word'?{skill:'all'}:{}})}>{k==='stars'&&<Star size={15}/>}{t}{k==='current'&&item&&<span lang="ja">{item.ja}</span>}</button>)}
          </div></fieldset>

        </>}
        {directed?!matching&&<fieldset><legend>Chiều thẻ</legend><div className="chips">
          <button type="button" className="pick" aria-pressed={f.direction==='meaning'} onClick={()=>edit({direction:'meaning'})}>Nhật → Việt</button>
          <button type="button" className="pick" aria-pressed={f.direction==='reverse'} onClick={()=>edit({direction:'reverse'})}>Việt → Nhật</button>
        </div></fieldset>:null}
        {!(f.scope==='current'&&!handoff&&available.length<=1)&&<fieldset><legend>Số lượng</legend><div className="chips">{counts.map(n=>
          <button type="button" className="pick" key={n} aria-pressed={picked===n||(picked>0&&!counts.includes(picked)&&n===0)} onClick={()=>edit({count:n})}>{n?n+' '+label:'Tất cả'}</button>)}
          </div></fieldset>}
        <details className="advanced" open={advanced} onToggle={e=>expand(e.currentTarget.open)}><summary>Bộ lọc{custom?' · Đang lọc':''}</summary>
          {activeBook&&!handoff&&!handoffLost&&<>
            {f.only&&<button type="button" className="textlink" onClick={()=>edit({only:undefined})}>Bỏ giới hạn nhóm vừa học · {breakdown.itemCount} mục</button>}
          {activeBook&&!!srcOpts.length&&<label className="skillSelect">Nguồn
            <select aria-label="Nguồn" value={sf.source} onChange={e=>updateSf({source:e.target.value})}><option value="">Mọi nguồn</option>{srcOpts.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select>
          </label>}
            {!!secOpts.length&&<label className="skillSelect">Phần<select aria-label="Phần" value={sf.section} onChange={e=>updateSf({section:e.target.value})}><option value="">Mọi phần</option>{secOpts.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>}
            {deck.id!=='station-demo'&&!!grpOpts.length&&<label className="skillSelect">Nhóm<select aria-label="Nhóm" value={sf.group} onChange={e=>updateSf({group:e.target.value})}><option value="">Mọi nhóm</option>{grpOpts.map(g=><option key={g.key} value={g.key}>{g.label}</option>)}</select></label>}
          </>}
          {!handoff&&!handoffLost&&f.scope!=='current'&&<fieldset><legend>Loại kiến thức <small>Có thể chọn nhiều</small></legend>
            <div className="chips">{(Object.keys(subjects) as Group[]).filter(k=>k!=='story').map(k=><button type="button" key={k} className="pick" aria-pressed={f.groups.includes(k)}
              onClick={()=>edit({groups:f.groups.includes(k)?f.groups.filter(g=>g!==k):[...f.groups,k]})}>{f.groups.includes(k)&&<Check size={15}/>}{subjects[k]}</button>)}</div></fieldset>}
          {directed&&<fieldset><legend>{matching?'Ghép từ với':'Chiều đọc'}</legend><div className="chips">
            {matching&&<button type="button" className="pick" aria-pressed={f.direction==='meaning'} onClick={()=>edit({direction:'meaning'})}>Nghĩa Việt</button>}
            <button type="button" className="pick" aria-pressed={f.direction==='reading'} onClick={()=>edit({direction:f.direction==='reading'&&!matching?'meaning':'reading'})}>{matching?'Cách đọc':'Chữ → Cách đọc'}</button>
          </div></fieldset>}
        </details>
        {!handoff&&!handoffLost&&(hasSourceFilter(sf)||!!activity||!!f.groups.length)&&<div className="setupChips">
          {activeChips.map(c=><button key={c.field} type="button" onClick={()=>updateSf({[c.field]:''})}>{c.label} ×</button>)}
          {f.groups.map(g=><button key={g} type="button" onClick={()=>edit({groups:f.groups.filter(x=>x!==g)})}>{subjects[g]} ×</button>)}
        </div>}
        {!directed&&!wordPicker&&<label className="skillSelect">Kỹ năng
          <select value={f.skill} onChange={e=>edit({skill:e.target.value as Filter['skill']})}><option value="all">Tất cả kỹ năng phù hợp</option>
            {(Object.keys(skills) as Skill[]).filter(k=>k!=='story').filter(k=>f.mode!=='write'||bank.some(q=>q.skill===k&&q.form==='type')).map(k=>
              <option value={k} key={k}>{skills[k]}</option>)}</select></label>}
      </section></div>
    <dialog ref={modeDialogRef} className="modePickerDialog" aria-labelledby="modePickerTitle" onClose={()=>setModePickerOpen(false)} onCancel={e=>{e.preventDefault();setModePickerOpen(false)}} onClick={e=>{if(e.target===modeDialogRef.current)setModePickerOpen(false)}}>
      <div className="filterSheetCard">
        <div className="filterSheetHead">
          <h2 id="modePickerTitle">Chọn chế độ luyện</h2>
          <button type="button" className="icon" aria-label="Đóng chọn chế độ" onClick={()=>setModePickerOpen(false)}><X size={18}/></button>
        </div>
        <div className="modePickerList">
          {(['guide','cards','write','match','exam'] as Mode[]).map(k=>{
            const Icon=icons[k]
            return <button key={k} type="button" className="modePickerOption" aria-pressed={f.mode===k} onClick={()=>pickMode(k)}>
              <Icon size={20}/>
              <span><strong>{modes[k]}</strong><small>{info[k]}</small></span>
              {f.mode===k&&<Check size={17}/>}
            </button>
          })}
        </div>
      </div>
    </dialog>
    {!!runs.length&&<Sessions list={runs}/>}
  </main>
}
