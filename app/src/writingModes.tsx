import type {Filter} from './drillPlan.ts'

const main=[
  ['toJa','Việt → Nhật','Gõ cách đọc bằng kana theo nghĩa và chữ Nhật. Từ chỉ có kana sẽ ẩn chữ Nhật.'],
  ['toVi','Nhật → Việt','Nhìn từ và cách đọc, gõ một nghĩa đã học. Có thể gõ không dấu.'],
  ['parallel','Song song','Luân phiên gõ cách đọc và nghĩa Việt. Mỗi từ có hai lượt, mỗi chiều một lượt.'],
  ['writing','Cách đọc → Kanji','Nhìn cách đọc và nghĩa, viết từ có Kanji.']
] as const
const other=[
  ['all','Tổng hợp'],['meaning','Nghĩa Việt → Viết từ Nhật (ẩn chữ Nhật)'],['reading','Gõ cách đọc bằng kana'],
  ['part','Âm trong từ ghép'],['gap','Điền mẫu câu']
] as const

export function WritingModes({skill,onChange}:{skill:Filter['skill'],onChange:(s:Filter['skill'])=>void}){
  const active=main.find(([k])=>k===skill)
  return <fieldset className="writeModes">
    <legend>Chiều luyện viết</legend>
    <div>{main.map(([k,label])=><button type="button" key={k} aria-pressed={skill===k} onClick={()=>onChange(k)}>{label}</button>)}</div>
    {active&&<p className="muted">{active[2]}</p>}
    <select aria-label="Dạng viết khác" value={active?'':skill} onChange={e=>onChange(e.target.value as Filter['skill'])}>
      <option value="" disabled>Dạng viết khác</option>
      {other.map(([k,label])=><option key={k} value={k}>{label}</option>)}
    </select>
  </fieldset>
}
