import {z} from 'zod'
import {packFile,type Book} from './pack.ts'
import {changes} from './books.ts'

const sum=z.string().regex(/^[a-f0-9]{64}$/)
const key=z.string().regex(/^[a-z0-9-]+$/)
const positive=z.int().positive()
const asset={number:positive,bytes:positive.max(12*1024*1024),sha256:sum}
const lessonSchema=z.object({...asset,id:key,lesson:key,version:z.string(),hash:sum,ja:z.string(),vi:z.string(),
  origins:z.array(z.object({source:key,title:z.string().optional(),start:positive.optional(),status:z.string(),detail:z.string()}))
})
const knowledgeDefinition=z.strictObject({
  version:z.string(),
  mode:z.literal('knowledge'),
  schema:z.literal(2),
  sources:z.array(z.strictObject({
    id:key,title:z.string(),ja:z.string(),note:z.string(),sha256:sum,totalPages:positive
  })).nonempty(),
  lessons:z.array(lessonSchema).nonempty().max(20)
})
const legacyDefinition=z.object({
  version:z.string(),
  mode:z.literal('pages').optional(),
  sources:z.array(z.object({
    id:key,title:z.string(),ja:z.string(),note:z.string(),toc:positive,sha256:sum,
    pages:z.array(z.object({...asset,label:z.string(),width:positive,height:positive})).nonempty()
  })).nonempty(),
  lessons:z.array(lessonSchema).nonempty().max(20)
})
const definition=z.union([knowledgeDefinition,legacyDefinition])
export type KnowledgeCollection=z.infer<typeof knowledgeDefinition>
export type LegacyCollection=z.infer<typeof legacyDefinition>
export type Collection=z.infer<typeof definition>
type Lesson=Collection['lessons'][number]
export const hasImages=(c?:Collection):c is LegacyCollection=>!!c&&c.mode!=='knowledge'&&c.sources.every(s=>'pages' in s&&s.pages.length>0)
export function parseIndex(raw:unknown):Collection{
  const result=definition.safeParse(raw)
  if(!result.success)throw Error('Chỉ mục không hợp lệ.')
  const data=result.data
  const {sources,lessons}=data
  for(const ids of [sources.map(s=>s.id),lessons.map(l=>l.id),lessons.map(l=>l.lesson),lessons.map(l=>l.hash)])
    check(new Set(ids).size===ids.length)
  if(data.mode==='knowledge'){
    for(const [i,l] of lessons.entries())
      check(l.number===i+1&&l.origins.every(o=>data.sources.some(s=>s.id===o.source&&(!o.start||o.start<=s.totalPages))))
  }else{
    for(const s of data.sources)check(s.toc<=s.pages.length&&s.pages.every((p,i)=>p.number===i+1))
    for(const [i,l] of lessons.entries())
      check(l.number===i+1&&l.origins.every(o=>data.sources.some(s=>s.id===o.source&&(!o.start||o.start<=s.pages.length))))
  }
  return data
}
const marker=typeof document==='undefined'?null:document.querySelector<HTMLMetaElement>('meta[name="jpd-library"]')
export const signal=marker?.content
export const online=marker?.hasAttribute('data-pages')===true
const check=(ok:boolean)=>{if(!ok)throw Error('Sai chỉ mục, mã trùng hoặc sai phiên bản.')}
class DownloadError extends Error {}
function explanation(name:string,e:unknown){
  return e instanceof DownloadError?'Không thể tải '+name+'.':name+' không qua xác minh.'
}
async function load(path:string,hash:string,size?:number,retry=false){
  const resource=online?'./course/'+path+'?v='+hash:'/bundle/'+path
  let response:Response
  try{
    response=await fetch(resource,{mode:'same-origin',redirect:'error',cache:online&&!retry?'default':'no-store',signal:AbortSignal.timeout(online?45000:15000)})
  }catch{throw new DownloadError()}
  if(response.status===409)throw Error('Sai băm hoặc kích thước.')
  if(!response.ok)throw new DownloadError()
  const limit=size??1048576
  if(!response.headers.has('Content-Encoding'))check(Number(response.headers.get('Content-Length'))<=limit)
  const raw=await response.arrayBuffer().catch(()=>{throw new DownloadError()})
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',raw))
  if(raw.byteLength>(size??limit)||size&&raw.byteLength!==size||Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('')!==hash)
    throw Error('Sai băm hoặc kích thước.')
  return raw
}
export async function index(retry=false){
  if(!signal)return
  const raw=await load(online?'index.json':'index',signal,undefined,retry)
  return parseIndex(JSON.parse(new TextDecoder().decode(raw)))
}
export const pageBytes=(id:string,p:LegacyCollection['sources'][number]['pages'][number])=>{
  if(online)throw Error('Bản web không kèm ảnh trang sách.')
  return load('page/'+id+'/'+p.number,p.sha256,p.bytes)
}
export function problem(e:unknown){
  return e instanceof Error&&e.constructor===Error?e.message:'Kiểm tra kết nối rồi thử lại.'
}
export async function includedFile(l:Lesson,retry=false){
  const name=String(l.number).padStart(2,'0')
  try{
    const raw=await load(online?'books/'+name+'.json':'pack/'+name,l.sha256,l.bytes,retry)
    const file=new File([raw],name+'.json',{type:'application/json'})
    const pack=await packFile(file)
    check(pack.deckId===l.id&&pack.datasetVersion===l.version&&pack.lesson===l.lesson)
    const plan=await changes(pack)
    check(plan.hash===l.hash)
    // Stable identity for the first revision, shared even across racing tabs.
    const stamp=l.hash.slice(0,32).replace(/^(.{8})(.{4}).(.{3}).(.{3})(.+)$/,'$1-$2-8$3-8$4-$5')
    return {file,book:{...plan.resolve({}),stamp}}
  }catch(e){throw Error(explanation('Bài '+l.number,e))}
}
export async function available(books:Book[],progress?:(done:number,total:number)=>void,retry=false){
  const extra:Book[]=[],issues:string[]=[]
  try{
    const library=await index(retry)
    if(library){
      const missing=library.lessons.filter(l=>!books.some(b=>b.id===l.id))
      progress?.(0,missing.length)
      for(let i=0;i<missing.length;i+=4){
        const pool=await Promise.allSettled(missing.slice(i,i+4).map(l=>includedFile(l,retry)))
        progress?.(i+pool.length,missing.length)
        for(const result of pool){
          if(result.status==='fulfilled')extra.push(result.value.book)
          else issues.push(problem(result.reason))
        }
      }
    }
    return {library,extra:issues.length?[]:extra,issues}
  }catch(e){return {library:undefined,extra,issues:[explanation('chỉ mục học liệu',e)]}}
}
