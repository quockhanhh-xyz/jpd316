import {useRef,useState} from 'react'
import {Link,useNavigate} from 'react-router-dom'
import {CalendarPlus,CheckCircle2,X} from 'lucide-react'
import {useReview,Notice} from './reviewContext.tsx'
import {labelsSrs} from './reviewCards.ts'
import {quarantine} from './reviewPlan.ts'
import {useStudy} from './ui.tsx'
import {useBooks} from './bookContext.tsx'
import {url} from './model.ts'

const statusLabels:Record<string,string>={'Cần kiểm tra':'Chưa xác nhận','Mới':'Mới','Tạm dừng':'Tạm dừng','Đã có':'Đã có'}

type Props={items?:string[],anchor?:string,origins?:Record<string,string|undefined>}
export function Enroll({items,anchor,origins}:Props){
  const {data,result,excluded,send,busy,engine,loaded}=useReview()
  const dialog=useRef<HTMLDialogElement>(null)
  const [open,show]=useState(false),[done,finish]=useState(false)
  const [selected,select]=useState<string[]>([])
  const {deck}=useStudy(),{demo}=useBooks()
  const navigate=useNavigate()
  const cards=[...result.values()].filter(t=>!t.hidden&&(!items||t.id.startsWith(deck.id+'/')&&(items.includes(t.item.id)||t.family&&t.places.some(p=>p.item&&items.includes(p.item)))))
  const rejected=excluded.filter(x=>!items||deck.id===demo.id&&items.includes(x.q.itemId))
  const status=(id:string)=>{
    if(result.get(id)?.blocked)return 'Cần kiểm tra'
    const c=data.cards.find(x=>x.id===id)
    return !c?'Mới':quarantine(c,result)?'Cần kiểm tra':c.paused?'Tạm dừng':'Đã có'
  }
  const locked=cards.filter(t=>status(t.id)==='Cần kiểm tra')
  const selectable=cards.filter(t=>status(t.id)!=='Cần kiểm tra')
  const count=(s:string)=>selected.filter(id=>status(id)===s).length
  async function submit(){
    const choices=selected.map(id=>({id,anchor:anchor??origins?.[result.get(id)!.item.id]}))
    if(await send({type:'enroll',choices}))finish(true)
  }
  function openVerify(){
    dialog.current?.close()
    const verify=document.querySelector<HTMLDetailsElement>('[data-item] details.verify')??document.querySelector<HTMLDetailsElement>('details.verify')
    if(verify){
      verify.open=true
      requestAnimationFrame(()=>{
        verify.scrollIntoView({block:'center'})
        verify.querySelector<HTMLElement>('summary')?.focus({preventScroll:true})
      })
      return
    }
    const target=locked[0]?.places[0]
    navigate(target?url(target):'/library',{state:{openVerify:true}})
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
          <div className="srsActions"><Link to="/review" className="primary">Ôn hôm nay</Link>
          <button type="button" className="secondary" onClick={()=>dialog.current?.close()}>Về lại trang</button></div></div>:<>
          <p>Mỗi dạng thẻ có lịch riêng. Chọn những gì bạn muốn tự nhớ.</p>
          {locked.length>0&&<div className="enrollLocked" role="note">
            <span><strong>{locked.length} thẻ chưa tick được vì chưa xác nhận</strong></span>
            <button type="button" className="secondary" onClick={openVerify}>Mở phần kiểm tra</button>
          </div>}
          {cards.length>0&&<div className="enrollBar">
            <button className="textlink" disabled={!selectable.length} onClick={()=>select(selected.length?[]:selectable.map(t=>t.id))}>{selected.length?'Bỏ chọn tất cả':'Chọn tất cả'}</button>
            {!selectable.length?<small className="enrollNote">Chưa có thẻ nào đã xác nhận để chọn.</small>:
              locked.length>0&&<small className="enrollNote">Bỏ qua {locked.length} thẻ chưa xác nhận</small>}
          </div>}
          <div className="enrollList">{cards.map(t=>{
            const st=status(t.id),isLocked=st==='Cần kiểm tra'
            return <label key={t.id} className={isLocked?'locked':undefined}>
              <input type="checkbox" checked={selected.includes(t.id)} disabled={isLocked}
                onChange={e=>select(e.target.checked?[...selected,t.id]:selected.filter(id=>id!==t.id))}/>
              <span>{!items&&t.deckTitle&&<small>{t.deckTitle} · </small>}<b lang="ja">{t.family?t.front:t.item.ja}</b> · {labelsSrs[t.skill]}{t.skill==='gap'&&' · '+t.front}</span><small>{statusLabels[st]??st}</small>
            </label>
          })}</div>
          {!!rejected.length&&<p>{rejected.length} câu chưa đủ điều kiện. {[...new Set(rejected.map(x=>x.reason))].join(' ')}</p>}
          <div className="enrollTotal" role="status">Đã chọn {selected.length} · Mới {count('Mới')} · Đã có {count('Đã có')} · Tạm dừng {count('Tạm dừng')} · Chưa xác nhận {locked.length}{rejected.length>0?' · Chưa đủ điều kiện '+rejected.length:''}</div>
          <p>Thêm lại giữ nguyên hạn và lịch sử. Thẻ tạm dừng chỉ bật lại trong Quản lý thẻ.</p>
          <button className="primary" disabled={busy||!engine||!selected.length} onClick={submit}>Lưu lựa chọn ({selected.length})</button>
        </>}</>}
    </dialog>
  </>
}
