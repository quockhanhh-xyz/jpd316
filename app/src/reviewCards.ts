import {initial,type Deck,type Place,type Item} from './model.ts'
import {revision,type Bank,type Question} from './demo/drills.ts'

export const labelsSrs={meaning:'Nghĩa Nhật → Việt',reverse:'Nhớ từ Việt → Nhật',reading:'Cách đọc cả từ',writing:'Viết mặt chữ',part:'Âm trong từ ghép',use:'Chức năng mẫu câu',gap:'Điền mẫu câu'}
export type SkillSrs=keyof typeof labelsSrs
export type Template={
  family?:string,hidden?:boolean,duplicate?:boolean,blocked?:boolean,deckTitle?:string,id:string,item:Item,skill:SkillSrs,direction:string,semantic:string,version:string,
  question:string,source:string,places:Place[],front:string,task:string,answer:string,why:string,
  reading:string,term:string,meaning:string
}
export type Templates=Map<string,Template>
export function cardKey(q:Question,skill:SkillSrs,direction:string,compound?:string){
  if(!q.senseId||!q.itemId||!q.deckId||!direction||skill==='part'&&!compound)throw Error('Thiếu mã nghĩa')
  return [q.deckId,q.itemId,q.senseId,direction,skill,...(compound?[compound]:[])].join('/')
}
export function templates(d:Deck,bank:Bank){
  const result:Templates=new Map()
  const excluded:{q:Question,reason:string}[]=[]
  for(const q of bank){
    if(!q.approved||q.skill==='story'||q.answers.length!==1||!q.anchor||!q.senseId){
      excluded.push({q,reason:q.skill==='story'?'Đọc hiểu cần toàn bộ hội thoại. Chỉ luyện tự do.':'Chưa duyệt hoặc chưa có một đáp án rõ.'})
      continue
    }
    const item=d.items.find(x=>x.id===q.itemId&&x.senseId===q.senseId)
    const target=d.lesson.activity.dialogue.find(x=>x.id===q.sentence)?.parts.find(p=>p.occurrence===q.anchor)
    const term=d.items.find(x=>x.id===target?.item)
    if(!item||!term||!term.senseId||q.version!==revision||q.source!==d.source){
      excluded.push({q,reason:'Thiếu định danh, phiên bản hoặc nguồn.'})
      continue
    }
    const places=d.lesson.activity.dialogue.flatMap(s=>s.parts.filter(p=>p.item===term.id&&p.occurrence)
      .map(p=>({...initial(d),sentence:s.id,anchor:p.occurrence,offset:p.offset??0})))
    places.sort((a,b)=>Number(b.anchor===q.anchor)-Number(a.anchor===q.anchor))
    const meaning=term.id==='west'?'cửa Tây của ga':term.id==='east'?'cửa Đông của ga':term.vi
    const define=(skill:SkillSrs,direction:string,front:string,task:string,answer:string)=>{
      const id=cardKey(q,skill,direction,skill==='part'?term.senseId:undefined)
      // Semantic revisions are editorial IDs. Copy edits and new anchors do not change them.
      const semantic=item.senseId+'/v1/'+term.senseId
      if(!places.length||!answer||!front||!task||!q.why||result.has(id))throw Error('Mẫu thẻ trùng hoặc thiếu dữ kiện')
      result.set(id,{id,item,skill,direction,semantic,question:q.id,version:d.datasetVersion+'/'+revision,
        source:q.source,places,front,task,answer,why:q.why,reading:term.kana,meaning,term:term.ja})
    }
    switch(q.skill){
      case 'meaning':
        define('meaning','ja-vi',item.ja,'Từ này có nghĩa gì trong cuộc hẹn ở ga?',meaning)
        define('reverse','vi-ja',meaning,'Nhớ từ tiếng Nhật đã dùng trong đoạn hẹn gặp ở ga.',item.ja)
        break
      case 'reading':define('reading','ja-kana',item.ja,item.id==='below'?
        'Đọc riêng từ chỉ vị trí trong 時計の下. Thử viết bằng kana.':
        'Đọc cả từ trong tình huống hẹn gặp ở ga. Thử viết bằng kana.',q.answers[0]);break
      case 'writing':define('writing','kana-kanji',item.kana+' · '+meaning,q.task,q.answers[0]);break
      case 'part':define('part','ja-kana',term.ja,'Chỉ đọc chữ '+item.ja+' trong từ này bằng kana.',q.answers[0]);break
      case 'use':define('use','pattern-intent',item.ja,'Mẫu này diễn đạt ý định gì khi hẹn gặp?',
        item.id==='suggestion'?'Đề xuất cùng chọn địa điểm mới.':'Xác nhận lại điều đã thống nhất.');break
      case 'gap':define('gap','completion',q.prompt,item.id==='suggestion'?
        'Mai đề nghị đổi chỗ, hai người chưa chốt. Điền phần thiếu bằng mẫu đề xuất lịch sự đã học.':
        'Haru nhắc lại chỗ hẹn đã chốt. Điền đuôi xác nhận lịch sự đã học.',q.answers[0]);break
    }
  }
  return {result,excluded}
}
export const preferred=(t:Template,anchor?:string)=>t.places.find(p=>p.anchor===anchor)??t.places[0]
