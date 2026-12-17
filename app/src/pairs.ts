import type {Bank,Question} from './demo/drills.ts'
import {normalize} from './grade.ts'

const clean=(s:string)=>normalize(s,true).replace(/\s+/g,' ').toLowerCase()
// Keep the saved question intact. The cue is derived from its own instruction.
export function pairCue(q:Question){
 const cue=q.task.match(/(?:trong (?:cách dùng |câu )?|khi làm )([^,，。.!?]+)/iu)?.[1]?.trim()
 return cue&&cue!==q.prompt&&!q.answers.some(a=>clean(cue).includes(clean(a)))?cue:''
}

// Bipartite augmentations first establish maximum size. Then fix representatives
// from different books and re-match the residual graph after each exchange.
export function pairs(rows:Bank,count:number){
 const limit=Math.min(count||6,6)
 const edges=rows.map(q=>({q,l:clean(q.prompt),r:clean(q.answers[0])}))
 type Edge=typeof edges[number]
 const graph=new Map<string,Edge[]>(),books=new Map<string,Edge[]>()
 for(const e of edges){
  if(!graph.has(e.l))graph.set(e.l,[])
  graph.get(e.l)!.push(e)
 }
 for(const list of graph.values()){
  if(new Set(list.map(e=>e.r)).size>1){
   const cues=new Map<string,Set<string>>()
   for(const e of list){
    const cue=pairCue(e.q)
    if(!cues.has(cue))cues.set(cue,new Set())
    cues.get(cue)!.add(e.r)
   }
   const safe=list.filter(e=>pairCue(e.q)&&cues.get(pairCue(e.q))!.size===1)
   list.splice(0,list.length,...safe)
  }
  for(const e of list){
   if(!books.has(e.q.deckId))books.set(e.q.deckId,[])
   books.get(e.q.deckId)!.push(e)
  }
 }
 const left=new Set<string>(),right=new Set<string>(),fixed:Edge[]=[]
 function fill(){
  const owner=new Map<string,Edge>()
  function visit(l:string,seen:Set<string>):boolean{
   for(const e of graph.get(l)!){
    if(right.has(e.r)||seen.has(e.r))continue
    seen.add(e.r)
    const old=owner.get(e.r)
    if(!old||visit(old.l,seen)){owner.set(e.r,e);return true}
   }
   return false
  }
  for(const l of graph.keys()){
   if(owner.size+fixed.length>=limit)break
   if(!left.has(l))visit(l,new Set())
  }
  return [...fixed,...owner.values()]
 }
 let best=fill()
 const score=(es:Edge[])=>new Set(es.map(e=>e.q.deckId)).size
 const upper=Math.min(best.length,books.size),groups=[...books.values()].sort((a,b)=>a.length-b.length)
 let budget=4096
 function search(start:number){
  if(score(best)===upper||budget<=0||fixed.length>=best.length)return
  for(let i=start;i<groups.length;i++){
   if(groups.length-i+fixed.length<=score(best))break
   for(const e of groups[i]){
    if(score(best)===upper||--budget<0)return
    if(left.has(e.l)||right.has(e.r))continue
    fixed.push(e);left.add(e.l);right.add(e.r)
    const trial=fill()
    if(trial.length===best.length){
     if(score(trial)>score(best))best=trial
     search(i+1)
    }
    fixed.pop();left.delete(e.l);right.delete(e.r)
   }
  }
 }
 search(0)
 return best.map(e=>e.q)
}
