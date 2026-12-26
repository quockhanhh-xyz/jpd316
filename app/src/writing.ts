import type {Bank,Question} from './demo/drills.ts'
import type {Unit} from './pack.ts'
import {normalize} from './grade.ts'

// The same Vietnamese gloss can refer to different words across lessons.
// Use a distinguishing clue from the lesson, never the solution as the cue.
const clues=new Map<string,string>([
  ['重要','bắt đầu bằng じゅ'],['大事','bắt đầu bằng だ'],
  ['高まる','mối quan tâm'],['上昇する','nhiệt độ'],
  ['品質','chất lượng sản phẩm'],['質','chất lượng cuộc sống'],
  ['ラッキー','từ mượn'],['幸運','hai chữ Kanji'],
  ['すっきり','phó từ'],['楽','tính từ な'],
  ['予想する','kết quả, có âm dài'],['予測する','số người, có âm く'],
  ['実際','đi với に'],['現実','bắt đầu bằng げ'],
  ['ストーリー','từ mượn'],['物語','hai chữ Kanji'],
  ['申し訳ありません','kết thúc bằng ありません'],['申し訳ございません','kết thúc bằng ございません'],
  ['信じる','tin vào bản thân'],['信頼する','động từ する'],
  ['山頂','bắt đầu bằng さ'],['頂上','bắt đầu bằng ちょ'],
  ['できたら','dạng たら'],['できれば','dạng ば'],
  ['偶然','hai chữ Kanji'],['たまたま','từ láy'],
  ['灰色','hai chữ Kanji'],['グレー','từ mượn'],
  ['呼びかける','nhắc mọi người chú ý'],['訴える','vì hòa bình'],
  ['幸せ','bắt đầu bằng し'],['幸福','bắt đầu bằng こ'],
  ['イラスト','từ mượn'],['図','một chữ Kanji'],
  ['社会','bắt đầu bằng しゃ'],['世の中','bắt đầu bằng よ'],
  ['日ごろ','phó từ'],['日常','danh từ'],
  ['浜','một chữ Kanji'],['海岸','hai chữ Kanji'],
  ['一生','bắt đầu bằng い'],['生涯','bắt đầu bằng しょ'],
  ['生物','bắt đầu bằng せ'],['生き物','bắt đầu bằng い'],
  ['越える','vượt đèo'],['超える','vượt rào cản tuổi tác'],['乗り越える','vượt khó khăn'],
  ['全て','danh từ'],['全〜','tiền tố'],
  ['全く','phó từ'],['完全','tính từ な'],
  ['添える','động từ nhóm II'],['添付する','động từ する'],
  ['倒す','làm chai ngã'],['こぼす','làm nước tràn ra'],
  ['いったい','dùng trong câu hỏi'],['結局','kết quả cuối cùng'],
  ['森','một chữ Kanji'],['森林','hai chữ Kanji'],
  ['満足','tính từ な'],['満足する','động từ する'],
  ['厳しい','tính từ い'],['苦戦する','động từ する'],
  ['〜性','hậu tố'],['性質','danh từ'],
  ['適当','tính từ な'],['当てはまる','động từ'],
  ['娯楽','hai chữ Kanji'],['エンターテインメント','từ mượn'],
  ['トレンド','từ mượn'],['傾向','hai chữ Kanji'],
  ['連続する','động từ する'],['次々','phó từ'],
  ['大まか','tính từ な'],['概要','danh từ'],
  ['呼ぶ','gây chú ý, đi với 話題'],['引く','đi với 関心'],
  ['スタートする','dự án'],['立ち上げる','máy tính'],
  ['どうしても','bắt đầu bằng ど'],['何がなんでも','bắt đầu bằng な'],
  ['感じ','kết thúc bằng じ'],['感覚','kết thúc bằng く']
])

// Keep the textbook answer first. These are accepted alternatives only for
// the indicated headword and sense, never matches on arbitrary substrings.
const equivalents=new Map<string,string[]>([
  ['天気予報|dự báo thời tiết',['bản tin dự báo thời tiết','bản dự báo thời tiết']],
  ['星空|trời đầy sao',['bầu trời đầy sao','bầu trời sao','trời sao']],
  ['青空|bầu trời xanh',['trời xanh']],
  ['領収書|biên lai',['hóa đơn','hóa đơn biên lai','biên nhận']],
  ['定員|số người tối đa',['số lượng người tối đa','số người quy định']],
  ['参加費|phí tham dự',['phí tham gia','lệ phí tham gia']],
  ['先着|đến trước được ưu tiên',['đến trước','ai đến trước được ưu tiên']],
  ['掲示板|bảng tin',['bảng thông báo']],
  ['お知らせ|thông báo',['lời thông báo','tin thông báo']],
  ['ウェルカムパーティー|tiệc chào mừng',['bữa tiệc chào mừng','tiệc chào đón']],
  ['できる|có thêm bạn',['có bạn mới','có thêm bạn mới','kết bạn']],
  ['または|hoặc',['hoặc là','hay là','hay']],
  ['怒る|nổi giận',['tức giận','giận','nổi cáu']],
  ['日時|ngày giờ',['ngày và giờ','thời gian','ngày tháng và giờ']],
  ['人数|số người',['số lượng người']],
  ['作る|kết bạn',['kết bạn mới','làm quen bạn mới']],
  ['サインする|ký tên',['ký','kí','kí tên']],
  ['気象予報士|chuyên viên dự báo khí tượng',['nhân viên dự báo thời tiết','chuyên gia dự báo thời tiết','chuyên gia khí tượng']],
  ['気分|tâm trạng',['cảm giác']],
  ['雨天|trời mưa',['thời tiết mưa','ngày mưa']],
  ['支払う|thanh toán',['trả tiền','chi trả']],
  ['前日|ngày hôm trước',['ngày trước đó','hôm trước']],
  ['以前|trước đây',['trước kia','trước đó']],
  ['連休|kỳ nghỉ nhiều ngày liền',['kỳ nghỉ dài','kì nghỉ dài','những ngày nghỉ liên tiếp']],
  ['汗ばむ|rịn mồ hôi',['toát mồ hôi','đổ mồ hôi nhẹ']],
  ['日中|ban ngày',['vào ban ngày']],
  ['肌寒い|se lạnh',['hơi lạnh','lành lạnh']],
  ['地方|vùng địa lý',['vùng miền','địa phương','khu vực']],
  ['東北|vùng Tōhoku',['vùng Tohoku','Tōhoku','Tohoku','vùng Đông Bắc']],
  ['関東|vùng Kantō',['vùng Kanto','Kantō','Kanto']],
  ['イギリス|nước Anh',['Anh','Vương quốc Anh']],
  ['実は|thật ra',['thực ra','thật sự là']],
  ['ハッピー|vui vẻ',['hạnh phúc','vui']],
  ['欠点|khuyết điểm',['nhược điểm','điểm yếu']],
  ['気が短い|nóng tính',['nóng nảy','thiếu kiên nhẫn']],
  ['どこも|nơi nào cũng',['ở đâu cũng','mọi nơi']],
  ['確か|nếu mình nhớ đúng',['nếu nhớ không nhầm','nếu tôi nhớ không nhầm','nếu tôi nhớ đúng']]
])
const contexts=new Set('作る 立てる 日和 気分 陽気 確か 品 地方 合う かける 取る 切れる 社会 つく 合わせる 付く 受ける ただ 迎える かかる 投稿する 引く'.split(' '))
export function vietnamese(ja:string,vi:string){
  const parts=vi.split(/[,;/]/u).map(s=>s.trim()).filter(s=>s&&!/^(ở đây|đi với|dạng lịch sự|cách đếm)/iu.test(s))
  return [...new Set([vi,...parts,...equivalents.get(ja+'|'+vi)??[]])]
}

const plain=(s:string)=>normalize(s,true).replaceAll('〜','')

// Only the approved meaning question can seed new exercises. Keep this
// association outside persisted questions, the original pool and FSRS.
const sources=new WeakMap<Question,Unit>()
const derived=new WeakMap<Question,Bank>()
export function registerWord(q:Question,x:Unit){
  if(q.approved&&q.skill==='meaning'&&x.kind==='word'&&q.prompt===x.ja&&q.answers[0]===x.vi&&
    x.kana.trim()&&x.ja.length<=160&&x.kana.length<=160&&
    !x.targets.some(t=>!t.checked&&(t.skill==='reading'||t.skill==='writing')))sources.set(q,x)
}
export function scopeWord(q:Question,scoped:Question){
  const x=sources.get(q)
  if(x)sources.set(scoped,x)
  return scoped
}
export function writingQuestions(q:Question):Bank{
  const x=sources.get(q)
  if(!x||!q.approved)return []
  const cached=derived.get(q)
  if(cached)return cached
  const rows:Bank=[]
  const {ja,kana,vi}=x
  const readings=[...new Set([kana,...x.targets.filter(t=>t.skill==='reading'&&t.checked).flatMap(t=>t.answers)])]
  const han=/\p{Script=Han}/u.test(ja)
  const hint=ja==='ただ'&&x.usage.includes('時間')?'thời gian trôi qua':ja==='引く'&&vi!=='thu hút'?undefined:clues.get(ja)
  const meaning=hint?vi+' · '+hint:vi
  function add(kind:'meaning'|'reading'|'writing'|'toVi',task:string,prompt:string,answers:string[]){
    const skill=kind==='toVi'?'meaning':kind
    const local='write:'+kind+':'+(q.localId??q.id)
    const rule=kind==='toVi'?'vietnamese':skill==='meaning'?'japanese':skill==='reading'?'kana':'kanji'
    const row:Question={...q,id:q.localId?q.deckId+'/'+local:local,...q.localId?{localId:local}:{},
      writtenFrom:q.id,skill,direction:kind==='toVi'?'ja-vi':skill==='reading'?'ja-kana':'vi-ja',rule,form:'type',reverse:false,
      task,prompt,answers,options:[],why:q.why,
      signature:JSON.stringify(['write-v1',q.signature,rule,prompt,answers])}
    rows.push(row)
  }
  const reading=normalize(kana,true)
  const cue=[ja,ja!==reading?reading:'',contexts.has(ja)&&!x.usage.includes(vi)?x.usage:''].filter(Boolean).join(' · ')
  if(vi.length<=160)add('toVi','Gõ nghĩa tiếng Việt.',cue,vietnamese(ja,vi))
  const variants=ja==='４こま漫画'?['四コマ漫画']:ja==='できる'?['出来る']:ja==='または'?['又は']:[]
  add('meaning','Viết từ tiếng Nhật đã học.',meaning,[...new Set([ja,...readings,...variants])])
  if(plain(ja)!==plain(kana)){
    add('reading','Gõ cách đọc bằng kana.',ja+' · '+vi,readings)
  }
  if(han)add('writing','Viết từ có Kanji theo cách đọc.',kana+' · '+(ja==='越える'||ja==='超える'?meaning:vi),[ja,...variants])
  derived.set(q,rows)
  return rows
}

// Keep legacy questions available for old mistakes and personal exercises.
// For new runs, replace duplicate word drills, retaining other authored tasks.
export function writingPool(bank:Bank,weak=false){
  const extras=bank.flatMap(writingQuestions)
  if(!extras.length)return bank
  const replaced=new Set(extras.map(q=>q.deckId+'/'+q.itemId+'/'+q.skill))
  return bank.filter(q=>weak||!replaced.has(q.deckId+'/'+q.itemId+'/'+q.skill)).concat(extras)
}

export type WritingSkill='toJa'|'toVi'|'parallel'
export function matchesWriting(q:Question,skill:string){
  if(q.form!=='type')return false
  if(skill==='toVi')return q.rule==='vietnamese'
  if(skill==='toJa'||skill==='parallel'){
    if(!q.writtenFrom)return false
    if(q.rule==='vietnamese')return skill==='parallel'
    // Kana-only headwords would give the answer away. Show just the meaning.
    return q.rule==='kana'||q.rule==='japanese'&&!/\p{Script=Han}|[A-Za-zＡ-Ｚａ-ｚ]/u.test(q.answers[0])
  }
  if(skill==='meaning')return q.rule==='japanese'
  return skill==='all'||q.skill===skill
}

// Take each word once before returning in the opposite direction. Preserve
// the chosen item order, including the lesson interleaving from planMix.
export function alternateWriting(rows:Bank){
  const pairs=new Map<string,{ja?:Question,vi?:Question}>()
  for(const q of rows){
    const key=q.deckId+'/'+q.itemId
    const pair=pairs.get(key)??{}
    if(q.rule==='vietnamese')pair.vi=q
    else pair.ja=q
    pairs.set(key,pair)
  }
  // A weak-only filter can contain one side of a word. Never bring a
  // previously correct question back just to fill a gap.
  if(pairs.size*2!==rows.length){
    const ja=rows.filter(q=>q.rule!=='vietnamese'),vi=rows.filter(q=>q.rule==='vietnamese')
    const result:Bank=[]
    const sides=ja.length>=vi.length?[ja,vi]:[vi,ja]
    for(let i=0;i<sides[0].length;i++){
      result.push(sides[0][i])
      if(sides[1][i])result.push(sides[1][i])
    }
    return result
  }
  const first:Bank=[],second:Bank=[]
  for(const pair of pairs.values()){
    const [a,b]=first.length%2?[pair.vi,pair.ja]:[pair.ja,pair.vi]
    if(a)first.push(a)
    if(b)(a?second:first).push(b)
  }
  if(first.length%2===0&&second.length>1)second.push(second.shift()!)
  return first.concat(second)
}
