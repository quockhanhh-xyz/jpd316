import { Dialog } from './overlay.tsx'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarPlus } from 'lucide-react'
import { useReview,Notice } from './reviewContext.tsx'
import { labelsSrs } from './reviewCards.ts'
import { useStudy } from './ui.tsx'
type Props={items?:string[],anchor?:string,origins?:Record<string,string|undefined>}
export function Enroll({items,anchor,origins}:Props){
  const {data,result,send,busy,engine,loaded}=useReview()
  const [open,show]=useState(false),[done,finish]=useState(false)
  const [selected,select]=useState<string[]>([])
  const {deck}=useStudy()
  const cards=[...result.values()].filter(t=>!t.hidden&&!t.blocked&&!t.duplicate&&!!t.answer.trim()&&(!items||t.id.startsWith(deck.id+'/')&&(items.includes(t.item.id)||t.family&&t.places.some(p=>p.item&&items.includes(p.item)))))
 const selectable=cards.filter(t=>!!(items&&anchor&&deck.id==='station-demo')||!data.cards.some(c=>c.id===t.id))
  async function submit(){
    const choices=selected.map(id=>({id,anchor:anchor??origins?.[result.get(id)!.item.id]}))
    if(await send({type:'enroll',choices}))finish(true)
  }
 const close=()=>{show(false);finish(false);select([])}
 if(!open&&!selectable.length)return null
 return <>
 <button className="textlink addSrs" disabled={!loaded} onClick={()=>show(true)}><CalendarPlus size={18}/>{items?'Chọn kỹ năng':'Chọn thẻ'}</button>
 {open&&<Dialog title="Chọn thẻ" close={close}>
 {done?<div className="enrollDone" role="status"><p>Đã có lịch</p><Link data-dialog-focus="" className="vPrimary" to="/review">Ôn hôm nay</Link></div>:<>
 <button className="textlink" onClick={()=>select(selected.length?[]:selectable.map(t=>t.id))}>{selected.length?'Bỏ chọn tất cả':'Chọn tất cả'}</button>
 <div className="enrollList">{selectable.map(t=><label key={t.id}>
 <input type="checkbox" checked={selected.includes(t.id)} onChange={e=>select(e.target.checked?[...selected,t.id]:selected.filter(id=>id!==t.id))}/>
 <span>{!items&&t.deckTitle&&<small>{t.deckTitle} · </small>}<b lang="ja">{t.family?t.front:t.item.ja}</b> · {labelsSrs[t.skill]}{t.skill==='gap'&&' · '+t.front}</span>
 </label>)}</div><Notice/>
 <button className="vPrimary" disabled={busy||!engine||!selected.length} onClick={submit}>Lưu lựa chọn ({selected.length})</button>
 </>}
 </Dialog>}</>
}
