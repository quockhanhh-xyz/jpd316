import {Fragment,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Link,useLocation,useNavigate,useParams} from 'react-router-dom'
import {ArrowRight,BookOpen,ChevronLeft,ChevronRight,ZoomIn,ZoomOut} from 'lucide-react'
import {useBooks} from './bookContext.tsx'
import {hasImages,pageBytes,problem,type LegacyCollection} from './included.ts'
import {placeFor,type Pack,type StudyModel,type Unit} from './pack.ts'
import {url} from './model.ts'
import {groupLabel,sectionOf,sourceLabelForRef} from './sourceFilters.ts'
import {resolveLegacyPage} from './legacyPage.ts'
export {Prepare} from './prepare.tsx'

const address=(source:string,page:number)=>'/reader/'+source+'/'+page
const fullStatus=new Set(['Đầy đủ','Có trong bản quét'])
export function Origins({id,compact=false}:{id:string,compact?:boolean}){
  const {library,models}=useBooks()
  const l=library?.lessons.find(x=>x.id===id)
  if(!library||!l)return null
  const pack=models.find(m=>m.book.id===id)?.book.pack
  if(!pack?.sources.some(x=>library.sources.some(s=>s.sha256===x.sha256)))return null
  const withImages=hasImages(library)
  if(compact)return <div className="origins compact">{l.origins.map((o,i)=>{
    const source=library.sources.find(s=>s.id===o.source)!
    const short=source.title.split(' · ')[0]
    const tag=!fullStatus.has(o.status)?o.status.toLowerCase():''
    const tip=o.detail||undefined
    return <Fragment key={source.id}>
      {i>0&&<span className="originSep" aria-hidden="true">·</span>}
      <span className="originItem" title={tip}>
        {withImages&&o.start?<Link to={address(o.source,o.start)} state={{back:true}} title={tip}>{short}</Link>:<span>{short}</span>}
        {tag&&<span className="originTag">({tag})</span>}
      </span>
    </Fragment>
  })}</div>
  return <div className="origins">{l.origins.map(o=>{
    const source=library.sources.find(s=>s.id===o.source)!
    const text=source.title+' · '+o.status
    return <div key={source.id}>{withImages&&o.start?<Link to={address(o.source,o.start)} state={{back:true}}>{text} ↗</Link>:text}
      {o.detail&&<small> · {o.detail}</small>}</div>
  })}</div>
}
export function PageLinks({pack,item,compact=false}:{pack:Pack,item?:Unit,compact?:boolean}){
  const {library}=useBooks()
  if(!library||!item)return null
  if(hasImages(library)){
    const links=new Map<string,string>()
    for(const r of item.refs){
      const s=library.sources.find(x=>x.id===r.source&&x.sha256===pack.sources.find(y=>y.id===r.source)?.sha256)
      if(s)for(const p of r.places)if(s.pages[p.pdf-1])links.set(address(s.id,p.pdf),s.title+' · PDF '+p.pdf)
    }
    if(!links.size)return null
    const list=<div className="srsActions">{[...links].map(([to,label])=><Link className="textlink" key={to} to={to} state={{back:true}}><BookOpen size={16}/>{label}</Link>)}</div>
    return compact?<details className="quickScan"><summary>Tra trang sách</summary>{list}</details>:list
  }
  if(!compact)return null
  const cites=[...new Set(item.refs.map(r=>{
    const printed=[...new Set(r.places.map(pl=>pl.printed).filter(Boolean))]
    return [sourceLabelForRef(r,pack.sources),sectionOf(r,pack.sources).label,groupLabel(r.group),printed.length?'tr. '+printed.join(', '):''].filter(Boolean).join(' · ')
  }))]
  if(!cites.length)return null
  return <details className="quickScan"><summary>Nguồn</summary><div className="sourceRefs">{cites.map(line=><span key={line}>{line}</span>)}</div></details>
}
type LegacySource=LegacyCollection['sources'][number]
function Sheet({source,n,scale}:{source:LegacySource,n:number,scale:number}){
  const page=source.pages[n-1]
  const viewport=useRef<HTMLDivElement>(null),previous=useRef(scale)
  useLayoutEffect(()=>{
    const el=viewport.current
    if(!el)return
    const ratio=scale/previous.current
    el.scrollLeft=(el.scrollLeft+el.clientWidth/2)*ratio-el.clientWidth/2
    el.scrollTop=(el.scrollTop+el.clientHeight/2)*ratio-el.clientHeight/2
    previous.current=scale
  },[scale])
  const [src,set]=useState(''),[error,warn]=useState(''),[tries,retry]=useState(0)
  useEffect(()=>{
    let active=true,object=''
    pageBytes(source.id,page).then(raw=>{
      if(active){
        object=URL.createObjectURL(new Blob([raw],{type:'image/jpeg'}))
        set(object)
      }
    }).catch(e=>{if(active)warn(problem(e))})
    return ()=>{active=false;if(object)URL.revokeObjectURL(object)}
  },[page,source.id,tries])
  if(error)return <p role="alert">Không đọc được trang {n}. {error} <button className="secondary" onClick={()=>{warn('');set('');retry(k=>k+1)}}>Thử lại</button></p>
  return <div ref={viewport} className="scanWindow" tabIndex={0} aria-label="Khung đọc, dùng phím mũi tên để cuộn">
    {!src?<p role="status" style={{aspectRatio:page.width+'/'+page.height}}>Đang mở trang {n}…</p>:<img width={page.width} height={page.height} src={src} style={{width:scale+'%'}} alt={source.title+' · PDF '+n+' · '+page.label}
      onError={()=>warn('Ảnh hỏng.')} onLoad={e=>{if(e.currentTarget.naturalWidth!==page.width||e.currentTarget.naturalHeight!==page.height)warn('Kích thước ảnh không khớp.')}}/>}
  </div>
}
function LegacyPageBridge({source,n}:{source?:string,n:number}){
  const {library,models}=useBooks(),nav=useNavigate(),{state}=useLocation()
  const {source:book,validPage,matches}=resolveLegacyPage(source,n,models,library)
  const canGoBack=!!state?.back&&history.state?.idx>0
  const lessonUrl=(m:StudyModel,tab?:'scene'|'word'|'grammar'|'kanji')=>{
    const a=m.book.pack.activities[0]
    return url({...placeFor(m.book.pack,a.id,a.lines[0].id),...(tab?{tab}:{})})
  }
  const printedAll=[...new Set(matches.flatMap(x=>x.printed))]
  return <main className="page compact reader readerBridge">
    <div className="titleLine">
      {canGoBack&&<button className="textlink" onClick={()=>nav(-1)}><ChevronLeft size={18}/>Quay lại</button>}
      <h1>{book?book.title:'Liên kết trang nguồn cũ'}{validPage?' · Trang '+n:''}</h1>
    </div>
    {printedAll.length>0&&<p className="scanLabel">Trang in đối chiếu · tr. {printedAll.join(', ')}</p>}
    {matches.length===1?(()=>{
      const {model:m,lesson:l,items}=matches[0]
      return <section className="card sheet">
        <div className="kicker">Liên kết trang sách cũ → Bài học</div>
        <h2>{l?'Bài '+l.number+' · '+l.ja:m.book.pack.title}</h2>
        {l?.vi&&<p>{l.vi}</p>}
        <div className="srsActions">
          <Link className="primary" to={lessonUrl(m)}>Mở bài học <ArrowRight size={16}/></Link>
          <Link className="secondary" to={lessonUrl(m,'word')}>Từ vựng</Link>
          <Link className="secondary" to={lessonUrl(m,'grammar')}>Ngữ pháp</Link>
          <Link className="secondary" to={lessonUrl(m,'kanji')}>Kanji</Link>
        </div>
        {!!items.length&&<div className="bridgeItems">
          <h3>Mục kiến thức tại trang này ({items.length})</h3>
          <div className="srsActions">{items.slice(0,16).map(u=>{
            const place=m.places.get(u.id)?.[0]
            return place?<Link key={u.id} className="pick" to={url(place)}><span lang="ja">{u.ja}</span> · {u.vi}</Link>:null
          })}</div>
        </div>}
      </section>
    })():matches.length>1?<section className="card sheet">
      <div className="kicker">Trang nằm giữa nhiều bài</div>
      <h2>Chọn bài liên quan ({matches.length})</h2>
      <div className="bridgeChoices">{matches.map(({model:m,lesson:l,printed,items})=><div key={m.deck.id} className="card bridgeChoice">
        <div>
          <h3>{l?'Bài '+l.number+' · '+l.ja:m.book.pack.title}</h3>
          {l?.vi&&<p>{l.vi}</p>}
          {(printed.length>0||items.length>0)&&<small>{[printed.length?'tr. '+printed.join(', '):'',items.length?items.length+' mục kiến thức':''].filter(Boolean).join(' · ')}</small>}
        </div>
        <div className="srsActions">
          <Link className="primary" to={lessonUrl(m)}>Mở bài <ArrowRight size={16}/></Link>
          <Link className="textlink" to={lessonUrl(m,'word')}>Từ vựng</Link>
          <Link className="textlink" to={lessonUrl(m,'kanji')}>Kanji</Link>
        </div>
      </div>)}</div>
    </section>:<section className="card sheet" role="status">
      <h2>Không tìm thấy bài gắn trực tiếp với trang này</h2>
      <p>Bản web giữ dữ liệu kiến thức có cấu trúc và không kèm ảnh quét sách. Dữ liệu học trên máy không bị ảnh hưởng. Bạn có thể mở thư viện để chọn bài hoặc quay lại vị trí trước.</p>
      <div className="srsActions">
        {canGoBack&&<button type="button" className="secondary" onClick={()=>nav(-1)}>Quay lại vị trí trước</button>}
        <Link className="primary" to="/library">Về thư viện</Link>
        <Link className="textlink" to="/">Về trang chủ</Link>
      </div>
    </section>}
  </main>
}
export function Reader(){
  const {library}=useBooks(),{source,page}=useParams(),nav=useNavigate(),{state}=useLocation()
  const n=Number(page)
  const [scale,zoom]=useState(100),[error,warn]=useState('')
  if(!hasImages(library))return <LegacyPageBridge source={source} n={n}/>
  const s=library.sources.find(x=>x.id===source)
  if(!s||!Number.isInteger(n)||!s.pages[n-1])return <main className="page"><p role="alert">Trang sách không có trong bộ đang mở.</p><Link className="textlink" to="/">Về kệ sách</Link></main>
  const total=s.pages.length
  function go(value:number){
    if(!Number.isInteger(value)||value<1||value>total){warn('Nhập số trang PDF từ 1 đến '+total+'.');return}
    const menu=document.querySelector<HTMLDetailsElement>('.scanMenu')
    if(menu?.open){menu.open=false;menu.querySelector('summary')?.focus({preventScroll:true})}
    warn('');nav(address(source!,value),{replace:true,state})
  }
  return <main className="page reader">
    <div className="titleLine">
      <button className="textlink" onClick={()=>state?.back&&history.state?.idx>0?nav(-1):nav('/',{replace:true})}><ChevronLeft size={18}/>Quay lại</button>
      <h1>{s.title}<span lang="ja"> · {s.ja}</span></h1>
    </div>
    <div className="controls">
      <details className="scanMenu"><summary>Mục lục và số trang</summary><section><p>{s.note}</p><select aria-label="Mục lục theo bài" value="" onChange={e=>go(Number(e.target.value))}>
        <option value="" disabled>Chọn bài trong sách</option>
        <option value="1">Đọc từ đầu</option><option value={s.toc}>Mục lục gốc</option>
        {library.lessons.map(l=>{
          const o=l.origins.find(a=>a.source===source)
          return <option key={l.id} disabled={!o?.start} value={o?.start??''}>Bài {l.number} · {o?.title||l.ja} · {o?.status}</option>
        })}
      </select>
      <form key={n} onSubmit={e=>{e.preventDefault();go(Number(new FormData(e.currentTarget).get('page')))}} noValidate>
        <label>Trang PDF <input name="page" type="number" inputMode="numeric" defaultValue={n} min={1} max={total}/></label>
        <button className="secondary">Đến trang</button>
      </form></section></details>
      <div>
        <button aria-label="Trang trước" disabled={n===1} onClick={()=>go(n-1)}><ChevronLeft/></button>
        <strong aria-live="polite">Trang PDF {n}/{total}</strong>
        <button aria-label="Trang sau" disabled={n===total} onClick={()=>go(n+1)}><ChevronRight/></button>
      </div>
      <div>
        <button aria-label="Thu nhỏ" disabled={scale<=50} onClick={()=>zoom(scale-50)}><ZoomOut/></button>
        <span>{scale}%</span>
        <button aria-label="Phóng to" disabled={scale>=1000} onClick={()=>zoom(scale+50)}><ZoomIn/></button>
        <button onClick={()=>zoom(100)}>Vừa chiều ngang</button>
      </div>
    </div>
    {error&&<p role="alert">{error}</p>}
    <p className="scanLabel" lang="vi">{s.pages[n-1].label}</p>
    <Sheet source={s} n={n} scale={scale} key={s.id+n}/>
  </main>
}
