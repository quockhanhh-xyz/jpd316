import {catalogFor,flashcards,groupEntries,sourceName} from './learningCatalog.ts'
import { WritingModes } from './writingModes.tsx'
import {formatUnitListReading} from './studyDisplay.ts'
import { entryNotes,hanName } from './learningText.ts'
import { useMemo,useState,useLayoutEffect,useRef,useEffect } from 'react'
import { Link,useLocation,useNavigate,useParams } from 'react-router-dom'
import { Star,Check,CalendarPlus,ChevronLeft,ChevronRight,FolderPlus,Ellipsis,Shuffle,ArrowRightLeft,Pause,Plus,Play,X,Search,Layers } from 'lucide-react'
import { useBooks } from './bookContext.tsx'
import { useStudy } from './ui.tsx'
import { useDrills } from './drillContext.tsx'
import { useReview } from './reviewContext.tsx'
import { activeRun,category,folded,member,type Member,type Flip,type StudySet,type Pending } from './studySets.ts'
import { Dialog } from './overlay.tsx'
import { url,type Place } from './model.ts'
import { placeFor,type StudyModel,type Unit } from './pack.ts'
import { AnswerLookup } from './answerLookup.tsx'
import { readingFor } from './hanAnswer.ts'
import { modes,shuffled,standard,pool,choose,type Filter } from './drillPlan.ts'
import { progress,resumePlace } from './progress.ts'
import { sources,mixedBank } from './mix.ts'
import { createRun } from './drillSession.ts'
import { waitPractice } from './drillStore.ts'
import { runAccessible } from './resumeTarget.ts'
import { quarantine } from './reviewPlan.ts'

export const groups={word:'Từ vựng',grammar:'Ngữ pháp',kanji:'Kanji'}
export type Group=keyof typeof groups
export const categories=Object.keys(groups) as Group[]
export const fmt=(n:number)=>n.toLocaleString('vi-VN')
export type Entry={m:StudyModel,x:Unit}
export function position(m:StudyModel,x?:Unit,tab:Group='word',anchor?:string):Place{
 const p=m.book.pack,a=p.activities[0],places=x?m.places.get(x.id):undefined
 return {...(places?.find(t=>t.anchor===anchor)??places?.[0]??placeFor(p,a.id,a.lines[0].id)),tab:x?category(x):tab}
}
export function useIndex(){
 const {models}=useBooks()
 return useMemo(()=>new Map(models.flatMap(m=>m.units.map(x=>[m.deck.id+'/'+x.id,{m,x}] as const))),[models])
}
export function useCollections(){
 const index=useIndex(),{models}=useBooks(),{stars,sets,allRuns}=useDrills()
 return useMemo(()=>{
  const saved=stars.flatMap(key=>{const e=index.get(key);return e?[member(e.m,e.x)]:[]})
  const weak=models.flatMap(m=>{
   const ids=progress(m.bank,allRuns).needs
   return m.units.filter(x=>ids.has(x.id)).map(x=>member(m,x))
  })
  return [{id:'stars',name:'Đã gắn sao',members:saved},...sets,{id:'wrong',name:'Cần luyện lại',members:weak}]
 },[models,allRuns,sets,stars,index])
}
export function StarButton({id,name,model}:{id:string,name?:string,model?:StudyModel}){
 const {star,stars}=useDrills()
 const [editing,edit]=useState(false)
 const catalog=model&&catalogFor(model),unit=catalog?.byId.get(id.slice(id.indexOf('/')+1))
 const concept=unit&&catalog?.concept(unit)
 const saved=concept&&model?concept.members.filter(x=>stars.includes(member(model,x).key)):[]
 const on=saved.length>0||stars.includes(id)
 const label=(saved.length>1?'Quản lý sao':on?'Bỏ sao':'Gắn sao')+(name?' '+name:'')
 const target=concept&&model?member(model,saved[0]??concept.main).key:id
 return <><button type="button" className="vIcon vStar" aria-pressed={on} title={label} aria-label={label} onClick={()=>saved.length>1?edit(true):star(target)}><Star size={20} fill={on?'currentColor':'none'}/></button>
 {editing&&model&&<Dialog title="Quản lý sao" close={()=>edit(false)}>
 <p>Chọn nguồn cần bỏ sao.</p>
 {saved.map(x=><button key={x.id} className="vBare" onClick={()=>{edit(false);star(member(model,x).key)}}>Bỏ sao · {sourceName(x)}</button>)}
 </Dialog>}</>
}
export function Row({m,x,selected,grid,caption,compound,check,toggle,extra,makeState}:Entry&{selected?:boolean,grid?:boolean,caption?:string,compound?:string,check?:boolean,toggle?:()=>void,extra?:React.ReactNode,makeState?:Record<string,unknown>}){
 const {options:o}=useStudy(),loc=useLocation()
 const key=m.deck.id+'/'+x.id,han=hanName(x.han)
 const match=x.compounds.find(c=>c.text===compound)
 const sound=!match&&o.hanViet&&o.hanVietInList?m.hanViet(x)?.text:undefined
 const reading=match?(o.ruby?match.read:''):formatUnitListReading(x,o.ruby)?.text
 const label=[match?'Từ ghép của '+x.ja:'',caption,x.kind==='read'?'Chỉ đọc':''].filter(Boolean).join(' · ')
 return <div data-key={key} className={'vRow '+(grid?'vCell':x.kind==='grammar'?'vGrammar':'')}>
  {toggle&&<input type="checkbox" checked={check} aria-label={'Chọn '+x.ja} onChange={toggle}/>}
  <Link className="vTerm" data-unit={x.id} data-nav-key={loc.pathname==="/library"?"search-result:"+key:undefined} aria-current={selected?'true':undefined} to={url(position(m,x,category(x),makeState?.anchor as string|undefined))}
   state={{backKey:loc.key,backPath:loc.pathname,matchedCompound:compound,...makeState}} replace={!!makeState?.replace}>
   <span><b lang="ja">{match?.text??x.ja}</b>{sound&&<small className="vHanList" lang="vi">{sound}</small>}{reading&&<small lang="ja">{reading}</small>}{label&&<small>{label}</small>}</span>
   {o.vi&&<span>{match?.meaning??(grid?han||x.vi:x.vi)}</span>}
  </Link>
  <StarButton id={key} name={x.ja} model={m}/>{extra}
 </div>
}
export function SearchField({value,onChange,label='Tìm kiếm',hint='交流する, において, Lưu…',count}:{value:string,onChange:(v:string)=>void,label?:string,hint?:string,count?:number}){
 const input=useRef<HTMLInputElement>(null),[composing,draft]=useState<string>()
 function clear(){draft(undefined);onChange('');input.current?.focus()}
 return <div className="vSearch"><Search size={20}/><input type="search" aria-label={label} ref={input} value={composing??value} placeholder={hint} autoComplete="off"
  onCompositionStart={e=>draft(e.currentTarget.value)} onCompositionEnd={e=>{draft(undefined);onChange(e.currentTarget.value)}}
  onKeyDown={e=>{if(e.key==='Escape'&&!e.nativeEvent.isComposing){e.preventDefault();clear()}}}
  onChange={e=>composing!==undefined?draft(e.target.value):onChange(e.target.value)}/>
  {!value&&count!==undefined&&<small>{fmt(count)} mục</small>}
  {value&&<button className="vIcon" aria-label="Xóa tìm kiếm" onClick={clear}><X size={18}/></button>}
 </div>
}
export function DirectEnroll({ids,batch=false}:{ids:string[],batch?:boolean}){
 const {data,result,send,busy,engine,notice,loaded}=useReview()
 const [tried,set]=useState(false)
 const keys=new Set(ids),existing=new Map(data.cards.map(c=>[c.id,c]))
 const eligible=[...result.values()].filter(t=>!t.hidden&&!t.blocked&&!t.duplicate&&
  (keys.has(t.id.split('/')[0]+'/'+t.item.id)||t.family&&t.places.some(p=>keys.has(p.deck+'/'+p.item))))
 const choices=eligible.filter(t=>!existing.has(t.id)&&t.answer.trim()).map(t=>({id:t.id}))
 if(!eligible.length||!loaded)return null
 const has=eligible.some(t=>{const c=existing.get(t.id);return c&&!quarantine(c,result)})
 if(!choices.length)return has?<span className="vScheduled" role="status" title="Đã có lịch"><Check size={18}/><span className="vScheduleLabel">Đã có lịch</span></span>:null
 return <><button className={batch?'vSoft':'vPrimary'} title="Thêm vào lịch" disabled={busy||!engine} onClick={()=>{set(true);void send({type:'enroll',choices})}}><CalendarPlus size={18}/><span className="vScheduleLabel">Thêm vào lịch{batch?' ('+fmt(choices.length)+' thẻ)':''}</span></button> {batch&&<small>Gắn sao để lưu. Thêm vào lịch để ôn theo ngày.</small>}{tried&&notice&&<p role="alert">{notice}</p>}</>
}
export function SetDialog({close,initial=[],rename,created}:{close:()=>void,initial?:Member[],rename?:StudySet,created?:(id:string)=>void}){
 const {sets,saveSets}=useDrills(),stars=useCollections()[0]
 const [create,start]=useState(!initial.length||!sets.length),[name,set]=useState(rename?.name??''),[include,toggle]=useState(false)
 const [error,tell]=useState(''),[busy,wait]=useState(false)
 async function save(old?:StudySet){
  const n=(old&&!rename?old.name:name.trim())
  if(!n)return tell('Nhập tên bộ học.')
  if(['đã gắn sao','cần luyện lại',...sets.filter(s=>s.id!==old?.id).map(s=>folded(s.name))].includes(folded(n)))return tell('Tên đã có. Chọn tên khác.')
  const ids=[...old?.members??[],...initial,...include?stars.members:[]]
  const row={id:old?.id??crypto.randomUUID(),name:n,rev:(old?.rev??-1)+1,updated:Date.now(),members:[...new Map(ids.map(m=>[m.key,m])).values()]}
  wait(true)
  try{await saveSets({type:'set',set:row});close();created?.(row.id)}catch(e){tell((e as Error).message);wait(false)}
 }
 const title=rename?'Đổi tên bộ':create?'Tạo bộ học':'Thêm vào bộ'
 return <Dialog title={title} close={close}>
  {create?<form onSubmit={e=>{e.preventDefault();void save(rename)}}>
   <label>Tên bộ học<input type="text" maxLength={60} placeholder="Ôn thi giữa kỳ" value={name} onChange={e=>{tell('');set(e.target.value)}}/></label>
   {!rename&&!!stars.members.length&&<label className="vLine"><input type="checkbox" checked={include} onChange={()=>toggle(!include)}/>Thêm {stars.members.length} mục đã gắn sao</label>}
   <button className="vPrimary" disabled={busy}>{rename?'Lưu tên':'Tạo bộ học'}</button>
  </form>:<>
   {sets.map(s=>{const added=initial.every(m=>s.members.some(v=>v.key===m.key));return <button key={s.id} className="vLine" disabled={added||busy} onClick={()=>void save(s)}>{added?<Check/>:<Plus/>}{s.name}</button>})}
   <button className="vPrimary" onClick={()=>start(true)}><Plus/>Tạo bộ học</button>
  </>}{error&&<p role="alert">{error}</p>}
 </Dialog>
}
export function AddSet({members,compact=false,onAdded}:{members:Member[],compact?:boolean,onAdded?:()=>void}){
 const [open,show]=useState(false),[done,finish]=useState(false)
 useEffect(()=>{if(done){const id=setTimeout(()=>finish(false),2200);return ()=>clearTimeout(id)}},[done])
 return <><button className={compact?'vIcon':'vSoft'} title="Thêm vào bộ" aria-label="Thêm vào bộ" disabled={!members.length} onClick={()=>{finish(false);show(true)}}><FolderPlus/>{!compact&&'Thêm vào bộ ('+members.length+')'}</button>
 {open&&<SetDialog initial={members} close={()=>show(false)} created={()=>{finish(true);onAdded?.()}}/>}
 {done&&<span role="status" className="vToast">Đã thêm vào bộ</span>}</>
}
export function FlipStart({rows,scope,label='Ôn ngay'}:{rows:Entry[],scope:string,label?:string}){
 const {flips,saveSets}=useDrills(),nav=useNavigate()
 const old=flips.find(f=>f.scope===scope)
 const [prior,select]=useState<Flip>(),[restart,ask]=useState(false),[busy,wait]=useState(false),[error,tell]=useState('')
 const members=flashcards(rows).map(({x,m})=>member(m,x))
 const changed=prior&&(prior.members.length!==members.length||prior.members.some((v,i)=>v.key!==members[i]?.key||v.sense!==members[i].sense))
 async function start(){
  const f={id:crypto.randomUUID(),scope,rev:0,members,updated:Date.now(),index:0,reverse:false,back:false}
  try{wait(true);await saveSets({type:'flip',flip:f,replace:prior});nav('/flip/'+f.id)}
  catch(e){tell((e as Error).message);wait(false);select(undefined)}
 }
 if(!members.length)return null
 return <><button className={label==='Ôn thẻ'?'vSoft':'vPrimary'} aria-label={label} aria-description={members.length+' thẻ'} disabled={busy} onClick={()=>{ask(false);if(old)select(old);else void start()}}>{label==='Ôn ngay'?<Play/>:<Layers/>}{label}{label==='Ôn thẻ'&&<span className="vDeckSize">{members.length}</span>}</button>
 {prior&&<Dialog title={restart?'Bắt đầu lại?':'Bạn có một phiên đang dở'} close={()=>select(undefined)}>
 {restart?<><p>Phần chưa làm sẽ bị bỏ. Kết quả đã lưu vẫn được giữ.</p><button data-dialog-focus="" onClick={()=>select(undefined)}>Giữ lại</button><button className="vPrimary" disabled={busy} onClick={()=>void start()}>Bắt đầu lại</button></>:<div className="vTools">
 <p>Phiên cũ · Thẻ {prior.index+1}/{prior.members.length}. Danh sách này có {members.length} thẻ.</p>
 <Link className="vPrimary" to={'/flip/'+prior.id}>{changed?'Tiếp tục phiên cũ':'Tiếp tục'}</Link><button className="vSoft" onClick={()=>ask(true)}>{changed?'Bắt đầu danh sách này':'Bắt đầu lại'}</button>
 <Cancel rows={[{kind:'flips',...prior}]} done={()=>select(undefined)}/></div>}
 </Dialog>}{error&&<p role="alert">{error}</p>}</>
}
export function Cancel({rows,done,all=false,menu=false}:{menu?:boolean,rows:Pending[],done?:()=>void,all?:boolean}){
 const [open,ask]=useState(false),[busy,wait]=useState(false),[error,tell]=useState('')
 const {saveSets}=useDrills(),{refresh}=useReview()
 const [snap,set]=useState<Pending[]>([])
 const [expanded,expand]=useState(false)
 const trigger=useRef<HTMLButtonElement>(null)
 const confirm=()=>{
  if(menu){trigger.current?.focus({preventScroll:true});expand(false)}
  set(rows);tell('');ask(true)
 }
 async function drop(){
  wait(true)
  try{
   await waitPractice()
   await saveSets({type:'cancel',rows:snap})
   refresh()
   const bc=typeof BroadcastChannel==='function'?new BroadcastChannel('jpd316-review'):null
   bc?.postMessage('changed');bc?.close()
   ask(false);done?.()
  }catch(e){tell((e as Error).message)}finally{wait(false)}
 }
 return <>{menu?<div className="vSessionOptions" onBlur={e=>{
  if(!e.currentTarget.contains(e.relatedTarget))expand(false)
 }} onKeyDown={e=>{
  if(!expanded)return
  e.stopPropagation()
  if(e.key==='Escape'){e.preventDefault();expand(false);trigger.current?.focus()}
 }}>
 <button className="vIcon" ref={trigger} aria-label="Tùy chọn phiên" aria-expanded={expanded} onClick={()=>expand(!expanded)}><Ellipsis/></button>
 {expanded&&<button className="vBare" onClick={confirm}>Hủy phiên</button>}
 </div>:<button className="vBare" onClick={confirm}>{all?'Hủy tất cả phiên dở ('+rows.length+')':'Hủy phiên'}</button>}
 {open&&<Dialog title={all?'Hủy '+snap.length+' phiên đang dở?':'Hủy phiên này?'} close={()=>ask(false)}>
 <p>Bỏ phần chưa làm? Kết quả đã lưu và lịch ôn vẫn được giữ.</p>
 {error&&<p role="alert">{error}</p>}<div className="vTools"><button data-dialog-focus="" className="vSoft" onClick={()=>ask(false)}>Giữ lại</button><button className="vDanger" disabled={busy} onClick={()=>void drop()}>{all?'Hủy tất cả':'Hủy phiên'}</button></div></Dialog>}</>
}
export function useSessions(){
 const {flips,sets,allRuns}=useDrills(),{models,demo}=useBooks(),{data}=useReview()
 const name=(id:string)=>sets.find(s=>s.id===id)?.name??(id==='stars'?'Đã gắn sao':id==='wrong'?'Cần luyện lại':models.find(m=>m.deck.id===id.split(':')[0])?.book.pack.title??'Bài học thử')
 return [
  ...flips.map(f=>({kind:'flips' as const,id:f.id,rev:f.rev,updated:f.updated,title:'Thẻ ghi nhớ · '+name(f.scope),step:'Thẻ '+(f.index+1)+' / '+f.members.length,to:'/flip/'+f.id})),
  ...allRuns.filter(activeRun).map(r=>({kind:'runs' as const,id:r.id,rev:r.rev,updated:r.updated,title:(r.filter.quiz?'Trắc nghiệm':modes[r.filter.mode])+' · '+(r.filter.collection?name(r.filter.collection):r.editions?Object.keys(r.editions).length+' bài':name(r.questions[0].deckId)),step:(r.filter.mode==='cards'?'Thẻ ':r.filter.mode==='match'?'Cặp ':'Câu ')+(r.filter.mode==='match'?r.matches.length:r.cursor+1)+' / '+r.order.length,to:runAccessible(r,models,demo.id)||r.questions.some(q=>q.skill==='story')?'/practice/run/'+r.id:''})),
  ...data.sessions.filter(s=>!s.ended).map(s=>({kind:'reviewSessions' as const,id:s.id,rev:s.rev,updated:s.updated,title:'Ôn hôm nay',step:data.events.filter(e=>e.session===s.id).reduce((a,e)=>a+(e.type==='grade'?1:-1),0)+' lượt',to:'/review/run/'+s.id}))
 ].sort((a,b)=>b.updated-a.updated)
}
export function SessionsPage(){
 const list=useSessions()
 return <main className="vPage"><div className="vSpace vHeading"><h1>Phiên đang dở</h1>{list.length>1&&<Cancel rows={list} all/>}</div>
 <section className="vPanel vNarrow">{list.map(r=><div key={r.id} className="vSession"><b>{r.title}</b><p>{r.step}</p><div className="vTools">
 {r.to?<Link className="vPrimary" to={r.to}><Play/>Tiếp tục</Link>:<span>Thiếu bài. Phiên vẫn còn.</span>}<Cancel rows={[r]}/></div></div>)}
 {!list.length&&<><p>Không có phiên đang dở.</p><Link className="vPrimary" to="/choose-practice">Luyện tập</Link></>}</section></main>
}
export function FlipPlayer(){
 const {id}=useParams(),{flips}=useDrills()
 const f=flips.find(s=>s.id===id)
 return f?<Face key={id} f={f}/>:<main className="vPage vEmpty">Phiên đã kết thúc. <Link to="/sets">Về Bộ học</Link></main>
}
let turned=false
function showHint(){
 try{return !turned&&!sessionStorage.getItem('jpd316:turned')}catch{return !turned}
}
function Face({f}:{f:Flip}){
 const index=useIndex(),{saveSets,sets}=useDrills(),{options}=useStudy(),nav=useNavigate()
 const {members,index:i,back,reverse}=f
 const m=members[i],entry=index.get(m.key),x=entry?.x
 const [hint,setHint]=useState(showHint)
 const gesture=useRef<{x:number,y:number,drag:boolean}|null>(null)
 const scroll=useRef<HTMLDivElement>(null)
 useLayoutEffect(()=>{
  const box=scroll.current
  if(!box)return
  box.scrollTop=0
  const face=box.querySelector('.vFace')
  if(face)face.scrollTop=0
 },[i,back,reverse,m.key])
 const lock=useRef(false),[error,tell]=useState('')
 async function change(patch:Partial<Flip>,remove=false){
  if(lock.current)return
  lock.current=true
  try{
   await saveSets({type:'flip',flip:{...f,...patch,rev:f.rev+1,updated:Date.now()},remove})
   tell('')
   if(patch.back===true){
    turned=true
    try{sessionStorage.setItem('jpd316:turned','1')}catch{/* In-memory fallback. */}
    setHint(false)
   }
   if(remove)nav('/flip-done',{replace:true})
  }catch(e){tell((e as Error).message)}finally{lock.current=false}
 }
 const next=()=>i===members.length-1?change({},true):change({index:i+1,back:false})
 const flip=()=>change({back:!back})
 const ready=x&&m.sense===x.sense&&x.vi.trim()
 const {models}=useBooks()
 const hv=back&&ready&&entry&&options.hanViet?readingFor(entry.m,entry.x,models):undefined
 const line=hv&&<span className="hvLine" lang="vi">{hv.reading.text}</span>
 const wordNote=back&&ready&&options.vi&&entryNotes(x).wordNote
 useEffect(()=>{
  function onKey(e:KeyboardEvent){
   if(e.defaultPrevented||e.isComposing||e.keyCode===229||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]')||(e.target as Element).closest('input,textarea,select'))return
   if(e.repeat&&[' ','Enter','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();return}
   if(e.key==='Escape')nav('/sessions')
   if(e.key==='ArrowLeft'&&i>0)void change({index:i-1,back:false})
   if(e.key==='ArrowRight')void next()
   if(ready&&e.key===' '&&!(e.target as Element).closest('button,a')){e.preventDefault();void flip()}
  }
  document.addEventListener('keydown',onKey)
  return ()=>document.removeEventListener('keydown',onKey)
 })
 return <main className="vPage vPlayer"><div className="vSpace vHeading"><h2>Thẻ ghi nhớ · {sets.find(s=>s.id===f.scope)?.name??(f.scope==='stars'?'Đã gắn sao':f.scope==='wrong'?'Cần luyện lại':entry?.m.book.pack.title.split(' · ')[0])}</h2>
 <div className="vPause"><Link className="vBare" to="/sessions"><Pause/>Tạm dừng</Link>
 <Cancel menu rows={[{kind:'flips',id:f.id,rev:f.rev}]} done={()=>nav('/sessions',{replace:true})}/></div></div>
 <section className="vPanel vFlash"><div className="vSpace"><b aria-live="polite">{i+1} / {members.length}</b>
 <div className="vTools">
 <button className="vIcon" aria-label="Đảo chiều thẻ" aria-pressed={reverse} onClick={()=>change({reverse:!reverse,back:false})}><ArrowRightLeft/></button>
 <button className="vIcon" aria-label="Trộn thẻ còn lại" disabled={members.length-i<3} onClick={()=>{
  const rest=shuffled(members.slice(i+1),Date.now())
  if(rest[0]===members[i+1])rest.push(rest.shift()!)
  void change({members:[...members.slice(0,i+1),...rest]})
 }}><Shuffle/></button>
 {ready&&<StarButton id={m.key} model={entry?.m}/>}</div></div><progress value={i+1} max={members.length}/>
 <div className="vFaceScroll" ref={scroll}>
 {ready&&x?<><button className={'vFace'+(back?' revealed':'')} aria-pressed={back}
 aria-description={(back?'Đang xem đáp án. ':'Đang xem câu hỏi. ')+'Nhấn Enter hoặc phím cách để lật.'}
 onPointerDown={e=>{gesture.current={x:e.clientX,y:e.clientY,drag:false}}}
 onPointerMove={e=>{
  const start=gesture.current
  if(start&&e.buttons&&Math.hypot(start.x-e.clientX,start.y-e.clientY)>8)start.drag=true
 }}
 onPointerCancel={()=>{if(gesture.current)gesture.current.drag=true}}
 onClick={e=>{
  const selection=window.getSelection()
  if(e.detail&&(gesture.current?.drag||selection&&!selection.isCollapsed&&e.currentTarget.contains(selection.anchorNode)))return
  void flip()
 }}>
 <strong lang={reverse?'vi':'ja'}>{reverse?x.vi:x.ja}</strong>{!reverse&&line}
 {!back&&<small className="vFlipHint" aria-hidden="true">{hint?(matchMedia('(pointer:coarse)').matches?'Chạm':'Nhấp')+' để lật':null}</small>}
 {back&&<span className="vBack"><b lang={reverse?'ja':'vi'}>{reverse?x.ja:x.vi}</b>{reverse&&line}{options.ruby&&x.kana&&x.kana!==x.ja&&<span lang="ja">{x.kana}</span>}
 {x.examples[0]?.ja&&<small lang="ja">{x.examples[0].ja}</small>}
 {wordNote&&<small className="vWordNote">{wordNote}</small>}</span>}</button>
 {hv&&<AnswerLookup key={hv.key} data={hv} separate/>}</>:<p>Mục này đã thay đổi. Kiểm tra lại bộ học.</p>}
 </div>
 <div className="vTools vControls"><button className="vSoft" disabled={!i} onClick={()=>change({index:i-1,back:false})}><ChevronLeft/>Trước</button>
 <button className="vPrimary" onClick={next}>{i===members.length-1?'Hoàn tất':'Tiếp theo'}<ChevronRight/></button></div></section>
 {error&&<p role="alert">{error}</p>}</main>
}
export function SetsPage(){
 const {id='stars'}=useParams(),nav=useNavigate()
 const {models,reading}=useBooks()
 const last=reading.slice().sort((a,b)=>b.at-a.at).find(r=>models.some(m=>m.deck.id===r.id))
 const current=models.find(m=>m.deck.id===last?.id)??models[0]
 const index=useIndex(),collections=useCollections(),{sets,saveSets,create}=useDrills()
 const g=collections.find(s=>s.id===id),custom=sets.find(s=>s.id===id)
 const [modal,show]=useState<{action:'new'|'rename'|'delete',snapshot?:StudySet}>(),[error,tell]=useState('')
 const [deck,select]=useState(''),[kind,tab]=useState('')
 const [skill,chooseSkill]=useState<Filter['skill']>('parallel')
 const [mode,chooseMode]=useState<keyof typeof modes>('guide')
 if(!g)return <main className="vPage"><Link to="/sets">Về Bộ học</Link></main>
 const rows=g.members.flatMap(v=>{const e=index.get(v.key);return e&&e.x.sense===v.sense?[e]:[]})
 const filtered=rows.filter(e=>(!deck||deck===e.m.deck.id)&&(!kind||catalogFor(e.m).location(e.x).tab===kind))
 const shown=groupEntries(filtered),cardCount=flashcards(filtered).length
 const ids=filtered.map(({x,m})=>member(m,x).key)
 const only=filtered.flatMap(({m,x})=>x.targets.map(t=>m.deck.id+'/'+t.id))
 const filter={...standard,only,mode,skill:mode==='write'?skill:'all',count:10,collection:id}
 const used=[...new Set(filtered.map(e=>e.m))]
 const questions=pool(mixedBank(used),filter)
 async function update(set:StudySet,key?:string){
  try{
   await saveSets({type:'set',set:{...set,updated:Date.now(),rev:set.rev+1,members:set.members.filter(v=>v.key!==key)},remove:!key})
   if(!key)nav('/sets')
  }catch(e){tell((e as Error).message)}finally{show(undefined)}
 }
 function practice(){
  const selected=choose(questions,filter,Date.now())
  const run=createRun(selected,filter,used[0].deck,Date.now())
  run.editions=sources(selected,used);create(run)
 }
 const from=[...new Set(rows.map(e=>e.m))]
 return <main className="vPage"><div className="vSpace vHeading"><h1>Bộ học</h1><button className="vPrimary" onClick={()=>show({action:'new'})}><Plus/>Tạo bộ học</button></div>
 <div className="vSets"><aside className="vPanel">{collections.map(c=><Link key={c.id} className="vLine" aria-current={id===c.id?'page':undefined} to={'/sets/'+c.id}>{c.id==='stars'?<Star/>:<Layers/>}{c.name}<small>{c.members.length}</small></Link>)}</aside>
 <section className="vPanel vGroup"><div className="vSpace"><h2>{g.name}</h2>{custom&&<div className="vTools"><button className="vBare" onClick={()=>show({action:'rename',snapshot:custom})}>Đổi tên bộ</button><button className="vBare" onClick={()=>show({action:'delete',snapshot:custom})}>Xóa bộ</button></div>}</div>
 {error&&<p role="alert">{error} <Link to="/sessions">Xem phiên dở</Link></p>}
 {rows.length<g.members.length&&<p>{g.members.length-rows.length} mục đã thay đổi hoặc tạm thiếu.</p>}
 {filtered.length!==cardCount&&<small>{filtered.length} mục gốc · {cardCount} thẻ</small>}
 {rows.length?<><div className="vTools vPad"><FlipStart rows={filtered} scope={id}/><DirectEnroll ids={ids} batch/>
 <details><summary>Bộ lọc</summary><select aria-label="Bài" value={deck} onChange={e=>select(e.target.value)}><option value="">Tất cả bài</option>{from.map(m=><option key={m.deck.id} value={m.deck.id}>{m.book.pack.title}</option>)}</select>
 <select aria-label="Nhóm" value={kind} onChange={e=>tab(e.target.value)}><option value="">Tất cả nhóm</option>{categories.map(k=><option key={k} value={k}>{groups[k]}</option>)}</select></details></div>
 <details><summary>Luyện có chấm</summary><div className="vTools vPad">
 <select aria-label="Chế độ" value={mode} onChange={e=>chooseMode(e.target.value as keyof typeof modes)}>{Object.entries(modes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
 {mode==='write'&&<WritingModes skill={skill} onChange={chooseSkill}/>}
 <span>{ids.length} mục · {questions.length} câu khả dụng</span>
 {questions.length>=(mode==='match'?2:1)?<button className="vSoft" onClick={practice}>Bắt đầu {Math.min(mode==='match'?6:10,questions.length)} {mode==='match'?'cặp':'câu'}</button>:<p>Chưa đủ câu phù hợp. Hãy dùng Ôn ngay.</p>}</div></details>
 {id==='wrong'&&<Link className="vBare" to="/again">Xem lỗi theo bài</Link>}
 {!filtered.length&&<button className="vSoft" onClick={()=>{tab('');select('')}}>Xóa bộ lọc</button>}
 {shown.map(({m,x,matched})=>{const key=m.deck.id+'/'+x.id;return <Row key={key} m={m} x={x} caption={m.book.pack.title.split(' · ')[0]} extra={custom&&(matched.length>1?<details><summary>{matched.length} nguồn</summary>{matched.map(v=><button key={v.id} className="vBare" onClick={()=>update(custom,member(m,v).key)}>Bỏ · {sourceName(v)}</button>)}</details>:<button className="vIcon" aria-label={'Bỏ khỏi bộ '+x.ja} onClick={()=>update(custom,key)}><X/></button>)}/>})}
 </>:<div className="vEmpty"><p>{id==='stars'?'Chọn ☆ cạnh từ muốn ôn.':id==='wrong'?'Bạn chưa có mục cần luyện lại.':'Chọn “Thêm vào bộ” khi xem mục học.'}</p>
 {id==='wrong'?<Link className="vSoft" to="/choose-practice">Luyện tập</Link>:<>
 {id==='stars'&&current&&<Link className="vSoft" to={last?url(resumePlace(last,current)):'/study/'+current.deck.id} state={{resume:true}}>Mở {current.book.pack.title.split(' · ')[0]}</Link>}
 <Link className="vBare" to="/library">Mở thư viện</Link></>}</div>}
 </section></div>
 {(modal?.action==='new'||modal?.action==='rename')&&<SetDialog close={()=>show(undefined)} rename={modal.snapshot} created={id=>nav('/sets/'+id)}/>}
 {modal?.action==='delete'&&modal.snapshot&&<Dialog title={'Xóa bộ “'+modal.snapshot.name+'”?'} close={()=>show(undefined)}><p>Bộ có {modal.snapshot.members.length} mục. Nội dung gốc, sao, lỗi và lịch ôn vẫn được giữ.</p><div className="vTools"><button className="vSoft" onClick={()=>show(undefined)}>Giữ lại</button><button className="vDanger" onClick={()=>update(modal.snapshot!)}>Xóa bộ</button></div></Dialog>}
 </main>
}
