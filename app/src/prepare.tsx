import {useEffect,type ReactNode} from 'react'
import {useBooks} from './bookContext.tsx'

export function Prepare({id,children}:{id:string,children:ReactNode}){
  const {models,stored,ensure}=useBooks()
  const required=models.some(m=>m.deck.id===id)&&!stored.some(b=>b.id===id)
  useEffect(()=>{
    if(required)void ensure([id]).catch(()=>{/* the provider owns the recoverable write error */})
  },[required,id,ensure])
  if(!required)return children
  return <main className="page compact"><p role="status">Đang chuẩn bị bài để lưu tiến độ…</p></main>
}
