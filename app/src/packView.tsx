import { Dialog } from './overlay.tsx'
import { Row,SearchField,position,AddSet,StarButton,DirectEnroll,FlipStart,groups,categories } from './quick.tsx'
import { category,member } from './studySets.ts'
import { Library,BookOpen } from 'lucide-react'
import { matchUnitWithReason } from './librarySearch.ts'
import { entryNotes,hanName } from './learningText.ts'
import { internal,keep,recall } from './navigation.tsx'
import { ChevronLeft,ChevronRight,SlidersHorizontal } from 'lucide-react'
import { Prepare } from './prepare.tsx'
import { Annotated } from './annotation.tsx'
import { useEffect,useLayoutEffect,useMemo,useState,useRef } from 'react'
import { Link,useLocation,useNavigate,useParams } from 'react-router-dom'
import { OptionSwitch,Segment,useStudy } from './ui.tsx'
import { url } from './model.ts'
import { packFile,placeFor,safe,studyModel,type StudyModel,type Unit,type Pack } from './pack.ts'
import { archived,cardGuard,changes,code,shelf,type Journey } from './books.ts'
import { useBooks } from './bookContext.tsx'
import { useReview } from './reviewContext.tsx'
import { progress,journeyPlace,journeyScopeMissing } from './progress.ts'
import { JourneyPanel } from './journey.tsx'
import { useDrills } from './drillContext.tsx'
import { Enroll } from './enroll.tsx'
import { Personal,AddWord } from './personal.tsx'
import { BatchImport } from './batchImport.tsx'
import { normalizeQuery } from './librarySearch.ts'
import {
computeScopeStats,filterStudyRows,formatKanjiReadings
} from './studyDisplay.ts'
import { groupOptions,primaryRef,sectionOptions,sourceOptions,type PracticeHandoff } from './sourceFilters.ts'
const initialFilters={query:'',status:'',source:'',section:'',group:'',grid:true}

const kinds={word:'Từ vựng',kanji:'Kanji',grammar:'Ngữ pháp',lookup:'Tra cứu',read:'Chỉ đọc'}
const statusOptions=['Sao','Đã xem','Đã trả lời','Chưa trả lời','Đã chọn','Chỉ tra','Còn lỗi','Cần luyện lại'] as const
const first=(p:Pack,a=p.activities[0])=>({...placeFor(p,a.id,a.lines[0].id),tab:'word' as const})

function Gloss({x,pack,matchedCompound}:{x:Unit,pack?:Pack,matchedCompound?:string}){
 const {options:o}=useStudy()
 const kanji=x.kind==='kanji',grammar=x.kind==='grammar'
 const tip=grammar&&x.ja==='〜において／〜における'?'において chỉ nơi diễn ra hành động. における bổ nghĩa cho danh từ.':''
 const {wordNote,extra}=entryNotes(x,tip)
 const focus=x.compounds.find(c=>c.text===matchedCompound)??x.compounds[0]
 function compound(c:Unit['compounds'][number]){
  return <p key={c.text} className="compoundItem" data-compound={c.text} data-matched-compound={c.text===matchedCompound?'true':undefined}>
  <span lang="ja">{c.parts?.map((s,i)=><Segment key={i} part={s}/>)??c.text}{!c.parts&&o.ruby&&'（'+c.read+'）'}</span>
  {o.vi&&<span>{c.meaning}</span>}</p>
 }
 function example(e:Unit['examples'][number],i:number){
  return <div key={i} className="vExample"><span lang="ja">{e.parts?.map((s,j)=><Segment key={j} part={s}/>)??e.ja}</span>{o.vi&&<p>{e.vi}</p>}</div>
 }
 return <div key={x.id} className={'gloss vEntry '+(grammar?'vPattern':kanji?'vLetter':x.kind==='word'?'vWord':'')}>
 <div className="vDefinition">
 <div className="vHeadword">
 <h2 lang="ja">{x.ja}</h2>
 {o.ruby&&x.kana&&x.kana!==x.ja&&<p lang="ja" className="reading">{x.kana}</p>}
 </div>
 {o.vi&&<h3 className="glossMeaning">{x.vi}</h3>}
 {kanji&&<>{o.vi&&hanName(x.han)&&<p>Âm Hán Việt · {hanName(x.han)}</p>}{o.ruby&&formatKanjiReadings(x).map(r=><p key={r.label}>{r.label}{' '}<span lang="ja">{r.value}</span></p>)}</>}
 {grammar&&x.forms.map(f=><p key={f} lang="ja" className="vForm">{f}</p>)}
 {x.kind==='word'&&x.usage&&<p className="vUsage">Cụm dùng · <span lang="ja">{x.usage}</span></p>}
 {tip&&o.vi&&<p>{tip}</p>}
 {focus&&compound(focus)}
 </div>
 <div className="vIllustration">
 {!focus&&x.examples.slice(0,1).map(example)}
 {o.vi&&wordNote&&<p className="vWordNote"><Annotated text={wordNote} pack={pack}/></p>}
 </div>
 {(kanji||x.examples.length>Number(!focus)||o.vi&&extra.length>0||x.wrong)&&<details>
 <summary>Xem thêm</summary>
 {kanji&&<p>Bộ {x.radical} · {x.strokes} nét</p>}
 {x.compounds.filter(c=>c!==focus).map(compound)}
 {x.examples.slice(Number(!focus)).map(example)}
 {o.vi&&extra.map(t=><p key={t}><Annotated text={t} pack={pack}/></p>)}
 {x.wrong&&<p>Tránh dùng <del lang="ja">{x.wrong}</del></p>}
 {x.right&&<p>Nên dùng <b lang="ja">{x.right}</b></p>}
 </details>}
 </div>
}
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
  const part=useLocation().pathname.split('/')[6]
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
  return m?<Reader key={m.deck.id+'/'+(state?.edition??'current')+'/'+part} m={m}/>:<main className="page"><Link to="/library">Chưa có bài này. Mở Thư viện</Link></main>
}
function Reader({m}:{m:StudyModel}){
 const loc=useLocation(),nav=useNavigate(),{reading,mark}=useBooks(),{stars,errors,runs}=useDrills(),{data}=useReview()
 const b=m.book,pack=b.pack,state=loc.state,track=reading.find(t=>t.id===b.id)
 const [rawTab,anchor,id]=loc.pathname.split('/').slice(6)
 const x=m.units.find(u=>u.id===id)
 const tab=x?category(x):categories.find(k=>k===rawTab)??'word'
 const p=useMemo(()=>position(m,x,tab,anchor),[m,x,tab,anchor]),base=url(position(m,undefined,tab)),canonical=url(p)
 const memory='list:'+b.id+':'+b.hash+':'+tab
 const [filters,set]=useState(()=>{
  const saved=recall<typeof initialFilters>(memory)
  if(saved)return saved
  try{
   const raw=JSON.parse(sessionStorage.getItem('jpd316:'+memory)??'null')
   if(raw&&Object.entries(initialFilters).every(([k,v])=>typeof raw[k]===typeof v))
    return {...initialFilters,...raw} as typeof initialFilters
  }catch{/* Tab storage can be disabled. */}
  return initialFilters
 })
 const [draft,open]=useState<typeof initialFilters>(),[pick,select]=useState<string[]>()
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
 const units=useMemo(()=>m.units.filter(u=>category(u)===tab),[m,tab])
 const {query,status,grid,...sf}=filters
 const rows=filterStudyRows({units,query,status,sf,packSources:pack.sources,deckId:b.id,stars,errors,cards:data.cards,...stats})
 const rank=rows.findIndex(u=>u.id===x?.id)
 const scopeStats=computeScopeStats(rows,m.bank)
 const change=(next:typeof filters)=>{
  try{sessionStorage.setItem('jpd316:'+memory,JSON.stringify(next))}catch{/* in-memory fallback */}
  keep(memory,next);keep(memory+':scroll',0);set(next)
  if(list.current)list.current.scrollTop=0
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
  const payload:PracticeHandoff={deckId:b.id,stamp:b.stamp,tab,filter:sf,status,hasQuery:!!query,itemIds:rows.map(u=>u.id),label:pack.title.split(' · ')[0]+' · '+groups[tab],backPath:loc.pathname}
  keep('handoff:'+key,payload)
  nav('/practice/'+b.id,{state:{handoff:key,from:p,backKey:loc.key,backPath:loc.pathname}})
 }
 useLayoutEffect(()=>{
  if(canonical!==loc.pathname){nav(canonical,{replace:true,state});return}
  if(canEdit&&!tools&&!state?.journey)void mark(b,p)
  // Mark the destination once. A refresh of the reading store must not mark it again.
 },[canonical,loc.pathname,b,mark,nav,state,p,canEdit,tools])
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
   keep(memory+':focused',x.id)
   if(!small&&view.clientHeight&&active){
    const v=view.getBoundingClientRect(),r=active.getBoundingClientRect()
    if(r.top<v.top||r.bottom>v.bottom)view.scrollTop+=r.top-v.top-v.height/3
   }
   if(body.current)body.current.scrollTop=0
   if(!small&&view.clientHeight&&active&&state?.row&&!state?.stepping)active.focus({preventScroll:true})
   else if(!state?.stepping||!detail.current?.contains(document.activeElement))detail.current?.focus({preventScroll:true})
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
 },[memory,small,x,state?.row,state?.stepping,state?.resume])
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
 const matched=state?.matchedCompound??(x?matchUnitWithReason(x,normalizeQuery(query))?.compound?.text:undefined)
 const schedule=canEdit&&x&&<DirectEnroll key={'schedule-'+x.id} ids={[b.id+'/'+x.id]}/>
 const options=<button className={small&&x?'vIcon':'vBare'} aria-label="Tùy chọn" onClick={showTools} aria-haspopup="dialog" aria-expanded={tools}>{small&&x?<SlidersHorizontal/>:'Tùy chọn'}</button>
 const filterButton=<button className="vIcon" aria-label="Bộ lọc" title="Bộ lọc" aria-pressed={advanced} onClick={()=>open(filters)}><SlidersHorizontal/></button>
 const jump=path&&!group&&!summary&&canEdit?<button className="vSoft vJump" onClick={()=>valid?void go({...path,index:Math.max(path.index,0)}):showTools()}>
  {!valid?'Kiểm tra nhóm':path.index===path.ids.length?'Xem tổng kết':'Quay lại nhóm'}</button>:null
 return <main className={'vPage vStudy'+(x?' vReading':'')} data-book={b.id}>
 <div className="vSpace vHeading"><h1>{title[0]}{' '}<span lang="ja">{title.slice(1).join(' · ')}</span></h1><Link className="vBare" to="/library"><Library/>Đổi bài</Link></div>
 <div className="vSpace vToolbar"><div className="bookTabs vTabs">{categories.map(k=><Link key={k} to={url(position(m,undefined,k))} className="vTab" aria-current={k===tab?'page':undefined}>{groups[k]}</Link>)}</div>
 {!(small&&x)&&!summary&&<div className="vTools">
 {jump}<span aria-hidden={tools||undefined}>{filterButton}</span>
 {canEdit&&options}
 <FlipStart scope={b.id+':'+tab} rows={rows.map(x=>({m,x}))} label="Ôn thẻ"/></div>}</div>
 {canEdit&&<JourneyPanel m={m} p={p} track={track} visible={tools} go={go} close={closeTools} summaryOpen={summary}>
 <div className="vDisplay">{(['vi','ruby'] as const).map(k=>{
  const label=k==='vi'?'Nghĩa Việt':'Furigana'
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
 <label>Trạng thái<select value={draft.status} onChange={e=>open({...draft,status:e.target.value})}><option value="">Tất cả</option>{statusOptions.map(s=><option key={s} value={s}>{s==='Sao'?'Đã gắn sao':s}</option>)}</select></label>
 <label>Nguồn<select value={draft.source} onChange={e=>open({...draft,source:e.target.value,section:'',group:''})}><option value="">Mọi nguồn</option>{src.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
 {!!secs.length&&<label>Phần<select value={draft.section} onChange={e=>open({...draft,section:e.target.value,group:''})}><option value="">Mọi phần</option>{secs.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>}
 {!!grps.length&&<label>Nhóm<select value={draft.group} onChange={e=>open({...draft,group:e.target.value})}><option value="">Mọi nhóm</option>{grps.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>}
 {tab==='kanji'&&<label><input type="checkbox" checked={draft.grid} onChange={()=>open({...draft,grid:!draft.grid})}/> Dạng lưới</label>}
 <div className="vTools"><button className="vSoft" onClick={()=>open({...initialFilters,query})}>Xóa bộ lọc</button><button className="vPrimary" onClick={()=>{change(draft);open(undefined)}}>Áp dụng</button></div></Dialog>}
 {!summary&&<div className={'vSplit'+(x?' hasDetail':'')}>
 <section className="vIndex vPanel sourcePane">
 <SearchField label="Tìm trong bài" value={query} onChange={v=>change({...filters,query:v})} hint={tab==='kanji'?'Chữ, âm Hán Việt…':'Tìm trong bài…'} count={small&&!advanced?rows.length:undefined}/>
 {!advanced&&!query&&<small className="vCount">{rows.length} mục · {scopeStats.trainable} mục luyện được</small>}
 {(advanced||!!query)&&<div className="vSpace"><small role="status">{scopeStats.summary}</small><button className="vBare" onClick={()=>change(initialFilters)}>Xóa bộ lọc</button></div>}
 <div className={'vItems '+(grid&&tab==='kanji'?'vGrid letterGrid':'wordList')} ref={list}>
 {rows.map(u=><Row key={u.id} m={m} x={u} grid={grid&&tab==='kanji'} selected={x?.id===u.id}
  check={pick?.includes(u.id)} toggle={pick?()=>select(pick.includes(u.id)?pick.filter(k=>k!==u.id):[...pick,u.id]):undefined}
  makeState={{row:true,replace:!!x,backKey:x?state?.backKey:loc.key,backPath:fromOutside??base,returnTo:state?.returnTo,edition:state?.edition,returnQuestion:state?.returnQuestion,anchor:primaryRef(u,sf,pack.sources)?.id}}
  compound={matchUnitWithReason(u,normalizeQuery(query))?.compound?.text}/>)}
 {!rows.length&&<p className="vEmpty">Không có mục phù hợp.</p>}
 </div>
 {!!scopeStats.trainable&&<button className="vBare vPractice" onClick={practice}>Luyện phần này · {scopeStats.trainable} mục · {scopeStats.questions} câu</button>}
 </section>
 <section className="vDetail vPanel" tabIndex={-1} ref={detail} data-item={x?.id}>
 {x?<><div className="vSpace vDetailTop">
 <button className="vBare" onClick={close}><ChevronLeft/>{state?.returnTo?'Quay lại':fromOutside?'Trở về':'Danh sách'}</button>
 <div className="vTools">{schedule}{small&&canEdit&&options}{canEdit&&<AddSet key={x.id} compact members={[member(m,x)]}/>}<StarButton id={b.id+'/'+x.id} name={x.ja}/></div></div>
 <div className="vDetailBody" ref={body}>
 {small&&jump}
 <Gloss x={x} matchedCompound={matched} pack={pack}/>
 {canEdit&&<div className="vStudyActions"><div className="vTools vSchedule">
 {x.targets.some(t=>t.checked)&&<Enroll items={[x.id]} anchor={p.anchor}/>}</div>
 <Personal key={x.id} id={x.id}/>
 {x.targets.some(t=>t.checked)&&<Link className="vBare" state={{from:p,single:true}} to={'/practice/'+b.id} aria-label="Luyện mục này"><span>Luyện<span className="vActionSuffix"> mục này</span></span></Link>}</div>}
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
