import {PageLinks} from './reader.tsx'
import {pairCue} from './pairs.ts'
import {Annotated} from './annotation.tsx'
import {deckPath} from './pack.ts'
import {useLayoutEffect,useRef} from 'react'
import {Enroll} from './enroll.tsx'
import {Link,Navigate,useParams,useLocation} from 'react-router-dom'
import {ArrowLeft,ArrowRight,Check,ChevronLeft,ChevronRight,Flag,Layers3,Moon,Pause,RotateCcw,Shuffle,Star,Sun,X} from 'lucide-react'
import {Segment,useStudy} from './ui.tsx'
import {useDrills} from './drillContext.tsx'
import {compatible,latest,question,type Command,type Run} from './drillSession.ts'
import {face,modes,solution,targetKey} from './drillPlan.ts'
import {Feedback,Missing,WorkedExample} from './drillReview.tsx'
import {skills,subjects} from './demo/drills.ts'
import {icons,resultPath,runPath} from './drillSetup.tsx'

export function Player(){
  const {id}=useParams()
  const {state}=useLocation()
  const {runs,bank}=useDrills()
  const {deck}=useStudy()
  const run=runs.find(r=>r.id===id)
  if(!run)return <Missing/>
  if(!compatible(run,bank,deck))return <Missing changed/>
  if(run.stage==='done')return <Navigate replace to={resultPath(run.id)}/>
  return <>{state?.moved&&<p className="warning">Nguồn cũ đã đổi. Phiên này dùng vị trí còn hợp lệ của cùng mục.</p>}<Active key={run.id} r={run}/></>
}
type Send=(c:Command)=>void
function SentenceCue({r}:{r:Run}){
  const {deck}=useStudy()
  const q=question(r)
  if(q.origins||q.skill!=='reading'&&q.skill!=='meaning')return null
  const place=r.contexts[q.id]
  const line=deck.lesson.activity.dialogue.find(s=>s.id===place.sentence)
  if(!line?.parts.some(p=>p.item===q.itemId&&p.occurrence===place.anchor))return null
  const reverse=r.filter.mode==='cards'&&r.filter.direction==='reverse'
  const cue=line.parts.map(p=>p.item===q.itemId&&reverse?'＿＿':p.text).join('')
  if(reverse&&cue.includes(q.prompt))return null
  return <p className="sentenceCue" lang="ja">{cue}</p>
}
function Pairs({r,act}:{r:Run,act:Send}){
  const {selected,miss,matches}=r
  const done=matches.length===r.questions.length
  return <section className="card pairBoard">
    <h1>Ghép từ với {r.filter.direction==='meaning'?'nghĩa Việt':'cách đọc'}</h1>
    <p className="muted">Chọn một từ bên trái, sau đó chọn ô tương ứng ở bên phải.</p>
    <div className="pairCount"><strong>{matches.length}/{r.questions.length} cặp đã ghép</strong><span>Ghép sai {r.attempts.length-matches.length} lần</span></div>
    <div className="pairGrid">
      {(['left','right'] as const).map(side=><div key={side}>
        {(side==='left'?r.pairLeft:r.pairRight).map(key=>{
          const q=question(r,key)
          const ok=matches.includes(key),left=side==='left',chosen=left&&selected===key
          return <button key={key} lang={left||r.filter.direction==='reading'?'ja':'vi'} className={ok?'paired':!left&&key===miss?'mismatch':''}
            aria-pressed={chosen} disabled={ok||(!left&&(!selected||!!miss))} onClick={()=>act({type:side,id:key})}>
            {ok?<Check size={17} aria-label="Đã khớp"/>:!left&&key===miss?<X size={17} aria-label="Ghép sai"/>:null}
            {left?<>{q.prompt}{pairCue(q)&&<small> · {pairCue(q)}</small>}</>:q.answers[0]}</button>
        })}
      </div>)}
    </div>
    <div role="status" className={'pairMessage'+(miss?' bad':'')}>
      {miss?'Chưa khớp. Chọn lại từ bên trái để thử tiếp.':selected?'Đã chọn '+question(r,selected).prompt+'. Hãy chọn ô bên phải.':
        done?'Bạn đã ghép đủ các cặp.':matches.length?'Đã khớp. Chọn từ tiếp theo.':'Bắt đầu từ một ô tiếng Nhật.'}
    </div>
    {done&&<button className="primary" onClick={()=>act({type:'finish'})}>Xem kết quả <ArrowRight size={16}/></button>}
  </section>
}
function ExamMap({r,act}:{r:Run,act:Send}){
  return <section className="card examMap"><h3>Danh sách câu</h3><div className="jump">
    {r.order.map((k,i)=><button key={k} className={r.drafts[k]?.trim()?'filled':''} aria-current={r.cursor===i?'step':undefined}
      aria-label={'Câu '+(i+1)+(r.drafts[k]?.trim()?', đã trả lời':', bỏ trống')+(r.flags.includes(k)?', xem lại':'')}
      onClick={()=>act({type:'goto',index:i})}>{i+1}{r.flags.includes(k)&&<Flag size={11}/>}</button>)}
    </div><p>{r.order.filter(k=>r.drafts[k]?.trim()).length}/{r.order.length} đã trả lời · {r.flags.length} cần xem lại</p>
    <button className="secondary" onClick={()=>act({type:'confirm'})}>Nộp bài</button></section>
}
function Flashcard({r,act}:{r:Run,act:Send}){
  const q=question(r),id=q.id
  const revealed=r.flipped.includes(id),rating=r.first[id]
  const {stars,star,sources}=useDrills()
  const {deck}=useStudy()
  const key=targetKey(q)
  const f=face(q,r.filter)
  const direction=r.filter.direction
  const isMeaning=direction==='meaning',isReverse=direction==='reverse'
  const answer=solution(q,r.filter)
  const rawKana=q.skill==='use'?'':(sources.find(m=>m.deck.id===q.deckId)?.units.find(x=>x.id===q.itemId)?.kana??deck.items.find(x=>x.id===q.itemId)?.kana??'')
  const term=isReverse?answer:f.prompt
  const kana=rawKana&&rawKana!==term?rawKana:''
  return <section className="card flash">
    <div className="titleLine"><span className="eyebrow"><Layers3 size={17}/>{subjects[q.group]}</span><div className="flex gap-2">
      {r.order.length>1&&<button className="icon" aria-label="Xáo trộn" onClick={()=>act({type:'shuffle'})}><Shuffle size={19}/></button>}
      <button className="icon" aria-pressed={stars.includes(key)} aria-label="Đánh dấu sao" onClick={()=>star(key)}><Star size={20} fill={stars.includes(key)?'currentColor':'none'}/></button></div></div>
    <p className="task">{f.task}</p>
    <div className="flashFace" tabIndex={0} aria-label="Nội dung thẻ"><h1 lang={isReverse?'vi':'ja'}>{isMeaning&&kana?<Segment part={{text:f.prompt,kana}}/>:f.prompt}</h1>
      {!revealed&&<SentenceCue r={r}/>}
      {revealed&&<>
        {isMeaning&&kana&&<div className="flashReading" lang="ja">{kana}</div>}
        <div className="backFace" lang={isMeaning?'vi':'ja'}>{answer}{isReverse&&kana&&<span className="flashReadingInline" lang="ja">{kana}</span>}</div>
        {q.skill!=='use'&&<p><Annotated text={q.why} id={q.deckId}/></p>}<WorkedExample q={q}/><Enroll items={[q.itemId]} anchor={r.contexts[id].anchor}/></>}
    </div>
    <div className="drillActions"><button className={revealed?'textlink':'primary'} onClick={()=>act({type:'flip'})}><RotateCcw size={17}/>{revealed?'Xem mặt trước':'Lật thẻ'}</button>
      {revealed&&(rating?<b role="status">{rating.verdict==='known'?'Đã nhớ':'Chưa nhớ'}</b>:
        <><button className="secondary" onClick={()=>act({type:'rate',known:false})}>Chưa nhớ</button>
          <button className="primary" onClick={()=>act({type:'rate',known:true})}>Đã nhớ</button></>)}</div>
    <div className="runNav"><button className="textlink" disabled={!r.cursor} onClick={()=>act({type:'goto',index:r.cursor-1})}><ChevronLeft size={16}/>Trước</button>
      <button className="textlink" onClick={()=>act({type:'finish'})}>Kết thúc</button>
      <button className="textlink" disabled={r.cursor===r.order.length-1} onClick={()=>act({type:'next'})}>Sau <ChevronRight size={16}/></button></div>
    <p className="flashHints">Phím tắt: Space lật · ← → chuyển thẻ · 1 chưa nhớ · 2 đã nhớ · S đánh dấu sao</p>
  </section>
}
function Active({r}:{r:Run}){
  const {options,toggle,deck}=useStudy()
  const {send,sources,star}=useDrills()
  const composing=useRef(false)
  const pointerDuringIme=useRef(false)
  const settled=useRef(0)
  const input=useRef<HTMLInputElement>(null)
  const root=useRef<HTMLElement>(null)
  const q=question(r),id=q.id,mode=r.filter.mode
  const exam=mode==='exam',ask=r.stage==='ask'
  const source=sources.find(m=>m.deck.id===q.deckId)
  const draft=r.drafts[id]??''
  const questionFace=face(q,r.filter)
  const last=r.cursor===r.order.length-1
  const Icon=icons[mode]
  const act:Send=c=>{if(!composing.current)send(r,c)}
  const submit=()=>{
    if(!ask||composing.current)return
    const value=input.current?.value??draft
    if(exam){act({type:last?'confirm':'next'});return}
    if(value.trim())act({type:'grade',value})
  }
  const given=r.order.filter(k=>r.drafts[k]?.trim()).length
  const status=mode==='match'?r.matches.length:r.cursor+1
  useLayoutEffect(()=>{
    const content=root.current?.querySelector('.runContent')
    if(content)content.scrollTop=0
    if(input.current)input.current.focus({preventScroll:true})
    else root.current?.focus({preventScroll:true})
  },[r.cursor,id,r.round])
  useLayoutEffect(()=>{
    if(composing.current)return
    const point=input.current??root.current?.querySelector<HTMLElement>('.explanation,.confirmExam h1,.backFace,.task')
    if(point){
      if(!input.current)point.tabIndex=-1
      point.focus({preventScroll:true})
      point.scrollIntoView({block:'nearest'})
    }
  },[r.stage,id])
  return <main className="player" ref={root} tabIndex={-1}
    onPointerDownCapture={e=>{
      pointerDuringIme.current=composing.current&&e.target!==input.current
      if(pointerDuringIme.current)e.preventDefault()
    }}
    onKeyDownCapture={e=>{
      if(e.key!=='Enter'&&e.key!==' ')return
      const native=e.nativeEvent
      if(composing.current||native.isComposing||native.keyCode===229){
        if(e.target!==input.current)e.preventDefault()
        e.stopPropagation()
        return
      }
      if(e.repeat||(e.key==='Enter'&&performance.now()<settled.current)){
        e.preventDefault();e.stopPropagation()
      }
    }}
    onKeyDown={e=>{
      if(mode!=='cards')return
      const native=e.nativeEvent
      if(e.defaultPrevented||e.repeat||e.ctrlKey||e.altKey||e.metaKey||composing.current||native.isComposing||native.keyCode===229)return
      const el=e.target instanceof HTMLElement?e.target:null
      if(el?.closest('dialog[open]')||document.querySelector('dialog[open]'))return
      const editable=!!el?.closest('input,textarea,select,[contenteditable=""],[contenteditable="true"],[contenteditable="plaintext-only"]')||!!el?.isContentEditable
      if(editable)return
      const interactive=!!el?.closest('a,button,summary')
      if(e.key===' '||e.key==='Enter'){
        if(interactive)return
        e.preventDefault()
        act({type:'flip'})
        return
      }
      if(e.key==='ArrowLeft'){
        if(r.cursor>0){e.preventDefault();act({type:'goto',index:r.cursor-1})}
      }else if(e.key==='ArrowRight'){
        if(r.cursor<r.order.length-1){e.preventDefault();act({type:'next'})}
      }else if(e.key==='1'||e.key==='2'){
        if(r.flipped.includes(id)&&!r.first[id]){e.preventDefault();act({type:'rate',known:e.key==='2'})}
      }else if(e.key==='s'||e.key==='S'){
        e.preventDefault();star(targetKey(q))
      }
    }}
    onClickCapture={e=>{
      const block=composing.current||pointerDuringIme.current||e.detail>1||performance.now()<settled.current&&e.detail===0
      pointerDuringIme.current=false
      if(block){e.preventDefault();e.stopPropagation()}
    }}>
    <header className="runHeader"><div>
      <h2><Icon size={21}/>{modes[mode]}</h2><div className="flex items-center gap-3">
        <button className="icon" aria-label={options.dark?'Chế độ sáng':'Chế độ tối'} onClick={()=>toggle('dark')}>{options.dark?<Sun size={19}/>:<Moon size={19}/>}</button>
        <Link className="pause" to={r.editions?'/mix':deckPath(deck.id,'/practice')}><Pause size={16}/>Tạm dừng</Link></div>
    </div></header>
    <div className="runContent">
      {source&&<PageLinks pack={source.book.pack} item={source.units.find(x=>x.id===q.itemId)} compact/>}
      <div className="progressText"><b>{mode==='match'?'Cặp':mode==='cards'?'Thẻ':'Câu'} {status} / {r.order.length}</b><span>{deck.lesson.title}{r.editions&&' · Hoạt động '+q.activity.split('-').at(-1)}</span></div>
      <progress max={r.order.length} value={status} aria-label="Tiến độ"/>
      {mode==='match'?<Pairs r={r} act={act}/>:mode==='cards'?<Flashcard r={r} act={act}/>:
        r.stage==='confirm'?<section className="card confirmExam">
          <h1>Kiểm tra trước khi nộp</h1>
          <p>Đã trả lời {given}/{r.order.length} câu · Đánh dấu xem lại {r.flags.length} câu</p>
          <p className="callout">Còn {r.order.length-given} câu bỏ trống. Câu trống vẫn tính trong tổng số câu hợp lệ. Sau khi nộp, bạn không thể sửa đề này.</p>
          <div className="drillActions"><button className="secondary" onClick={()=>act({type:'cancel'})}><ArrowLeft size={17}/>Tiếp tục làm</button>
            <button className="primary" onClick={()=>act({type:'submit'})}>Xác nhận nộp</button></div></section>:
        <>
          <section className="card questionCard">
            <div className="titleLine"><div className="eyebrow">{q.group==='story'?(q.origins?'Đọc hiểu':'Đọc hiểu · Tin nhắn'):subjects[q.group]+' · '+skills[q.skill]}</div>
              {exam&&<button className="textlink flag" aria-pressed={r.flags.includes(id)} onClick={()=>act({type:'flag'})}>
                <Flag size={16} fill={r.flags.includes(id)?'currentColor':'none'}/>{r.flags.includes(id)?'Đã đánh dấu':'Xem lại'}</button>}
              {!exam&&ask&&r.first[id]&&<b className="again">Lượt thử lại</b>}</div>
            <h1 className="task">{questionFace.task}</h1>
            {q.group==='story'?<div className="dialogueExtract">{q.related.map(k=>{
              const line=deck.lesson.activity.dialogue.find(s=>s.id===k)!
              return <p key={k}><b>{line.speaker}</b><span lang="ja">{line.ja}</span></p>
            })}</div>:<div className={'stimulus '+(questionFace.prompt.length>6?'long':'')} lang="ja">{questionFace.prompt}</div>}
            {ask?<><SentenceCue r={r}/>{questionFace.input?
              <label className="response">Câu trả lời của bạn
                <input key={id} lang="ja" ref={input} autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={160}
                  defaultValue={draft} placeholder={q.rule==='kanji'?'Nhập Kanji':q.rule==='pattern'?'Nhập mẫu câu':'Nhập kana'}
                  onCompositionStart={()=>{composing.current=true}}
                  onCompositionEnd={e=>{composing.current=false;settled.current=performance.now()+220;act({type:'draft',value:e.currentTarget.value})}}
                  onChange={e=>{if(!composing.current)act({type:'draft',value:e.target.value})}}
                  onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229&&!composing.current){e.preventDefault();submit()}}}/>
              </label>:
              <div className="options">{r.options[id].map((k,i)=>{
                const value=q.options.find(o=>o.id===k)!.text
                return <button key={k} aria-pressed={draft===value} onClick={()=>act({type:'draft',value:draft===value?'':value})}>
                  <span>{String.fromCharCode(65+i)}</span>{value}{draft===value&&<Check size={17}/>}</button>
              })}</div>}
              <div className="runNav">
                {exam?<button className="textlink" disabled={!r.cursor} onClick={()=>act({type:'goto',index:r.cursor-1})}><ArrowLeft size={17}/>Câu trước</button>:
                  <><button className="textlink" onClick={()=>act({type:'grade',value:''})}>Bỏ qua</button>{q.origins&&<button className="secondary" onClick={()=>act({type:'unknown'})}>Chưa nhớ</button>}</>}
                <button className="primary" disabled={!exam&&!draft.trim()} onClick={submit}>{exam?(last?'Kiểm tra bài':'Câu tiếp'):'Kiểm tra'}<ArrowRight size={18}/></button>
              </div></>:<>
                <Feedback q={q} a={latest(r,id)} back={runPath(r.id)} context={r.contexts[id]}/>
                <div className="drillActions">
                  {mode==='write'&&latest(r,id)?.verdict!=='right'&&<button className="secondary" onClick={()=>act({type:'retry'})}><RotateCcw size={16}/>Thử lại</button>}
                  <button className="primary" onClick={()=>act({type:'next'})}>{last?'Xem kết quả':'Câu tiếp'}<ArrowRight size={17}/></button></div>
              </>}
          </section>
          {exam&&<ExamMap r={r} act={act}/>}
        </>}
    </div>
  </main>
}
