import {latestPractice} from './practiceDraft.ts'
import {useLayoutEffect,useRef,useState} from 'react'
import {Link,useLocation,useNavigate} from 'react-router-dom'
import {Check,ChevronDown,Search} from 'lucide-react'
import {Dialog} from './overlay.tsx'
import {useBooks} from './bookContext.tsx'
import {firstPlaceOf,lessonDisplay} from './resumeTarget.ts'
import {resumePlace} from './progress.ts'
import {url} from './model.ts'

export function LessonPicker({current,practice=false}:{current:string,practice?:boolean}){
 const loc=useLocation(),nav=useNavigate()
 const {models,reading,library}=useBooks()
 const open=!!loc.state?.lessonPicker
 if(!models.length)return null
 return <>
  <button className="vChange" type="button" aria-haspopup="dialog" aria-expanded={open}
   onClick={()=>nav(loc.pathname+loc.search,{state:{...loc.state,lessonPicker:loc.key}})}>Đổi bài<ChevronDown size={17}/></button>
  {open&&<Dialog title="Đổi bài" close={()=>nav(-1)}>
   <Choices current={current} practice={practice} entries={models.map(m=>{
    const r=reading.find(row=>row.id===m.deck.id)
    const info=lessonDisplay(m,library)
    return {id:m.deck.id,label:info.shortNum,num:info.num,ja:info.ja.replace(/^Bài \d+ · /,''),
     seen:r?.seen.filter(id=>m.places.has(id)).length,total:m.units.length,
     to:practice?'/practice/'+m.deck.id:url(r?resumePlace(r,m):firstPlaceOf(m))}
   })}/>
  </Dialog>}
 </>
}

type Choice={id:string,label:string,num:number,ja:string,seen?:number,total:number,to:string}
function Choices({entries,current,practice}:{entries:Choice[],current:string,practice:boolean}){
 const [query,search]=useState('')
 const input=useRef<HTMLInputElement>(null),list=useRef<HTMLDivElement>(null)
 const nav=useNavigate()
 const q=query.normalize('NFKC').toLocaleLowerCase('vi').trim()
 const number=q.match(/^(?:b[aà]i\s*)?0*(\d+)$/)
 const rows=entries.filter(x=>number?x.num===Number(number[1]):(x.label+' '+x.ja).normalize('NFKC').toLocaleLowerCase('vi').includes(q))
 useLayoutEffect(()=>{
  const box=list.current
  if(!box)return
  box.scrollTop=0
  if(!q)box.querySelector('[aria-current]')?.scrollIntoView({block:'nearest'})
 },[q])
 return <>
  <div className="vFindLesson"><Search size={18}/><input data-dialog-focus="" ref={input} type="text" aria-label="Tìm bài" autoComplete="off" placeholder="Số bài hoặc tên tiếng Nhật" value={query} onChange={e=>search(e.target.value)}/></div>
  <div className="vLessons" ref={list}>
   {rows.map(x=><Link className="vLesson" aria-current={x.id===current?'true':undefined} key={x.id}
    to={x.to} replace state={practice?{switchDraft:latestPractice(x.id)}:{resume:true}}
    onClick={e=>{if(current===x.id&&practice){e.preventDefault();nav(-1)}}}>
    <strong>{x.label}</strong><span lang="ja">{x.ja}</span>
    <small>{x.id===current&&<b><Check size={16}/>{practice?'Đang chọn':'Đang học'}</b>}{!!x.seen&&<span>{x.seen}/{x.total} mục đã xem</span>}</small>
   </Link>)}
   {!rows.length&&<div className="vEmpty"><p role="status">Không tìm thấy bài phù hợp.</p>
    <button className="vSoft" onClick={()=>{search('');input.current?.focus()}}>Xóa tìm kiếm</button></div>}
  </div>
  <Link className="vBare" to="/library" replace>Mở Thư viện</Link>
 </>
}
