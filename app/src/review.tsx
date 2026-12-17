import {cardGuard} from './books.ts'
import {useBooks,revise} from './bookContext.tsx'
import {useState} from 'react'
import {Link,useLocation,useNavigate} from 'react-router-dom'
import {ArrowLeft,ArrowRight,BookOpen,CalendarDays,ChartNoAxesColumn,Clock3,CornerUpLeft,Layers,Pause,Play,Settings2} from 'lucide-react'
import {State} from 'ts-fsrs'
import station from './art/station.png'
import {useStudy,Segment,OptionSwitch,Continue,SearchBox} from './ui.tsx'
import {matches,url} from './model.ts'
import {placeFor} from './pack.ts'
import {resumePlace} from './progress.ts'
import {subjects} from './demo/drills.ts'
import {labelsSrs,preferred,type Template} from './reviewCards.ts'
import {dateName,day,phase,queue,quarantine,time,due,type Scheduled,type Settings} from './reviewPlan.ts'
import {ratings} from './scheduler.ts'
import {useReview,Notice} from './reviewContext.tsx'
import {Enroll} from './enroll.tsx'
import {groupLabel,multiPackSources,sectionOf,sourceLabelForRef,sourceOptions,unitMatchesFilter} from './sourceFilters.ts'

const statusLabels:Record<string,string>={'Cần kiểm tra':'Chưa xác nhận','Bị giới hạn':'Chờ vì hết hạn mức'}
const showStatus=(s:string)=>statusLabels[s]??s

export const pathSrs=(id:string)=>'/review/run/'+id
export function BackReview(){
  return <Link className="textlink" to="/review"><ArrowLeft size={17}/>Ôn hôm nay</Link>
}
export function NextTime(){
  const {data,result,now}=useReview()
  const q=queue(data,result,now)
  const today=q.future.filter(c=>day(due(c))===q.today).length
  return <p className="srsNext"><Clock3 size={17}/><span>{Number.isFinite(q.wake)?'Mốc tiếp theo · '+time(q.wake)+'.':
    q.limited.length?'Đã chạm hạn mức. Có thể chọn ôn thêm hôm nay.':'Chưa có hạn nào tiếp theo.'} {today?'Còn '+today+' thẻ sẽ đến giờ trong hôm nay.':''}</span></p>
}
export function Today(){
  const {models,demo,library,reading}=useBooks()
  const {loaded,busy,data,result,now,send,engine}=useReview()
  const navigate=useNavigate()
  if(!loaded)return <main className="page" role="status">Đang đọc lịch…</main>
  const q=queue(data,result,now),p=data.settings
  const count=(...states:number[])=>q.ready.filter(x=>states.includes(x.card.state)).length
  const list=data.sessions.slice().sort((a,b)=>b.updated-a.updated)
  const current=list.find(s=>!s.ended)
  const latest=list.find(s=>s.ended)
  const peak=Math.max(1,...q.forecast.map(f=>f.count))
  const firstModel=models.find(m=>m.deck.id===library?.lessons[0].id)??models[0]
  const firstPath=(()=>{
    if(!firstModel)return '/library'
    const r=reading.find(x=>x.id===firstModel.deck.id),pack=firstModel.book.pack,a=pack.activities[0]
    return url(r?resumePlace(r,firstModel):placeFor(pack,a.id,a.lines[0].id))
  })()
  async function start(){
    const id=crypto.randomUUID()
    if(await send({type:'start',id}))navigate(pathSrs(id))
  }
  return <main className="page reviewPage">
    <div className="titleLine"><h1>Ôn hôm nay</h1><div className="srsActions">
      <Link className="textlink" to="/review/cards"><Layers size={17}/>Quản lý thẻ</Link>
      <Link className="textlink" to="/review/settings"><Settings2 size={17}/>Cài đặt ôn</Link>
    </div></div>
    <Notice/>

    <div className="srsGrid">
      <section className="card srsHero">{!models.length&&<img src={station} alt=""/>}
        <div className="srsCopy">
          <div className="eyebrow"><CalendarDays size={17}/>{dateName(q.today)} · Giờ Việt Nam</div>
          {!data.cards.length?<><h2>Bắt đầu ôn theo lịch</h2>
            <ol className="srsSteps">
              <li>Mở một bài học.</li>
              <li>Xác nhận thẻ ở mục <b>Kiểm tra trước khi ôn</b>.</li>
              <li>Bấm <b>Đưa vào lịch ôn</b> và chọn thẻ bạn muốn ôn.</li>
            </ol>
            <div className="srsActions">
              <Link className="primary" to={firstPath} state={firstModel?{resume:true}:undefined}>Mở Bài 1 <ArrowRight size={17}/></Link>
              {!models.length&&<Continue/>}
              <Enroll/>
            </div></>:
            <>{!q.ready.length&&<p>{latest?'Đã ôn xong phiên hiện tại.':'Chưa có thẻ đến hạn lúc này.'}</p>}<h2 aria-live="polite"><strong>{q.ready.length}</strong> thẻ có thể ôn</h2>
              <p>{q.waiting} thẻ chờ xử lý · {q.attempts.length} lượt đã chấm hôm nay</p>
              <div className="srsActions">
                {current&&<Link className="primary" to={pathSrs(current.id)}>Tiếp tục ôn <ArrowRight size={17}/></Link>}
                {!!q.ready.length&&<button className={current?'secondary':'primary'} disabled={busy||!engine} onClick={start}>{current?'Mở phiên khác':'Bắt đầu ôn'}<Play size={16}/></button>}
                {!q.ready.length&&<>{models.length?<Link className="textlink" to="/library">Tiếp tục học</Link>:<Continue/>}<Link className="textlink" to={models.length?'/practice/'+models[0].deck.id:'/practice'}>Luyện tự do</Link></>}
              </div>
              <NextTime/></>}
        </div>
      </section>
      <section className="card queueCard"><h2>Hàng chờ</h2>
        {[[count(State.Learning,State.Relearning),'Đang học, đến giờ ôn lại'],[count(State.Review),'Ôn lại đến hạn'],[count(State.New),'Thẻ mới sẵn sàng'],[q.future.length,'Chưa đến giờ']].map(([n,title])=>
          <div key={title}><span>{title}</span><b>{n}</b></div>)}
        <p>Tạm dừng {q.paused.length} · Chờ vì hết hạn mức {q.limited.length} · Chưa xác nhận {q.held.length}</p>
      </section>
    </div>
    {q.limited.length>0&&<div className="reviewNotice titleLine"><span>{q.limited.length} thẻ đang chờ vì giới hạn ngày. Mở thêm cả hai nhóm đến hết hôm nay.</span>
      <button className="secondary" disabled={busy} onClick={()=>send({type:'extra'})}>Ôn thêm hôm nay</button></div>}
    {models.length>0&&<details className="byLesson"><summary>Thẻ theo từng bài · {models.length} bài</summary><div className="srsActions">{[demo,...models.map(m=>m.deck)].map(d=><span key={d.id}>{d.lesson.title} · {q.ready.filter(c=>c.id.startsWith(d.id+'/')).length}/{data.cards.filter(c=>c.id.startsWith(d.id+'/')).length} thẻ có thể ôn</span>)}</div></details>}
    <div className="srsGrid">
      <section className="card forecast"><h2><ChartNoAxesColumn size={20}/>Lịch 7 ngày tới</h2>
        <p>Chỉ đếm thẻ đang có hạn đã lưu. Tách riêng {q.overdue.length} thẻ quá hạn từ ngày trước.</p>
        <div className="srsBars">{q.forecast.map((f,i)=><div key={f.date}><b>{f.count}</b>
          <span style={{height:4+Math.round(70*f.count/peak)}}/>{i?dateName(f.date):'Hôm nay'}</div>)}</div>
      </section>
      <section className="card queueCard"><h2>Hạn mức ngày</h2>
        <div><span>Thẻ mới</span><b>{q.newCount} / {p.newLimit??'∞'}</b></div>
        <div><span>Thẻ ôn lại</span><b>{q.oldCount} / {p.oldLimit??'∞'}</b></div>
        {p.extra===q.today&&<p>Đã mở thêm đến hết hôm nay.</p>}
        {latest&&<Link className="textlink" to={pathSrs(latest.id)}>Kết quả gần nhất <ArrowRight size={16}/></Link>}
      </section>
    </div>
    {list.length>0&&<details className="card srsArchive"><summary>Các phiên ôn ({list.length})</summary>
      {list.map(s=><Link key={s.id} to={pathSrs(s.id)} className="textlink">{time(s.updated)} · {s.ended?'Xem kết quả':'Tiếp tục phiên'}</Link>)}</details>}
    <div className="srsActions"><Link className="textlink" to="/review/backup">Sao lưu và phục hồi</Link><Link className="textlink" to="/library"><BookOpen size={16}/>Thư viện</Link></div>
  </main>
}

function Preferences({prefs:p}:{prefs:Settings}){
  const {send,busy}=useReview()
  const [values,set]=useState(p)
  const [goal,change]=useState(String(+(p.retention*100).toFixed(8)))
  const [invalid,warn]=useState(false)
  return <form className="card reviewPrefs" onSubmit={async e=>{
    e.preventDefault()
    const retention=Number(goal)/100
    if(!(retention>0&&retention<1)){warn(true);return}
    if(await send({type:'settings',values:{newLimit:values.newLimit,oldLimit:values.oldLimit,retention}}))location.hash='/review'
  }}>
    {(['newLimit','oldLimit'] as const).map(key=><fieldset key={key}><legend>{key==='newLimit'?'Số thẻ mới mỗi ngày':'Số thẻ ôn lại mỗi ngày'}</legend>
      <p className="prefsHint">{key==='newLimit'?'Số thẻ chưa học bao giờ được mở tối đa mỗi ngày.':'Số thẻ đã học trước đó được gọi ôn lại tối đa trong ngày.'}</p>
      <div className="srsActions"><input type="number" aria-label={key==='newLimit'?'Thẻ mới':'Thẻ ôn lại'} min="0" max={Number.MAX_SAFE_INTEGER} step="1" required disabled={values[key]===null}
        value={Number.isNaN(values[key])?'':values[key]??''} onChange={e=>set({...values,[key]:e.target.value===''?NaN:Number(e.target.value)})}/>
        <label><input type="checkbox" checked={values[key]===null} onChange={e=>set({...values,[key]:e.target.checked?null:key==='newLimit'?15:100})}/> Không giới hạn</label></div>
    </fieldset>)}
    <p>Đặt 0 để tạm dừng một nhóm. Hoàn tác sẽ trả lại suất. Ngày mới tính từ 0 giờ Việt Nam.</p>
    <details className="advanced" open={invalid||undefined}><summary>Nâng cao</summary><div>
      <label>Mục tiêu ghi nhớ (%) <input type="number" value={goal} onChange={e=>change(e.target.value)} min="0" max="100" step="any" required/></label>
      {invalid&&<p role="alert">Nhập số lớn hơn 0 và nhỏ hơn 100.</p>}
      <p>Mức cao hơn thường dẫn tới ôn dày hơn. FSRS-7 áp dụng từ lần chấm tiếp theo, giữ nguyên mọi hạn đã lưu. Mặc định 90%.</p>
    </div></details>
    <button className="primary" disabled={busy}>Lưu cài đặt</button>
  </form>
}
export function ReviewSettings(){
  const {data,loaded}=useReview()
  return <main className="page compact reviewPage"><BackReview/><h1>Cài đặt ôn</h1><Notice/>{loaded&&<Preferences prefs={data.settings} key={data.settings.rev}/>}</main>
}

import {Annotated} from './annotation.tsx'
export function Explanation({t,c,compact=false}:{t:Template,c:Scheduled,compact?:boolean}){
  const {deck,options}=useStudy()
  const {pathname,key}=useLocation()
  const origin=preferred(t,c.anchor)
  const model=useBooks().models.find(m=>m.deck.id===origin.deck)
  const lines=(model?.deck??deck).lesson.activity.dialogue
  const unit=model?.units.find(x=>x.id===t.item.id)
  const sample=unit?.examples[0]
  const compound=unit?.compounds.find(x=>x.text===t.front)??unit?.compounds[0]
  const example=lines.find(x=>x.id===origin.sentence)!
  const activeRef=unit?.refs.find(r=>r.id===origin.anchor)??unit?.refs[0]
  const refPrinted=activeRef?[...new Set(activeRef.places.map(pl=>pl.printed).filter(Boolean))]:[]
  const refLine=activeRef&&model?[sourceLabelForRef(activeRef,model.book.pack.sources),sectionOf(activeRef,model.book.pack.sources).label,groupLabel(activeRef.group),refPrinted.length?'tr. '+refPrinted.join(', '):''].filter(Boolean).join(' · '):''
  const showReading=!!t.reading&&t.reading!==t.term&&t.reading!==t.answer&&t.reading!==t.front
  const showMeaning=!!t.meaning&&t.meaning!==t.answer&&t.meaning!==t.front
  const extraPlaces=t.places.filter(p=>p!==origin)
  const backLabel=t.deckTitle?'Về bài':'Về tin '+(lines.findIndex(s=>s.id===origin.sentence)+1)
  if(compact){
    return <div className="srsAnswer compact">
      <h2 lang={['meaning','use'].includes(t.skill)?'vi':'ja'}>{t.answer}</h2>
      {showReading&&(t.skill==='reverse'||options.ruby)&&<p className="srsReading" lang="ja">{t.reading}</p>}
      {showMeaning&&['reading','part'].includes(t.skill)&&options.vi&&<p className="srsSub">{t.meaning}</p>}
      <div className="srsTools">
        <details className="srsMore">
          <summary>Ví dụ và giải thích</summary>
          <div className="srsMoreBody">
            <div className="srsSample">
              <p lang="ja">{(sample?.parts??compound?.parts??[{text:sample?.ja??compound?.text??example.ja}]).map((s,i)=><Segment key={i} part={s}/>)}</p>
              {options.vi&&<p>{sample?.vi??compound?.meaning??example.vi}</p>}
            </div>
            {t.why&&<p><Annotated text={t.why} pack={model?.book.pack}/></p>}
            {unit?.contrast&&<p className="noticeText"><Annotated text={unit.contrast} pack={model?.book.pack}/></p>}
            {unit?.wrong&&<p className="noticeText"><del>{unit.wrongParts?.map((s,i)=><Segment key={i} part={s}/>)??unit.wrong}</del> → <b>{unit.rightParts?.map((s,i)=><Segment key={i} part={s}/>)??unit.right}</b></p>}
            {refLine&&<p className="srsMeta">{refLine}</p>}
            {model&&<div className="srsActions">Cách đọc <OptionSwitch name="ruby" label="Cách đọc lời giải ôn"/></div>}
            {!!extraPlaces.length&&<div className="srsActions">{extraPlaces.map((p,i)=>
              <Link className="textlink" key={p.anchor} to={url(p)} state={{backKey:key,returnTo:pathname,focus:'origin'}}><CornerUpLeft size={15}/>Về {lines.find(s=>s.id===p.sentence)?.speaker} · {i+2}</Link>)}</div>}
          </div>
        </details>
        <span className="srsExample srsBackLink">
          <Link className="textlink" to={url(origin)} state={{backKey:key,returnTo:pathname,focus:'origin'}}><CornerUpLeft size={15}/>{backLabel}</Link>
        </span>
      </div>
    </div>
  }
  return <div className="srsAnswer">
    <h2 lang={['meaning','use'].includes(t.skill)?'vi':'ja'}>{t.answer}</h2>
    <p><b lang="ja">{t.term}{t.reading&&t.reading!==t.term&&'（'+t.reading+'）'}</b>{showMeaning&&' · '+t.meaning}</p>
    {model&&<div className="srsActions">Cách đọc <OptionSwitch name="ruby" label="Cách đọc lời giải ôn"/></div>}
    <p><Annotated text={t.why} pack={model?.book.pack}/></p>
    <div className="srsExample"><p lang="ja">{(sample?.parts??compound?.parts??[{text:sample?.ja??compound?.text??example.ja}]).map((s,i)=><Segment key={i} part={s}/>)}</p>{options.vi&&<p>{sample?.vi??compound?.meaning??example.vi}</p>}
      <div className="srsActions">{[origin,...extraPlaces].map((p,i)=>
        <Link className="textlink" key={p.anchor} to={url(p)} state={{backKey:key,returnTo:pathname,focus:'origin'}}><CornerUpLeft size={15}/>{t.deckTitle?'Về '+lines.find(s=>s.id===p.sentence)?.speaker+' · '+(i+1):'Về tin '+(lines.findIndex(s=>s.id===p.sentence)+1)}</Link>)}</div>
    </div>
  </div>
}
export function Manage(){
  const {models,demo,save}=useBooks()
  const scopeId=useLocation().state?.scope
  const [scope,setScope]=useState(models.some(m=>m.deck.id===scopeId)?String(scopeId):'')
  const {result,data,send,busy,now}=useReview()
  const [q,search]=useState(''),[group,filter]=useState(''),[skill,choose]=useState(''),[status,select]=useState(''),[source,chooseSource]=useState('')
  const activeModels=scope?models.filter(m=>m.deck.id===scope):models
  const packSources=multiPackSources(activeModels)
  const srcOpts=sourceOptions(activeModels.flatMap(m=>m.units),packSources)
  const effectiveSource=srcOpts.some(s=>s.key===source)?source:''
  const plan=queue(data,result,now)
  const rows=data.cards.map(c=>{
    const t=result.get(c.id),reason=quarantine(c,result)
    const label=reason?'Cần kiểm tra':c.paused?'Tạm dừng':plan.limited.includes(c)?'Bị giới hạn':plan.ready.includes(c)?'Có thể ôn':'Chưa đến giờ'
    return {t,c,label,reason}
  }).filter(({c,t,label})=>{
    if(scope&&!c.id.startsWith(scope+'/'))return false
    if(q&&!((t&&matches(t.item,q))||c.id.includes(q)))return false
    if(group&&t?.item.kind!==group)return false
    if(skill&&t?.skill!==skill)return false
    if(status&&status!==label&&status!==phase[c.card.state])return false
    if(effectiveSource){
      if(!t)return false
      const m=models.find(x=>x.deck.id===t.places[0]?.deck)
      const u=m?.units.find(x=>x.id===t.item.id)
      if(!m||!u||!unitMatchesFilter(u,{source:effectiveSource,section:'',group:''},m.book.pack.sources))return false
    }
    return true
  })
  return <main className="page reviewPage"><BackReview/><div className="titleLine"><h1>Quản lý thẻ</h1><Enroll/></div>
    <Notice/>
    {models.map(m=>[...new Set([...m.cards.values()].map(t=>t.family).filter((x):x is string=>!!x))].map(f=>{
      const group=data.cards.filter(c=>m.cards.get(c.id)?.family===f)
      if(group.length<2)return null
      const b=m.book
      return <section className="card sheet" key={f}><h2>Chọn lịch đọc · {m.cards.get(group[0].id)?.front}</h2>
        <p>{b.pack.title} · Có thể quyết định sau. Giữ lịch sử từng thẻ. Chỉ lịch được chọn mới vào hàng ôn.</p>
        {group.map(c=><p key={c.id}><button className="secondary" aria-pressed={b.preferred?.[f]===c.id} onClick={()=>void save(revise(b,{preferred:{...b.preferred,[f]:c.id}}),b,cardGuard(data.cards,b.id))}>
          {b.preferred?.[f]===c.id?'Đang chọn':'Chọn'} · {m.cards.get(c.id)?.item.ja} · {m.cards.get(c.id)?.source} · {time(due(c))} · {c.card.reps} lượt</button></p>)}
      </section>
    }))}
    {models.length>0&&<select aria-label="Bộ học liệu" value={scope} onChange={e=>setScope(e.target.value)}><option value="">Mọi bộ học liệu</option>{[demo,...models.map(m=>m.deck)].map(d=><option key={d.id} value={d.id}>{d.lesson.title}</option>)}</select>}
    <div className="card srsFilters"><SearchBox q={q} set={search}/>
      {!!srcOpts.length&&<select aria-label="Nguồn" value={effectiveSource} onChange={e=>chooseSource(e.target.value)}><option value="">Mọi nguồn</option>{srcOpts.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select>}
      <select aria-label="Nhóm" value={group} onChange={e=>filter(e.target.value)}><option value="">Mọi nhóm</option>{(['word','kanji','grammar'] as const).map(k=><option value={k} key={k}>{subjects[k]}</option>)}</select>
      <select aria-label="Kỹ năng" value={skill} onChange={e=>choose(e.target.value)}><option value="">Mọi kỹ năng</option>{Object.entries(labelsSrs).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select>
      <select aria-label="Trạng thái" value={status} onChange={e=>select(e.target.value)}><option value="">Mọi trạng thái</option>{[...phase,'Có thể ôn','Chưa đến giờ','Tạm dừng','Bị giới hạn','Cần kiểm tra'].map(s=><option key={s} value={s}>{showStatus(s)}</option>)}</select>
    </div>
    <p>{rows.length} thẻ</p>
    <div className="manageList">{rows.map(({c,t,label,reason})=>{
      const history=data.events.filter(e=>e.cardId===c.id).sort((a,b)=>b.after.rev-a.after.rev)
      return <details className="card managed" key={c.id}>
        <summary><strong lang="ja">{t?.item.ja??c.id}</strong> · {t&&labelsSrs[t.skill]} <span>{showStatus(label)} · {phase[c.card.state]} · {time(due(c))}</span></summary>
        {reason?<p role="alert">{reason} <Link className="textlink" to="/library">Mở bản hiện hành để kiểm tra và chọn lại kỹ năng</Link></p>:t&&<>
          <div className="titleLine"><h3>{t.front}</h3>
            <button className="secondary" disabled={busy} onClick={()=>send({type:'pause',card:c})}>{c.paused?<Play size={15}/>:<Pause size={15}/>}{c.paused?'Bật lại':'Tạm dừng'}</button></div>
          <p>{t.task}</p><Explanation t={t} c={c}/>
          <p className="srsMeta">{t.deckTitle??'Bài nhà ga · Tự biên soạn'} · {t.version} · {c.model}</p>
        </>}
        <h3>Lịch sử ({history.length})</h3>
        {history.map(e=><div className="srsEvent" key={e.id}><b>{e.type==='undo'?'Hoàn tác':ratings[e.rating][0]+(history.some(x=>x.type==='undo'&&x.target===e.id)?' · đã hủy':'')}</b>
          <span>{time(e.at)}</span><span>Hạn sau lượt · {time(due(e.after))}</span></div>)}
      </details>
    })}</div>
  </main>
}
