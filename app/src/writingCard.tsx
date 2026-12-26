import {useState,type ReactNode} from 'react'
import {Keyboard,Lightbulb} from 'lucide-react'
import type {Question} from './demo/drills.ts'
import {kanaPreview,normalize} from './grade.ts'

export const writingLabel=(q:Question)=>q.rule==='vietnamese'?'Nhật → Việt':(q.rule==='kana'||q.rule==='japanese')?'Việt → Nhật':q.rule==='kanji'?'Viết Kanji':q.rule==='pattern'?'Điền mẫu câu':'Luyện viết'
export const writingPlaceholder=(q:Question)=>q.rule==='vietnamese'?'Có thể gõ không dấu':q.rule==='kana'?'Gõ kana hoặc romaji':
  q.rule==='japanese'?'Gõ từ Nhật, kana hoặc romaji':q.rule==='kanji'?'Nhập từ có Kanji':'Nhập mẫu câu'

export function WritingCard({q,draft,ask,retry,star,submit,hintFocus,input,feedback,sound,next,skip}:{
  q:Question,draft:string,ask:boolean,retry:boolean,star:ReactNode,submit:()=>void,hintFocus:()=>void,
  input:ReactNode,sound:ReactNode,feedback:ReactNode,next:ReactNode,skip:ReactNode
}){
  const [hints,reveal]=useState(0)
  const vi=q.rule==='vietnamese',jp=q.rule==='japanese',kana=q.rule==='kana'
  const [front,...sub]=q.writtenFrom?q.prompt.split(' · '):[q.prompt]
  const secondary=sub.join(' · ')
  const answer=vi?q.answers[0].split(',')[0]:kana?normalize(q.answers[0],true):q.answers[0]
  const chars=Array.from(answer.replaceAll('〜',''))
  const count=chars.filter(c=>c.trim()).length
  let shown=0
  const preview=(jp||kana)&&ask?kanaPreview(draft):''
  return <section className="card questionCard writeCard" aria-label="Luyện viết">
    <div className="questionBody">
      <div className="writeHead">
        <span>{writingLabel(q)}{retry?' · Thử lại':''}</span>{star}
      </div>
      <div className="writeCenter">
        <h1 className={'writeFront'+(front.length>10?' longer':'')} lang={jp?'vi':'ja'}>{front}</h1>{!ask&&sound}
        {secondary&&<p className="writeSub" lang={vi?'ja':'vi'}>{secondary}</p>}
        {ask&&<p className="task">{q.task}</p>}
        {ask?<>
          <div className="writeHints" lang={vi?'vi':'ja'} aria-live="polite" aria-atomic="true">
            {chars.map((c,i)=>!c.trim()?<span className="wordGap" key={i}/>:<span key={i}>{++shown<=hints?c:''}</span>)}
          </div>
          {input}
          {preview&&<output className="kanaPreview" lang="ja">{preview}</output>}
          <div className="runNav">
            <button type="button" className="writeHintBtn" disabled={hints>=count}
              onClick={()=>{reveal(hints+1);hintFocus()}}><Lightbulb size={18}/>Gợi ý ({hints}/{count})</button>
            <button type="button" className="primary" disabled={!draft.trim()} onClick={submit}><Keyboard size={19}/>Kiểm tra</button>
          </div>
        </>:feedback}
      </div>
    </div>
    <div className="writeFoot">
      {ask?<>{skip}<span>Nhấn <kbd>Enter</kbd> để kiểm tra</span></>:next}
    </div>
  </section>
}
