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
import {resolveEmptyReviewCta,shouldCollapseSourceWhy,type EmptyReviewLesson} from './practiceDisplay.ts'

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
  const {models,demo,library,reading,access}=useBooks()
  const {loaded,busy,data,result,now,send,engine}=useReview()
  const loc=useLocation()
  const navigate=useNavigate()
  if(!loaded)return <main className="page" role="status">Đang đọc lịch…</main>
  const q=queue(data,result,now),p=data.settings
  const count=(...states:number[])=>q.ready.filter(x=>states.includes(x.card.state)).length
  const list=data.sessions.slice().sort((a,b)=>b.updated-a.updated)
  const current=list.find(s=>!s.ended&&(access==='ready'||!s.current||result.has(s.current)))
  const latest=list.find(s=>s.ended)
  const peak=Math.max(1,...q.forecast.map(f=>f.count))
  const orderedModels=[...models].sort((a,b)=>{
    const ia=library?.lessons.findIndex(l=>l.id===a.deck.id)??-1
    const ib=library?.lessons.findIndex(l=>l.id===b.deck.id)??-1
    if(ia>=0&&ib>=0)return ia-ib
    return 0
  })
  const emptyLessons:EmptyReviewLesson[]=orderedModels.map(m=>{
    const pack=m.book.pack,a=pack.activities[0]
    return {id:m.deck.id,title:pack.title,firstPath:url(placeFor(pack,a.id,a.lines[0].id))}
  })
  const latestReading=[...reading].sort((a,b)=>b.at-a.at).find(r=>orderedModels.some(m=>m.deck.id===r.id))
  const recentModel=latestReading?orderedModels.find(m=>m.deck.id===latestReading.id):undefined
  const recentPath=latestReading&&recentModel?url(resumePlace(latestReading,recentModel)):undefined
  const emptyCta=resolveEmptyReviewCta(emptyLessons,recentModel?.deck.id,recentPath)
  async function start(){
    const id=crypto.randomUUID()
    if(await send({type:'start',id}))navigate(pathSrs(id))
  }
  const hasCards=data.cards.length>0
  return <main className="page reviewPage">
    <div className="titleLine"><h1>Ôn hôm nay</h1><div className="srsActions">
      <Link className="textlink" to="/review/cards"><Layers size={17}/>Quản lý thẻ</Link>
      <Link className="textlink" to="/review/settings"><Settings2 size={17}/>Cài đặt ôn</Link>
    </div></div>
    <Notice/>
    {loc.state?.savedSettings&&<p className="statusBanner" role="status">Đã lưu cài đặt ôn tập.</p>}

    {!hasCards?<section className="card srsHero srsEmptyHero">{!models.length&&<img src={station} alt=""/>}
      <div className="srsCopy">
        <div className="eyebrow"><CalendarDays size={17}/>{dateName(q.today)} · Giờ Việt Nam</div>
        <h2>Chưa có thẻ trong lịch ôn</h2>
        <p className="muted">Mở một bài học, xác nhận ở mục <b>Kiểm tra trước khi ôn</b> rồi chọn thẻ muốn tự nhớ.</p>
        <div className="srsActions">
          {models.length?<Link className="primary" to={emptyCta.to} state={{resume:true}}>{emptyCta.label} <ArrowRight size={17}/></Link>:<Continue/>}
          <Enroll/>
        </div>
      </div>
    </section>:<>
    <div className="srsGrid">
      <section className="card srsHero">{!models.length&&<img src={station} alt=""/>}
        <div className="srsCopy">
          <div className="eyebrow"><CalendarDays size={17}/>{dateName(q.today)} · Giờ Việt Nam</div>
          {!q.ready.length&&<p>{latest?'Đã ôn xong phiên hiện tại.':'Chưa có thẻ đến hạn lúc này.'}</p>}
          <h2 aria-live="polite"><strong>{q.ready.length}</strong> thẻ có thể ôn</h2>
          <p>{q.waiting} thẻ chờ xử lý · {q.attempts.length} lượt đã chấm hôm nay</p>
          <div className="srsActions">
            {current&&<Link className="primary" to={pathSrs(current.id)}>Tiếp tục ôn <ArrowRight size={17}/></Link>}
            {!!q.ready.length&&<button type="button" className={current?'secondary':'primary'} disabled={busy||!engine} onClick={start}>{current?'Mở phiên khác':'Bắt đầu ôn'}<Play size={16}/></button>}
            {!q.ready.length&&<>{models.length?<Link className="textlink" to={emptyCta.to} state={{resume:true}}>Tiếp tục học</Link>:<Continue/>}<Link className="textlink" to={models.length?'/practice/'+models[0].deck.id:'/practice'}>Luyện tự do</Link></>}
          </div>
          <NextTime/>
        </div>
      </section>
      <section className="card queueCard"><h2>Hàng chờ</h2>
        {[[count(State.Learning,State.Relearning),'Đang học, đến giờ ôn lại'],[count(State.Review),'Ôn lại đến hạn'],[count(State.New),'Thẻ mới sẵn sàng'],[q.future.length,'Chưa đến giờ']].map(([n,title])=>
          <div key={title}><span>{title}</span><b>{n}</b></div>)}
        <p>Tạm dừng {q.paused.length} · Chờ vì hết hạn mức {q.limited.length} · Chưa xác nhận {q.held.length}</p>
      </section>
    </div>
    {q.limited.length>0&&<div className="reviewNotice titleLine"><span>{q.limited.length} thẻ đang chờ vì giới hạn ngày. Mở thêm cả hai nhóm đến hết hôm nay.</span>
      <button type="button" className="secondary" disabled={busy} onClick={()=>send({type:'extra'})}>Ôn thêm hôm nay</button></div>}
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
    </>}
    <div className="srsActions"><Link className="textlink" to="/review/backup">Sao lưu và phục hồi</Link><Link className="textlink" to="/library"><BookOpen size={16}/>Thư viện</Link></div>
  </main>
}

function Preferences({prefs:p}:{prefs:Settings}){
  const {send,busy}=useReview()
  const navigate=useNavigate()
  const [values,set]=useState(p)
  const [goal,change]=useState(String(+(p.retention*100).toFixed(8)))
  const [invalid,warn]=useState(false)
  return <form className="card reviewPrefs" onSubmit={async e=>{
    e.preventDefault()
    const retention=Number(goal)/100
    if(!(retention>0&&retention<1)){warn(true);return}
    if(await send({type:'settings',values:{newLimit:values.newLimit,oldLimit:values.oldLimit,retention}})){
      navigate('/review',{state:{savedSettings:true}})
    }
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
import {reviewAnswerDisplay} from './kanjiCard.ts'
export function Explanation({t,c,compact=false}:{t:Template,c:Scheduled,compact?:boolean}){
  const {deck,options}=useStudy()
  const {pathname,key}=useLocation()
  const origin=preferred(t,c.anchor)
  const model=useBooks().models.find(m=>m.deck.id===origin.deck)
  const lines=(model?.deck??deck).lesson.activity.dialogue
  const unit=model?.units.find(x=>x.id===t.item.id)
  const rawSample=unit?.examples[0]
  const sample=rawSample&&(rawSample.ja.trim()||rawSample.vi.trim())?rawSample:undefined
  const display=reviewAnswerDisplay(t,unit,options)
  const compound=display.isKanjiCompound?display.compound:unit?.compounds[0]
  const example=lines.find(x=>x.id===origin.sentence)
  const activeRef=unit?.refs.find(r=>r.id===origin.anchor)??unit?.refs[0]
  const refPrinted=activeRef?[...new Set(activeRef.places.map(pl=>pl.printed).filter(Boolean))]:[]
  const refLine=activeRef&&model?[sourceLabelForRef(activeRef,model.book.pack.sources),sectionOf(activeRef,model.book.pack.sources).label,groupLabel(activeRef.group),refPrinted.length?'tr. '+refPrinted.join(', '):''].filter(Boolean).join(' · '):''
  const extraPlaces=t.places.filter(p=>p!==origin)
  const backLabel=t.deckTitle?'Về bài':'Về tin '+(lines.findIndex(s=>s.id===origin.sentence)+1)
  const sampleBlock=(()=>{
    if(display.isKanjiCompound){
      return <>
        {compound&&<div className="srsSample">
          <p lang="ja">{compound.parts?compound.parts.map((s,i)=><Segment key={i} part={s}/>):<>{compound.text}{options.ruby&&'（'+compound.read+'）'}</>}</p>
          {options.vi&&<p>{compound.meaning}</p>}
        </div>}
        {sample&&<div className="srsSample">
          {sample.ja&&<p lang="ja">{(sample.parts??[{text:sample.ja}]).map((s,i)=><Segment key={i} part={s}/>)}</p>}
          {options.vi&&sample.vi&&<p>{sample.vi}</p>}
        </div>}
      </>
    }
    const textParts=sample?.parts??compound?.parts??(sample?.ja?[{text:sample.ja}]:compound?.text?[{text:compound.text}]:example?[{text:example.ja}]:undefined)
    const viText=sample?.vi??compound?.meaning??example?.vi
    if(!textParts&&!viText)return null
    return <div className="srsSample">
      {textParts&&<p lang="ja">{textParts.map((s,i)=><Segment key={i} part={s}/>)}</p>}
      {options.vi&&viText&&<p>{viText}</p>}
    </div>
  })()
  const collapseWhy=shouldCollapseSourceWhy(options)
  if(compact){
    return <div className="srsAnswer compact">
      <h2 lang={['meaning','use'].includes(t.skill)?'vi':'ja'}>{display.answer}</h2>
      {display.showReading&&<p className="srsReading">{display.readingPrefix}<span lang="ja">{display.reading}</span></p>}
      {display.showSubMeaning&&['reading','part'].includes(t.skill)&&<p className="srsSub">{display.subMeaning}</p>}
      <div className="srsTools">
        <details className="srsMore">
          <summary>Ví dụ và giải thích</summary>
          <div className="srsMoreBody">
            {sampleBlock}
            {t.why&&(collapseWhy?<details className="sourceWhy"><summary>Giải thích nguồn</summary><p><Annotated text={t.why} pack={model?.book.pack}/></p></details>:<p><Annotated text={t.why} pack={model?.book.pack}/></p>)}
            {display.kanjiNote&&<p className="srsMeta">{display.kanjiNote}</p>}
            {unit?.contrast&&(options.vi?<p className="noticeText"><Annotated text={unit.contrast} pack={model?.book.pack}/></p>:<details className="sourceWhy"><summary>Ghi chú phân biệt</summary><p className="noticeText"><Annotated text={unit.contrast} pack={model?.book.pack}/></p></details>)}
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
    <h2 lang={['meaning','use'].includes(t.skill)?'vi':'ja'}>{display.answer}</h2>
    <p><b lang="ja">{display.term}{display.showHeaderReading&&'（'+display.headerReading+'）'}</b>{display.showSubMeaning&&' · '+display.subMeaning}</p>
    {display.kanjiNote&&<p className="srsMeta">{display.kanjiNote}</p>}
    {model&&<div className="srsActions">Cách đọc <OptionSwitch name="ruby" label="Cách đọc lời giải ôn"/></div>}
    {t.why&&(collapseWhy?<details className="sourceWhy"><summary>Giải thích nguồn</summary><p><Annotated text={t.why} pack={model?.book.pack}/></p></details>:<p><Annotated text={t.why} pack={model?.book.pack}/></p>)}
    <div className="srsExample">{sampleBlock}
      <div className="srsActions">{[origin,...extraPlaces].map((p,i)=>
        <Link className="textlink" key={p.anchor} to={url(p)} state={{backKey:key,returnTo:pathname,focus:'origin'}}><CornerUpLeft size={15}/>{t.deckTitle?'Về '+lines.find(s=>s.id===p.sentence)?.speaker+' · '+(i+1):'Về tin '+(lines.findIndex(s=>s.id===p.sentence)+1)}</Link>)}</div>
    </div>
  </div>
}
export function Manage(){
  const {models,demo,save,library,reading}=useBooks()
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
  const hasAnyCards=data.cards.length>0
  const hasActiveFilters=!!(scope||q||group||skill||status||effectiveSource)
  const clearFilters=()=>{setScope('');search('');filter('');choose('');select('');chooseSource('')}
  const orderedModels=[...models].sort((a,b)=>{
    const ia=library?.lessons.findIndex(l=>l.id===a.deck.id)??-1
    const ib=library?.lessons.findIndex(l=>l.id===b.deck.id)??-1
    return ia>=0&&ib>=0?ia-ib:0
  })
  const emptyLessons:EmptyReviewLesson[]=orderedModels.map(m=>{
    const pack=m.book.pack,a=pack.activities[0]
    return {id:m.deck.id,title:pack.title,firstPath:url(placeFor(pack,a.id,a.lines[0].id))}
  })
  const latestReading=[...reading].sort((a,b)=>b.at-a.at).find(r=>orderedModels.some(m=>m.deck.id===r.id))
  const recentModel=latestReading?orderedModels.find(m=>m.deck.id===latestReading.id):undefined
  const recentPath=latestReading&&recentModel?url(resumePlace(latestReading,recentModel)):undefined
  const emptyCta=resolveEmptyReviewCta(emptyLessons,recentModel?.deck.id,recentPath)
  return <main className="page reviewPage"><BackReview/><div className="titleLine"><h1>Quản lý thẻ</h1><Enroll/></div>
    <Notice/>
    {!hasAnyCards?<section className="card srsEmptyManage">
      <h2>Chưa có thẻ nào trong lịch ôn</h2>
      <p className="muted">Khi bạn xác nhận và đưa thẻ vào lịch ôn từ các bài học, thẻ sẽ xuất hiện tại đây để tìm kiếm, tạm dừng hoặc xem lịch sử.</p>
      <div className="srsActions">
        {models.length?<Link className="primary" to={emptyCta.to} state={{resume:true}}>{emptyCta.label} <ArrowRight size={17}/></Link>:<Continue/>}
      </div>
    </section>:<>
    {models.map(m=>[...new Set([...m.cards.values()].map(t=>t.family).filter((x):x is string=>!!x))].map(f=>{
      const group=data.cards.filter(c=>m.cards.get(c.id)?.family===f)
      if(group.length<2)return null
      const b=m.book
      return <section className="card sheet" key={f}><h2>Chọn lịch đọc · {m.cards.get(group[0].id)?.front}</h2>
        <p>{b.pack.title} · Có thể quyết định sau. Giữ lịch sử từng thẻ. Chỉ lịch được chọn mới vào hàng ôn.</p>
        {group.map(c=><p key={c.id}><button type="button" className="secondary" aria-pressed={b.preferred?.[f]===c.id} onClick={()=>void save(revise(b,{preferred:{...b.preferred,[f]:c.id}}),b,cardGuard(data.cards,b.id))}>
          {b.preferred?.[f]===c.id?'Đang chọn':'Chọn'} · {m.cards.get(c.id)?.item.ja} · {m.cards.get(c.id)?.source} · {time(due(c))} · {c.card.reps} lượt</button></p>)}
      </section>
    }))}
    <div className="card srsFilters">
      <SearchBox q={q} set={search}/>
      <div className="srsFilterSelects">
        {models.length>0&&<select aria-label="Bộ học liệu" value={scope} onChange={e=>setScope(e.target.value)}><option value="">Mọi bộ học liệu</option>{[demo,...models.map(m=>m.deck)].map(d=><option key={d.id} value={d.id}>{d.lesson.title}</option>)}</select>}
        {!!srcOpts.length&&<select aria-label="Nguồn" value={effectiveSource} onChange={e=>chooseSource(e.target.value)}><option value="">Mọi nguồn</option>{srcOpts.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select>}
        <select aria-label="Loại kiến thức" value={group} onChange={e=>filter(e.target.value)}><option value="">Mọi loại kiến thức</option>{(['word','kanji','grammar'] as const).map(k=><option value={k} key={k}>{subjects[k]}</option>)}</select>
        <select aria-label="Kỹ năng" value={skill} onChange={e=>choose(e.target.value)}><option value="">Mọi kỹ năng</option>{Object.entries(labelsSrs).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select>
        <select aria-label="Trạng thái" value={status} onChange={e=>select(e.target.value)}><option value="">Mọi trạng thái</option>{[...phase,'Có thể ôn','Chưa đến giờ','Tạm dừng','Bị giới hạn','Cần kiểm tra'].map(s=><option key={s} value={s}>{showStatus(s)}</option>)}</select>
      </div>
    </div>
    <p role="status">{rows.length} thẻ{hasActiveFilters?' khớp bộ lọc':''}</p>
    {!rows.length?<div className="card srsEmptyFiltered">
      <p>Không có thẻ phù hợp với bộ lọc hiện tại.</p>
      {hasActiveFilters&&<button type="button" className="secondary" onClick={clearFilters}>Xóa bộ lọc</button>}
    </div>:<div className="manageList">{rows.map(({c,t,label,reason})=>{
      const history=data.events.filter(e=>e.cardId===c.id).sort((a,b)=>b.after.rev-a.after.rev)
      return <details className="card managed" key={c.id}>
        <summary><strong lang="ja">{t?.item.ja??c.id}</strong> · {t&&labelsSrs[t.skill]} <span>{showStatus(label)} · {phase[c.card.state]} · {time(due(c))}</span></summary>
        {reason?<p role="alert">{reason} <Link className="textlink" to="/library">Mở bản hiện hành để kiểm tra và chọn lại kỹ năng</Link></p>:t&&<>
          <div className="titleLine"><h3>{t.front}</h3>
            <button type="button" className="secondary" disabled={busy} onClick={()=>send({type:'pause',card:c})}>{c.paused?<Play size={15}/>:<Pause size={15}/>}{c.paused?'Bật lại':'Tạm dừng'}</button></div>
          <p>{t.task}</p><Explanation t={t} c={c}/>
          <p className="srsMeta">{t.deckTitle??'Bài nhà ga · Tự biên soạn'} · {t.version} · {c.model}</p>
        </>}
        <h3>Lịch sử ({history.length})</h3>
        {history.map(e=><div className="srsEvent" key={e.id}><b>{e.type==='undo'?'Hoàn tác':ratings[e.rating][0]+(history.some(x=>x.type==='undo'&&x.target===e.id)?' · đã hủy':'')}</b>
          <span>{time(e.at)}</span><span>Hạn sau lượt · {time(due(e.after))}</span></div>)}
      </details>
    })}</div>}
    </>}
  </main>
}
