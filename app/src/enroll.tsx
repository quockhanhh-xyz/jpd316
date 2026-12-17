import {useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {CalendarPlus,CheckCircle2,X} from 'lucide-react'
import {useReview,Notice} from './reviewContext.tsx'
import {labelsSrs} from './reviewCards.ts'
import {quarantine} from './reviewPlan.ts'
import {useStudy} from './ui.tsx'
import {useBooks} from './bookContext.tsx'

type Props={items?:string[],anchor?:string,origins?:Record<string,string|undefined>}
export function Enroll({items,anchor,origins}:Props){
  const {data,result,excluded,send,busy,engine,loaded}=useReview()
  const dialog=useRef<HTMLDialogElement>(null)
  const [open,show]=useState(false),[done,finish]=useState(false)
  const [selected,select]=useState<string[]>([])
  const {deck}=useStudy(),{demo}=useBooks()
  const cards=[...result.values()].filter(t=>!t.hidden&&(!items||t.id.startsWith(deck.id+'/')&&(items.includes(t.item.id)||t.family&&t.places.some(p=>p.item&&items.includes(p.item)))))
  const rejected=excluded.filter(x=>!items||deck.id===demo.id&&items.includes(x.q.itemId))
  const status=(id:string)=>{
    if(result.get(id)?.blocked)return 'Cần kiểm tra'
    const c=data.cards.find(x=>x.id===id)
    return !c?'Mới':quarantine(c,result)?'Cần kiểm tra':c.paused?'Tạm dừng':'Đã có'
  }
  const count=(s:string)=>selected.filter(id=>status(id)===s).length
  async function submit(){
    const choices=selected.map(id=>({id,anchor:anchor??origins?.[result.get(id)!.item.id]}))
    if(await send({type:'enroll',choices}))finish(true)
  }
  return <>
    <button className="textlink addSrs" disabled={!loaded} onClick={()=>{
      select([]);finish(false);show(true);dialog.current?.showModal()
    }}><CalendarPlus size={17}/>Đưa vào lịch ôn</button>
    <dialog className="enrollBox" aria-label="Đưa vào lịch ôn" ref={dialog} onClose={()=>show(false)}>
      {open&&<><div className="titleLine"><h2>{done?'Đã lưu lựa chọn':'Đưa vào lịch ôn'}</h2>
        <button className="icon" aria-label="Đóng lựa chọn" onClick={()=>dialog.current?.close()}><X size={19}/></button></div>
        <Notice/>
        {done?<div className="enrollDone"><CheckCircle2/><p>{selected.length} thẻ đã chọn. Thẻ có sẵn giữ lịch và trạng thái tạm dừng.</p>
          <Link to="/review" className="primary">Ôn hôm nay</Link></div>:<>
          <p>Mỗi kỹ năng có lịch riêng. Chọn những gì bạn muốn tự nhớ.</p>
          {cards.length>0&&<button className="textlink" onClick={()=>select(selected.length?[]:cards.filter(t=>status(t.id)!=='Cần kiểm tra').map(t=>t.id))}>{selected.length?'Bỏ chọn tất cả':'Chọn tất cả'}</button>}
          <div className="enrollList">{cards.map(t=><label key={t.id}>
            <input type="checkbox" checked={selected.includes(t.id)} disabled={status(t.id)==='Cần kiểm tra'}
              onChange={e=>select(e.target.checked?[...selected,t.id]:selected.filter(id=>id!==t.id))}/>
            <span>{!items&&t.deckTitle&&<small>{t.deckTitle} · </small>}<b lang="ja">{t.family?t.front:t.item.ja}</b> · {labelsSrs[t.skill]}{t.skill==='gap'&&' · '+t.front}</span><small>{status(t.id)}</small>
          </label>)}</div>
          {!!rejected.length&&<p>{rejected.length} câu chưa đủ điều kiện. {[...new Set(rejected.map(x=>x.reason))].join(' ')}</p>}
          <div className="enrollTotal" role="status">Đã chọn {selected.length} · Mới {count('Mới')} · Đã có {count('Đã có')} · Tạm dừng {count('Tạm dừng')} · Chưa đủ điều kiện {rejected.length+cards.filter(t=>status(t.id)==='Cần kiểm tra').length}</div>
          <p>Thêm lại giữ nguyên hạn và lịch sử. Thẻ tạm dừng chỉ bật lại trong Quản lý thẻ. {cards.some(t=>t.blocked)&&'Mở chi tiết bài để xác nhận mục tiêu đang chờ.'}</p>
          <button className="primary" disabled={busy||!engine||!selected.length} onClick={submit}>Lưu lựa chọn ({selected.length})</button>
        </>}</>}
    </dialog>
  </>
}
