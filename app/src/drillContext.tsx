import { setsWrite,runScope,activeRun,type SetAction } from './studySets.ts'
import { Dialog } from './overlay.tsx'
import { startTransition,createContext,useContext,useEffect,useMemo,useRef,useState,type ReactNode } from 'react'
import { makeBank,type Bank } from './demo/drills.ts'
import { Context,useStudy } from './ui.tsx'
import { useLocation,Link,useNavigate } from 'react-router-dom'
import { hasSources } from './availability.ts'
import { useBooks } from './bookContext.tsx'
import { mixedBank,sources } from './mix.ts'
import { archived } from './books.ts'
import { studyModel,type StudyModel } from './pack.ts'
import { emptyProgress,transition,toMistakes,type Progress,type Run,type Command } from './drillSession.ts'
import { pendingPractice,commit,Conflict,readProgress,type Change } from './drillStore.ts'

type Api=Progress&{saveSets:(a:SetAction)=>Promise<void>,saving:boolean,writable:boolean,allRuns:Run[],sources:StudyModel[],bank:Bank,send:(r:Run,a:Command)=>void,create:(r:Run,moved?:boolean)=>void,star:(key:string)=>void}
const Drills=createContext<Api|null>(null)
export const DrillsContext=Drills
export const useDrills=()=>useContext(Drills)!
export function DrillProvider({children}:{children:ReactNode}){
  const parent=useStudy()
  const {demo,models,reading,ensure,access,retry}=useBooks()
  const {pathname}=useLocation()
  const navigate=useNavigate()
  const [problem,report]=useState('')
  const [existing,conflict]=useState<{prior:Run,next:Run,action?:'replace'|'cancel'}>()
  const channel=useRef<BroadcastChannel|null>(null)
  const generation=useRef(0)
  const creating=useRef(false)
  const refresh=async(after?:()=>void)=>{
    const step=++generation.current
    const data=await readProgress()
    if(step===generation.current){
      current.current=data
      if(after)startTransition(()=>{setView(data);after()})
      else setView(data)
    }
  }
  const demoBank=useMemo(()=>makeBank(demo).filter(q=>q.skill!=="story"),[demo])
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
  const run=['results','practice'].includes(section)?view.runs.find(r=>!r.cancelled&&r.id===pathname.split('/').at(-1)):undefined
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
  useEffect(()=>{
    const bc='BroadcastChannel' in window?new BroadcastChannel('jpd316-sessions'):null
    channel.current=bc
    function sync(){void queue.current.then(()=>refresh()).catch(()=>report('Chưa đọc được thay đổi. Hãy mở lại trang.'))}
    if(bc)bc.onmessage=sync
    window.addEventListener('pageshow',sync)
    return ()=>{bc?.close();window.removeEventListener('pageshow',sync)}
  },[])
  async function saveSets(a:SetAction){
    await queue.current
    const ids=a.type==='cancel'?[]:(a.type==='set'?a.set:a.flip).members.map(x=>x.key.split('/')[0])
    const heads=await ensure(ids)
    await setsWrite(a,Object.fromEntries(heads.filter(m=>ids.includes(m.id)).map(m=>[m.id,m.stamp])))
    channel.current?.postMessage('sets')
    await refresh()
  }
  async function start(next:Run,replace?:Run,moved=false){
    if(creating.current)return
    if(state.current==='blocked'&&!replace&&next.questions.every(q=>q.deckId===demo.id)){
      apply({run:next})
      navigate('/practice/run/'+next.id)
      return
    }
    creating.current=true
    try{
      const ids=Object.keys(next.editions??{[next.questions[0].deckId]:''})
      await queue.current
      const saved=await ensure(ids)
      const expected=Object.fromEntries(saved.filter(m=>ids.includes(m.id)).map(m=>[m.id,m.stamp]))
      for(const id of ids)if(id!==demo.id&&(!expected[id]||models.find(m=>m.deck.id===id)?.book.stamp!==expected[id]))throw new Conflict()
      if(!next.editions&&expected[ids[0]])next.edition=expected[ids[0]]
      await commit({run:next,replace},expected)
      if(next.editions)guards.current.set(next.id,expected)
      channel.current?.postMessage('runs')
      await refresh(()=>{
        conflict(undefined);report('')
        navigate('/practice/run/'+next.id,{replace:pathname.startsWith('/practice/run/'),state:{moved}})
      })
    }catch(e){
      conflict(undefined)
      report(e instanceof Conflict?'Phiên đã thay đổi ở tab khác. Hãy kiểm tra phiên dở.':'Chưa tạo được phiên. Kiểm tra dung lượng và thử lại.')
      await refresh().catch(()=>{})
    }finally{creating.current=false}
  }
  function create(next:Run,moved=false){
    const prior=view.runs.find(x=>activeRun(x)&&runScope(x)===runScope(next))
    if(prior){conflict({prior,next,action:prior.questions.some(q=>q.skill==='story')?'replace':undefined});return}
    void start(next,undefined,moved)
  }
  function apply(change:Change){
    generation.current++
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
    if(state.current&&'run' in change)return
    setPending(n=>n+1)
    queue.current=queue.current.then(async()=>{
      if(state.current&&'run' in change)return
      if(expected)await ensure(typeof expected==='string'?models.filter(m=>m.book.stamp===expected).map(m=>m.deck.id):Object.keys(expected))
      await commit(change,expected)
      channel.current?.postMessage('changed')
    }).catch(async e=>{
      if('star' in change){
        report('Chưa lưu được mục này. Thử lại.')
        current.current={...current.current,stars:p.stars};setView(current.current)
        await refresh().catch(()=>{})
        return
      }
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
  if(['practice','errors'].includes(section)&&slug&&slug!=='run'&&!active)return <main className="page">Bộ học liệu không có trong thư viện. <Link to="/choose-practice">Chọn bài khác</Link> · <Link to="/">Về trang chủ</Link></main>
  if(issue==='conflict')return <main className="page compact" role="alert"><h1>Phiên đã thay đổi ở thẻ khác</h1>
    <p className="lead">Lần ghi cũ đã bị chặn. Tải lại để nhận phiên bản vừa lưu trước khi tiếp tục.</p>
    <button className="primary" onClick={()=>window.location.reload()}>Tải lại phiên</button></main>
  const scoped=!editions&&(active||['practice','results','errors','learn'].includes(section))
  const runs=scoped?view.runs.filter(r=>r.questions.some(q=>q.deckId===deck.id)):view.runs
  const errors=scoped?view.errors.filter(e=>e.key.startsWith(deck.id+'/')):view.errors
  const stars=view.stars
  return <Context.Provider value={{...parent,deck,saved:model?reading.find(r=>r.id===deck.id)?.place:parent.saved}}>
    <Drills.Provider value={{allRuns:view.runs,sources:past&&model?sourceModels.map(s=>s.deck.id===model.deck.id?model:s):sourceModels,runs,errors,stars,bank,send,saveSets,sets:view.sets,flips:view.flips,saving:pending>0,writable:!issue,create,star:key=>apply({star:key,add:!current.current.stars.includes(key)})}}>
    {(past||editions&&sourceModels.some(a=>!models.includes(a)))&&<p className="warning">Bạn đang xem phiên theo nội dung đã lưu trước khi chỉnh sửa. Mở phiên mới để dùng bản hiện hành.</p>}
    {issue==='blocked'&&<p className="warning" role="alert">Không lưu được phiên luyện. Lượt vừa làm chưa được lưu. Tải lại để mở phiên đã lưu gần nhất. <button onClick={()=>location.reload()}>Thử lại</button></p>}
    {pending>0&&<span className="saving" role="status">Đang lưu…</span>}
    {problem&&<div className="warning" role="alert">{problem} <button onClick={()=>report('')}>Đóng</button></div>}
    {existing&&<Dialog title={existing.action?'Bỏ phần chưa làm?':'Bạn có một phiên đang dở'} close={()=>conflict(undefined)}>
      {!existing.action?<div className="srsActions">
       <Link className="primary" to={'/practice/run/'+existing.prior.id} onClick={()=>conflict(undefined)}>Tiếp tục</Link>
       <button className="secondary" onClick={()=>conflict({...existing,action:'replace'})}>Bắt đầu lại</button>
       <button onClick={()=>conflict({...existing,action:'cancel'})}>Hủy phiên</button>
      </div>:<><p>Kết quả đã lưu vẫn được giữ.</p><div className="srsActions">
       <button data-dialog-focus="" onClick={()=>conflict(undefined)}>Giữ lại</button>
       <button className="primary" onClick={()=>{
        if(existing.action==='replace')void start(existing.next,existing.prior)
        else void saveSets({type:'cancel',rows:[{kind:'runs',id:existing.prior.id,rev:existing.prior.rev}]}).catch(e=>report(e.message)).finally(()=>conflict(undefined))
       }}>{existing.action==='replace'?'Bắt đầu lại':'Hủy phiên'}</button>
      </div></>}
    </Dialog>}
    {children}
  </Drills.Provider></Context.Provider>
}
