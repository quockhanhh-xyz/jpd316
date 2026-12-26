import {z} from 'zod'
import type {Deck,Place} from '../model.ts'
import {initial} from '../model.ts'
import {normalize} from '../grade.ts'

export const revision='station-03.1'
export const subjects={word:'Từ vựng',grammar:'Ngữ pháp',kanji:'Kanji',story:'Đọc hiểu'}
export const skills={meaning:'Nghĩa từ',reading:'Cách đọc',writing:'Viết Kanji',use:'Chọn mẫu câu',gap:'Điền mẫu câu',part:'Âm trong từ ghép',story:'Đọc hiểu'}
const value=z.string().trim().min(1)
const id=value.regex(/^[a-z][a-z0-9-]*$/)
const definition=z.object({
  id,version:value,deckId:id,itemId:id,senseId:id.optional(),activity:id,
  group:z.enum(['word','grammar','kanji','story']),skill:z.enum(['meaning','reading','writing','use','gap','part','story']),
  direction:z.enum(['ja-vi','vi-ja','ja-kana','context','completion']),
  form:z.enum(['choice','type']),rule:z.enum(['kana','kanji','pattern','choice']),
  sentence:id,anchor:id.optional(),related:z.array(id).min(1),source:z.literal('original'),
  prompt:value,task:value,answers:z.array(value).min(1),why:value,
  options:z.array(z.object({id,text:value,why:value})).max(4),approved:z.boolean()
})
export type Question=Omit<z.infer<typeof definition>,'source'|'rule'>&{source:string,rule:z.infer<typeof definition>['rule']|'japanese'|'vietnamese',presentation?:'abcd-v1',writtenFrom?:string,localId?:string,section?:number,reverse?:boolean,origins?:Place[],equivalent?:string,signature?:string}
export type Skill=Question['skill']
export type Group=Question['group']
export type Bank=Question[]
export function validateBank(raw:unknown,deck:Deck):Bank{
  const rows=z.array(definition).parse(raw)
  const keys=new Set<string>()
  const a=deck.lesson.activity
  for(const q of rows){
    if(keys.has(q.id))throw Error('Trùng ID câu')
    keys.add(q.id)
    const item=deck.items.find(i=>i.id===q.itemId)
    const line=a.dialogue.find(s=>s.id===q.sentence)
    const part=line?.parts.find(p=>p.occurrence===q.anchor)
    const word=deck.items.find(i=>i.id===part?.item)
    if(q.deckId!==deck.id||q.activity!==a.id||!line||!q.related.includes(q.sentence)||
      q.related.some(k=>!a.dialogue.some(s=>s.id===k))||!deck.sources.some(s=>s.id===q.source)||
      (q.group==='story'?(q.senseId||q.itemId!==a.id||q.skill!=='story'):
      (!q.anchor||!part||!item||item.kind!==q.group||item.senseId!==q.senseId||
       (item.id!==part.item&&!(word?.kind==='word'&&word.kanji.includes(item.id))))))
      throw Error('Sai mục, nghĩa hoặc ngữ cảnh')
    const choices=q.form==='choice'
    if(choices!==(q.rule==='choice')||(!choices&&q.options.length))throw Error('Sai dạng nhập')
    if(new Set(q.options.map(o=>o.id)).size!==q.options.length||
       new Set(q.options.map(o=>o.text.normalize('NFKC').toLowerCase().replace(/\s+/g,' '))).size!==q.options.length)
      throw Error('Trùng phương án')
    if(choices&&(q.options.length<2||q.answers.length!==1||!q.options.some(o=>o.text===q.answers[0])))q.approved=false
    if(q.rule==='kana'&&q.answers.some(k=>!/^[ぁ-ゖー]+$/u.test(normalize(k,true))))throw Error('Đáp án không phải kana')
    if(q.rule==='kanji'&&q.answers.some(k=>!/^\p{Script=Han}+$/u.test(k)))throw Error('Thiếu chữ Hán')
  }
  return rows
}
type Spec=Pick<Question,'id'|'itemId'|'skill'|'sentence'|'prompt'|'task'|'why'|'direction'|'rule'>&
  {answer:string,anchor?:string,choices?:[string,string][],related?:string[]}
const terms:Record<string,[string,string,string,string[]]>={
  eki:['plan','plan-eki-1','駅 là nhà ga. Trong 駅の東口, の nối nhà ga với cửa Đông.',['clock','time-word','meet']],
  east:['plan','plan-east-2','東 là phía đông. 東口 đọc là ひがしぐち. Đây là cửa hẹn ban đầu.',['west','eki','clock']],
  meet:['plan','plan-meet-3','待ち合わせ là cuộc hẹn gặp. Giữ đủ ち và わせ khi đọc まちあわせ.',['time-word','clock','eki']],
  'works-now':['works','works-works-now-2','工事 là công việc thi công. 中 đọc là ちゅう ở đây, chỉ việc đang diễn ra.',['đã thi công xong','sắp thi công','đang mở cửa']],
  west:['suggest','suggest-west-1','口 đứng riêng thường đọc là くち. Trong 西口, く chuyển thành âm đục ぐ, nên 口 đọc là ぐち. Cả từ là にしぐち.',['east','eki','clock']],
  clock:['suggest','suggest-clock-3','時計 là chiếc đồng hồ. Nhớ cách đọc cả từ とけい và giữ âm い ở cuối.',['time-word','meet','eki']],
  below:['suggest','suggest-below-4','Trong 時計の下, 下 chỉ vị trí bên dưới đồng hồ và đọc là した.',['bên trên','phía trước','bên cạnh']],
  'time-word':['time','time-time-word-1','時間 đọc là じかん, chỉ thời gian. Trong tin này, Haru hỏi về giờ hẹn.',['clock','meet','eki']]
}
export function makeBank(deck:Deck){
  const out:Question[]=[]
  const activity=deck.lesson.activity
  const entry=(key:string)=>deck.items.find(i=>i.id===key)!
  function add(spec:Spec){
    const {answer,choices=[],...rest}=spec
    const x=entry(spec.itemId)
    const options=spec.rule==='choice'?[[answer,spec.why],...choices].map(([text,why],i)=>({id:'option-'+i,text,why})):[]
    out.push({...rest,deckId:deck.id,version:revision,source:'original',approved:true,
      group:x?.kind??'story',senseId:x?.senseId,activity:activity.id,form:spec.rule==='choice'?'choice':'type',
      answers:[answer],options,related:spec.related??[spec.sentence]})
  }
  for(const [itemId,[sentence,anchor,why,others]] of Object.entries(terms)){
    const x=entry(itemId)
    const core={itemId,sentence,anchor,why,prompt:x.ja}
    add({...core,id:'meaning-'+itemId,skill:'meaning',direction:'ja-vi',rule:'choice',task:'Chọn nghĩa trong cuộc hẹn ở nhà ga.',answer:x.vi,
      choices:others.map(k=>{
        const y=entry(k)
        return y?[y.vi,'Đây là nghĩa của '+y.ja+'（'+y.kana+'）.']:[k,itemId==='below'?'Vị trí này khác với chỗ đứng ngay dưới đồng hồ.':'中 cho biết việc thi công vẫn đang diễn ra.']
      })})
    add({...core,id:'read-'+itemId,skill:'reading',direction:'ja-kana',rule:'kana',
      task:'Viết cách đọc cả từ bằng hiragana hoặc katakana.',answer:x.kana})
  }
  add({id:'write-west',itemId:'west',skill:'writing',direction:'vi-ja',sentence:'suggest',anchor:'suggest-west-1',
    task:'Viết tên cửa ga bằng hai chữ Kanji.',prompt:'にしぐち · cửa Tây',answer:'西口',rule:'kanji',
    why:'Dùng 西 để chỉ hướng tây, rồi viết 口 để chỉ lối ra. Đề yêu cầu cả hai chữ Kanji.'})
  for(const [itemId,sentence,anchor,choiceTask,context,gap] of [
    ['suggestion','suggest','suggest-suggestion-2','Mai muốn đề xuất một nơi mới, hai người chưa thống nhất. Chọn lời đề nghị.','それなら、西口＿＿。','Điền lời đề nghị cùng chọn cửa Tây bằng dạng phủ định lịch sự của 〜にする và trợ từ nghi vấn.'],
    ['check','confirm','confirm-check-4','Hai người đã chốt chỗ hẹn. Haru muốn nhắc lại để xác nhận. Chọn đuôi câu.','では、明日の午後三時に、西口の時計の下＿＿。','Điền đuôi xác nhận gồm dạng lịch sự của だ và trợ từ cuối câu ね.']
  ]){
    const x=entry(itemId),other=entry(itemId==='suggestion'?'check':'suggestion')
    if(x.kind!=='grammar'||other.kind!=='grammar')throw Error('Thiếu mẫu')
    const core={itemId,sentence,anchor,why:x.nuance,prompt:context}
    add({...core,id:'use-'+itemId,skill:'use',direction:'context',task:choiceTask,rule:'choice',answer:x.kana,
      choices:[[other.kana,other.nuance]]})
    add({...core,id:'gap-'+itemId,skill:'gap',direction:'completion',task:gap+' Chỉ gõ phần trống bằng hiragana.',rule:'pattern',answer:x.kana})
  }
  for(const [itemId,sentence,anchor,compound,answer,why] of [
    ['k-west','suggest','suggest-west-1','西口','にし','Trong にしぐち, phần đầu にし là cách đọc của 西.'],
    ['k-gate','works','works-east-1','東口','ぐち','Cả từ là ひがしぐち. Đề chỉ hỏi 口. Ở đây âm đầu của くち chuyển thành ぐ, nên chỉ viết ぐち.'],
    ['k-east','plan','plan-east-2','東口','ひがし','東口 đọc là ひがしぐち. Phần của 東 là ひがし.']
  ]){
    add({id:'part-'+itemId,itemId,sentence,anchor,skill:'part',direction:'ja-kana',rule:'kana',prompt:compound,
      task:'Chỉ gõ cách đọc của chữ '+entry(itemId).ja+' trong từ này bằng kana.',answer,why})
  }
  function story(key:string,sentence:string,related:string[],task:string,answer:string,why:string,choices:[string,string][]){
    add({id:'story-'+key,itemId:activity.id,skill:'story',sentence,related,task,prompt:'Đọc tin nhắn và chọn một đáp án.',direction:'context',rule:'choice',answer,why,choices})
  }
  story('first','plan',['plan','suggest'],'Trước khi đổi, hai người hẹn ở đâu?','Cửa Đông','Tin đầu nói 駅の東口. Sau đó Mai mới đề nghị cửa Tây.',[
    ['Cửa Tây','Đây là phương án Mai đề xuất sau đó.'],['Cửa Nam','Không có lời hẹn nào ở cửa Nam.']])
  story('why','works',['works','suggest'],'Vì sao hai người cần đổi chỗ hẹn?','Cửa Đông đang thi công','工事中で通れない nghĩa là đang thi công nên không đi qua được.',[
    ['Đồng hồ đang sửa','Đồng hồ được dùng làm mốc hẹn.'],['Tàu bị trễ','Haru nói về lối đi, không đề cập giờ tàu.']])
  story('where','confirm',['plan','suggest','confirm'],'Sau khi đổi, Haru sẽ đứng ở đâu?','Dưới đồng hồ ở cửa Tây','Tin cuối xác nhận 西口の時計の下, chỗ dưới đồng hồ ở cửa Tây.',[
    ['Dưới đồng hồ ở cửa Đông','Cửa Đông là chỗ cũ đang thi công.'],['Cạnh quầy vé cửa Tây','Đúng cửa ga nhưng sai mốc hẹn.']])
  story('when','confirm',['time','same','confirm'],'Theo tin nhắn, cuộc hẹn cuối cùng diễn ra lúc nào?','3 giờ chiều mai','明日の午後三時 là 3 giờ chiều mai. Hai bạn đổi chỗ và giữ nguyên giờ.',[
    ['3 giờ chiều nay','明日 chỉ ngày mai.'],['3 giờ sáng mai','午後 chỉ buổi chiều.']])
  return validateBank(out,deck)
}
export function contextOf(q:Question,deck:Deck,from?:Place):Place{
  if(q.origins)return q.origins.find(p=>p.anchor&&p.anchor===from?.anchor)??q.origins.find(p=>p.activity===from?.activity)??q.origins[0]
  const p=initial(deck)
  const target=deck.lesson.activity.dialogue.find(s=>s.id===from?.sentence)?.parts.find(t=>t.occurrence&&t.occurrence===from?.anchor)
  const useOriginal=target&&(target.item===q.itemId||from?.item===q.itemId)&&
    (q.skill==='meaning'||q.skill==='reading'||q.skill==='writing'||q.sentence===from?.sentence)
  const sentence=useOriginal?from!.sentence:q.sentence
  const anchor=useOriginal?target.occurrence:q.anchor
  const part=deck.lesson.activity.dialogue.find(s=>s.id===sentence)?.parts.find(t=>t.occurrence===anchor)
  return {...p,sentence,anchor,offset:part?.offset??0}
}
