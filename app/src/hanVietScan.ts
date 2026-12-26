import type {Pack} from './pack.ts'

const ideograph=/^\p{Unified_Ideograph}$/u
const selector=/^\p{Variation_Selector}$/u
const compatibility=/^[\uF900-\uFAFF\u{2F800}-\u{2FA1F}]$/u
export type HanPosition={
  glyph:string, key:string, start:number, end:number, index:number, repeatOf?:number
}

// UTF-16 bounds for slice(), plus code-point index. Never normalize the source
// string or fold arbitrary symbols (e.g. ㍿) into new learner-visible characters.
export function hanPositions(ja:string):HanPosition[]|undefined{
  const parts:HanPosition[]=[]
  let end=0,index=-1
  for(const glyph of ja){
    const start=end,prev=parts.at(-1)
    end+=glyph.length
    index++
    if(selector.test(glyph)){
      if(prev?.end===start){prev.glyph+=glyph;prev.end=end}
      continue
    }
    if(glyph==='々'){
      if(prev?.end!==start||prev.repeatOf!==undefined)return
      parts.push({glyph,key:prev.key,start,end,index,repeatOf:parts.length-1})
      continue
    }
    const key=compatibility.test(glyph)?glyph.normalize('NFKC'):glyph
    if(ideograph.test(key))parts.push({glyph,key,start,end,index})
    else if(compatibility.test(glyph))return
  }
  return parts
}

// Secondary order guard for the ordinal table. Book.hash is still the original
// SHA-256 of the canonical pack, verified by the import and restore paths.
export function hanIdentity(pack:Pack){
  return JSON.stringify(pack.items.map(u=>[u.id,u.sense,u.kind,u.ja,u.kana,u.vi,u.han]))
}
