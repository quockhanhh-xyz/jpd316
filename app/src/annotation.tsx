import {useBooks} from './bookContext.tsx'
import {useStudy,Segment} from './ui.tsx'
import type {Pack} from './pack.ts'

// Select annotations only by exact text from the same source pack.
export function Annotated({text,pack,id}:{text:string,pack?:Pack,id?:string}){
  const {options,deck}=useStudy()
  const {models}=useBooks()
  const source=pack??models.find(m=>m.book.id===(id??deck.id))?.book.pack
  const entry=options.ruby&&source?.annotations?.find(e=>e.text===text)
  if(!entry)return <>{text}</>
  return <span className="annotated">{entry.parts.map((part,i)=><Segment key={i} part={part}/>)}</span>
}
