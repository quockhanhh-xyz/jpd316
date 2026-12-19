import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {Link,useLocation} from 'react-router-dom'
import {availability,usable,needsCourse,type Access} from './availability.ts'
import {type Book,studyModel,type StudyModel} from './pack.ts'
import {available,signal,online,type Collection} from './included.ts'
import {cardGuard,importBooks,type BookChange,saveDraft,type Draft,markReading,mutateBook,shelf,type Journey,type Reading} from './books.ts'
import {useStudy} from './ui.tsx'
import type {Deck,Place} from './model.ts'

type Api={access:Access,retry:()=>void,library?:Collection,stored:Book[],ensure:(ids:string[])=>Promise<Book[]>,install:(rows:BookChange[],snapshot:Book[])=>Promise<void>,demo:Deck,models:StudyModel[],reading:Reading[],ready:boolean,error:string,
  draft:(book:Book,d:Draft)=>void,save:(next:Book,old?:Book,guard?:string)=>Promise<boolean>,mark:(book:Book,p:Place,answer?:boolean|'spoken'|'written',journey?:Journey|null)=>Promise<boolean>}
const Books=createContext<Api|null>(null)
export const BooksContext=Books
export const useBooks=()=>useContext(Books)!
export function BooksProvider({children}:{children:ReactNode}){
  const {deck}=useStudy()
  const [stored,set]=useState<Book[]>([]),[reading,track]=useState<Reading[]>([])
  const [bundle,supply]=useState<Awaited<ReturnType<typeof available>>>()
  const {pathname}=useLocation()
  const retryButton=useRef<HTMLButtonElement>(null)
  const [failure,setFailure]=useState<'read-error'|'write-error'>()
  const [checking,check]=useState(false)
  const access=availability(!!bundle,stored.length,bundle?.issues.length??0,failure)
  const books=useMemo(()=>usable(access,stored,bundle?.extra??[]),[access,stored,bundle])
  const models=useMemo(()=>books.map(b=>studyModel(b)).sort((a,b)=>a.book.pack.lesson.localeCompare(b.book.pack.lesson,'en',{numeric:true})),[books])
  const [count,report]=useState({done:0,total:0})
  const [ready,init]=useState(false),[error,warn]=useState('')
  const channel=useRef<BroadcastChannel|null>(null)
  const epoch=useRef(0),busy=useRef(false)
  const reload=useCallback(async(retry=false,external=false)=>{
    if(busy.current&&!external)return
    const token=++epoch.current
    busy.current=true
    check(true)
    try{
      const s=await shelf()
      if(token!==epoch.current)return
      // Read the current heads before requesting missing packs. Don't replace a
      // mounted editor's reading record with a snapshot from before a slow fetch.
      const provided=await available(s.books,online?(done,total)=>{
        if(token===epoch.current)report({done,total})
      }:undefined,retry)
      if(token!==epoch.current)return
      set(s.books)
      track(rows=>s.reading.map(row=>rows.find(r=>r.id===row.id&&r.at>row.at)??row)
        .concat(rows.filter(r=>!s.reading.some(other=>other.id===r.id))))
      supply(provided)
      setFailure(undefined)
    }catch{
      if(token===epoch.current)setFailure('read-error')
    }finally{
      if(token===epoch.current){busy.current=false;check(false);init(true)}
    }
  },[])
  function supersede(){
    ++epoch.current
    busy.current=false
    check(false)
  }
  const pending=useRef<Promise<Book[]>|undefined>(undefined)
  const ensure=useCallback(async(ids:string[])=>{
    const missing=books.filter(b=>!stored.some(x=>x.id===b.id))
    if(!missing.some(b=>ids.includes(b.id)))return stored
    if(access!=='ready'||bundle?.issues.length)throw Error('Chưa tải đủ học liệu.')
    if(pending.current)return pending.current
    const prepare=async()=>{
      try{
        await importBooks(missing.map(next=>({next,guard:cardGuard([],next.id)})),stored)
        supersede()
        channel.current?.postMessage('included')
        set(books)
        return books
      }catch(e){
        // Another tab can finish the same atomic import first.
        const s=await shelf()
        if(s.books.length!==books.length||!books.every(b=>s.books.some(x=>x.id===b.id&&x.stamp===b.stamp&&x.rev===b.rev&&x.hash===b.hash)))throw e
        set(s.books)
        return s.books
      }
    }
    const stamp=epoch.current
    pending.current=prepare().catch(e=>{
      if(stamp===epoch.current)setFailure('write-error')
      throw e
    }).finally(()=>{pending.current=undefined})
    return pending.current
  },[books,stored,bundle,access])
  useEffect(()=>{
    void reload()
    const bc='BroadcastChannel' in window?new BroadcastChannel('jpd316-books'):null
    channel.current=bc
    if(bc)bc.onmessage=e=>{
      if(e.data!=='included')warn('Học liệu đã thay đổi ở tab khác. Kiểm tra bản mới trước khi tiếp tục.')
      void reload(false,true)
    }
    return ()=>{supersede();bc?.close()}
  },[reload])
  const mark=useCallback((b:Book,p:Place,answer:boolean|'spoken'|'written'=false,journey?:Journey|null)=>{
    return markReading(b,p,answer,journey).then(row=>{
      track(list=>[row,...list.filter(x=>x.id!==row.id)])
      return true
    }).catch(e=>{warn(e.message);return false})
  },[])
  const draft=useCallback((book:Book,d:Draft)=>{
    saveDraft(book,d).then(row=>track(list=>[row,...list.filter(x=>x.id!==row.id)])).catch(e=>warn(e.message))
  },[])
  async function install(rows:BookChange[],snapshot:Book[]){
    await importBooks(rows,snapshot)
    supersede()
    set([...snapshot.filter(b=>!rows.some(r=>r.next.id===b.id)),...rows.map(r=>r.next)])
    warn('');channel.current?.postMessage('changed')
  }
  async function save(next:Book,old?:Book,guard?:string){
    try{
      await mutateBook(next,old,guard)
      supersede()
      set(list=>[next,...list.filter(x=>x.id!==next.id)])
      warn('');channel.current?.postMessage('changed')
      return true
    }catch(e){warn(e instanceof Error?e.message:'Không ghi được gói.');return false}
  }
  const blocked=!!signal&&needsCourse(access,pathname,books)
  useEffect(()=>{
    if(blocked&&ready&&document.activeElement===document.body)retryButton.current?.focus()
  },[blocked,ready,pathname])
  if(!ready&&online)return <main className="page compact" role="status">
    <h1>JPD316 · Tiếng Nhật trung cấp</h1>
    {count.total>0?<><p>Đang kiểm tra học liệu · {count.done}/{count.total} bài</p>
      <progress value={count.done} max={count.total} aria-label="Số bài đã kiểm tra"/></>:<p>Đang mở thư viện…</p>}
    <p className="muted">Tiến độ được lưu trong trình duyệt trên thiết bị này.</p>
  </main>
  if(!ready)return <main className="page" role="status">{signal?'Đang kiểm tra bộ học và mở thư viện cá nhân…':'Đang mở thư viện…'}</main>
  const message=failure==='read-error'?'Không đọc được kho học liệu. Kiểm tra quyền lưu của trình duyệt.':
    failure==='write-error'?'Không lưu được bộ học liệu. Kiểm tra quyền lưu và dung lượng trống.':
    'Chưa tải đủ học liệu. '+(bundle?.issues[0]??'')
  return <Books.Provider value={{access,retry:()=>void reload(true),ensure,stored,library:bundle?.library,install,demo:deck,models,reading,ready,error,mark,save,draft}}>
    {signal&&access!=='ready'&&<section className="page compact courseNotice" aria-label="Tình trạng học liệu">
      <p role="alert">{message}{!!stored.length&&' Bạn có thể mở các bài đã lưu.'}</p>
      <div className="srsActions">
        <button ref={retryButton} className="primary" type="button" aria-disabled={checking} onClick={()=>void reload(true)}>{checking?'Đang kiểm tra…':'Thử lại'}</button>
        {blocked&&<>
          {pathname!=='/'&&<Link className="textlink" to="/">Về trang chủ</Link>}
          <Link className="textlink" to="/import">Nhập học liệu</Link>
          <Link className="textlink" to="/review/backup">Sao lưu và phục hồi</Link>
        </>}
      </div>
    </section>}
    {error&&<p className="warning" role="alert">{error} <button onClick={()=>warn('')}>Đóng</button></p>}{!blocked&&children}
  </Books.Provider>
}
export const revise=(b:Book,patch:Partial<Book>,update=false):Book=>({...b,...patch,stamp:crypto.randomUUID(),rev:b.rev+1,at:Date.now(),previous:update?b.stamp:b.previous})
