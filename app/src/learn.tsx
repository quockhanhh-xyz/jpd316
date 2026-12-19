import { StarButton,categories,groups,SearchField } from './quick.tsx'
import { useLayoutEffect,useMemo,useState } from 'react'
import { Enroll } from './enroll.tsx'
import { Link,useLocation,useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { matches,parseLink,url,type Item,type Place } from './model.ts'
import { Example,Headword,useStudy } from './ui.tsx'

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
    {related.length>0&&<><h4>Tra cứu liên quan</h4>
      <div className="flex flex-wrap gap-2">{related.map(t=><button key={t.id} data-related={t.id} className={'chip '+t.kind} onClick={()=>open(t.id)}><span lang="ja">{t.ja}</span><ChevronRight size={15}/></button>)}</div></>}
    {x.kind!=='kanji'&&<><h4>Ví dụ</h4>{x.examples.map(line=><Example key={line.id} line={line}/>)}</>}
    {x.kind==='grammar'&&<div className="correction"><h4>Lỗi dễ mắc</h4><p><del lang="ja">{x.wrong}</del></p><p lang="ja">{x.right}</p><p>{x.why}</p></div>}
  </div>
}
export function Learn(){
 const {deck,options,remember}=useStudy(),loc=useLocation(),navigate=useNavigate()
 const [query,set]=useState('')
 const p=useMemo(()=>{
  const {place}=parseLink(deck,loc.pathname)
  const x=deck.items.find(x=>x.id===place.item)
  return {...place,step:'read' as const,activity:deck.lesson.activity.id,tab:x?.kind??(place.tab==='scene'?'word':place.tab)}
 },[deck,loc.pathname])
 const selected=deck.items.find(x=>x.id===p.item)
 const back=loc.state?.returnTo
 const link=(tab:Place['tab'],item?:string)=>{
  const line=deck.lesson.activity.dialogue.find(s=>s.parts.some(t=>t.item===item))
  const part=line?.parts.find(t=>t.item===item)
  return url({...p,tab,item,sentence:line?.id??p.sentence,anchor:part?.occurrence})
 }
 const open=(id:string)=>navigate(link(deck.items.find(x=>x.id===id)!.kind,id),{state:loc.state,replace:!!selected})
 useLayoutEffect(()=>{
  if(loc.pathname!==url(p))navigate(url(p),{replace:true,state:loc.state})
  else if(!back)remember(p)
 },[loc,p,navigate,back,remember])
 return <main className="vPage vStudy"><div className="vSpace vHeading"><h1>{deck.lesson.title}</h1><Link className="vBare" to="/practice">Luyện tập</Link></div>
 <div className="vToolbar vTabs">{categories.map(t=><Link key={t} className="vTab" aria-current={p.tab===t?'page':undefined} to={link(t)} onClick={()=>set('')}>{groups[t]}</Link>)}</div>
 <div className={'vSplit'+(selected?' hasDetail':'')}><section className="vPanel vIndex">
 <SearchField value={query} onChange={set}/><div className="vItems wordList">
 {deck.items.filter(x=>x.kind===p.tab&&matches(x,query)).map(x=><div key={x.id} className="vRow">
 <Link className="vTerm" data-entry={x.id} aria-current={selected===x?'true':undefined} to={link(x.kind,x.id)} replace={!!selected}><b lang="ja">{x.ja}</b>{options.vi&&<span>{x.vi}</span>}</Link>
 <StarButton id={x.id} name={x.ja}/></div>)}</div></section>
 <section className="vPanel vDetail">{selected?<><div className="vSpace"><Link className="vBare" to={back??link(p.tab)} replace>{back?'Quay lại':'Danh sách'}</Link>
 <StarButton id={selected.id} name={selected.ja}/></div>
 <div key={selected.id} className="vDetailBody"><Entry entry={selected} open={open}/></div>
 <div className="entryActions"><Link className="vBare" to="/practice" state={{from:p,single:true}}>Luyện mục này</Link><Enroll items={[selected.id]} anchor={p.anchor}/></div></>:<p className="vEmpty">Chọn một mục để xem chi tiết.</p>}</section></div></main>
}
