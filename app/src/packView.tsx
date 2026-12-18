import {internal,keep,recall} from './navigation.tsx'
import {useStudyFrame,type Filters,type View} from './studyFrame.ts'
import {ArrowLeft,ChevronDown,ChevronLeft,ChevronRight,Eye,SlidersHorizontal,X} from 'lucide-react'
import {PageLinks,Origins} from './reader.tsx'
import {Prepare} from './prepare.tsx'
import {Annotated} from './annotation.tsx'
import {useCallback,useEffect,useLayoutEffect,useMemo,useState,useRef} from 'react'
import {Link,useLocation,useNavigate,useParams} from 'react-router-dom'
import {Star} from 'lucide-react'
import {labels,OptionSwitch,Segment,useStudy} from './ui.tsx'
import {tabs,url,type Place,type Tab} from './model.ts'
import {missionSignature,packFile,placeFor,safe,studyModel,type StudyModel,type Unit,type Pack,type Book,type Activity} from './pack.ts'
import {archived,cardGuard,changes,code,shelf} from './books.ts'
import {useBooks} from './bookContext.tsx'
import {useReview} from './reviewContext.tsx'
import {Sources} from './shelf.tsx'
import {progress} from './progress.ts'
import {JourneyPanel} from './journey.tsx'
import {effective,queue,quarantine} from './reviewPlan.ts'
import {useDrills} from './drillContext.tsx'
import {Enroll} from './enroll.tsx'
import {Personal,Approve,AddWord} from './personal.tsx'
import {BatchImport} from './batchImport.tsx'
import {normalizeQuery} from './librarySearch.ts'
import {
  computeScopeStats,
  countExtraFilters,
  emptyDraftFilters,
  filterStudyRows,
  formatInLessonRow,
  formatKanjiMetaLine,
  formatKanjiReadings,
  resetDraftFilters,
  sanitizeDraftFilters,
  type DraftFilters
} from './studyDisplay.ts'
import {describeSourceFilter,groupLabel,groupOptions,hasSourceFilter,primaryRef,sanitizeFilter,sectionOf,sectionOptions,sourceLabelForRef,sourceOptions,sourceVolumeName,type PracticeHandoff,type SourceFilter} from './sourceFilters.ts'

const kinds={word:'Từ vựng',kanji:'Kanji',grammar:'Ngữ pháp',lookup:'Tra cứu',read:'Chỉ đọc'}
const statusOptions=['Sao','Đã xem','Đã trả lời','Chưa trả lời','Đã chọn','Chỉ tra','Còn lỗi','Cần luyện lại'] as const
const first=(p:Pack,a=p.activities[0])=>placeFor(p,a.id,a.lines[0].id)

function MistakeBlock({x,pack}:{x:Unit,pack?:Pack}){
  if(!x.wrong)return null
  return <div className="mistakeBox" aria-label="Lỗi thường gặp">
    <h4>Lỗi thường gặp</h4>
    <p className="mistakeRow isWrong">
      <span className="mistakeBadge" aria-hidden="true">✗</span>
      <strong>Tránh dùng:</strong>{' '}
      <del lang="ja">{x.wrongParts?.map((s,i)=><Segment key={i} part={s}/>)??x.wrong}</del>
    </p>
    {x.right&&<p className="mistakeRow isRight">
      <span className="mistakeBadge" aria-hidden="true">✓</span>
      <strong>Nên dùng:</strong>{' '}
      <b lang="ja">{x.rightParts?.map((s,i)=><Segment key={i} part={s}/>)??x.right}</b>
    </p>}
    {x.why&&<p className="mistakeWhy"><Annotated text={x.why} pack={pack}/></p>}
  </div>
}

function Gloss({x,pack,matchedCompound}:{x:Unit,pack?:Pack,matchedCompound?:string}){
  const {options}=useStudy()
  const kanjiMeta=x.kind==='kanji'?formatKanjiMetaLine(x):''
  const kanjiReadings=x.kind==='kanji'?formatKanjiReadings(x):[]

  if(x.kind==='kanji'){
    return <div className="gloss glossKanji">
      <h2 lang="ja">{x.ja}</h2>
      {options.vi&&x.vi&&<h3 className="glossMeaning">{x.vi}</h3>}
      <div className="kicker">{kinds[x.kind]}{x.pos&&' · '+x.pos}</div>
      {kanjiMeta&&<p className="kanjiMeta">{kanjiMeta}</p>}
      {options.ruby&&kanjiReadings.length>0&&<dl className="kanjiReadings">
        {kanjiReadings.map(r=><div key={r.label}><dt>{r.label}</dt><dd lang="ja">{r.value}</dd></div>)}
      </dl>}
      {x.compounds.length>0&&<div className="glossBlock">
        <h4>Từ ghép ({x.compounds.length})</h4>
        <ul className="compoundList">{x.compounds.map(c=>{
          const matched=!!matchedCompound&&c.text===matchedCompound
          return <li key={c.text} className={'compoundItem'+(matched?' isMatched':'')} data-compound={c.text} data-matched-compound={matched?'true':undefined}>
            <span className="compoundWord" lang="ja">
              {c.parts?c.parts.map((s,i)=><Segment key={i} part={s}/>):<><b>{c.text}</b>{options.ruby&&c.read&&<span className="compoundRead">（{c.read}）</span>}</>}
            </span>
            {options.vi&&c.meaning&&<span className="compoundMeaning">{c.meaning}</span>}
            {matched&&<span className="matchTag">Đang tìm</span>}
          </li>
        })}</ul>
      </div>}
      {x.examples.length>0&&<div className="glossBlock">
        <h4>Ví dụ</h4>
        {x.examples.map((e,i)=><div key={i} className="bilingual"><span lang="ja">{e.parts?e.parts.map((s,j)=><Segment key={j} part={s}/>):e.ja}</span>{options.vi&&<p>{e.vi}</p>}</div>)}
      </div>}
      {(x.usage||x.detail||x.contrast)&&<div className="glossBlock glossNoteBlock">
        <h4>Ghi chú nguồn</h4>
        {x.usage&&<p><Annotated text={x.usage} pack={pack}/></p>}
        {x.detail&&<p className="glossSourceNote"><Annotated text={x.detail} pack={pack}/></p>}
        {x.contrast&&<p className="noticeText"><Annotated text={x.contrast} pack={pack}/></p>}
      </div>}
      <MistakeBlock x={x} pack={pack}/>
      {x.try&&<p className="glossTry"><strong>Thử nói:</strong> {x.try}</p>}
      {x.reason&&<small>{x.reason}</small>}
    </div>
  }

  if(x.kind==='read'){
    return <div className="gloss glossRead">
      <h2 lang="ja">{x.ja}</h2>
      {x.kana&&x.kana!==x.ja&&options.ruby&&<p className="reading" lang="ja">{x.kana}</p>}
      {options.vi&&x.vi&&<h3 className="glossMeaning">{x.vi}</h3>}
      <div className="kicker readOnlyKicker">{kinds[x.kind]}{x.pos&&' · '+x.pos}</div>
      {x.detail&&<p className="glossSourceNote"><Annotated text={x.detail} pack={pack}/></p>}
      {x.reason&&<p className="readOnlyReason">{x.reason}</p>}
      {x.examples.length>0&&<div className="glossBlock">
        <h4>Ví dụ</h4>
        {x.examples.map((e,i)=><div key={i} className="bilingual"><span lang="ja">{e.parts?e.parts.map((s,j)=><Segment key={j} part={s}/>):e.ja}</span>{options.vi&&<p>{e.vi}</p>}</div>)}
      </div>}
    </div>
  }

  if(x.kind==='grammar'){
    return <div className="gloss glossGrammar">
      <h2 lang="ja">{x.ja}</h2>
      <div className="kicker">{kinds[x.kind]}{x.pos&&' · '+x.pos}</div>
      {options.vi&&x.vi&&<h3 className="glossMeaning">{x.vi}</h3>}
      {x.forms.length>0&&<div className="glossBlock">
        <h4>Cách nối</h4>
        <ul className="grammarForms">{x.forms.map(f=><li key={f} lang="ja">{f}</li>)}</ul>
      </div>}
      {x.examples.length>0&&<div className="glossBlock">
        <h4>Ví dụ</h4>
        {x.examples.map((e,i)=><div key={i} className="bilingual"><span lang="ja">{e.parts?e.parts.map((s,j)=><Segment key={j} part={s}/>):e.ja}</span>{options.vi&&<p>{e.vi}</p>}</div>)}
      </div>}
      {(x.usage||x.detail||x.contrast)&&<div className="glossBlock">
        <h4>Giải thích và lưu ý</h4>
        {x.usage&&<p><Annotated text={x.usage} pack={pack}/></p>}
        {x.detail&&<p><Annotated text={x.detail} pack={pack}/></p>}
        {x.contrast&&<p className="noticeText"><Annotated text={x.contrast} pack={pack}/></p>}
      </div>}
      <MistakeBlock x={x} pack={pack}/>
      {x.try&&<p className="glossTry"><strong>Thử nói:</strong> {x.try}</p>}
      {x.reason&&<small>{x.reason}</small>}
    </div>
  }

  // Từ vựng & Tra cứu: Nhật -> cách đọc (nếu khác) -> nghĩa -> cụm dùng -> ví dụ đầu -> chi tiết mở rộng
  return <div className="gloss glossWord">
    <h2 lang="ja">{x.ja}</h2>
    {x.kana&&x.kana!==x.ja&&options.ruby&&<p className="reading" lang="ja">{x.kana}</p>}
    {options.vi&&x.vi&&<h3 className="glossMeaning">{x.vi}</h3>}
    <div className="kicker">{kinds[x.kind]}{x.pos&&' · '+x.pos}</div>
    {x.forms.length>0&&<div className="glossBlock">
      <h4>Dạng dùng</h4>
      <ul className="grammarForms">{x.forms.map(f=><li key={f} lang="ja">{f}</li>)}</ul>
    </div>}
    {x.usage&&<p className="usageLine"><span className="fieldLabel">Cụm dùng</span> <span lang="ja"><Annotated text={x.usage} pack={pack}/></span></p>}
    {x.examples.length>0&&<div className="glossBlock">
      <h4>Ví dụ</h4>
      <div className="bilingual"><span lang="ja">{x.examples[0].parts?x.examples[0].parts.map((s,j)=><Segment key={j} part={s}/>):x.examples[0].ja}</span>{options.vi&&<p>{x.examples[0].vi}</p>}</div>
      {x.examples.length>1&&<details className="glossMore"><summary>Thêm {x.examples.length-1} ví dụ</summary>
        {x.examples.slice(1).map((e,i)=><div key={i} className="bilingual"><span lang="ja">{e.parts?e.parts.map((s,j)=><Segment key={j} part={s}/>):e.ja}</span>{options.vi&&<p>{e.vi}</p>}</div>)}
      </details>}
    </div>}
    {x.detail&&<p className="glossDetailText"><Annotated text={x.detail} pack={pack}/></p>}
    {x.contrast&&<details className="glossMore"><summary>Phân biệt</summary><p className="noticeText"><Annotated text={x.contrast} pack={pack}/></p></details>}
    {x.compounds.length>0&&<div className="glossBlock">
      <h4>Từ ghép ({x.compounds.length})</h4>
      <ul className="compoundList">{x.compounds.map(c=><li key={c.text} className="compoundItem" data-compound={c.text}>
        <span className="compoundWord" lang="ja">{c.parts?c.parts.map((s,i)=><Segment key={i} part={s}/>):<><b>{c.text}</b>{options.ruby&&c.read&&<span className="compoundRead">（{c.read}）</span>}</>}</span>
        {options.vi&&c.meaning&&<span className="compoundMeaning">{c.meaning}</span>}
      </li>)}</ul>
    </div>}
    <MistakeBlock x={x} pack={pack}/>
    {x.try&&<p className="glossTry"><strong>Thử nói:</strong> {x.try}</p>}
    {x.reason&&<small>{x.reason}</small>}
  </div>
}

type Plan=Awaited<ReturnType<typeof changes>>&{size:number,guard:string,affected:number}
export function ImportPage(){
  const {models,stored,save}=useBooks(),{data}=useReview()
  const [batch,inBatch]=useState(false)
  const [plan,set]=useState<Plan>(),[message,tell]=useState(''),[busy,wait]=useState(false)
  const [choices,choose]=useState<Record<string,string>>({})
  const nav=useNavigate()
  const loc=useLocation()
  const rollback=loc.state?.rollback as string|undefined
  const fromUpdate=!!loc.state?.autoIncluded&&!rollback
  useEffect(()=>{
    const old=models.find(m=>m.book.stamp===rollback)?.book
    if(!old?.previous)return
    void archived(old.previous).then(async prior=>{
      const preview=await changes(prior.pack,old,true)
      const provisional=studyModel(preview.resolve(Object.fromEntries(preview.conflicts.map(c=>[code(c.e),c.e.value]))))
      const affected=data.cards.filter(c=>c.id.startsWith(old.id+'/')&&(!provisional.cards.has(c.id)||provisional.cards.get(c.id)?.blocked)).length
      set({...preview,affected,size:new Blob([JSON.stringify(prior.pack)]).size,guard:cardGuard(data.cards,old.id)})
    }).catch(()=>tell('Không đọc được bản trước.'))
  },[rollback,models,data.cards])
  async function inspect(file:File){
    set(undefined);choose({});tell('');wait(true)
    try{
      const pack=await packFile(file),old=stored.find(b=>b.id===pack.deckId)
      const preview=await changes(pack,old)
      const provisional=studyModel(preview.resolve(Object.fromEntries(preview.conflicts.map(c=>[code(c.e),c.e.value]))))
      const affected=data.cards.filter(c=>c.id.startsWith(pack.deckId+'/')&&(!provisional.cards.has(c.id)||provisional.cards.get(c.id)?.blocked)).length
      set({...preview,affected,size:file.size,guard:cardGuard(data.cards,pack.deckId)})
    }catch(e){tell(e instanceof Error?e.message:'Chọn lại tệp JSON UTF-8.')}
    finally{wait(false)}
  }
  async function commit(v:Plan){
    wait(true)
    try{
      const b=v.resolve(choices)
      const stop=v.old?(await shelf()).reading.find(r=>r.id===b.id)?.place:undefined
      if(await save(b,v.old,v.guard))nav(url(stop??first(b.pack)),{state:{imported:true,resume:!!stop}})
    }catch{tell('Chọn kết quả cho từng xung đột.')}finally{wait(false)}
  }
  const p=plan?.pack,items=p?.items??[],goals=items.flatMap(x=>x.targets)
  const pending=items.filter(x=>!x.targets.some(t=>t.checked))
  const singlePicker=<>
    <p>Chọn một gói học riêng JSON tối đa 12 MiB. Bài sẽ được lưu trong hồ sơ trình duyệt ở địa chỉ này sau khi bạn xác nhận. Không nhập điểm hoặc lịch ôn từ gói.</p>
    <label className="fileBox">Chọn gói học trên máy<input disabled={busy||batch} type="file" accept=".json" onChange={e=>{
      const f=e.target.files?.[0];if(f)void inspect(f);e.target.value=''
    }}/></label>
  </>
  return <main className="page compact book"><div className="kicker">Thư viện · Lưu tại máy</div><h1>{fromUpdate?'Cập nhật học liệu':'Nhập bộ học liệu'}</h1>
    {!fromUpdate&&<p>Chọn một gói học riêng JSON tối đa 12 MiB. Bài sẽ được lưu trong hồ sơ trình duyệt ở địa chỉ này sau khi bạn xác nhận. Không nhập điểm hoặc lịch ôn từ gói.</p>}
    <div className="srsActions"><Link className="textlink" to="/data">Xem danh mục đối chiếu tạm thời</Link><Link className="textlink" to="/review/backup">Sao lưu và phục hồi</Link></div>
    {fromUpdate?<>
      <BatchImport fromUpdate busyOther={busy||!!plan} disable={inBatch} onStart={()=>{set(undefined);tell('')}}/>
      <details className="manualImport"><summary>Nhập một tệp JSON thủ công</summary>{singlePicker}</details>
    </>:<>
      <label className="fileBox">Chọn gói học trên máy<input disabled={busy||batch} type="file" accept=".json" onChange={e=>{
        const f=e.target.files?.[0];if(f)void inspect(f);e.target.value=''
      }}/></label>
      {!rollback&&<BatchImport busyOther={busy||!!plan} disable={inBatch} onStart={()=>{set(undefined);tell('')}}/>}
    </>}
    {busy&&<p role="status">Đang kiểm tra…</p>}{message&&<p role="alert">{message}</p>}
    {plan&&p&&<section className="card sheet">
      <h2>Xem trước · {p.title}</h2><p>v{p.datasetVersion} · {Math.ceil(plan.size/1024)} KiB · {p.activities.length} hoạt động</p>
      <p>{p.author}</p>
      {(Object.keys(kinds) as Unit['kind'][]).map(k=>{
        const list=items.filter(x=>x.kind===k)
        return !!list.length&&<details key={k}><summary>{kinds[k]} · {list.length} mục</summary><Gloss x={list[0]}/></details>
      })}
      <p>{goals.filter(t=>t.checked).length+p.activities.flatMap(a=>a.questions).filter(t=>t.checked).length} câu luyện · {goals.reduce((n,t)=>n+(t.schedule?1+Number(t.reverse):0),0)} mẫu thẻ · {new Set(goals.filter(t=>t.schedule).map(t=>t.equivalent??t.id)).size+goals.filter(t=>t.schedule&&t.reverse).length} mục tiêu ôn riêng · Không tự ghi danh</p>
      <details><summary>{pending.length} mục chỉ tra hoặc chờ kiểm tra</summary>{pending.map(x=><p key={x.id}>{x.ja} · {x.reason||x.targets[0]?.reason}</p>)}</details>
      {plan.same?<p role="status">Đã có cùng nội dung. Giữ nguyên mọi dữ liệu.</p>:plan.old&&<>
        <h3>Cập nhật từ v{plan.old.pack.datasetVersion}</h3>
        <p>{plan.conflicts.length} trường xung đột · {plan.affected} lịch cần kiểm tra nếu giữ sửa riêng. Giữ bản cũ để quay lại. Các mục tiêu đổi nghĩa hoặc biến mất sẽ ngừng ôn, điểm và lịch sử vẫn còn.</p>
        <p>{['Thêm','Thiếu','Giữ nguyên','Sửa nhỏ','Đổi mục tiêu'].map(k=>k+' '+plan.diffs.filter(d=>d.kind===k).length).join(' · ')} · Tách {plan.split.length} · Gộp {plan.merged.length}</p>
        <details><summary>Đối chiếu từng mục</summary>{plan.diffs.map(d=><details key={d.id}><summary>{d.kind} · {d.a?.ja||d.b?.ja} · {d.a?.vi} → {d.b?.vi}</summary><p>Trước · {d.a?.detail} · {d.a?.targets.map(t=>t.answers.join(' / ')).join(' · ')}</p><p>Sau · {d.b?.detail} · {d.b?.targets.map(t=>t.answers.join(' / ')).join(' · ')}</p></details>)}</details>
        {plan.conflicts.map(({e,next})=>{
          const key=code(e),item=items.find(x=>x.id===e.item)!
          const update=(v:string)=>choose({...choices,[key]:v})
          return <div key={key} className="bookForm"><h3>Xung đột · {item.ja} · {e.field}</h3>
            <p>Gốc cũ A · {e.base||'Trống'}</p><p>Gốc mới B · {next||'Trống'}</p><p>Cá nhân C · {e.deleted?'Đã xóa':e.value||'Trống'}</p>
            <div className="srsActions"><button className="secondary" onClick={()=>update(e.value)}>Giữ của tôi</button><button className="secondary" onClick={()=>update(next)}>Nhận bản mới</button></div>
            <label>Kết quả {choices[key]===undefined?'· Chưa chọn':'· Đã chọn'}<input maxLength={4000} value={choices[key]??''} onChange={ev=>update(ev.target.value)}/></label>
          </div>
        })}
      </>}
      <div className="srsActions"><button className="secondary" disabled={busy} onClick={()=>set(undefined)}>Hủy</button>
        {!plan.same&&<button className="primary" disabled={busy||plan.conflicts.some(c=>!safe.safeParse(choices[code(c.e)]).success)} onClick={()=>commit(plan)}>{plan.old?'Xác nhận cập nhật':'Xác nhận nhập'}</button>}</div>
    </section>}
  </main>
}
function DraftBox({b,a,applied=false,onText}:{b:Book,a:Activity,applied?:boolean,onText?:(text:string)=>void}){
  const {draft,reading}=useBooks()
  const signature=missionSignature(a,applied)
  const all=reading.find(r=>r.id===b.id)?.drafts?.filter(d=>d.activity===a.id&&d.applied===applied)??[]
  const current=all.find(d=>d.signature===signature)
  const [text,set]=useState(current?.text??'')
  const rev=useRef(current?.rev??0)
  const temp=useLocation().state?.returnTo
  function write(value:string){
    set(value);onText?.(value)
    if(!temp)draft(b,{stamp:b.stamp,signature,activity:a.id,text:value,applied,rev:++rev.current})
  }
  return <><label>{applied?'Nháp vận dụng':'Tự trả lời trước khi xem lời giải'}<textarea maxLength={4000} value={text} onChange={e=>write(e.target.value)} placeholder="Gõ ý chính hoặc tập nói thành tiếng"/></label>
    <small>{temp?'Đang xem tạm, không lưu nháp.':current?.text===text?'Đã lưu nháp trên máy.':'Nháp tự lưu khi bạn viết.'}</small>
    {all.filter(d=>d.signature!==signature&&d.text).map(d=><details key={d.signature}><summary>Nháp của đề cũ</summary><p>{d.text}</p><button type="button" onClick={()=>write(d.text)} className="textlink">Dùng lại nháp này</button></details>)}</>
}
function ApplyTask({a,b}:{a:Activity,b:Book}){
  const x=a.application!
  const [chosen,select]=useState('')
  return <section className="sheet card bookForm"><h2>Vận dụng cuối bài</h2><p>{x.task}</p>
    {x.map&&<div className="routePlan" aria-hidden="true">{x.map.map((s,i)=><span key={i}>{s}</span>)}</div>}
    <p>{x.description}</p>
    {x.choices&&<fieldset><legend>{x.map?'Chọn điểm đến':'Chọn phương án'} để tự đối chiếu</legend>{x.choices.map(v=><button type="button" key={v} aria-pressed={v===chosen} className="pick" onClick={()=>select(v)}>{v}</button>)}</fieldset>}
    <DraftBox applied a={a} b={b}/><details><summary>Gợi ý vận dụng</summary>{x.hint}</details>
    <details><summary>Đối chiếu bài làm</summary>{chosen&&<p>Đã chọn {chosen}</p>}<p><Annotated text={x.answer} pack={b.pack}/></p>
      <div className="srsActions"><Link className="textlink" to={'/practice/'+b.id}>Luyện lại mẫu trong bài</Link><Link className="secondary" to="/mix">Luyện nhiều bài</Link><Link className="textlink" to="/review">Ôn hôm nay</Link></div></details>
  </section>
}
function Mission({a,b,p,answerOpen,entry,anchor}:{a:Activity,b:Book,p:Place,answerOpen:boolean,entry:string,anchor?:string}){
  const {options}=useStudy(),{mark}=useBooks()
  const {state}=useLocation()
  const {reading}=useBooks()
  const log=reading.find(r=>r.id===b.id)
  const spoken=!!log?.spoken?.includes(a.id)
  const initialText=reading.find(r=>r.id===b.id)?.drafts?.find(d=>!d.applied&&d.activity===a.id&&d.signature===missionSignature(a,false))?.text
  const [answer,write]=useState(initialText??''),[open,show]=useState(answerOpen)
  return <section className="card sheet">
    <div className="kicker">{a.role} · {a.goal}</div><h2>{a.task}</h2>
    {a.lines.map(l=><div className="scriptLine" key={l.id} data-sentence={l.id}>
      <div lang="ja">{l.parts.map((s,i)=>s.item?<Link key={i} data-anchor={s.anchor} aria-current={anchor===s.anchor?'location':undefined} replace={!!anchor} to={url(placeFor(b.pack,a.id,l.id,s.anchor,s.item))} state={{...state,base:url(p),backKey:entry,row:true,origin:url({...p,sentence:l.id})}}><Segment part={s}/></Link>:<Segment key={i} part={s}/>)}</div>
      {options.vi&&<p>{l.vi}</p>}</div>)}
    <div className="bookForm"><DraftBox a={a} b={b} onText={write}/>
      <div className="srsActions">
        <button type="button" className="textlink" disabled={!!state?.returnTo} aria-pressed={spoken} onClick={()=>mark(b,p,'spoken')}>{spoken?'Đã đánh dấu luyện nói':'Đã luyện nói'}</button>
        <button type="button" className="secondary" disabled={!!state?.returnTo||!answer.trim()} onClick={()=>mark(b,p,'written')}>Lưu câu viết</button>
        {log?.written?.includes(a.id)&&<small>Đã lưu câu viết · Tự đối chiếu</small>}
      </div>
      <details><summary>Gợi ý</summary><Annotated text={a.hint} pack={b.pack}/></details>
      <button type="button" className="secondary" onClick={()=>{show(!open);if(!state?.returnTo)mark(b,{...p,step:open?'read':'sample'})}}>{open?'Đóng lời giải':'Xem lời giải'}</button>
      {open&&<><p className="modelAnswer"><Annotated text={a.answer} pack={b.pack}/></p>{a.criteria&&<ul>{a.criteria.map(s=><li key={s}>{s}</li>)}</ul>}<h3>{a.produce}</h3><p lang="ja">{a.modelParts?a.modelParts.map((s,i)=><Segment key={i} part={s}/>):a.model}</p></>}</div>
    <small>{a.audio}</small>
  </section>
}
function Detail({m,x,p}:{m:StudyModel,x:Unit,p:Place}){
  const loc=useLocation(),back=useNavigate()
  const {models}=useBooks()
  const panelRef=useRef<HTMLElement>(null)
  const matchedCompound=typeof loc.state?.matchedCompound==='string'?loc.state.matchedCompound:undefined
  useEffect(()=>{
    if(!loc.state?.openVerify)return
    const verify=panelRef.current?.querySelector<HTMLDetailsElement>('details.verify')
    if(!verify)return
    verify.open=true
    requestAnimationFrame(()=>{
      verify.scrollIntoView({block:'center'})
      verify.querySelector<HTMLElement>('summary')?.focus({preventScroll:true})
    })
  },[loc.key,loc.state?.openVerify,x.id])
  useEffect(()=>{
    if(!matchedCompound)return
    const el=panelRef.current?.querySelector<HTMLElement>('[data-matched-compound="true"]')
    if(!el)return
    requestAnimationFrame(()=>{el.scrollIntoView({block:'nearest'})})
  },[loc.key,matchedCompound,x.id])
  const comparisons=loc.state?.returnTo?[]:models.filter(v=>v.book.id!==m.book.id).flatMap(v=>v.units
    .filter(t=>t.kind==='kanji'&&x.ja.includes(t.ja)||x.kind==='word'&&t.kind==='word'&&t.ja===x.ja)
    .map(t=>({v,t})))
  const b=m.book,places=m.places.get(x.id)!,r=x.refs.find(r=>r.id===p.anchor)
  const a=b.pack.activities.find(a=>a.id===p.activity)!
  const origin=loc.state?.origin??url({...first(b.pack,a),sentence:a.lines.find(l=>l.id===p.sentence)?.id??a.lines[0].id})
  const {options}=useStudy()
  const matches=m.units.filter(u=>u.id!==x.id&&!x.links.includes(u.id)&&(
    x.kind==='kanji'?u.ja.includes(x.ja)||u.compounds.some(c=>c.text.includes(x.ja))||
      u.examples.some(e=>e.ja.includes(x.ja)):
    u.kind==='kanji'&&(x.ja.includes(u.ja)||x.examples.some(e=>e.ja.includes(u.ja)))||
      x.ja===u.ja&&x.kind!=='grammar'
  ))
  return <section ref={panelRef} className="card sheet" data-item={x.id}>
    <Gloss x={x} pack={b.pack} matchedCompound={matchedCompound}/>
    {r&&(()=>{
      const printed=[...new Set(r.places.map(l=>l.printed).filter(Boolean))]
      return <p className="sourceLine">{sourceLabelForRef(r,b.pack.sources)} · {sectionOf(r,b.pack.sources).label} · {groupLabel(r.group)} · Mục {r.order}{printed.length?' · tr. '+printed.join(', '):''}</p>
    })()}
    <Link className="textlink" to={origin} replace onClick={e=>{
      if(loc.state?.base?.includes('/scene/')&&internal(loc.state.backKey)&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();back(-1)}
    }} state={{returnTo:loc.state?.returnTo,edition:loc.state?.edition,returnQuestion:loc.state?.returnQuestion,backKey:loc.state?.backKey,focus:'origin'}}>← Về câu trong bài</Link><PageLinks pack={b.pack} item={x}/>
    {x.links.length>0&&<h3>Xem thêm trong bài</h3>}
    <div className="srsActions">{x.links.map(k=>{
      const other=m.units.find(u=>u.id===k)!
      return <Link className="pick" data-related={k} key={k} to={url(m.places.get(k)![0])} replace state={{...loc.state,origin,row:false}}>{other.ja}</Link>
    })}</div>
    {!!matches.length&&<details>
      <summary>So sánh cách dùng cùng mặt chữ · {matches.length}</summary>
      <p>Kiểm tra cách đọc và nghĩa trong từng ví dụ. Các mục này có thể khác nghĩa.</p>
      {matches.map(other=>{
        const sample=x.kind==='kanji'&&(other.examples.find(e=>e.ja.includes(x.ja))??other.compounds.find(c=>c.text.includes(x.ja)))
        return <div key={other.id} className="bilingual">
          <Link className="textlink" to={url(m.places.get(other.id)![0])} replace state={{...loc.state,origin,row:false}}>
            {other.ja}{options.vi&&' · '+other.vi}
          </Link>
          {sample&&<p lang="ja">{sample.parts?.map((s,i)=><Segment key={i} part={s}/>)??('ja' in sample?sample.ja:sample.text)}</p>}
          {sample&&options.vi&&<p>{'vi' in sample?sample.vi:sample.meaning}</p>}
        </div>
      })}
    </details>}
    {!!comparisons.length&&<details>
      <summary>Tra chữ và so sánh với bài đã cài · {comparisons.length}</summary>
      <p>Mỗi dòng giữ nghĩa, cách đọc và lịch ôn của bài tương ứng.</p>
      {comparisons.map(({v,t})=><p key={v.book.id+'/'+t.id}>
        <Link className="textlink" to={url(v.places.get(t.id)![0])}
          state={{returnTo:loc.pathname,compare:true,backKey:loc.key,edition:v.book.stamp}}>
          {v.book.pack.title} · {t.ja}{options.ruby&&t.kana&&'（'+t.kana+'）'}{options.vi&&' · '+t.vi}
        </Link></p>)}
    </details>}
    <details className="locations"><summary>Nguồn chi tiết · {places.length}</summary>
    <div className="srsActions">{places.map(v=>{
      const ref=x.refs.find(r=>r.id===v.anchor)
      const detailText=ref?[
        sourceLabelForRef(ref,b.pack.sources),
        sectionOf(ref,b.pack.sources).label,
        groupLabel(ref.group),
        'Mục '+ref.order,
        ref.places.map(l=>(l.printed?'tr. '+l.printed:'PDF '+l.pdf)+' ('+({left:'trái',right:'phải',whole:'trọn trang'}[l.side])+')').join(', '),
        sourceVolumeName(ref.source,b.pack.sources)
      ].filter(Boolean).join(' · '):b.pack.activities.find(a=>a.id===v.activity)?.title
      return <Link key={v.anchor} className="pick" data-ref={v.anchor} aria-current={p.anchor===v.anchor?'location':undefined} to={url(v)} replace state={{...loc.state,origin,row:false}}>
        {detailText}
      </Link>
    })}</div>
    </details>
    {!loc.state?.edition&&<Personal id={x.id}/>}
    {x.targets.some(t=>!t.checked)&&<p className="warning">Đang tạm ngừng câu thiếu căn cứ hoặc phụ thuộc trường đã sửa. Khôi phục trường gốc để dùng lại.</p>}
    {!loc.state?.edition&&!!x.targets.length&&<div className="srsActions"><Link className="primary" to={'/practice/'+b.id} state={{from:p,single:true}}>Tự nhớ mục này</Link><Enroll items={[x.id]} anchor={p.anchor}/></div>}
    {!loc.state?.edition&&<Approve b={b} units={[x]}/>}
  </section>
}
export function BookPage(){
  const {deck}=useParams()
  return <Prepare id={deck??''}><Study/></Prepare>
}
function Study(){
  const {deck}=useParams(),{models}=useBooks()
  const current=models.find(m=>m.deck.id===deck)
  const {state}=useLocation()
  const part=useLocation().pathname.split('/')[6]
  const stamp=state?.returnTo&&state.edition
  const [prior,set]=useState<StudyModel>()
  useEffect(()=>{
    if(!stamp||stamp===current?.book.stamp)return
    let active=true
    archived(stamp).then(old=>{if(active&&old.id===deck)set(studyModel(old))}).catch(()=>set(undefined))
    return ()=>{active=false}
  },[stamp,current,deck])
  const m=stamp&&stamp!==current?.book.stamp?prior?.book.stamp===stamp?prior:undefined:current
  if(!m&&stamp)return <main className="page"><Link to={state.returnTo}>Quay lại lời giải</Link></main>
  return m?<Reader key={m.deck.id+'/'+(state?.edition??'current')+'/'+part} m={m}/>:<main className="page"><Link to="/library">Chưa có bài này. Mở Thư viện</Link></main>
}
function Reader({m}:{m:StudyModel}){
  const loc=useLocation(),nav=useNavigate(),{options,saved}=useStudy(),{reading}=useBooks(),{stars,star,errors,runs}=useDrills()
  const {data,now,result}=useReview()
  const b=m.book,pack=b.pack,state=loc.state
  const p=useMemo(()=>{
    const [lesson,id,sentence,tab,anchor,item]=loc.pathname.split('/').slice(3)
    const a=pack.activities.find(x=>x.id===id)??pack.activities[0]
    const origin=m.places.get(item)?.find(x=>x.anchor===anchor)??m.places.get(item)?.[0]
    const line=a.lines.find(l=>l.id===sentence)
    const base=lesson!==pack.lesson?first(pack):origin??placeFor(pack,a.id,line?.id??a.lines[0].id)
    return {...base,tab:tabs.includes(tab as Tab)?tab as Tab:'scene' as Tab}
  },[m,loc.pathname,pack])
  const x=m.units.find(u=>u.id===p.item),scene=p.tab==='scene'
  const sourcePath=x&&state?.base?.startsWith('/study/'+b.id+'/')?state.base:undefined
  const a=pack.activities.find(v=>v.id===(sourcePath?.split('/')[4]??p.activity))??pack.activities[0]
  const sentence=a.lines.find(l=>l.id===(sourcePath?.split('/')[5]??p.sentence))??a.lines[0]
  const sourcePlace={...placeFor(pack,a.id,sentence.id),tab:p.tab}
  const base=url(sourcePlace)
  const scopeFor=(tab:Tab)=>'scope:'+b.id+':'+(state?.edition??b.hash)+':'+tab
  const scope=scopeFor(p.tab),entryKey=sourcePath?(state?.entryKey??state?.backKey??loc.key):loc.key,entry=scope+':'+entryKey
  const memory=recall<View>(entry)??(state?.tabReturn?recall<View>(scope):undefined)
  const normFilters=(v?:Partial<Filters>):Filters=>({query:'',group:'',source:'',section:'',status:'',grid:true,...v})
  const [filterState,setFilters]=useState<{key:string,value:Filters}>(()=>({key:entry,value:normFilters(memory?.filters??state?.filters)}))
  const filters=filterState.key===entry?filterState.value:normFilters(memory?.filters??filterState.value)
  const {query,group,source,section,status,grid}=filters
  const change=useCallback((patch:Partial<Filters>)=>{
    setFilters(cur=>{
      const currentVal=cur.key===entry?cur.value:normFilters(memory?.filters??cur.value)
      return {key:entry,value:{...currentVal,...patch}}
    })
  },[entry,memory?.filters])
  const track=reading.find(r=>r.id===b.id)
  const resume=state?.resume&&saved&&url(saved)===url(p)?saved:undefined
  const answerOpen=!!(memory?.answer||resume?.step==='sample')
  function close(){
    if(internal(state?.backKey))nav(-1)
    else nav(state?.returnTo??state?.searchReturn??base,{replace:true,state:{returnQuestion:state?.returnQuestion,unknown:state?.unknown,focus:scene?'origin':undefined}})
  }

  // F5: Single mutually exclusive header tool state (Học mới | Tiến độ | Hiển thị)
  const [activeTool,setActiveTool]=useState<'none'|'journey'|'stats'|'display'>(()=>state?.start&&!state?.returnTo?'journey':'none')
  const hasOpenPopover=useRef(false)
  hasOpenPopover.current=activeTool!=='none'
  const lessonHeadRef=useRef<HTMLDivElement>(null)
  const journeyBtnRef=useRef<HTMLButtonElement>(null)
  const statsBtnRef=useRef<HTMLButtonElement>(null)
  const displayBtnRef=useRef<HTMLButtonElement>(null)
  const filterBtnRef=useRef<HTMLButtonElement>(null)
  const filterDialogRef=useRef<HTMLDialogElement>(null)
  const searchInputRef=useRef<HTMLInputElement>(null)
  const searchComposing=useRef(false)

  useEffect(()=>{
    if(activeTool==='none')return
    const onKey=(e:KeyboardEvent)=>{
      if(e.key!=='Escape'||e.isComposing||e.keyCode===229||e.defaultPrevented)return
      if(document.querySelector('dialog:modal'))return
      e.preventDefault()
      e.stopPropagation()
      const prev=activeTool
      setActiveTool('none')
      requestAnimationFrame(()=>{
        if(prev==='journey')journeyBtnRef.current?.focus()
        else if(prev==='stats')statsBtnRef.current?.focus()
        else if(prev==='display')displayBtnRef.current?.focus()
      })
    }
    const onPointer=(e:PointerEvent)=>{
      if(lessonHeadRef.current&&!lessonHeadRef.current.contains(e.target as Node)){
        setActiveTool('none')
      }
    }
    document.addEventListener('keydown',onKey,true)
    document.addEventListener('pointerdown',onPointer)
    return ()=>{
      document.removeEventListener('keydown',onKey,true)
      document.removeEventListener('pointerdown',onPointer)
    }
  },[activeTool])

  const [stacked,setStacked]=useState(false)
  const [filterModalOpen,setFilterModalOpen]=useState(false)
  const [draft,setDraft]=useState<DraftFilters>(emptyDraftFilters)
  const handleStackedChange=useCallback((isStacked:boolean)=>{
    setStacked(isStacked)
    if(!isStacked)setFilterModalOpen(false)
  },[])

  useLayoutEffect(()=>{
    const d=filterDialogRef.current
    if(!d)return
    if(filterModalOpen&&stacked){
      if(!d.open)d.showModal()
    }else if(d.open){
      d.close()
    }
  },[filterModalOpen,stacked])

  const cards=data.cards.filter(c=>c.id.startsWith(b.id+'/')),history=useMemo(()=>new Set(effective(data.events).map(e=>e.cardId)),[data.events])
  const {seen,answered,eligible,tried,blank,fixed,unknown,wrong,needs}=progress(m.bank,runs,track)
  const tasks=pack.activities.filter(a=>a.questions.some(t=>t.checked))
  const units=new Set([...m.units,...pack.activities].map(x=>x.id))
  const count=(list:Set<string>)=>[...list].filter(k=>units.has(k)).length
  const overdue=useMemo(()=>queue(data,result,now).ready.filter(c=>c.id.startsWith(b.id+'/')),[data,result,now,b.id])
  const places=m.places
  const tabUnits=useMemo(()=>m.units.filter(u=>p.tab==='scene'||p.tab===(u.kind==='read'?'kanji':u.kind==='lookup'?'word':u.kind)),[m.units,p.tab])
  const sf=useMemo(()=>sanitizeFilter({source,section,group},tabUnits,pack.sources),[source,section,group,tabUnits,pack.sources])
  const srcOpts=useMemo(()=>sourceOptions(tabUnits,pack.sources),[tabUnits,pack.sources])
  const secOpts=useMemo(()=>sectionOptions(tabUnits,sf.source,pack.sources),[tabUnits,sf.source,pack.sources])
  const grpOpts=useMemo(()=>groupOptions(tabUnits,sf.source,sf.section,pack.sources),[tabUnits,sf.source,sf.section,pack.sources])
  const sfChips=useMemo(()=>describeSourceFilter(sf,tabUnits,pack.sources),[sf,tabUnits,pack.sources])
  function changeSource(patch:Partial<SourceFilter>){
    const next=sanitizeFilter({...sf,...patch},tabUnits,pack.sources)
    change({source:next.source,section:next.section,group:next.group})
  }
  const normalizedQ=useMemo(()=>normalizeQuery(query),[query])
  const rows=useMemo(()=>filterStudyRows({
    units:tabUnits,query,sf,status,packSources:pack.sources,deckId:b.id,
    stars,seen,answered,eligible,cards,needs,errors
  }),[tabUnits,query,sf,status,pack.sources,b.id,stars,seen,answered,eligible,cards,needs,errors])

  // Draft preview inside mobile filter sheet (isolated from live rows & scroll until applied)
  const sanitizedDraft=useMemo(()=>sanitizeDraftFilters(sf.source,draft,tabUnits,pack.sources),[sf.source,draft,tabUnits,pack.sources])
  const draftSecOpts=secOpts
  const draftGrpOpts=useMemo(()=>groupOptions(tabUnits,sf.source,sanitizedDraft.section,pack.sources),[tabUnits,sf.source,sanitizedDraft.section,pack.sources])
  const draftRows=useMemo(()=>{
    if(!filterModalOpen)return rows
    return filterStudyRows({
      units:tabUnits,query,
      sf:{source:sf.source,section:sanitizedDraft.section,group:sanitizedDraft.group},
      status:sanitizedDraft.status,
      packSources:pack.sources,deckId:b.id,
      stars,seen,answered,eligible,cards,needs,errors
    })
  },[filterModalOpen,rows,tabUnits,query,sf.source,sanitizedDraft,pack.sources,b.id,stars,seen,answered,eligible,cards,needs,errors])
  const draftStats=useMemo(()=>computeScopeStats(draftRows,m.bank),[draftRows,m.bank])

  function openFilterModal(){
    setActiveTool('none')
    setDraft({section:sf.section,group:sf.group,status})
    setFilterModalOpen(true)
  }
  function cancelFilterModal(){
    setFilterModalOpen(false)
    requestAnimationFrame(()=>{filterBtnRef.current?.focus()})
  }
  function applyFilterModal(){
    const next=sanitizeDraftFilters(sf.source,draft,tabUnits,pack.sources)
    change({section:next.section,group:next.group,status:next.status})
    setFilterModalOpen(false)
    requestAnimationFrame(()=>{filterBtnRef.current?.focus()})
  }

  const rowPath=(u:Unit)=>{
    const hit=primaryRef(u,sf,pack.sources)
    const refs=places.get(u.id)!,v=(hit&&refs.find(x=>x.anchor===hit.id))??refs[0]
    return url({...v,tab:p.tab})
  }
  const scopeStats=useMemo(()=>computeScopeStats(rows,m.bank),[rows,m.bank])
  const actStats=useMemo(()=>{
    const qs=m.bank.filter(q=>q.approved&&(q.activity===a.id||m.units.find(x=>x.id===q.itemId)?.activities?.includes(a.id)))
    return {items:new Set(qs.filter(q=>q.group!=='story').map(q=>q.itemId)).size,questions:qs.length}
  },[m.bank,m.units,a.id])
  function practiceScope(){
    if(!rows.length||!scopeStats.trainable)return
    const key=crypto.randomUUID()
    const scopeLabel=[pack.title.split(' · ')[0],labels[p.tab].vi,...sfChips.map(c=>c.label),status||'',normalizedQ?'Đã tìm kiếm':''].filter(Boolean).join(' · ')
    const payload:PracticeHandoff={
      deckId:b.id,stamp:b.stamp,tab:p.tab,filter:sf,status,hasQuery:!!normalizedQ,
      itemIds:rows.map(u=>u.id),label:scopeLabel,backPath:loc.pathname
    }
    keep('handoff:'+key,payload)
    nav('/practice/'+b.id,{state:{handoff:key,from:p,backKey:entryKey,backPath:loc.pathname}})
  }
  const rank=rows.findIndex(u=>u.id===x?.id)
  const [expanded,expand]=useState(!!memory?.expanded)
  const {list,detail,dialog}=useStudyFrame(
    b,p,base,scope,entry,filters,memory,expanded,
    scene?p.anchor:x?.id,rank,resume,close,hasOpenPopover,handleStackedChange
  )
  const starKey=b.id+'/'+x?.id
  const active=stars.includes(starKey)
  const enabled=countExtraFilters(sf,status)
  const anyFilter=hasSourceFilter(sf)||!!status||!!normalizedQ
  const rowState={...state,base,entryKey,backKey:x||state?.returnTo||state?.searchReturn?state?.backKey:entryKey,row:true,resume:false,stepping:false}
  function step(delta:number){
    const next=rows[rank+delta]
    if(rank>=0&&next)nav(rowPath(next),{replace:true,state:{...rowState,stepping:true,row:false,matchedCompound:undefined}})
  }
  const switches=<div className="readOptions">Furigana <OptionSwitch name="ruby" label="Furigana"/> Nghĩa Việt <OptionSwitch name="vi" label="Nghĩa Việt"/></div>
  const journey=!state?.returnTo&&<JourneyPanel
    m={m} p={p} track={track}
    open={activeTool==='journey'}
    onOpenChange={v=>setActiveTool(v?'journey':'none')}
    triggerRef={journeyBtnRef}
  />
  const returnLink=state?.returnTo&&<div className="sourceReturn">{state.edition&&<span>Bản lúc làm · v{pack.datasetVersion}</span>}
    <Link className="secondary" replace state={{returnQuestion:state.returnQuestion,unknown:state.unknown}} to={state.returnTo}
      onClick={e=>{if(internal(state.backKey)&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();close()}}}>{state.compare?'Quay lại mục đang tra':'Quay lại lời giải'}</Link>
    <Link className="textlink" to={url(p)}>Học tiếp từ đây</Link></div>
  return <main className="page book workstation">
    <div className="lessonHead" ref={lessonHeadRef}>
      <div className="lessonTitleBar">
        <Link className="studyHomeBtn" to="/" aria-label="Trang chủ"><ArrowLeft size={18}/></Link>
        <h1>{pack.title}</h1>
      </div>
      <div className="lessonTools">
        <Link className="textlink studySwitchLink" to="/library">Đổi bài</Link>
        {journey}
        <div className="stats">
          <button
            ref={statsBtnRef}
            type="button"
            className="statsToggle"
            aria-expanded={activeTool==='stats'}
            aria-controls="lesson-stats-panel"
            onClick={()=>setActiveTool(cur=>cur==='stats'?'none':'stats')}
          >
            <span>Tiến độ</span>
            <small className="statsCount">· {count(seen)}/{units.size}</small>
            <ChevronDown size={15} className={activeTool==='stats'?'isOpen':undefined}/>
          </button>
          {activeTool==='stats'&&<aside id="lesson-stats-panel" className="card sheet statsSheet" role="region" aria-label="Tiến độ của bài">
            <h3>Tiến độ của bài</h3>
            <p>Đã xem {count(seen)}/{units.size}</p>
            <p>Đã trả lời {[...eligible].filter(k=>answered.has(k)).length}/{eligible.size} mục · {tasks.filter(a=>answered.has(a.id)).length}/{tasks.length} hoạt động</p>
            <small>{m.units.length-eligible.size} mục chỉ tra, chỉ đọc hoặc chờ kiểm không có câu khả dụng.</small>
            <p>{tried.size} câu đã thử · {blank} lượt bỏ trống · {fixed.size} lỗi đã sửa · {unknown.size} chưa nhớ</p>
            <small>Mỗi mục hoặc hoạt động tính một lần. Số thẻ tính theo kỹ năng.</small>
            <details><summary>Theo hoạt động</summary>{pack.activities.map(a=><p key={a.id}>{a.title} · {answered.has(a.id)?'Đã tự trả lời':seen.has(a.id)?'Đã xem':'Chưa xem'}</p>)}</details>
            <p>Đã chọn {cards.filter(c=>!result.get(c.id)?.duplicate).length} thẻ · Đã ôn {cards.filter(c=>history.has(c.id)&&!quarantine(c,result)).length} · Tạm dừng {cards.filter(c=>c.paused).length} · Cần đối chiếu {cards.filter(c=>quarantine(c,result)).length} · Có thể ôn {overdue.length}</p>
            <Link className="secondary" to={'/practice/'+b.id} state={{from:p,activity:a.id}}>Luyện hoạt động · {a.title}</Link><small>{actStats.items} mục · {actStats.questions} câu khả dụng</small>
            <Link className="textlink" to={'/errors/'+b.id}>Sổ lỗi · {wrong.size} lỗi đang mở</Link>
            <Link className="textlink" to="/review">Ôn hôm nay · Lịch chung →</Link>
            <Link className="textlink" to="/settings">Cài đặt hiển thị</Link>
            {!loc.state?.edition&&<><Origins id={b.id}/><AddWord b={b}/><Sources b={b}/></>}
          </aside>}
        </div>
        <div className="displayTool">
          <button
            ref={displayBtnRef}
            type="button"
            className="displayToggle"
            aria-expanded={activeTool==='display'}
            aria-controls="lesson-display-panel"
            aria-label="Tùy chọn hiển thị"
            onClick={()=>setActiveTool(cur=>cur==='display'?'none':'display')}
          >
            <Eye size={15}/><span>Hiển thị</span>
          </button>
          {activeTool==='display'&&<aside id="lesson-display-panel" className="card sheet displaySheet" role="region" aria-label="Tùy chọn hiển thị">
            <div className="displayOptionRow"><span>Furigana</span><OptionSwitch name="ruby" label="Furigana"/></div>
            <div className="displayOptionRow"><span>Nghĩa Việt</span><OptionSwitch name="vi" label="Nghĩa Việt"/></div>
          </aside>}
        </div>
      </div>
    </div>
    {state?.imported&&<p className="noticeText">Đã lưu trong hồ sơ này. <Link className="textlink" to="/review/backup">Sao lưu và phục hồi</Link></p>}
    {!x&&returnLink}
    {url(p)!==loc.pathname&&<p role="status">Điểm cũ đã thay đổi. Đang mở vị trí còn dùng được gần nhất.</p>}
    <div className="sectionTabs">
      <nav className="bookTabs" aria-label="Phần bài">{tabs.map(tab=>{
        const last=recall<View>(scopeFor(tab))
        return <Link key={tab} aria-current={tab===p.tab?'page':undefined} to={last?.itemPath??last?.base??url({...first(pack,a),tab})} state={{...state?.returnTo?state:{},tabReturn:true}}>{tab==='scene'?'Tình huống':labels[tab].vi}</Link>
      })}</nav>{switches}
    </div>
    <div className="studyDesk"><div className="panes">
      <section className="sourcePane" aria-label={scene?'Câu trong bài':labels[p.tab].vi}>
      {!scene&&<div className="filterBar">
        <div className="searchLine">
          <div className="studySearchWrap">
            <input
              ref={searchInputRef}
              type="search"
              aria-label="Tìm mục"
              value={query}
              placeholder="Tìm mục · Nhật, Việt, kana…"
              onCompositionStart={()=>{searchComposing.current=true}}
              onCompositionEnd={e=>{
                searchComposing.current=false
                change({query:e.currentTarget.value})
              }}
              onChange={e=>change({query:e.target.value})}
              onKeyDown={e=>{
                if(e.nativeEvent.isComposing||e.keyCode===229||searchComposing.current)return
                if(e.key==='Escape'&&query){
                  e.preventDefault()
                  e.stopPropagation()
                  change({query:''})
                }
              }}
            />
            {query&&<button type="button" className="studySearchClear" aria-label="Xóa tìm mục" onClick={()=>{change({query:''});searchInputRef.current?.focus()}}><X size={16}/></button>}
          </div>
          {!!srcOpts.length&&<select className="sourcePrimary" aria-label="Nguồn" value={sf.source} onChange={e=>changeSource({source:e.target.value})}><option value="">Mọi nguồn</option>{srcOpts.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select>}
          <button
            ref={filterBtnRef}
            type="button"
            className="secondary filterTriggerBtn"
            aria-expanded={stacked?filterModalOpen:expanded}
            aria-haspopup={stacked?'dialog':undefined}
            onClick={()=>{if(stacked)openFilterModal();else expand(!expanded)}}
          >
            <SlidersHorizontal size={15}/><span>Lọc{enabled?' ('+enabled+')':''}</span>
          </button>
        </div>
        {!stacked&&expanded&&<div className="filterFields">
          {!!secOpts.length&&<select aria-label="Phần" value={sf.section} onChange={e=>changeSource({section:e.target.value})}><option value="">Mọi phần</option>{secOpts.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select>}
          {!!grpOpts.length&&<select aria-label="Nhóm" value={sf.group} onChange={e=>changeSource({group:e.target.value})}><option value="">Mọi nhóm</option>{grpOpts.map(g=><option key={g.key} value={g.key}>{g.label}</option>)}</select>}
          <select aria-label="Trạng thái" value={status} onChange={e=>change({status:e.target.value})}><option value="">Mọi trạng thái</option>{statusOptions.map(k=><option key={k}>{k}</option>)}</select>
        </div>}
        <div className="filterInfo">
          <span className="scopeSummaryText" role="status">{scopeStats.summary}</span>
          {!state?.edition&&<button type="button" className="secondary practiceScopeBtn" disabled={!rows.length||!scopeStats.trainable} onClick={practiceScope}>{scopeStats.trainable?'Luyện '+scopeStats.trainable+' mục':'Luyện danh sách lọc'}</button>}
          {p.tab==='kanji'&&<button type="button" className="textlink viewToggleBtn" onClick={()=>change({grid:!grid})}>{grid?'Danh sách':'Lưới'}</button>}
        </div>
        {(sfChips.length>0||!!status||anyFilter)&&<div className="activeFilterChips">
          {sfChips.map(c=><button type="button" key={c.field} className="filterChip" onClick={()=>changeSource({[c.field]:''})}>{c.label} ×</button>)}
          {status&&<button type="button" className="filterChip" onClick={()=>change({status:''})}>{status} ×</button>}
          {anyFilter&&<button type="button" className="textlink clearFiltersLink" onClick={()=>change({query:'',source:'',section:'',group:'',status:''})}>Đặt lại</button>}
        </div>}
      </div>}
      <div className="listScroll" ref={list} tabIndex={0} aria-label={scene?'Nội dung bài':'Kết quả trong bài'}>
        {scene?<div className="sceneText">
          <div className="srsActions">{pack.activities.map((v,i)=><Link className="pick" key={v.id} data-activity={v.id} aria-current={v===a?'page':undefined} to={url(first(pack,v))} state={state?.returnTo?state:undefined}>{i+1} · {v.title}</Link>)}</div>
          <Mission key={missionSignature(a,false)+a.id} answerOpen={answerOpen} a={a} b={b} p={sourcePlace} entry={entryKey} anchor={x?p.anchor:undefined}/>
          {a.application&&<ApplyTask key={missionSignature(a,true)+a.id} a={a} b={b}/>}
        </div>:<div>
          {!rows.length&&<div className="noMatch" tabIndex={-1}>
            <p>Chưa có mục phù hợp. Hãy bỏ bớt bộ lọc hoặc đổi từ tìm.</p>
            {anyFilter&&<button type="button" className="secondary" onClick={()=>change({query:'',source:'',section:'',group:'',status:''})}>Bỏ tất cả bộ lọc</button>}
          </div>}
          <div className={grid&&p.tab==='kanji'?'letterGrid':'wordList'}>{rows.map(u=>{
            const enrolled=cards.some(c=>c.id.startsWith(b.id+'/'+u.id+'/'))
            const starred=stars.includes(b.id+'/'+u.id)
            const disp=formatInLessonRow(u,normalizedQ,options)
            const statusText=u.kind==='read'
              ?'Chỉ đọc'
              :enrolled
                ?'Đã chọn ôn'
                :!eligible.has(u.id)
                  ?'Chỉ tra'
                  :''
            const tagText=[starred?'★':'',statusText].filter(Boolean).join(' ')
            return <Link key={u.id} data-unit={u.id} onKeyDown={e=>{
              if(!x||e.nativeEvent.isComposing||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return
              if(e.key==='ArrowDown'||e.key==='ArrowUp'){
                e.preventDefault()
                const next=e.key==='ArrowDown'?e.currentTarget.nextElementSibling:e.currentTarget.previousElementSibling
                if(next instanceof HTMLAnchorElement){next.focus({preventScroll:true});next.click()}
              }else if(e.key==='ArrowRight'){e.preventDefault();detail.current?.focus({preventScroll:true})}
            }} aria-current={u.id===x?.id?'location':undefined} replace={!!x} to={rowPath(u)} state={{...rowState,matchedCompound:disp.matchedCompound}}>
              <b lang="ja">{disp.primaryJa}</b>
              {disp.reading&&<small lang="ja" aria-label={disp.reading.ariaLabel}>{disp.reading.text}</small>}
              {disp.meaning&&<span>{disp.meaning}</span>}
              {disp.matchNote?<em className="rowMatchNote">{disp.matchNote}{tagText?' · '+tagText:''}</em>:tagText&&<em>{tagText}</em>}
            </Link>
          })}</div>
          {!state?.edition&&!!rows.length&&<Approve units={rows} b={b}/>}
        </div>}
      </div>
      </section>
      {!x?<aside className="emptyDetail">
        <span lang="ja">{labels[p.tab].jp}</span>
        {scene?<>
          <h2>Tra ngay trong câu</h2>
          <p>Chọn phần được gạch chân để xem nghĩa và cách dùng.</p>
          {!state?.returnTo&&<><Link className="secondary" to={'/practice/'+b.id} state={{from:p,activity:a.id}}>Luyện hoạt động · {a.title}</Link>
            <small>{actStats.items} mục · {actStats.questions} câu khả dụng</small></>}
        </>:<>
          <h2>{!rows.length?'Chưa có mục phù hợp':'Chọn một mục để đọc'}</h2>
          <p>{!rows.length?'Bỏ bớt bộ lọc hoặc đổi từ tìm ở khung bên trái.':
            !scopeStats.trainable?'Danh sách hiện tại chỉ có mục tra cứu hoặc đang khóa, chưa có câu luyện.':
            'Chọn một mục ở danh sách bên trái để xem nghĩa, cách dùng, ví dụ và nguồn.'}</p>
          {!state?.returnTo&&!state?.edition&&!!rows.length&&!!scopeStats.trainable&&<>
            <button type="button" className="primary" onClick={practiceScope}>Luyện danh sách lọc</button>
            <small>{scopeStats.trainable}/{rows.length} mục luyện được · {scopeStats.questions} câu{scopeStats.lookupOnly?' · '+scopeStats.lookupOnly+' chỉ tra':''}{scopeStats.locked?' · '+scopeStats.locked+' đang khóa':''}</small>
          </>}
        </>}
      </aside>:<dialog ref={dialog} className="lookup" aria-label="Tra cứu trong bài" onCancel={e=>{if(e.target===e.currentTarget){e.preventDefault();close()}}}
        onKeyDown={e=>{
          if((e.target as HTMLElement).closest('dialog')!==e.currentTarget||e.nativeEvent.isComposing||e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLSelectElement||e.altKey||e.ctrlKey||e.metaKey||scene)return
          if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}
        }}>
        <div className="lookupHead">
          <button type="button" data-close-study="" className="textlink" onClick={close} aria-label={state?.searchReturn?'Về kết quả tìm kiếm':scene?'Đóng tra cứu':'Về danh sách đã lọc'}><X size={19}/>Đóng</button>
          <span role="status" lang="ja">{x.ja}</span>
          {!!x.targets.length&&<button type="button" aria-pressed={active} aria-label="Đánh dấu" className="textlink" onClick={()=>star(starKey)}><Star size={21} fill={active?'currentColor':'none'}/><span>Đánh dấu</span></button>}
        </div>
        <div className="detailScroll" ref={detail} tabIndex={0} aria-label="Nội dung tra cứu">
          <Detail key={x.id} p={p} m={m} x={x}/>
          <div className="mobileOptions">{switches}</div>
        </div>
        {returnLink}
        {track?.journey&&state?.journey&&<div className="mobileJourney"><JourneyPanel m={m} p={p} track={track}/></div>}
        {!scene&&(rank===-1?<p className="outOfFilterNotice" role="status">Mục này không còn trong bộ lọc. Đóng để về kết quả gần nhất.</p>:
          <div className="stepBar">
            <button type="button" data-step="prev" className="secondary" disabled={!rank} onClick={()=>step(-1)}><ChevronLeft size={17}/>Trước</button>
            <span>{rank+1} / {rows.length}</span>
            <button type="button" data-step="next" className="primary" disabled={rank===rows.length-1} onClick={()=>step(1)}>Tiếp theo<ChevronRight size={17}/></button>
          </div>)}
      </dialog>}
    </div></div>

    <dialog
      ref={filterDialogRef}
      className="filterSheet"
      aria-labelledby="filterSheetTitle"
      onCancel={e=>{e.preventDefault();cancelFilterModal()}}
      onClick={e=>{if(e.target===e.currentTarget)cancelFilterModal()}}
    >
      {filterModalOpen&&stacked&&<div className="filterSheetCard">
        <div className="filterSheetHead">
          <h2 id="filterSheetTitle">Lọc danh sách</h2>
          <button type="button" className="icon" aria-label="Đóng bảng lọc" onClick={cancelFilterModal}><X size={18}/></button>
        </div>
        <div className="filterSheetBody">
          {!!draftSecOpts.length&&<label>Phần
            <select aria-label="Phần" value={sanitizedDraft.section} onChange={e=>setDraft(cur=>sanitizeDraftFilters(sf.source,{...cur,section:e.target.value},tabUnits,pack.sources))}>
              <option value="">Mọi phần</option>
              {draftSecOpts.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </label>}
          {!!draftGrpOpts.length&&<label>Nhóm
            <select aria-label="Nhóm" value={sanitizedDraft.group} onChange={e=>setDraft(cur=>({...cur,group:e.target.value}))}>
              <option value="">Mọi nhóm</option>
              {draftGrpOpts.map(g=><option key={g.key} value={g.key}>{g.label}</option>)}
            </select>
          </label>}
          <label>Trạng thái
            <select aria-label="Trạng thái" value={sanitizedDraft.status} onChange={e=>setDraft(cur=>({...cur,status:e.target.value}))}>
              <option value="">Mọi trạng thái</option>
              {statusOptions.map(k=><option key={k}>{k}</option>)}
            </select>
          </label>
          <p className="filterDraftPreview" role="status">Dự kiến: {draftStats.summary}</p>
        </div>
        <div className="filterSheetActions">
          <button type="button" className="textlink" onClick={()=>setDraft(resetDraftFilters())}>Đặt lại</button>
          <div className="filterSheetRight">
            <button type="button" className="secondary" onClick={cancelFilterModal}>Hủy</button>
            <button type="button" className="primary" onClick={applyFilterModal}>Áp dụng</button>
          </div>
        </div>
      </div>}
    </dialog>
  </main>
}
