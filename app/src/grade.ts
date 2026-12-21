import {toHiragana} from 'wanakana'
import type {Question} from './demo/drills.ts'
export type Verdict='right'|'wrong'|'blank'|'excluded'|'known'|'unknown'
export type Grade={verdict:Verdict,issue:string}
export const normalize=(s:string,kana=false)=>{
  const v=s.trim().normalize('NFC')
  return kana?v.normalize('NFKC').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)):v
}
const stripAccents=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d')
// Both tone placements occur in Vietnamese typing, e.g. hoá and hóa.
const viKey=(s:string)=>s.normalize('NFKD').toLowerCase()
  .replace(/(oa|oe|uy)([\u0300\u0301\u0303\u0309\u0323])/gu,(_,v:string,tone:string)=>v[0]+tone+v[1])
  .normalize('NFC').replace(/[.,!?;:()[\]…/“”"'-]+/gu,' ').replace(/\s+/gu,' ').trim()
const jpKey=(s:string)=>normalize(s,true).replace(/[～~]/gu,'〜').replace(/\s+/gu,'').toLowerCase()
const roman=/^[a-zA-ZāīūēōĀĪŪĒŌ'’ ~〜-]+$/u
export function kanaPreview(s:string){
  const v=s.normalize('NFKC').trim().toLowerCase()
  if(!v||!roman.test(v))return ''
  return toHiragana(v.replaceAll('’',"'").replace(/m(?=[bmp])/g,'n').replaceAll('ō','ou').replaceAll('ū','uu')
    .replaceAll('ā','aa').replaceAll('ī','ii').replaceAll('ē','ee'))
}
function writingGrade(q:Question,input:string):Grade{
  const right:Grade={verdict:'right',issue:''}
  if(q.rule==='vietnamese'){
    const raw=input.split(/[,;/]/u).map(viKey).filter(Boolean)
    const accepted=q.answers.map(viKey)
    const matches=(v:string)=>!!v&&accepted.some(a=>a===v||stripAccents(v)===v&&stripAccents(a)===v)
    if(matches(viKey(input))||raw.length&&raw.every(matches))return right
    return {verdict:'wrong',issue:'Chưa khớp nghĩa trong bài'}
  }
  const jp=jpKey(input)
  const key=q.rule==='kana'?q.prompt.split(' · ')[0]:q.answers[0]
  const trimMark=(s:string)=>{
    if(key.startsWith('〜'))s=s.replace(/^〜/u,'')
    if(key.endsWith('〜'))s=s.replace(/〜$/u,'')
    return s
  }
  const forms=[jp]
  if(q.rule!=='kanji'){
    const kana=kanaPreview(input)
    if(kana)forms.push(jpKey(kana))
  }
  if(q.answers.some(a=>forms.some(v=>!!trimMark(v)&&trimMark(v)===trimMark(jpKey(a)))))return right
  const issue=q.rule==='kanji'?/\p{Script=Han}/u.test(jp)?'Sai chữ Hán':'Cần viết bằng Kanji':
    q.rule==='kana'?/\p{Script=Han}/u.test(jp)?'Cần viết bằng kana':'Sai cách đọc':'Chưa khớp từ tiếng Nhật'
  return {verdict:'wrong',issue}
}
export function grade(q:Question,input:string):Grade {
  if(!q.approved)return {verdict:'excluded',issue:'Cần đối chiếu'}
  const kana=q.rule==='kana'
  const v=normalize(input,kana)
  if(!v)return {verdict:'blank',issue:'Bỏ trống'}
  if(q.writtenFrom)return writingGrade(q,input)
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
