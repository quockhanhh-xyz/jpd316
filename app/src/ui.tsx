import {createContext, useContext, useRef} from 'react'
import {BookOpenText, MessagesSquare, Braces, Languages, Search, X, ArrowRight} from 'lucide-react'
import type {Deck,Item,Line,Part,Place,Tab} from './model.ts'
import {initial,url} from './model.ts'
import type {Options} from './storage.ts'
import {Link} from 'react-router-dom'

export type StorageFeedback={kind:'saved'|'error',text:string,at:number}
export type Session={deck:Deck, options:Options, toggle:(key:keyof Options)=>void, saved?:Place,
  remember:(place:Place)=>void, positions:Map<string,Place>, storageFeedback?:StorageFeedback, storageDenied?:boolean}
export const Context=createContext<Session|null>(null)
export function useStudy(){return useContext(Context)!}
export const labels={
  scene:{jp:'テーマ',vi:'Chủ đề',Icon:MessagesSquare},
  word:{jp:'語彙',vi:'Từ vựng',Icon:BookOpenText},
  grammar:{jp:'文法',vi:'Ngữ pháp',Icon:Braces},
  kanji:{jp:'漢字',vi:'Kanji',Icon:Languages}
}
export function summary(deck:Deck,tab:Tab){
  const count=deck.items.filter(i=>i.kind===tab).length
  return tab==='scene'?deck.lesson.activity.dialogue.length+' tin nhắn':count+({word:' từ và cụm từ',grammar:' mẫu câu',kanji:' chữ Hán'}[tab])
}
export function Segment({part}:{part:Part}){
  const {options}=useStudy()
  return <>{(part.segments??[part]).map((p,i)=>options.ruby&&p.kana?<ruby key={i}>{p.text}<rt>{p.kana}</rt></ruby>:p.text)}</>
}
export function Example({line}:{line:Line}){
  const {options}=useStudy()
  return <div className="example"><p className="ja" lang="ja">{line.parts.map((part,i)=><Segment key={i} part={part}/>)}</p>
    {options.vi&&<p className="translation">{line.vi}</p>}</div>
}
export function Headword({entry:x}:{entry:Item}){
  const {options}=useStudy()
  return <><strong lang="ja">{x.ja}</strong>{options.ruby&&x.ja!==x.kana&&<span lang="ja" className="reading">{x.kana}</span>}</>
}
export function SearchBox({q,set}:{q:string,set:(q:string)=>void}){
  const inputRef=useRef<HTMLInputElement>(null)
  return <div className="search flex items-center gap-2"><Search size={18}/><input ref={inputRef} type="search" placeholder="Tìm chữ Nhật, kana, nghĩa Việt…" aria-label="Tìm kiếm" value={q} onChange={e=>set(e.target.value)}/>
    {q&&<button type="button" onClick={()=>{set('');inputRef.current?.focus()}} aria-label="Xóa tìm kiếm"><X size={16}/></button>}</div>
}
export function Continue({reset=false}:{reset?:boolean}){
  const {deck,saved}=useStudy()
  return <Link className={reset?'textlink':'primary'} to={url(reset?initial(deck):saved??initial(deck))} state={{resume:!reset}}>
    {reset?'Đọc từ đầu':saved?'Tiếp tục học':'Vào học thử'}{!reset&&<ArrowRight size={19}/>}</Link>
}
export function OptionSwitch({name,label}:{name:keyof Options,label:string}){
  const {options,toggle}=useStudy()
  return <button className="switch" type="button" role="switch" disabled={name==='hanVietInList'&&!options.hanViet} aria-label={label} aria-checked={options[name]} onClick={()=>toggle(name)}><span/></button>
}
