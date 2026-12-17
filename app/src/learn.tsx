import {useCallback,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {Enroll} from './enroll.tsx'
import {Link,useLocation,useNavigate} from 'react-router-dom'
import {ArrowLeft,ArrowRight,BookOpen,ChevronLeft,ChevronRight,CornerUpLeft,ExternalLink,Lightbulb,MessagesSquare,Mic,Route,X} from 'lucide-react'
import {matches,parseLink,tabs,url,type Item,type Place} from './model.ts'
import {Example,Headword,labels,OptionSwitch,SearchBox,Segment,summary,useStudy} from './ui.tsx'

function Entry({entry:x,open}:{entry:Item,open:(id:string)=>void}){
  const {deck,options}=useStudy()
  const words=deck.items.filter(t=>t.kind==='word'&&t.kanji.includes(x.id))
  const contexts=deck.lesson.activity.dialogue.filter(s=>s.parts.some(p=>p.item===x.id))
  const related=deck.items.filter(t=> x.kind==='kanji'?words.includes(t):
    (t.kind==='kanji'?x.kind==='word'&&x.kanji.includes(t.id):
      t.kind!==x.kind&&contexts.some(s=>s.parts.some(p=>p.item===t.id))))
  return <div className="entry">
    <h2 className={x.kind}><Headword entry={x}/></h2>
    {options.vi&&<p className="meaning">{x.vi}</p>}
    {x.kind==='word'&&<><p className="pos">{x.pos}</p>
      <h4>Cụm thường dùng</h4><p><span lang="ja">{x.collocation.ja}</span>
        {options.vi&&<> · {x.collocation.vi}</>}</p></>}
    {x.kind==='grammar'&&<><h4>Cách nối</h4><p>{x.form}</p><p>{x.change}</p><h4>Sắc thái</h4><p>{x.nuance}</p></>}
    {x.kind==='kanji'&&<>
      <dl className="facts">{[['Hán Việt',x.han],['Âm On',x.on],['Âm Kun',x.kun],['Bộ thủ',x.radical],['Số nét',x.strokes]].map(([a,b])=>
        <div key={a}><dt>{a}</dt><dd lang={a==='Hán Việt'?'vi':'ja'}>{b}</dd></div>)}</dl>
      <small>Âm đọc thường dùng trong bảng Jōyō.</small><h4>Cấu tạo</h4><p>{x.structure}</p>
      <h4>Từ ghép</h4>{x.compounds.map(c=><div className="compound" key={c.text}>
        <b lang="ja">{c.text}</b> <span lang="ja">{c.read}</span>{options.vi&&<> · {c.meaning}</>}</div>)}</>}
    {related.length>0&&<><h4>{x.kind==='kanji'?'Từ trong tình huống':'Tra cứu liên quan'}</h4>
      <div className="flex flex-wrap gap-2">{related.map(t=><button key={t.id} data-related={t.id} className={'chip '+t.kind} onClick={()=>open(t.id)}><span lang="ja">{t.ja}</span><ChevronRight size={15}/></button>)}</div></>}
    {x.kind!=='kanji'&&<><h4>Ví dụ</h4>{x.examples.map(line=><Example key={line.id} line={line}/>)}</>}
    {x.kind==='grammar'&&<div className="correction"><h4>Lỗi dễ mắc</h4><p><del lang="ja">{x.wrong}</del></p><p lang="ja">{x.right}</p><p>{x.why}</p></div>}
    {x.kind==='kanji'&&<><h4>Nguồn đối chiếu</h4>{deck.sources.filter(s=>x.references.includes(s.id)).map(s=>
      <a href={s.url} key={s.id} className="textlink reference" target="_blank" rel="noreferrer">{s.label} <ExternalLink size={14}/></a>)}</>}
  </div>
}

export function Learn(){
  const {deck,options,positions,saved,remember}=useStudy()
  const {lesson:l,items}=deck
  const {activity:{dialogue},practice}=l
  const loc=useLocation()
  const inspect=loc.state?.returnTo
  const navigate=useNavigate()
  const {place:p,changed}=useMemo(()=>parseLink(deck,loc.pathname),[deck,loc.pathname])
  const [query,setQuery]=useState('')
  const center=useRef<HTMLElement>(null)
  const panel=useRef<HTMLElement>(null)
  const close=useRef<HTMLButtonElement>(null)
  const selected=items.find(x=>x.id===p.item)
  const list=items.filter(x=>x.kind===p.tab&&matches(x,query))
  const previous=useRef(saved)
  useLayoutEffect(()=>{previous.current=saved},[saved])
  const save=useCallback((spot:Place)=>{
    if(changed||inspect)return
    positions.set(loc.key,spot)
    remember(spot)
  },[changed,inspect,loc.key,positions,remember])
  const go=useCallback((update:Partial<Place>,focus='')=>{
    const current=positions.get(loc.key)??p
    const next={...current,...update}
    next.activity=next.step==='read'?l.activity.id:practice.id
    const same=next.tab===current.tab&&next.step===current.step
    const entry=p.tab==='scene'?undefined:(loc.state?.origin??p.item??next.item)
    navigate(url(next),{state:{focus,entry,returnTo:inspect,origin:next.item?entry:undefined,scroll:same?center.current?.scrollTop:0}})
  },[l.activity.id,loc.key,loc.state,navigate,p,positions,practice.id,inspect])
  const dismiss=useCallback(()=>go({item:undefined},'origin'),[go])
  function context(){setQuery('');go({tab:'scene',item:undefined,step:'read'},'origin')}
  function show(id:string){
    if(p.tab==='scene'&&p.step==='read'&&p.anchor){go({item:id});return}
    const found=dialogue.flatMap(s=>s.parts.map(part=>({s,part}))).find(({part})=>{
      const t=items.find(t=>t.id===part.item)
      return t?.id===id||(t?.kind==='word'&&t.kanji.includes(id))
    })
    if(found)go({item:id,sentence:found.s.id,anchor:found.part.occurrence,offset:found.part.offset})
  }
  function scroll(){
    const old=positions.get(loc.key)??p
    const main=center.current
    if(!main||changed)return
    const next={...old,scroll:main.scrollTop,panelScroll:panel.current?.scrollTop??0}
    if(next.scroll===old.scroll&&next.panelScroll===old.panelScroll)return
    if(next.tab==='scene'&&next.step==='read'&&!next.item){
      const top=main.getBoundingClientRect().top
      const lines=[...main.querySelectorAll<HTMLElement>('[data-sentence]')]
      const active=lines.find(el=>el.dataset.sentence===next.sentence)
      if(!active || active.getBoundingClientRect().bottom<top+24 ||
        active.getBoundingClientRect().top>top+main.clientHeight-24){
        next.sentence=lines.find(el=>el.getBoundingClientRect().bottom>top+65)?.dataset.sentence??p.sentence
        next.anchor=undefined;next.offset=0
      }
    }
    save(next)
  }
  useLayoutEffect(()=>{
    const main=center.current!
    const area=panel.current
    const state=loc.state
    const last=previous.current
    const from=positions.get(loc.key)??(last&&(url(last)===url(p)||state?.resume)?last:undefined)
    main.scrollTop=from?.scroll??state?.scroll??0
    if(area)area.scrollTop=from?.panelScroll??0
    const target=main.querySelector<HTMLElement>(p.tab!=='scene'?'[data-entry="'+(state?.entry??p.item)+'"]':
      p.anchor?'[data-occurrence="'+p.anchor+'"]':'[data-sentence="'+p.sentence+'"]')
    if(target){
      const box=target.getBoundingClientRect(), frame=main.getBoundingClientRect()
      if(box.top<frame.top+8 || box.bottom>frame.bottom-8)main.scrollTop+=box.top-frame.top-main.clientHeight/3
    }
    if(p.item)close.current?.focus({preventScroll:true})
    else if(state?.focus==='origin'&&target)target.focus({preventScroll:true})
    else main.focus({preventScroll:true})
    save({...p,scroll:main.scrollTop,panelScroll:area?.scrollTop??0})
  },[p,loc.key,loc.state,positions,save])
  useLayoutEffect(()=>{
    if(!selected)return
    const media=window.matchMedia('(max-width: 980px)')
    const outside=[...document.querySelectorAll<HTMLElement>('.learning .top,.studyBar,.side,.center')]
    const sync=()=>{for(const el of outside)el.inert=media.matches}
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&!e.isComposing&&e.keyCode!==229&&!(e.target instanceof HTMLInputElement)){
        e.preventDefault();dismiss()
      }
    }
    sync()
    media.addEventListener('change',sync)
    window.addEventListener('keydown',key)
    return ()=>{
      for(const el of outside)el.inert=false
      media.removeEventListener('change',sync);window.removeEventListener('keydown',key)
    }
  },[dismiss,selected])
  useLayoutEffect(()=>{
    function align(){
      if(p.tab!=='scene'||p.step!=='read')return
      const spot=positions.get(loc.key)??p
      const root=center.current!
      const node=root.querySelector(spot.anchor?'[data-occurrence="'+spot.anchor+'"]':'[data-sentence="'+spot.sentence+'"]')
      if(!node)return
      const rect=node.getBoundingClientRect(),bounds=root.getBoundingClientRect()
      if(rect.top<bounds.top||rect.bottom>bounds.bottom)root.scrollTop+=rect.top-bounds.top-root.clientHeight/3
    }
    align()
    window.addEventListener('resize',align)
    return ()=>window.removeEventListener('resize',align)
  },[loc.key,p,positions,options.ruby,options.vi])
  const start=()=>{setQuery('');go({tab:'scene',step:'say',item:undefined})}
  const current=items.filter(x=>x.kind===selected?.kind)
  const rank=current.findIndex(x=>x.id===selected?.id)
  const read=p.step==='read'&&p.tab==='scene'
  return <>
    {changed&&<p className="warning" role="alert">Liên kết không hợp lệ. Đang xem vị trí gần nhất. <Link to={url(p)} replace>Dùng vị trí này</Link> · <Link to="/">Về trang chủ</Link></p>}
    <div className="studyBar"><div className="crumb"><Link to="/" aria-label="Về trang chủ"><ChevronLeft size={20}/>Trang chủ</Link><span>/</span><h1>{l.title}</h1></div>
      <div className="controls"><span>Furigana <OptionSwitch name="ruby" label="Furigana"/></span><span>Nghĩa Việt <OptionSwitch name="vi" label="Nghĩa Việt"/></span></div></div>
    {inspect&&<Link className="textlink backReview" to={inspect}><CornerUpLeft size={16}/>{inspect.startsWith('/review')?'Quay lại ôn tập':inspect==='/errors'?'Quay lại sổ lỗi':inspect.startsWith('/results/')?'Quay lại kết quả':'Quay lại phiên luyện'}</Link>}
    <main className="workspace">
      <nav className="side" aria-label="Phần học">
        <h3>Nội dung bài</h3>
        {tabs.map(tab=>{
          const {Icon,jp,vi}=labels[tab]
          return <button key={tab} data-tab={tab} aria-current={p.tab===tab&&p.step==='read'?'page':undefined} onClick={()=>{
            setQuery('');go({tab,item:undefined,step:'read'},tab==='scene'?'origin':'')
          }}><Icon size={20}/><span>{vi}<small lang="ja">{jp}</small></span></button>})}
        <button aria-current={p.step!=='read'?'page':undefined} className="practiceLink" onClick={start}><Mic size={20}/><span>Tự diễn đạt</span></button>
      </nav>
      <section className="center card" aria-label={p.step!=='read'?practice.title:labels[p.tab].vi} onScroll={scroll} tabIndex={-1} ref={center}>
        {read?<><div className="sectionHead"><h2><MessagesSquare/>{l.activity.title}</h2><span>{summary(deck,'scene')}</span></div>
          <div className="mobileMission"><p>{l.role}</p><p>{l.goal}</p></div>
          <Link className="textlink inLesson" to="/practice" state={{from:positions.get(loc.key)??p}}>Luyện cả bài <ArrowRight size={15}/></Link>
          <div className="legend">Chọn phần gạch chân để tra <span>Từ vựng</span> <span>Ngữ pháp</span></div>
          <div className="thread">{dialogue.map((s,i)=><article className={'message '+(p.item&&s.id===p.sentence?'here':'')} key={s.id} data-sentence={s.id} tabIndex={-1}>
            <div className={'avatar '+(i%2?'me':'')}>{s.speaker[0]}</div>
            <div className="bubble"><div className="sender">{s.speaker}{i%2===1&&<span> · Bạn</span>}<small>Tin {i+1}</small></div>
            <p className="ja" lang="ja">{s.parts.map((part,j)=>{
              const item=items.find(x=>x.id===part.item)
              return item?<button className={'mark '+item.kind+(p.item&&p.anchor===part.occurrence?' marked':'')} key={part.occurrence}
                data-occurrence={part.occurrence} aria-label={part.text} onClick={()=>go({sentence:s.id,anchor:part.occurrence,offset:part.offset,item:item.id})}>
                <Segment part={part}/></button>:<Segment part={part} key={j}/>
            })}</p>
            {options.vi&&<p className="translation">{s.vi}</p>}</div>
          </article>)}</div>
          <div className="bottomAction"><button className="primary" onClick={start}>Tự diễn đạt <ArrowRight size={18}/></button></div></>:
          p.tab==='scene'?<div className="practice"><button className="textlink" onClick={context}><ArrowLeft size={18}/>Đọc lại tình huống</button>
            <h2><Mic/>{practice.title}</h2><p>{practice.ask}</p><p className="muted">Hãy thử nói thành tiếng trước khi xem câu mẫu.</p>
            {p.step==='say'?<button className="secondary" onClick={()=>go({step:'hint'})}><Lightbulb size={18}/>Mở gợi ý</button>:
              <div className="callout">{practice.hint}</div>}
            {p.step!=='sample'?<button className="primary" onClick={()=>go({step:'sample'})}>So với câu mẫu <ArrowRight size={18}/></button>:
              <><h3>Câu mẫu</h3><Example line={practice.sample}/><h3>Vì sao nói như vậy?</h3><p>{practice.explain}</p><button className="secondary" onClick={start}>Thử nói lại</button></>}
          </div>:<div className="index">
            <button className="textlink" onClick={context}><ArrowLeft size={17}/>Trở lại tình huống</button>
            <div className="sectionHead"><h2>{labels[p.tab].vi} <span lang="ja">{labels[p.tab].jp}</span></h2><span>{summary(deck,p.tab)}</span></div>
            <SearchBox q={query} set={setQuery}/>
            {!list.length&&<p className="empty" role="status">Không tìm thấy. Thử từ khóa khác hoặc xóa tìm kiếm.</p>}
            {list.map(x=><button key={x.id} data-entry={x.id} className={'result '+(selected===x?'selected':'')} onClick={()=>show(x.id)}>
              <div><Headword entry={x}/>{options.vi&&<p>{x.vi}</p>}</div><ChevronRight size={19}/></button>)}
          </div>}
      </section>
      {selected?<aside className="panel card" aria-label="Tra cứu" key={selected.id}>
        <div className="panelHead"><h3><BookOpen size={18}/>{labels[selected.kind].vi} <span lang="ja">{labels[selected.kind].jp}</span></h3>
          <button className="icon" ref={close} aria-label="Đóng tra cứu" onClick={dismiss}><X size={20}/></button></div>
        <div className="entryActions"><Link className="secondary" to="/practice" state={{from:positions.get(loc.key)??p,single:true}}>Luyện mục này</Link>
          <Link className="textlink" to="/practice" state={{from:positions.get(loc.key)??p}}>Luyện cả bài</Link>
          <Enroll items={[selected.id]} anchor={p.anchor}/></div>
        <section className="details" ref={panel} onScroll={scroll} tabIndex={0} aria-label="Nội dung tra cứu"><Entry entry={selected} open={show}/></section>
        <div className="panelFoot"><button onClick={context} className="textlink"><CornerUpLeft size={17}/>Về tin {dialogue.findIndex(s=>s.id===p.sentence)+1}</button>
          <div className="flex gap-2">{[-1,1].map(d=><button className="icon" key={d} title={d===1?'Mục sau':'Mục trước'} aria-label={d===1?'Mục sau':'Mục trước'} disabled={!current[rank+d]} onClick={()=>show(current[rank+d].id)}>{d===1?<ChevronRight/>:<ChevronLeft/>}</button>)}</div>
        </div>
      </aside>:<aside className="guide card"><h3><Route size={20}/>Nhiệm vụ của bạn</h3><p>{l.role}</p>
        <ol><li>Đọc tin và tìm lý do đổi điểm hẹn.</li><li>Tra cách đề xuất và xác nhận.</li><li>Nói lại giờ hẹn, cửa ga và chỗ đứng.</li><li>So sánh với câu mẫu.</li></ol>
        {p.step==='read'?<button className="secondary" onClick={start}><Mic size={17}/> Tự diễn đạt</button>:<button className="secondary" onClick={context}>Đọc lại tin nhắn</button>}</aside>}
    </main>
  </>
}
