import {useEffect,useState,type ReactNode} from 'react'
import {Link} from 'react-router-dom'
import {useBooks} from './bookContext.tsx'
import {problem} from './included.ts'

export function Prepare({id,children}:{id:string,children:ReactNode}){
  const {models,stored,ensure}=useBooks()
  const [failure,fail]=useState('')
  const required=models.some(m=>m.deck.id===id)&&!stored.some(b=>b.id===id)
  useEffect(()=>{
    if(required)void ensure([id]).catch(e=>fail(problem(e)))
  },[required,id,ensure])
  if(!required)return children
  return <main className="page compact">{failure?<div role="alert">{failure}
    <div className="srsActions"><button className="primary" onClick={()=>location.reload()}>Thử lại</button><Link to="/">Về kệ sách</Link></div>
  </div>:<p role="status">Đang chuẩn bị bài để lưu tiến độ…</p>}</main>
}
