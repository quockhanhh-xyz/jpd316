import {useEffect,useState,type RefObject} from 'react'
import {Link,useLocation,useNavigate} from 'react-router-dom'
import {useBooks} from './bookContext.tsx'
import {archived,type Journey,type Reading} from './books.ts'
import {activeUnits,semantic,type StudyModel} from './pack.ts'
import {url,type Place} from './model.ts'
import {useDrills} from './drillContext.tsx'
import {Approve} from './personal.tsx'
import {Enroll} from './enroll.tsx'
import {progress,candidates,studyGroups,stageLabel,journeyFilter,journeyPlace,journeyScopeMissing} from './progress.ts'
import {describeSourceFilter,groupOptions,hasSourceFilter,sanitizeFilter,sectionOptions,sourceOptions,unitMatchesFilter} from './sourceFilters.ts'

const kindLabels:Record<string,string>={word:'Từ vựng',kanji:'Kanji',grammar:'Ngữ pháp'}

export function JourneyPanel({
  m,
  p,
  track,
  open:controlledOpen,
  onOpenChange,
  triggerRef
}:{
  m:StudyModel
  p:Place
  track?:Reading
  open?:boolean
  onOpenChange?:(open:boolean)=>void
  triggerRef?:RefObject<HTMLButtonElement|null>
}){
  const b=m.book,path=track?.journey,pack=b.pack,nav=useNavigate()
  const {mark}=useBooks(),{runs}=useDrills()
  const [localOpen,setLocalOpen]=useState(!!useLocation().state?.start)
  const open=controlledOpen!==undefined?controlledOpen:localOpen
  const show=(next:boolean)=>{
    if(onOpenChange)onOpenChange(next)
    else setLocalOpen(next)
  }
  const [customOpen,setCustomOpen]=useState(false)
  const [activity,set]=useState(p.activity),[group,filter]=useState(''),[source,chooseSource]=useState(''),[section,chooseSection]=useState(''),[kind,chooseKind]=useState('')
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
  const scope={activity,group:sf.group,source:sf.source,section:sf.section,kind}
  const items=candidates(m,stats,scope,mode)
  const ids=chosen??(mode===studyGroups[3]?[]:items.slice(0,size).map(x=>x.id))
  const active=path&&pack.activities.find(a=>a.id===path.activity)
  const pathSf=path?journeyFilter(path):{source:'',section:'',group:''}
  const scopeMissing=!!path&&journeyScopeMissing(m,path)
  const scopeTag=path?[
    ...describeSourceFilter(pathSf,m.units,pack.sources).map(c=>c.label),
    path.kind?kindLabels[path.kind]??path.kind:''
  ].filter(Boolean).join(' · '):''
  const units=path?.ids.flatMap(k=>m.units.filter(x=>x.id===k))??[]
  const summary=progress(m.bank,runs,undefined,path?.token??'legacy-no-token')
  const done=path?.index===path?.ids.length
  const more=path&&done&&!scopeMissing?candidates(m,stats,path,studyGroups[0]).filter(x=>!path.ids.includes(x.id)).slice(0,path.size??5).map(x=>x.id):[]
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
  function reopenPicker(expandCustom=false){
    show(true)
    setCustomOpen(expandCustom)
    set(p.activity);chooseSource('');chooseSection('');filter('');chooseKind('');switchMode(studyGroups[0]);reset()
  }
  function go(j:Journey){
    if(journeyScopeMissing(m,j)){reopenPicker(true);return}
    const v=journeyPlace(m,j)
    if(!v){reopenPicker(true);return}
    const id=j.ids[j.index]
    const visited=id?[...new Set([...j.visited??[],id])]:j.visited
    mark(b,v,false,{...j,visited,stamp:b.stamp});show(false);setCustomOpen(false);ask(false);select(undefined)
    nav(url(v),{replace:!!p.item,state:{journey:true}})
  }
  function start(list:string[],config:{activity:string,group?:string,source?:string,section?:string,kind?:string},n:number){
    const next:Journey={
      activity:config.activity,
      group:config.group??'',
      source:config.source??'',
      ...(config.section?{section:config.section}:{}),
      kind:config.kind??'',
      ids:list,started:Date.now(),token:crypto.randomUUID(),size:n,visited:[],index:-1,stamp:b.stamp
    }
    go(next)
  }
  function reset(){select(undefined);ask(false)}
  return <section className="journey">
    <div className="srsActions">
    {path&&<><b>{active?.title} · {stageLabel(path)}</b>
    {scopeTag&&<small>{scopeTag}</small>}
    {scopeMissing?<>
      <span role="alert" className="warning">Nguồn hoặc phần đã chọn không còn trong bản hiện tại. Hãy chọn lại phạm vi.</span>
      <button type="button" className="primary" onClick={()=>reopenPicker(true)}>Chọn lại phạm vi</button>
    </>:path.stamp!==b.stamp&&!comparison?.same?<>{valid&&<span>Đã đổi phiên bản lưu · {valid.length}/{path.ids.length} mục tương thích. Có thể quay lại bản trước trong Nguồn và mục lục.</span>}
      {!!valid?.length&&active?<button type="button" className="primary" onClick={()=>go({...path,ids:valid,visited:path.visited?.filter(k=>valid.includes(k)),index:path.index<0?-1:valid.filter(id=>path.ids.indexOf(id)<path.index).length,stamp:b.stamp})}>Tiếp tục với mục tương thích</button>:
        valid&&<button type="button" className="primary" onClick={()=>reopenPicker(true)}>Chọn lại phạm vi</button>}</>:<>
      {path.index<path.ids.length&&<button type="button" className="primary" onClick={()=>go({...path,index:path.index+1})}>{path.index<0?'Học mục đầu tiên':path.index+1===path.ids.length?'Tổng kết':'Mục tiếp theo'}</button>}
      <button type="button" className="textlink" onClick={()=>go(path)}>Tiếp tục học</button>
      <Link className="secondary" to={'/practice/'+b.id} state={{only:m.bank.filter(q=>path.ids.includes(q.itemId)).map(q=>q.id),from:p,journey:path.token,topic:path.activity,groupSize:path.ids.length}}>Tự nhớ nhóm này</Link>
    </>}
    <button type="button" className="textlink" onClick={()=>mark(b,p,false,null)}>Kết thúc buổi học</button>
    </>}
    <button ref={triggerRef} type="button" className="secondary" aria-expanded={open} onClick={()=>{if(open){show(false)}else{ask(false);show(true)}}}>{open?'Đóng lựa chọn':'Học mới'}</button>
    </div>
    {open&&<div className="card sheet bookForm" role="region" aria-label="Chọn số mục học"><h2>Chọn số mục học</h2>
      {!items.length&&<p>Đã hết mục phù hợp. Mở Tùy chỉnh để đổi hoạt động hoặc chọn phần cần luyện lại.</p>}
      {replace&&<p role="alert">Bắt đầu buổi học khác sẽ thay điểm dừng của nhóm hiện tại. Các phiên luyện và ghi chú vẫn còn. <button type="button" className="textlink" onClick={()=>ask(false)}>Hủy</button></p>}
      <button type="button" disabled={!ids.length||ids.length>100} className="primary" onClick={()=>path&&!done&&!replace&&!scopeMissing?ask(true):start(ids,scope,size||ids.length)}>{replace?'Học nhóm khác':'Học '+ids.length+' mục tiếp theo'}</button>
      <details className="advanced" open={customOpen} onToggle={e=>setCustomOpen(e.currentTarget.open)}><summary>Tùy chỉnh</summary>
        <label>Tình huống<select value={activity} onChange={e=>{set(e.target.value);filter('');chooseSource('');chooseSection('');reset()}}>{pack.activities.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></label>
        <label>Phạm vi<select value={mode} onChange={e=>{switchMode(e.target.value);reset()}}>{studyGroups.map(s=><option key={s}>{s}</option>)}</select></label>
        <label>Loại kiến thức<select value={kind} onChange={e=>{chooseKind(e.target.value);reset()}}><option value="">Mọi loại</option><option value="word">Từ vựng</option><option value="kanji">Kanji</option><option value="grammar">Ngữ pháp</option></select></label>
        <label>Nguồn<select value={sf.source} onChange={e=>{const next=sanitizeFilter({source:e.target.value,section,group},eligibleUnits,pack.sources);chooseSource(next.source);chooseSection(next.section);filter(next.group);reset()}}><option value="">Theo tình huống</option>{sources.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
        {sf.source&&!!sections.length&&<label>Phần<select value={sf.section} onChange={e=>{const next=sanitizeFilter({source:sf.source,section:e.target.value,group},eligibleUnits,pack.sources);chooseSection(next.section);filter(next.group);reset()}}><option value="">Mọi phần</option>{sections.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>}
        {sf.source&&!!groups.length&&<label>Nhóm<select value={sf.group} onChange={e=>{filter(e.target.value);reset()}}><option value="">Mọi nhóm</option>{groups.map(g=><option key={g.key} value={g.key}>{g.label}</option>)}</select></label>}
        {sf.source&&<small>Đang lọc theo nguồn thay cho tình huống. Đoạn mở đầu giữ tình huống đang chọn.</small>}
        <label>Số mục<input type="number" value={size} min="1" max="100" onChange={e=>{limit(Math.max(0,Math.min(100,Math.floor(Number(e.target.value)))));reset()}}/></label>
        <div className="srsActions">{items.map(x=><button type="button" key={x.id} className="pick" aria-pressed={ids.includes(x.id)} onClick={()=>{ask(false);select(ids.includes(x.id)?ids.filter(id=>id!==x.id):[...ids,x.id])}}>{ids.includes(x.id)?(ids.indexOf(x.id)+1)+' · ':''}{x.ja}</button>)}</div>
      </details>
    </div>}
    {path&&(path.stamp===b.stamp||comparison?.same)&&done&&<div className="sheet card"><h2>Nhóm vừa học</h2><p>{units.map(x=>x.ja).join(' · ')}</p>
      <p>Đã xem trong lượt {path.visited?.length??0} mục · Đã thử {summary.tried.size} câu · Chưa nhớ {summary.unknown.size} · Sai {summary.wrong.size+summary.fixed.size} · Đã sửa {summary.fixed.size}</p>
      {!path.token&&<p>Lượt cũ thiếu mã nhóm. Giữ nguyên lịch sử và chỉ tính riêng các lượt mới có mã.</p>}
      {scopeMissing?<p role="alert">Nguồn hoặc phần đã chọn không còn trong bản hiện tại. <button type="button" className="secondary" onClick={()=>reopenPicker(true)}>Chọn lại phạm vi</button></p>:
        more.length?<button type="button" className="primary" onClick={()=>start(more,{activity:path.activity,group:path.group??'',source:path.source??'',section:path.section,kind:path.kind??''},path.size??5)}>Học {more.length} mục tiếp theo</button>:
        <p>Đã hết mục mới trong phạm vi này. Chọn hoạt động khác hoặc tự nhớ lại nhóm.</p>}
      <Approve units={units} b={b}/><Enroll items={path.ids}/></div>}
  </section>
}
