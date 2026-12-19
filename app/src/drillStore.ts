import {activeRun,runScope,cancelRow} from './studySets.ts'
import {openStudy} from './storage.ts'
import {toMistakes,type Run,type Progress} from './drillSession.ts'

export async function readProgress():Promise<Progress>{
  const db=await openStudy()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['runs','mistakes','stars','studySets','flips'])
    const sets=tx.objectStore('studySets').getAll(),flips=tx.objectStore('flips').getAll()
    const runs=tx.objectStore('runs').getAll()
    const errors=tx.objectStore('mistakes').getAll()
    const stars=tx.objectStore('stars').getAllKeys()
    tx.oncomplete=()=>resolve({sets:sets.result,flips:flips.result,runs:runs.result.sort((a,b)=>b.updated-a.updated),errors:errors.result,stars:stars.result as string[]})
    tx.onabort=()=>reject(tx.error)
  })
}
export type Change={run:Run,previous?:Run,replace?:Run}|{star:string,add:boolean}
export class Conflict extends Error{}
let pending=Promise.resolve()
export const waitPractice=()=>pending
export const pendingPractice=(job:Promise<void>)=>{pending=job}
export async function commit(change:Change,expected?:string|Record<string,string>){
  const db=await openStudy()
  return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(['runs','attempts','mistakes','stars','heads','studySets'],'readwrite')
    let conflict=false
    const stale=()=>{if(!conflict){conflict=true;tx.abort()}}
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(conflict?new Conflict():tx.error)
    if(expected){
      const deck='run' in change?change.run.questions[0].deckId:change.star.split('/')[0]
      const guards=typeof expected==='string'?{[deck]:expected}:expected
      for(const [source,stamp] of Object.entries(guards)){
        const head=tx.objectStore('heads').get(source)
        head.onsuccess=()=>{if(head.result?.stamp!==stamp)stale()}
      }
    }
    if('star' in change){
      const stars=tx.objectStore('stars')
      const request=stars.get(change.star)
      request.onsuccess=()=>{
        if(Boolean(request.result)===change.add)return stale()
        if(change.add)stars.add({key:change.star})
        else stars.delete(change.star)
      }
      return
    }
    const {run,previous}=change
    const store=tx.objectStore('runs')
    const request=store.get(run.id)
    request.onsuccess=()=>{
      const existing:Run|undefined=request.result
      if(existing?.rev!==previous?.rev||existing?.stage==='done'||run.rev!==(existing?.rev??-1)+1)return stale()
      if(existing?.cancelled)return stale()
      if(!existing){
        const scan=store.getAll()
        scan.onsuccess=()=>{
          const prior=scan.result.filter((x:Run)=>activeRun(x)&&runScope(x)===runScope(run)).sort((a,b)=>b.updated-a.updated)[0]
          if(prior?.id!==change.replace?.id||prior?.rev!==change.replace?.rev)return stale()
          if(prior)cancelRow(tx,{kind:'runs',id:prior.id,rev:prior.rev},stale)
          store.add(run).onsuccess=appendAttempts
        }
        if(run.filter.collection && !['stars','wrong'].includes(run.filter.collection)){
          const ref=tx.objectStore('studySets').get(run.filter.collection)
          ref.onsuccess=()=>{if(!ref.result)stale()}
        }
      }else store.put(run).onsuccess=appendAttempts
      // Keep all writes in this transaction, and only append attempts after
      // the run write succeeds. A failed or aborted put has no success event.
      function appendAttempts(){
        const events=run.attempts.slice(previous?.attempts.length??0)
        if(!events.length)return
        for(const a of events)tx.objectStore('attempts').add(a)
        const mistakes=tx.objectStore('mistakes')
        for(const key of new Set(events.map(a=>a.key))){
          const read=mistakes.get(key)
          read.onsuccess=()=>{
            const [next]=toMistakes(read.result?[read.result]:[],events.filter(a=>a.key===key))
            if(next)mistakes.put(next)
          }
        }
      }
    }
  })
}
