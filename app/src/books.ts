import {difference,rebuild} from './history.ts'
import {z} from 'zod'
import {openStudy} from './storage.ts'
import {safe,canonical,consent,digest,semantic,valueOf,type Book,type Pack,type Patch,type Unit} from './pack.ts'
import type {Place} from './model.ts'

export const headSchema=z.strictObject({id:z.string(),stamp:z.uuid(),rev:z.number().int().positive()})
export type Head=z.infer<typeof headSchema>
export const pathSchema=z.strictObject({token:z.uuid().optional(),visited:z.array(z.string()).max(100).optional(),size:z.number().int().min(1).max(100).optional(),source:z.string().optional(),section:z.string().optional(),group:z.string().optional(),kind:z.string().optional(),stamp:z.uuid(),activity:z.string(),ids:z.array(z.string()).min(1).max(100),index:z.number().int().min(-1),started:z.number().int().positive()})
export type Journey=z.infer<typeof pathSchema>
export const draftSchema=z.strictObject({activity:z.string(),signature:z.string().max(100000),stamp:z.uuid(),text:z.string().max(4000),applied:z.boolean(),rev:z.number().int().positive()})
export type Draft=z.infer<typeof draftSchema>
export type Reading={spoken?:string[],written?:string[],drafts?:Draft[],journey?:Journey,id:string,place:Place,seen:string[],answered:string[],at:number}
export function compareField(base:string,next:string,own:string){
  return own===base||own===next?'accept':base===next?'keep':'conflict'
}
export const code=(p:Patch)=>[p.item,p.sense,p.field].join('/')
export async function changes(pack:Pack,old?:Book,rollback=false){
  const hash=await digest(pack)
  if(old){
    if(old.id!==pack.deckId)throw Error('Mã bộ khác hồ sơ.')
    if(old.personal.some(x=>pack.items.some(y=>y.id===x.id)))throw Error('Trùng ID mục cá nhân.')
    if(old.pack.lesson!==pack.lesson)throw Error('Mã bộ đã thuộc bài khác. Hãy kiểm tra deckId.')
    const compare=pack.datasetVersion.localeCompare(old.pack.datasetVersion,'en',{numeric:true})
    if(compare<0&&!rollback)throw Error('Phiên bản cũ hơn. Dùng Quay lại bản trước nếu cần.')
    if(!compare&&hash!==old.hash)throw Error('Cùng phiên bản nhưng nội dung khác. Cần tăng phiên bản gói.')
  }
  const base=new Map(old?.pack.items.map(x=>[x.id,x])),incoming=new Map(pack.items.map(x=>[x.id,x]))
  const goals=(x:Unit)=>canonical([x.sense,x.targets.map(t=>semantic(x,t)).sort()])
  const diffs=Array.from(new Set([...base.keys(),...incoming.keys()])).map(id=>{
    const a=base.get(id),b=incoming.get(id)
    const kind=!b?'Thiếu':!a?'Thêm':goals(a)!==goals(b)?'Đổi mục tiêu':canonical(a)===canonical(b)?'Giữ nguyên':'Sửa nhỏ'
    return {id,a,b,kind}
  })
  const split=[...base.keys()].filter(id=>pack.items.filter(x=>x.derivedFrom?.includes(id)).length>1)
  const merged=pack.items.filter(x=>(x.derivedFrom?.length??0)>1)
  const conflicts:{e:Patch,next:string}[]=[],edits:Patch[]=[]
  for(const e of old?.edits??[]){
    const target=incoming.get(e.item)
    if(!target||target.sense!==e.sense){edits.push(e);continue}
    const next=valueOf(target,e.field)
    const action=e.deleted&&next!==e.base?'conflict':compareField(e.base,next,e.value)
    if(action==='keep')edits.push(e)
    if(action==='conflict')conflicts.push({e,next})
  }
  const resolve=(choices:Record<string,string>)=>{
    const result=edits.slice()
    for(const {e,next} of conflicts){
      const value=choices[code(e)]
      if(!safe.safeParse(value).success)throw Error('Hãy chọn cách xử lý cho từng trường.')
      if(value!==next||e.deleted&&value===e.value)result.push({...e,base:next,value,deleted:e.deleted&&value===e.value,rev:e.rev+1,at:Date.now()})
    }
    const migrated={...(old?.confirmed??{})}
    if(old){
      for(const newUnit of pack.items){
        const oldUnit=base.get(newUnit.id)
        if(!oldUnit||oldUnit.sense!==newUnit.sense)continue
        const oldSources=oldUnit.refs.map(r=>r.source)
        const newSources=new Set(newUnit.refs.map(r=>r.source))
        if(!oldSources.every(s=>newSources.has(s)))continue
        for(const nt of newUnit.targets){
          const ot=oldUnit.targets.find(t=>t.id===nt.id)
          if(!ot||old.confirmed[ot.id]!==consent(oldUnit,ot))continue
          const sameCore=semantic(oldUnit,ot)===semantic(newUnit,nt)&&ot.task===nt.task&&ot.prompt===nt.prompt&&
            canonical(ot.distractors.map(d=>d.text).sort())===canonical(nt.distractors.map(d=>d.text).sort())
          if(sameCore)migrated[nt.id]=consent(newUnit,nt)
        }
      }
    }
    return {id:pack.deckId,pack,hash,stamp:crypto.randomUUID(),at:Date.now(),rev:(old?.rev??0)+1,
      previous:old?.stamp,preferred:old?.preferred,personal:old?.personal??[],archived:old?.archived??[],confirmed:migrated,edits:result} satisfies Book
  }
  return {pack,old,hash,same:hash===old?.hash,diffs,conflicts,split,merged,resolve}
}
export async function shelf(){
  const db=await openStudy()
  return new Promise<{books:Book[],reading:Reading[]}>((resolve,reject)=>{
    const tx=db.transaction(['books','heads','reading'])
    const heads=tx.objectStore('heads').getAll(),read=tx.objectStore('reading').getAll()
    const rows=tx.objectStore('books').getAll()
    tx.oncomplete=()=>{
      try{const list=rebuild(rows.result)
        resolve({books:heads.result.map(h=>list.find(b=>b.stamp===h.stamp)!),reading:read.result})
      }catch(e){reject(e)}
    }
    tx.onabort=()=>reject(tx.error)
  })
}
export async function archived(stamp:string):Promise<Book>{
  const db=await openStudy()
  return new Promise((resolve,reject)=>{
    const r=db.transaction('books').objectStore('books').getAll()
    r.onsuccess=()=>{try{
      const b=rebuild(r.result).find(x=>x.stamp===stamp)
      if(b)resolve(b);else reject(Error('Thiếu bản lưu'))
    }catch(e){reject(e)}}
    r.onerror=()=>reject(r.error)
  })
}
export async function mutateBook(next:Book,old?:Book,guard?:string){
  const db=await openStudy()
  return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(['heads','books','cardStates'],'readwrite')
    let stale=false
    const heads=tx.objectStore('heads'),read=heads.get(next.id),cards=tx.objectStore('cardStates').getAll()
    const s=tx.objectStore('books')
    const earlier=old&&next.hash!==old.hash?s.index('deck').getAll(next.id):undefined
    const commit=()=>{
      try{
        if(read.result?.stamp!==old?.stamp||next.rev!==(read.result?.rev??0)+1||
          (guard!==undefined&&guard!==cardGuard(cards.result,next.id))){
          stale=true;tx.abort();return
        }
        s.add(difference(next,old,next.hash===old?.hash||!!earlier?.result.some(x=>x.hash===next.hash)))
        heads.put({id:next.id,stamp:next.stamp,rev:next.rev})
      }catch{try{tx.abort()}catch{/* transaction was already aborted */}}
    }
    if(earlier)earlier.onsuccess=commit
    else cards.onsuccess=commit
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(Error(stale?'Dữ liệu đã đổi ở tab khác. Giữ phần đang gõ và mở lại bản mới.':'Ghi thất bại. Kiểm tra quyền lưu hoặc dung lượng rồi thử lại. Bản cũ được giữ.'))
  })
}
export type BookChange={next:Book,old?:Book,guard:string}
export async function importBooks(rows:BookChange[],snapshot:Book[]){
  if(!rows.length||new Set(rows.map(r=>r.next.id)).size!==rows.length)throw Error('Lô rỗng hoặc trùng mã bộ.')
  const db=await openStudy()
  return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(['heads','books','cardStates'],'readwrite')
    const heads=tx.objectStore('heads'),books=tx.objectStore('books')
    const before=heads.getAll(),cards=tx.objectStore('cardStates').getAll()
    let stale=false
    const cancel=()=>{
      try{tx.abort()}catch(e){
        // The browser can already have aborted this transaction. onabort still reports the failure.
        if(!(e instanceof DOMException&&e.name==='InvalidStateError'))reject(e)
      }
    }
    cards.onsuccess=()=>{
      try{
        if(before.result.length!==snapshot.length||snapshot.some(b=>!before.result.some(h=>h.id===b.id&&h.stamp===b.stamp))
          ||rows.some(({old,next,guard})=>before.result.find(h=>h.id===next.id)?.stamp!==old?.stamp||
            next.rev!==(old?.rev??0)+1||cardGuard(cards.result,next.id)!==guard)){
          stale=true;tx.abort();return
        }
        for(const {next,old} of rows){
          const commit=(known:boolean)=>{
            books.add(difference(next,old,known))
            heads.put({id:next.id,stamp:next.stamp,rev:next.rev})
          }
          if(!old)commit(false)
          else{
            const history=books.index('deck').getAll(next.id)
            history.onsuccess=()=>{
              try{commit(history.result.some(b=>b.hash===next.hash))}
              catch{cancel()}
            }
          }
        }
      }catch{cancel()}
    }
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(Error(stale?'Dữ liệu đã đổi ở tab khác. Chọn lại tệp để xem trước.':'Không ghi được lô. Kiểm tra dung lượng và quyền lưu. Không có bài nào trong lô được thay đổi.'))
  })
}
export const cardGuard=(cards:{id:string,rev:number}[],deck:string)=>canonical(cards.filter(c=>c.id.startsWith(deck+'/')).map(c=>[c.id,c.rev]).sort())
export async function markReading(book:Book,place:Place,answer:boolean|'spoken'|'written'=false,journey?:Journey|null){
  const db=await openStudy()
  return new Promise<Reading>((resolve,reject)=>{
    const tx=db.transaction(['heads','reading'],'readwrite')
    const head=tx.objectStore('heads').get(book.id),s=tx.objectStore('reading'),r=s.get(book.id)
    let row:Reading
    r.onsuccess=()=>{
      if(head.result?.stamp!==book.stamp){tx.abort();return}
      const old=r.result as Reading|undefined
      row={...old,journey:journey===null?undefined:journey??old?.journey,id:book.id,at:Date.now(),place,seen:[...new Set([...(old?.seen??[]),...place.item?[place.item]:place.tab==='scene'?[place.activity]:[]])],
        answered:[...new Set([...(old?.answered??[]),...answer?[place.activity]:[]])]}
      if(typeof answer==='string')row[answer]=[...new Set([...(old?.[answer]??[]),place.activity])]
      s.put(row)
    }
    tx.oncomplete=()=>resolve(row)
    tx.onabort=()=>reject(Error('Chưa lưu được điểm đọc. Kiểm tra kho hoặc nạp lại phiên bản mới.'))
  })
}

export async function saveDraft(book:Book,draft:Draft){
  const db=await openStudy()
  return new Promise<Reading>((resolve,reject)=>{
    const tx=db.transaction(['heads','reading'],'readwrite')
    const head=tx.objectStore('heads').get(book.id),s=tx.objectStore('reading'),r=s.get(book.id)
    let row:Reading
    r.onsuccess=()=>{
      const old=r.result as Reading|undefined
      const match=(d:Draft)=>d.activity===draft.activity&&d.signature===draft.signature&&d.applied===draft.applied
      if(!old||head.result?.stamp!==book.stamp||draft.rev!==(old.drafts?.find(match)?.rev??0)+1){tx.abort();return}
      row={...old,drafts:[draft,...(old.drafts??[]).filter(d=>!match(d))]}
      s.put(row)
    }
    tx.oncomplete=()=>resolve(row)
    tx.onabort=()=>reject(Error('Nháp đã thay đổi ở tab khác hoặc chưa lưu được. Giữ phần đang gõ và kiểm tra lại.'))
  })
}
