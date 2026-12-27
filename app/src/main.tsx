import './validationConfig.ts'
import {LessonPicker} from './lessonPicker.tsx'
import { signal } from './included.ts'
import { Layers,ListChecks } from 'lucide-react'
import { SetsPage,FlipPlayer,SessionsPage } from './quick.tsx'
import { PracticeHub,Personal } from './collectionView.tsx'
import { Reader } from './reader.tsx'
import { Component,type ReactNode,lazy,Suspense,useCallback,useLayoutEffect,useEffect,useRef,useState } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter,Link,Route,Routes,useLocation } from 'react-router-dom'
import { BookOpen,ChevronRight,Database,House,LibraryBig,Moon,Settings,Sun } from 'lucide-react'
import { loadDeck,restore,type Deck,type Place } from './model.ts'
import { Context,Continue,OptionSwitch,useStudy,type StorageFeedback } from './ui.tsx'
import { ResumeAction,useResumeTarget } from './resumeAction.tsx'
import { resolveHeaderNav } from './navState.ts'
import { defaults,loadOptions,storeOptions,loadPlace,savePlace,type Options } from './storage.ts'
import { BooksProvider,useBooks } from './bookContext.tsx'
import { Intake,NeedsPractice } from './shelf.tsx'
import './books.css'
import './style.css'
import './drill.css'
import { DrillProvider,useDrills } from './drillContext.tsx'
import { DrillLinks } from './drillLinks.tsx'
import { ReviewProvider } from './reviewContext.tsx'
import './review.css'
import './experience.css'
import './compact.css'
import './writing.css'
import { Navigation } from './navigation.tsx'
import { CalendarDays } from 'lucide-react'
const BookPage=lazy(()=>import('./packView.tsx').then(m=>({default:m.BookPage})))
const ImportPage=lazy(()=>import('./packView.tsx').then(m=>({default:m.ImportPage})))
const Learn=lazy(()=>import('./learn.tsx').then(m=>({default:m.Learn})))
const DataPage=lazy(()=>import('./data.tsx').then(m=>({default:m.DataPage})))
const MixView=lazy(()=>import('./mixView.tsx'))
const Setup=lazy(()=>import('./drillSetup.tsx').then(m=>({default:m.Setup})))
const Player=lazy(()=>import('./drillPlayer.tsx').then(m=>({default:m.Player})))
const Results=lazy(()=>import('./drillReview.tsx').then(m=>({default:m.Results})))
const ErrorBook=lazy(()=>import('./drillReview.tsx').then(m=>({default:m.ErrorBook})))
const Today=lazy(()=>import('./review.tsx').then(m=>({default:m.Today})))
const Manage=lazy(()=>import('./review.tsx').then(m=>({default:m.Manage})))
const ReviewSettings=lazy(()=>import('./review.tsx').then(m=>({default:m.ReviewSettings})))
const ReviewPlayer=lazy(()=>import('./reviewPlayer.tsx').then(m=>({default:m.ReviewPlayer})))
const Backup=lazy(()=>import('./backupView.tsx').then(m=>({default:m.Backup})))

function RetryPage(){
  return <main className="page compact" role="alert">
    <h1>Không mở được trang học</h1>
    <p>Kiểm tra kết nối rồi tải lại. Phần chưa lưu có thể mất khi tải lại trang.</p>
    <button className="primary" onClick={()=>location.reload()}>Thử lại</button>
  </main>
}
class PageBoundary extends Component<{children:ReactNode}> {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?<RetryPage/>:this.props.children}
}

function Header(){
  const {options,toggle,deck}=useStudy()
  const {models}=useBooks()
  const {pathname}=useLocation()
  const {allRuns}=useDrills()
  const nav=resolveHeaderNav({pathname,deckId:deck.id,deckTitle:deck.lesson.title,modelCount:models.length,runs:allRuns})
  const sets=pathname.startsWith('/sets')
  return <header className="vTop"><div className="vBar">
    <Link to="/" className="brand" aria-label="JPD316 · Trang chủ"><BookOpen/>JPD316</Link>
    <nav aria-label="Điều hướng chính">
      <Link to={nav.home.to} className={nav.home.active?'active':undefined} aria-current={nav.home.ariaCurrent}><House/>Trang chủ</Link>
      <Link to={nav.library.to} className={nav.library.active?'active':undefined} aria-current={nav.library.ariaCurrent}><LibraryBig/>Thư viện</Link>
      <Link to="/sets" aria-current={sets?'page':undefined}><Layers/>Bộ học</Link>
      <Link to={models.length?'/choose-practice':nav.practice.to} className={nav.practice.active?'active':undefined} aria-current={nav.practice.active&&models.length&&pathname!=='/choose-practice'?'true':nav.practice.ariaCurrent}><ListChecks/>Luyện tập</Link>
      <Link to={nav.review.to} className={nav.review.active?'active':undefined} aria-current={nav.review.ariaCurrent}><CalendarDays/>Ôn hôm nay</Link>
    </nav>
    <div className="actions flex items-center">
      <button type="button" className="icon" aria-label={options.dark?'Chế độ sáng':'Chế độ tối'} title={options.dark?'Chế độ sáng':'Chế độ tối'} onClick={()=>toggle('dark')}>{options.dark?<Sun/>:<Moon/>}</button>
      <Link className={'settings'+(nav.settings.active?' active':'')} to={nav.settings.to} aria-label="Cài đặt" aria-current={nav.settings.ariaCurrent}><Settings/></Link>
    </div>
  </div>
  {nav.contextTrail&&<div className="bookTrail">
    <span>{nav.contextTrail.sectionLabel} · <b>{nav.contextTrail.title}</b></span>
    {pathname.startsWith('/practice/')?<LessonPicker current={deck.id} practice/>:<Link className="textlink" to={nav.contextTrail.switchTo}>{nav.contextTrail.switchLabel} <ChevronRight size={16}/></Link>}
  </div>}
  </header>
}
function ChoosePractice(){
 const {models}=useBooks()
 return models.length?<PracticeHub/>:<main className="page"><Link to="/practice">Luyện bài thử</Link></main>
}
function Home(){
 const {models}=useBooks()
 if(signal||models.length)return <Personal/>
 return <main className="page home"><Intake trial/><h1>Bài học thử</h1><div className="resume"><Continue/></div><Link to="/review">Ôn hôm nay</Link><DrillLinks/></main>
}
function Library(){
 const {models}=useBooks()
 if(signal||models.length)return <Personal search/>
 return <main className="page compact"><h1>Thư viện</h1><Intake/><Continue/><DrillLinks/><Link to="/data">Danh mục đối chiếu</Link></main>
}
function SettingsPage(){
  const {library,models}=useBooks()
  const {options,storageFeedback,storageDenied}=useStudy()
  const plan=useResumeTarget()
  const choices=[
    ['auto','Tự chuyển khi trả lời đúng','Câu chọn đáp án trong Trắc nghiệm và Học có hướng dẫn tự chuyển sau 0,8 giây.'],
    ['dark','Giao diện tối','Dùng nền tối dịu mắt trên mọi màn hình.'],
    ['ruby','Furigana','Hiện cách đọc kana phía trên chữ Hán.'],
    ['vi','Nghĩa Việt','Hiện bản dịch tiếng Việt khi học và tra cứu.'],
    ['hanViet','Âm Hán Việt','Hiện âm ngay dưới từ tiếng Nhật khi học mới hoặc xem chi tiết.'],
    ['hanVietInList','Hiện trong danh sách',options.hanViet?'Hiện thêm âm Hán Việt trong danh sách từ và kết quả tìm kiếm.':'Bật Âm Hán Việt để dùng lựa chọn này.']
  ] as const
  return <main className="page compact">
    <h1>Cài đặt</h1>
    <p className="lead">Tùy chỉnh hiển thị, quay lại đúng phiên đang học và quản lý dữ liệu trên trình duyệt này.</p>
    <div className="settingsStack">
      <section className="settingsSection" aria-labelledby="set-display">
        <h2 id="set-display">Hiển thị</h2>
        <div className="card prefs">{choices.map(([key,label,message])=><div key={key}>
          <div><h3>{label}</h3><p>{message}</p></div>
          <div className="switchWrap"><span className="switchState" aria-hidden="true">{options[key]?'Bật':'Tắt'}</span><OptionSwitch name={key} label={label}/></div>
        </div>)}</div>
        {storageFeedback&&<p className={storageFeedback.kind==='error'?'alertBanner':'statusBanner'} role={storageFeedback.kind==='error'?'alert':'status'}>{storageFeedback.text}</p>}
        {!storageFeedback&&storageDenied&&<p className="alertBanner" role="alert">Trình duyệt đang chặn lưu tùy chọn. Các thay đổi hiển thị chỉ giữ trong tab hiện tại.</p>}
      </section>

      <section className="settingsSection" aria-labelledby="set-study">
        <h2 id="set-study">Học và ôn</h2>
        <div className="card settingsCard">
          <div>
            <strong>{plan.primary.contextTitle}</strong>
            <p className="muted">{plan.primary.contextDetail}{plan.dueCount>0&&plan.primary.kind!=='review'?` · ${plan.dueCount} thẻ đến hạn ôn`:''}</p>
          </div>
          <div className="srsActions">
            <ResumeAction showSecondary/>
            <Link className="secondary" to="/review/settings">Cài đặt ôn</Link>
          </div>
        </div>
      </section>

      <section className="settingsSection" aria-labelledby="set-data">
        <h2 id="set-data">Dữ liệu trên máy</h2>
        <div className="card settingsCard">
          <ul className="dataInfoList">
            <li>Tiến độ, lịch ôn FSRS, ghi chú và bản chỉnh sửa lưu riêng trong trình duyệt này (IndexedDB).</li>
            <li>Bản sao JSON chứa toàn bộ bài đã lưu, tiến độ, lịch ôn và tùy chọn hiển thị; chỉ phục hồi vào hồ sơ trống.</li>
          </ul>
          <div className="srsActions">
            <Link className="secondary" to="/review/backup">Sao lưu và phục hồi</Link>
            <Link className="textlink" to="/data"><Database size={17}/>Dữ liệu trên máy</Link>
            <Link className="textlink" to="/import">Nhập / cập nhật học liệu</Link>
          </div>
        </div>
      </section>

      <section className="card versionInfo"><h2>Phiên bản</h2>
        <p>Ứng dụng · v1.3</p>
        {library&&<p>Bộ học liệu · Bộ {library.version}</p>}
        {!!models.length&&<details><summary>Phiên bản từng bài ({models.length})</summary>
          <ul>{models.map(m=><li key={m.deck.id}>{m.book.pack.title} · v{m.book.pack.datasetVersion}</li>)}</ul>
        </details>}
      </section>
    </div>
  </main>
}
const optionNames:Record<keyof Options,string>={hanViet:'Âm Hán Việt',hanVietInList:'Hiện trong danh sách',auto:'Tự chuyển khi trả lời đúng',dark:'Giao diện tối',ruby:'Furigana',vi:'Nghĩa Việt'}
function applyThemeClass(dark:boolean){
  const root=document.documentElement
  root.classList.add('still')
  document.documentElement.classList.toggle('dark',dark)
  document.documentElement.classList.toggle('light',!dark)
  void root.offsetHeight
  requestAnimationFrame(()=>requestAnimationFrame(()=>root.classList.remove('still')))
}
try{applyThemeClass(loadOptions().dark)}catch{applyThemeClass(defaults.dark)}
function isEditableInput(el:Element|null):el is HTMLInputElement|HTMLTextAreaElement{
  if(!el)return false
  if(el instanceof HTMLTextAreaElement)return !el.readOnly&&!el.disabled
  if(el instanceof HTMLInputElement){
    const t=(el.type||'text').toLowerCase()
    return ['text','search','url','email','tel','number','password'].includes(t)&&!el.readOnly&&!el.disabled
  }
  return false
}
function findScrollParent(el:HTMLElement):HTMLElement|null{
  let cur=el.parentElement
  while(cur&&cur!==document.documentElement&&cur!==document.body){
    const cs=getComputedStyle(cur)
    if(/(auto|scroll)/.test(cs.overflowY)&&cur.scrollHeight>cur.clientHeight+1)return cur
    cur=cur.parentElement
  }
  return null
}
function keepFocusedInputInView(){
  const el=document.activeElement
  if(!isEditableInput(el))return
  const vv=window.visualViewport
  const topBound=vv?vv.offsetTop:0
  const bottomBound=vv?vv.offsetTop+vv.height:window.innerHeight
  const r=el.getBoundingClientRect()
  if(r.width===0&&r.height===0)return
  const padBottom=16,padTop=12
  let delta=0
  if(r.bottom>bottomBound-padBottom)delta=r.bottom-(bottomBound-padBottom)
  else if(r.top<topBound+padTop)delta=r.top-(topBound+padTop)
  const scroller=findScrollParent(el)
  if(scroller){
    const b=scroller.getBoundingClientRect()
    const top=Math.max(topBound,b.top),bottom=Math.min(bottomBound,b.bottom)
    if(r.bottom>bottom-6)delta=r.bottom-bottom+6
    else if(r.top<top+6)delta=r.top-top-6
  }
  if(Math.abs(delta)<1)return
  if(scroller){
    scroller.scrollTop+=delta
    const after=el.getBoundingClientRect()
    if(after.bottom>bottomBound-padBottom)window.scrollBy({top:after.bottom-(bottomBound-padBottom),behavior:'instant'})
    else if(after.top<topBound+padTop)window.scrollBy({top:after.top-(topBound+padTop),behavior:'instant'})
  }else{
    window.scrollBy({top:delta,behavior:'instant'})
  }
}
function App(){
  const loc=useLocation()
  const [deck,setDeck]=useState<Deck>()
  const [saved,setSaved]=useState<Place>()
  const [options,setOptions]=useState<Options>(()=>{try{return loadOptions()}catch{return defaults}})
  const [error,setError]=useState(false)
  const [storageFeedback,setStorageFeedback]=useState<StorageFeedback>()
  const [warning,setWarning]=useState('')
  const [loadFailed,setLoadFailed]=useState(false)
  const [blocked,setBlocked]=useState(false)
  const positions=useRef(new Map<string,Place>())
  useLayoutEffect(()=>{applyThemeClass(options.dark)},[options.dark])
  useEffect(()=>{
    let raf=0
    const onResize=()=>{
      const view=window.visualViewport
      // At pinch zoom the visual viewport is a magnifier, not a keyboard.
      const hasKeyboard=!!view&&view.scale===1&&innerHeight-view.height>100
      document.documentElement.toggleAttribute('data-keyboard',hasKeyboard)
      if(hasKeyboard)document.documentElement.style.setProperty('--keyboard-view',view.height+'px')
      else document.documentElement.style.removeProperty('--keyboard-view')
      cancelAnimationFrame(raf)
      raf=requestAnimationFrame(keepFocusedInputInView)
    }
    window.addEventListener('resize',onResize)
    window.visualViewport?.addEventListener('resize',onResize)
    return ()=>{
      cancelAnimationFrame(raf)
      window.removeEventListener('resize',onResize)
      window.visualViewport?.removeEventListener('resize',onResize)
    }
  },[])
  useEffect(()=>{
    const wait=()=>setBlocked(true),ready=()=>setBlocked(false)
    window.addEventListener('studyblocked',wait)
    window.addEventListener('studyready',ready)
    return ()=>{window.removeEventListener('studyblocked',wait);window.removeEventListener('studyready',ready)}
  },[])
  useEffect(()=>{
    const sync=()=>{
      try{setOptions(loadOptions());setStorageFeedback(undefined)}catch{setError(true)}
    }
    const onStorage=(e:StorageEvent)=>{if(e.key==='jpd316:display'||e.key===null)sync()}
    const onShow=(e:PageTransitionEvent)=>{if(e.persisted)sync()}
    window.addEventListener('storage',onStorage)
    window.addEventListener('pageshow',onShow)
    return ()=>{
      window.removeEventListener('storage',onStorage)
      window.removeEventListener('pageshow',onShow)
    }
  },[])
  useEffect(()=>{
    try{setOptions(loadOptions())}catch{setError(true)}
    import('./demo/station.json').then(async raw=>{
      const d=loadDeck(raw.default)
      try{
        const bookmark=await loadPlace(d.id)
        if(bookmark){
          const result=restore(d,bookmark)
          setSaved(result.place)
          if(result.changed)setWarning('Một mục đã thay đổi. Đã chọn vị trí gần nhất còn dùng được.')
        }
      }catch{if(!signal)setError(true)}
      setDeck(d)
    }).catch(()=>setLoadFailed(true))
  },[])
  const remember=useCallback((p:Place)=>{
    setSaved(p)
    savePlace(p).catch(()=>setError(true))
  },[])
  function toggle(key:keyof Options){
    const updated={...options,[key]:!options[key]}
    setOptions(updated)
    try{
      storeOptions(updated)
      setStorageFeedback({kind:'saved',text:`Đã lưu ${optionNames[key]} (${updated[key]?'Bật':'Tắt'}) trên trình duyệt này.`,at:Date.now()})
    }catch{
      setError(true)
      setStorageFeedback({kind:'error',text:`Không lưu được ${optionNames[key]} do trình duyệt chặn lưu hoặc hết dung lượng. Thay đổi chỉ áp dụng trong tab này.`,at:Date.now()})
    }
  }
  if(loadFailed)return <RetryPage/>
  if(blocked)return <main className="shell"><div className="page compact"><section className="card errorCard" role="alert"><h1>Tab cũ đang giữ kho dữ liệu</h1>
    <p>Dữ liệu hiện có vẫn an toàn. Hãy đóng các tab JPD316 cũ để mở kho phiên bản mới, hoặc tải lại sau khi đóng.</p>
    <div className="srsActions"><button type="button" className="primary" onClick={()=>location.reload()}>Thử lại</button></div></section></div></main>
  if(!deck)return <main className="page" role="status">Đang mở bài học…</main>
  return <Context.Provider value={{deck,saved,options,toggle,remember,positions:positions.current,storageFeedback,storageDenied:error}}>
    <div className={'shell'+(options.dark?' dark':'')+(loc.pathname.startsWith('/learn/')?' learning':'')}>
      <BooksProvider><DrillProvider><ReviewProvider>
      {!/^\/(practice\/run|review\/run|flip)\//.test(loc.pathname)&&<Header/>}
      {error&&<p role="alert" className="warning">Trình duyệt đang chặn lưu hoặc hết dung lượng. Bạn vẫn có thể học tạm nhưng có thể mất điểm dừng hoặc cài đặt khi đóng trang.</p>}
      {warning&&<div role="status" className="warning">{warning} <button type="button" onClick={()=>setWarning('')}>Đóng</button></div>}
      <Navigation/><Routes>
        <Route path="/sets/:id?" element={<SetsPage key={loc.pathname}/>}/>
        <Route path="/sessions" element={<SessionsPage/>}/>
        <Route path="/flip/:id" element={<FlipPlayer/>}/>
        <Route path="/flip-done" element={<main className="vPage vPanel vNarrow vDone"><h1>Đã hoàn thành</h1><Link className="vPrimary" to="/sets">Về Bộ học</Link></main>}/><Route path="/reader/:source/:page" element={<Reader/>}/><Route path="/mix" element={<MixView/>}/><Route path="/again" element={<NeedsPractice/>}/><Route path="/" element={<Home/>}/><Route path="/library" element={<Library/>}/>
        <Route path="/choose-practice" element={<ChoosePractice/>}/>
        <Route path="/review" element={<Today/>}/><Route path="/review/cards" element={<Manage/>}/>
        <Route path="/review/settings" element={<ReviewSettings/>}/><Route path="/review/backup" element={<Backup/>}/>
        <Route path="/review/run/:id" element={<ReviewPlayer/>}/>
        <Route path="/import" element={<ImportPage/>}/><Route path="/study/:deck/*" element={<BookPage/>}/><Route path="/practice/:deck" element={<Setup/>}/><Route path="/errors/:deck" element={<ErrorBook/>}/>
        <Route path="/practice" element={<Setup/>}/><Route path="/practice/run/:id" element={<Player/>}/>
        <Route path="/results/:id" element={<Results/>}/><Route path="/errors" element={<ErrorBook/>}/>
        <Route path="/learn/*" element={<Learn/>}/><Route path="/data" element={<DataPage/>}/><Route path="/settings" element={<SettingsPage/>}/>
        <Route path="*" element={<main className="page compact"><section className="card errorCard" role="alert"><h1>Đường dẫn không tồn tại</h1><p>Liên kết này không khớp màn hình nào. Tiến độ và dữ liệu đã lưu trên máy không bị ảnh hưởng.</p><div className="srsActions"><Link className="primary" to="/">Về trang chủ</Link><Link className="secondary" to="/library">Mở thư viện</Link></div></section></main>}/>
      </Routes>
      </ReviewProvider></DrillProvider></BooksProvider>
    </div>
  </Context.Provider>
}
createRoot(document.getElementById('root')!).render(<HashRouter><PageBoundary><Suspense fallback={<main className="page" role="status">Đang mở…</main>}>{['#/backup-v2','#/backup-v3','#/backup-v4'].includes(location.hash)?
  <div className="shell"><Backup legacy={location.hash.endsWith('4')?4:location.hash.endsWith('3')?3:2}/></div>:<App/>}</Suspense></PageBoundary></HashRouter>)
