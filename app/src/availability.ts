// One policy for the shelf, entry, search, practice, review and direct links.
// A downloaded subset cannot be opened before the entire missing batch passes.
export type Access='loading'|'ready'|'missing'|'saved-only'|'read-error'|'write-error'
export function availability(loaded:boolean,stored:number,issues:number,failure?:'read-error'|'write-error'):Access{
  if(failure)return failure
  if(!loaded)return 'loading'
  if(!issues)return 'ready'
  return stored?'saved-only':'missing'
}
type Identified={id:string}
export function usable<T extends Identified>(access:Access,stored:T[],extra:T[]){
  if(access!=='ready')return stored
  const ids=new Set(stored.map(x=>x.id))
  return [...stored,...extra.filter(x=>!ids.has(x.id))]
}
export function hasSources(ids:string[],books:readonly Identified[]){
  return ids.length>0&&ids.every(id=>books.some(book=>book.id===id))
}
export function needsCourse(access:Access,pathname:string,books:readonly Identified[]){
  if(access==='ready')return false
  if(['/import','/data','/settings','/review/backup','/review/settings'].includes(pathname))return false
  if(!books.length)return true
  const [,section,id]=pathname.split('/')
  return !!id&&['study','practice','errors'].includes(section)&&id!=='run'&&!hasSources([id],books)
}
