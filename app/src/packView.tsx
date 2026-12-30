import { Gloss } from './gloss.tsx'
import { Dialog } from './overlay.tsx'
import { Row,SearchField,position,AddSet,StarButton,DirectEnroll,FlipStart,groups,categories } from './quick.tsx'
import {catalogFor,project,lanes,sourceName,type Tab} from './learningCatalog.ts'
import { member } from './studySets.ts'
import {LessonPicker} from './lessonPicker.tsx'
import { BookOpen } from 'lucide-react'
import { matchUnitWithReason } from './librarySearch.ts'
import { internal,keep,recall } from './navigation.tsx'
import { ChevronLeft,ChevronRight,SlidersHorizontal } from 'lucide-react'
import { Prepare } from './prepare.tsx'
import { useEffect,useLayoutEffect,useMemo,useState,useRef } from 'react'
import { Link,useLocation,useNavigate,useParams } from 'react-router-dom'
import { OptionSwitch,useStudy } from './ui.tsx'
import { url } from './model.ts'
import { packFile,placeFor,safe,studyModel,type StudyModel,type Unit,type Pack } from './pack.ts'
import { archived,cardGuard,changes,code,shelf,type Journey } from './books.ts'
import { useBooks } from './bookContext.tsx'
import { useReview } from './reviewContext.tsx'
import { progress,journeyPlace,journeyScopeMissing } from './progress.ts'
import {identity,saveMarker,type StudyRange} from './journeyScope.ts'
import { JourneyPanel } from './journey.tsx'
import { useDrills } from './drillContext.tsx'
import { Enroll } from './enroll.tsx'
import { Personal,AddWord } from './personal.tsx'
import { BatchImport } from './batchImport.tsx'
import { normalizeQuery } from './librarySearch.ts'
import {
computeScopeStats,filterStudyRows
} from './studyDisplay.ts'
import { sanitizeFilter,groupOptions,primaryRef,sectionOptions,sourceOptions,type PracticeHandoff } from './sourceFilters.ts'
const initialFilters={query:'',status:'',source:'',section:'',group:'',grid:true}

const kinds={word:'Từ vựng',kanji:'Kanji',grammar:'Ngữ pháp',lookup:'Tra cứu',read:'Chỉ đọc'}
const statusOptions=['Sao','Đã xem','Đã trả lời','Chưa trả lời','Đã chọn','Chỉ tra','Còn lỗi','Cần luyện lại'] as const
const first=(p:Pack,a=p.activities[0])=>({...placeFor(p,a.id,a.lines[0].id),tab:'word' as const})

type Plan=Awaited<ReturnType<typeof changes>>&{size:number,guard:string,affected:number}
export function ImportPage(){
  const {models,stored,save}=useBooks(),{data}=useReview()
  const [batch,inBatch]=useState(false)
  const [plan,set]=useState<Plan>(),[message,tell]=useState(''),[busy,wait]=useState(false)
  const [choices,choose]=useState<Record<string,string>>({})
  const nav=useNavigate()
  const loc=useLocation()
  const rollback=loc.state?.rollback as string|undefined
  const fromUpdate=!!loc.state?.autoIncluded&&!rollback
  useEffect(()=>{
    const old=models.find(m=>m.book.stamp===rollback)?.book
    if(!old?.previous)return
    void archived(old.previous).then(async prior=>{
      const preview=await changes(prior.pack,old,true)
      const provisional=studyModel(preview.resolve(Object.fromEntries(preview.conflicts.map(c=>[code(c.e),c.e.value]))))
      const affected=data.cards.filter(c=>c.id.startsWith(old.id+'/')&&(!provisional.cards.has(c.id)||provisional.cards.get(c.id)?.blocked)).length
      set({...preview,affected,size:new Blob([JSON.stringify(prior.pack)]).size,guard:cardGuard(data.cards,old.id)})
    }).catch(()=>tell('Không đọc được bản trước.'))
  },[rollback,models,data.cards])
  async function inspect(file:File){
    set(undefined);choose({});tell('');wait(true)
    try{
      const pack=await packFile(file),old=stored.find(b=>b.id===pack.deckId)
      const preview=await changes(pack,old)
      const provisional=studyModel(preview.resolve(Object.fromEntries(preview.conflicts.map(c=>[code(c.e),c.e.value]))))
      const affected=data.cards.filter(c=>c.id.startsWith(pack.deckId+'/')&&(!provisional.cards.has(c.id)||provisional.cards.get(c.id)?.blocked)).length
      set({...preview,affected,size:file.size,guard:cardGuard(data.cards,pack.deckId)})
    }catch(e){tell(e instanceof Error?e.message:'Chọn lại tệp JSON UTF-8.')}
    finally{wait(false)}
  }
  async function commit(v:Plan){
    wait(true)
    try{
      const b=v.resolve(choices)
      const stop=v.old?(await shelf()).reading.find(r=>r.id===b.id)?.place:undefined
      if(await save(b,v.old,v.guard))nav(url(stop??first(b.pack)),{state:{imported:true,resume:!!stop}})
    }catch{tell('Chọn kết quả cho từng xung đột.')}finally{wait(false)}
  }
  const p=plan?.pack,items=p?.items??[],goals=items.flatMap(x=>x.targets)
  const pending=items.filter(x=>!x.targets.some(t=>t.checked))
  const singlePicker=<>
    <p>Chọn một gói học riêng JSON tối đa 12 MiB. Bài sẽ được lưu trong hồ sơ trình duyệt ở địa chỉ này sau khi bạn xác nhận. Không nhập điểm hoặc lịch ôn từ gói.</p>
    <label className="fileBox">Chọn gói học trên máy<input disabled={busy||batch} type="file" accept=".json" onChange={e=>{
      const f=e.target.files?.[0];if(f)void inspect(f);e.target.value=''
    }}/></label>
  </>
  return <main className="page compact book"><div className="kicker">Thư viện · Lưu tại máy</div><h1>{fromUpdate?'Cập nhật học liệu':'Nhập bộ học liệu'}</h1>
    {!fromUpdate&&<p>Chọn một gói học riêng JSON tối đa 12 MiB. Bài sẽ được lưu trong hồ sơ trình duyệt ở địa chỉ này sau khi bạn xác nhận. Không nhập điểm hoặc lịch ôn từ gói.</p>}
    <div className="srsActions"><Link className="textlink" to="/data">Xem danh mục đối chiếu tạm thời</Link><Link className="textlink" to="/review/backup">Sao lưu và phục hồi</Link></div>
    {fromUpdate?<>
      <BatchImport fromUpdate busyOther={busy||!!plan} disable={inBatch} onStart={()=>{set(undefined);tell('')}}/>
      <details className="manualImport"><summary>Nhập một tệp JSON thủ công</summary>{singlePicker}</details>
    </>:<>
      <label className="fileBox">Chọn gói học trên máy<input disabled={busy||batch} type="file" accept=".json" onChange={e=>{
        const f=e.target.files?.[0];if(f)void inspect(f);e.target.value=''
      }}/></label>
      {!rollback&&<BatchImport busyOther={busy||!!plan} disable={inBatch} onStart={()=>{set(undefined);tell('')}}/>}
    </>}
    {busy&&<p role="status">Đang kiểm tra…</p>}{message&&<p role="alert">{message}</p>}
    {plan&&p&&<section className="card sheet">
      <h2>Xem trước · {p.title}</h2><p>v{p.datasetVersion} · {Math.ceil(plan.size/1024)} KiB</p>
      <p>{p.author}</p>
      {(Object.keys(kinds) as Unit['kind'][]).map(k=>{
        const list=items.filter(x=>x.kind===k)
        return !!list.length&&<details key={k}><summary>{kinds[k]} · {list.length} mục</summary><Gloss x={list[0]}/></details>
      })}
      <p>{goals.filter(t=>t.checked).length} câu luyện · {goals.reduce((n,t)=>n+(t.schedule?1+Number(t.reverse):0),0)} mẫu thẻ · {new Set(goals.filter(t=>t.schedule).map(t=>t.equivalent??t.id)).size+goals.filter(t=>t.schedule&&t.reverse).length} mục tiêu ôn riêng · Không tự ghi danh</p>
      <details><summary>{pending.length} mục chỉ tra hoặc chờ kiểm tra</summary>{pending.map(x=><p key={x.id}>{x.ja} · {x.reason||x.targets[0]?.reason}</p>)}</details>
      {plan.same?<p role="status">Đã có cùng nội dung. Giữ nguyên mọi dữ liệu.</p>:plan.old&&<>
        <h3>Cập nhật từ v{plan.old.pack.datasetVersion}</h3>
        <p>{plan.conflicts.length} trường xung đột · {plan.affected} lịch cần kiểm tra nếu giữ sửa riêng. Giữ bản cũ để quay lại. Các mục tiêu đổi nghĩa hoặc biến mất sẽ ngừng ôn, điểm và lịch sử vẫn còn.</p>
        <p>{['Thêm','Thiếu','Giữ nguyên','Sửa nhỏ','Đổi mục tiêu'].map(k=>k+' '+plan.diffs.filter(d=>d.kind===k).length).join(' · ')} · Tách {plan.split.length} · Gộp {plan.merged.length}</p>
        <details><summary>Đối chiếu từng mục</summary>{plan.diffs.map(d=><details key={d.id}><summary>{d.kind} · {d.a?.ja||d.b?.ja} · {d.a?.vi} → {d.b?.vi}</summary><p>Trước · {d.a?.detail} · {d.a?.targets.map(t=>t.answers.join(' / ')).join(' · ')}</p><p>Sau · {d.b?.detail} · {d.b?.targets.map(t=>t.answers.join(' / ')).join(' · ')}</p></details>)}</details>
        {plan.conflicts.map(({e,next})=>{
          const key=code(e),item=items.find(x=>x.id===e.item)!
          const update=(v:string)=>choose({...choices,[key]:v})
          return <div key={key} className="bookForm"><h3>Xung đột · {item.ja} · {e.field}</h3>
            <p>Gốc cũ A · {e.base||'Trống'}</p><p>Gốc mới B · {next||'Trống'}</p><p>Cá nhân C · {e.deleted?'Đã xóa':e.value||'Trống'}</p>
            <div className="srsActions"><button className="secondary" onClick={()=>update(e.value)}>Giữ của tôi</button><button className="secondary" onClick={()=>update(next)}>Nhận bản mới</button></div>
            <label>Kết quả {choices[key]===undefined?'· Chưa chọn':'· Đã chọn'}<input maxLength={4000} value={choices[key]??''} onChange={ev=>update(ev.target.value)}/></label>
          </div>
        })}
      </>}
      <div className="srsActions"><button className="secondary" disabled={busy} onClick={()=>set(undefined)}>Hủy</button>
        {!plan.same&&<button className="primary" disabled={busy||plan.conflicts.some(c=>!safe.safeParse(choices[code(c.e)]).success)} onClick={()=>commit(plan)}>{plan.old?'Xác nhận cập nhật':'Xác nhận nhập'}</button>}</div>
    </section>}
  </main>
}
export function BookPage(){
  const {deck}=useParams()
  return <Prepare id={deck??''}><Study/></Prepare>
}
function Study(){
  const {deck}=useParams(),{models}=useBooks()
  const current=models.find(m=>m.deck.id===deck)
  const {state}=useLocation()
  // The short lesson link opens the vocabulary list. Canonicalizing the
  // address must not remount that same list while a row has keyboard focus.
  const [part='word',,item]=useLocation().pathname.split('/').slice(6)
  const stamp=state?.returnTo&&state.edition
  const [prior,set]=useState<StudyModel>()
  useEffect(()=>{
    if(!stamp||stamp===current?.book.stamp)return
    let active=true
    archived(stamp).then(old=>{if(active&&old.id===deck)set(studyModel(old))}).catch(()=>set(undefined))
    return ()=>{active=false}
  },[stamp,current,deck])
  const m=stamp&&stamp!==current?.book.stamp?prior?.book.stamp===stamp?prior:undefined:current
  if(!m&&stamp)return <main className="page"><Link to={state.returnTo}>Quay lại lời giải</Link></main>
  const catalog=m&&catalogFor(m),unit=catalog?.byId.get(item)
  const tab=unit?catalog!.location(unit).tab:categories.find(k=>k===part)??'word'
  const extra=unit?catalog!.location(unit).extra:state?.extra===true
  return m?<Reader key={m.deck.id+'/'+(state?.edition??'current')+'/'+tab+Number(extra)} m={m} tab={tab} extra={extra}/>:<main className="page"><Link to="/library">Chưa có bài này. Mở Thư viện</Link></main>
}
function Reader({m,tab,extra}:{m:StudyModel,tab:Tab,extra:boolean}){
 const loc=useLocation(),nav=useNavigate(),{reading,mark}=useBooks(),{stars,errors,runs}=useDrills(),{data}=useReview()
 const {options:display}=useStudy()
 const b=m.book,pack=b.pack,state=loc.state,track=reading.find(t=>t.id===b.id)
 const [,anchor,id]=loc.pathname.split('/').slice(6)
 const catalog=catalogFor(m),x=catalog.byId.get(id)
 const current=x&&catalog.concept(x)
 const p=useMemo(()=>position(m,x,tab,anchor),[m,x,tab,anchor]),base=url(position(m,undefined,tab)),canonical=url(p)
 const namespace='list:'+b.id+':'+b.hash+':'
 const memory=namespace+tab+(extra?':extra':'')
 const units=catalog.units(tab,extra)
 const [filters,set]=useState(()=>{
  const saved=recall<typeof initialFilters>(memory)
  if(saved)return saved
  try{
   const raw=JSON.parse(sessionStorage.getItem('jpd316:'+memory)??'null')
   if(raw&&Object.entries(initialFilters).every(([k,v])=>typeof raw[k]===typeof v))
    return {...initialFilters,...raw,query:''} as typeof initialFilters
  }catch{/* Tab storage can be disabled. */}
  return initialFilters
 })
 const [draft,open]=useState<typeof initialFilters>(),[pick,select]=useState<string[]>()
 const picking=state?.studyOptions==='group'
 const tools=!!state?.studyOptions
 const body=useRef<HTMLDivElement>(null),moving=useRef(false)
 const [pending,wait]=useState(false)
 const path=track?.journey,canEdit=!state?.edition&&!state?.returnTo
 const valid=path&&canEdit&&path.stamp===b.stamp&&!journeyScopeMissing(m,path)&&path.ids.every(id=>m.places.has(id))
 const resumed=state?.resume&&!state?.row&&!state?.tabReturn
 const inSession=valid&&(state?.journey===(path.token??true)||resumed)
 const group=inSession&&x&&path.ids[path.index]===x.id?path:undefined
 const summary=!!(inSession&&path.index===path.ids.length&&!x)
 const showTools=()=>nav(loc.pathname,{state:{...state,studyOptions:true}})
 const closeTools=()=>{if(tools)nav(-1)}
 const list=useRef<HTMLDivElement>(null),detail=useRef<HTMLElement>(null)
 const [small,stack]=useState(()=>matchMedia('(max-width:760px)').matches)
 useEffect(()=>{
  const media=matchMedia('(max-width:760px)')
  const sync=()=>stack(media.matches)
  media.addEventListener('change',sync)
  return ()=>media.removeEventListener('change',sync)
 },[])
 const stats=useMemo(()=>progress(m.bank,runs,track),[m,runs,track])
 const {query,status,grid}=filters
 const sf=sanitizeFilter(filters,units,pack.sources)
 const args={model:m,query,status,sf,packSources:pack.sources,deckId:b.id,stars,errors,cards:data.cards,...stats}
 const matchedRows=filterStudyRows({...args,units})
 const view=project(m,matchedRows,stars)
 const rows=view.map(r=>r.unit)
 const studyIds=view.flatMap(r=>r.eligible.map(x=>x.id))
 const rank=view.findIndex(row=>row.key===current?.key)
 const hints=rows.length||!query.trim()&&!status?[]:categories.flatMap(t=>[false,true].flatMap(second=>{
  if(t===tab&&second===extra)return []
  const other=catalog.units(t,second)
  const hits=project(m,filterStudyRows({...args,units:other}))
  if(!hits.length)return []
  return [{t,second,count:hits.length}]
 }))
 function switchList(t:Tab,second:boolean){
  const next=namespace+t+(second?':extra':'')
  const dest=catalog.units(t,second)
  const nextSource=sanitizeFilter(sf,dest,pack.sources)
  const limits={...initialFilters,...nextSource,status:second&&!['Sao','Đã xem','Chỉ tra'].includes(status)?'':status}
  try{sessionStorage.setItem('jpd316:'+next,JSON.stringify(limits))}catch{/* in-memory only */}
  keep(next,{...limits,query})
  keep(next+':scroll',0)
  keep(next+':focused','')
  nav(url(position(m,undefined,t)),{state:{extra:second,focusFilter:true}})
 }
 const scopeStats=computeScopeStats(rows,m.bank)
 const faces=new Set<string>()
 const distinct=new Set<string>()
 for(const row of view){
  const face=row.unit.ja
  if(faces.has(face))distinct.add(face)
  faces.add(face)
 }
 const change=(next:typeof filters)=>{
  try{sessionStorage.setItem('jpd316:'+memory,JSON.stringify({...next,query:''}))}catch{/* Search text stays only in memory. */}
  keep(memory,next);keep(memory+':scroll',0);set(next)
  if(list.current)list.current.scrollTop=0
 }
 function openGroup(whole=false){
  const token=crypto.randomUUID()
  const limits=whole?initialFilters:sf
  const proof:StudyRange={
   context:identity(b.id,b.stamp,token,{kind:tab,...limits}),
   range:whole||!(extra||query||status||sf.source||sf.section||sf.group)?'primary':studyIds
  }
  keep('picker:'+token,proof)
  saveMarker(proof)
  if(whole)change(initialFilters)
  nav(whole?base:loc.pathname,{replace:picking,state:{...(!whole?state:{}),studyOptions:'group',pickerToken:token}})
 }
 function refilter(){
  nav(base,{replace:picking,state:{tabReturn:true,focusFilter:crypto.randomUUID()}})
 }
 const fromOutside=state?.returnTo??(state?.backPath&&!state.backPath.startsWith('/study/')?state.backPath:undefined)
 function close(){
  if((state?.row||fromOutside)&&internal(state?.backKey))nav(-1)
  else nav(fromOutside??base,{replace:true,state:{resume:true,returnQuestion:state?.returnQuestion}})
 }
 const index=group?.index??rank,total=group?.ids.length??rows.length
 const last=index===total-1
 async function go(j:Journey){
  if(moving.current)return
  const id=j.ids[j.index],place=journeyPlace(m,j)
  if(!place||journeyScopeMissing(m,j)||id&&!m.places.has(id))return
  const unit=id?m.units.find(u=>u.id===id):undefined
  const target=position(m,unit,tab,place.anchor)
  const visited=id?[...new Set([...j.visited??[],id])]:j.visited
  moving.current=true;wait(true)
  try{
   if(await mark(b,target,false,{...j,visited,stamp:b.stamp})){
    nav(url(target),{replace:!!x||tools||summary,state:{journey:j.token??true,stepping:!!group,backKey:state?.backKey,backPath:state?.backPath}})
   }
  }finally{moving.current=false;wait(false)}
 }
 function step(delta:number){
  if(index<0||index+delta<0||moving.current)return
  if(group){void go({...group,index:index+delta});return}
  const v=rows[index+delta]
  if(v)nav(url(position(m,v,tab,primaryRef(v,sf,pack.sources)?.id)),{replace:true,state:{...state,journey:undefined,resume:false,stepping:true,matchedCompound:undefined}})
 }
 function practice(){
  const key=crypto.randomUUID()
  const payload:PracticeHandoff={deckId:b.id,stamp:b.stamp,tab,filter:sf,status,hasQuery:!!query,itemIds:studyIds,label:pack.title.split(' · ')[0]+' · '+groups[tab],backPath:loc.pathname}
  keep('handoff:'+key,payload)
  nav('/practice/'+b.id,{state:{handoff:key,from:p,backKey:loc.key,backPath:loc.pathname}})
 }
 const marked=useRef('')
 useLayoutEffect(()=>{
  if(canonical!==loc.pathname){nav(canonical,{replace:true,state});return}
  if(state?.hanCard){
   if(!display.hanViet)nav(-1)
   return
  }
  // An overlay changes the history key, not the learner's place.
  const destination=b.stamp+canonical
  if(canEdit&&!tools&&!state?.journey&&marked.current!==destination){
   marked.current=destination
   void mark(b,p)
  }
 },[canonical,loc.pathname,b,mark,nav,state,p,canEdit,tools,display.hanViet])
 useLayoutEffect(()=>{
  const view=list.current
  if(!view)return
  const target=recall<string>(memory+':focused')
  const active=view.querySelector<HTMLElement>('[aria-current=true]')
  const prior=target&&view.querySelector<HTMLElement>('[data-unit="'+CSS.escape(target)+'"]')
  if(small)window.scrollTo(0,x?0:recall<number>(memory+':scroll')??0)
  else {
   if(x&&window.scrollY)window.scrollTo(0,0)
   view.scrollTop=recall<number>(memory+':scroll')??0
  }
  if(x){
   keep(memory+':focused',active?.dataset.unit??x.id)
   if(!small&&view.clientHeight&&active){
    const v=view.getBoundingClientRect(),r=active.getBoundingClientRect()
    if(r.top<v.top||r.bottom>v.bottom)view.scrollTop+=r.top-v.top-v.height/3
   }
   if(body.current)body.current.scrollTop=0
   if(!small&&view.clientHeight&&active&&state?.row&&!state?.stepping)active.focus({preventScroll:true})
   else if(!state?.stepping||!detail.current?.contains(document.activeElement))detail.current?.focus({preventScroll:true})
  }else if(state?.focusFilter&&!document.querySelector('dialog[open]')){
   document.querySelector<HTMLInputElement>('.vStudy .vSearch input')?.focus()
  }else if(prior){
   prior.focus({preventScroll:true})
   const r=prior.getBoundingClientRect(),bounds=view.getBoundingClientRect()
   if(small?(r.top<0||r.bottom>window.innerHeight-125):(r.top<bounds.top||r.bottom>bounds.bottom))prior.scrollIntoView({block:'nearest'})
  }
  else if(!state?.resume)window.scrollTo(0,0)
  function save(){if(!small||!x)keep(memory+':scroll',small?window.scrollY:view!.scrollTop)}
  const el=small?window:view
  el.addEventListener('scroll',save)
  return ()=>el.removeEventListener('scroll',save)
 },[memory,small,x,state?.row,state?.stepping,state?.resume,state?.focusFilter])
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{
   if(!(e.target instanceof Element)||e.defaultPrevented||e.altKey||e.metaKey||e.shiftKey||e.ctrlKey||e.isComposing||e.keyCode===229||document.querySelector('dialog[open]')||(e.target as Element).closest('input,textarea,select,[contenteditable]'))return
   if(e.key==='Escape'&&x){e.preventDefault();close()}
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    const dir=e.key==='ArrowDown'?1:-1
    const row=(e.target as Element).closest('[data-key]')
    if(row&&list.current?.contains(row)){
     e.preventDefault()
     const links=Array.from(list.current?.querySelectorAll<HTMLElement>('[data-unit]')??[])
     links[links.findIndex(v=>row.contains(v))+dir]?.focus()
    }else if(x&&index>=0&&(e.target===document.body||detail.current?.contains(e.target as Node))){
     e.preventDefault()
     if(!e.repeat||!group||!last)step(dir)
    }
   }
  }
  document.addEventListener('keydown',key)
  return ()=>document.removeEventListener('keydown',key)
 })
 const selected=units.filter(u=>pick?.includes(u.id)).map(u=>member(m,u))
 const src=sourceOptions(units,pack.sources),secs=sectionOptions(units,draft?.source??'',pack.sources),grps=groupOptions(units,draft?.source??'',draft?.section??'',pack.sources)
 const title=pack.title.split(' · ')
 const advanced=!!(sf.source||sf.section||sf.group||status)
 const matched=state?.matchedCompound??(x?matchUnitWithReason(x,normalizeQuery(query),m)?.compound?.text:undefined)
 const schedule=canEdit&&x&&catalog.approved.has(x.id)&&<DirectEnroll key={'schedule-'+x.id} ids={[b.id+'/'+x.id]}/>
 const options=<button className={small&&x?'vIcon':'vBare'} aria-label="Tùy chọn" onClick={showTools} aria-haspopup="dialog" aria-expanded={tools}>{small&&x?<SlidersHorizontal/>:'Tùy chọn'}</button>
 const filterButton=<button className="vIcon" aria-label="Bộ lọc" title="Bộ lọc" aria-pressed={advanced} onClick={()=>open(filters)}><SlidersHorizontal/></button>
 const jump=path&&!state?.focusFilter&&!group&&!summary&&canEdit?<button className="vPrimary vJump" onClick={()=>valid?void go({...path,index:Math.max(path.index,0)}):showTools()}>
  {!valid?'Kiểm tra nhóm':path.index===path.ids.length?'Xem tổng kết':x?'Quay lại nhóm':'Tiếp tục nhóm'}</button>:null
 return <main className={'vPage vStudy'+(x?' vReading':'')} data-book={b.id}>
 <div className="vSpace vHeading"><h1>{title[0]}{' '}<span lang="ja">{title.slice(1).join(' · ')}</span></h1><LessonPicker current={b.id}/></div>
 <div className="vSpace vToolbar"><div className="bookTabs vTabs">{categories.map(k=><Link key={k} to={url(position(m,undefined,k))} className="vTab" aria-current={k===tab?'page':undefined}>{groups[k]}</Link>)}</div>
 {!(small&&x)&&!summary&&<div className="vTools">
 <span aria-hidden={tools||undefined}>{filterButton}</span>
 {canEdit&&options}
 {canEdit&&(jump??(!group&&<button className="vPrimary vStartGroup" aria-hidden={tools||undefined} aria-haspopup="dialog" disabled={!studyIds.length} aria-describedby={studyIds.length?undefined:'tvEmpty'} onClick={()=>openGroup()}>Học mới</button>))}
 <FlipStart scope={b.id+':'+tab} rows={rows.map(x=>({m,x}))} label="Ôn thẻ"/></div>}</div>
 {canEdit&&<JourneyPanel key={picking?state?.pickerToken??'direct':'tools'} refilter={refilter} whole={()=>openGroup(true)} direct={picking?{token:state?.pickerToken,kind:tab,...sf,rows:studyIds,filtered:!!(extra||query||status),label:groups[tab]}:undefined} m={m} p={p} track={track} visible={tools} go={go} close={closeTools} summaryOpen={summary}>
 <div className="vDisplay">{([['vi','Nghĩa Việt'],['ruby','Furigana'],['hanViet','Âm Hán Việt'],['hanVietInList','Hiện trong danh sách']] as const).map(([k,label])=>{
  return <div className="vSpace" key={k}>{label}<OptionSwitch name={k} label={label}/></div>
 })}</div>
 <div className="vTools">
 {filterButton}
 <button className="vSoft" onClick={()=>{
  select([])
  if(x&&(small||!list.current?.clientHeight))nav(base,{replace:true})
  else closeTools()
 }}>Chọn nhiều</button>
 <Link className="vBare" to={'/practice/'+b.id}>Luyện tập</Link>
 <Link className="vBare" to={'/errors/'+b.id}>Sổ lỗi</Link></div>
 <p>Đã xem {stats.seen.size}/{m.units.length} mục · Đã trả lời {stats.answered.size}/{stats.eligible.size} mục luyện được · Cần luyện lại {stats.needs.size} mục</p>
 <AddWord b={b}/>
 </JourneyPanel>}
 {pick&&<div className="vTools vSelection"><AddSet members={selected} onAdded={()=>select(undefined)}/><button className="vBare" onClick={()=>select(undefined)}>Hủy chọn</button></div>}
 {draft&&<Dialog title="Bộ lọc" close={()=>open(undefined)}>
 {catalog.missingWorkbook&&<small>Chưa có nội dung Workbook cho bài này.</small>}
 <label>Trạng thái<select value={draft.status} onChange={e=>open({...draft,status:e.target.value})}><option value="">Tất cả</option>{statusOptions.map(s=><option key={s} value={s}>{s==='Sao'?'Đã gắn sao':s}</option>)}</select></label>
 <label>Nguồn<select value={draft.source} onChange={e=>open({...draft,source:e.target.value,section:'',group:''})}><option value="">Mọi nguồn</option>{src.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
 {!!secs.length&&<label>Phần<select value={draft.section} onChange={e=>open({...draft,section:e.target.value,group:''})}><option value="">Mọi phần</option>{secs.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>}
 {!!grps.length&&<label>Nhóm<select value={draft.group} onChange={e=>open({...draft,group:e.target.value})}><option value="">Mọi nhóm</option>{grps.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>}
 {tab==='kanji'&&<label><input type="checkbox" checked={draft.grid} onChange={()=>open({...draft,grid:!draft.grid})}/> Dạng lưới</label>}
 <div className="vTools"><button className="vSoft" onClick={()=>open({...initialFilters,query})}>Xóa bộ lọc</button><button className="vPrimary" onClick={()=>{change(draft);open(undefined)}}>Áp dụng</button></div></Dialog>}
 {!summary&&<div className={'vSplit'+(x?' hasDetail':'')}>
 <section className="vIndex vPanel sourcePane">
 <div className="vFinder"><div className="vLanes" role="group" aria-label={'Phần '+groups[tab]}>{lanes[tab].map((label,i)=>
  <button key={label} type="button" aria-pressed={extra===!!i} onClick={()=>{if(extra!==!!i)switchList(tab,!!i)}}>{label}</button>)}</div>
 <SearchField label="Tìm trong bài" value={query} onChange={v=>change({...filters,query:v})} hint={small?lanes[tab][Number(extra)]:tab==='kanji'?'Chữ, âm Hán Việt…':tab==='word'?'Từ, nghĩa, âm Hán Việt…':'Tìm trong bài…'} count={small&&!advanced?rows.length:undefined}/></div>
 {!advanced&&!query&&<small className="vCount">{rows.length} {tab==='word'&&!extra?'từ chính':'mục'}{scopeStats.trainable>0&&scopeStats.trainable<rows.length&&' · '+scopeStats.trainable+' mục luyện được'}</small>}
 {(advanced||!!query)&&<div className="vSpace"><small role="status">{extra&&query&&rows.length?lanes[tab][1]+' · '+rows.length+' mục':scopeStats.summary}</small><button className="vBare" onClick={()=>change(initialFilters)}>Xóa bộ lọc</button></div>}
 <div className={'vItems '+(grid&&!extra&&tab==='kanji'?'vGrid letterGrid':'wordList')} ref={list}>
 {rows.map(u=><Row key={u.id} m={m} x={u} grid={grid&&!extra&&tab==='kanji'} selected={rows[rank]===u}
  caption={distinct.has(u.ja)?sourceName(u):undefined}
  check={pick?.includes(u.id)} toggle={pick?()=>select(pick.includes(u.id)?pick.filter(k=>k!==u.id):[...pick,u.id]):undefined}
  makeState={{row:true,replace:!!x,backKey:x?state?.backKey:loc.key,backPath:fromOutside??base,returnTo:state?.returnTo,edition:state?.edition,returnQuestion:state?.returnQuestion,anchor:primaryRef(u,sf,pack.sources)?.id}}
  compound={matchUnitWithReason(u,normalizeQuery(query),m)?.compound?.text}/>)}
 {!rows.length&&<div id="tvEmpty" className="vEmpty">
 <p>{hints.length?'Có kết quả ở phần khác.':'Không có mục phù hợp.'}</p>
 {hints.map(({t,second,count})=><button key={t+Number(second)} className="vSoft" onClick={()=>switchList(t,second)}>
 Xem {count} {t==='grammar'?'mẫu':'mục'} trong {t==='grammar'?'Ngữ pháp':second?lanes[t][1]:groups[t]}</button>)}
 </div>}
 </div>
 {!!rows.length&&!studyIds.length&&<small id="tvEmpty">{scopeStats.locked?'Chưa có câu được duyệt.':rows.length===1?'Mục này chỉ để tra cứu.':'Các mục này chỉ để tra cứu.'}</small>}
 {!!scopeStats.trainable&&<button className="vBare vPractice" onClick={practice}>Luyện phần này · {scopeStats.trainable} {tab==='word'&&scopeStats.trainable===1?'từ':'mục'} · {scopeStats.questions} câu</button>}
 </section>
 <section className="vDetail vPanel" tabIndex={-1} ref={detail} data-item={x?.id}>
 {x?<><div className="vSpace vDetailTop">
 <button className="vBare" onClick={close}><ChevronLeft/>{state?.returnTo?'Quay lại':fromOutside?'Trở về':'Danh sách'}</button>
 <div className="vTools">{schedule}{small&&canEdit&&options}{canEdit&&<AddSet key={x.id} compact members={[member(m,x)]}/>}<StarButton id={b.id+'/'+x.id} name={x.ja} model={m}/></div></div>
 <div className="vDetailBody" ref={body}>
 {small&&jump}
 <Gloss x={x} matchedCompound={matched} pack={pack} model={m}/>
 {!x.targets.length&&<small>Mục này chỉ để tra cứu.</small>}
 {current&&current.members.length>1&&<details key={x.id} className="vSources">
 <summary>Đối chiếu {current.members.length} nguồn{current.members.some(v=>v!==x&&catalog.byId.get(v.id)?.note)?' · Có ghi chú':''}</summary>
 {current.members.map(v=><div key={v.id}>
 {v===x?<strong>{sourceName(v)}</strong>:<Link to={url(position(m,v))} state={{...state,journey:undefined,row:true,backKey:loc.key,backPath:loc.pathname}}>
 {v===current.main&&v.kind==='word'?'Xem từ chính · ':''}{sourceName(v)} · <span lang="ja">{v.ja}</span></Link>}
 {catalog.byId.get(v.id)?.note&&<p>{catalog.byId.get(v.id)?.note}</p>}</div>)}
 </details>}
 {canEdit&&<div className="vStudyActions"><div className="vTools vSchedule">
 {catalog.approved.has(x.id)&&<Enroll items={[x.id]} anchor={p.anchor}/>}</div>
 <Personal key={x.id} id={x.id}/>
 {catalog.approved.has(x.id)&&<Link className="vBare" state={{from:p,single:true}} to={'/practice/'+b.id} aria-label="Luyện mục này"><span>Luyện<span className="vActionSuffix"> mục này</span></span></Link>}</div>}
 </div>
 <div className="vBottom" data-scope={group?'group':'list'}>
 {index>=0?<>
 <button className="vBare" aria-label="Mục trước" disabled={!index} aria-disabled={pending||!index} onClick={()=>step(-1)}><ChevronLeft/>Trước</button>
 <small>{group?'Nhóm ':path?'Danh sách ':''}{index+1} / {total}</small>
 <button className="vSoft" aria-label={last&&group?'Tổng kết':'Mục tiếp theo'} disabled={!group&&last} aria-disabled={pending||(!group&&last)} onClick={()=>step(1)}>{last&&group?'Tổng kết':<>Tiếp<ChevronRight/></>}</button>
 </>:<><small>Ngoài kết quả lọc</small><button className="vSoft" onClick={()=>change(initialFilters)}>Xóa bộ lọc</button></>}
 </div>
 <span role="status" className="sr-only" aria-atomic="true"><span lang="ja">{x.ja}</span> · {index>=0?(group?'Nhóm ':'Mục ')+(index+1)+' / '+total:'Ngoài kết quả lọc'}</span>
 </>:<div className="vEmpty"><BookOpen/><h2>{groups[tab]}</h2>Chọn một mục để xem chi tiết.</div>}
 </section></div>}</main>
}
