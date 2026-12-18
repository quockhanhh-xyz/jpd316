import {useEffect,useMemo,useState} from 'react'
import {Link,useNavigate} from 'react-router-dom'
import {hasImages,online} from './included.ts'
import {ArrowRight,BookOpen,CalendarDays,ChevronDown} from 'lucide-react'
import {BookList,Intake} from './shelf.tsx'
import {Origins} from './reader.tsx'
import {useBooks} from './bookContext.tsx'
import {useDrills} from './drillContext.tsx'
import {useReview} from './reviewContext.tsx'
import {progress,resumePlace} from './progress.ts'
import {placeFor,type StudyModel} from './pack.ts'
import {url} from './model.ts'
import {firstPlaceOf,lessonDisplay} from './resumeTarget.ts'
import {ResumeAction,useResumeTarget} from './resumeAction.tsx'
import {formatProgressRatio} from './studyDisplay.ts'
import './personal.css'

// Record the shelf as the first history entry. Explicit hash routes always win.
let enter=online&&!location.hash
if(enter)history.replaceState(history.state,'',location.pathname+location.search+'#/')

const CHUNK_SIZE=5

export function Personal({search=false}:{search?:boolean}){
  const {library,models,reading,stored,ready,access}=useBooks()
  const {allRuns}=useDrills()
  const {loaded}=useReview()
  const plan=useResumeTarget()
  const navigate=useNavigate()
  const [activeChunk,setActiveChunk]=useState(0)
  const [deferUpdate,setDeferUpdate]=useState(false)

  const lessonPath=(m:StudyModel)=>{
    const r=reading.find(x=>x.id===m.deck.id)
    return url(r?resumePlace(r,m):firstPlaceOf(m))
  }

  const autoNext=plan.primary.kind==='loading'||plan.primary.kind==='empty'?undefined:plan.primary.to

  useEffect(()=>{
    if(!enter||!loaded||!ready)return
    enter=false
    if(!search&&location.hash==='#/'&&autoNext&&access==='ready'){
      navigate(autoNext,{state:plan.primary.state??{resume:true}})
    }
  },[access,loaded,ready,autoNext,navigate,search,plan.primary.state])

  const changed=useMemo(()=>access!=='ready'?[]:library?.lessons.filter(l=>{
    const s=stored.find(b=>b.id===l.id)
    if(!s||s.hash===l.hash)return false
    return l.version.localeCompare(s.pack.datasetVersion,'en',{numeric:true})>=0
  })??[],[access,library,stored])

  const chunks=useMemo(()=>{
    const out:{index:number,label:string,firstId:string}[]=[]
    for(let i=0;i<models.length;i+=CHUNK_SIZE){
      const slice=models.slice(i,i+CHUNK_SIZE)
      const firstInfo=lessonDisplay(slice[0],library)
      const lastInfo=lessonDisplay(slice[slice.length-1],library)
      const startNum=firstInfo.num||i+1
      const endNum=lastInfo.num||i+slice.length
      const label=startNum===endNum
        ?String(startNum).padStart(2,'0')
        :`${String(startNum).padStart(2,'0')}–${String(endNum).padStart(2,'0')}`
      out.push({index:out.length,label,firstId:slice[0].deck.id})
    }
    return out
  },[models,library])

  const withImages=hasImages(library)

  // Search-first Library view: no duplicate welcome block after the list.
  if(search){
    return <main className="page personal">
      <BookList/>
      {!!changed.length&&!deferUpdate&&<div className="statusBanner noticeText">
        <span>Có bản cập nhật mới cho {changed.length} bài (giữ nguyên tiến độ, ghi chú và lịch ôn).</span>
        <Link className="secondary" to="/import" state={{autoIncluded:true}}>Cập nhật từ bộ có sẵn</Link>
        <button type="button" className="textlink" onClick={()=>setDeferUpdate(true)}>Để sau</button>
      </div>}
    </main>
  }

  function jumpToChunk(chunkIndex:number,firstDeckId:string){
    setActiveChunk(chunkIndex)
    const row=document.getElementById('lesson-'+firstDeckId)
    if(!row)return
    row.scrollIntoView({behavior:'instant',block:'start'})
    const link=row.querySelector<HTMLElement>('a.lessonName')
    link?.focus({preventScroll:true})
  }

  const currentDeckId=plan.currentModel?.deck.id??models[0]?.deck.id
  const contextKicker=plan.primary.kind==='review'
    ?'Đang ôn theo lịch'
    :plan.primary.kind==='drill'
      ?'Phiên luyện đang dở'
      :plan.primary.kind==='reading'
        ?'Đang học gần nhất'
        :plan.primary.kind==='start-lesson'
          ?'Bắt đầu lộ trình'
          :plan.primary.kind==='loading'
            ?'Đang chuẩn bị'
            :'Chưa có bài học'

  const heroModel=plan.primary.deckId?models.find(m=>m.deck.id===plan.primary.deckId):plan.currentModel
  const heroLesson=heroModel&&['reading','start-lesson'].includes(plan.primary.kind)?lessonDisplay(heroModel,library):undefined

  return <main className="page personal">
    <section className="homeHero dayPlan" aria-labelledby="homeHeroTitle">
      <div className="homeHeroHead">
        <span className="homeContext">{contextKicker}{heroLesson&&heroLesson.num?` · Bài ${heroLesson.num}`:''}</span>
        <Link className="dayQueue" to="/review">
          <CalendarDays size={14}/>
          {loaded?<>Đến hạn ôn: <strong>{plan.dueCount}</strong> thẻ</>:<>Đang mở lịch…</>}
        </Link>
      </div>
      <div className="homeHeroBody">
        <div className="homeHeroCopy">
          <h1 id="homeHeroTitle">
            {heroLesson?<span lang="ja">{heroLesson.ja}</span>:plan.primary.contextTitle}
          </h1>
          <p className="homeHeroSub">{heroLesson?(heroLesson.vi||plan.primary.contextDetail):plan.primary.contextDetail}</p>
        </div>
        <div className="homeHeroActions">
          {loaded?<ResumeAction mark showSecondary/>:<span role="status" className="muted">Đang kiểm tra phiên học…</span>}
        </div>
      </div>
      <div className="homeQuickLinks" aria-label="Lối tắt">
        <Link to="/again">Cần luyện lại</Link>
        <Link to="/review">Lịch ôn</Link>
        <Link to="/review/backup">Sao lưu</Link>
        <Link to="/data">Dữ liệu</Link>
      </div>
    </section>

    {online&&<p className="storageFoot">Tiến độ lưu riêng trên trình duyệt này. Hãy <Link className="inlineLink" to="/review/backup">sao lưu</Link> trước khi đổi máy hoặc xóa dữ liệu.</p>}

    {!!changed.length&&!deferUpdate&&<div className="statusBanner noticeText">
      <span>Có bản cập nhật mới cho {changed.length} bài (giữ nguyên tiến độ, ghi chú và lịch ôn).</span>
      <Link className="secondary" to="/import" state={{autoIncluded:true}}>Cập nhật từ bộ có sẵn</Link>
      <button type="button" className="textlink" onClick={()=>setDeferUpdate(true)}>Để sau</button>
    </div>}

    {library&&withImages&&<section>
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

    {!ready&&!models.length&&<section className="card settingsCard" role="status">
      <p>Đang tải danh sách bài học…</p>
    </section>}

    {ready&&!models.length&&<section className="card errorCard" role="status">
      <h2>Chưa có bài học nào trong hồ sơ</h2>
      <p>Không tải được bộ có sẵn hoặc hồ sơ hiện đang trống. Bạn có thể thử tải lại hoặc nhập gói JSON từ máy.</p>
      <div className="srsActions">
        <button type="button" className="primary" onClick={()=>location.reload()}>Thử tải lại</button>
        <Link className="secondary" to="/import">Nhập học liệu từ máy</Link>
      </div>
    </section>}

    {!!models.length&&<section aria-labelledby="lessons">
      <div className="tocHeader">
        <h2 id="lessons" tabIndex={-1}>Mục lục · {models.length} bài</h2>
        {chunks.length>1&&<div className="tocJumps" role="group" aria-label="Nhảy nhanh theo nhóm 5 bài">
          {chunks.map(c=><button
            key={c.firstId}
            type="button"
            className="tocJumpBtn"
            aria-pressed={activeChunk===c.index}
            onClick={()=>jumpToChunk(c.index,c.firstId)}
          >{c.label}</button>)}
        </div>}
      </div>
      <div className="courseList">{models.map((m,idx)=>{
        const p=m.book.pack,r=reading.find(x=>x.id===p.deckId)
        const info=lessonDisplay(m,library)
        const numDisplay=info.num?String(info.num).padStart(2,'0'):String(idx+1).padStart(2,'0')
        const {eligible,remaining}=progress(m.bank,allRuns,r)
        const answeredCount=eligible.size-remaining.length
        const started=!!r||answeredCount>0
        const isCurrent=p.deckId===currentDeckId
        const ratioText=formatProgressRatio(answeredCount,eligible.size)
        const firstUrl=url(firstPlaceOf(m))
        const tabPath=(tab:'word'|'grammar'|'kanji')=>url({...placeFor(p,p.activities[0].id,p.activities[0].lines[0].id),tab})
        return <article
          key={p.deckId}
          id={'lesson-'+p.deckId}
          className={'chapter'+(isCurrent?' isCurrent':'')}
          data-lesson={info.num||idx+1}
        >
          <div className="chapterRowMain">
            <Link to={lessonPath(m)} state={{resume:true}} className="lessonName">
              <span className="chapterNum">{numDisplay}</span>
              <span className="chapterTitles">
                <span className="chapterJa" lang="ja">{info.ja}</span>
                {info.vi&&<span className="chapterVi">{info.vi}</span>}
              </span>
              <span className="chapterRight">
                <span className="chapterStat">{ratioText}</span>
                <span className="chapterActionTag">{started?'Học tiếp':'Mở bài'}</span>
              </span>
            </Link>
            <details className="chapterDetails">
              <summary aria-label={`Mục nhanh và nguồn Bài ${info.num||idx+1}`}>
                <span>Mục bài {numDisplay}</span><ChevronDown size={14}/>
              </summary>
              <div className="chapterExpandBody">
                <div className="chapterTabs" aria-label={`Mục nhanh Bài ${info.num||idx+1}`}>
                  <Link to={tabPath('word')}>Từ vựng</Link>
                  <Link to={tabPath('grammar')}>Ngữ pháp</Link>
                  <Link to={tabPath('kanji')}>Kanji</Link>
                  <Link to={'/practice/'+p.deckId}>Luyện tập</Link>
                  <Link to="/review/cards" state={{deck:p.deckId}}>Thẻ ôn</Link>
                  <Link to={firstUrl}>Mở đầu bài</Link>
                </div>
                <div className="chapterFootMeta">
                  <span>{started?(answeredCount===eligible.size&&eligible.size>0?'Hoàn thành':'Đang học'):'Chưa học'} · {eligible.size>0?`${answeredCount}/${eligible.size} mục có câu luyện`:'Chỉ tra cứu'}</span>
                  <Origins id={p.deckId} compact/>
                </div>
              </div>
            </details>
          </div>
        </article>
      })}</div>
    </section>}

    <details className="card sheet"><summary>Quản lý học liệu nâng cao</summary><Intake/></details>
  </main>
}
