import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {makeBank} from './demo/drills.ts'
import {useBooks} from './bookContext.tsx'
import {templates} from './reviewCards.ts'
import {defaultsSrs,queue,type ReviewData} from './reviewPlan.ts'
import {reviewTransaction,Stale,type Action} from './reviewStore.ts'
import {scheduler,type Engine} from './scheduler.ts'

type Api=ReturnType<typeof templates>&{data:ReviewData,now:number,engine?:Engine,busy:boolean,loaded:boolean,
  send:(a:Action)=>Promise<boolean>,notice:string,refresh:()=>void}
const Store=createContext<Api|null>(null)
export const useReview=()=>useContext(Store)!
const failed='Chưa lưu được lịch ôn. Kiểm tra dung lượng và quyền lưu trên trình duyệt, rồi thử lại.'
export function ReviewProvider({children}:{children:ReactNode}){
  const {demo,models,ensure}=useBooks()
  const [data,set]=useState<ReviewData>({cards:[],events:[],sessions:[],settings:defaultsSrs})
  const mapping=useMemo(()=>{
    const m=templates(demo,makeBank(demo))
    for(const book of models)for(const [k,t] of book.cards){
      if(!t.family){m.result.set(k,t);continue}
      const siblings=[...book.cards.values()].filter(c=>c.family===t.family)
      const existing=siblings.filter(c=>data.cards.some(x=>x.id===c.id))
      const selected=existing.find(c=>c.id===book.book.preferred?.[t.family!])
      const first=selected??existing[0]??siblings.find(c=>!c.blocked&&c.question===t.family)??siblings.find(c=>!c.blocked)??siblings[0]
      const duplicate=existing.length>1&&selected?.id!==k
      m.result.set(k,{...t,hidden:k!==first.id,duplicate,blocked:t.blocked||duplicate})
    }
    return m
  },[demo,models,data.cards])
  const [loaded,ready]=useState(false),[busy,write]=useState(false)
  const [notice,tell]=useState(''),[engine,init]=useState<Engine>()
  const [now,tick]=useState(Date.now)
  const channel=useRef<BroadcastChannel|null>(null),lock=useRef(false),serial=useRef(0)
  const refresh=useCallback(async(other=false)=>{
    const step=++serial.current
    tick(Date.now())
    try{
      const latest=await reviewTransaction()
      if(step===serial.current){
        set(latest)
        if(other)tell('Lịch ôn đã thay đổi ở tab khác. Đã cập nhật hàng chờ.')
      }
    }catch{tell(failed)}finally{ready(true)}
  },[])
  useEffect(()=>{
    let active=true
    scheduler(data.settings.retention).then(s=>{if(active)init(s)}).catch(()=>tell('Không mở được FSRS. Hãy tải lại trang.'))
    return ()=>{active=false}
  },[data.settings.retention])
  useEffect(()=>{
    const wake=()=>void refresh()
    const bc='BroadcastChannel' in window?new BroadcastChannel('jpd316-review'):null
    channel.current=bc
    if(bc)bc.onmessage=()=>void refresh(true)
    wake()
    window.addEventListener('focus',wake)
    window.addEventListener('pageshow',wake)
    document.addEventListener('visibilitychange',wake)
    return ()=>{
      window.removeEventListener('focus',wake)
      window.removeEventListener('pageshow',wake)
      document.removeEventListener('visibilitychange',wake)
      bc?.close()
    }
  },[refresh])
  useEffect(()=>{
    const q=queue(data,mapping.result,now)
    const delay=Math.max(1,Math.min(q.wake-now,q.midnight-now))
    const timer=setTimeout(()=>tick(Date.now()),delay)
    const pulse=setInterval(()=>{const t=Date.now();if(t>=Math.min(q.wake,q.midnight)||t<now||Math.abs(t-now)>60000)tick(t)},1000)
    return ()=>{clearTimeout(timer);clearInterval(pulse)}
  },[data,mapping,now])
  const active=engine?.config.desiredRetention[1]===data.settings.retention?engine:undefined
  async function send(action:Action){
    if(lock.current||!active||!loaded)return false
    lock.current=true
    write(true)
    try{
      const actual=await ensure(action.type==='enroll'?action.choices.map(c=>c.id.split('/')[0]):[])
      const latest=await reviewTransaction({action,templates:mapping.result,prefs:data.settings,engine:active,now:Date.now,
        stamps:actual.map(b=>b.stamp),cached:data.events})
      serial.current++
      set(latest)
      tick(Date.now())
      if(action.type!=='sync')tell('')
      channel.current?.postMessage('changed')
      return true
    }catch(e){
      if(e instanceof Stale)await refresh()
      tell(e instanceof Stale?e.message:failed)
      return false
    }finally{lock.current=false;write(false)}
  }
  return <Store.Provider value={{...mapping,data,now,engine:active,loaded,busy,notice,send,refresh:()=>void refresh()}}>
    {busy&&<span className="saving" role="status">Đang lưu lịch…</span>}{children}
  </Store.Provider>
}
export function Notice(){
  const {notice}=useReview()
  return notice?<div role="alert" className="reviewNotice">{notice}</div>:null
}
