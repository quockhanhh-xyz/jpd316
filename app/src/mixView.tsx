import {Cancel} from './quick.tsx'
import {activeRun} from './studySets.ts'
import {drafts as schemas,hasDraft,readDraft,writeDraft,validRefs,sameSelection} from './practiceDraft.ts'
import { useState,useMemo,useLayoutEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight,Play,RotateCcw,Shuffle } from 'lucide-react'
import { hasSources } from './availability.ts'
import { useBooks } from './bookContext.tsx'
import { useDrills } from './drillContext.tsx'
import { createRun } from './drillSession.ts'
import { modes,standard,type Filter } from './drillPlan.ts'
import { skills,subjects,type Group } from './demo/drills.ts'
import { progress } from './progress.ts'
import { WritingModes } from './writingModes.tsx'
import { planMix,sources } from './mix.ts'
import { PracticeSwitch,runPath,resultPath } from './drillLinks.tsx'
import { describeSourceFilter,emptySourceFilter,groupOptions,hasSourceFilter,multiPackSources,sanitizeFilter,sectionOptions,sourceOptions,type SourceFilter } from './sourceFilters.ts'
import { countFieldLabelForMode,formatMixPartNote,formatResumeRunLabel,formatStartAction,isCustomMixConfig,unitLabelForMode } from './practiceDisplay.ts'
import './mix.css'

type SavedMixConfig={ids:string[],f:Filter,sfState:SourceFilter}

export default function MixView(){
 const {models,access}=useBooks(),{runs,stars,create}=useDrills()
 const allIds=useMemo(()=>models.map(m=>m.deck.id),[models])
 const [prior]=useState(()=>readDraft('mix',schemas.mix))
 const [unreadable,clearError]=useState(()=>!prior&&hasDraft('mix'))
 const [f,set]=useState<Filter>(prior?.f??{...standard,count:10})
 const [sfState,setSf]=useState<SourceFilter>(prior?.sf??emptySourceFilter)
 const [seed,roll]=useState(()=>prior?.seed??Math.imul(Date.now(),2654435761))
 const [advanced,expand]=useState(prior?.advanced??false)
 const [expanded,showLessons]=useState(prior?.expanded??false)
 const versions=new Map(models.map(m=>[m.deck.id,m.book.stamp]))
 const [selection,record]=useState(()=>prior?.selection??models.map(m=>({id:m.deck.id,stamp:m.book.stamp})))
 const ids=useMemo(()=>selection.map(m=>m.id),[selection])
 const lost=unreadable||!validRefs(selection,versions)
 useLayoutEffect(()=>{
  if(!lost)writeDraft('mix',schemas.mix,{selection,f,sf:sfState,seed,advanced,expanded})
 })
 const [confirmNew,setConfirmNew]=useState(false)
 const [pendingQuick,setPendingQuick]=useState<20|50|null>(null)
 const [savedConfig,setSavedConfig]=useState<SavedMixConfig|null>(null)
 const weak=useMemo(()=>models.flatMap(m=>[...progress(m.bank,runs).weak]),[runs,models])
 const scope=useMemo(()=>models.filter(m=>ids.includes(m.deck.id)),[models,ids])
 const packSources=useMemo(()=>multiPackSources(scope),[scope])
 const scopeUnits=useMemo(()=>scope.flatMap(m=>m.units.filter(u=>u.targets.some(t=>t.checked)&&(!f.groups.length||f.groups.includes(u.kind as Group)))),[scope,f.groups])
 const sf=useMemo(()=>sanitizeFilter(sfState,scopeUnits,packSources),[sfState,scopeUnits,packSources])
 const srcOpts=useMemo(()=>sourceOptions(scopeUnits,packSources),[scopeUnits,packSources])
 const secOpts=useMemo(()=>sectionOptions(scopeUnits,sf.source,packSources),[scopeUnits,sf.source,packSources])
 const grpOpts=useMemo(()=>groupOptions(scopeUnits,sf.source,sf.section,packSources),[scopeUnits,sf.source,sf.section,packSources])
 const activeChips=useMemo(()=>describeSourceFilter(sf,scopeUnits,packSources),[sf,scopeUnits,packSources])
 const {questions,available,parts}=useMemo(()=>planMix(scope,f,stars,weak,seed,sf),[scope,f,stars,weak,seed,sf])
 const pair=f.mode==='match',cards=f.mode==='cards',valid=!lost&&questions.length>=(pair?2:1)
 const unit=unitLabelForMode(f.mode)
 const contributing=parts.filter(p=>p.count).length
 const change=(patch:Partial<Filter>)=>{set({...f,...patch});setConfirmNew(false);setPendingQuick(null)}
 const updateSf=(patch:Partial<SourceFilter>)=>{setSf(sanitizeFilter({...sf,...patch},scopeUnits,packSources));setConfirmNew(false);setPendingQuick(null)}
 const updateIds=(next:string[])=>{record(next.filter(id=>versions.has(id)).map(id=>({id,stamp:versions.get(id)!})));clearError(false);setConfirmNew(false);setPendingQuick(null)}
 const drafts=runs.filter(r=>r.editions&&activeRun(r)&&hasSources(Object.keys(r.editions),models.map(m=>m.deck)))
 const range=(lo:number,hi:number)=>models.filter(m=>{
   const n=Number(m.book.pack.lesson.split('-').at(-1));return n>=lo&&n<=hi
 }).map(m=>m.deck.id)
 const applyQuickExam=(n:20|50,savePrev:boolean)=>{
   if(savePrev)setSavedConfig({ids:[...ids],f:{...f,groups:[...f.groups]},sfState:{...sfState}})
   else setSavedConfig(null)
   updateIds(allIds)
   set({...standard,mode:'exam',count:n})
   setSf(emptySourceFilter)
   setPendingQuick(null)
   setConfirmNew(false)
 }
 const requestQuickExam=(n:20|50)=>{
   if(isCustomMixConfig(ids,allIds,sf,f.scope,f.groups)){
     setPendingQuick(n)
   }else{
     applyQuickExam(n,false)
   }
 }
 const restorePrev=()=>{
   if(!savedConfig)return
   updateIds(savedConfig.ids)
   set(savedConfig.f)
   setSf(savedConfig.sfState)
   setSavedConfig(null)
   setPendingQuick(null)
 }
 const start=()=>{
   if(!valid)return

   const r=createRun(questions,{...f,decks:scope.map(m=>m.deck.id)},scope[0].deck,seed)
   r.editions=sources(questions,scope)
   create(r)
 }
 const custom=!!(f.groups.length||sf.source||sf.section||sf.group||((cards||pair)&&f.direction==='reading'))
 const scopeSummaryParts=[
   ...(activeChips.length?activeChips.map(c=>c.label):['Mọi nguồn']),
   ...(f.scope==='weak'?['Cần luyện lại']:f.scope==='stars'?['Đã gắn sao']:[]),
   ...f.groups.map(g=>subjects[g])
 ]
 const scopeSummary=scopeSummaryParts.join(' · ')
 return <main className="page mix">
  <div className="setupTopRow">
   <div className="setupTopLeft">
    <PracticeSwitch mode="multi"/>
    <h1>Luyện nhiều bài</h1>
   </div>
   <div className="setupTopRight">
    <Link className="textlink" to="/review">Ôn hôm nay</Link>
   </div>
  </div>
  {!!drafts.length&&<section className="card resumeRunCard" aria-label="Phiên nhiều bài đang làm">
   <div className="resumeRunCopy">
    <span className="kicker">Đang tạm dừng</span>
    <strong>{modes[drafts[0].filter.mode]} · {Object.keys(drafts[0].editions!).length} bài</strong>
    {drafts.length>1&&<small className="muted">Còn {drafts.length-1} phiên dở khác.</small>}
   </div>
   <Link className="primary" to={runPath(drafts[0].id)}><Play size={16}/>{formatResumeRunLabel(drafts[0])}</Link>
      <Cancel rows={[{kind:"runs",id:drafts[0].id,rev:drafts[0].rev}]}/><Link className="vBare" to="/sessions">Phiên đang dở</Link>
  </section>}
  <section className="card sheet mixLaunch" aria-label="Bắt đầu luyện nhiều bài">
   <div className="setupLaunchHead">
    <div className="setupLaunchTitle">
     <h2>{modes[f.mode]}</h2>
    </div>
    <span className="mixScopePill">{scope.length}/{models.length} bài</span>
   </div>
   <p className="setupScopeLine"><span>Phạm vi:</span> <strong>{scopeSummary}</strong></p>
   {lost?<p role="alert">{unreadable?'Không đọc được cấu hình cũ.':'Bài đã thay đổi hoặc tạm thiếu.'} Chọn lại các bài cần luyện.</p>:
    <p className="availability" role="status">{pair?questions.length+' cặp ghép được (từ '+available+' ứng viên)':questions.length+' '+unit+' trong lượt này'}{contributing!==scope.length&&' · '+contributing+' bài đóng góp'}</p>}
   {pair&&questions.length<f.count&&<p className="muted mixHint">Các cặp trùng mặt chữ, trùng đáp án hoặc thiếu ngữ cảnh phân biệt được lọc ra. <button type="button" className="textlink" onClick={()=>change({mode:'guide',direction:'meaning'})}>Chuyển sang học có hướng dẫn</button></p>}
   {!valid&&<p className="muted mixHint">{pair?'Ghép cần ít nhất hai cặp khác nhau. Thử thẻ ghi nhớ hoặc chọn thêm bài.':'Chọn thêm bài hoặc đổi bộ lọc để có câu phù hợp.'}</p>}
   {confirmNew&&<p className="callout">Bạn đang có {drafts.length} phiên nhiều bài chưa xong. Tạo phiên mới sẽ giữ phiên cũ để làm tiếp sau.</p>}
   <div className="srsActions launchActions">
    {confirmNew&&<button type="button" className="textlink" onClick={()=>setConfirmNew(false)}>Hủy</button>}
    <button type="button" className="primary startPracticeBtn" data-start-practice="" disabled={!valid} onClick={start}>
     {formatStartAction(f.mode,questions.length,{confirmNew,locked:!valid})}<ArrowRight size={17}/>
    </button>
    <button type="button" className="secondary" onClick={()=>roll(Math.imul(seed,1664525)+1013904223)}><Shuffle size={16}/>Trộn lại</button>
   </div>
  </section>
  <section className="card sheet">
   <h2>Đề nhanh</h2>
   {access!=='ready'&&<p>Chỉ có các bài đã lưu. Hãy tải đủ bộ trước khi làm đề toàn khóa.</p>}
   <div className="srsActions">{([20,50] as const).map(n=><button type="button" key={n} className="secondary" disabled={access!=='ready'} onClick={()=>requestQuickExam(n)}>{n===20?'Đề nhanh':'Đề dài'} · {n} câu</button>)}</div>
   {pendingQuick&&<div className="callout quickExamConfirm" role="region" aria-label="Xác nhận thay đổi phạm vi đề nhanh">
    <p><strong>Đề {pendingQuick===20?'nhanh':'dài'} {pendingQuick} câu</strong> sẽ chọn tất cả {models.length} bài và xóa bộ lọc hiện tại ({scopeSummary}).</p>
    <div className="srsActions">
     <button type="button" className="primary" onClick={()=>applyQuickExam(pendingQuick,true)}>Áp dụng đề {pendingQuick} câu</button>
     <button type="button" className="secondary" onClick={()=>setPendingQuick(null)}>Giữ cấu hình cũ</button>
    </div>
   </div>}
   {savedConfig&&<div className="statusBanner quickExamRestorable" role="status">
    <span>Đã chuyển sang đề {f.count} câu toàn khóa.</span>
    <button type="button" className="secondary" onClick={restorePrev}><RotateCcw size={15}/>Quay lại cấu hình trước</button>
   </div>}
   <h2>Chọn bài · {scope.length}/{models.length}</h2>
   <div className="srsActions"><button type="button" className="secondary" aria-pressed={!lost&&sameSelection(ids,allIds)} onClick={()=>updateIds(allIds)}>Tất cả</button>
   {[[1,5],[6,10],[11,15],[16,20],[11,16]].map(([lo,hi])=><button type="button" className="secondary" key={hi} aria-pressed={!lost&&sameSelection(ids,range(lo,hi))} onClick={()=>updateIds(range(lo,hi))}>{String(lo).padStart(2,'0')}–{String(hi).padStart(2,'0')}</button>)}
   <button type="button" className="textlink" onClick={()=>updateIds([])}>Bỏ chọn</button></div>
   {f.mode==='write'&&<WritingModes skill={f.skill} onChange={skill=>change({skill})}/>}
   <details className="advanced" open={expanded} onToggle={e=>showLessons(e.currentTarget.open)}><summary>Chọn từng bài và xem số {unit}</summary><div className="mixBooks">{models.map(({book:b})=>{
    const info=parts.find(p=>p.id===b.id)
    return <label key={b.id}><input type="checkbox" checked={ids.includes(b.id)} onChange={e=>updateIds(e.target.checked?[...ids,b.id]:ids.filter(x=>x!==b.id))}/>
    <span>{b.pack.title}{info&&<small>{formatMixPartNote(f.mode,info.candidates,info.count,questions.length,f.count)}</small>}</span></label>
   })}</div></details>
   {!models.length&&<Link to="/import">Nhập bộ học liệu</Link>}
  </section>
  <section className="card sheet">
   <h2>Thiết lập phiên</h2>
   <div className="mixFilters">
    <label>Chế độ<select value={f.mode} onChange={e=>change({mode:e.target.value as Filter['mode'],skill:e.target.value==='write'?'parallel':'all',direction:'meaning',count:e.target.value==='match'?6:10})}>{Object.entries(modes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>

    {cards?<label>Chiều luyện<select value={f.direction==='reading'?'meaning':f.direction} onChange={e=>change({direction:e.target.value as Filter['direction']})}><option value="meaning">Nhật → Việt</option><option value="reverse">Việt → Nhật</option></select></label>:
    !pair&&f.mode!=='write'&&<label>Kỹ năng<select value={f.skill} onChange={e=>change({skill:e.target.value as Filter['skill']})}><option value="all">Tất cả</option>{Object.entries(skills).filter(([k])=>k!=='story').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
    <label>Phạm vi<select value={f.scope} onChange={e=>change({scope:e.target.value as Filter['scope']})}><option value="all">Tất cả</option><option value="weak">Cần luyện lại</option><option value="stars">Đã gắn sao</option></select></label>
    <label>{countFieldLabelForMode(f.mode)}<select aria-label={countFieldLabelForMode(f.mode)} value={valid?questions.length:''} onChange={e=>change({count:Number(e.target.value)})}>
     {!valid&&<option value="">Chưa có {unit}</option>}
     {[...new Set([...(pair?[2,3,4,5,6]:[1,2,3,5,10,16,20,30,50]),...(valid?[questions.length]:[])])].sort((a,b)=>a-b).map(k=><option key={k} value={k}>{k} {unit}</option>)}</select></label>
   </div>
   <details className="advanced" open={advanced} onToggle={e=>expand(e.currentTarget.open)}><summary>Bộ lọc{custom?' · Đang lọc':''}</summary>
    <div className="mixFilters">
    {!!srcOpts.length&&<label>Nguồn<select aria-label="Nguồn" value={sf.source} onChange={e=>updateSf({source:e.target.value})}><option value="">Mọi nguồn</option>{srcOpts.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>}
     {!!secOpts.length&&<label>Phần<select aria-label="Phần" value={sf.section} onChange={e=>updateSf({section:e.target.value})}><option value="">Mọi phần</option>{secOpts.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>}
     {!!grpOpts.length&&<label>Nhóm<select aria-label="Nhóm" value={sf.group} onChange={e=>updateSf({group:e.target.value})}><option value="">Mọi nhóm</option>{grpOpts.map(g=><option key={g.key} value={g.key}>{g.label}</option>)}</select></label>}
     <label>Loại kiến thức<select value={f.groups[0]??''} onChange={e=>change({groups:e.target.value?[e.target.value as Group]:[]})}><option value="">Tất cả</option>{Object.entries(subjects).filter(([k])=>k!=='story').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
     {(cards||pair)&&<div><div className="chips"><button type="button" className="pick" aria-pressed={f.direction==='reading'} onClick={()=>change({direction:f.direction==='reading'?'meaning':'reading'})}>Chữ → Cách đọc</button></div></div>}
    </div>
   </details>
   {(hasSourceFilter(sf)||!!f.groups.length)&&<div className="setupChips">
    {activeChips.map(c=><button key={c.field} type="button" onClick={()=>updateSf({[c.field]:''})}>{c.label} ×</button>)}
    {f.groups.map(g=><button key={g} type="button" onClick={()=>change({groups:f.groups.filter(x=>x!==g)})}>{subjects[g]} ×</button>)}
    <button type="button" className="textlink" onClick={()=>{setSf(emptySourceFilter);change({groups:[]})}}>Đặt lại</button>
   </div>}
  </section>
  {runs.filter(r=>r.editions&&r.ended).map(r=><p key={r.id}><Link to={resultPath(r.id)}>Kết quả · {modes[r.filter.mode]} · {new Date(r.updated).toLocaleString('vi-VN')}</Link></p>)}
 </main>
}
