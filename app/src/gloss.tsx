import { HanAnalysis } from './hanAnalysis.tsx'
import { entryNotes,hanName } from './learningText.ts'
import { Annotated } from './annotation.tsx'
import { useBooks } from './bookContext.tsx'
import { Segment,useStudy } from './ui.tsx'
import { formatKanjiReadings } from './studyDisplay.ts'
import type { Pack,StudyModel,Unit } from './pack.ts'

export function Gloss({x,pack,matchedCompound,model}:{x:Unit,pack?:Pack,matchedCompound?:string,model?:StudyModel}){
 const {options:o}=useStudy(),{models}=useBooks()
 const vocabulary=x.kind==='word'||x.kind==='lookup'
 const pos=vocabulary&&x.pos!=='Từ hoặc cụm từ'?x.pos:''
 const sources=model&&models.includes(model)?models:model?[model]:[]
 const reading=o.hanViet&&vocabulary?model?.hanViet(x,{models:sources}):undefined
 const kanji=x.kind==='kanji',grammar=x.kind==='grammar'
 const tip=grammar&&x.ja==='〜において／〜における'?'において chỉ nơi diễn ra hành động. における bổ nghĩa cho danh từ.':''
 const {wordNote,extra}=entryNotes(x,tip)
 const focus=x.compounds.find(c=>c.text===matchedCompound)??x.compounds[0]
 function compound(c:Unit['compounds'][number]){
  return <p key={c.text} className="compoundItem" data-compound={c.text} data-matched-compound={c.text===matchedCompound?'true':undefined}>
  <span lang="ja">{c.parts?.map((s,i)=><Segment key={i} part={s}/>)??c.text}{!c.parts&&o.ruby&&'（'+c.read+'）'}</span>
  {o.vi&&<span>{c.meaning}</span>}</p>
 }
 function example(e:Unit['examples'][number],i:number){
  return <div key={i} className="vExample"><span lang="ja">{e.parts?.map((s,j)=><Segment key={j} part={s}/>)??e.ja}</span>{o.vi&&<p>{e.vi}</p>}</div>
 }
 return <div key={x.id} className={'gloss vEntry '+(grammar?'vPattern':kanji?'vLetter':vocabulary?'vWord':'')}>
 <div className="vDefinition">
 <div className="vHeadword">
 <h2 lang="ja">{x.ja}</h2>
 {reading&&<p className="vHanLine" lang="vi">{reading.text}</p>}
 {o.ruby&&x.kana&&x.kana!==x.ja&&<p lang="ja" className="reading">{x.kana}</p>}
 </div>
 {o.vi&&x.vi&&<h3 className="glossMeaning">{x.vi}</h3>}
 {(pos||reading)&&<div className="vWordMeta">
   {pos&&<span className="vPos">{pos}</span>}
   {reading&&<HanAnalysis key={model?.book.stamp} word={x} reading={reading} models={sources}
     renderCard={(unit,source)=><Gloss x={unit} pack={source.book.pack}/>}/>}
 </div>}
 {kanji&&<>{o.vi&&hanName(x.han)&&<p>Âm Hán Việt · {hanName(x.han)}</p>}{o.ruby&&formatKanjiReadings(x).map(r=><p key={r.label}>{r.label}{' '}<span lang="ja">{r.value}</span></p>)}</>}
 {grammar&&x.forms.map(f=><p key={f} lang="ja" className="vForm">{f}</p>)}
 {x.kind==='word'&&x.usage&&<p className="vUsage">Cụm dùng · <span lang="ja">{x.usage}</span></p>}
 {tip&&o.vi&&<p>{tip}</p>}
 {focus&&compound(focus)}
 </div>
 <div className="vIllustration">
 {!focus&&x.examples.slice(0,1).map(example)}
 {o.vi&&wordNote&&<p className="vWordNote"><Annotated text={wordNote} pack={pack}/></p>}
 </div>
 {(kanji||x.examples.length>Number(!focus)||o.vi&&extra.length>0||x.wrong)&&<details>
 <summary>Xem thêm</summary>
 {kanji&&<p>Bộ {x.radical} · {x.strokes} nét</p>}
 {x.compounds.filter(c=>c!==focus).map(compound)}
 {x.examples.slice(Number(!focus)).map(example)}
 {o.vi&&extra.map(t=><p key={t}><Annotated text={t} pack={pack}/></p>)}
 {x.wrong&&<p>Tránh dùng <del lang="ja">{x.wrong}</del></p>}
 {x.right&&<p>Nên dùng <b lang="ja">{x.right}</b></p>}
 </details>}
 </div>
}
