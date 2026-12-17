import {useState,useMemo} from 'react'
import {Link,useNavigate} from 'react-router-dom'
import {useBooks} from './bookContext.tsx'
import {useDrills} from './drillContext.tsx'
import {createRun} from './drillSession.ts'
import {modes,standard,type Filter} from './drillPlan.ts'
import {skills,subjects,type Group} from './demo/drills.ts'
import {progress} from './progress.ts'
import {planMix,sources} from './mix.ts'
import {PracticeSwitch,runPath,resultPath} from './drillLinks.tsx'
import './mix.css'

export default function MixView(){
 const {models}=useBooks(),{runs,stars,create}=useDrills(),go=useNavigate()
 const [ids,pick]=useState(()=>models.map(m=>m.deck.id))
 const [f,set]=useState<Filter>({...standard,count:10})
 const [seed,roll]=useState(()=>Math.imul(Date.now(),2654435761))
 const weak=useMemo(()=>models.flatMap(m=>[...progress(m.bank,runs).weak]),[runs,models])
 const scope=useMemo(()=>models.filter(m=>ids.includes(m.deck.id)),[models,ids])
 const {questions,available,parts}=useMemo(()=>planMix(scope,f,stars,weak,seed),[scope,f,stars,weak,seed])
 const pair=f.mode==='match',cards=f.mode==='cards',valid=questions.length>=(pair?2:1)
 const change=(patch:Partial<Filter>)=>set({...f,...patch})
 const drafts=runs.filter(r=>r.editions&&!r.ended)
 const select=(lo:number,hi:number)=>pick(models.filter(m=>{
   const n=Number(m.book.pack.lesson.split('-').at(-1));return n>=lo&&n<=hi
 }).map(m=>m.deck.id))
 const start=()=>{
   if(!valid)return
   const r=createRun(questions,f,scope[0].deck,seed)
   r.editions=sources(questions,scope)
   create(r);go(runPath(r.id))
 }
 const custom=!!(f.groups.length||((cards||pair)&&f.direction==='reading'))
 return <main className="page mix">
  <PracticeSwitch mode="multi"/>
  <div className="titleLine"><h1>Luyện nhiều bài</h1><Link to="/review">Ôn hôm nay</Link></div>
  <p>Trộn câu từ những bài đã cài. Luyện tự do giữ nguyên lịch ôn của bạn.</p>
  {!!drafts.length&&<section className="card sheet"><h2>Phiên đang làm</h2>{drafts.map(r=><p key={r.id}><Link className="textlink" to={runPath(r.id)}>Tiếp tục · {modes[r.filter.mode]} · {Object.keys(r.editions!).length} bài · {r.cursor+1}/{r.order.length}</Link></p>)}</section>}
  <section className="card sheet">
   <h2>Luyện nhiều bài · Đề nhanh</h2>
   <p>Chọn toàn bộ bài đã cài. Điểm tính theo lần nộp đầu, kể cả câu để trống. Bạn có thể sửa trước khi nộp. Không chấm phần tự viết.</p>
   <div className="srsActions">{[20,50].map(n=><button key={n} className="secondary" onClick={()=>{pick(models.map(m=>m.deck.id));set({...standard,mode:'exam',count:n})}}>{n===20?'Đề nhanh':'Đề dài'} · {n} câu</button>)}</div>
   <h2>Chọn bài · {scope.length}/{models.length}</h2>
   <div className="srsActions"><button className="secondary" onClick={()=>pick(models.map(m=>m.deck.id))}>Tất cả</button>
   {[[1,5],[6,10],[11,15],[16,20],[11,16]].map(([lo,hi])=><button className="secondary" key={hi} onClick={()=>select(lo,hi)}>{String(lo).padStart(2,'0')}–{String(hi).padStart(2,'0')}</button>)}
   <button className="textlink" onClick={()=>pick([])}>Bỏ chọn</button></div>
   <details className="advanced"><summary>Chọn từng bài và xem số câu</summary><div className="mixBooks">{models.map(({book:b})=>{
    const info=parts.find(p=>p.id===b.id)
    return <label key={b.id}><input type="checkbox" checked={ids.includes(b.id)} onChange={e=>pick(e.target.checked?[...ids,b.id]:ids.filter(x=>x!==b.id))}/>
    <span>{b.pack.title}{info&&<small>{!info.candidates?'Không có câu theo bộ lọc':info.candidates+' ứng viên · '+(info.count?info.count+' câu được chọn':questions.length>=f.count?'Đã đủ số câu':'Trùng thẻ hoặc thiếu ngữ cảnh')}</small>}</span></label>
   })}</div></details>
   {!models.length&&<Link to="/import">Nhập bộ học liệu</Link>}
  </section>
  <section className="card sheet">
   <h2>Thiết lập phiên</h2>
   <div className="mixFilters">
    <label>Chế độ<select value={f.mode} onChange={e=>change({mode:e.target.value as Filter['mode'],skill:'all',direction:'meaning',count:e.target.value==='match'?6:10})}>{Object.entries(modes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    {cards?<label>Chiều luyện<select value={f.direction==='reading'?'meaning':f.direction} onChange={e=>change({direction:e.target.value as Filter['direction']})}><option value="meaning">Nhật → Việt</option><option value="reverse">Việt → Nhật</option></select></label>:
    !pair&&<label>Kỹ năng<select value={f.skill} onChange={e=>change({skill:e.target.value as Filter['skill']})}><option value="all">Tất cả</option>{Object.entries(skills).filter(([k])=>f.mode!=='write'||['writing','reading','part','gap'].includes(k)).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
    <label>Phạm vi<select value={f.scope} onChange={e=>change({scope:e.target.value as Filter['scope']})}><option value="all">Tất cả</option><option value="weak">Cần luyện lại</option><option value="stars">Đã đánh dấu</option></select></label>
    <label>Số câu<select value={f.count} onChange={e=>change({count:Number(e.target.value)})}>{(pair?[2,3,4,5,6]:[1,2,3,5,10,16,20,30,50]).map(k=><option key={k}>{k}</option>)}</select></label>
   </div>
   <details className="advanced"><summary>Tùy chỉnh{custom?' · Đang lọc':''}</summary>
    <div className="mixFilters">
     <label>Loại kiến thức<select value={f.groups[0]??''} onChange={e=>change({groups:e.target.value?[e.target.value as Group]:[]})}><option value="">Tất cả</option>{Object.entries(subjects).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
     {(cards||pair)&&<div><div className="chips"><button type="button" className="pick" aria-pressed={f.direction==='reading'} onClick={()=>change({direction:f.direction==='reading'?'meaning':'reading'})}>Chữ → Cách đọc</button></div></div>}
    </div>
   </details>
   <p role="status">{available} câu phù hợp · {questions.length} câu trong lượt này · {parts.filter(p=>p.count).length} bài đóng góp</p>
   {pair&&questions.length<f.count&&<p>Các cặp trùng mặt chữ, trùng đáp án hoặc thiếu ngữ cảnh phân biệt được lọc ra. <button className="textlink" onClick={()=>change({mode:'guide',direction:'meaning'})}>Chuyển sang học có hướng dẫn</button></p>}
   {!valid&&<p>{pair?'Ghép cần ít nhất hai cặp khác nhau. Thử thẻ ghi nhớ hoặc chọn thêm bài.':'Chọn thêm bài hoặc đổi bộ lọc để có câu phù hợp.'}</p>}
   <div className="srsActions"><button className="primary" disabled={!valid} onClick={start}>{drafts.length?'Tạo phiên mới':'Bắt đầu luyện'}</button><button className="textlink" onClick={()=>roll(Math.imul(seed,1664525)+1013904223)}>Trộn lại</button></div>
  </section>
  {runs.filter(r=>r.editions&&r.ended).map(r=><p key={r.id}><Link to={resultPath(r.id)}>Kết quả · {modes[r.filter.mode]} · {new Date(r.updated).toLocaleString('vi-VN')}</Link></p>)}
 </main>
}
