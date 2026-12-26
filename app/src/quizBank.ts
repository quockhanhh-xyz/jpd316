import {linkChoice,practiceChoice} from './choices.ts'
import {writingQuestions} from './writing.ts'
import type {Bank,Question} from './demo/drills.ts'

export const reversedChoice=(q:Question)=>q.form==='choice'&&q.direction==='vi-ja'&&q.skill==='meaning'
const key=(s:string)=>s.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu,' ')
const senses=(s:string)=>key(s).split(/[,;/·()]+/u).map(x=>x.trim()).filter(Boolean)
const cache=new WeakMap<Bank,Bank>()

// Rebuild only from approved questions in the same lesson. A distractor must
// already be an authored alternative AND point to one unambiguous Japanese form.
export function reverseChoices(bank:Bank):Bank{
  const cached=cache.get(bank)
  if(cached)return cached
  const entries=bank.filter(q=>q.origins&&q.approved&&q.skill==='meaning'&&q.direction==='ja-vi'&&q.form==='choice'&&q.answers.length===1)
  const index=new Map<string,Bank>(),meanings=new Map<string,Set<string>>()
  const group=(q:Question,v:string)=>[q.deckId,q.group,key(v)].join('/')
  for(const q of entries){
    const vi=group(q,q.answers[0]),ja=group(q,q.prompt)
    const list=index.get(vi)??[]
    list.push(q);index.set(vi,list)
    const set=meanings.get(ja)??new Set<string>()
    for(const s of senses(q.answers[0]))set.add(s)
    meanings.set(ja,set)
  }
  const result:Bank=[]
  for(const q of entries){
    const answer=group(q,q.prompt),prompt=q.answers[0]
    const choices=[q],used=new Set([answer])
    for(const option of q.options){
      const matches=index.get(group(q,option.text))
      if(!matches||matches.some(x=>key(x.prompt)!==key(matches[0].prompt)))continue
      const other=matches[0],ja=group(other,other.prompt)
      if(used.has(ja)||[...meanings.get(ja)!].some(s=>meanings.get(answer)!.has(s)))continue
      choices.push(other);used.add(ja)
    }
    if(choices.length<3)continue
    const local='vi:'+(q.localId??q.id)
    const options=choices.map(x=>({id:x.itemId,text:x.prompt,why:x.prompt+' nghĩa là “'+x.answers[0]+'”.'}))
    if(new Set(options.map(o=>o.id)).size!==options.length)continue
    result.push(linkChoice(q,{...q,id:q.localId?q.deckId+'/'+local:local,...q.localId?{localId:local}:{},
      direction:'vi-ja',reverse:false,prompt,task:q.group==='kanji'?'Chữ Kanji nào có nghĩa này?':'Từ tiếng Nhật nào có nghĩa này?',
      answers:[q.prompt],options,signature:JSON.stringify(['vi-ja',q.signature,prompt,options]),
      ...q.equivalent?{equivalent:'vi:'+q.equivalent}:{}}))
  }
  cache.set(bank,result)
  return result
}

// Keep normal study counts, exams and FSRS untouched. Validation and replay
// independently derive the same choices instead of trusting stored answers.
export function knowledgeBank(bank:Bank,questions:Bank){
  const rows=questions.some(reversedChoice)?bank.concat(reverseChoices(bank)):bank
  return questions.some(q=>q.writtenFrom)?rows.concat(bank.flatMap(writingQuestions)):rows
}

export function sessionBank(bank:Bank,questions:Bank){
  const rows=knowledgeBank(bank,questions)
  const updated=new Set(questions.filter(q=>q.presentation==='abcd-v1').map(q=>q.id))
  if(!updated.size)return rows
  return rows.flatMap(q=>updated.has(q.id)?practiceChoice(q)??[]:q)
}
