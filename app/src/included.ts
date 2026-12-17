import {z} from 'zod'
import {packFile,type Book} from './pack.ts'
import {changes} from './books.ts'

const sum=z.string().regex(/^[a-f0-9]{64}$/)
const key=z.string().regex(/^[a-z0-9-]+$/)
const positive=z.int().positive()
const asset={number:positive,bytes:positive.max(12*1024*1024),sha256:sum}
const definition=z.object({
  version:z.string(),sources:z.array(z.object({
    id:key,title:z.string(),ja:z.string(),note:z.string(),toc:positive,sha256:sum,
    pages:z.array(z.object({...asset,label:z.string(),width:positive,height:positive})).nonempty()
  })).nonempty(),
  lessons:z.array(z.object({...asset,id:key,lesson:key,version:z.string(),hash:sum,ja:z.string(),vi:z.string(),
    origins:z.array(z.object({source:key,title:z.string().optional(),start:positive.optional(),status:z.string(),detail:z.string()}))
  })).nonempty().max(20)
})
export type Collection=z.infer<typeof definition>
type Lesson=Collection['lessons'][number]
const marker=document.querySelector<HTMLMetaElement>('meta[name="jpd-library"]')
export const signal=marker?.content
export const online=marker?.hasAttribute('data-pages')===true
const check=(ok:boolean)=>{if(!ok)throw Error('Sai chỉ mục, mã trùng hoặc sai phiên bản.')}
async function load(path:string,hash:string,size?:number){
  const resource=online?'./course/'+path+'?v='+hash:'/bundle/'+path
  const response=await fetch(resource,{mode:'same-origin',redirect:'error',cache:online?'default':'no-store',signal:AbortSignal.timeout(online?45000:15000)})
  if(!response.ok)throw Error(response.status===409?'Sai băm hoặc kích thước.':'Không tải được học liệu. Hãy thử lại.')
  const limit=size??1048576
  if(!response.headers.has('Content-Encoding'))check(Number(response.headers.get('Content-Length'))<=limit)
  const raw=await response.arrayBuffer()
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',raw))
  if(raw.byteLength>(size??limit)||size&&raw.byteLength!==size||Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('')!==hash)
    throw Error('Sai băm hoặc kích thước.')
  return raw
}
export async function index(){
  if(!signal)return
  const raw=await load(online?'index.json':'index',signal)
  const result=definition.safeParse(JSON.parse(new TextDecoder().decode(raw)))
  if(!result.success)throw Error('Chỉ mục không hợp lệ.')
  const {sources,lessons}=result.data
  for(const ids of [sources.map(s=>s.id),lessons.map(l=>l.id),lessons.map(l=>l.lesson),lessons.map(l=>l.hash)])
    check(new Set(ids).size===ids.length)
  for(const s of sources)check(s.toc<=s.pages.length&&s.pages.every((p,i)=>p.number===i+1))
  for(const [i,l] of lessons.entries())check(l.number===i+1&&l.origins.every(o=>sources.some(s=>s.id===o.source&&(!o.start||o.start<=s.pages.length))))
  return result.data
}
export const pageBytes=(id:string,p:Collection['sources'][number]['pages'][number])=>load(online?'pages/'+id+p.number+'.jpg':'page/'+id+'/'+p.number,p.sha256,p.bytes)
export function problem(e:unknown){
  return e instanceof Error&&e.constructor===Error?e.message:'Kiểm tra kết nối rồi thử lại.'
}
export async function includedFile(l:Lesson){
  const name=String(l.number).padStart(2,'0')
  try{
    const raw=await load(online?'books/'+name+'.json':'pack/'+name,l.sha256,l.bytes)
    const file=new File([raw],name+'.json',{type:'application/json'})
    const pack=await packFile(file)
    check(pack.deckId===l.id&&pack.datasetVersion===l.version&&pack.lesson===l.lesson)
    const plan=await changes(pack)
    check(plan.hash===l.hash)
    // Stable identity for the first revision, shared even across racing tabs.
    const stamp=l.hash.slice(0,32).replace(/^(.{8})(.{4}).(.{3}).(.{3})(.+)$/,'$1-$2-8$3-8$4-$5')
    return {file,book:{...plan.resolve({}),stamp}}
  }catch(e){throw Error('Bài '+name+' · '+problem(e))}
}
export async function available(books:Book[],progress?:(done:number,total:number)=>void){
  const extra:Book[]=[],issues:string[]=[]
  try{
    const library=await index()
    if(library){
      const missing=library.lessons.filter(l=>!books.some(b=>b.id===l.id))
      progress?.(0,missing.length)
      for(let i=0;i<missing.length;i+=4){
        const pool=await Promise.allSettled(missing.slice(i,i+4).map(includedFile))
        progress?.(i+pool.length,missing.length)
        for(const result of pool){
          if(result.status==='fulfilled')extra.push(result.value.book)
          else issues.push(problem(result.reason))
        }
      }
    }
    return {library,extra,issues}
  }catch(e){return {library:undefined,extra,issues:['Chỉ mục sách · '+problem(e)]}}
}
