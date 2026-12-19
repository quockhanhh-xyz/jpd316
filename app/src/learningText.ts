import type {Unit} from './pack.ts'
export const hanName=(text:string)=>text.split(' · trường Vietnam')[0].split(' (KANJIDIC')[0]
export function instructional(text?:string){
 if(!text||/^(Trong (SGK|bài|Workbook|sách)|Nguồn[: ]|Theo (SGK|Workbook)|Cách đọc ghi cho dạng tra|Từ tra cứu|Mục tra cứu|KANJIDIC|Đối chiếu với)/.test(text))return ''
 // Only strip the verified annotations in the three printed grammar notes.
 const clean=text
   .replace('Trang 19 loại N trước だけ ở nghĩa này.', 'Không đặt danh từ trước だけ ở nghĩa này.')
   .replace('Nằm đầu trang 21, tiếp nối nhóm 3 ở trang 20.', '')
   .replace('Ở trang 22 tiêu đề chỉ ghi 〜でも. Giữ giới hạn nghĩa ở trang 311.', '')
   .replace('SGK thu 300 yên vào ngày tổ chức. Workbook thu 200 yên cho lớp máy ảnh. Sách Kanji chỉ dùng 参加. 費 không thuộc nhóm chữ đích.', '')
   .replace(/^Tra từ điển KANJIDIC2 · /u,'')
 if(clean.startsWith('Từ chỉ đọc · Sách Kanji Tập 2 · '))return ''
 if(clean.startsWith('Sách Kanji Tập 2 · Bài '))return clean.split(' · ').slice(3).join(' · ')
 return clean.trim()
}
export function notes(x:Unit,tip:string){
 const present=new Set([tip,x.ja,x.vi,x.kana,...x.forms,...x.examples.flatMap(e=>[e.ja,e.vi])])
 return [...new Set([x.kind==='word'?'':x.usage,x.contrast,x.why,x.detail].map(instructional).filter(t=>t&&!present.has(t)))]
}
export function entryNotes(x:Unit,tip=''){
 const all=notes(x,tip)
 const detail=x.kind==='word'?instructional(x.detail):''
 const wordNote=all.includes(detail)&&detail!==x.usage?detail:''
 return {wordNote,extra:all.filter(line=>line!==detail)}
}
