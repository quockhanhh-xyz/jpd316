import {readDraft,writeDraft,drafts} from './practiceDraft.ts'
import {LessonPicker} from './lessonPicker.tsx'
import {officialChoice,practiceChoice} from './choices.ts'
import { useMemo,useState,type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight,CalendarDays,ChevronRight,Clock3,Play,RotateCcw,Star,ListChecks,NotebookPen } from 'lucide-react'
import train from './art/train.svg'
import { useBooks } from './bookContext.tsx'
import { useDrills } from './drillContext.tsx'
import { progress,resumePlace } from './progress.ts'
import { url } from './model.ts'
import { lessonDisplay,firstPlaceOf } from './resumeTarget.ts'
import { useResumeTarget } from './resumeAction.tsx'
import { Row,SearchField,position,fmt,FlipStart,useSessions,useCollections,groups,categories } from './quick.tsx'
import { category } from './studySets.ts'
import { useField } from './navigation.tsx'
import { classifyBookOrigin,searchLibrary } from './librarySearch.ts'
import { counts,directions,planQuiz,quizAnchors,quizRows,type Direction } from './quizPlan.ts'
import { OptionSwitch } from './ui.tsx'
import { standard,type Filter } from './drillPlan.ts'
import { skills,subjects,type Group,type Skill } from './demo/drills.ts'
import { describeSourceFilter,emptySourceFilter,groupOptions,sanitizeFilter,sectionOptions,sourceOptions,type SourceFilter } from './sourceFilters.ts'
import { createRun } from './drillSession.ts'
import { Intake } from './shelf.tsx'
import type { StudyModel } from './pack.ts'

function QuickLink({to,icon,label,count}:{to:string,icon:ReactNode,label:string,count:string}){
 return <Link className="vLine" to={to}>{icon}<span>{label}</span><small>{count}</small><ChevronRight size={16}/></Link>
}
function Update(){
 const {library,stored,access}=useBooks(),[later,hide]=useState(false)
 const changed=library?.lessons.filter(l=>{
  const s=stored.find(b=>b.id===l.id)
  return s&&s.hash!==l.hash&&l.version.localeCompare(s.pack.datasetVersion,'en',{numeric:true})>=0
 })
 if(later||access!=='ready'||!changed?.length)return null
 return <div className="statusBanner noticeText">Có bản cập nhật cho {changed.length} bài.
 <Link className="secondary" to="/import" state={{autoIncluded:true}}>Cập nhật từ bộ có sẵn</Link>
 <button className="textlink" onClick={()=>hide(true)}>Để sau</button></div>
}
function QuickList({practice=false}:{practice?:boolean}){
 const list=useCollections(),sessions=useSessions(),plan=useResumeTarget()
 return <>
 {!practice&&<QuickLink to="/review" icon={<CalendarDays/>} label="Ôn hôm nay" count={fmt(plan.dueCount)+' thẻ'}/>}
 <QuickLink to="/sets" icon={<Star/>} label="Đã gắn sao" count={fmt(list[0].members.length)+' mục'}/>
 <QuickLink to="/sets/wrong" icon={<RotateCcw/>} label="Cần luyện lại" count={fmt(list.at(-1)!.members.length)+' mục'}/>
 <QuickLink to="/sessions" icon={<Clock3/>} label="Phiên đang dở" count={sessions.length+' phiên'}/>
 </>
}
export function Personal({search=false}:{search?:boolean}){
 const {library}=useBooks(),plan=useResumeTarget()
 const m=plan.currentModel,p=plan.primary
 if(search)return <LibraryPage/>
 if(!m)return <main className="vPage"><Intake/></main>
 const info=lessonDisplay(m,library),seen=plan.latestReading?.reading.seen.filter(id=>m.places.has(id)).length??0
 const peek=m.units.filter(x=>x.kind==='word').slice(0,4)
 const lookups=m.units.filter(x=>x.kind==='lookup'&&!x.targets.length)
 const sample=lookups.find(x=>/^[ぁ-ん]+っと$/.test(x.ja))??lookups[0]
 const reading=plan.latestReading?.place
 const selected=m.units.find(x=>x.id===reading?.item)
 const ongoing=['review','drill','flip'].includes(p.kind)
 return <main className="vPage personal">
 <div className="vSpace vHeading"><h1>Hôm nay</h1></div>
 <Update/>
 <div className="vHero">
 <section className="vLand"><img className="vTrain" alt="" src={train}/><div className="vLandText">
 <b>{ongoing?'Phiên đang dở':info.shortNum}</b>
 <h2 lang={ongoing?'vi':'ja'}>{ongoing?p.contextTitle:info.ja.replace(/^Bài \d+ · /,'')}</h2>
 <p>{ongoing?p.contextDetail:selected?<><span lang="ja">{selected.ja}</span> · {groups[category(selected)]}</>:seen?'Đã xem '+seen+' / '+m.units.length+' mục':m.units.length+' mục học'}</p>
 {ongoing&&<small className="vCurrentLesson">Bài đang học · {info.shortNum}</small>}
 <div className="vLearnLinks"><Link data-resume-study="" className="vPrimary" to={p.to} state={p.state}><Play/>{p.label}</Link><LessonPicker current={m.deck.id}/></div></div></section>
 <section className="vPanel vQuick"><h2>Ôn tập</h2><QuickList/></section></div>
 <div className="vSpace vBelow"><h2>Khám phá {info.shortNum}</h2><div className="vTools">
 {(['grammar','kanji'] as const).map(k=><Link key={k} className="vBare" to={url(position(m,undefined,k))}>{groups[k]}</Link>)}</div></div>
 <section className="vPanel vRows">{[...peek,...sample?[sample]:[]].map(x=><Row key={x.id} x={x} m={m}/>)}</section>
 <div className="vFoot"><Link to="/review/backup">Sao lưu và phục hồi</Link><Link to="/data">Dữ liệu trên máy</Link></div>
 </main>
}
function LibraryPage(){
 const {library,models,reading}=useBooks()
 const [query,set]=useField('query',''),[kind,tab]=useField('category',''),[deck,select]=useField('book',''),[limit,more]=useField('limit',20)
 const hits=useMemo(()=>searchLibrary(models,library,{query,deckId:deck}).hits.filter(h=>!kind||category(h.unit)===kind),[models,library,query,kind,deck])
 const n=new Set(hits.map(h=>h.deckId)).size
 return <main className="vPage personal"><div className="vSpace vHeading"><h1>Thư viện</h1><small>{models.length} bài</small></div>
 <Update/>
 <SearchField label="Tìm trong mọi bài" value={query} onChange={q=>{set(q);more(20);if(!q){tab('');select('')}}}/>
 {query.trim()?<>
 <div className="vSpace vPad"><span role="status">{fmt(hits.length)} mục trong {n} bài</span><div className="vTools"><select aria-label="Bài" value={deck} onChange={e=>select(e.target.value)}><option value="">Tất cả bài</option>{models.map(m=><option key={m.deck.id} value={m.deck.id}>{m.book.pack.title}</option>)}</select>
 <select aria-label="Loại kiến thức" value={kind} onChange={e=>tab(e.target.value)}><option value="">Tất cả nhóm</option>{categories.map(k=><option key={k} value={k}>{groups[k]}</option>)}</select></div></div>
 {hits.length?<section className="vPanel vRows">{hits.slice(0,limit).map(h=><div key={h.key} data-result-key={h.key} className="resultRow"><Row m={h.model} x={h.unit} caption={h.lessonLabel+' · '+(h.unit.kind==='lookup'?'Chỉ tra':groups[category(h.unit)])} compound={h.reason.kind==='compound'?h.reason.compound?.text:undefined}/></div>)}</section>:<div className="vEmpty">Không tìm thấy “{query}”. <button className="vBare" onClick={()=>{set('');tab('');select('')}}>Xóa tìm kiếm và bộ lọc</button></div>}
 {hits.length>limit&&<button className="vSoft" onClick={()=>more(limit+20)}>Xem thêm</button>}</>:<div className="vBooks">
 {models.map(m=>{
  const info=lessonDisplay(m,library),r=reading.find(r=>r.id===m.deck.id)
  return <article className="vPanel chapter" key={m.deck.id} data-lesson={info.num}>
   <Link className="lessonName" to={url(r?resumePlace(r,m):firstPlaceOf(m))} state={{resume:true}}>
    <small>{info.shortNum}{classifyBookOrigin(m.book,library).kind==='personal'&&<span className="originBadge personal">Gói cá nhân</span>}</small><b lang="ja">{info.ja.replace(/^Bài \d+ · /,'')}</b><small>{r?.seen.filter(id=>m.places.has(id)).length??0} / {m.units.length} mục đã xem</small></Link>
   <details><summary>Mở nhanh</summary><div className="chapterTabs vTools">{categories.map(k=><Link key={k} to={url(position(m,undefined,k))}>{groups[k]}</Link>)}<Link to={'/practice/'+m.deck.id}>Luyện tập</Link><Link to="/review/cards" state={{deck:m.deck.id}}>Thẻ ôn</Link>
    {m.book.previous&&<Link to="/import" state={{rollback:m.book.stamp}}>Quay lại bản trước</Link>}</div></details></article>
 })}</div>}
 <div className="vFoot"><Link to="/import">Nhập học liệu từ máy</Link><Link to="/review/backup">Sao lưu và phục hồi</Link></div></main>
}
export function PracticeHub(){
 const {models}=useBooks(),plan=useResumeTarget()
 const recent=readDraft('last',drafts.target)
 const [id,set]=useField('practiceLesson',recent?.id??'')
 const [visit,advance]=useField('quizVisit',0)
 const [quizOpen,toggleQuiz]=useField('quizOpen',false)
 const m=models.find(m=>m.deck.id===id)??plan.currentModel
 function selectLesson(id:string){
  const lesson=models.find(x=>x.deck.id===id)
  if(!lesson)return
  set(id);advance(n=>n+1)
  writeDraft('last',drafts.target,{id,stamp:lesson.book.stamp})
 }
 return <main className="vPage"><div className="vSpace vHeading"><h1>Luyện tập</h1><Link className="vBare" to="/mix" onClick={()=>{if(m&&m.deck.id!==recent?.id)selectLesson(m.deck.id)}}>Luyện nhiều bài <ArrowRight/></Link></div>
 <section className="vPanel vNarrow"><h2>Chọn bài</h2>
 {m&&<><select className="vChoose" aria-label="Bài luyện tập" value={m.deck.id} onChange={e=>selectLesson(e.target.value)}>{models.map(b=><option key={b.deck.id} value={b.deck.id}>{b.book.pack.title}</option>)}</select>
 <Quiz key={'quiz-'+m.deck.id} visit={visit} m={m} open={quizOpen} show={toggleQuiz}/><FlipStart key={m.deck.id} rows={m.units.map(x=>({m,x}))} scope={m.deck.id+':all'} label="Thẻ ghi nhớ"/>
 <QuickLink to={'/practice/'+m.deck.id} icon={<NotebookPen/>} label="Luyện một bài" count="5 chế độ"/>
 <Link className="vBare" to={'/errors/'+m.deck.id}>Sổ lỗi</Link></>}
 <QuickList practice/>
 </section></main>
}
const preferenceKey='jpd316:quiz'
function quizPreference():{direction:Direction,count:number}{
 try{
  const saved=JSON.parse(localStorage.getItem(preferenceKey)??'null')
  if(typeof saved?.direction==='string'&&Object.hasOwn(directions,saved.direction)&&counts.includes(saved.count))
   return {direction:saved.direction,count:saved.count}
 }catch{/* Preferences are optional on browsers with storage disabled. */}
 return {direction:'both',count:10}
}
const quizScopes={all:'Cả bài',current:'Mục đang xem',stars:'Đã gắn sao',weak:'Cần luyện lại'}
function Quiz({m,open,show,visit}:{m:StudyModel,visit:number,open:boolean,show:(value:boolean)=>void}){
 const {create,stars,allRuns,errors}=useDrills()
 const {reading}=useBooks()
 const [pref,setPref]=useState(quizPreference)
 const key='quiz:'+m.deck.id+':'+m.book.stamp+':'+visit
 const [scope,chooseScope]=useField<keyof typeof quizScopes>(key+'scope','all')
 const [groups,pick]=useField<Group[]>(key+'groups',[])
 const [skill,chooseSkill]=useField<Skill|'all'>(key+'skill','all')
 const [source,setSource]=useField(key+'source',emptySourceFilter)
 const [expanded,expand]=useField(key+'expanded',false)
 const currentId=reading.find(r=>r.id===m.deck.id)?.place.item
 const item=m.deck.items.find(x=>x.id===currentId)
 const sources=m.book.pack.sources
 const units=useMemo(()=>m.units.filter(x=>x.targets.some(t=>t.checked)),[m])
 const updateSource=(patch:Partial<SourceFilter>)=>setSource(sanitizeFilter({...source,...patch},units,sources))
 const anchors=useMemo(()=>quizAnchors(m,source),[m,source])
 const weak=useMemo(()=>scope==='weak'?[...progress(m.bank,allRuns).weak,...errors.filter(e=>!e.fixed).map(e=>e.key)]:[],[m,scope,allRuns,errors])
 const filter=useMemo<Filter>(()=>({...standard,quiz:true,groups,skill,scope,current:scope==='current'?item?.id:undefined}),[groups,skill,scope,item])
 const rows=useMemo(()=>quizRows(m.bank,filter,stars,weak,anchors),[m,filter,stars,weak,anchors])
 const all=useMemo(()=>quizRows(m.bank),[m])
 const incomplete=m.bank.filter(q=>officialChoice(q)&&q.approved&&!practiceChoice(q)).length
 if(!all.forward.length)return m.bank.some(q=>q.form==='choice'&&q.skill!=='story')?
  <p className="muted">Chưa có câu trắc nghiệm đủ điều kiện. Bạn có thể chọn Thẻ ghi nhớ hoặc đổi bài.</p>:null
 const direction=all.reverse.length?pref.direction:'forward'
 const available=direction==='both'?rows.forward.length+rows.reverse.length:rows[direction].length
 const count=pref.count>=available?0:pref.count
 const active=[
  ...(scope==='all'?[]:[quizScopes[scope]]),
  ...describeSourceFilter(source,units,sources).map(c=>c.label),
  ...groups.map(g=>subjects[g]),...(skill==='all'?[]:[skills[skill]])
 ]
 const save=(next:typeof pref)=>{
  setPref(next)
  try{localStorage.setItem(preferenceKey,JSON.stringify(next))}catch{/* Keep the selection for this visit. */}
 }
 function start(){
  if(!available)return
  const seed=Date.now(),questions=planQuiz(rows,direction,count,seed)
  const contexts=Object.fromEntries(questions.flatMap(q=>{
   const place=anchors&&q.origins?.find(p=>p.anchor===anchors.get(q.itemId))
   return place?[[q.id,place]]:[]
  }))
  create(createRun(questions,{...filter,count},m.deck,seed,undefined,undefined,contexts))
 }
 return <>
  <button className="vLine" aria-expanded={open} onClick={()=>show(!open)}>
   <ListChecks/>Trắc nghiệm<small>{count||available} câu</small><ChevronRight/></button>
  {open&&<section className="quizSetup" aria-label="Thiết lập trắc nghiệm">
   {!!incomplete&&<p role="status">{incomplete} câu chưa có đủ phương án đã xác minh. Bạn vẫn có thể học các mục này bằng thẻ.</p>}
   <fieldset><legend>Chiều luyện tập</legend><div className="quizDirections">
    {(Object.keys(directions) as Direction[]).map(d=><button key={d} aria-pressed={d===direction}
      disabled={d!=='forward'&&!all.reverse.length} onClick={()=>save({...pref,direction:d})}>{directions[d]}</button>)}
   </div></fieldset>
   <fieldset><legend>Số lượng câu</legend><div className="quizCounts">
    {counts.filter(n=>!n||n<available).map(n=><button key={n} aria-pressed={count===n}
      onClick={()=>save({...pref,count:n})}>{n||'Tất cả'}</button>)}
   </div></fieldset>
   <details className="advanced quizFilters" open={expanded} onToggle={e=>expand(e.currentTarget.open)}>
    <summary>Bộ lọc{!!active.length&&' · Đang lọc'}</summary>
    <fieldset><legend>Phạm vi</legend><div className="vTools">
     {(Object.keys(quizScopes) as (keyof typeof quizScopes)[]).map(k=><button key={k} aria-pressed={scope===k}
      disabled={k==='current'&&!item} onClick={()=>chooseScope(k)}>{quizScopes[k]}{k==='current'&&item&&<> <span lang="ja">{item.ja}</span></>}</button>)}
    </div></fieldset>
    <label>Nguồn<select aria-label="Nguồn" value={source.source} onChange={e=>updateSource({source:e.target.value,section:'',group:''})}>
     <option value="">Mọi nguồn</option>{sourceOptions(units,sources).map(o=><option key={o.key} value={o.key}>{o.label}</option>)}
    </select></label>
    <label>Phần<select aria-label="Phần" value={source.section} onChange={e=>updateSource({section:e.target.value,group:''})}>
     <option value="">Mọi phần</option>{sectionOptions(units,source.source,sources).map(o=><option key={o.key} value={o.key}>{o.label}</option>)}
    </select></label>
    <label>Nhóm<select aria-label="Nhóm" value={source.group} onChange={e=>updateSource({group:e.target.value})}>
     <option value="">Mọi nhóm</option>{groupOptions(units,source.source,source.section,sources).map(o=><option key={o.key} value={o.key}>{o.label}</option>)}
    </select></label>
    <fieldset><legend>Loại kiến thức <small>Có thể chọn nhiều</small></legend><div className="vTools">
     {categories.map(k=><button key={k} aria-pressed={groups.includes(k)}
      onClick={()=>pick(groups.includes(k)?groups.filter(x=>x!==k):[...groups,k])}>{subjects[k]}</button>)}
    </div></fieldset>
    <label>Kỹ năng<select aria-label="Kỹ năng" value={skill} onChange={e=>chooseSkill(e.target.value as Skill|'all')}>
     <option value="all">Tất cả kỹ năng phù hợp</option>
     {(Object.keys(skills) as Skill[]).filter(k=>all.forward.some(q=>q.skill===k)).map(k=><option key={k} value={k}>{skills[k]}</option>)}
    </select></label>
   </details>
   {!!active.length&&<div className="quizSelection">
    <div role="status"><strong>{available} câu phù hợp</strong> · {active.join(' · ')}
     {!available?<p>{rows.forward.length?'Hãy chọn Nhật → Việt.':rows.reverse.length?'Hãy chọn Việt → Nhật.':'Thử đổi phạm vi hoặc bỏ bớt điều kiện lọc.'}</p>:
      direction==='both'&&(!rows.forward.length||!rows.reverse.length)&&<p>Chỉ có câu {rows.forward.length?directions.forward:directions.reverse} trong phạm vi này.</p>}
    </div>
    <button className="vBare" onClick={()=>{chooseScope('all');pick([]);chooseSkill('all');setSource(emptySourceFilter)}}>Xóa bộ lọc</button>
   </div>}
   <div className="vSpace">Tự chuyển khi trả lời đúng<OptionSwitch name="auto" label="Tự chuyển khi trả lời đúng"/></div>
   <button className="vPrimary" disabled={!available} onClick={start}>
    {available?<>Bắt đầu {count||available} câu <ArrowRight/></>:'Chưa có câu phù hợp'}
   </button>
  </section>}
 </>
}
