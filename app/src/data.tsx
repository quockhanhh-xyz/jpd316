import {Intake} from './shelf.tsx'
import {useRef,useState} from 'react'
import {ChevronLeft,ChevronRight,FileJson,ShieldCheck,X} from 'lucide-react'
import {readCatalog,filterRows,totals,vocabulary,type Catalog} from './catalog.ts'
import {SearchBox} from './ui.tsx'
import {ResumeAction,useResumeTarget} from './resumeAction.tsx'

const kinds:Record<string,string>={vocabulary:'Từ vựng',expression:'Biểu đạt',exercise:'Bài tập',footnote:'Chú thích',
  grammar:'Ngữ pháp SGK',grammarCue:'Dấu hiệu ngữ pháp workbook',kanji:'Chữ đích',read:'Mục chỉ đọc'}
const sides={left:'trái',right:'phải',whole:'nguyên trang'}
function Viewer({data:d}:{data:Catalog}){
  const [source,setSource]=useState('')
  const [kind,setKind]=useState('')
  const [list,setList]=useState('')
  const [q,setQ]=useState('')
  const [page,setPage]=useState(0)
  const rows=filterRows(d,source,kind,list,q)
  const block=12
  const all=totals(d.items)
  const words=vocabulary(d)
  const types=[...new Set(d.items.map(x=>x.type))]
  const groups=Object.entries(d.lists)
  const groupsByType=new Map([['kanji',kinds.kanji],['read',kinds.read],['grammar',kinds.grammar],['wm',kinds.grammarCue]])
  const groupName=(id:string)=>groupsByType.get(id)??d.lists[id].name
  return <>
    <div className="metrics">{[[all.count,'Dòng'],[all.locations,'Vị trí nguồn'],[all.eligible,'Đủ điều kiện ôn'],[words.count,'Lượt từ và biểu đạt'],[words.senses,'Mã nghĩa phân biệt']].map(([n,label])=>
      <div key={label} className="card"><b data-stat={label}>{n}</b>{label}</div>)}</div>
    <details className="groups card"><summary>Bảng phân nhóm</summary>
      <table><thead><tr><th>Nhóm</th><th>Dòng</th><th>Vị trí</th><th>Mã nghĩa</th></tr></thead><tbody>
      {groups.map(([id])=>{
        const a=totals(d.items.filter(x=>x.list===id))
        return <tr key={id} data-group={id}><td>{groupName(id)}</td><td>{a.count}</td><td>{a.locations}</td><td>{a.senses}</td></tr>
      })}</tbody></table><p>Một mã nghĩa có thể xuất hiện ở nhiều nhóm.</p></details>
    <section className="card records">
      <SearchBox q={q} set={v=>{setQ(v);setPage(0)}}/>
      <div className="filters">
        <label>Nguồn<select value={source} onChange={e=>{setSource(e.target.value);setPage(0)}}><option value="">Tất cả nguồn</option>{Object.entries(d.sources).map(([k,s])=><option key={k} value={k}>{s.title}</option>)}</select></label>
        <label>Loại<select value={kind} onChange={e=>{setKind(e.target.value);setPage(0)}}><option value="">Tất cả loại</option>{types.map(k=><option key={k} value={k}>{Object.hasOwn(kinds,k)?kinds[k]:k}</option>)}</select></label>
        <label>Nhóm<select value={list} onChange={e=>{setList(e.target.value);setPage(0)}}><option value="">Tất cả nhóm</option>{groups.map(([k])=><option key={k} value={k}>{groupName(k)}</option>)}</select></label>
      </div>
      <div className="pager"><span role="status">{rows.length? (page*block+1)+'–'+Math.min(rows.length,(page+1)*block)+' / '+rows.length+' dòng':'Không tìm thấy dòng phù hợp.'}</span>
        <button className="icon" disabled={!page} aria-label="Trang trước" onClick={()=>setPage(page-1)}><ChevronLeft/></button>
        <button className="icon" disabled={(page+1)*block>=rows.length} aria-label="Trang sau" onClick={()=>setPage(page+1)}><ChevronRight/></button></div>
      {rows.slice(page*block,(page+1)*block).map(x=><details key={x.id}><summary><b lang="ja">{x.ja}</b> {x.reading&&<span lang="ja">{x.reading}</span>} · {x.vi}</summary>
        <p>{groupName(x.list)} · {x.id} · Mã nghĩa {x.senseId}</p>
        <ul>{x.locations.map((loc,i)=><li key={i}>{d.sources[loc.source].title} · PDF {loc.pdf} ({sides[loc.side]}) · Trang in {loc.printed??'—'} {loc.zone&&' · '+loc.zone}</li>)}</ul></details>)}
    </section>
  </>
}

export function DataPage(){
  const [data,setData]=useState<Catalog>()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const plan=useResumeTarget()
  const input=useRef<HTMLInputElement>(null)
  async function choose(file?:File){
    if(!file)return
    setBusy(true);setError('')
    try{setData(await readCatalog(file))}
    catch(e){setError(e instanceof Error?e.message:'Không thể mở danh mục.')}
    finally{setBusy(false)}
  }
  return <main className="page dataPage">
    <h1>Dữ liệu trên máy</h1><Intake/><h2>Xem danh mục đối chiếu</h2>
    <p className="lead"><ShieldCheck size={19}/> Chỉ đọc trong bộ nhớ. Rời trang hoặc tải lại để xóa bản xem tạm.</p>
    <section className="card picker"><h2>Danh mục đối chiếu · Chỉ đọc</h2>
      <p>{data?'Bài '+data.lesson+' · '+data.datasetVersion:'Chưa mở danh mục. Chọn tệp JSON riêng, tối đa 5 MiB.'}</p>
      <input type="file" accept="application/json,.json" hidden ref={input} onChange={e=>{
        const file=e.currentTarget.files?.[0];e.currentTarget.value='';void choose(file)
      }}/>
      {data?<button className="secondary" onClick={()=>{setData(undefined);setError('')}}><X size={17}/>Đóng danh mục</button>:
      <button className="primary" disabled={busy} onClick={()=>input.current?.click()}><FileJson size={19}/>Chọn tệp để xem danh mục</button>}
      {busy&&<p role="status">Đang kiểm tra tệp…</p>}
      {error&&<p className="warning" role="alert">{error}</p>}</section>
    {data&&<Viewer data={data}/>}
    <div className="returnDemo"><h3>{plan.primary.isDemo?'Quay lại bài học thử':'Quay lại việc học'}</h3><div className="srsActions"><ResumeAction showSecondary/></div></div>
  </main>
}
