import {practiceChoice} from './choices.ts'
import {alternateWriting,matchesWriting,writingPool,type WritingSkill} from './writing.ts'
import {frontTask,variant} from './pack.ts'
import type {Bank,Question,Skill,Group} from './demo/drills.ts'
import {pairs} from './pairs.ts'

export const modes={cards:'Thẻ ghi nhớ',guide:'Học có hướng dẫn',write:'Luyện viết',match:'Ghép cặp',exam:'Kiểm tra tổng hợp'}
export type Mode=keyof typeof modes
export type Filter={quiz?:boolean,collection?:string,decks?:string[],mode:Mode,groups:Group[],skill:Skill|WritingSkill|'all',scope:'all'|'current'|'weak'|'stars'|'errors',
  count:number,direction:'meaning'|'reverse'|'reading',current?:string,only?:string[],journey?:string}
export const standard:Filter={mode:'guide',groups:[],skill:'all',scope:'all',count:5,direction:'meaning'}
export const issueKey=(q:Question)=>[q.deckId,q.itemId,q.senseId??q.id,q.skill,...(q.origins?[q.localId??q.id,variant(q.signature??q.id)]:[])].join('/')
export const targetKey=(q:Question)=>(q.origins?q.deckId+'/':'')+(q.group==='story'?(q.localId??q.id):q.itemId)
export function shuffled<T>(rows:T[],seed:number){
  const copy=rows.slice()
  let s=seed>>>0
  for(let i=copy.length-1;i>0;i--){
    s=(Math.imul(1664525,s)+1013904223)>>>0
    const j=Math.floor((s/4294967296)*(i+1))
    const a=copy[i];copy[i]=copy[j];copy[j]=a
  }
  return copy
}
// Assign shared goals to distinct items before filling spare slots with additional skills.
function representatives(rows:Bank){
  const byItem=new Map<string,Bank>(),matches=new Map<string,Question>()
  for(const q of rows){
    const list=byItem.get(q.itemId)??[]
    list.push(q);byItem.set(q.itemId,list)
  }
  function cover(item:string,seen:Set<string>):boolean{
    for(const q of byItem.get(item)??[]){
      const goal=q.equivalent??q.id
      if(seen.has(goal))continue
      seen.add(goal)
      const prior=matches.get(goal)
      if(!prior||cover(prior.itemId,seen)){matches.set(goal,q);return true}
    }
    return false
  }
  for(const id of byItem.keys())cover(id,new Set())
  for(const q of rows)if(!matches.has(q.equivalent??q.id))matches.set(q.equivalent??q.id,q)
  return [...matches.values()]
}
function breadth(rows:Bank,last:Map<string,number>){
  const groups=new Map<string,Bank>()
  for(const q of rows){
    const list=groups.get(q.itemId)??[]
    list.push(q);groups.set(q.itemId,list)
  }
  const sequence:Bank=[],counts=new Map<string,number>()
  while(sequence.length<rows.length){
    for(const list of groups.values()){
      if(!list.length)continue
      list.sort((a,b)=>Number(last.has(a.id))-Number(last.has(b.id))||
        (counts.get(a.skill)??0)-(counts.get(b.skill)??0)||(last.get(a.id)??0)-(last.get(b.id)??0))
      const q=list.shift()!
      sequence.push(q);counts.set(q.skill,(counts.get(q.skill)??0)+1)
    }
  }
  return sequence
}
export function pool(bank:Bank,f:Filter,stars:string[]=[],weak:string[]=[],allEdges=false){
  const source=f.mode==='write'?writingPool(bank,f.scope==='weak'):bank
  const only=f.only&&new Set(f.only)
  const candidates=source.filter(q=>{
    if(q.skill==='story'||f.quiz&&q.form!=='choice')return false
    if(f.direction==='reverse'&&f.mode==='cards'&&q.origins&&!q.reverse)return false
    if(!q.approved||only&&!only.has(q.id)&&!only.has(q.writtenFrom??''))return false
    if(f.groups.length&&!f.groups.includes(q.group))return false
    if(f.scope==='stars'&&!stars.includes(targetKey(q)))return false
    if(f.scope==='weak'&&!weak.includes(issueKey(q)))return false
    if(f.scope==='current'&&q.itemId!==f.current)return false
    if(f.mode==='cards'||f.mode==='match'){
      if(f.direction==='reading')return q.skill==='reading'||(f.mode==='cards'&&q.skill==='part')
      return q.skill==='meaning'||(f.mode==='cards'&&q.skill==='use')
    }
    return f.mode==='write'?matchesWriting(q,f.skill):f.skill==='all'||f.skill===q.skill
  })
  const rows=f.mode==='guide'||f.mode==='exam'?candidates.flatMap(q=>practiceChoice(q)??[]):candidates
  const seen=new Set<string>()
  const distinct=f.only?representatives(rows):rows.filter(q=>!q.equivalent||(!seen.has(q.equivalent)&&!!seen.add(q.equivalent)))
  return f.mode==='match'&&!allEdges?pairs(distinct,6):distinct
}
export function choose(rows:Bank,f:Filter,seed:number,last=new Map<string,number>()){
  const limit=f.mode==='match'?Math.min(f.count||6,6):f.count||rows.length
  if(f.mode==='match'&&rows.length<2)return []
  let selection=shuffled(rows,seed)
  if(f.only||f.mode==='write'&&rows.some(q=>q.writtenFrom))selection=breadth(selection,last)
  else if(f.mode==='exam'||f.mode==='guide'){
    const unique=new Map<string,Question>()
    for(const q of selection)if(!unique.has(q.skill))unique.set(q.skill,q)
    const mixed=Array.from(unique.values())
    selection=[...mixed,...selection.filter(q=>!mixed.includes(q))]
    if(limit>=2&&mixed.some(q=>q.form==='choice')&&mixed.some(q=>q.form==='type')){
      const at=selection.findIndex(q=>q.form!==selection[0].form)
      selection.splice(1,0,...selection.splice(at,1))
    }
  }
  if(f.mode==='write'&&f.skill==='parallel')return alternateWriting(selection).slice(0,limit)
  const out=selection.slice(0,limit)
  if(f.mode==='guide')out.sort((a,b)=>Number(a.form==='type')-Number(b.form==='type'))
  for(let i=1;i<out.length;i++){
    if(!out[i].origins)continue
    const apart=(q:Question)=>q.itemId!==out[i-1].itemId&&q.prompt!==out[i-1].prompt
    if(!apart(out[i])){
      const j=out.findIndex((q,k)=>k>i&&apart(q))
      if(j>i)out.splice(i,0,...out.splice(j,1))
    }
  }
  return out
}
export function face(q:Question,f:Filter){
  const card=f.mode==='cards'
  const reverse=card&&f.direction==='reverse'
  const grammar=q.skill==='use'
  if(q.origins)return {task:reverse?'Nhớ từ tiếng Nhật tương ứng.':frontTask(q),prompt:reverse?q.answers[0]:q.prompt,choices:card?[]:q.options.map(o=>o.text),input:!card&&q.form==='type'}
  return {
    task:card?(reverse?(grammar?'Nói mẫu tiếng Nhật để thực hiện ý định này.':'Nhớ từ tiếng Nhật trong cuộc hẹn ở ga.'):
      grammar?'Mẫu này dùng để làm gì khi hẹn gặp?':q.skill==='meaning'?'Bạn nhớ nghĩa tiếng Việt của từ này chứ?':q.task.replace('Viết','Nhớ').replace('gõ','nhớ')):q.task,
    prompt:reverse?(grammar?q.task.split('. ')[0]:q.answers[0]):card&&grammar?'〜'+q.answers[0]:q.prompt,
    choices:card?[]:q.options.map(o=>o.text),
    input:card?false:q.form==='type'
  }
}
export const solution=(q:Question,f:Filter)=>q.origins?(f.mode==='cards'&&f.direction==='reverse'?q.prompt:q.answers.join(' / ')):f.mode==='cards'&&f.direction==='reverse'?
  (q.skill==='use'?'〜'+q.answers[0]:q.prompt):f.mode==='cards'&&q.skill==='use'?q.why:q.answers[0]
