import type {Collection} from './included.ts'
import type {StudyModel,Unit} from './pack.ts'

export type LegacyPageMatch={model:StudyModel,lesson?:Collection['lessons'][number],printed:string[],items:Unit[]}
export function resolveLegacyPage(sourceId:string|undefined,pageNum:number,models:StudyModel[],library?:Collection){
  const source=sourceId?library?.sources.find(x=>x.id===sourceId):undefined
  const limit=source?('pages' in source?source.pages.length:source.totalPages):undefined
  const validPage=!!sourceId&&Number.isInteger(pageNum)&&pageNum>=1&&(!limit||pageNum<=limit)
  if(!validPage||!sourceId)return {source,validPage:false,matches:[] as LegacyPageMatch[]}
  const matches:LegacyPageMatch[]=[]
  for(const m of models){
    const pack=m.book.pack
    const src=pack.sources.find(x=>x.id===sourceId)
    const printed=new Set<string>()
    let hit=false
    if(src?.pageMap?.pages){
      for(const pg of src.pageMap.pages){
        const pdf=Array.isArray(pg)?pg[0]:(pg as {pdf?:number}).pdf
        const pr=Array.isArray(pg)?pg[2]:(pg as {printed?:string|number}).printed
        if(pdf===pageNum){hit=true;if(pr!==undefined&&pr!=='')printed.add(String(pr))}
      }
    }
    const items:Unit[]=[]
    for(const u of m.units){
      let matchedUnit=false
      for(const r of u.refs){
        if(r.source!==sourceId)continue
        for(const pl of r.places){
          if(pl.pdf===pageNum){
            hit=true;matchedUnit=true
            if(pl.printed)printed.add(String(pl.printed))
          }
        }
      }
      if(matchedUnit)items.push(u)
    }
    const lesson=library?.lessons.find(l=>l.id===m.deck.id)
    if(lesson?.origins.some(o=>o.source===sourceId&&o.start===pageNum))hit=true
    if(hit)matches.push({model:m,lesson,printed:[...printed],items})
  }
  return {source,validPage:true,matches}
}
