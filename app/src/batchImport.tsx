import {includedFile} from './included.ts'
import {resumePlace} from './progress.ts'
import {useCallback,useEffect,useRef,useState} from 'react'
import {Link,useLocation} from 'react-router-dom'
import {changes,cardGuard,code} from './books.ts'
import {useBooks} from './bookContext.tsx'
import {useReview} from './reviewContext.tsx'
import {safe,packFile,placeFor,studyModel,type Book} from './pack.ts'
import {url} from './model.ts'
import {batchBanner,type BatchPhase} from './batchState.ts'

type Plan=Awaited<ReturnType<typeof changes>>&{guard:string,affected:number}
type Row={file:File,plan?:Plan,error?:string}
const message=(e:unknown)=>e instanceof Error?e.message:'Không đọc được tệp.'
export function BatchImport({disable,busyOther,onStart,fromUpdate=false}:{disable:(v:boolean)=>void,busyOther:boolean,onStart:()=>void,fromUpdate?:boolean}){
  const {models,reading,install,stored,library}=useBooks(),{data}=useReview()
  const loc=useLocation()
  const [rows,set]=useState<Row[]>([]),[choices,choose]=useState<Record<string,string>>({})
  const [phase,setPhase]=useState<BatchPhase>({kind:'idle'})
  const [skippedNewer,setSkippedNewer]=useState<string[]>([])
  const input=useRef<HTMLInputElement>(null),checkBtn=useRef<HTMLButtonElement>(null),box=useRef<HTMLHeadingElement>(null),lock=useRef(false),autoRan=useRef(false)
  const baseline=useRef<Book[]>([])
  const busy=phase.kind==='busy'
  const reset=useCallback(()=>{
    set([]);choose({});setPhase({kind:'idle'});setSkippedNewer([]);disable(false)
    requestAnimationFrame(()=>{
      if(input.current&&!input.current.closest('details:not([open])'))input.current.focus()
      else checkBtn.current?.focus()
    })
  },[disable])
  useEffect(()=>{
    if(phase.kind!=='idle'&&phase.kind!=='busy')box.current?.focus({preventScroll:true})
  },[phase])
  const preview=useCallback(async(files:File[],included=false)=>{
    if(lock.current)return
    if(!files.length&&!included){reset();return}
    lock.current=true;onStart();disable(true);set([]);choose({});setSkippedNewer([])
    setPhase({kind:'busy',label:included?'Đang kiểm tra bản cập nhật có sẵn…':'Đang xử lý lô…'})
    try{
      const newerCustom:string[]=[]
      if(included&&library){
        for(const l of library.lessons){
          const cur=stored.find(b=>b.id===l.id)
          if(cur){
            if(cur.hash===l.hash)continue
            if(l.version.localeCompare(cur.pack.datasetVersion,'en',{numeric:true})<0){
              newerCustom.push(cur.pack.title+' (v'+cur.pack.datasetVersion+')')
              continue
            }
          }
          files.push((await includedFile(l)).file)
        }
        setSkippedNewer(newerCustom)
        if(!files.length){
          if(newerCustom.length){
            setPhase({kind:'skippedNewer',message:'Giữ nguyên gói cá nhân mới hơn ('+newerCustom.length+' bài). Không có bài nào cần cập nhật.'})
          }else{
            setPhase({kind:'upToDate',message:'Tất cả bài đã ở bản mới nhất.'})
          }
          disable(false)
          return
        }
      }
      if(files.length>20||files.reduce((n,f)=>n+f.size,0)>48*1024*1024)throw Error('Chọn tối đa 20 gói, tổng 48 MiB. Hãy chia thành lô nhỏ hơn.')
      baseline.current=stored
      const results:Row[]=[],seen=new Map<string,Row>()
      for(const file of files){
        const row:Row={file}
        results.push(row)
        try{
          const pack=await packFile(file)
          const duplicate=seen.get(pack.deckId)
          if(duplicate){
            row.error=duplicate.error='Hai tệp cùng mã bộ. Chỉ giữ một phiên bản.'
            continue
          }
          seen.set(pack.deckId,row)
          const old=baseline.current.find(b=>b.id===pack.deckId)
          const plan=await changes(pack,old)
          let affected=0
          if(old&&!plan.same){
            const test=studyModel(plan.resolve(Object.fromEntries(plan.conflicts.map(c=>[code(c.e),c.e.value]))))
            affected=data.cards.filter(c=>c.id.startsWith(pack.deckId+'/')&&(!test.cards.has(c.id)||test.cards.get(c.id)?.blocked)).length
          }
          row.plan={...plan,affected,guard:cardGuard(data.cards,pack.deckId)}
        }catch(e){row.error=message(e)}
      }
      set(results.sort((a,b)=>(a.plan?.pack.lesson??'').localeCompare(b.plan?.pack.lesson??'','en',{numeric:true})))
      setPhase({kind:'preview'})
    }catch(e){setPhase({kind:'inputError',message:message(e)});disable(false)}
    finally{lock.current=false}
  },[library,stored,data.cards,disable,onStart,reset])
  useEffect(()=>{
    if(loc.state?.autoIncluded&&library&&!autoRan.current&&!busyOther){
      autoRan.current=true
      void preview([],true)
    }
  },[loc.state?.autoIncluded,library,busyOther,preview])
  const changesOnly=rows.flatMap(r=>r.plan&&!r.plan.same&&!r.error?[r.plan]:[])
  const rowHasError=rows.some(r=>r.error)
  const blocked=rowHasError||changesOnly.some(p=>p.conflicts.some(c=>!safe.safeParse(choices[p.pack.deckId+'/'+code(c.e)]).success))
  async function commit(){
    if(lock.current||blocked||!changesOnly.length)return
    lock.current=true;setPhase({kind:'busy',label:'Đang lưu '+changesOnly.length+' bài…'})
    try{
      await install(changesOnly.map(p=>({old:p.old,guard:p.guard,next:p.resolve(Object.fromEntries(p.conflicts.map(c=>[code(c.e),choices[p.pack.deckId+'/'+code(c.e)]])))})),baseline.current)
      set([]);choose({});disable(false)
      setPhase({kind:'saved',count:changesOnly.length})
    }catch(e){setPhase({kind:'commitError',message:message(e)})}
    finally{lock.current=false}
  }
  const last=reading.slice().sort((a,b)=>b.at-a.at)[0]
  const resume=reading.filter(x=>x.journey).sort((a,b)=>b.at-a.at)[0]??last
  const first=models[0]?.book.pack
  const begin=first&&baseline.current.length===0&&Number(first.lesson.split('-').at(-1))===1
  const banner=batchBanner(phase,rows.length,changesOnly.length,models.length,rowHasError)
  const manualPicker=<>
    <label className="secondary">Chọn nhiều gói học<input ref={input} aria-label="Chọn nhiều gói học" type="file" multiple accept=".json" disabled={busy||busyOther} onChange={e=>{
      const files=Array.from(e.currentTarget.files??[]);e.currentTarget.value=''
      if(files.length)void preview(files)
    }}/></label>
    <small>Tối đa 20 gói, tổng 48 MiB để giới hạn bộ nhớ khi xem trước. Mỗi gói tối đa 12 MiB. Chọn các tệp JSON cùng lúc.</small>
  </>
  const statusRegion=banner&&<div role={banner.role} className={'batchNotice'+(banner.isError?' warning':'')}>
    {banner.heading&&<h2 ref={box} tabIndex={-1}>{banner.heading}</h2>}
    {banner.body&&<p>{banner.body}</p>}
    {!!skippedNewer.length&&<p className="muted">Giữ nguyên gói cá nhân mới hơn: {skippedNewer.join(', ')}</p>}
  </div>
  const savedLinks=phase.kind==='saved'&&first&&<div className="srsActions">
    <Link className="primary" to={begin?url(placeFor(first,first.activities[0].id,first.activities[0].lines[0].id)):resume?url(resumePlace(resume,models.find(m=>m.deck.id===resume.id))):'/'} state={{resume:!!resume}}>{begin?'Bắt đầu Bài 1':'Học tiếp'}</Link>
    <Link className="textlink" to="/library">Thư viện</Link>
  </div>
  const previewRows=!!rows.length&&<>
    <p>Không tự thêm thẻ. Lịch có mục tiêu thay đổi có thể cần xác nhận lại. Bỏ tệp sẽ kiểm lại cả lô và đặt lại quyết định.</p>
    {changesOnly.some(p=>p.old)&&<Link className="textlink" to="/review/backup" target="_blank" rel="noreferrer">Sao lưu trước khi cập nhật ở thẻ mới</Link>}
    {rows.map(({file,plan,error},i)=>{
      const p=plan?.pack
      const practice=p?.items.filter(x=>x.targets.some(t=>t.checked)).length??0
      return <article key={i} className="card sheet batchRow">
        <small>{file.name}</small>
        <strong>{error?'Không hợp lệ':plan?.same?'Đã có':plan?.conflicts.length?'Cần quyết định':plan?.old?'Cập nhật':'Thêm mới'}</strong>
        {error?<p role="alert">{error}</p>:p&&plan&&<>
          <h3>{p.title}</h3><p>{plan.old&&'v'+plan.old.pack.datasetVersion+' → '}v{p.datasetVersion} · {practice} mục luyện · {p.items.length-practice} mục tra hoặc chỉ đọc</p>
          {plan.old&&!plan.same&&<>
            <p>{plan.affected} lịch cần kiểm tra nếu giữ sửa riêng.</p>
            <p>{['Thêm','Thiếu','Giữ nguyên','Sửa nhỏ','Đổi mục tiêu'].map(k=>k+' '+plan.diffs.filter(d=>d.kind===k).length).join(' · ')} · Tách {plan.split.length} · Gộp {plan.merged.length}</p>
            <details><summary>Đối chiếu từng mục</summary>{plan.diffs.map(d=><details key={d.id}><summary>{d.kind} · {d.a?.ja||d.b?.ja} · {d.a?.vi} → {d.b?.vi}</summary><p>Trước · {d.a?.detail} · {d.a?.targets.map(t=>t.answers.join(' / ')).join(' · ')}</p><p>Sau · {d.b?.detail} · {d.b?.targets.map(t=>t.answers.join(' / ')).join(' · ')}</p></details>)}</details>
            {plan.conflicts.map(({e,next})=>{
              const key=p.deckId+'/'+code(e),item=p.items.find(x=>x.id===e.item)!
              const update=(v:string)=>{
                choose({...choices,[key]:v})
                if(phase.kind==='commitError')setPhase({kind:'preview'})
              }
              return <div key={key} className="bookForm"><h3>Xung đột · {item.ja} · {e.field}</h3>
                <p>Gốc cũ A · {e.base||'Trống'}</p><p>Gốc mới B · {next||'Trống'}</p><p>Cá nhân C · {e.deleted?'Đã xóa':e.value||'Trống'}</p>
                <div className="srsActions"><button className="secondary" onClick={()=>update(e.value)}>Giữ của tôi</button><button className="secondary" onClick={()=>update(next)}>Nhận bản mới</button></div>
                <label>Kết quả {choices[key]===undefined?'· Chưa chọn':'· Đã chọn'}<input maxLength={4000} value={choices[key]??''} onChange={ev=>update(ev.target.value)}/></label>
              </div>
            })}
          </>}
        </>}
        <button type="button" className="textlink" disabled={busy} onClick={()=>preview(rows.filter((_,j)=>i!==j).map(r=>r.file))}>Bỏ tệp</button>
      </article>
    })}
    {blocked&&<p role="alert">Bỏ tệp lỗi và xử lý mọi xung đột để tiếp tục.</p>}
    <div className="srsActions"><button disabled={busy} className="secondary" onClick={reset}>Hủy</button>
    <button className="primary" disabled={busy||blocked||!changesOnly.length} onClick={commit}>Xác nhận nhập {changesOnly.length} bài</button></div>
  </>
  return <section className="batch">
    {fromUpdate?<>
      {statusRegion}
      {savedLinks}
      {previewRows}
      {library&&<div className="srsActions"><button ref={checkBtn} className="secondary" disabled={busy||busyOther} onClick={()=>preview([],true)}>Kiểm tra lại cập nhật có sẵn</button></div>}
      <details className="manualImport"><summary>Chọn nhiều tệp JSON thủ công</summary><div className="batchManual">{manualPicker}</div></details>
    </>:<>
      {library&&<button ref={checkBtn} className="secondary" disabled={busy||busyOther} onClick={()=>preview([],true)}>Xem cập nhật có sẵn</button>}
      {manualPicker}
      {statusRegion}
      {savedLinks}
      {previewRows}
    </>}
  </section>
}
