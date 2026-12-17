import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {type Book,studyModel,type StudyModel} from './pack.ts'
import {available,signal,online,type Collection} from './included.ts'
import {cardGuard,importBooks,type BookChange,saveDraft,type Draft,markReading,mutateBook,shelf,type Journey,type Reading} from './books.ts'
import {useStudy} from './ui.tsx'
import type {Deck,Place} from './model.ts'

type Api={library?:Collection,stored:Book[],ensure:(ids:string[])=>Promise<Book[]>,install:(rows:BookChange[],snapshot:Book[])=>Promise<void>,demo:Deck,models:StudyModel[],reading:Reading[],ready:boolean,error:string,
  draft:(book:Book,d:Draft)=>void,save:(next:Book,old?:Book,guard?:string)=>Promise<boolean>,mark:(book:Book,p:Place,answer?:boolean|'spoken'|'written',journey?:Journey|null)=>void}
const Books=createContext<Api|null>(null)
export const useBooks=()=>useContext(Books)!
export function BooksProvider({children}:{children:ReactNode}){
  const {deck}=useStudy()
  const [stored,set]=useState<Book[]>([]),[reading,track]=useState<Reading[]>([])
  const [bundle,supply]=useState<Awaited<ReturnType<typeof available>>>()
  const books=useMemo(()=>[...stored,...bundle?.extra.filter(b=>!stored.some(x=>x.id===b.id))??[]],[stored,bundle])
  const models=useMemo(()=>books.map(studyModel).sort((a,b)=>a.book.pack.lesson.localeCompare(b.book.pack.lesson,'en',{numeric:true})),[books])
  const [count,report]=useState({done:0,total:0})
  const [ready,init]=useState(false),[error,warn]=useState('')
  const channel=useRef<BroadcastChannel|null>(null)
  const reload=useCallback(async()=>{
    const s=await shelf().catch(()=>{warn('Không mở được kho học liệu. Kiểm tra quyền lưu rồi tải lại.');return {books:[],reading:[]}})
    const provided=await available(s.books,online?(done,total)=>report({done,total}):undefined)
    set(s.books);track(s.reading);supply(provided);init(true)
  },[])
  const bundleRef=useRef<Book[]>([])
  useEffect(()=>{bundleRef.current=bundle?.extra??[]},[bundle])
  const pending=useRef<Promise<Book[]>|undefined>(undefined)
  const ensure=useCallback(async(ids:string[])=>{
    const missing=books.filter(b=>!stored.some(x=>x.id===b.id))
    if(!missing.some(b=>ids.includes(b.id)))return stored
    if(bundle?.issues.length)throw Error('Bộ kèm chưa đủ để lưu. Kiểm tra kết nối rồi thử lại.')
    if(pending.current)return pending.current
    const prepare=async()=>{
      try{
        await importBooks(missing.map(next=>({next,guard:cardGuard([],next.id)})),stored)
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
    pending.current=prepare().finally(()=>{pending.current=undefined})
    return pending.current
  },[books,stored,bundle])
  useEffect(()=>{
    void reload()
    const bc='BroadcastChannel' in window?new BroadcastChannel('jpd316-books'):null
    channel.current=bc
    if(bc)bc.onmessage=e=>{
      if(e.data==='included'){
        void shelf().then(s=>{
          set(list=>[...list,...s.books.filter(b=>!list.some(x=>x.id===b.id)&&bundleRef.current.some(x=>x.stamp===b.stamp))])
          track(rows=>[...rows,...s.reading.filter(r=>!rows.some(x=>x.id===r.id))])
        }).catch(()=>warn('Hãy tải lại để kiểm tra các bài vừa lưu.'))
        return
      }
      warn('Học liệu đã thay đổi ở tab khác. Kiểm tra bản mới trước khi tiếp tục.');void reload()}
    return ()=>bc?.close()
  },[reload])
  const mark=useCallback((b:Book,p:Place,answer:boolean|'spoken'|'written'=false,journey?:Journey|null)=>{
    markReading(b,p,answer,journey).then(row=>track(list=>[row,...list.filter(x=>x.id!==row.id)])).catch(e=>warn(e.message))
  },[])
  const draft=useCallback((book:Book,d:Draft)=>{
    saveDraft(book,d).then(row=>track(list=>[row,...list.filter(x=>x.id!==row.id)])).catch(e=>warn(e.message))
  },[])
  async function install(rows:BookChange[],snapshot:Book[]){
    await importBooks(rows,snapshot)
    set([...snapshot.filter(b=>!rows.some(r=>r.next.id===b.id)),...rows.map(r=>r.next)])
    warn('');channel.current?.postMessage('changed')
  }
  async function save(next:Book,old?:Book,guard?:string){
    try{
      await mutateBook(next,old,guard)
      set(list=>[next,...list.filter(x=>x.id!==next.id)])
      warn('');channel.current?.postMessage('changed')
      return true
    }catch(e){warn(e instanceof Error?e.message:'Không ghi được gói.');return false}
  }
  if(!ready&&online)return <main className="page compact" role="status">
    <h1>JPD316 · Tiếng Nhật trung cấp</h1>
    {count.total>0?<><p>Đang kiểm tra học liệu · {count.done}/{count.total} bài</p>
      <progress value={count.done} max={count.total} aria-label="Số bài đã kiểm tra"/></>:<p>Đang mở thư viện…</p>}
    <p className="muted">Tiến độ được lưu trong trình duyệt trên thiết bị này.</p>
  </main>
  if(!ready)return <main className="page" role="status">{signal?'Đang kiểm tra bộ học và mở thư viện cá nhân…':'Đang mở thư viện…'}</main>
  return <Books.Provider value={{ensure,stored,library:bundle?.library,install,demo:deck,models,reading,ready,error,mark,save,draft}}>
    {!!bundle?.issues.length&&<div className="warning" role="alert">{bundle.issues.join(' ')} Bạn vẫn có thể học bài đã lưu. <button onClick={()=>location.reload()}>Thử lại</button></div>}
    {error&&<p className="warning" role="alert">{error} <button onClick={()=>warn('')}>Đóng</button></p>}{children}
  </Books.Provider>
}
export const revise=(b:Book,patch:Partial<Book>,update=false):Book=>({...b,...patch,stamp:crypto.randomUUID(),rev:b.rev+1,at:Date.now(),previous:update?b.stamp:b.previous})
