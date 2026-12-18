import './validationConfig.ts'
import {signal} from './included.ts'
import {Personal} from './collectionView.tsx'
import {Reader} from './reader.tsx'
import {Component,type ReactNode,lazy,Suspense,useCallback, useLayoutEffect, useEffect, useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {HashRouter,Link,Route,Routes,useLocation} from 'react-router-dom'
import {ArrowUpRight, BookOpen, ChevronRight, Database, House, LibraryBig, Moon, Settings, Sun, TrainFront, ShieldCheck, ArrowRight} from 'lucide-react'
import {initial,loadDeck,restore,tabs,url,type Deck,type Place} from './model.ts'
import {Context,Continue,labels,OptionSwitch,summary,useStudy,type StorageFeedback} from './ui.tsx'
import {ResumeAction,useResumeTarget} from './resumeAction.tsx'
import {resolveHeaderNav} from './navState.ts'
import {defaults,loadOptions,storeOptions,loadPlace,savePlace,type Options} from './storage.ts'
import {BooksProvider,useBooks} from './bookContext.tsx'
import {BookList,Intake,DayPlan,Door,NeedsPractice} from './shelf.tsx'
const BookPage=lazy(()=>import('./packView.tsx').then(m=>({default:m.BookPage})))
const ImportPage=lazy(()=>import('./packView.tsx').then(m=>({default:m.ImportPage})))
import './books.css'
const Learn=lazy(()=>import('./learn.tsx').then(m=>({default:m.Learn})))
const DataPage=lazy(()=>import('./data.tsx').then(m=>({default:m.DataPage})))
import station from './art/station.png'
import './style.css'
import './drill.css'
import {NotebookPen} from 'lucide-react'
import {DrillProvider,useDrills} from './drillContext.tsx'
import {DrillLinks,PracticeSwitch} from './drillLinks.tsx'
const MixView=lazy(()=>import('./mixView.tsx'))
const Setup=lazy(()=>import('./drillSetup.tsx').then(m=>({default:m.Setup})))
const Player=lazy(()=>import('./drillPlayer.tsx').then(m=>({default:m.Player})))
const Results=lazy(()=>import('./drillReview.tsx').then(m=>({default:m.Results})))
const ErrorBook=lazy(()=>import('./drillReview.tsx').then(m=>({default:m.ErrorBook})))
import {ReviewProvider} from './reviewContext.tsx'
const Today=lazy(()=>import('./review.tsx').then(m=>({default:m.Today})))
const Manage=lazy(()=>import('./review.tsx').then(m=>({default:m.Manage})))
const ReviewSettings=lazy(()=>import('./review.tsx').then(m=>({default:m.ReviewSettings})))
const ReviewPlayer=lazy(()=>import('./reviewPlayer.tsx').then(m=>({default:m.ReviewPlayer})))
const Backup=lazy(()=>import('./backupView.tsx').then(m=>({default:m.Backup})))
import './review.css'
import './experience.css'
import {Navigation} from './navigation.tsx'
import {CalendarDays} from 'lucide-react'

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
  return <header className="top"><div className="bar">
    <Link to="/" className="brand" aria-label="JPD316 · Trang chủ"><span className="logo"><span/><BookOpen size={28} strokeWidth={2.2}/></span>JPD316</Link>
    <nav aria-label="Điều hướng chính">
      <Link to={nav.home.to} className={nav.home.active?'active':undefined} aria-current={nav.home.ariaCurrent}><House/>Trang chủ</Link>
      <Link to={nav.library.to} className={nav.library.active?'active':undefined} aria-current={nav.library.ariaCurrent}><LibraryBig/>Thư viện</Link>
      <Link to={nav.practice.to} className={nav.practice.active?'active':undefined} aria-current={nav.practice.ariaCurrent}><NotebookPen/>Luyện tập</Link>
      <Link to={nav.review.to} className={nav.review.active?'active':undefined} aria-current={nav.review.ariaCurrent}><CalendarDays/>Ôn hôm nay</Link>
    </nav>
    <div className="actions flex items-center">
      <button type="button" className="icon" aria-label={options.dark?'Chế độ sáng':'Chế độ tối'} title={options.dark?'Chế độ sáng':'Chế độ tối'} onClick={()=>toggle('dark')}>{options.dark?<Sun/>:<Moon/>}</button>
      <Link className={'settings'+(nav.settings.active?' active':'')} to={nav.settings.to} aria-label="Cài đặt" aria-current={nav.settings.ariaCurrent}><Settings/><span>Cài đặt</span></Link>
    </div>
  </div>
  {nav.contextTrail&&<div className="bookTrail">
    <span>{nav.contextTrail.sectionLabel} · <b>{nav.contextTrail.title}</b></span>
    <Link className="textlink" to={nav.contextTrail.switchTo}>{nav.contextTrail.switchLabel} <ChevronRight size={16}/></Link>
  </div>}
  </header>
}
function ChoosePractice(){
  const {models,demo}=useBooks()
  return <main className="page compact choices">
    <div className="setupTopRow">
      <div className="setupTopLeft"><PracticeSwitch mode="single"/><h1>Chọn bài luyện</h1></div>
      <div className="setupTopRight"><DrillLinks/></div>
    </div>
    {[...models.map(m=>m.deck),demo].map(d=><section className="card sheet" key={d.id}>
      <h2>{d.lesson.title}</h2><div className="srsActions"><Link className="primary" to={d===demo?'/practice':'/practice/'+d.id}>Luyện bài này</Link>
      <Link className="textlink" to={d===demo?'/errors':'/errors/'+d.id}>Sổ lỗi</Link></div>
    </section>)}
  </main>
}
function Home(){
  const {deck,saved}=useStudy()
  const {models}=useBooks()
  if(signal)return <Personal/>
  if(models.length)return <main className="page home"><DayPlan/><BookList home/><Intake/><DrillLinks/></main>
  const l=deck.lesson
  const entry=deck.items.find(x=>x.id===saved?.item)
  const position=l.activity.dialogue.findIndex(x=>x.id===saved?.sentence)+1
  return <main className="page home">
    <Intake trial/>
    <p className="muted">Bạn có thể chọn nhiều gói cùng lúc. Tiến độ lưu trên trình duyệt này. Hãy xuất bản sao trước khi đổi máy.</p>
    <section className="hero">
      <img className="sceneArt" src={station} alt="Tàu đang đỗ bên sân ga có đồng hồ treo dưới mái che"/>
      <div className="heroCopy">
        <div className="kicker"><TrainFront size={17}/> Bài học thử · Tự biên soạn</div>
        <h1>{l.title}</h1>
        <p>{l.goal}</p>
        {saved&&<div className="resume">{saved.step!=='read'?l.practice.title+({say:'',hint:' · Gợi ý',sample:' · Câu mẫu'}[saved.step]):saved.tab==='scene'?l.activity.title+' · Tin '+position:labels[saved.tab].vi}{entry&&<> · <b lang="ja">{entry.ja}</b></>}</div>}
        <div className="flex flex-wrap items-center gap-5"><Continue/>{saved&&<Continue reset/>}</div>
      </div>
    </section>
    <DrillLinks home/>
    <Door/>
    <div className="sectionTitle"><h2>Khám phá bài học</h2><Link className="textlink" to="/library">Thư viện <ArrowRight size={16}/></Link></div>
    <section className="tiles" aria-label="Khám phá bài học">{tabs.map(tab=>{
      const {Icon,jp,vi}=labels[tab]
      return <Link key={tab} className={'tile '+tab} to={url({...initial(deck),tab})}>
        <span className="tileIcon"><Icon/></span><ChevronRight className="chev" size={18}/>
        <h3>{vi} <span lang="ja">{jp}</span></h3><p>{summary(deck,tab)}</p>
      </Link>})}</section>
    <Link to="/data" className="localRow"><span className="dataIcon"><Database/></span><div><h3>Dữ liệu trên máy</h3><p>Mở danh mục riêng từ tệp JSON để xem và đối chiếu.</p></div><ArrowUpRight/></Link>
  </main>
}
function Library(){
  const {deck,saved}=useStudy()
  if(signal)return <Personal search/>
  return <main className="page compact"><h1>Thư viện</h1><p className="lead">Chọn tình huống để học hoặc xem danh mục riêng trên máy.</p>
    <Intake/><BookList/><DrillLinks/><article className="libraryCard card"><img src={station} alt=""/><div><div className="kicker">Bài học thử · Tự biên soạn</div><h2>{deck.lesson.title}</h2><p>{deck.lesson.goal}</p><div className="flex items-center gap-4 flex-wrap"><Continue/>{saved&&<Continue reset/>}</div></div></article>
    <Link to="/data" className="localRow"><ShieldCheck/><div><h3>Danh mục đối chiếu</h3><p>Chỉ đọc trong thẻ trình duyệt hiện tại.</p></div><ChevronRight/></Link></main>
}
function SettingsPage(){
  const {library,models}=useBooks()
  const {options,storageFeedback,storageDenied}=useStudy()
  const plan=useResumeTarget()
  const choices=[
    ['dark','Giao diện tối','Dùng nền tối dịu mắt trên mọi màn hình.'],
    ['ruby','Furigana','Hiện cách đọc kana phía trên chữ Hán.'],
    ['vi','Nghĩa Việt','Hiện bản dịch tiếng Việt khi học và tra cứu.']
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
const optionNames:Record<keyof Options,string>={dark:'Giao diện tối',ruby:'Furigana',vi:'Nghĩa Việt'}
function applyThemeClass(dark:boolean){
  document.documentElement.classList.toggle('dark',dark)
  document.documentElement.classList.toggle('light',!dark)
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
  if(Math.abs(delta)<1)return
  const scroller=findScrollParent(el)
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
    let prevH=window.visualViewport?.height??window.innerHeight
    let raf=0
    const onResize=()=>{
      const nextH=window.visualViewport?.height??window.innerHeight
      const shrunk=nextH<prevH-1
      prevH=nextH
      if(!shrunk)return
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
      try{setOptions(loadOptions())}catch{setOptions(defaults)}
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
      {!loc.pathname.startsWith('/practice/run/')&&<Header/>}
      {error&&<p role="alert" className="warning">Trình duyệt đang chặn lưu hoặc hết dung lượng. Bạn vẫn có thể học tạm nhưng có thể mất điểm dừng hoặc cài đặt khi đóng trang.</p>}
      {warning&&<div role="status" className="warning">{warning} <button type="button" onClick={()=>setWarning('')}>Đóng</button></div>}
      <Navigation/><Routes><Route path="/reader/:source/:page" element={<Reader/>}/><Route path="/mix" element={<MixView/>}/><Route path="/again" element={<NeedsPractice/>}/><Route path="/" element={<Home/>}/><Route path="/library" element={<Library/>}/>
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
