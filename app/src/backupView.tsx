import {archiveFile,archiveLimit} from './archive.ts'
import {useEffect,useState} from 'react'
import {Download,Upload} from 'lucide-react'
import {Link} from 'react-router-dom'
import {loadDeck} from './model.ts'
import {checkArchive,OversizeBackup,BackupIssue,checkedFile,backupLimit,exportProgress,restoreProgress,validateBackup} from './backup.ts'
import {useStudy} from './ui.tsx'

export function Backup({legacy}:{legacy?:2|3|4}){
  const study=useStudy()
  const [pressure,warn]=useState(false)
  useEffect(()=>{
    if(navigator.storage?.estimate)void navigator.storage.estimate().then(s=>warn(!!s.quota&&(s.usage??0)>s.quota*.75)).catch(()=>{})
  },[])
  const [status,tellStatus]=useState(''),[err,tellError]=useState(''),[file,set]=useState<Awaited<ReturnType<typeof validateBackup>>>()
  const tell=(msg:string)=>{tellError('');tellStatus(msg)}
  const fail=(msg:string)=>{tellStatus('');tellError(msg)}
  const [rescue,archive]=useState<Blob>()
  const [busy,lock]=useState(false)
  const [repair,offer]=useState<{text:string,amount:number,restore:boolean,compatible?:boolean}>()
  async function download(compatible=false){
    lock(true);offer(undefined);set(undefined);tell('Đang đọc hồ sơ và kiểm tra lịch…');archive(undefined)
    try{
      const deck=study?.deck??loadDeck((await import('./demo/station.json')).default)
      const candidate=await checkedFile(await exportProgress(legacy,compatible),deck)
      if(candidate.input.repaired)offer({text:candidate.text,amount:candidate.input.repaired,restore:false,compatible})
      else emit(candidate.text,compatible)
    }catch(e){
      if(e instanceof OversizeBackup){
        archive(e.archive)
        if(e.archive.size<=archiveLimit&&!legacy){
          tell('Đang kiểm tra hồ sơ lớn và tạo mục lục từng phần…')
          try{
            const container=await archiveFile(e.archive)
            await checkArchive(container,study.deck)
            const a=document.createElement('a'),url=URL.createObjectURL(container)
            a.href=url;a.download='JPD316-'+(compatible?'tuong-thich-':'')+Date.now()+'.jpd316';a.click()
            setTimeout(()=>URL.revokeObjectURL(url),30000)
            archive(undefined)
            tell('Đã kiểm và xuất hồ sơ lớn .jpd316 · '+container.size+' byte. Phục hồi bằng cùng bộ chọn bên dưới.')
          }catch{fail('Không kiểm được hồ sơ lớn. Giữ hồ sơ gốc và tải bản cứu.')}
        }else fail('Hồ sơ ngoài giới hạn phục hồi 96 MiB hoặc kho cũ. Giữ nguyên hồ sơ gốc.')
        return
      }
      fail(e instanceof BackupIssue?'Không xuất được bản đã kiểm. Cần đối chiếu '+e.message+'. Giữ hồ sơ gốc, đóng các thẻ khác và thử xuất lại. Nếu vẫn lỗi, thử bản sao gần nhất ở hồ sơ trống.':e instanceof Error&&e.message==='Vượt dung lượng'?'Bản sao vượt 64 MiB. Hồ sơ gốc được giữ.':legacy?'Không thể xuất kho v'+legacy+'. Kiểm tra phiên bản hoặc mở đúng hồ sơ.':'Không xuất được bản đã kiểm. Kiểm tra quyền lưu, các liên kết phiên và lịch. Đóng các tab khác rồi thử lại. Giữ nguyên hồ sơ và tệp cũ.')
    }finally{lock(false)}
  }
  function emit(text:string,compatible=false){
      const url=URL.createObjectURL(new Blob([text],{type:'application/json'}))
      const link=document.createElement('a')
      link.href=url
      link.download='JPD316-v'+(legacy&&legacy<4?legacy:legacy===4?5:6)+(compatible?'-tuong-thich-':'-')+Date.now()+'.json'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(url),30000)
      tell('Đã tạo tệp JSON. '+(new Blob([text]).size/1048576).toFixed(2)+' MiB. '+(new Blob([text]).size>backupLimit*.75?'Gần giới hạn 64 MiB, hãy giữ ngay bản sao. ':'')+'Đã kiểm tra liên kết và lịch. Hãy giữ tệp ở nơi riêng tư trên máy.')

  }
  async function inspect(f:File){
    set(undefined);offer(undefined);archive(undefined)
    const large=/\.jpd316(-rescue)?$/i.test(f.name)
    if(!large&&f.size>backupLimit){fail('Bản sao vượt 64 MiB. Chọn tệp nhỏ hơn.');return}
    lock(true);tell('Đang xác minh nội dung, phiên và lịch ôn…')
    try{
      if(large){
        const input=await checkArchive(f,study.deck,/-rescue$/i.test(f.name))
        set(input);tell('Hồ sơ lớn hợp lệ · '+f.size+' byte. Chưa ghi dữ liệu.');return
      }
      if(!/\.json$/i.test(f.name))throw Error()
      const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
      const raw=JSON.parse(text)
      if(raw?.format==='jpd316-study-pack'||raw?.coverage){fail(raw.coverage?'Đây là danh mục đối chiếu. Hãy mở Dữ liệu trên máy để xem.':'Đây là gói học liệu. Hãy mở Nhập học liệu.');return}
      const candidate=await checkedFile(text,study.deck)
      const input=candidate.input
      if(input.repaired){
        offer({text:candidate.text,amount:input.repaired,restore:true})
        tell('Đã kiểm mã gốc. Chưa thay đổi hồ sơ.')
        return
      }
      set(input)
      tell('Bản sao v'+input.database+' hợp lệ · '+input.stores.runs.length+' phiên luyện · '+input.stores.cardStates.length+' thẻ · '+input.stores.reviewEvents.length+' sự kiện ôn · '+input.stores.heads.length+' bài học.')
    }catch(e){fail('Bản sao không hợp lệ hoặc khác phiên bản. Hồ sơ được giữ nguyên. Cần đối chiếu '+(e instanceof BackupIssue?e.message:large?'dung lượng tối đa 96 MiB, băm và thứ tự các phần':'tệp JSON')+'. Giữ nguyên tệp này và thử bản sao khác hoặc xuất lại từ hồ sơ gốc.')}
    finally{lock(false)}
  }
  async function restore(){
    if(!file)return
    lock(true)
    try{
      await restoreProgress(file)
      location.replace(location.pathname+'#/review')
      location.reload()
    }catch(e){fail(e instanceof Error?e.message:'Không phục hồi được.');lock(false)}
  }
  return <main className="page compact reviewPage">
    <Link to="/review" className="textlink" reloadDocument={!!legacy}>Ôn hôm nay</Link>
    <h1>{legacy?'Sao lưu trước khi nâng kho v'+legacy:'Sao lưu và phục hồi'}</h1>
    <section className="card reviewPrefs">
      {pressure&&<p className="alertBanner" role="alert">Đã dùng hơn 75% hạn mức lưu của trang. Xuất ngay một bản sao trước khi nhập thêm.</p>}
      {legacy===4&&<p>Đọc kho v4 và xuất gọn sang định dạng 3. Kho trên máy giữ nguyên v4. Không mở trang học trong hồ sơ này trước khi thử phục hồi.</p>}
      <div className="backupOverview">
        <p><strong>Vị trí lưu:</strong> Toàn bộ tiến độ và học liệu nằm riêng trong trình duyệt này (IndexedDB).</p>
        <p><strong>Nội dung bản sao:</strong> Tùy chọn hiển thị, điểm đọc, phiên luyện, câu trả lời, lỗi, sao{legacy===2?'':' và lịch ôn FSRS'}{(!legacy||legacy===4)&&', gói học và ghi chú cá nhân'}. Bản mới gồm bộ học cá nhân và thẻ đang lật. Tệp không được mã hóa. Hãy giữ tệp ở nơi riêng tư.</p>
        {!legacy&&<p><strong>Điều kiện & rủi ro:</strong> Hồ sơ đích cần hoàn toàn trống (không gộp hoặc ghi đè). Bản sao cũ không lưu Phần Học mới vẫn đọc bình thường. Chờ các lượt ghi hoàn tất trước khi xuất.</p>}
      </div>
      <button type="button" className="primary" disabled={busy} onClick={()=>download()}><Download size={17}/>Xuất bản sao JSON</button>
      {!legacy&&<><details className="advanced">
        <summary>Dùng lại phiên bản trước Hán Việt</summary>
        <p>Giữ bản sao đầy đủ ở trên. Nếu cần trở về phiên bản cũ, hãy xuất thêm bản tương thích trước khi chuyển. Bản này giữ tiến độ mới nhất, chỉ bỏ hai tùy chọn Âm Hán Việt và Hiện trong danh sách.</p>
        <button type="button" className="secondary" disabled={busy} onClick={()=>download(true)}><Download size={17}/>Xuất bản sao tương thích</button>
      </details><hr className="restoreDivider"/><h2>Phục hồi ở hồ sơ trống</h2>
        <p>Kiểm tra bản xem trước trước khi xác nhận. Dữ liệu chỉ được ghi sau khi bạn bấm Phục hồi vào hồ sơ trống.</p><details className="advanced"><summary>Định dạng và giới hạn dung lượng</summary><p>JSON tối đa 64 MiB. Vượt mốc này, nút xuất sẽ tự tạo tệp .jpd316 có băm từng phần. Nhận cả .jpd316-rescue của bản cũ. Dữ liệu hồ sơ lớn tối đa 96 MiB, cần đủ RAM và dung lượng đĩa. Chọn bản sao từ v2 đến v6 trên máy. Hồ sơ đích phải trống, kể cả tùy chọn hiển thị. Không gộp hoặc ghi đè. Trang sẽ tải lại sau khi phục hồi.</p></details>
        <label className="srsFile"><Upload size={18}/>Chọn bản sao<input type="file" accept=".json,.jpd316,.jpd316-rescue" disabled={busy} onChange={e=>{
          const f=e.target.files?.[0]
          if(f)void inspect(f)
          e.target.value=''
        }}/></label></>}
      {repair&&<div className="noticeText"><h3>Khôi phục liên kết cũ</h3><p>Có {repair.amount} liên kết luyện lại đã đối chiếu được. Còn 0 liên kết chưa rõ. Điểm gốc, lịch và ghi chú giữ nguyên. Tệp đầu vẫn được giữ.</p>
      <button type="button" className="secondary" onClick={async()=>{
        emit(repair.text,repair.compatible)
        if(repair.restore)set(await validateBackup(repair.text,study.deck))
        offer(undefined)
      }}>Xác nhận và lưu bản đã sửa</button> <button type="button" className="textlink" onClick={()=>{offer(undefined);tell('Đã hủy.')}}>Hủy sửa</button></div>}
      {rescue&&<div className="warning">
        <p>Hãy giữ hồ sơ đang dùng và lưu riêng toàn bộ dữ liệu để cứu lịch sử. Tệp .jpd316-rescue chưa được kiểm liên kết, chỉ phục hồi được khi định dạng hợp lệ và không quá 96 MiB. Giữ cả bản JSON gần nhất đã kiểm.</p>
        <button type="button" className="secondary" onClick={()=>{
          const a=document.createElement('a'),address=URL.createObjectURL(rescue)
          a.href=address
          a.download='JPD316-'+Date.now()+'.jpd316-rescue'
          a.click()
          setTimeout(()=>URL.revokeObjectURL(address),30000)
        }}>Lưu tệp cứu dữ liệu</button>
      </div>}
      {err&&<p className="alertBanner" role="alert">{err}</p>}
      {status&&<p className="statusBanner" role="status">{status}</p>}
      {file&&<p>{file.stores.heads.length} bài · {file.stores.books.length} phiên bản · {file.stores.runs.length} phiên luyện · {file.stores.attempts.length} lượt trả lời · {file.stores.cardStates.length} thẻ · {file.stores.reviewEvents.length} sự kiện · {file.stores.runs.filter((r:unknown)=>!(r as {ended?:number}).ended&&!(r as {cancelled?:boolean}).cancelled).length} phiên luyện dở · {file.stores.studySets.length} bộ cá nhân · {file.stores.flips.length} phiên lật thẻ</p>}
      {file&&<div className="srsActions"><button type="button" className="secondary" disabled={busy} onClick={restore}>Phục hồi vào hồ sơ trống</button><button type="button" className="textlink" disabled={busy} onClick={()=>{set(undefined);tell('Đã hủy. Dữ liệu trên máy được giữ nguyên.')}}>Hủy</button></div>}
    </section>
  </main>
}
