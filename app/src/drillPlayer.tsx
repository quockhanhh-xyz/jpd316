import { AnswerLookup } from './answerLookup.tsx'
import { questionReading } from './hanAnswer.ts'
import {practiceChoice} from './choices.ts'
import { WritingCard,writingPlaceholder } from './writingCard.tsx'
import { reversedChoice } from './quizBank.ts'
import { entryNotes } from './learningText.ts'
import { StarButton,Cancel } from './quick.tsx'
import { waitPractice } from './drillStore.ts'
import { createRun } from './drillSession.ts'
import { sources } from './mix.ts'
import { pairCue } from './pairs.ts'
import { deckPath } from './pack.ts'
import { useLayoutEffect,useRef,useState } from 'react'
import { Enroll } from './enroll.tsx'
import { Link,Navigate,useParams,useLocation } from 'react-router-dom'
import { ArrowLeft,ArrowRight,Check,CircleDot,ChevronLeft,ChevronRight,Flag,Layers3,ListChecks,Moon,Pause,RotateCcw,Shuffle,Sun,X } from 'lucide-react'
import { Segment,useStudy } from './ui.tsx'
import { useDrills } from './drillContext.tsx'
import { compatible,latest,question,type Command,type Run } from './drillSession.ts'
import { face,modes,solution,targetKey } from './drillPlan.ts'
import { Feedback,Missing,WorkedExample } from './drillReview.tsx'
import { skills,subjects } from './demo/drills.ts'
import { icons,resultPath } from './drillSetup.tsx'
import { matchKanjiCompound } from './kanjiCard.ts'

// The answer inspector lives in a portal. Its keyboard events still bubble through React.
function inspecting(target:EventTarget){
  return target instanceof Element&&!!target.closest('.hvRead,.hvPanel,dialog[open]')
}

export function Player(){
  const {id}=useParams()
  const {state}=useLocation()
  const {runs,bank,create,sources:models}=useDrills()
  const {deck}=useStudy()
  const run=runs.find(r=>!r.cancelled&&r.id===id)
  if(!run)return <Navigate replace to="/sessions"/>
  if(run.questions.some(q=>q.skill==='story')){
    const rows=run.questions.flatMap(q=>{
      const found=bank.find(v=>v.id===q.id&&v.signature===q.signature&&v.skill!=='story')
      return found&&!run.first[q.id]?practiceChoice(found)??[]:[]
    })
    if(!rows.length)return <Navigate replace to="/sessions"/>
    return <main className="vPage"><h1>Tiếp tục phần còn lại</h1><p>Phiên cũ có câu đã ngừng sử dụng. Kết quả đã lưu vẫn được giữ.</p>
    <button className="vPrimary" onClick={()=>{
      const next=createRun(rows,run.filter,deck,Date.now(),undefined,run.parent)
      if(run.editions)next.editions=sources(rows,models)
      create(next)
    }}>Bắt đầu lại · {rows.length} câu</button> <Link className="vBare" to="/sessions">Phiên đang dở</Link></main>
  }
  if(!compatible(run,bank,deck))return <Missing changed/>
  if(run.stage==='done')return <Navigate replace to={resultPath(run.id)}/>
  return <>{state?.moved&&<p className="warning">Nguồn cũ đã đổi. Phiên này dùng vị trí còn hợp lệ của cùng mục.</p>}<Active key={run.id} r={run}/></>
}
type Send=(c:Command)=>void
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
          const wrong=!left&&key===miss
          const cue=left?pairCue(q):''
          const text=left?q.prompt:q.answers[0]
          const stateText=ok?'Đã khớp':wrong?'Ghép sai':chosen?'Đang chọn':'Chưa ghép'
          return <button key={key} type="button" lang={left||r.filter.direction==='reading'?'ja':'vi'}
            className={ok?'paired':wrong?'mismatch':chosen?'selectedPair':''}
            aria-pressed={chosen}
            aria-label={`${text}${cue?' · '+cue:''} (${stateText})`}
            disabled={ok||(!left&&(!selected||!!miss))} onClick={()=>act({type:side,id:key})}>
            {ok?<Check size={17} aria-hidden="true"/>:wrong?<X size={17} aria-hidden="true"/>:chosen?<span className="pairDot" aria-hidden="true">●</span>:null}
            <span className="pairText">{left?<>{q.prompt}{cue&&<small> · {cue}</small>}</>:q.answers[0]}</span></button>
        })}
      </div>)}
    </div>
    <div role="status" className={'pairMessage'+(miss?' bad':'')}>
      {miss?'Chưa khớp. Chọn lại từ bên trái để thử tiếp.':selected?'Đã chọn '+question(r,selected).prompt+'. Hãy chọn ô bên phải.':
        done?'Bạn đã ghép đủ các cặp.':matches.length?'Đã khớp. Chọn từ tiếp theo.':'Bắt đầu từ một ô tiếng Nhật.'}
    </div>
    {done&&<button type="button" className="primary" onClick={()=>act({type:'finish'})}>Xem kết quả <ArrowRight size={16}/></button>}
  </section>
}
function ExamMap({r,act}:{r:Run,act:Send}){
  const [openMobile,setOpenMobile]=useState(false)
  const answered=r.order.filter(k=>r.drafts[k]?.trim()).length
  const grid=<div className="jump">
    {r.order.map((k,i)=><button key={k} type="button" className={r.drafts[k]?.trim()?'filled':''} aria-current={r.cursor===i?'step':undefined}
      aria-label={'Câu '+(i+1)+(r.drafts[k]?.trim()?', đã trả lời':', bỏ trống')+(r.flags.includes(k)?', xem lại':'')}
      onClick={()=>{act({type:'goto',index:i});setOpenMobile(false)}}>{i+1}{r.flags.includes(k)&&<Flag size={11}/>}</button>)}
  </div>
  return <section className="card examMap">
    <div className="examMapBar">
      <button type="button" className="secondary examMapToggle" aria-expanded={openMobile} onClick={()=>setOpenMobile(v=>!v)}>
        <ListChecks size={17}/><span>Câu {r.cursor+1}/{r.order.length} · {answered} đã làm{r.flags.length?' · '+r.flags.length+' xem lại':''}</span>
      </button>
      <button type="button" className="secondary examSubmitBtn" onClick={()=>act({type:'confirm'})}>Nộp bài</button>
    </div>
    <div className={'examMapBody'+(openMobile?' isOpen':'')}>
      <h3>Danh sách câu</h3>
      {grid}
      <p>{answered}/{r.order.length} đã trả lời · {r.flags.length} cần xem lại</p>
      <button type="button" className="secondary examDesktopSubmit" onClick={()=>act({type:'confirm'})}>Nộp bài</button>
    </div>
  </section>
}
function Flashcard({r,act}:{r:Run,act:Send}){
  const q=question(r),id=q.id
  const revealed=r.flipped.includes(id),rating=r.first[id]
  const {sources}=useDrills()
  const {deck,options}=useStudy()
  const key=targetKey(q)
  const f=face(q,r.filter)
  const direction=r.filter.direction
  const isMeaning=direction==='meaning',isReverse=direction==='reverse'
  const answer=solution(q,r.filter)
  const unit=sources.find(m=>m.deck.id===q.deckId)?.units.find(x=>x.id===q.itemId)
  const subject=unit??deck.items.find(x=>x.id===q.itemId)
  const hv=revealed&&options.hanViet?questionReading(r,q,sources):undefined
  const wordNote=revealed&&options.vi&&unit&&entryNotes(unit).wordNote
  const rawKana=q.skill==='use'?'':(subject?.kana??'')
  const term=isReverse?answer:f.prompt
  const kana=rawKana&&rawKana!==term?rawKana:''
  const isKanjiReading=direction==='reading'&&subject?.kind==='kanji'&&(q.skill==='reading'||q.skill==='part')
  const compound=isKanjiReading?matchKanjiCompound(subject,{skill:q.skill,prompt:q.prompt,questionId:q.localId??q.id,answers:q.answers,why:q.why}):undefined
  const flashSubMeaning=isKanjiReading&&options.vi?(compound?.meaning||(subject?.vi?'Nghĩa của chữ '+subject.ja+': '+subject.vi:'')):''
  return <section className="card flash">
    <div className="titleLine"><span className="eyebrow"><Layers3 size={17}/>{subjects[q.group]}</span><div className="flex gap-2">
      {hv&&<Enroll items={[q.itemId]} anchor={r.contexts[id].anchor}/>}
      {r.order.length>1&&<button type="button" className="icon" aria-label="Xáo trộn" onClick={()=>act({type:'shuffle'})}><Shuffle size={19}/></button>}
      <StarButton id={key}/></div></div>
    <p className="task">{f.task}</p>
    <div className="flashFace" tabIndex={0} aria-label="Nội dung thẻ">
      <div className="flashTerm"><h1 lang={isReverse?'vi':'ja'}>{isMeaning&&kana?<Segment part={{text:f.prompt,kana}}/>:f.prompt}</h1>
      {revealed&&<>
        {!isReverse&&hv&&<AnswerLookup key={hv.key} data={hv} term={term!==hv.word.ja}/>}
        {isMeaning&&kana&&<div className="flashReading" lang="ja">{kana}</div>}
        <div className="backFace" lang={isMeaning?'vi':'ja'}>{answer}{isReverse&&hv&&<AnswerLookup key={hv.key} data={hv} term={term!==hv.word.ja}/>}{isReverse&&kana&&<span className="flashReadingInline" lang="ja">{kana}</span>}</div>
        {isKanjiReading&&q.skill==='part'&&compound&&options.ruby&&compound.read!==answer&&<div className="flashReading">Cả từ · <span lang="ja">{compound.read}</span></div>}
        {flashSubMeaning&&<p className="srsSub">{flashSubMeaning}</p>}
      </>}</div>
      {revealed&&<>
        <div className="flashExample"><WorkedExample q={q}/>
          {wordNote&&<p className="vWordNote">{wordNote}</p>}
        </div>
        {!hv&&<Enroll items={[q.itemId]} anchor={r.contexts[id].anchor}/>}
      </>}
    </div>
    <div className="flashDock">
      <div className={'drillActions'+(revealed?' isBack':'')}>
        {!revealed?<button type="button" className="primary flashFlipBtn" onClick={()=>act({type:'flip'})}><RotateCcw size={17}/>Lật thẻ</button>:
          rating?<div className="flashRatedRow"><b role="status">{rating.verdict==='known'?'Đã nhớ':'Chưa nhớ'}</b>
            <button type="button" className="textlink" onClick={()=>act({type:'flip'})}><RotateCcw size={16}/>Lật thẻ</button></div>:
          <div className="flashRateRow">
            <button type="button" className="secondary" onClick={()=>act({type:'rate',known:false})}>Chưa nhớ</button>
            <button type="button" className="primary" onClick={()=>act({type:'rate',known:true})}>Đã nhớ</button>
          </div>}
      </div>
      <div className="runNav">
        <button type="button" className="textlink" disabled={!r.cursor} onClick={()=>act({type:'goto',index:r.cursor-1})}><ChevronLeft size={16}/>Trước</button>
        {revealed&&!rating&&<button type="button" className="textlink" onClick={()=>act({type:'flip'})}><RotateCcw size={15}/>Lật thẻ</button>}
        <button type="button" className="textlink" onClick={()=>act({type:'finish'})}>Kết thúc</button>
        <button type="button" className="textlink" disabled={r.cursor===r.order.length-1} onClick={()=>act({type:'next'})}>Sau <ChevronRight size={16}/></button>
      </div>
      <p className="flashHints">Phím tắt: Space lật · ← → chuyển thẻ · 1 chưa nhớ · 2 đã nhớ · S đánh dấu sao</p>
    </div>
  </section>
}
function Active({r}:{r:Run}){
  const {options,toggle,deck}=useStudy()
  const {send,star,writable,sources}=useDrills()
  const composing=useRef(false)
  const pointerDuringIme=useRef(false)
  const settled=useRef(0)
  const input=useRef<HTMLInputElement>(null)
  const root=useRef<HTMLElement>(null)
  const q=question(r),id=q.id,mode=r.filter.mode
  const exam=mode==='exam',ask=r.stage==='ask'
  const draft=r.drafts[id]??''
  const questionFace=face(q,r.filter),reverse=reversedChoice(q)
  const last=r.cursor===r.order.length-1
  const Icon=icons[mode]
  const act:Send=c=>{if(!composing.current&&(writable||deck.id==='station-demo'))send(r,c)}
  const armed=useRef<number|undefined>(undefined)
  const advance=useRef<(rev:number)=>void>(()=>{})
  useLayoutEffect(()=>{advance.current=(rev:number)=>{
    if(r.rev===rev&&writable&&!composing.current&&!document.hidden&&!document.querySelector('dialog[open]'))send(r,{type:'next'})
  }})
  useLayoutEffect(()=>{
    const expected=armed.current
    armed.current=undefined
    if(expected!==r.rev||r.stage!=='answer'||mode!=='guide'||options.auto===false||!writable||latest(r,id)?.verdict!=='right'||document.hidden)return
    let stopped=false
    const timer=setTimeout(async()=>{
      await waitPractice()
      if(!stopped)advance.current(expected)
    },800)
    const stop=()=>{stopped=true;clearTimeout(timer)}
    const overlay=new MutationObserver(()=>{if(document.querySelector('dialog[open]'))stop()})
    overlay.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open'],childList:true})
    document.addEventListener('visibilitychange',stop)
    window.addEventListener('hashchange',stop)
    return ()=>{stop();overlay.disconnect();document.removeEventListener('visibilitychange',stop);window.removeEventListener('hashchange',stop)}
  },[r,id,mode,options.auto,writable])
  const submit=()=>{
    if(!ask||composing.current)return
    const value=input.current?.value??draft
    if(exam){act({type:last?'confirm':'next'});return}
    if(value.trim())act({type:'grade',value})
  }
  const given=r.order.filter(k=>r.drafts[k]?.trim()).length
  const status=mode==='match'?r.matches.length:r.cursor+1
  useLayoutEffect(()=>{
    const content=root.current?.querySelector('.questionBody')??root.current?.querySelector('.runContent')
    if(content)content.scrollTop=0
    if(input.current)input.current.focus({preventScroll:true})
    else root.current?.focus({preventScroll:true})
  },[r.cursor,id,r.round])
  useLayoutEffect(()=>{
    if(composing.current)return
    const point=input.current??root.current?.querySelector<HTMLElement>('.explanation,.confirmExam h1,.backFace')
      ??root.current?.querySelector<HTMLElement>('.task')
    if(point){
      if(!input.current)point.tabIndex=-1
      point.focus({preventScroll:true})
      point.scrollIntoView({block:'nearest'})
    }
  },[r.stage,id])
  const written=!exam&&!!q.writtenFrom
  const response=latest(r,id)
  const hv=!exam&&writable&&options.hanViet&&r.stage==='answer'&&response&&
    (written||response.verdict!=='right')&&response.verdict!=='excluded'?questionReading(r,q,sources):undefined
  const belowPrompt=hv&&hv.word.ja===(written?q.prompt.split(' · ')[0]:questionFace.prompt)
  const promptSound=belowPrompt&&<AnswerLookup key={hv.key} data={hv}/>
  const feedback=!ask&&!exam&&<Feedback q={q} a={response} hv={belowPrompt?undefined:hv}/>
  const field=ask&&questionFace.input?<label className="response">{!written&&(q.rule==='kanji'?'Nhập Kanji':q.rule==='pattern'?'Nhập mẫu câu tiếng Nhật':'Nhập kana (hiragana / katakana)')}
    <input key={id} lang={q.rule==='vietnamese'?'vi':'ja'} aria-label={written?q.task:undefined} ref={input} autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={160}
    defaultValue={draft} placeholder={written?writingPlaceholder(q):q.rule==='kanji'?'Nhập Kanji':q.rule==='pattern'?'Nhập mẫu câu':'Nhập kana'}
    onCompositionStart={()=>{composing.current=true}}
    onCompositionEnd={e=>{composing.current=false;settled.current=performance.now()+220;act({type:'draft',value:e.currentTarget.value})}}
    onChange={e=>{if(!composing.current)act({type:'draft',value:e.target.value})}}
    onKeyDown={e=>{if(e.key==='Enter'&&!e.repeat&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229&&!composing.current){e.preventDefault();submit()}}}/>
  </label>:null
  const next=<div className="drillActions">
    {mode==='write'&&latest(r,id)?.verdict!=='right'&&<button className="secondary" onClick={()=>act({type:'retry'})}><RotateCcw size={16}/>Thử lại</button>}
    <button className="primary" onClick={()=>act({type:'next'})}>{last?'Xem kết quả':'Tiếp theo'}<ArrowRight size={17}/></button></div>
  const skip=<><button className="textlink" onClick={()=>act({type:'grade',value:''})}>Bỏ qua</button>{q.origins&&<button className="secondary" onClick={()=>act({type:'unknown'})}>Chưa nhớ</button>}</>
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
      if(e.repeat||(e.key==='Enter'&&performance.now()<settled.current&&!inspecting(e.target))){
        e.preventDefault();e.stopPropagation()
      }
    }}
    onKeyDown={e=>{
      const native=e.nativeEvent
      if(e.defaultPrevented||e.repeat||e.ctrlKey||e.altKey||e.metaKey||composing.current||native.isComposing||native.keyCode===229)return
      const el=e.target instanceof HTMLElement?e.target:null
      if(inspecting(e.target)||document.querySelector('dialog[open]'))return
      const editable=!!el?.closest('input,textarea,select,[contenteditable=""],[contenteditable="true"],[contenteditable="plaintext-only"]')||!!el?.isContentEditable
      if(editable)return
      const interactive=!!el?.closest('a,button,summary')
      if(mode!=='cards'){
        if(!interactive&&e.key==='Enter'&&r.stage==='answer'){e.preventDefault();act({type:'next'})}
        return
      }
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
      const block=composing.current||pointerDuringIme.current||e.detail>1||performance.now()<settled.current&&e.detail===0&&!inspecting(e.target)
      pointerDuringIme.current=false
      if(block){e.preventDefault();e.stopPropagation()}
    }}>
    <header className="runHeader"><div>
      <h2><Icon size={21}/>{r.filter.quiz?'Trắc nghiệm':modes[mode]}</h2><div className="flex items-center gap-3">
        <button className="icon" aria-label={options.dark?'Chế độ sáng':'Chế độ tối'} onClick={()=>toggle('dark')}>{options.dark?<Sun size={19}/>:<Moon size={19}/>}</button>
        <Cancel rows={[{kind:'runs',id:r.id,rev:r.rev}]}/>
        <Link className="pause" to={r.filter.collection?'/sets/'+r.filter.collection:r.editions?'/mix':deckPath(deck.id,'/practice')}><Pause size={16}/>Tạm dừng</Link></div>
    </div></header>
    <div className="runContent">
      <div className="progressText"><b>{mode==='match'?'Cặp':mode==='cards'?'Thẻ':'Câu'} {status} / {r.order.length}</b><span>{deck.lesson.title}</span></div>
      <progress max={r.order.length} value={status} aria-label="Tiến độ"/>
      {mode==='match'?<Pairs r={r} act={act}/>:mode==='cards'?<Flashcard r={r} act={act}/>:
        written?<WritingCard key={id+'-'+r.round} q={q} ask={ask} draft={draft} retry={!!r.first[id]&&ask}
          star={<StarButton id={targetKey(q)}/>} input={field} submit={submit} hintFocus={()=>input.current?.focus()}
          next={next} skip={skip} feedback={feedback} sound={promptSound}/>:
        r.stage==='confirm'?<section className="card confirmExam">
          <h1>Kiểm tra trước khi nộp</h1>
          <p>Đã trả lời {given}/{r.order.length} câu · Đánh dấu xem lại {r.flags.length} câu</p>
          <p className="callout">Còn {r.order.length-given} câu bỏ trống. Câu trống vẫn tính trong tổng số câu hợp lệ. Sau khi nộp, bạn không thể sửa đề này.</p>
          <div className="drillActions"><button className="secondary" onClick={()=>act({type:'cancel'})}><ArrowLeft size={17}/>Tiếp tục làm</button>
            <button className="primary" onClick={()=>act({type:'submit'})}>Xác nhận nộp</button></div></section>:
        <>
          <section className="card questionCard">
            <div className="questionBody">
            <div className="titleLine"><div className="eyebrow">{subjects[q.group]} · {skills[q.skill]}</div><StarButton id={targetKey(q)}/>
              {exam&&<button className="textlink flag" aria-pressed={r.flags.includes(id)} onClick={()=>act({type:'flag'})}>
                <Flag size={16} fill={r.flags.includes(id)?'currentColor':'none'}/>{r.flags.includes(id)?'Đã đánh dấu':'Xem lại câu'}</button>}
              {!exam&&ask&&r.first[id]&&<b className="again">Lượt thử lại</b>}</div>
            <h1 className="task">{questionFace.task}</h1>
            <div className={'stimulus '+(questionFace.prompt.length>6?'long':'')} lang={reverse?'vi':'ja'}>{questionFace.prompt}{promptSound}</div>
            {field}
            {!questionFace.input&&<div className={'options'+(q.options.some(o=>o.text.length>48)?' longOptions':'')}>{r.options[id].map((k,i)=>{
              const option=q.options.find(o=>o.id===k)!
              const value=option.text,selected=draft===value
              const correct=!ask&&q.answers.includes(value)
              const wrong=!ask&&selected&&!correct
              const reading=reverse&&options.ruby?deck.items.find(x=>x.id===k)?.kana:''
              return <button key={k} aria-pressed={selected} disabled={!ask}
                className={correct?'isCorrect':wrong?'isWrong':exam&&selected?'isDraft':''}
                onClick={()=>{
                  if(exam)act({type:'draft',value:selected?'':value})
                  else {armed.current=r.rev+1;act({type:'grade',value})}
                }}>
                <span>{String.fromCharCode(65+i)}</span>
                <bdi lang={reverse?'ja':undefined}>{value}{reading&&reading!==value&&<small>{reading}</small>}</bdi>
                {wrong?<X size={19} aria-label="Bạn đã chọn sai"/>:correct?<Check size={19} aria-label="Đáp án đúng"/>:selected&&<CircleDot size={19} aria-hidden="true"/>}
              </button>
            })}</div>}
            {feedback}
            {exam&&<ExamMap r={r} act={act}/>}
            </div>
            {ask?<div className="runNav">
                {exam?<button className="textlink" disabled={!r.cursor} onClick={()=>act({type:'goto',index:r.cursor-1})}><ArrowLeft size={17}/>Câu trước</button>:
                  skip}
                {(exam||questionFace.input)&&<button className="primary" disabled={!exam&&!draft.trim()} onClick={submit}>{exam?(last?'Kiểm tra bài':'Câu tiếp'):'Kiểm tra'}<ArrowRight size={18}/></button>}
              </div>:next
              }
          </section>
        </>}
    </div>
  </main>
}
