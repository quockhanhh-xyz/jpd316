import {pageKeys,pageMap} from './pageMap.ts'
import { z } from 'zod'
import {fold} from './model.ts'

const text=z.string().trim().min(1).max(4000)
const key=z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,99}$/)
const positive=z.number().int().positive()
const location=z.object({source:key,pdf:positive,side:z.enum(['left','right','whole']),
  printed:z.union([positive,z.string().regex(/^[ivxlcdm]+$/i),z.null()]),zone:z.string().max(600)})
const source=z.object({pageMap:pageMap.optional(),file:text,title:text,pdfPages:positive,layout:z.enum(['single','spread']),
  edition:text,sha256:z.string().regex(/^[0-9a-f]{64}$/i),blank:z.array(positive).optional(),
  pdfByPrintedPage:z.array(positive).optional(),footerOnly:z.array(positive).optional()})
const record=z.object({id:key,type:key,list:key,lesson:positive,group:z.number().int().nonnegative(),order:positive,
  ja:text,vi:text,lookup:text.optional(),activities:z.array(key).optional(),senseId:key,locations:z.array(location).min(1).max(100),related:z.array(key).optional(),
  origin:text,glossOrigin:text,transcription:z.enum(['pending','visual','excluded']),reviewEligible:z.boolean(),
  note:z.string(),reading:text.optional(),connections:z.array(text).optional(),context:z.object({ja:text,kana:text}).optional()})
const counts=z.array(z.number().int().nonnegative()).max(100)
const config=z.strictObject({opening:counts.optional(),wordLists:z.array(key).min(1),activities:z.array(key).optional(),end:z.array(counts).optional(),
  grammar:counts.optional(),kanji:counts.optional(),read:counts.optional(),workbook:z.array(positive).optional(),footer:z.array(positive).optional()})
const schema=z.object({schemaVersion:z.literal(1),datasetVersion:text,lesson:positive,private:z.literal(true),
  config:config.optional(),sources:z.record(key,source),lists:z.record(key,z.object({name:text,expected:z.number().int().nonnegative().nullable()})),
  items:z.array(record).min(1).max(15000),
  path:z.object({from:key,via:key,targets:z.array(key).min(1),reviewEligible:z.boolean()}).optional()})
export type Catalog=z.infer<typeof schema>
export type Row=Catalog['items'][number]
export const wordLists=new Set('notice invite weather intro traits extra end task gloss'.split(' '))
export const LIMIT=5*1024*1024
export function parseCatalog(input:unknown):Catalog {
  if(input&&typeof input==='object'&&'format' in input)throw Error(input.format==='jpd316-progress'?'Hãy chọn Sao lưu và phục hồi.':'Hãy chọn Nhập bộ học liệu.')
  if(!input || typeof input!=='object'||!('schemaVersion' in input)||input.schemaVersion!==1)
    throw Error('Phiên bản danh mục chưa được hỗ trợ. Cần schemaVersion 1.')
  const parsed=schema.safeParse(input)
  if(!parsed.success)throw Error('Thiếu trường bắt buộc hoặc sai kiểu dữ liệu trong danh mục riêng.')
  const data=parsed.data
  if(data.config){
    if(data.config.opening){
      const c=data.config
      for(const [key,list] of [['end',c.end?.map(row=>row.reduce((a,b)=>a+b,0))],['kanji',c.kanji],['read',c.read],['grammar',c.grammar]] as const){
        if(!list)continue
        const groups=[key==='end'?c.opening!.reduce((a,b)=>a+b,0):0,...list]
        const rows=data.items.filter(x=>x.list===key)
        if(rows.some(x=>x.group>=groups.length)||groups.some((n,i)=>n!==rows.filter(x=>x.group===i).length))throw Error('Sai số mục của nhóm '+key)
      }
    }
    const names=data.config.wordLists
    if(new Set(names).size!==names.length||names.some(k=>!Object.hasOwn(data.lists,k)||!data.items.some(r=>r.list===k)))throw Error('Nhóm từ trong cấu hình không tồn tại hoặc bị lặp.')
  }
  const ids=new Set(data.items.map(x=>x.id))
  if(ids.size!==data.items.length)throw Error('Danh mục có ID trùng.')
  const path=data.path
  if(path && [path.from,path.via,...path.targets].some(id=>!ids.has(id)))throw Error('Liên kết minh họa bị hỏng.')
  const orders=new Map<string,Set<number>>()
  const offsets=new Map<string,number>()
  const addresses=new Set<string>()
  const invalid=(n:number,src:z.infer<typeof source>)=>n>src.pdfPages||src.blank?.includes(n)
  const pages=new Map<string,Set<string>>()
  for(const [k,s] of Object.entries(data.sources)){
    const keys=pageKeys(s.pageMap,s.pdfPages,s.layout==='single')
    if(keys)pages.set(k,keys)
    const map=s.pdfByPrintedPage??[]
    if(!Object.hasOwn(data.sources,k)||[...(s.blank??[]),...(s.footerOnly??[])].some(p=>p>s.pdfPages)
        ||map.some((n,i)=>invalid(n,s)||(i>0&&n<=map[i-1])))throw Error('Bảng trang nguồn không hợp lệ.')
  }
  for(const x of data.items){
    const group=[x.list,x.group].join('/')
    const numbers=orders.get(group)??new Set<number>()
    if(x.lesson!==data.lesson||!Object.hasOwn(data.lists,x.list)||numbers.has(x.order)||
        x.related?.some(id=>id===x.id||!ids.has(id)))throw Error('Liên kết, bài hoặc thứ tự nhóm không hợp lệ.')
    numbers.add(x.order)
    orders.set(group,numbers)
    for(const pos of x.locations){
      const src=data.sources[pos.source]
      const address=JSON.stringify([pos.source,pos.pdf,pos.side,x.list,x.group,x.ja,pos.zone])
      if(!Object.hasOwn(data.sources,pos.source)||invalid(pos.pdf,src)||
         addresses.has(address)||pages.has(pos.source)&&!pages.get(pos.source)!.has([pos.pdf,pos.side,pos.printed].join('/'))||
         (src.layout==='single')!==(pos.side==='whole')||
         src.footerOnly?.includes(pos.pdf)||
         (typeof pos.printed==='number' && (src.pdfByPrintedPage
           ? src.pdfByPrintedPage[pos.printed-1]!==pos.pdf
           : src.layout==='single' && pos.printed>src.pdfPages)))
        throw Error('Nguồn, trang hoặc bên của vị trí không hợp lệ.')
      if(!pages.has(pos.source)&&src.layout==='spread'&&typeof pos.printed==='number'){
        const delta=pos.printed-2*pos.pdf-Number(pos.side==='right')
        if(delta%2 || (offsets.has(pos.source)&&offsets.get(pos.source)!==delta))
          throw Error('Trang in không khớp với bên của trang đôi.')
        offsets.set(pos.source,delta)
      }
      addresses.add(address)
    }
  }
  for(const numbers of orders.values()){
    if(Math.max(...numbers)!==numbers.size)throw Error('Thứ tự trong nhóm không liên tục.')
  }
  return data
}
export async function readCatalog(file:File){
  if(file.size>LIMIT)throw Error('Tệp quá lớn. Hãy chọn tệp JSON tối đa 5 MiB.')
  if(!/\.json$/i.test(file.name))throw Error('Chỉ chọn tệp có đuôi .json.')
  let input:unknown
  try{input=JSON.parse((await file.text()).replace(/^\uFEFF/,''))}
  catch{throw Error('Không đọc được JSON. Hãy kiểm tra nội dung tệp.')}
  return parseCatalog(input)
}
export const vocabulary=(data:Catalog)=>{const names=data.config?new Set(data.config.wordLists):wordLists;return totals(data.items.filter(x=>names.has(x.list)))}
export function totals(rows:Row[]){
  return {count:rows.length,locations:rows.reduce((n,x)=>n+x.locations.length,0),
    eligible:rows.filter(x=>x.reviewEligible).length,senses:new Set(rows.map(x=>x.senseId)).size}
}
export function filterRows(data:Catalog,source:string,kind:string,list:string,q:string){
  const term=fold(q)
  return data.items.filter(x=>(!source||x.locations.some(p=>p.source===source))&&
    (!kind||kind===x.type)&&(!list||x.list===list)&&[x.ja,x.vi,x.reading??'',x.id].some(t=>fold(t).includes(term)))
}
