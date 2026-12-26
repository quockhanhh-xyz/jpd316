import {AnswerLookup} from './answerLookup.tsx'
import {scheduledReading} from './hanAnswer.ts'
import {useStudy} from './ui.tsx'
import {Sun,Moon} from 'lucide-react'
import { Cancel,StarButton } from './quick.tsx'
import { Navigate } from 'react-router-dom'
import { useMemo,useEffect,useLayoutEffect,useRef,useState } from 'react'
import { Link,useNavigate,useParams } from 'react-router-dom'
import { ArrowRight,CheckCircle2,CircleHelp,Eye,Pause,SkipForward,Undo2,X } from 'lucide-react'
import { grades,predict,ratings,type RatingValue } from './scheduler.ts'
import { labelsSrs } from './reviewCards.ts'
import { effective,phase,queue,time,timing,type SessionSrs } from './reviewPlan.ts'
import { useBooks } from './bookContext.tsx'
import { Notice,useReview } from './reviewContext.tsx'
import { BackReview,Explanation,NextTime } from './review.tsx'
import { formatReviewCompleteHeading } from './practiceDisplay.ts'

function shortInterval(ms:number){
  const mins=Math.max(1,Math.round(ms/60000))
  if(mins<60)return mins+' phút'
  if(mins<1440)return Math.round(mins/60)+' giờ'
  return Math.round(mins/1440)+' ngày'
}
function SessionView({s,focusOnEnd=false}:{s:SessionSrs,focusOnEnd?:boolean}){
  const {result,data,now,send,busy,engine,notice}=useReview()
  const {options,toggle}=useStudy()
  const {models}=useBooks()
  const navigate=useNavigate()
  const [draft,setDraft]=useState('')
  const [clock,tick]=useState(now)
  const [helpOpen,setHelpOpen]=useState(false)
  const helpDialogRef=useRef<HTMLDialogElement>(null)
  const helpBtnRef=useRef<HTMLButtonElement>(null)
  const bodyScrollRef=useRef<HTMLDivElement>(null)
  const focusedResultOnce=useRef(false)
  useEffect(()=>{
    if(!s.back)return
    tick(Date.now())
    const id=setInterval(()=>tick(Date.now()),1000)
    return ()=>clearInterval(id)
  },[s.back,now])
  useEffect(()=>{
    const dlg=helpDialogRef.current
    if(!dlg)return
    if(helpOpen){
      if(!dlg.open)dlg.showModal()
    }else if(dlg.open){
      dlg.close()
      helpBtnRef.current?.focus()
    }
  },[helpOpen])
  const preview=s.back?clock:now
  const composing=useRef(false),imePointer=useRef(false)
  const focus=useRef<HTMLHeadingElement>(null)
  const q=useMemo(()=>queue(data,result,now,s),[data,result,now,s])
  const pending=useMemo(()=>queue(data,result,now),[data,result,now])
  const c=q.ready.find(c=>c.id===s.current&&c.rev===s.cardRev)
  const t=c&&result.get(c.id)
  const events=useMemo(()=>effective(data.events).filter(e=>e.session===s.id),[data.events,s.id])
  const undo=()=>send({type:'undo',session:s})
  const flip=()=>!composing.current&&send({type:'flip',session:s})
  const grade=(rating:RatingValue)=>!composing.current&&send({type:'grade',session:s,rating})
  const undoButton=s.undo&&<button type="button" className="textlink undo" aria-label="Hoàn tác lần chấm gần nhất" disabled={busy} onClick={undo}><Undo2 size={17}/>Hoàn tác</button>
  const sync=useRef(false)
  useEffect(()=>{
    if(!s.ended&&!c&&!sync.current&&!busy&&engine){
      sync.current=true
      void send({type:'sync',session:s})
    }
  },[s,c,busy,engine,send])
  const ready=!!engine
  useLayoutEffect(()=>{
    if(s.ended){
      if(focusOnEnd&&!focusedResultOnce.current){
        focusedResultOnce.current=true
        focus.current?.focus({preventScroll:true})
      }
      return
    }
    const frame=bodyScrollRef.current??focus.current?.closest('.srsCard')
    if(ready&&frame&&!composing.current){
      focus.current?.focus({preventScroll:true})
      frame.scrollTop=0
    }
  },[ready,s.ended,focusOnEnd])
  useLayoutEffect(()=>{
    if(s.back&&!s.ended&&document.activeElement===document.body)focus.current?.focus({preventScroll:true})
  },[s.back,s.ended])
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.defaultPrevented||e.isComposing||e.keyCode===229||composing.current||e.altKey||e.metaKey||e.shiftKey||
        (e.target instanceof Element&&e.target.closest('input,select,button,textarea,a,summary,dialog,[contenteditable],[role=button]'))||
        document.querySelector('dialog[open]'))return
      const revert=e.ctrlKey&&e.key.toLowerCase()==='z'
      if(e.ctrlKey&&!revert)return
      if(e.key===' '||/^[1-4]$/.test(e.key)||revert)e.preventDefault()
      if(busy||e.repeat||!engine)return
      if(revert&&s.undo)void undo()
      else if(e.key==='Escape')navigate('/review')
      else if(c&&!s.ended){
        if(!s.back&&e.key===' ')void flip()
        if(s.back&&/^[1-4]$/.test(e.key))void grade(Number(e.key) as RatingValue)
      }
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })
  if(s.ended){
    const distinctCards=new Set(events.map(e=>e.cardId)).size
    return <main className="page reviewPage srsRun">
      <BackReview/><Notice/>
      <section className="card srsResult">
        <div className="eyebrow"><CheckCircle2 size={18}/>Đã kết thúc phiên</div>
        <h1 ref={focus} tabIndex={-1}>{formatReviewCompleteHeading(distinctCards,events.length)}</h1>
        {distinctCards===0?<p>Bạn đã kết thúc sớm trước khi chấm thẻ nào. Hạn ôn của các thẻ vẫn giữ nguyên.</p>:<>
          <div className="srsTallies">{grades.map(n=><span key={n}>{ratings[n][0]} <b>{events.filter(e=>e.rating===n).length}</b></span>)}</div>
          <p>Học mới {events.filter(e=>timing(e)==='new').length} · Đúng hạn {events.filter(e=>timing(e)==='onTime').length} · Muộn {events.filter(e=>timing(e)==='late').length} · Bỏ qua {s.skipped.length}</p>
          <p className="muted">Đúng hạn là chấm trong ngày hẹn. Mức Quên cũng có thể đúng hạn.</p>
        </>}
        <p>Còn {pending.waiting} thẻ chờ xử lý, gồm {pending.limited.length} thẻ bị giới hạn.</p>
        <NextTime/>
        {undoButton}
        <div className="srsActions"><Link className="primary" to="/review">Về Ôn hôm nay <ArrowRight size={17}/></Link>
          <Link className="textlink" to="/review/cards">Quản lý thẻ</Link><Link className="textlink" to="/practice">Luyện tự do</Link></div>
      </section>
    </main>
  }
  if(!c||!t||!engine)return <main className="page reviewPage"><BackReview/><Notice/>
    <p role="status">Đang đối chiếu thẻ với lịch hiện tại…</p>
    {notice&&<button type="button" disabled={busy} className="secondary" onClick={()=>send({type:'sync',session:s})}>Thử lại</button>}</main>
  const hv=s.back&&options.hanViet?scheduledReading(t,models):undefined
  const underPrompt=hv&&t.front===hv.word.ja
  const estimates=s.back?predict(engine,c.card,preview):[]
  return <main className="page reviewPage srsRun"
    onPointerDownCapture={e=>{imePointer.current=composing.current&&!(e.target instanceof HTMLInputElement);if(imePointer.current)e.preventDefault()}}
    onClickCapture={e=>{if(imePointer.current||composing.current||e.detail>1){e.preventDefault();e.stopPropagation()}imePointer.current=false}}>
    <div className="srsRunTop">
      <b>Ôn hôm nay <span>· {events.length} lượt đã chấm</span></b>
      <button className="icon" aria-label={options.dark?'Chế độ sáng':'Chế độ tối'} onClick={()=>toggle('dark')}>{options.dark?<Sun size={18}/>:<Moon size={18}/>}</button>
      <StarButton id={t.deckTitle?t.id.split('/')[0]+'/'+t.item.id:t.item.id}/><Cancel rows={[{kind:'reviewSessions',id:s.id,rev:s.rev}]}/>
      <Link to="/review" className="textlink"><Pause size={16}/>Tạm dừng</Link>
    </div>
    <Notice/>
    <section className={'card srsCard '+(s.back?'answerSide':'questionSide')}>
      <div className="srsCardBody" ref={bodyScrollRef}>
        <div className="srsCardMeta"><span className="eyebrow">{labelsSrs[t.skill]}</span><span>{phase[c.card.state]} · Còn {q.ready.length} thẻ</span></div>
        <div className="srsPrompt">
          <h1 tabIndex={-1} ref={focus} lang={t.skill==='reverse'?'vi':'ja'}>{t.front}</h1>
          {underPrompt&&<AnswerLookup key={hv.key} data={hv}/>}
          {!s.back&&<p>{t.task}</p>}
        </div>
        {s.back?<>{draft&&<p className="srsDraftEcho">Nháp · {draft}</p>}<Explanation t={t} c={c} compact sound={underPrompt?undefined:hv}/></>:
          <input className="srsDraft" value={draft} placeholder="Gõ nháp nếu muốn…" aria-label="Nháp" autoComplete="off" spellCheck={false}
            onCompositionStart={()=>{composing.current=true}} onCompositionEnd={()=>{composing.current=false}} onChange={e=>setDraft(e.target.value)}/>}
      </div>
      <div className="srsActionDock">
        {s.back?<div className="ratePanel">
          <div className="srsRatings">{estimates.map(({grade:n,card})=>
            <button key={n} type="button" disabled={busy} aria-label={ratings[n][0]} aria-describedby={'rating-'+n} onClick={e=>{if(e.detail<=1)void grade(n)}}>
              <b>{ratings[n][0]}</b>
              <time id={'rating-'+n} dateTime={card.dueAt.toISOString()}>{shortInterval(+card.dueAt-preview)}</time>
            </button>)}</div>
        </div>:<button type="button" className="primary reveal" disabled={busy} aria-keyshortcuts="Space" onClick={e=>{if(e.detail<=1)void flip()}}><Eye size={18}/>Hiện đáp án</button>}
      </div>
    </section>
    <div className="srsFooter">
      <div className="srsFooterStart">
        {undoButton}
        <button type="button" ref={helpBtnRef} className="textlink srsHelpBtn" aria-haspopup="dialog" aria-expanded={helpOpen} onClick={()=>setHelpOpen(true)}><CircleHelp size={16}/>Cách chấm</button>
      </div>
      <div className="srsFooterEnd">
        <button type="button" className="textlink" disabled={busy} onClick={e=>{if(e.detail<=1)void send({type:'skip',session:s})}}><SkipForward size={16}/>Bỏ qua</button>
        <button type="button" className="textlink" disabled={busy} onClick={()=>send({type:'finish',session:s})}>Kết thúc sớm</button>
      </div>
    </div>
    {!!s.skipped.length&&<p className="srsMeta srsSkippedNote">{s.skipped.length} thẻ đã bỏ qua vẫn giữ hạn và chờ phiên khác.</p>}
    <dialog ref={helpDialogRef} className="srsHelpDialog" aria-labelledby="srsHelpTitle"
      onClose={()=>setHelpOpen(false)}
      onCancel={e=>{e.preventDefault();setHelpOpen(false)}}
      onClick={e=>{if(e.target===helpDialogRef.current)setHelpOpen(false)}}>
      <div className="filterSheetCard">
        <div className="filterSheetHead">
          <h2 id="srsHelpTitle">Cách chấm và phím tắt</h2>
          <button type="button" className="icon" aria-label="Đóng hướng dẫn cách chấm" onClick={()=>setHelpOpen(false)}><X size={18}/></button>
        </div>
        <div className="srsHelpDialogBody">
          <p>Phím tắt: <b>Space</b> hiện đáp án · <b>1</b> Quên · <b>2</b> Khó · <b>3</b> Nhớ · <b>4</b> Dễ · <b>Ctrl+Z</b> hoàn tác · <b>Esc</b> tạm dừng.</p>
          <p>Hạn dự kiến tính theo giờ Việt Nam tại thời điểm chấm:</p>
          <ul>{grades.map(n=>{
            const est=estimates.find(x=>x.grade===n)
            return <li key={n}><b>{n} · {ratings[n][0]} ({ratings[n][1]})</b> — {ratings[n][2]}{est?' · Hạn dự kiến: '+time(est.card.dueAt):''}</li>
          })}</ul>
        </div>
        <div className="filterSheetActions">
          <button type="button" className="primary" onClick={()=>setHelpOpen(false)}>Đóng</button>
        </div>
      </div>
    </dialog>
  </main>
}
export function ReviewPlayer(){
  const {id}=useParams()
  const {access}=useBooks()
  const {data,loaded,result}=useReview()
  const s=data.sessions.find(x=>x.id===id)
  const prevEnded=useRef<boolean|undefined>(undefined)
  const justEnded=useRef(false)
  if(s){
    if(prevEnded.current===undefined){
      prevEnded.current=s.ended
      justEnded.current=false
    }else if(prevEnded.current!==s.ended){
      justEnded.current=!prevEnded.current&&s.ended
      prevEnded.current=s.ended
    }
  }
  if(!s)return <main className="page reviewPage"><BackReview/><Notice/><p>{loaded?'Không tìm thấy phiên ôn.':'Đang mở phiên…'}</p></main>
  if(s.cancelled)return <Navigate replace to="/review"/>
  if(access!=='ready'&&s.current&&!result.has(s.current))return <main className="page reviewPage">
    <BackReview/><p>Thiếu nguồn của thẻ hiện tại. Phiên ôn được giữ nguyên.</p>
  </main>
  return <SessionView key={s.id+'/'+s.current+'/'+s.cardRev+'/'+s.ended} s={s} focusOnEnd={justEnded.current}/>
}
