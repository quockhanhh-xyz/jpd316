import {createContext,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {makeBank,type Bank} from './demo/drills.ts'
import {Context,useStudy} from './ui.tsx'
import {useLocation,Link} from 'react-router-dom'
import {hasSources} from './availability.ts'
import {useBooks} from './bookContext.tsx'
import {mixedBank,sources} from './mix.ts'
import {archived} from './books.ts'
import {studyModel,type StudyModel} from './pack.ts'
import {emptyProgress,transition,toMistakes,type Progress,type Run,type Command} from './drillSession.ts'
import {pendingPractice,commit,Conflict,readProgress,type Change} from './drillStore.ts'

type Api=Progress&{allRuns:Run[],sources:StudyModel[],bank:Bank,send:(r:Run,a:Command)=>void,create:(r:Run)=>void,star:(key:string)=>void}
const Drills=createContext<Api|null>(null)
export const DrillsContext=Drills
export const useDrills=()=>useContext(Drills)!
export function DrillProvider({children}:{children:ReactNode}){
  const parent=useStudy()
  const {demo,models,reading,ensure,access,retry}=useBooks()
  const {pathname}=useLocation()
  const demoBank=useMemo(()=>makeBank(demo),[demo])
  const [loaded,ready]=useState(false)
  const [view,setView]=useState(emptyProgress)
  const current=useRef(view)
  // Keep the heads seen when a run was loaded. A broadcast can refresh
  // the shelf while this tab is still editing the previous snapshot.
  const [openedWith]=useState(()=>Object.fromEntries(models.map(m=>[m.deck.id,m.book.stamp])))
  const guards=useRef(new Map<string,Record<string,string>>())
  const [issue,warn]=useState<'blocked'|'conflict'>()
  const state=useRef<'blocked'|'conflict'|undefined>(undefined)
  const queue=useRef(Promise.resolve())
  const [pending,setPending]=useState(0)
  const [,section,slug]=pathname.split('/')
  const run=['results','practice'].includes(section)?view.runs.find(r=>r.id===pathname.split('/').at(-1)):undefined
  const currentId=run?.questions.find(q=>q.id===run.order[run.cursor])?.deckId
  const active=models.find(m=>m.deck.id===(currentId??(['practice','errors','study'].includes(section)?slug:undefined)))
  const [history,load]=useState<StudyModel>()
  const editions=run?.editions
  const [copies,restore]=useState<StudyModel[]>([])
  const sourceModels=useMemo(()=>editions?Object.values(editions).map(s=>models.find(m=>m.book.stamp===s)??copies.find(m=>m.book.stamp===s)).filter((m):m is StudyModel=>!!m):models,[models,editions,copies])
  const missing=run&&(editions?!hasSources(Object.keys(editions),models.map(m=>m.deck)):!!currentId&&currentId!==demo.id&&!active)
  const waiting=editions&&sourceModels.length!==Object.keys(editions).length
  useEffect(()=>{
    if(!editions||!waiting||missing)return
    let live=true
    Promise.all(Object.values(editions).filter(s=>!models.some(m=>m.book.stamp===s)).map(s=>archived(s).then(studyModel)))
      .then(ms=>{if(live)restore(ms)}).catch(()=>{if(live)warn('blocked')})
    return ()=>{live=false}
  },[waiting,editions,models,missing])
  const mixed=useMemo(()=>editions?mixedBank(sourceModels):undefined,[editions,sourceModels])
  const stamp=run?.edition
  const past=stamp&&stamp!==active?.book.stamp
  useEffect(()=>{
    let live=true
    if(!missing&&past&&stamp)archived(stamp).then(b=>{if(live)load(studyModel(b))}).catch(()=>warn('blocked'))
    return ()=>{live=false}
  },[past,stamp,missing])
  const model=editions?sourceModels.find(m=>m.deck.id===currentId):past?history:active
  const deck=model?.deck??demo,bank=mixed??model?.bank??demoBank
  useEffect(()=>{
    readProgress().then(data=>{current.current=data;setView(data)}).catch(()=>{
      warn('blocked');state.current='blocked'
    }).finally(()=>ready(true))
  },[])
  function apply(change:Change){
    if(state.current==='conflict')return
    const p=current.current
    const subject='run' in change?change.run:run
    let expected:string|Record<string,string>|undefined
    if(subject?.editions){
      const heads=guards.current.get(subject.id)??('run' in change&&!change.previous
        ? sources(subject.questions,models)
        : Object.fromEntries(Object.keys(subject.editions).map(id=>[id,openedWith[id]??''])))
      guards.current.set(subject.id,heads)
      expected=heads
    }else expected='star' in change&&change.star.includes('/')?models.find(m=>m.deck.id===change.star.split('/')[0])?.book.stamp:active?.book.stamp
    if('run' in change){
      const {run,previous}=change
      if(p.runs.find(x=>x.id===run.id)?.rev!==previous?.rev)return
      current.current={...p,runs:[run,...p.runs.filter(x=>x.id!==run.id)],
        errors:toMistakes(p.errors,run.attempts.slice(previous?.attempts.length??0))}
    }else{
      current.current={...p,stars:change.add?[...p.stars,change.star]:p.stars.filter(k=>k!==change.star)}
    }
    setView(current.current)
    if(state.current)return
    setPending(n=>n+1)
    queue.current=queue.current.then(async()=>{
      if(state.current)return
      if(expected)await ensure(typeof expected==='string'?models.filter(m=>m.book.stamp===expected).map(m=>m.deck.id):Object.keys(expected))
      await commit(change,expected)
    }).catch(e=>{
      state.current=e instanceof Conflict?'conflict':'blocked'
      warn(state.current)
    }).finally(()=>setPending(n=>n-1))
    pendingPractice(queue.current)
  }
  function send(previous:Run,action:Command){
    const run=transition(previous,action)
    if(run!==previous)apply({run,previous})
  }
  if(missing||issue==='blocked'&&(waiting||past&&history?.book.stamp!==stamp))return <main className="page compact">
    <p>Thiếu nguồn của phiên luyện. Phiên cũ được giữ nguyên.</p>
    {access==='ready'&&<button className="primary" onClick={retry}>Thử lại</button>}
    <Link className="textlink" to="/">Về trang chủ</Link>
    <Link className="textlink" to="/review/backup">Sao lưu và phục hồi</Link>
  </main>
  if(!loaded||waiting||past&&history?.book.stamp!==stamp)return <main className="page" role="status">Đang khôi phục phiên…</main>
  if(['practice','errors'].includes(section)&&slug&&slug!=='run'&&!active)return <main className="page">Bộ học liệu không có trong thư viện. <Link to="/">Về trang chủ</Link></main>
  if(issue==='conflict')return <main className="page compact" role="alert"><h1>Phiên đã thay đổi ở thẻ khác</h1>
    <p className="lead">Lần ghi cũ đã bị chặn. Tải lại để nhận phiên bản vừa lưu trước khi tiếp tục.</p>
    <button className="primary" onClick={()=>window.location.reload()}>Tải lại phiên</button></main>
  const scoped=!editions&&(active||['practice','results','errors','learn'].includes(section))
  const runs=scoped?view.runs.filter(r=>r.questions.some(q=>q.deckId===deck.id)):view.runs
  const errors=scoped?view.errors.filter(e=>e.key.startsWith(deck.id+'/')):view.errors
  const stars=editions||section==='mix'?view.stars:view.stars.filter(k=>active?k.startsWith(deck.id+'/'):!k.includes('/'))
  return <Context.Provider value={{...parent,deck,saved:model?reading.find(r=>r.id===deck.id)?.place:parent.saved}}>
    <Drills.Provider value={{allRuns:view.runs,sources:sourceModels,runs,errors,stars,bank,send,create:run=>apply({run:active&&!run.editions?{...run,edition:active.book.stamp}:run}),star:key=>apply({star:key,add:!current.current.stars.includes(key)})}}>
    {(past||editions&&sourceModels.some(a=>!models.includes(a)))&&<p className="warning">Bạn đang xem phiên theo nội dung đã lưu trước khi chỉnh sửa. Mở phiên mới để dùng bản hiện hành.</p>}
    {issue==='blocked'&&<p className="warning" role="alert">Không lưu được phiên luyện. Bạn có thể luyện tạm trong thẻ này. Tải lại hoặc đóng thẻ sẽ mất thay đổi chưa lưu. <button onClick={()=>location.reload()}>Thử lại</button></p>}
    {pending>0&&<span className="saving" role="status">Đang lưu…</span>}
    {children}
  </Drills.Provider></Context.Provider>
}
