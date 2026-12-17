import type {Question} from './demo/drills.ts'
export type Verdict='right'|'wrong'|'blank'|'excluded'|'known'|'unknown'
export type Grade={verdict:Verdict,issue:string}
export const normalize=(s:string,kana=false)=>{
  const v=s.trim().normalize('NFC')
  return kana?v.normalize('NFKC').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)):v
}
export function grade(q:Question,input:string):Grade {
  if(!q.approved)return {verdict:'excluded',issue:'Cần đối chiếu'}
  const kana=q.rule==='kana'
  const v=normalize(input,kana)
  if(!v)return {verdict:'blank',issue:'Bỏ trống'}
  if(q.answers.some(a=>normalize(a,kana)===v))return {verdict:'right',issue:''}
  const issue=q.rule==='kanji'&&!/^[\p{Script=Han}ぁ-ゖァ-ヺー]+$/u.test(v)||q.rule==='kanji'&&!/\p{Script=Han}/u.test(v)?'Cần viết bằng Kanji':
    kana&&!/^[ぁ-ゖー]+$/u.test(v)?'Cần viết bằng kana':
    q.rule==='pattern'?'Sai mẫu câu':kana?'Sai cách đọc':q.rule==='kanji'?'Sai chữ Hán':'Chọn nhầm'
  return {verdict:'wrong',issue}
}
export function difference(input:string,key:string,kana:boolean){
  const a=Array.from(normalize(input,kana)),b=Array.from(normalize(key,kana))
  let start=0,end=0
  while(start<Math.min(a.length,b.length)&&a[start]===b[start])start++
  while(end<Math.min(a.length,b.length)-start&&a[a.length-end-1]===b[b.length-end-1])end++
  return [a,b].map(v=>[v.slice(0,start).join(''),v.slice(start,v.length-end).join('')||'∅',v.slice(v.length-end).join('')])
}
