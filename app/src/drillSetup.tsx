import {progress} from './progress.ts'
import {safeFrom} from './retry.ts'
import {useBooks} from './bookContext.tsx'
import {DrillLinks,PracticeSwitch,runPath,resultPath} from './drillLinks.tsx'
export {runPath,resultPath} from './drillLinks.tsx'
import {useMemo,useState} from 'react'
import {Link,useLocation,useNavigate} from 'react-router-dom'
import {ArrowLeft,ArrowRight,BookOpenCheck,Check,ChevronRight,ClipboardList,Layers3,PencilLine,Shuffle,Star} from 'lucide-react'
import {type Place,url} from './model.ts'
import {useStudy} from './ui.tsx'
import {useDrills} from './drillContext.tsx'
import {createRun,type Run} from './drillSession.ts'
import {modes,standard,pool,choose,type Filter,type Mode} from './drillPlan.ts'
import {skills,subjects,type Group,type Skill} from './demo/drills.ts'

export const icons={guide:BookOpenCheck,cards:Layers3,write:PencilLine,match:Shuffle,exam:ClipboardList}
const info={guide:'Nhận diện trước, tự trả lời sau, nhắc lại câu sai.',
  cards:'Tự nhớ, lật thẻ rồi tự đánh giá mức độ thuộc.',
  write:'Gõ đúng dạng chữ và đối chiếu ngay phần khác nhau.',
  match:'Ghép từ với nghĩa hoặc cách đọc, tối đa 6 cặp.',
  exam:'Làm theo thứ tự tùy ý, sửa bài trước khi nộp.'}
export function ReturnReading({place}:{place?:Place}){
  return place?<Link className="textlink" to={url(place)} state={{resume:true,focus:'origin'}}><ArrowLeft size={16}/>Về chỗ đang đọc</Link>:null
}
export function Sessions({list}:{list:Run[]}){
  return <details className="archive"><summary>Các phiên đã lưu ({list.length})</summary>
    {list.map(r=><Link key={r.id} to={r.stage==='done'?resultPath(r.id):runPath(r.id)}>
      <strong>{modes[r.filter.mode]}</strong><span>{r.stage==='done'?'Xem kết quả':'Đang làm'} · {new Date(r.updated).toLocaleString('vi-VN')}</span><ChevronRight size={16}/></Link>)}</details>
}
export function Setup(){
  const loc=useLocation()
  const {deck,saved}=useStudy()
  const {bank,runs,stars,errors,create}=useDrills()
  const activeBook=useBooks().models.find(m=>m.deck.id===deck.id)
  const origin:Place|undefined=activeBook?safeFrom(activeBook,loc.state?.from??saved):loc.state?.from??saved
  const item=deck.items.find(x=>x.id===origin?.item)
  const local=loc.state?.single&&item
  const [f,set]=useState<Filter>({...standard,only:loc.state?.only,current:item?.id,scope:local?'current':'all',
    mode:local&&item.kind!=='grammar'&&bank.some(q=>q.itemId===item.id&&q.form==='type'&&q.approved)?'write':'guide',skill:local&&item.kind==='word'&&bank.some(q=>q.itemId===item.id&&q.skill==='reading'&&q.approved)?'reading':'all'})
  const [confirm,setConfirm]=useState(false)
  const navigate=useNavigate()
  const seed=useMemo(()=>crypto.getRandomValues(new Uint32Array(1))[0],[])
  const stats=progress(bank,runs)
  const weak=[...new Set([...stats.weak,...errors.filter(x=>!x.fixed).map(x=>x.key)])]
  const [source,chooseSource]=useState('')
  const [section,group]=useState(String(loc.state?.section??''))
  const [activity,topic]=useState<string>(loc.state?.activity??'')
  const available=pool(bank.filter(q=>(!section&&!source||q.group!=='story'&&!!activeBook?.units.find(x=>x.id===q.itemId)?.refs.some(r=>(!source||r.source===source)&&(!section||String(r.group)===section)))&&(!activity||q.activity===activity||activeBook?.units.find(x=>x.id===q.itemId)?.activities?.includes(activity))),f,stars,weak)
  const selected=choose(available,f,seed,stats.last)
  const matching=f.mode==='match'
  const directed=matching||f.mode==='cards'
  const active=runs.filter(r=>!r.editions&&r.stage!=='done')
  const edit=(update:Partial<Filter>)=>{set({...f,...update});setConfirm(false)}
  const groupCount=new Set(available.map(q=>q.itemId)).size
  const label=matching?'cặp':f.mode==='cards'?'thẻ':'câu'
  const scopes:[Filter['scope'],string][]=[['all','Cả bài'],['current','Mục đang xem'],['stars','Đã đánh dấu'],['weak','Cần luyện lại']]
  function begin(){
    if(!selected.length)return
    if(active.length&&!confirm){setConfirm(true);return}
    const topicId=activity||loc.state?.topic
    const contexts=Object.fromEntries(selected.flatMap(q=>{
      const o=q.origins?.find(v=>v.activity===topicId)
      return o?[[q.id,o]]:[]
    }))
    const r=createRun(selected,f.only&&loc.state?.journey?{...f,journey:loc.state.journey}:f,deck,seed,origin,undefined,contexts)
    create(r)
    navigate(runPath(r.id))
  }
  const custom=!!(activity||section||source||f.groups.length||(directed&&f.direction==='reading'))
  return <main className="page drillPage">
    <PracticeSwitch mode="single"/>
    <div className="titleLine"><h1>Luyện tập</h1><DrillLinks/></div>
    <div className="titleLine"><p className="muted">{deck.lesson.title}{deck.id==='station-demo'?' · Bài học thử tự biên soạn':' · Học liệu riêng'}</p><ReturnReading place={origin}/></div>
    <div className="setupGrid">
      <div className="modeList" aria-label="Chế độ luyện">
        {(['guide','cards','write','match','exam'] as Mode[]).map(k=>{
          const Icon=icons[k]
          return <button key={k} aria-pressed={f.mode===k} onClick={()=>edit({mode:k,skill:'all',count:5,direction:'meaning'})}>
            <Icon size={21}/>{modes[k]}<ChevronRight size={16}/></button>
        })}
      </div>
      <section className="card configuration">
        <h2>{modes[f.mode]}</h2><p className="muted">{info[f.mode]}</p>
        <fieldset><legend>Phạm vi</legend><div className="chips">
          {scopes.map(([k,t])=><button className="pick" key={k} aria-pressed={f.scope===k} disabled={k==='current'&&!item}
            onClick={()=>edit({scope:k,groups:[]})}>{k==='stars'&&<Star size={15}/>}{t}{k==='current'&&item&&<span lang="ja">{item.ja}</span>}</button>)}
        </div></fieldset>
        {directed?!matching&&<fieldset><legend>Chiều thẻ</legend><div className="chips">
          <button className="pick" aria-pressed={f.direction==='meaning'} onClick={()=>edit({direction:'meaning'})}>Nhật → Việt</button>
          <button className="pick" aria-pressed={f.direction==='reverse'} onClick={()=>edit({direction:'reverse'})}>Việt → Nhật</button>
        </div></fieldset>:null}
        <details className="advanced"><summary>Tùy chỉnh{custom?' · Đang lọc':''}</summary>
          {activeBook&&<>
            <label className="skillSelect">Hoạt động<select value={activity} onChange={e=>{topic(e.target.value);setConfirm(false)}}><option value="">Mọi hoạt động</option>{activeBook.book.pack.activities.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></label>
            <p>{f.only?'Tự nhớ nhóm đã chọn':activity?'Luyện toàn hoạt động':'Luyện theo phạm vi đã chọn'}</p>
            {f.only&&<button className="textlink" onClick={()=>edit({only:undefined})}>Bỏ giới hạn nhóm vừa học · {groupCount} mục</button>}
            {deck.id!=='station-demo'&&<label className="skillSelect">Nhóm nguồn<select value={section} onChange={e=>{group(e.target.value);setConfirm(false)}}><option value="">Tất cả nhóm</option>{Array.from(new Set(activeBook?.units.flatMap(x=>x.refs.filter(r=>!source||r.source===source).map(r=>r.group)))).sort().map(k=><option value={k} key={k}>Nhóm {k}</option>)}</select></label>}
            <label className="skillSelect">Nguồn học<select value={source} onChange={e=>{chooseSource(e.target.value);group('');setConfirm(false)}}><option value="">Mọi nguồn</option>{activeBook.book.pack.sources.map(s=><option value={s.id} key={s.id}>{s.title}</option>)}</select></label>
            {section&&<small>{activeBook.book.pack.sources.find(s=>s.id===source)?.title??'Gộp các nguồn có cùng số nhóm'} · Nhóm {section}</small>}
          </>}
          {f.scope!=='current'&&<fieldset><legend>Nhóm kiến thức <small>Có thể chọn nhiều</small></legend>
            <div className="chips">{(Object.keys(subjects) as Group[]).map(k=><button key={k} className="pick" aria-pressed={f.groups.includes(k)}
              onClick={()=>edit({groups:f.groups.includes(k)?f.groups.filter(g=>g!==k):[...f.groups,k]})}>{f.groups.includes(k)&&<Check size={15}/>}{subjects[k]}</button>)}</div></fieldset>}
          {directed&&<fieldset><legend>{matching?'Ghép từ với':'Chiều đọc'}</legend><div className="chips">
            {matching&&<button className="pick" aria-pressed={f.direction==='meaning'} onClick={()=>edit({direction:'meaning'})}>Nghĩa Việt</button>}
            <button className="pick" aria-pressed={f.direction==='reading'} onClick={()=>edit({direction:f.direction==='reading'&&!matching?'meaning':'reading'})}>{matching?'Cách đọc':'Chữ → Cách đọc'}</button>
          </div></fieldset>}
        </details>
        {!directed&&<label className="skillSelect">Kỹ năng
          <select value={f.skill} onChange={e=>edit({skill:e.target.value as Filter['skill']})}><option value="all">Tất cả kỹ năng phù hợp</option>
            {(Object.keys(skills) as Skill[]).filter(k=>f.mode!=='write'||bank.some(q=>q.skill===k&&q.form==='type')).map(k=>
              <option value={k} key={k}>{skills[k]}</option>)}</select></label>}
        <fieldset><legend>Số lượng</legend><div className="chips">{(matching?[2,3,4,5,6]:[1,2,3,5,10,0]).map(n=>
          <button className="pick" key={n} aria-pressed={f.count===n} onClick={()=>edit({count:n})}>{n?n+' '+label:'Tất cả'}</button>)}</div></fieldset>
        <div className="availability" role="status"><strong>{groupCount} mục kiến thức · {available.length} {label} khả dụng</strong>
          {f.only&&<p>Đề bao phủ {new Set(selected.map(q=>q.itemId)).size}/{loc.state?.groupSize??groupCount} mục. Mục thiếu kỹ năng phù hợp, tạm ngừng hoặc dùng chung mục tiêu chỉ được tính khi có câu riêng.</p>}
          {selected.length>0?<p>Phiên này gồm {selected.length} {label}.{f.scope==='current'&&item?' Chỉ luyện mục bạn vừa tra.':''}</p>:
            <p>{matching&&available.length===1?'Cần ít nhất hai cặp khác nhau. Chọn Thẻ ghi nhớ để luyện một mục.':
              f.scope==='weak'&&!weak.length?'Bạn chưa có lỗi đang mở. Hãy chọn Cả bài.':f.scope==='stars'&&!stars.length?'Hãy đánh dấu sao trong Thẻ ghi nhớ hoặc chuyển sang Cả bài.':
              'Chưa có câu phù hợp. Thử Học có hướng dẫn, chọn tất cả kỹ năng hoặc đổi phạm vi.'}</p>}</div>
        {confirm&&<p className="callout">Bạn có {active.length} phiên dở. Bắt đầu phiên khác sẽ giữ các phiên này trong danh sách đã lưu.</p>}
        <div className="drillActions">
          {confirm&&<button className="textlink" onClick={()=>setConfirm(false)}>Hủy</button>}
          <button className="primary" disabled={!selected.length} onClick={begin}>{confirm?'Bắt đầu phiên khác':'Bắt đầu luyện'}<ArrowRight size={17}/></button></div>
      </section></div>
    {!!runs.length&&<Sessions list={runs}/>}
  </main>
}
