import {catalogFor} from './learningCatalog.ts'
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {useField} from './navigation.tsx'
import {Link,useLocation,useNavigate} from 'react-router-dom'
import {useStudy} from './ui.tsx'
import {ArrowRight,BookOpen,CalendarDays,FileUp,Search,ShieldCheck,X} from 'lucide-react'
import {fold,initial,url} from './model.ts'
import {placeFor,type Book,type Pack,type StudyModel,type Unit} from './pack.ts'
import {useBooks} from './bookContext.tsx'
import {useReview} from './reviewContext.tsx'
import {candidates,progress,resumePlace,stageLabel,studyGroups} from './progress.ts'
import {dateName,due,queue,time} from './reviewPlan.ts'
import {useDrills} from './drillContext.tsx'
import {skills} from './demo/drills.ts'
import {modes} from './drillPlan.ts'
import {signal} from './included.ts'
import {useResumeTarget} from './resumeAction.tsx'
import {
  SEARCH_PAGE_SIZE,
  availableKinds,
  classifyBookOrigin,
  formatSearchHitDisplay,
  normalizeQuery,
  searchLibrary
} from './librarySearch.ts'
import {lessonProgressState} from './studyDisplay.ts'

const first=(p:Pack,a=p.activities[0])=>placeFor(p,a.id,a.lines[0].id)
const pathSrs=(id:string)=>'/review/run/'+id

export function Intake({trial=false}:{trial?:boolean}){
  const {demo}=useBooks()
  return <div className="intake"><Link className="primary" to="/import"><FileUp size={17}/>Nhập bộ học liệu</Link>
    {trial&&<Link className="secondary" to={url(initial(demo))}><BookOpen size={17}/>Học thử bài nhà ga</Link>}
    <Link className="textlink" to="/review/backup"><ShieldCheck size={17}/>Sao lưu và phục hồi</Link></div>
}

export function Door(){
  const {data,result,now}=useReview()
  const q=queue(data,result,now)
  const active=data.sessions.filter(s=>!s.ended).sort((a,b)=>b.updated-a.updated)[0]
  return <section className="reviewDoor card">
    <Link to="/review"><CalendarDays size={22}/>Ôn hôm nay</Link>
    <span>{data.cards.length?q.ready.length+' thẻ có thể ôn · '+q.attempts.length+' lượt đã chấm':'Chọn kỹ năng để ôn theo lịch riêng.'}</span>
    {active&&<Link className="textlink" to={pathSrs(active.id)}>Tiếp tục ôn <ArrowRight size={16}/></Link>}
  </section>
}

export function DayPlan(){
  const {models,reading,demo}=useBooks(),{allRuns,bank}=useDrills()
  const {loaded,data,result,now}=useReview()
  const plan=useResumeTarget()
  if(!loaded)return <section role="status">Đang đọc lịch…</section>
  const q=queue(data,result,now)
  const drill=plan.ongoingDrill
  const decks=[...models.map(m=>m.deck),demo]
  const current=reading.filter(r=>r.journey&&models.some(m=>m.deck.id===r.id)).sort((a,b)=>b.at-a.at)[0]
  const stats=[...models.map(m=>progress(m.bank,allRuns,reading.find(r=>r.id===m.deck.id))),progress(bank,allRuns)]
  const wrong=stats.reduce((sum,p)=>sum+p.wrong.size,0),unknown=stats.reduce((sum,p)=>sum+p.unknown.size,0)
  const title=(id:string)=>decks.find(d=>d.id===id)?.lesson.title
  const next=models.flatMap((m,i)=>m.book.pack.activities.filter(a=>candidates(m,stats[i],{activity:a.id},studyGroups[0]).length).map(a=>({m,a})))[0]
  const readingPath=current&&url(resumePlace(current,models.find(m=>m.deck.id===current.id)!))
  const action=plan.primary
  return <section className="card dayPlan" aria-labelledby="dayTitle">
    <div><div className="kicker"><CalendarDays size={17}/> {dateName(q.today)} · Giờ Việt Nam</div>
      <h1 id="dayTitle">Hôm nay</h1>
      <p>{action.contextTitle} · {action.contextDetail}</p>
      <p>{stats.slice(0,models.length).reduce((t,s)=>t+s.remaining.length,0)} mục chưa tự trả lời{next?' · Tiếp theo ở '+next.m.book.pack.title+' · '+next.a.title:' · Hãy luyện lại điểm yếu hoặc chọn một chặng ôn.'}</p>
      {drill&&<Link className="textlink" to={'/practice/run/'+drill.id}>Phiên dở · {modes[drill.filter.mode]} · {drill.cursor+1}/{drill.order.length}</Link>}
      <div className="srsActions"><Link className="secondary" to="/mix">Luyện nhiều bài</Link>{readingPath&&<Link className="textlink" to={readingPath} state={{resume:true}}>Trở lại nhóm đang học</Link>}</div>
      <div className="srsActions">
        <Link className="primary" to={action.to} state={action.state} data-resume-study="">{action.label}<ArrowRight size={17}/></Link>
        {plan.secondaryOngoing&&<Link className="secondary" to={plan.secondaryOngoing.to} state={plan.secondaryOngoing.state}>{plan.secondaryOngoing.label}</Link>}
        <Link className="textlink" to="/library">Thư viện · {models.length} bài</Link>
      </div>
    </div>
    <div className="dayQueue">
      <Link className="textlink" to="/review">Ôn hôm nay · Lịch chung</Link>
      <p><strong>{q.ready.length}</strong> thẻ có thể ôn · {q.limited.length} bị giới hạn</p>
      {Number.isFinite(q.wake)&&<p>Mốc tiếp theo · {time(q.wake)}</p>}
      {!data.cards.length&&<p>Chọn Thêm vào lịch trong bài học hoặc bộ học.</p>}
      <Link className="textlink" to="/again">Cần luyện lại · {wrong} lỗi mở · {unknown} chưa nhớ</Link>
    </div>
    {current&&action.to!==readingPath&&<Link className="textlink" to={readingPath!} state={{resume:true}}>Học dở · {title(current.id)} · {stageLabel(current.journey!)}</Link>}
  </section>
}

export function NeedsPractice(){
  const {demo,models}=useBooks(),{allRuns,bank}=useDrills()
  const rows=[...models,{deck:demo,bank}].map(m=>({...m,...progress(m.bank,allRuns)})).filter(m=>m.weak.size)
  return <main className="page compact book"><h1>Cần luyện lại</h1>
    <Link className="textlink" to="/library">Về thư viện</Link>
    {!rows.length&&<p className="empty">Hiện không có mục cần luyện lại.</p>}
    {rows.map(m=><section className="card sheet" key={m.deck.id}><h2>{m.deck.lesson.title}</h2>
      {(['weak','unknown'] as const).map(s=>{
        const subset=m.available.filter(q=>[...(s==='weak'?m.wrong:m.unknown).values()].some(t=>('a' in t?t.a:t).question===q.id))
        return !subset.length?null:<div className="srsActions" key={s}><b>{s==='weak'?'Trả lời sai':'Tự đánh dấu chưa nhớ'}</b>
          {[...new Set(subset.map(q=>q.skill))].map(k=><Link className="pick" key={k} to={'/errors'+(m.deck.id===demo.id?'':'/'+m.deck.id)+'?status='+s+'&skill='+k}>{skills[k]} · {subset.filter(q=>q.skill===k).length}</Link>)}</div>
      })}
    </section>)}</main>
}

export function Sources({b,extra}:{b:Book,extra?:ReactNode}){
  const nav=useNavigate()
  const p=b.pack
  const rollback=()=>nav('/import',{state:{rollback:b.stamp}})
  return <details><summary>Nguồn và mục lục · v{p.datasetVersion}</summary>
    {extra}
    <p>{p.author}</p>
    {p.sources.map(s=><p key={s.id}>{s.title} · {s.edition}{s.pageMap?.status==='partial'&&' · Chỉ có một phần'}</p>)}
    {p.activities.some(a=>a.task.includes('Bài tập tự biên'))&&<p>Bài tập tự biên theo mục tiêu bài học. Chữ bổ sung được chọn từ từ vựng, tra từ điển KANJIDIC2. Trang SGK dẫn về từ gốc.
      {!p.sources.some(s=>s.id==='w')?' Sách bài tập chỉ có mục lục.':p.sources.some(s=>s.id==='w'&&s.pageMap?.status==='partial')?' Sách bài tập dừng ở phần đầu hoạt động 3, thiếu phần sau và hoạt động 4.':''}</p>}
    <small>SHA-256 · {b.hash}</small>
    <Link className="textlink" to="/library">Mục lục chung</Link>
    {b.previous&&<button type="button" className="secondary" onClick={rollback}>Quay lại bản trước</button>}
  </details>
}

export function BookList({home=false}:{home?:boolean}){
  const {options}=useStudy()
  const {models,reading,library}=useBooks(),{allRuns}=useDrills()
  const {data,result,now}=useReview(),q=queue(data,result,now)
  const [query,find]=useField('query','')
  const [scope,filter]=useField('scope','')
  const [kind,setKind]=useField('kind','')
  const [limit,setLimit]=useField('limit',SEARCH_PAGE_SIZE)
  const [missingNotice,setMissingNotice]=useState('')
  const inputRef=useRef<HTMLInputElement>(null)
  const composing=useRef(false)
  const here=useLocation()

  useEffect(()=>{
    const onMissing=(e:Event)=>{
      const detail=(e as CustomEvent<{pathname?:string}>).detail
      if(detail?.pathname===here.pathname){
        setMissingNotice('Mục vừa mở không còn trong kết quả hiện tại.')
      }
    }
    window.addEventListener('jpd-nav-missing',onMissing)
    return ()=>window.removeEventListener('jpd-nav-missing',onMissing)
  },[here.pathname])

  const stats=useMemo(()=>new Map(models.map(m=>[m,progress(m.bank,allRuns,reading.find(r=>r.id===m.deck.id))])),[models,allRuns,reading])
  const kindOpts=useMemo(()=>availableKinds(models,scope),[models,scope])
  const effectiveKind=kind&&kindOpts.some(o=>o.value===kind)?kind:''
  const searchResult=useMemo(
    ()=>home?{normalized:'',active:false,total:0,lessonCount:0,hits:[]}:searchLibrary(models,library,{query,deckId:scope,kind:effectiveKind}),
    [home,models,library,query,scope,effectiveKind]
  )
  const recent=(m:StudyModel)=>reading.find(r=>r.id===m.deck.id)
  if(!models.length)return null

  const index=new Map(models.flatMap(m=>m.book.pack.index.map(e=>[e.id,e] as const)))

  function clearSearch(){
    find('')
    setLimit(SEARCH_PAGE_SIZE)
    setMissingNotice('')
    inputRef.current?.focus()
  }

  function clearAllFilters(){
    find('')
    filter('')
    setKind('')
    setLimit(SEARCH_PAGE_SIZE)
    setMissingNotice('')
    inputRef.current?.focus()
  }

  const shelfModels=(home?models.slice().sort((a,b)=>(recent(b)?.at??0)-(recent(a)?.at??0)):models)
    .filter(m=>!scope||scope===m.deck.id)
    .slice(0,home?1:undefined)

  return <div className="book">
    {home
      ?<div className="titleLine"><h2>Bài đang học · {models.length}</h2><Link className="textlink" to="/library">Tìm trong thư viện</Link></div>
      :<div className="libTop">
        <h1>Thư viện</h1>
        <div className="libTopLinks">
          <Link className="textlink" to="/again">Cần luyện lại</Link>
          <Link className="textlink" to="/review">Ôn hôm nay</Link>
        </div>
      </div>}

    {!home&&<div className="libSearchBar" role="search" aria-label="Tra cứu học liệu">
      <div className="libInputWrap">
        <Search size={18} aria-hidden="true"/>
        <input
          ref={inputRef}
          type="search"
          placeholder="Tìm chữ Nhật, kana, nghĩa Việt, từ ghép…"
          aria-label="Tìm trong mọi bài"
          value={query}
          onCompositionStart={()=>{composing.current=true}}
          onCompositionEnd={e=>{
            composing.current=false
            find(e.currentTarget.value)
            setLimit(SEARCH_PAGE_SIZE)
            setMissingNotice('')
          }}
          onChange={e=>{
            find(e.target.value)
            if(!composing.current){
              setLimit(SEARCH_PAGE_SIZE)
              setMissingNotice('')
            }
          }}
          onKeyDown={e=>{
            if(e.nativeEvent.isComposing||e.keyCode===229||composing.current)return
            if(e.key==='Escape'&&query){
              e.preventDefault()
              clearSearch()
            }
          }}
        />
        {query&&<button type="button" className="libClearBtn" aria-label="Xóa tìm kiếm" onClick={clearSearch}><X size={18}/></button>}
      </div>
      <div className="libFilters">
        <select aria-label="Bài" value={scope} onChange={e=>{filter(e.target.value);setLimit(SEARCH_PAGE_SIZE);setMissingNotice('')}}>
          <option value="">Tất cả bài ({models.length})</option>
          {models.map(m=><option key={m.deck.id} value={m.deck.id}>{m.book.pack.title}</option>)}
        </select>
        <select aria-label="Loại kiến thức" value={effectiveKind} onChange={e=>{setKind(e.target.value);setLimit(SEARCH_PAGE_SIZE);setMissingNotice('')}}>
          <option value="">Tất cả loại</option>
          {kindOpts.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
    </div>}

    {!home&&<div className="libMetaRow">
      <details className="progressNote">
        <summary>Cách tính tiến độ</summary>
        <p>Mỗi mục có câu luyện được tính một lần khi bạn trả lời đúng hoặc sai. Mục chỉ tra và thẻ tự đánh giá được theo dõi riêng.</p>
      </details>
      {!searchResult.active&&<span>{shelfModels.length} bài trong kệ</span>}
    </div>}

    {!home&&!library&&index.size>0&&<details className="card courseIndex"><summary>Mục lục chung · {index.size} bài</summary><ol>
      {[...index.values()].sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true})).map(e=>{
        const m=models.find(m=>m.book.pack.lesson===e.id)
        return <li key={e.id}>{m?<Link className="textlink" to={url(recent(m)?.place??first(m.book.pack))}>{e.title} · Đã nhập</Link>:<span>{e.title} · Chưa cài · {e.status}</span>}</li>
      })}
    </ol></details>}

    {missingNotice&&<p className="statusBanner" role="status">{missingNotice}</p>}

    {!home&&searchResult.active?(
      <section className="searchResultsWrap" aria-label="Kết quả tra cứu">
        {searchResult.total===0?(
          <div className="searchEmptyBox" role="status">
            <p>Không có mục phù hợp{searchResult.normalized?` với “${query.trim()}”`:''}. Thử từ khóa khác hoặc bỏ bộ lọc.</p>
            <button type="button" className="secondary" onClick={clearAllFilters}>Xóa bộ lọc</button>
          </div>
        ):(
          <>
            <div className="searchSummaryBar" role="status">
              <span>Tìm thấy <strong>{searchResult.total}</strong> mục trong {searchResult.lessonCount} bài · Đang hiện {Math.min(limit,searchResult.total)}/{searchResult.total}</span>
              <button type="button" className="textlink" onClick={clearAllFilters}>Xóa bộ lọc</button>
            </div>
            <div className="searchResultsList">
              {searchResult.hits.slice(0,limit).map(hit=>{
                const disp=formatSearchHitDisplay(hit,options)
                const targetUrl=url(hit.model.places.get(hit.unit.id)![0])
                return <Link
                  key={hit.key}
                  className="pick resultRow"
                  data-nav-key={'search-result:'+hit.key}
                  data-result-key={hit.key}
                  to={targetUrl}
                  state={{backKey:here.key,searchReturn:here.pathname}}
                >
                  <div>
                    <div className="resultHead">
                      <strong lang="ja">{disp.primaryJa}</strong>
                      {disp.sound&&<span lang="vi" className="vHanList">{disp.sound}</span>}
                      {disp.reading&&<span className="resultReading" lang="ja">（{disp.reading}）</span>}
                      {disp.meaning&&<span className="resultVi"> · {disp.meaning}</span>}
                    </div>
                    <div className="resultSub">{disp.subline}</div>
                  </div>
                  <span className="resultBadge">{disp.badge}</span>
                </Link>
              })}
            </div>
            {searchResult.total>limit&&<div className="loadMoreWrap">
              <button type="button" className="secondary" onClick={()=>setLimit(n=>n+SEARCH_PAGE_SIZE)}>
                Xem thêm ({Math.min(SEARCH_PAGE_SIZE,searchResult.total-limit)} mục · còn {searchResult.total-limit})
              </button>
            </div>}
          </>
        )}
      </section>
    ):(
      <div className="shelfList">
        {shelfModels.map(m=>{
          const p=m.book.pack,track=recent(m),r=track?resumePlace(track,m):first(p)
          const {remaining,unknown,wrong,eligible,self}=stats.get(m)!
          const doneCount=eligible.size-remaining.length
          const lookupOnlyCount=m.units.filter(u=>!u.targets.length).length
          const dueCount=q.ready.filter(c=>c.id.startsWith(p.deckId+'/')).length
          const next=q.future.find(c=>c.id.startsWith(p.deckId+'/'))
          const origin=classifyBookOrigin(m.book,library,!!signal)
          const resumeUrl=url(r),firstUrl=url(first(p))
          const stateInfo=lessonProgressState({
            hasReading:!!track,
            answeredCount:doneCount,
            eligibleCount:eligible.size,
            resumeUrl,
            firstUrl
          })
          const alerts=[dueCount?`${dueCount} đến hạn`:'',wrong.size?`${wrong.size} lỗi mở`:'',unknown.size?`${unknown.size} chưa nhớ`:''].filter(Boolean).join(' · ')
          return <article key={p.deckId} className="bookHero shelfEntry">
            <div className="shelfHead">
              <span className={'originBadge '+origin.kind}>{origin.label}</span>
              <span className="shelfStatLine">{stateInfo.ratioText}{alerts?` · ${alerts}`:''}</span>
            </div>
            <h2>{p.title}</h2>
            {track?.journey&&<p className="shelfStatLine">Học mới · {stageLabel(track.journey)}</p>}
            <div className="shelfActions">
              {stateInfo.started?(
                <>
                  <Link className="textlink shelfPrimary" to={resumeUrl} state={{resume:true}}>Học tiếp</Link>
                  {stateInfo.showStartLink&&<Link className="textlink" to={firstUrl}>Mở đầu bài</Link>}
                </>
              ):(
                <Link className="textlink shelfPrimary" to={firstUrl}>Mở bài</Link>
              )}
              <Link className="textlink" to={firstUrl} state={{start:true}}>Học mới</Link>
              <Link className="textlink" to={'/practice/'+p.deckId}>Luyện tập</Link>
            </div>
            {!home&&<Sources b={m.book} extra={<>
              {catalogFor(m).missingWorkbook&&<p>Chưa có nội dung Workbook cho bài này.</p>}
              <p>{eligible.size>0?`Đã trả lời ${doneCount}/${eligible.size} mục có câu luyện`:'Bài chỉ tra cứu'} · {self.size} kỹ năng tự đánh giá · {lookupOnlyCount} mục chỉ tra hoặc đọc</p>
              <p>Chưa tự trả lời · {remaining.length} mục</p>
              <p>{dueCount} thẻ có thể ôn · {wrong.size} lỗi đang mở · {unknown.size} chưa nhớ{next?' · Hạn tiếp theo '+time(due(next)):''}</p>
              <p><Link className="textlink" to={'/errors/'+p.deckId}>Sổ lỗi</Link></p>
            </>}/>}
          </article>
        })}
      </div>
    )}
  </div>
}

const searchText=(x:Unit)=>[x.ja,x.vi,x.kana,x.han,x.on,x.kun,...x.refs.map(r=>r.form),...x.compounds.flatMap(c=>[c.text,c.read,c.meaning])].map(v=>fold(v)).join('\n')
export const searchable=(x:Unit,query:string)=>{
  const key=normalizeQuery(query)
  return !key||searchText(x).includes(key)
}
