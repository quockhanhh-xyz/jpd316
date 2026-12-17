import {Fragment,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {Link,useLocation,useNavigate,useParams} from 'react-router-dom'
import {BookOpen,ChevronLeft,ChevronRight,ZoomIn,ZoomOut} from 'lucide-react'
import {useBooks} from './bookContext.tsx'
import {pageBytes,problem,type Collection} from './included.ts'
import type {Pack,Unit} from './pack.ts'

export function Prepare({id,children}:{id:string,children:ReactNode}){
  const {models,stored,ensure}=useBooks()
  const [failure,fail]=useState('')
  const required=models.some(m=>m.deck.id===id)&&!stored.some(b=>b.id===id)
  useEffect(()=>{
    if(required)void ensure([id]).catch(e=>fail(problem(e)))
  },[required,id,ensure])
  if(!required)return children
  return <main className="page compact">{failure?<div role="alert">{failure}
    <div className="srsActions"><button className="primary" onClick={()=>location.reload()}>Thử lại</button><Link to="/">Về kệ sách</Link></div>
  </div>:<p role="status">Đang chuẩn bị bài để lưu tiến độ…</p>}</main>
}
const address=(source:string,page:number)=>'/reader/'+source+'/'+page
export function Origins({id,compact=false}:{id:string,compact?:boolean}){
  const {library,models}=useBooks()
  const l=library?.lessons.find(x=>x.id===id)
  if(!library||!l)return null
  const pack=models.find(m=>m.book.id===id)?.book.pack
  if(!pack?.sources.some(x=>library.sources.some(s=>s.sha256===x.sha256)))return null
  if(compact)return <div className="origins compact">{l.origins.map((o,i)=>{
    const source=library.sources.find(s=>s.id===o.source)!
    const short=source.title.split(' · ')[0]
    const tag=o.status!=='Có trong bản quét'?o.status.toLowerCase():''
    const tip=o.detail||undefined
    return <Fragment key={source.id}>
      {i>0&&<span className="originSep" aria-hidden="true">·</span>}
      <span className="originItem" title={tip}>
        {o.start?<Link to={address(o.source,o.start)} state={{back:true}} title={tip}>{short}</Link>:<span>{short}</span>}
        {tag&&<span className="originTag">({tag})</span>}
      </span>
    </Fragment>
  })}</div>
  return <div className="origins">{l.origins.map(o=>{
    const source=library.sources.find(s=>s.id===o.source)!
    const text=source.title+' · '+o.status
    return <div key={source.id}>{o.start?<Link to={address(o.source,o.start)} state={{back:true}}>{text} ↗</Link>:text}
      {o.detail&&<small> · {o.detail}</small>}</div>
  })}</div>
}
export function PageLinks({pack,item,compact=false}:{pack:Pack,item?:Unit,compact?:boolean}){
  const {library}=useBooks()
  if(!library||!item)return null
  const links=new Map<string,string>()
  for(const r of item.refs){
    const s=library.sources.find(x=>x.id===r.source&&x.sha256===pack.sources.find(y=>y.id===r.source)?.sha256)
    if(s)for(const p of r.places)if(s.pages[p.pdf-1])links.set(address(s.id,p.pdf),s.title+' · PDF '+p.pdf)
  }
  if(!links.size)return null
  const list=<div className="srsActions">{[...links].map(([to,label])=><Link className="textlink" key={to} to={to} state={{back:true}}><BookOpen size={16}/>{label}</Link>)}</div>
  return compact?<details className="quickScan"><summary>Tra trang sách</summary>{list}</details>:list
}
type Source=Collection['sources'][number]
function Sheet({source,n,scale}:{source:Source,n:number,scale:number}){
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
export function Reader(){
  const {library}=useBooks(),{source,page}=useParams(),nav=useNavigate(),{state}=useLocation()
  const s=library?.sources.find(x=>x.id===source),n=Number(page)
  const [scale,zoom]=useState(100),[error,warn]=useState('')
  if(!library||!s||!Number.isInteger(n)||!s.pages[n-1])return <main className="page"><p role="alert">Trang sách không có trong bộ đang mở.</p><Link className="textlink" to="/">Về kệ sách</Link></main>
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
