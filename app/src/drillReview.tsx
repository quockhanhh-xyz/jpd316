import './mix.css'
import {Annotated} from './annotation.tsx'
import {progress} from './progress.ts'
import {useBooks} from './bookContext.tsx'
import {currentQuestion,safeFrom,origin,exact} from './retry.ts'
import {deckPath} from './pack.ts'
import {Personal} from './personal.tsx'
import {useLayoutEffect} from 'react'
import {useField} from './navigation.tsx'
import {Enroll} from './enroll.tsx'
import {Link, useLocation,useNavigate,useParams} from 'react-router-dom'
import {ArrowLeft,ArrowRight,BookMarked,CheckCircle2,CornerUpLeft,RotateCcw} from 'lucide-react'
import {scopedQuestion,sources,sourceStamp,goal,bookNumber} from './mix.ts'
import {Context,useStudy,Segment,OptionSwitch} from './ui.tsx'
import {url,type Place} from './model.ts'
import {useDrills} from './drillContext.tsx'
import {compatible,createRun,question,totalsFor,type Attempt,type Run} from './drillSession.ts'
import {issueKey,targetKey,modes,standard,solution,face} from './drillPlan.ts'
import {ReturnReading,resultPath,runPath} from './drillSetup.tsx'
import {subjects,skills,type Question} from './demo/drills.ts'
import {difference} from './grade.ts'
import {matchKanjiCompound} from './kanjiCard.ts'
import {shouldCollapseSourceWhy} from './practiceDisplay.ts'

export const outcomes={right:'Chính xác',wrong:'Chưa đúng',blank:'Bỏ trống',excluded:'Cần đối chiếu',known:'Đã nhớ',unknown:'Chưa nhớ'}
function time(t:number){return new Date(t).toLocaleString('vi-VN')}
export function Missing({changed=false}:{changed?:boolean}){
  const {deck}=useStudy()
  return <main className="page compact"><h1>{changed?'Bộ câu hỏi đã thay đổi':'Không tìm thấy phiên'}</h1>
    <p className="lead">{changed?'Phiên cũ được giữ nguyên và dừng chấm. Hãy tạo phiên mới với nội dung hiện tại.':'Kiểm tra địa chỉ hoặc mở danh sách phiên trên trình duyệt này.'}</p>
    <Link className="primary" to={deckPath(deck.id,'/practice')}>Về Luyện tập</Link></main>
}
export function WorkedExample({q}:{q:Question}){
  const {deck,options}=useStudy()
  const {sources:books}=useDrills()
  const unit=books.find(m=>m.book.id===q.deckId)?.units.find(x=>x.id===q.itemId)
  const item=unit??deck.items.find(x=>x.id===q.itemId)
  if(!q.origins||!item)return null
  if(item.kind==='kanji'){
    const isCompoundSkill=q.skill==='reading'||q.skill==='part'
    const c=isCompoundSkill?matchKanjiCompound(item,{skill:q.skill,prompt:q.prompt,questionId:q.localId??q.id,answers:q.answers,why:q.why}):item.compounds[0]
    return c?<p><b lang="ja">{c.text}</b>{options.ruby&&' '+c.read}{options.vi&&' · '+c.meaning}</p>:null
  }
  const example=item.examples[0]
  const parts=example?.parts??(example?.ja?[{text:example.ja}]:undefined)
  return example&&parts?<div className="bilingual"><span lang="ja">{parts.map((s,i)=><Segment key={i} part={s}/>)}</span>{options.vi&&<p>{example.vi}</p>}</div>:null
}
export function Feedback({q,a,back,context}:{q:Question,a?:Attempt,back:string,context:Place}){
  const {deck}=useStudy()
  const {runs,sources:books}=useDrills()
  const pack=books.find(m=>m.book.id===q.deckId)?.book.pack
  const {options}=useStudy()
  const edition=sourceStamp(runs.find(r=>r.id===(a?.run??back.split('/').at(-1))),q.deckId)
  const i=deck.lesson.activity.dialogue.findIndex(s=>s.id===context.sentence)
  const line=deck.lesson.activity.dialogue[i]
  const unit=books.find(m=>m.book.id===q.deckId)?.units.find(x=>x.id===q.itemId)
  const item=unit??deck.items.find(x=>x.id===q.itemId)
  const wrong=a?.verdict==='wrong'
  const option=q.options.find(o=>o.text===a?.input)
  const diff=wrong&&q.form==='type'?difference(a.input,q.answers[0],q.rule==='kana'):null
  if(!q.approved||a?.verdict==='excluded')return <p className="callout">Cần đối chiếu. Câu này được loại khỏi điểm và sổ lỗi.</p>
  return <div className={'explanation '+(wrong?'incorrect':'')}>
    {q.origins&&<div className="srsActions">Cách đọc <OptionSwitch name="ruby" label="Cách đọc lời giải"/></div>}
    {a&&<h3>{outcomes[a.verdict]}{wrong&&' · '+a.issue}</h3>}
    {a?.input&&<p>Bạn trả lời <strong>{a.input}</strong></p>}
    <p>Đáp án <strong>{q.answers.join(' / ')}</strong></p>
    {diff&&<div className="diff">{diff.map(([start,change,end],i)=><p key={i}><b>{i?'✓ Cần viết':'× Đã nhập'}</b> <span lang="ja">{start}<mark>{change}</mark>{end}</span></p>)}</div>}
    {wrong&&option&&<p><Annotated text={option.why} pack={pack} id={q.deckId}/></p>}
    {q.why&&(shouldCollapseSourceWhy(options)?<details className="sourceWhy"><summary>Giải thích nguồn</summary><p><Annotated text={q.why} id={q.deckId} pack={pack}/></p></details>:<p><Annotated text={q.why} id={q.deckId} pack={pack}/></p>)}
    {q.origins&&q.options.length>0&&<details><summary>Giải thích các lựa chọn</summary>{q.options.map(o=><p key={o.id}><b>{o.text}</b> · <Annotated text={o.why} id={q.deckId} pack={pack}/></p>)}</details>}
    {q.skill==='gap'&&<p>Khôi phục mẫu đã học. Cách diễn đạt khác vẫn có thể tự nhiên dù nằm ngoài đáp án của lượt này.</p>}
    {q.origins&&<Personal id={q.itemId}/>}<Enroll items={[q.itemId]} anchor={context.anchor}/>
    {item&&<p className="answerTerm">{item.kind==='kanji'&&(q.skill==='reading'||q.skill==='part')?'Nghĩa của chữ ':''}<strong lang="ja">{item.ja}</strong> {item.kind!=='kanji'&&item.kana&&<span lang="ja">{item.kana} · </span>}{item.vi}</p>}
    <WorkedExample q={q}/>
    {line&&<div className="sourceQuote"><p lang="ja">{line.parts.map((s,i)=><Segment key={i} part={s}/>)}</p>{options.vi&&<p>{line.vi}</p>}
      <Link className="textlink" to={url(context)} state={{backKey:window.history.state?.key,returnTo:back,returnQuestion:q.id,edition,focus:'origin'}}><CornerUpLeft size={15}/>{q.origins?'Về mục gốc':'Về tin '+(i+1)}</Link></div>}
  </div>
}
function useRetry(){
  const {deck,saved}=useStudy()
  const {bank,create,runs}=useDrills()
  const {models}=useBooks()
  const active=models.find(x=>x.deck.id===deck.id)
  const navigate=useNavigate()
  return (events:Attempt[],parent?:string,from?:Place)=>{
    if(events.some(e=>runs.find(r=>r.id===e.run)?.editions)){
      const kept=new Map<string,Question>(),links:Record<string,Place>={}
      for(const e of events){
        const model=models.find(m=>m.deck.id===e.context.deck)
        const q=model&&currentQuestion(runs.find(r=>r.id===e.run),e.question,model.bank)
        if(!q)continue
        const scoped=scopedQuestion(q)
        kept.set(goal(q),scoped);links[scoped.id]=e.context
      }
      const rows=[...kept.values()]
      if(!rows.length)return
      const r=createRun(rows,{...standard,mode:rows.every(q=>q.form==='type')?'write':'guide',scope:'errors',only:rows.map(q=>q.id),count:0},deck,Date.now(),undefined,parent,links)
      r.editions=sources(rows,models);create(r);navigate(runPath(r.id));return
    }
    const rows=events.map(e=>currentQuestion(runs.find(r=>r.id===e.run),e.question,active?.bank??bank)).filter((x):x is Question=>!!x)
      .filter((x,i,list)=>list.findIndex(q=>q.id===x.id||x.equivalent&&x.equivalent===q.equivalent)===i)
    const ids=rows.map(q=>q.id)
    if(!rows.length)return
    const contexts=Object.fromEntries(events.map(e=>[e.question,e.context]))
    const journey=events.length&&runs.find(r=>r.id===events[0].run)?.filter.journey
    const r=createRun(rows,{...standard,...journey&&events.every(e=>runs.find(r=>r.id===e.run)?.filter.journey===journey)?{journey}:{},mode:rows.every(q=>q.form==='type')?'write':'guide',scope:'errors',only:ids,count:0},
      active?.deck??deck,Date.now(),active?safeFrom(active,from??saved)??origin(rows[0],contexts[rows[0].id]):from??saved,parent,contexts)
    const moved=rows.some(q=>!exact(contexts[q.id],r.contexts[q.id]))
    create(r);navigate(runPath(r.id),{state:{moved}})
  }
}
function Detail({r,q}:{r:Run,q:Question}){
  const session=useStudy(),{sources:books,star,stars}=useDrills()
  const source=books.find(m=>m.deck.id===q.deckId)
  const key=targetKey(q)
  const a=r.first[q.id]
  const retries=r.attempts.filter(e=>e.question===q.id&&e.retry)
  const prompt=face(q,r.filter)
  const card=r.filter.mode==='cards'
  const back=resultPath(r.id)
  const reveal= useLocation().state?.returnQuestion===q.id
  useLayoutEffect(()=>{if(reveal)document.querySelector('.reviewItem[open]')?.scrollIntoView({block:'nearest'})},[reveal])
  return <details open={reveal||undefined} className="reviewItem card">
    <summary><span>{r.editions&&"Bài "+bookNumber(q)+" · "}{skills[q.skill]} · <strong>{q.group==='story'?q.task:prompt.prompt}</strong></span>
      <span className={'outcome '+a?.verdict}>{a?outcomes[a.verdict]:'Chưa đánh giá'}</span></summary>
    <div className="reviewBody">{q.group!=='story'&&<p>{prompt.task}</p>}
      {card&&<p>Mặt sau · {solution(q,r.filter)}</p>}
      <Context.Provider value={source&&r.editions?{...session,deck:source.deck}:session}>
        {r.editions&&<button className="textlink" aria-pressed={stars.includes(key)} onClick={()=>star(key)}>{stars.includes(key)?'Bỏ sao':'Đánh dấu sao'}</button>}
        <Feedback q={q} a={a} back={back} context={r.contexts[q.id]}/>
      </Context.Provider>
      {retries.map((e,i)=><p key={e.id}>Làm lại {i+1} · {e.input||(e.verdict==='unknown'?'Chưa nhớ':'Bỏ qua')} · {outcomes[e.verdict]}</p>)}
    </div>
  </details>
}
export function Results(){
  const {runs,errors,bank}=useDrills()
  const {deck}=useStudy()
  const {id}=useParams()
  const r=runs.find(x=>x.id===id)
  const retry=useRetry()
  const {models}=useBooks()
  const active=models.find(x=>x.deck.id===deck.id)
  if(!r||r.stage!=='done')return <Missing/>
  if(!compatible(r,bank,deck))return <Missing changed/>
  const score=totalsFor(r),mode=r.filter.mode
  const misses=Object.values(r.first).filter(a=>a.verdict==='wrong')
  const eligible=misses.filter(e=>currentQuestion(r,e.question,models.find(m=>m.deck.id===e.context.deck)?.bank??active?.bank??bank))
  const children=runs.filter(x=>x.parent===id)
  const self=mode==='cards',pairs=mode==='match'
  return <main className="page reportPage">
    <div className="srsActions">Cách đọc <OptionSwitch name="ruby" label="Cách đọc trong báo cáo"/></div>
    <div className="titleLine"><Link className="textlink" to={r.editions?'/mix':deckPath(deck.id,'/practice')}><ArrowLeft size={17}/>Luyện tập</Link><ReturnReading place={r.from}/></div>
    <section className="card summaryBox">
      <div className="eyebrow"><CheckCircle2 size={18}/>{modes[mode]} · {r.parent||r.filter.scope==='errors'?'Kết quả luyện lại':'Kết quả phiên'}</div>
      {self?<><h1>Tự đánh giá · {score.known}/{r.questions.length} đã nhớ</h1><p>Đã nhớ {score.known} · Chưa nhớ {score.unknown} · Chưa đánh giá {r.questions.length-score.known-score.unknown}</p>
        <p className="muted">Thẻ tự đánh giá được tính riêng với bài chấm tự động.</p></>:
        pairs?<><h1>{r.matches.length}/{r.questions.length} cặp hoàn thành</h1><p>Ghép sai {score.misses} lần. Mỗi lần ghép sai chỉ ghi nhận ở từ bên trái.</p></>:
        <><h1>{score.total?<><strong>{score.right}/{score.total}</strong> {r.parent?'đúng khi luyện lại':'đúng lần đầu'}</>:'Chưa có câu hợp lệ để tính điểm'}</h1>
          <div className="scoreLine"><span>Đúng <b>{score.right}</b></span><span>Sai <b>{score.wrong}</b></span><span>Bỏ trống <b>{score.blank}</b></span><span>Loại <b>{score.excluded}</b></span>{!!score.unknown&&<span>Chưa nhớ <b>{score.unknown}</b></span>}</div>
          {!!score.retryCount&&<p>Lượt thử lại trong phiên · {score.retry}/{score.retryCount} đúng. Điểm lần đầu được giữ nguyên.</p>}
        </>}
      <div className="drillActions">
        {eligible.length<misses.length&&<p>{misses.length-eligible.length} mục đã đổi hoặc thiếu căn cứ. Giữ kết quả cũ và chỉ luyện lại mục còn tương thích.</p>}
        {!!eligible.length&&<button type="button" className="primary" onClick={()=>retry(eligible,id,r.from)}><RotateCcw size={17}/>Luyện lại câu sai</button>}
        {!eligible.length&&mode==='exam'&&score.blank>0&&<button type="button" className="primary" onClick={()=>{
          const firstBlank=document.querySelector<HTMLDetailsElement>('.reviewItem:has(.outcome.blank)')
          if(firstBlank){firstBlank.open=true;firstBlank.scrollIntoView({block:'nearest'});firstBlank.querySelector('summary')?.focus()}
        }}>Xem lại {score.blank} câu bỏ trống</button>}
        {!r.editions&&score.unknown>0&&<Link className="secondary" to={deckPath(deck.id,'/errors')} state={{unknown:true}}>Xem mục chưa nhớ</Link>}
        {!r.editions&&!!errors.length&&<Link className="secondary" to={deckPath(deck.id,'/errors')}><BookMarked size={16}/>Sổ lỗi</Link>}
        <Link className="textlink" to={r.editions?'/mix':deckPath(deck.id,'/practice')}>Luyện phiên mới <ArrowRight size={15}/></Link>
        {r.editions?<Link className="textlink" to="/review">Ôn hôm nay</Link>:<Enroll items={r.questions.map(q=>q.itemId)} origins={Object.fromEntries(r.questions.map(q=>[q.itemId,r.contexts[q.id]?.anchor]))}/>}
      </div>
      {r.parent&&<Link className="textlink" to={resultPath(r.parent)}>Xem kết quả gốc</Link>}
      {children.map(c=><Link key={c.id} className="textlink" to={c.ended?resultPath(c.id):runPath(c.id)}>Luyện lại · {c.ended?totalsFor(c).right+'/'+totalsFor(c).total+' đúng':'Đang làm'}</Link>)}
    </section>
    {r.editions&&<section className="card sheet mixResults"><h2>Theo bài và kỹ năng</h2>
      <p>Điểm lần đầu gồm câu đúng, sai và bỏ trống. Thẻ tự đánh giá và lượt chưa nhớ tính riêng.</p>
      {Object.keys(r.editions).map(id=>{
        const selected=r.questions.filter(q=>q.deckId===id)
        const stats=progress(models.find(m=>m.deck.id===id)?.bank??[],runs)
        return <div key={id}><Link className="textlink" to={'/errors/'+id}>Sổ lỗi · {models.find(m=>m.deck.id===id)?.book.pack.title}</Link>
        {[...new Set(selected.map(q=>q.skill))].map(skill=>{
          const group=selected.filter(q=>q.skill===skill),a=group.map(q=>r.first[q.id]?.verdict)
          const n=(v:string)=>a.filter(x=>x===v).length
          return <p key={skill}>{skills[skill]} · Đúng {n('right')}/{n('right')+n('wrong')+n('blank')} · Sai {n('wrong')} · Bỏ trống {n('blank')} · Tự nhớ {n('known')} · Chưa nhớ {n('unknown')} · Đã sửa {group.filter(q=>stats.fixed.has(issueKey(q))).length} · Còn yếu {group.filter(q=>stats.weak.has(issueKey(q))).length}</p>
        })}</div>
      })}
    </section>}
    <h2>Xem lại từng {self?'thẻ':pairs?'cặp':'câu'}</h2>
    {r.order.filter((k,i)=>r.order.indexOf(k)===i).map(k=><Detail key={k} r={r} q={question(r,k)}/>)}
  </main>
}
export function ErrorBook(){
  const {errors,bank,runs}=useDrills()
  const {deck,options}=useStudy()
  const {search:params,state:filters}=useLocation()
  const groupParams=new URLSearchParams(params)
  const uncertain=[...progress(bank,runs).unknown.values()]
  const [chosen,select]=useField<string[]>('chosen',[])
  const [group,groupBy]=useField('group',''),[skill,setSkill]=useField('skill',groupParams.get('skill')??''),[type,setType]=useField('type',''),[status,setStatus]=useField('status',groupParams.get('status')??(filters?.unknown?'unknown':''))
  const retry=useRetry()
  const rows=errors.map(x=>{
    const last=x.events.at(-1)!
    const wrongs=x.events.filter(e=>e.verdict==='wrong')
    const r=runs.find(r=>r.id===last.run)
    const q=r?.questions.find(q=>q.id===last.question)
    const valid=r&&q&&(q.origins?!!currentQuestion(r,q.id,bank):compatible(r,bank,deck))
    return {...x,q,last,wrongs,valid}
  }).sort((a,b)=>b.last.when-a.last.when)
  const [query,search]=useField('query','')
  const forget=uncertain.filter(({q})=>(!status||status==='unknown')&&(!skill||skill===q.skill)&&(!group||group===q.group)&&!type&&(!query||q.prompt.includes(query)))
  const visible=rows.filter(x=>status!=='unknown'&&(!query||[x.q?.prompt,x.q?.answers.join(' '),...x.events.map(e=>e.input)].join(' ').toLowerCase().includes(query.toLowerCase()))&&(!status||x.fixed===(status==='fixed'))&&(!group||x.q?.group===group)&&
    (!skill||x.q?.skill===skill)&&(!type||x.wrongs.some(e=>e.issue===type)))
  const weak=rows.filter(x=>x.valid&&!x.fixed)
  const picked=visible.filter(x=>x.valid&&chosen.includes(x.key))
  return <main className="page reportPage">
    <div className="srsActions">Cách đọc <OptionSwitch name="ruby" label="Cách đọc trong báo cáo"/></div>
    <div className="titleLine"><h1>Sổ lỗi</h1><Link to={deckPath(deck.id,'/practice')} className="textlink"><ArrowLeft size={16}/>Luyện tập</Link></div>
    {params&&<Link className="textlink" to="/again">Cần luyện lại · Tất cả bài</Link>}<h2>{deck.lesson.title}</h2>
    <p className="lead">Xem từng lần trả lời và luyện lại theo kỹ năng. Dấu sao và thẻ Chưa nhớ được giữ riêng.</p>
    <section className="card errorTools"><input type="search" aria-label="Tìm lỗi" placeholder="Tìm đề hoặc câu trả lời" value={query} onChange={e=>search(e.target.value)}/>
      <div className="filters">
        <label>Loại kiến thức<select aria-label="Loại kiến thức" value={group} onChange={e=>groupBy(e.target.value)}><option value="">Tất cả loại</option>{Object.entries(subjects).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label>Kỹ năng<select value={skill} onChange={e=>setSkill(e.target.value)}><option value="">Tất cả kỹ năng</option>{Object.entries(skills).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label>Loại lỗi<select value={type} onChange={e=>setType(e.target.value)}><option value="">Tất cả lỗi</option>{[...new Set(rows.flatMap(x=>x.wrongs.map(e=>e.issue)))].map(k=><option key={k}>{k}</option>)}</select></label>
        <label>Trạng thái<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">Tất cả trạng thái</option><option value="unknown">Chưa nhớ</option><option value="weak">Cần luyện lại</option><option value="fixed">Đã sửa</option></select></label>
      </div>
      <div className="drillActions"><button className="primary" disabled={!picked.length} onClick={()=>retry(picked.map(x=>x.last))}>Luyện mục đã chọn ({picked.length})</button>
        <button className="secondary" disabled={!weak.length} onClick={()=>retry(weak.map(x=>x.last))}>Luyện tất cả mục yếu ({weak.length})</button>
        {!!picked.length&&<Enroll items={picked.map(x=>x.q!.itemId)} origins={Object.fromEntries(picked.map(x=>[x.q!.itemId,x.last.context.anchor]))}/>}</div>
    </section>
    {!!forget.length&&<section className="card sheet"><h2>Chưa nhớ · {forget.length}</h2>
      <button className="primary" onClick={()=>retry(forget.map(x=>x.a))}>Luyện mục chưa nhớ ({forget.length})</button>
      {forget.map(({q,a})=><p key={a.key}><b>{q.prompt}</b> · {skills[q.skill]} · {a.mode==='cards'?'Tự đánh giá thẻ':'Tự đánh dấu'}
        <button className="textlink" onClick={()=>retry([a])}>Thử lại</button>
        <Link className="textlink" to={url(a.context)} state={{backKey:window.history.state?.key,returnTo:deckPath(deck.id,'/errors')+params,edition:sourceStamp(runs.find(r=>r.id===a.run),a.context.deck),unknown:true}}>Về ngữ cảnh</Link></p>)}</section>}
    {!visible.length&&!forget.length&&<p className="empty">Chưa có lỗi phù hợp với bộ lọc.</p>}
    {visible.map(x=>{
      const {q}=x
      if(!x.valid||!q)return <p className="warning" key={x.key}>Câu cũ đã thay đổi, giữ lại lịch sử và tạm dừng chấm. <Link to={resultPath(x.last.run)}>Xem bản cũ</Link></p>
      const lastWrong=x.wrongs.at(-1)!
      return <section className="card errorRow" key={x.key}>
        <div className="titleLine"><label><input type="checkbox" checked={chosen.includes(x.key)} onChange={()=>select(chosen.includes(x.key)?chosen.filter(k=>k!==x.key):[...chosen,x.key])}/>
          <strong>{q.prompt}</strong> · {skills[q.skill]}</label><span className={'outcome '+(x.fixed?'right':'wrong')}>{x.fixed?'Đã sửa':'Cần luyện lại'}</span></div>
        <p>{q.task}</p>
        <p className="muted">Sai {x.wrongs.length} lần · {lastWrong.issue} · {time(lastWrong.when)}</p>
        <p>Đã nhập <del>{lastWrong.input}</del> · Đáp án <b>{q.answers.join(' / ')}</b></p>
        {q.why&&(shouldCollapseSourceWhy(options)?<details className="sourceWhy"><summary>Giải thích nguồn</summary><p><Annotated text={q.why} id={q.deckId}/></p></details>:<p><Annotated text={q.why} id={q.deckId}/></p>)}
        {q.origins&&q.options.length>0&&<details><summary>Giải thích các lựa chọn</summary>{q.options.map(o=><p key={o.id}><b>{o.text}</b> · <Annotated text={o.why} id={q.deckId}/></p>)}</details>}
    {q.skill==='gap'&&<p>Khôi phục mẫu đã học. Cách diễn đạt khác vẫn có thể tự nhiên dù nằm ngoài đáp án của lượt này.</p>}
    {q.origins&&<Personal id={q.itemId}/>}<Enroll items={[q.itemId]} anchor={x.last.context.anchor}/>
        <details open={x.events.length<=3}><summary>Lịch sử ({x.events.length})</summary>
          {x.events.map(e=><div className="event" key={e.id}><span>{modes[e.mode]} · {time(e.when)}</span>
            <b>{e.input} · {outcomes[e.verdict]}</b><Link className="textlink" to={url(e.context)} state={{backKey:window.history.state?.key,returnTo:deckPath(deck.id,'/errors')+params,edition:sourceStamp(runs.find(r=>r.id===e.run),e.context.deck),returnQuestion:e.question,focus:'origin'}}>{q.origins?'Về mục gốc':'Về tin '+(deck.lesson.activity.dialogue.findIndex(s=>s.id===e.context.sentence)+1)}</Link></div>)}
        </details>
      </section>
    })}
  </main>
}
