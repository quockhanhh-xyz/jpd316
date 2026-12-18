export type BatchPhase=
  |{kind:'idle'}
  |{kind:'busy',label:string}
  |{kind:'preview'}
  |{kind:'upToDate',message:string}
  |{kind:'skippedNewer',message:string}
  |{kind:'saved',count:number}
  |{kind:'inputError',message:string}
  |{kind:'commitError',message:string}

export type BatchBanner={
  role:'status'|'alert'
  isError:boolean
  heading:string
  body:string
}

export function batchBanner(
  phase:BatchPhase,
  rowCount:number,
  changeCount:number,
  modelCount:number,
  rowHasError:boolean
):BatchBanner|null{
  switch(phase.kind){
    case 'idle':
      return null
    case 'busy':
      return {role:'status',isError:false,heading:'',body:phase.label}
    case 'upToDate':
      return {role:'status',isError:false,heading:'Đã ở bản mới nhất',body:phase.message}
    case 'skippedNewer':
      return {role:'status',isError:false,heading:'Giữ nguyên gói cá nhân mới hơn',body:phase.message}
    case 'saved':
      return {role:'status',isError:false,heading:'Đã lưu '+phase.count+' bài · '+modelCount+' bài sẵn sàng học',body:''}
    case 'preview':
      return {
        role:'status',
        isError:false,
        heading:'Xem trước '+rowCount+' tệp · '+changeCount+' thay đổi',
        body:!changeCount&&!rowHasError?'Tất cả tệp đã có cùng nội dung. Không có thay đổi cần lưu.':''
      }
    case 'inputError':
      return {role:'alert',isError:true,heading:'Không thể xem trước lô',body:phase.message}
    case 'commitError':
      return {role:'alert',isError:true,heading:'Chưa lưu được lô',body:phase.message}
  }
}
