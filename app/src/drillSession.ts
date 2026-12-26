import {officialChoice,practiceChoice} from './choices.ts'
import {sessionBank} from './quizBank.ts'
import type {StudySet,Flip} from './studySets.ts'
import {origin} from './retry.ts'
import {contextOf,revision,type Bank,type Question} from './demo/drills.ts'
import {grade,type Grade} from './grade.ts'
import {issueKey,shuffled,type Filter} from './drillPlan.ts'
import type {Deck,Place} from './model.ts'

export type Attempt=Grade&{id:string,run:string,question:string,source:'free',mode:Filter['mode'],
  when:number,input:string,key:string,context:Place,retry:boolean}
export type Mistake={key:string,events:Attempt[],fixed:boolean}
export type Run={
  cancelled?:boolean,
  id:string,version:string,rev:number,updated:number,from?:Place,filter:Filter,source:'free',questions:Bank,
  editions?:Record<string,string>,edition?:string,signature:string,contexts:Record<string,Place>,order:string[],options:Record<string,string[]>,
  cursor:number,stage:'ask'|'answer'|'confirm'|'done',drafts:Record<string,string>,flags:string[],
  first:Record<string,Attempt>,attempts:Attempt[],round:number,flipped:string[],pairLeft:string[],pairRight:string[],
  matches:string[],selected?:string,miss?:string,parent?:string,ended?:number
}
export type Progress={sets:StudySet[],flips:Flip[],runs:Run[],stars:string[],errors:Mistake[]}
export const emptyProgress=():Progress=>({sets:[],flips:[],runs:[],stars:[],errors:[]})
function signature(rows:Bank,deck:Deck,options:Run['options']){
  if(rows[0]?.origins)return JSON.stringify(rows.map(q=>[q.id,q.signature,q.answers,q.rule,q.options.map(o=>o.text),q.approved,
    ...(q.presentation?[q.presentation,q.options.map(o=>o.id),options[q.id]]:[])]))
  const lines=deck.lesson.activity.dialogue
  return JSON.stringify([deck.datasetVersion,rows.map(q=>[q,...q.related.map(id=>lines.find(s=>s.id===id)?.ja)])])
}
export function compatible(r:Run,bank:Bank,deck:Deck){
  const available=sessionBank(bank,r.questions)
  const byId=new Map(available.map(q=>[q.id,q]))
  const rows=r.questions.map(q=>byId.get(q.id))
  const selected=new Set(r.questions.map(q=>q.id))
  const modern=r.questions.some(q=>q.presentation!==undefined)
  if(modern&&r.filter.mode!=='guide'&&r.filter.mode!=='exam')return false
  if(!r.questions.every((q,i)=>{
    const source=rows[i],order=r.options[q.id]
    if(!source||source.deckId!==q.deckId||source.presentation!==q.presentation)return false
    if(!order||order.length!==source.options.length||new Set(order).size!==order.length||
       !source.options.every(o=>order.includes(o.id)))return false
    if(!officialChoice(source))return true
    if(modern&&!source.presentation)return false
    return q.prompt===source.prompt&&q.itemId===source.itemId&&q.direction===source.direction&&q.skill===source.skill&&
      q.options.length===source.options.length&&source.options.every((o,j)=>o.id===q.options[j].id&&o.why===q.options[j].why)&&
      (!q.presentation||!r.drafts[q.id]||source.options.some(o=>o.text===r.drafts[q.id]))
  }))return false
  return r.version===(r.questions[0]?.origins?'pack-1':revision)&&rows.length>0&&rows.every(Boolean)&&r.signature===signature(rows as Bank,deck,r.options)
    &&r.signature===signature(r.questions,deck,r.options)
    &&r.order.every(id=>selected.has(id))&&!!r.order[r.cursor]
}
export function createRun(rows:Bank,filter:Filter,deck:Deck,seed:number,from?:Place,parent?:string,links?:Record<string,Place>):Run{
  if(!rows.length||filter.mode==='match'&&rows.length<2||new Set(rows.map(q=>q.id)).size!==rows.length)
    throw Error('Không đủ câu hợp lệ')
  if(filter.mode==='guide'||filter.mode==='exam')rows=rows.map(q=>{
    const prepared=practiceChoice(q)
    if(!prepared)throw Error('Chưa có đủ phương án đã xác minh cho câu này.')
    return prepared
  })
  const options=Object.fromEntries(rows.map((q,i)=>[q.id,shuffled(q.options.map(o=>o.id),seed+i*101)]))
  const order=rows.map(q=>q.id)
  const pairLeft=shuffled(order,seed+37),pairRight=shuffled(order,seed+173)
  if(order.length>1&&pairRight.every((k,i)=>pairLeft[i]===k))pairRight.push(pairRight.shift()!)
  return {id:crypto.randomUUID(),version:rows[0].origins?'pack-1':revision,rev:0,updated:Date.now(),source:'free',filter,questions:rows,
    signature:signature(rows,deck,options),from,parent,order,cursor:0,stage:'ask',drafts:{},flags:[],first:{},
    attempts:[],round:0,pairLeft,pairRight,matches:[],flipped:[],
    contexts:Object.fromEntries(rows.map(q=>[q.id,links?.[q.id]?origin(q,links[q.id]):contextOf(q,deck,from)])),
    options}
}
export const question=(r:Run,id=r.order[r.cursor])=>r.questions.find(q=>q.id===id)!
export const latest=(r:Run,id:string)=>r.attempts.findLast(a=>a.question===id)
export function totalsFor(r:Run){
  const rows=Object.values(r.first)
  const count=(v:Grade['verdict'])=>rows.filter(a=>a.verdict===v).length
  const right=count('right'),wrong=count('wrong'),blank=count('blank'),excluded=count('excluded')
  return {right,wrong,blank,excluded,total:right+wrong+blank,known:count('known'),unknown:count('unknown'),
    retry:r.attempts.filter(a=>a.retry&&a.verdict==='right').length,
    retryCount:r.attempts.filter(a=>a.retry).length,misses:r.attempts.filter(a=>a.verdict==='wrong').length}
}
export function toMistakes(before:Mistake[],events:Attempt[]){
  const map=new Map(before.map(x=>[x.key,x]))
  for(const a of events){
    const prev=map.get(a.key)
    if((a.verdict!=='wrong'&&a.verdict!=='right')||(!prev&&a.verdict==='right')||prev?.events.some(e=>e.id===a.id))continue
    map.set(a.key,{key:a.key,events:[...(prev?.events??[]),a],fixed:a.verdict==='right'})
  }
  return Array.from(map.values())
}
export type Command=
  |{type:'draft',value:string}|{type:'goto',index:number}|{type:'grade',value:string}
  |{type:'rate',known:boolean}|{type:'left'|'right',id:string}
  |{type:'unknown'|'flip'|'next'|'retry'|'flag'|'confirm'|'submit'|'cancel'|'finish'|'shuffle'}
export function transition(old:Run,action:Command):Run{
  if(old.cancelled||old.stage==='done')return old
  const r=structuredClone(old)
  const q=question(r),id=q.id,mode=r.filter.mode
  const toggle=(ids:string[])=>ids.includes(id)?ids.filter(k=>k!==id):[...ids,id]
  function record(target:Question,input:string,g:Grade){
    const key=target.id
    const a:Attempt={...g,id:r.id+'-'+r.rev+'-'+key,run:r.id,question:key,input,when:Date.now(),mode,
      key:issueKey(target),context:r.contexts[key],source:'free',retry:!!r.first[key]}
    r.attempts.push(a)
    r.first[key]??=a
    if((g.verdict==='wrong'||g.verdict==='unknown')&&!a.retry&&mode==='guide'){
      let at=r.cursor+1,others=0
      while(at<r.order.length&&others<2){if(r.order[at]!==id)others++;at++}
      r.order.splice(at,0,key)
    }
  }
  function finish(){r.stage='done';r.ended=Date.now()}
  function go(index:number){
    if(index>=r.order.length){finish();return}
    r.cursor=index;r.stage='ask'
    if(mode==='guide'&&r.first[r.order[index]])r.drafts[r.order[index]]=''
  }
  switch(action.type){
    case 'draft':
      if(r.stage!=='ask'||r.drafts[id]===action.value)return old
      r.drafts[id]=action.value
      break
    case 'unknown':
      if(!q.origins||!q.approved||r.stage!=='ask'||!['guide','write'].includes(mode))return old
      r.drafts[id]=''
      record(q,'',{verdict:'unknown',issue:''})
      r.stage='answer'
      break
    case 'grade':
      if(r.stage!=='ask'||!['guide','write'].includes(mode))return old
      r.drafts[id]=action.value
      record(q,action.value,grade(q,action.value))
      r.stage='answer'
      break
    case 'retry':
      if(mode!=='write'||r.stage!=='answer'||latest(r,id)?.verdict==='right')return old
      r.stage='ask';r.drafts[id]='';r.round++
      break
    case 'next':
      if(mode!=='cards'&&mode!=='exam'&&r.stage!=='answer')return old
      if((mode==='exam'||mode==='cards')&&r.cursor===r.order.length-1)return old
      go(r.cursor+1)
      break
    case 'goto':
      if(!['exam','cards'].includes(mode)||!r.order[action.index]||r.stage==='confirm')return old
      go(action.index)
      break
    case 'flag':
      if(mode!=='exam'||r.stage!=='ask')return old
      r.flags=toggle(r.flags)
      break
    case 'confirm':
      if(mode!=='exam'||r.stage!=='ask')return old
      r.stage='confirm';break
    case 'cancel':
      if(r.stage!=='confirm')return old
      r.stage='ask';break
    case 'submit':
      if(mode!=='exam'||r.stage!=='confirm')return old
      for(const item of r.questions){
        const value=r.drafts[item.id]??''
        record(item,value,grade(item,value))
      }
      finish()
      break
    case 'flip':
      if(mode!=='cards')return old
      r.flipped=toggle(r.flipped);break
    case 'rate':
      if(mode!=='cards'||!r.flipped.includes(id)||r.first[id])return old
      record(q,'',{verdict:action.known?'known':'unknown',issue:''})
      break
    case 'shuffle':
      if(mode!=='cards')return old
      r.order=shuffled(r.order,Date.now());r.cursor=0
      if(r.order.join()===old.order.join())r.order.push(r.order.shift()!)
      break
    case 'left':
      if(mode!=='match'||!r.pairLeft.includes(action.id)||r.matches.includes(action.id))return old
      r.selected=action.id;r.miss=undefined;break
    case 'right':{
      if(mode!=='match'||!r.selected||r.miss||!r.pairRight.includes(action.id)||r.matches.includes(action.id))return old
      const target=question(r,r.selected)
      const value=question(r,action.id).answers[0]
      record(target,value,grade(target,value))
      if(r.selected===action.id){r.matches.push(r.selected);r.selected=undefined}
      else r.miss=action.id
      break
    }
    case 'finish':
      if(mode!=='cards'&&!(mode==='match'&&r.matches.length===r.questions.length))return old
      finish()
      break
  }
  r.updated=Date.now();r.rev++
  return r
}
