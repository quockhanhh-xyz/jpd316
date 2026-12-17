import {useEffect,useState} from 'react'
import {Link,useNavigate} from 'react-router-dom'
import {online} from './included.ts'
import {ArrowRight,BookOpen,CalendarDays,LibraryBig} from 'lucide-react'
import {BookList,Intake} from './shelf.tsx'
import {Origins} from './reader.tsx'
import {useBooks} from './bookContext.tsx'
import {useDrills} from './drillContext.tsx'
import {useReview} from './reviewContext.tsx'
import {queue} from './reviewPlan.ts'
import {progress,resumePlace} from './progress.ts'
import {placeFor,type StudyModel} from './pack.ts'
import {url} from './model.ts'
import './personal.css'

// Record the shelf as the first history entry. Explicit hash routes always win.
let enter=online&&!location.hash
if(enter)history.replaceState(history.state,'',location.pathname+location.search+'#/')

function Share(){
  const [message,notify]=useState('')
  async function copy(){
    const link=new URL('./',location.href).href
    try{
      await navigator.clipboard.writeText(link)
      notify('Đã sao chép link học chung.')
    }catch{notify(link)}
  }
  return <div>
    <button className="textlink" onClick={copy}>Sao chép link học</button>
    {message&&<p role="status">{message}</p>}
  </div>
}

export function Personal({search=false}:{search?:boolean}){
  const {library,models,reading,stored}=useBooks(),{runs}=useDrills(),{data,result,now,loaded}=useReview()
  const latest=reading.filter(r=>models.some(m=>m.deck.id===r.id)).sort((a,b)=>b.at-a.at)[0]
  const run=runs.filter(r=>!r.ended&&r.stage!=='done').sort((a,b)=>b.updated-a.updated)[0]
  const session=data.sessions.filter(s=>!s.ended).sort((a,b)=>b.updated-a.updated)[0]
  const current=models.find(m=>m.deck.id===latest?.id)??models.find(m=>m.deck.id===library?.lessons[0].id)??models[0]
  const lessonPath=(m:StudyModel)=>{
    const r=reading.find(x=>x.id===m.deck.id),p=m.book.pack,a=p.activities[0]
    return url(r?resumePlace(r,m):placeFor(p,a.id,a.lines[0].id))
  }
  const due=queue(data,result,now).ready.length
  const review=session&&'/review/run/'+session.id,practice=run&&'/practice/run/'+run.id
  const next=review||(run&&run.updated>(latest?.at??0)?practice:undefined)||(current&&lessonPath(current))
  const navigate=useNavigate()
  useEffect(()=>{
    if(!enter||!loaded)return
    enter=false
    if(!search&&location.hash==='#/'&&next&&!document.querySelector('[role="alert"],.warning')){
      navigate(next,{state:{resume:true}})
    }
  },[loaded,next,navigate,search])
  const changed=library?.lessons.filter(l=>stored.some(b=>b.id===l.id&&b.hash!==l.hash))
  const count=library?.lessons.filter(l=>models.some(m=>m.deck.id===l.id)).length
  return <main className="page personal">
    {search&&<><h1>Tìm trong thư viện</h1><BookList/></>}
    <section className="welcome card">
      <div>
        <div className="kicker"><LibraryBig size={17}/> {online?'Thư viện JPD316':'Thư viện cá nhân'} {library&&' · Bộ '+library.version}</div>
        {!search&&<h1>{library?'Tiếng Nhật trung cấp':'Học liệu đã lưu'}</h1>}
        <p>{library?count+' bài trong bộ · '+library.sources.length+' cuốn sách':models.length+' bài đã lưu'} · {loaded?due+' thẻ có thể ôn':'Đang mở lịch…'}</p>
        {!search&&current&&<p>{review?'Đang ôn theo lịch':next===practice?'Phiên luyện dở · Câu '+(run.cursor+1)+'/'+run.order.length:current.book.pack.title}</p>}
        <div className="srsActions">
          {!search&&next&&loaded&&<Link data-resume-study="" className="primary" to={next} state={{resume:true}}>{latest||run||session?'Học tiếp':current?.deck.id===library?.lessons[0].id?'Bắt đầu Bài 1':'Mở bài'} <ArrowRight size={18}/></Link>}
          {library&&<button className="secondary" onClick={()=>document.getElementById('shelf')?.focus()}><BookOpen size={17}/>Đọc sách</button>}
          {search?<Link className="secondary" to="/">Chọn bài</Link>:<button className="secondary" onClick={()=>document.getElementById('lessons')?.focus()}>Chọn bài</button>}
          <Link className="textlink" to={review||'/review'}><CalendarDays size={17}/>Ôn hôm nay</Link>
        </div>
      </div>
      <div className="quick">
        <Link to={search?'/':'/library'}>{search?'Trang chủ':'Tra từ trong mọi bài'}</Link>
        <Link to="/mix">Tổng ôn nhiều bài</Link>
        <Link to="/again">Cần luyện lại</Link>
        {practice&&<Link to={practice}>Tiếp tục luyện · Câu {run.cursor+1}</Link>}
        {review&&<Link to={review}>Tiếp tục ôn</Link>}
        <Link to="/review/backup">Sao lưu và phục hồi</Link>
        {online&&<Share/>}
      </div>
    </section>
    {online&&<p className="muted">Tiến độ lưu riêng trong trình duyệt này. Hãy <Link className="textlink" to="/review/backup">sao lưu</Link> trước khi đổi máy hoặc xóa dữ liệu.</p>}
    {!!changed?.length&&<div className="srsActions noticeText">{changed.length} bài khác bộ kèm. Giữ bản đang học đến khi bạn quyết định. <Link className="textlink" to="/import">Xem cập nhật có sẵn</Link></div>}
    {library&&<section>
      <h2 id="shelf" tabIndex={-1}>Đọc sách</h2>
      <div className="volumes">{library.sources.map(s=><article key={s.id} className="card volume">
        <div className="spine" aria-hidden="true"><BookOpen size={24}/></div>
        <div><h3>{s.title}</h3><b lang="ja">{s.ja}</b>
        <p>{s.pages.length} trang PDF · {s.note}</p>
        <div className="srsActions">
          <Link className="textlink" to={'/reader/'+s.id+'/1'} state={{back:true}}>Đọc từ đầu <ArrowRight size={15}/></Link>
          <Link className="textlink" to={'/reader/'+s.id+'/'+s.toc} state={{back:true}}>Mục lục</Link>
        </div></div>
      </article>)}</div>
    </section>}
    {!search&&<section>
      <h2 id="lessons" tabIndex={-1}>Chọn bài · {models.length}</h2>
      <div className="course">{models.map(m=>{
        const p=m.book.pack,r=reading.find(x=>x.id===p.deckId)
        const l=library?.lessons.find(x=>x.id===p.deckId)
        const {eligible,remaining}=progress(m.bank,runs,r)
        const answered=eligible.size-remaining.length
        return <article key={p.deckId} className="card chapter" data-lesson={l?.number}>
          <Link to={lessonPath(m)} state={{resume:true}} className="lessonName">
            {l&&<span>{String(l.number).padStart(2,'0')}</span>}
            <div><h3 lang="ja">{l&&l.hash===m.book.hash?l.ja:p.title}</h3>{l&&l.hash===m.book.hash&&l.vi}</div>
          </Link>
          <p>{r||answered?'Đang học':'Chưa học'} · {answered}/{eligible.size} mục đã trả lời · v{p.datasetVersion}</p>
          <progress max={eligible.size||1} value={answered} aria-label="Số mục đã trả lời"/>
          <Origins id={p.deckId}/>
          <div className="srsActions">
            <Link className="textlink" to={lessonPath(m)} state={{resume:true}}>{r?'Học tiếp':'Mở bài'} <ArrowRight size={16}/></Link>
            <Link className="textlink" to={'/practice/'+p.deckId}>Luyện tập</Link>
            <Link className="textlink" to="/review/cards" state={{scope:p.deckId}}>Thẻ ôn</Link>
          </div>
        </article>
      })}</div>
    </section>}
    <details className="card sheet"><summary>Quản lý học liệu và bài thử</summary><Intake trial/></details>
  </main>
}
