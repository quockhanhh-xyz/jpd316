import { useEffect,useState,type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useBooks } from './bookContext.tsx'
import { archived,type Journey,type Reading } from './books.ts'
import { activeUnits,semantic,type StudyModel } from './pack.ts'
import { type Place } from './model.ts'
import { useDrills } from './drillContext.tsx'
import { Enroll } from './enroll.tsx'
import { progress,candidates,studyGroups,stageLabel,journeyFilter,journeyScopeMissing } from './progress.ts'
import { groupOptions,hasSourceFilter,sanitizeFilter,sectionOptions,sourceOptions,unitMatchesFilter } from './sourceFilters.ts'

import { Dialog } from './overlay.tsx'

const kindLabels:Record<string,string>={word:'Từ vựng',kanji:'Kanji',grammar:'Ngữ pháp'}

export function JourneyPanel({
  m,p,track,visible,close,go,summaryOpen,children
}:{
  m:StudyModel
  p:Place
  track?:Reading
  visible:boolean
  close:()=>void
  go:(j:Journey)=>void
  summaryOpen:boolean
  children:ReactNode
}){
  const b=m.book,path=track?.journey,pack=b.pack
  const {mark}=useBooks(),{runs}=useDrills()
  const [open,show]=useState(false)
  const [customOpen,setCustomOpen]=useState(false)
  const [group,filter]=useState(''),[source,chooseSource]=useState(''),[section,chooseSection]=useState(''),[kind,chooseKind]=useState('')
  const [mode,switchMode]=useState<string>(studyGroups[0])
  const [size,limit]=useState(5),[chosen,select]=useState<string[]>()
  const [replace,ask]=useState(false)
  const [compared,check]=useState<{before:string,after:string,ids:string[],same:boolean}>()
  const comparison=compared&&compared.before===path?.stamp&&compared.after===b.stamp?compared:undefined
  const valid=comparison?.ids
  const stats=progress(m.bank,runs,track)
  const eligibleUnits=m.units.filter(x=>stats.eligible.has(x.id)&&(!kind||x.kind===kind))
  const sf=sanitizeFilter({source,section,group},eligibleUnits,pack.sources)
  const sources=sourceOptions(eligibleUnits,pack.sources)
  const sections=sectionOptions(eligibleUnits,sf.source,pack.sources)
  const groups=groupOptions(eligibleUnits,sf.source,sf.section,pack.sources)
  const scope={activity:p.activity,group:sf.group,source:sf.source,section:sf.section,kind}
  const items=candidates(m,stats,{...scope,activity:''},mode)
  const ids=chosen??(mode===studyGroups[3]?[]:items.slice(0,size).map(x=>x.id))
  const active=path&&pack.activities.find(a=>a.id===path.activity)

  const scopeMissing=!!path&&(journeyScopeMissing(m,path)||path.stamp===b.stamp&&path.ids.some(id=>!m.places.has(id)))
  const scopeTag=path?.kind?kindLabels[path.kind]??path.kind:''
  const units=path?.ids.flatMap(k=>m.units.filter(x=>x.id===k))??[]
  const summary=progress(m.bank,runs,undefined,path?.token??'legacy-no-token')
  const done=path?.index===path?.ids.length
  const more=path&&done&&!scopeMissing?candidates(m,stats,{...path,activity:''},studyGroups[0]).filter(x=>!path.ids.includes(x.id)).slice(0,path.size??5).map(x=>x.id):[]
  useEffect(()=>{
    if(!path||path.stamp===b.stamp)return
    let live=true
    const savedSf=journeyFilter(path),bySource=hasSourceFilter(savedSf)
    archived(path.stamp).then(old=>{
      if(!live)return
      const saved=activeUnits(old)
      const ids=path.ids.filter(id=>{
        const x=saved.find(x=>x.id===id),y=m.units.find(u=>u.id===id)
        return x&&y&&x.sense===y.sense&&x.targets.every(t=>y.targets.some(v=>semantic(x,t)===semantic(y,v)))&&
          (!bySource||unitMatchesFilter(y,savedSf,pack.sources))
      })
      check({before:path.stamp,after:b.stamp,ids,same:old.hash===b.hash&&ids.length===path.ids.length})
    }).catch(()=>{if(live)check({before:path.stamp,after:b.stamp,ids:[],same:false})})
    return ()=>{live=false}
  },[path,b.stamp,b.hash,m,pack.sources])
  useEffect(()=>{
    // Returning from a modal must never reuse a previous confirmation.
    if(!visible){ask(false);show(false)}
  },[visible,summaryOpen])
  function reopenPicker(expandCustom=false){
    show(true)
    setCustomOpen(expandCustom)
    chooseSource('');chooseSection('');filter('');chooseKind('');switchMode(studyGroups[0]);reset()
  }
  function start(list:string[],config:{activity:string,group?:string,source?:string,section?:string,kind?:string},n:number){
    const next:Journey={
      activity:config.activity,
      group:config.group??'',
      source:config.source??'',
      ...(config.section?{section:config.section}:{}),
      kind:config.kind??'',
      ids:list,started:Date.now(),token:crypto.randomUUID(),size:n,visited:[],index:0,stamp:b.stamp
    }
    go(next)
    show(false);setCustomOpen(false);reset();switchMode(studyGroups[0])
  }
  function reset(){select(undefined);ask(false)}
  if(!visible&&!summaryOpen)return null
  const panel=<section className="journey">
    <div className="srsActions">
    {path&&<><b>{stageLabel(path)}</b>
    {scopeTag&&<small>{scopeTag}</small>}
    {scopeMissing?<>
      <span role="alert" className="warning">Một số mục hoặc nguồn đã chọn không còn trong bản hiện tại. Hãy chọn lại phạm vi.</span>
      <button type="button" className="primary" onClick={()=>reopenPicker(true)}>Chọn lại phạm vi</button>
    </>:path.stamp!==b.stamp&&!comparison?.same?<>{valid&&<span>Đã đổi phiên bản lưu · {valid.length}/{path.ids.length} mục tương thích. </span>}
      {!!valid?.length&&active?<button type="button" className="primary" onClick={()=>go({...path,ids:valid,visited:path.visited?.filter(k=>valid.includes(k)),index:path.index<0?-1:valid.filter(id=>path.ids.indexOf(id)<path.index).length,stamp:b.stamp})}>Tiếp tục với mục tương thích</button>:
        valid&&<button type="button" className="primary" onClick={()=>reopenPicker(true)}>Chọn lại phạm vi</button>}</>:<>
      {!summaryOpen&&<button type="button" className="primary" onClick={()=>go({...path,index:Math.max(0,path.index)})}>{done?'Xem tổng kết':'Quay lại nhóm'}</button>}
      <Link className="secondary" to={'/practice/'+b.id} state={{only:m.bank.filter(q=>path.ids.includes(q.itemId)).map(q=>q.id),from:p,journey:path.token,topic:path.activity,groupSize:path.ids.length}}>Tự nhớ nhóm này</Link>
    </>}
    <button type="button" className="textlink" onClick={()=>{show(false);reset();void mark(b,p,false,null);close()}}>Kết thúc buổi học</button>
    </>}
    <button type="button" className="secondary" aria-expanded={open} onClick={()=>{if(open){show(false)}else{ask(false);show(true)}}}>{open?'Đóng lựa chọn':'Học mới'}</button>
    </div>
    {open&&<div className="card sheet bookForm" role="region" aria-label="Chọn số mục học"><h2>Chọn số mục học</h2>
      {!items.length&&<p>Đã hết mục phù hợp. Mở Tùy chỉnh để đổi nhóm hoặc chọn phần cần luyện lại.</p>}
      {replace&&<p role="alert">Bắt đầu buổi học khác sẽ thay điểm dừng của nhóm hiện tại. Các phiên luyện và ghi chú vẫn còn. <button type="button" className="textlink" onClick={()=>ask(false)}>Hủy</button></p>}
      <button type="button" disabled={!ids.length||ids.length>100} className="primary" onClick={()=>path&&!done&&!replace?ask(true):start(ids,scope,size||ids.length)}>{replace?'Học nhóm khác':'Học '+ids.length+' mục tiếp theo'}</button>
      <details className="advanced" open={customOpen} onToggle={e=>setCustomOpen(e.currentTarget.open)}><summary>Tùy chỉnh</summary>
        <label>Phạm vi<select value={mode} onChange={e=>{switchMode(e.target.value);reset()}}>{studyGroups.map(s=><option key={s}>{s}</option>)}</select></label>
        <label>Loại kiến thức<select value={kind} onChange={e=>{chooseKind(e.target.value);reset()}}><option value="">Mọi loại</option><option value="word">Từ vựng</option><option value="kanji">Kanji</option><option value="grammar">Ngữ pháp</option></select></label>
        <label>Nguồn<select value={sf.source} onChange={e=>{const next=sanitizeFilter({source:e.target.value,section,group},eligibleUnits,pack.sources);chooseSource(next.source);chooseSection(next.section);filter(next.group);reset()}}><option value="">Mọi nguồn</option>{sources.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
        {sf.source&&!!sections.length&&<label>Phần<select value={sf.section} onChange={e=>{const next=sanitizeFilter({source:sf.source,section:e.target.value,group},eligibleUnits,pack.sources);chooseSection(next.section);filter(next.group);reset()}}><option value="">Mọi phần</option>{sections.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>}
        {sf.source&&!!groups.length&&<label>Nhóm<select value={sf.group} onChange={e=>{filter(e.target.value);reset()}}><option value="">Mọi nhóm</option>{groups.map(g=><option key={g.key} value={g.key}>{g.label}</option>)}</select></label>}
        <label>Số mục<input type="number" value={size} min="1" max="100" onChange={e=>{limit(Math.max(0,Math.min(100,Math.floor(Number(e.target.value)))));reset()}}/></label>
        <div className="srsActions">{items.map(x=><button type="button" key={x.id} className="pick" aria-pressed={ids.includes(x.id)} onClick={()=>{ask(false);select(ids.includes(x.id)?ids.filter(id=>id!==x.id):[...ids,x.id])}}>{ids.includes(x.id)?(ids.indexOf(x.id)+1)+' · ':''}{x.ja}</button>)}</div>
      </details>
    </div>}
    {path&&(path.stamp===b.stamp||comparison?.same)&&summaryOpen&&done&&<div className="sheet card"><h2 tabIndex={-1} ref={el=>{if(el&&document.activeElement===document.body)el.focus({preventScroll:true})}}>Nhóm vừa học</h2><p>{units.map(x=>x.ja).join(' · ')}</p>
      <p>Đã xem trong lượt {path.visited?.length??0} mục · Đã thử {summary.tried.size} câu · Chưa nhớ {summary.unknown.size} · Sai {summary.wrong.size+summary.fixed.size} · Đã sửa {summary.fixed.size}</p>
      {!path.token&&<p>Lượt cũ thiếu mã nhóm. Giữ nguyên lịch sử và chỉ tính riêng các lượt mới có mã.</p>}
      {scopeMissing?<p role="alert">Nguồn hoặc phần đã chọn không còn trong bản hiện tại. <button type="button" className="secondary" onClick={()=>reopenPicker(true)}>Chọn lại phạm vi</button></p>:
        more.length?<button type="button" className="primary" onClick={()=>start(more,{activity:path.activity,group:path.group??'',source:path.source??'',section:path.section,kind:path.kind??''},path.size??5)}>Học {more.length} mục tiếp theo</button>:
        <p>Đã hết mục mới trong phạm vi này. Chọn phạm vi khác hoặc tự nhớ lại nhóm.</p>}
      <Enroll items={path.ids}/></div>}
  </section>
  return summaryOpen?<div className="vPanel vGroup vSummary">{panel}</div>:
    <Dialog title="Tùy chọn" close={close}>{panel}{children}</Dialog>
}
