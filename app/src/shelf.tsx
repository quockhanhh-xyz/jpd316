import {useMemo} from 'react'
import {useField} from './navigation.tsx'
import {useLocation} from 'react-router-dom'
import {useStudy} from './ui.tsx'
import {Link,useNavigate} from 'react-router-dom'
import {ArrowRight,BookOpen,FileUp,ShieldCheck,CalendarDays} from 'lucide-react'
import {fold,initial,url} from './model.ts'
import {placeFor,type StudyModel,type Unit,type Pack,type Book} from './pack.ts'
import {useBooks} from './bookContext.tsx'
import {useReview} from './reviewContext.tsx'
import {resumePlace,progress,stageLabel,candidates,studyGroups} from './progress.ts'
import {due,time,queue,dateName} from './reviewPlan.ts'
import {useDrills} from './drillContext.tsx'
import {skills} from './demo/drills.ts'
import {modes} from './drillPlan.ts'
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
 const {models,reading,demo}=useBooks(),{runs,bank}=useDrills()
 const {loaded,data,result,now}=useReview()
 if(!loaded)return <section role="status">Đang đọc lịch…</section>
 const q=queue(data,result,now)
 const active=data.sessions.filter(s=>!s.ended).sort((a,b)=>b.updated-a.updated)[0]
 const drill=runs.filter(r=>!r.ended&&r.stage!=='done').sort((a,b)=>b.updated-a.updated)[0]
 const decks=[...models.map(m=>m.deck),demo]
 const current=reading.filter(r=>r.journey&&models.some(m=>m.deck.id===r.id)).sort((a,b)=>b.at-a.at)[0]
 const stats=[...models.map(m=>progress(m.bank,runs,reading.find(r=>r.id===m.deck.id))),progress(bank,runs)]
 const wrong=stats.reduce((sum,p)=>sum+p.wrong.size,0),unknown=stats.reduce((sum,p)=>sum+p.unknown.size,0)
 const title=(id:string)=>decks.find(d=>d.id===id)?.lesson.title
 const next=models.flatMap((m,i)=>m.book.pack.activities.filter(a=>candidates(m,stats[i],{activity:a.id},studyGroups[0]).length).map(a=>({m,a})))[0]
 const readingPath=current&&url(resumePlace(current,models.find(m=>m.deck.id===current.id)))
 const resume=drill&&(!current||drill.updated>current.at)
 const action=active?{name:'Tiếp tục ôn',to:pathSrs(active.id),why:'Phiên ôn theo lịch đang dở.'}
   :q.ready.length?{name:'Ôn hôm nay',to:'/review',why:'Có thẻ sẵn sàng trong lịch chung.'}
   :resume?{name:'Tiếp tục luyện',to:'/practice/run/'+drill.id,why:(drill.editions?'Nhiều bài':title(drill.questions[0].deckId))+' · '+modes[drill.filter.mode]}
   :readingPath?{name:'Tiếp tục học',to:readingPath,why:title(current.id)+' · '+stageLabel(current.journey!),state:{resume:true}}
   :next?{name:'Học nhóm mới',to:url(first(next.m.book.pack,next.a)),why:next.m.book.pack.title+' · '+next.a.title,state:{start:true}}
   :{name:'Mở thư viện',to:'/library',why:'Chọn một bài hoặc xem lại mục đã học.'}
 return <section className="card dayPlan" aria-labelledby="dayTitle">
  <div><div className="kicker"><CalendarDays size={17}/> {dateName(q.today)} · Giờ Việt Nam</div>
   <h1 id="dayTitle">Hôm nay</h1>
   <p>{action.why}</p>
   <p>{stats.slice(0,models.length).reduce((t,s)=>t+s.remaining.length,0)} mục chưa tự trả lời{next?' · Tiếp theo ở '+next.m.book.pack.title+' · '+next.a.title:' · Hãy luyện lại điểm yếu hoặc chọn một chặng ôn.'}</p>
   {drill&&<Link className="textlink" to={'/practice/run/'+drill.id}>Phiên dở · {modes[drill.filter.mode]} · {drill.cursor+1}/{drill.order.length}</Link>}
   <div className="srsActions"><Link className="secondary" to="/mix">Tổng ôn toàn khóa</Link>{readingPath&&<Link className="textlink" to={readingPath} state={{resume:true}}>Trở lại nhóm đang học</Link>}</div>
   <div className="srsActions"><Link className="primary" to={action.to} state={action.state}>{action.name}<ArrowRight size={17}/></Link><Link className="textlink" to="/library">Thư viện · {models.length} bài</Link></div>
  </div>
  <div className="dayQueue">
   <Link className="textlink" to="/review">Ôn hôm nay · Lịch chung</Link>
   <p><strong>{q.ready.length}</strong> thẻ có thể ôn · {q.limited.length} bị giới hạn</p>
   {Number.isFinite(q.wake)&&<p>Mốc tiếp theo · {time(q.wake)}</p>}
   {!data.cards.length&&<p>Trong bài học, xác nhận mục tiêu rồi chọn kỹ năng để đưa vào lịch.</p>}
   <Link className="textlink" to="/again">Cần luyện lại · {wrong} lỗi mở · {unknown} chưa nhớ</Link>
  </div>
  {current&&action.to!==readingPath&&<Link className="textlink" to={readingPath!} state={{resume:true}}>Học dở · {title(current.id)} · {stageLabel(current.journey!)}</Link>}
  {drill&&action.to!=='/practice/run/'+drill.id&&<Link className="textlink" to={'/practice/run/'+drill.id}>Luyện dở · {(drill.editions?'Nhiều bài':title(drill.questions[0].deckId))} · {modes[drill.filter.mode]}</Link>}
 </section>
}
export function NeedsPractice(){
 const {demo,models}=useBooks(),{runs,bank}=useDrills()
 const rows=[...models,{deck:demo,bank}].map(m=>({...m,...progress(m.bank,runs)})).filter(m=>m.weak.size)
 return <main className="page compact book"><h1>Cần luyện lại</h1>
 <p className="lead">Lỗi sai và lựa chọn chưa nhớ được theo dõi riêng theo kỹ năng. Mở một nhóm để xem câu và luyện lại.</p>
 <Link className="textlink" to="/library">Về thư viện</Link>
 {!rows.length&&<p className="empty">Hiện không có mục cần luyện lại.</p>}
 {rows.map(m=><section className="card sheet" key={m.deck.id}><h2>{m.deck.lesson.title}</h2>
 {(['weak','unknown'] as const).map(s=>{
   const subset=m.bank.filter(q=>[...(s==='weak'?m.wrong:m.unknown).values()].some(t=>('a' in t?t.a:t).question===q.id))
   return !subset.length?null:<div className="srsActions" key={s}><b>{s==='weak'?'Trả lời sai':'Tự đánh dấu chưa nhớ'}</b>
    {[...new Set(subset.map(q=>q.skill))].map(k=><Link className="pick" key={k} to={'/errors'+(m.deck.id===demo.id?'':'/'+m.deck.id)+'?status='+s+'&skill='+k}>{skills[k]} · {subset.filter(q=>q.skill===k).length}</Link>)}</div>
 })}
 </section>)}</main>
}
export function Sources({b}:{b:Book}){
  const nav=useNavigate()
  const p=b.pack
  const rollback=()=>nav('/import',{state:{rollback:b.stamp}})
  return <details><summary>Nguồn và mục lục · v{p.datasetVersion}</summary>
    <p>{p.author}</p>
    {p.sources.map(s=><p key={s.id}>{s.title} · {s.edition}{s.pageMap?.status==='partial'&&' · Chỉ có một phần'}</p>)}
    {p.activities.some(a=>a.task.includes('Bài tập tự biên'))&&<p>Bài tập tự biên theo mục tiêu bài học. Chữ bổ sung được chọn từ từ vựng, tra từ điển KANJIDIC2. Trang SGK dẫn về từ gốc.
      {!p.sources.some(s=>s.id==='w')?' Sách bài tập chỉ có mục lục.':p.sources.some(s=>s.id==='w'&&s.pageMap?.status==='partial')?' Sách bài tập dừng ở phần đầu hoạt động 3, thiếu phần sau và hoạt động 4.':''}</p>}
    <small>SHA-256 · {b.hash}</small>
    <Link className="textlink" to="/library">Mục lục chung</Link>
    {b.previous&&<button className="secondary" onClick={rollback}>Quay lại bản trước</button>}
  </details>
}
export function BookList({home=false}:{home?:boolean}){
  const {options}=useStudy()
  const {models,reading,library}=useBooks(),{runs}=useDrills()
  const {data,result,now}=useReview(),q=queue(data,result,now)
  const [query,find]=useField('query',''),[scope,filter]=useField('scope',''),here=useLocation()
  const stats=useMemo(()=>new Map(models.map(m=>[m,progress(m.bank,runs,reading.find(r=>r.id===m.deck.id))])),[models,runs,reading])
  const search=useMemo(()=>new Map(models.map(m=>[m,m.units.map(x=>[x,searchText(x)] as const)])),[models])
  const recent=(m:StudyModel)=>reading.find(r=>r.id===m.deck.id)
  if(!models.length)return null
  const index=new Map(models.flatMap(m=>m.book.pack.index.map(e=>[e.id,e] as const)))
  return <div className="book">
    <div className="titleLine"><h2>{home?'Bài đang học':library?'Tra cứu mọi bài':'Học liệu đã nhập'} · {models.length}</h2>
      {!home&&<Link className="textlink" to="/again">Cần luyện lại</Link>}
      <Link className="textlink" to={home?'/library':'/review'}>{home?'Tìm trong thư viện':'Ôn hôm nay · Lịch chung'}</Link></div>
    {!home&&!query&&<p>Mỗi mục có câu luyện được tính một lần khi bạn trả lời đúng hoặc sai. Bỏ trống, thẻ tự đánh giá và hoạt động được theo dõi riêng.</p>}
    {!home&&!library&&index.size>0&&<details className="card courseIndex"><summary>Mục lục chung · {index.size} bài</summary><ol>
      {[...index.values()].sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true})).map(e=>{
       const m=models.find(m=>m.book.pack.lesson===e.id)
       return <li key={e.id}>{m?<Link className="textlink" to={url(recent(m)?.place??first(m.book.pack))}>{e.title} · Đã nhập</Link>:<span>{e.title} · Chưa cài · {e.status}</span>}</li>
      })}
    </ol></details>}
    {!home&&<div className="srsActions bookForm"><input type="search" placeholder="Tìm trong mọi bài" aria-label="Tìm trong mọi bài" value={query} onChange={e=>find(e.target.value)}/><select aria-label="Bài" value={scope} onChange={e=>filter(e.target.value)}><option value="">Tất cả bài</option>{models.map(m=><option key={m.deck.id} value={m.deck.id}>{m.book.pack.title}</option>)}</select></div>}
    {query&&!models.some(m=>(!scope||scope===m.deck.id)&&search.get(m)!.some(([,key])=>key.includes(fold(query))))&&<p role="status">Không có mục phù hợp. Hãy đổi từ khóa hoặc phạm vi bài.</p>}
    {query&&!models.some(m=>(!scope||scope===m.deck.id)&&search.get(m)!.some(([,key])=>key.includes(fold(query))))&&<p role="status">Không có kết quả. Thử từ khác hoặc chọn tất cả bài.</p>}
    {(home?models.slice().sort((a,b)=>(recent(b)?.at??0)-(recent(a)?.at??0)):models).filter(m=>(!scope||scope===m.deck.id)&&(!library||!query||search.get(m)!.some(([,key])=>key.includes(fold(query))))).slice(0,home?1:undefined).map(m=>{
      const p=m.book.pack,r=recent(m)?resumePlace(recent(m)!,m):first(p),a=p.activities.find(a=>a.id===r.activity)??p.activities[0]
      const {answered,remaining,unknown,wrong,eligible,self}=stats.get(m)!
      const tasks=p.activities.filter(a=>a.questions.some(t=>t.checked)&&!answered.has(a.id))
      const next=q.future.find(c=>c.id.startsWith(p.deckId+'/'))
      return <section key={p.deckId} className="card sheet bookHero shelfEntry">
        <div className="kicker">Học liệu riêng · {a.title}</div><h2>{p.title}</h2>{query&&<div className="srsActions">{search.get(m)!.filter(([,key])=>key.includes(fold(query))).map(([x])=><Link key={x.id} className="pick" state={{backKey:here.key,searchReturn:here.pathname}} to={url(m.places.get(x.id)![0])}><span lang="ja">{x.ja}</span>{options.vi&&' · '+x.vi}</Link>)}</div>}{recent(m)?.journey&&<p>Học mới · {stageLabel(recent(m)!.journey!)}</p>}
        <p>Đã trả lời {eligible.size-remaining.length}/{eligible.size} mục có câu luyện · {self.size} kỹ năng tự đánh giá · {m.units.filter(u=>!u.targets.length).length} mục chỉ tra hoặc đọc</p>
        <p>Chưa tự trả lời · {remaining.length} mục · {tasks.length} hoạt động</p>
        <p>{q.ready.filter(c=>c.id.startsWith(p.deckId+'/')).length} thẻ có thể ôn · {wrong.size} lỗi đang mở · {unknown.size} chưa nhớ{next&&" · Hạn tiếp theo "+time(due(next))}</p>
        <div className="srsActions"><Link className="primary" to={url(r)} state={{resume:true}}>Tiếp tục học <ArrowRight size={16}/></Link><Link className="secondary" to={'/practice/'+p.deckId}>Luyện bài này</Link><Link className="textlink" to={url(first(p))} state={{start:true}}>Học mới</Link>
<Link className="textlink" to={url(first(p))}>Mở đầu bài</Link>
        <Link className="textlink" to={'/errors/'+p.deckId}>Sổ lỗi</Link></div>
        {!home&&<><Sources b={m.book}/></>}
      </section>
    })}
  </div>
}
const searchText=(x:Unit)=>[x.ja,x.vi,x.kana,x.han,x.on,x.kun,...x.refs.map(r=>r.form),...x.compounds.flatMap(c=>[c.text,c.read,c.meaning])].map(v=>fold(v)).join('\n')
export const searchable=(x:Unit,query:string)=>searchText(x).includes(fold(query))
