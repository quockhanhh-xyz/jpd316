import {useEffect,useState} from 'react'
import {keep,recall} from './navigation.tsx'
import {useStudy} from './ui.tsx'
import {useBooks,revise} from './bookContext.tsx'
import {cardGuard} from './books.ts'
import {useReview} from './reviewContext.tsx'
import {fields,valueOf,safe,patched,consent,personalSource,validatePack,type Field,type Book,type Unit,type Patch} from './pack.ts'
const names={vi:'Nghĩa Việt',kana:'Cách đọc',detail:'Diễn giải',note:'Ghi chú',example:'Ví dụ đầu',translation:'Dịch ví dụ đầu'}
export function Personal({id}:{id:string}){
  const {deck}=useStudy(),{models}=useBooks()
  const b=models.find(m=>m.deck.id===deck.id)?.book
  const x=b&&[...b.pack.items,...b.personal].find(x=>x.id===id)
  const [editing,set]=useState<Book>()
  const [message,tell]=useState('')
  const suspended=b&&recall<Patch[]>('edit:'+b.stamp+'/'+id)
  if(!b||!x)return null
  return <section className="privateEdit">
    {patched(x,b.edits).note&&<p className="myNote">{patched(x,b.edits).note}</p>}
    {message&&<p role="status">{message}</p>}
    {!editing&&suspended&&<p role="status">Bạn có bản nháp chưa lưu trong tab này. Mở chỉnh sửa để tiếp tục.</p>}
    {editing?<Editor b={editing} id={id} close={ok=>{tell(ok?'Đã lưu bản cá nhân.':'');set(undefined)}}/>:<button className="textlink" onClick={()=>{tell('');set(b)}}>Ghi chú và chỉnh sửa</button>}
  </section>
}
function Editor({b,id,close}:{b:Book,id:string,close:(ok?:boolean)=>void}){
  const {save}=useBooks(),{data}=useReview()
  const x=[...b.pack.items,...b.personal].find(x=>x.id===id)!
  const [guard]=useState(()=>cardGuard(data.cards,b.id))
  const key='edit:'+b.stamp+'/'+id
  const [edits,set]=useState(()=>recall<Patch[]>(key)??b.edits)
  const [saving,wait]=useState(false)
  const dirty=edits!==b.edits
  useEffect(()=>{
    if(!dirty)return
    function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty])
  const u=patched(x,edits)
  const bad=edits.some(e=>!safe.safeParse(e.value).success||e.field==='kana'&&e.value&&!/^[ぁ-ゖァ-ヺー・ 〜]+$/u.test(e.value))
  const affected=x.targets.filter(t=>x.kana!==u.kana&&['writing','reading'].includes(t.skill)||x.vi!==u.vi&&(x.kind==='grammar'||t.skill==='meaning'||t.skill==='writing'))
  function edit(field:Field,value?:string,deleted=false){
    const base=valueOf(x,field),match=(e:Patch)=>e.item===id&&e.field===field&&e.sense===x.sense
    const next=edits.filter(e=>!match(e))
    if(value!==undefined&&(value!==base||deleted))next.push({item:id,sense:x.sense,field,base,value,deleted,rev:(b.edits.find(match)?.rev??0)+1,at:Date.now()})
    set(next);keep(key,next)
  }
  async function submit(){
    if(edits.length===b.edits.length&&edits.every(e=>b.edits.some(p=>p.item===e.item&&p.sense===e.sense&&p.field===e.field&&p.deleted===e.deleted&&p.value===e.value))){keep(key,undefined);close();return}
    const confirmed={...b.confirmed}
    for(const t of affected)delete confirmed[t.id]
    wait(true)
    if(await save(revise(b,{edits,confirmed}),b,guard)){keep(key,undefined);close(true)}
    else wait(false)
  }
  return <div className="bookForm"><h3>Góc cá nhân</h3>{dirty&&<p role="status">{saving?'Đang lưu…':'Bản nháp chưa lưu. Hãy lưu trước khi rời trang hoặc đóng tab.'}</p>}
    <p lang="ja"><ruby>{x.ja}<rt>{u.kana}</rt></ruby></p>
    {fields.slice().sort((a,b)=>Number(b==='note')-Number(a==='note')).map(k=><div key={k}>
      <label>{names[k]}<textarea maxLength={4000} value={k==='note'?u.note:valueOf(u,k)} onChange={e=>edit(k,e.target.value)}/></label>
      <div className="srsActions"><small>Gốc · {valueOf(x,k)||'Trống'}</small><button className="textlink" onClick={()=>edit(k)}>Khôi phục trường</button>
      <button className="textlink" onClick={()=>edit(k,'',true)}>Xóa {names[k].toLowerCase()}</button></div>
    </div>)}
    {!!affected.length&&<p className="warning">Dừng lịch cũ và yêu cầu kiểm tra lại {affected.length} mục tiêu · {affected.map(t=>t.task).join(' · ')}</p>}
    {bad&&<p role="alert">Dùng văn bản thuần và kana hợp lệ, bỏ mã hoặc địa chỉ.</p>}
    <div className="srsActions"><button className="primary" disabled={bad||saving} onClick={submit}>Lưu chỉnh sửa</button><button className="secondary" disabled={saving} onClick={()=>{keep(key,undefined);close()}}>Hủy sửa</button></div>
  </div>
}
export function Approve({b,units}:{b:Book,units:Unit[]}){
  const {save}=useBooks()
  const cards=units.flatMap(x=>x.targets.filter(t=>t.schedule&&t.checked).map(t=>({x,t,stamp:consent(x,t)})))
  const pending=cards.filter(({t,stamp})=>b.confirmed[t.id]!==stamp)
  if(!cards.length)return <p>Chỉ tra cứu hoặc tự đối chiếu. Chưa đủ căn cứ để ôn.</p>
  function confirm(list:typeof cards){
    void save(revise(b,{confirmed:{...b.confirmed,...Object.fromEntries(list.map(({t,stamp})=>[t.id,stamp]))}}),b)
  }
  return <details className="verify"><summary>Kiểm tra trước khi ôn · {pending.length}/{cards.length} mục tiêu chờ xác nhận</summary>
    <p>Đọc đề, đáp án và đối chiếu nguồn. Xác nhận của bạn chỉ áp dụng cho bản nội dung này. Bạn sẽ chọn thẻ riêng ở bước tiếp theo.</p>
    {!!pending.length&&<button className="secondary" onClick={()=>confirm(pending)}>Xác nhận {pending.length} mục tiêu</button>}
    {cards.map(({x,t,stamp})=><div className="target" key={t.id}><b>{t.task} · {t.prompt}</b><p>{t.answers.join(' / ')} · {t.why}</p>
      <small>{x.refs.map(r=>r.label).join(' · ')}{t.reverse&&' · Có chiều ngược'}</small>
      {b.confirmed[t.id]===stamp?<strong> ✓ Đã xác nhận</strong>:<button className="textlink" onClick={()=>confirm([{x,t,stamp}])}>Xác nhận riêng</button>}</div>)}
  </details>
}
export function AddWord({b}:{b:Book}){
  const [ja,J]=useState(''),[kana,K]=useState(''),[vi,V]=useState(''),[msg,tell]=useState('')
  const {save}=useBooks()
  async function add(){
    const id='my-'+crypto.randomUUID(),reading=/\p{Script=Han}/u.test(ja)&&/^[ぁ-ゖー]+$/u.test(kana)&&!ja.includes(kana)
    const word:Unit={id,sense:id,group:0,order:b.personal.length+1,activity:b.pack.activities[0].id,kind:'word',ja,kana,vi,
      refs:[{id:'r-'+id,group:0,order:1,label:'Cá nhân',source:'personal',form:ja,places:[]}],forms:[],usage:'',pos:'',links:[],examples:[],contrast:'',detail:'',wrong:'',right:'',why:'',try:'',han:'',on:'',kun:'',radical:'',strokes:0,compounds:[],
      targets:reading?[{id:'t-'+id,task:'Gõ cách đọc cá nhân bằng hiragana.',prompt:ja,skill:'reading',answers:[kana],schedule:true,semantic:'own',checked:true,distractors:[],reverse:false,why:vi,reason:''}]:[],reason:reading?'':'Cần chữ Hán và cách đọc hiragana độc lập để tạo câu.'}
    try{validatePack({...b.pack,sources:[...b.pack.sources,personalSource],items:[...b.pack.items,word]})}
    catch{tell('Kiểm tra lại mặt chữ, nghĩa và cách đọc.');return}
    if(await save(revise(b,{personal:[...b.personal,word]}),b)){J('');V('');K('');tell('Đã thêm vào Từ vựng · Nhóm 0.')}
  }
  return <details><summary>Thêm từ cá nhân</summary><div className="bookForm">
    <label>Mặt chữ<input value={ja} onChange={e=>J(e.target.value)}/></label><label>Hiragana<input value={kana} onChange={e=>K(e.target.value)}/></label><label>Nghĩa<input value={vi} onChange={e=>V(e.target.value)}/></label>
    <button className="secondary" disabled={!ja.trim()||!vi.trim()||!/^[ぁ-ゖー]+$/u.test(kana)} onClick={add}>Thêm từ</button>
    <p role="status">{msg}</p>
    {b.personal.map(x=><div key={x.id}>{x.ja} · {x.vi} <button className="textlink" onClick={()=>{
      const hidden=b.archived.includes(x.id)
      if(hidden||window.confirm('Ẩn mục và ngừng ôn? Lịch sử vẫn được giữ và có thể khôi phục.'))void save(revise(b,{archived:hidden?b.archived.filter(k=>k!==x.id):[...b.archived,x.id]}),b)
    }}>{b.archived.includes(x.id)?'Khôi phục':'Xóa khỏi bài'}</button></div>)}
  </div></details>
}
