import {openStudy,reviewStores} from './storage.ts'
import {applyGrade,fresh,library,model,type Engine,type RatingValue} from './scheduler.ts'
import {day,defaultsSrs,due,effective,quarantine,queue,zone,type ReviewData,type ReviewEvent,type Scheduled,type SessionSrs,type Settings} from './reviewPlan.ts'
import {preferred,type Templates} from './reviewCards.ts'

export class Stale extends Error{}
export type Action=
  |{type:'enroll',choices:{id:string,anchor?:string}[]}
  |{type:'pause',card:Scheduled}
  |{type:'settings',values:Pick<Settings,'retention'|'newLimit'|'oldLimit'>}
  |{type:'extra'}|{type:'start',id:string,replace?:SessionSrs}
  |{type:'flip'|'skip'|'finish'|'sync'|'undo',session:SessionSrs}
  |{type:'grade',session:SessionSrs,rating:RatingValue}

export function readAll(tx:IDBTransaction,names:string[],use:(rows:Record<string,unknown[]>)=>void){
  const rows:Record<string,unknown[]>={}
  let remaining=names.length
  for(const name of names){
    const r=tx.objectStore(name).getAll()
    r.onsuccess=()=>{rows[name]=r.result;if(--remaining===0)use(rows)}
  }
}
type Change={action:Action,templates:Templates,prefs:Settings,engine:Engine,now:()=>number,stamps:string[],cached:ReviewEvent[]}
export async function reviewTransaction(change?:Change){
  const db=await openStudy()
  return new Promise<ReviewData>((resolve,reject)=>{
    const tx=db.transaction([...reviewStores,'heads'],change?'readwrite':'readonly')
    let result:ReviewData
    let failure:unknown
    tx.oncomplete=()=>resolve(result)
    tx.onabort=()=>reject(failure??tx.error)
    const consume=(rows:Record<string,unknown[]>)=>{
      result={cards:rows.cardStates as Scheduled[],sessions:rows.reviewSessions as SessionSrs[],
        settings:rows.reviewSettings[0] as Settings??defaultsSrs,events:rows.reviewEvents as ReviewEvent[]}
      if(!change)return
      try{
        const heads=rows.heads as {stamp:string}[]
        if(heads.length!==change.stamps.length||heads.some(h=>!change.stamps.includes(h.stamp)))throw new Stale('Học liệu vừa thay đổi. Nạp lại để kiểm tra trước khi chấm.')
        write(tx,result,change)
      }catch(e){failure=e;tx.abort()}
    }
    if(!change)readAll(tx,reviewStores,consume)
    else{
      // Events are append-only. Reuse a complete snapshot only under the write lock.
      const count=tx.objectStore('reviewEvents').count()
      count.onsuccess=()=>{
        if(count.result===change.cached.length)
          readAll(tx,['heads','cardStates','reviewSettings','reviewSessions'],rows=>consume({...rows,reviewEvents:change.cached.slice()}))
        else readAll(tx,[...reviewStores,'heads'],consume)
      }
    }
  })
}
function write(tx:IDBTransaction,data:ReviewData,{action:a,templates,prefs,engine,now}:Change){
  const at=now()
  function check(valid:unknown):asserts valid{
    if(!valid)throw new Stale('Thẻ, phiên hoặc hạn mức đã thay đổi. Đã nạp lại lịch. Thao tác cũ chưa được ghi.')
  }
  check(prefs.rev===data.settings.rev&&prefs.retention===engine.config.desiredRetention[1])
  function storeCard(c:Scheduled){
    tx.objectStore('cardStates').put(c)
    data.cards=[...data.cards.filter(x=>x.id!==c.id),c]
  }
  function event(e:ReviewEvent){
    tx.objectStore('reviewEvents').add(e)
    data.events.push(e)
  }
  function save(s:SessionSrs){
    tx.objectStore('reviewSessions').put(s)
    data.sessions=[...data.sessions.filter(x=>x.id!==s.id),s]
  }
  function advance(s:SessionSrs){
    const next=queue(data,templates,at,s).next
    save({...s,back:false,current:next?.id,cardRev:next?.rev,ended:!next})
  }
  if(a.type==='settings'||a.type==='extra'){
    const values=a.type==='settings'?a.values:{extra:day(at)}
    const settings={...data.settings,...values,rev:prefs.rev+1}
    check(settings.retention>0&&settings.retention<1&&[settings.oldLimit,settings.newLimit].every(n=>n===null||Number.isSafeInteger(n)&&n>=0))
    tx.objectStore('reviewSettings').put(settings)
    data.settings=settings
    return
  }
  if(a.type==='enroll'){
    for(const {id,anchor} of a.choices){
      const t=templates.get(id)
      check(t&&!t.blocked&&!t.hidden)
      if(t.family)check(!data.cards.some(c=>c.id!==id&&c.id.split('/')[0]===id.split('/')[0]&&templates.get(c.id)?.family===t.family&&!templates.get(c.id)?.duplicate))
      const old=data.cards.find(c=>c.id===id)
      const origin=preferred(t,anchor??old?.anchor).anchor!
      if(!old)storeCard({id,anchor:origin,version:t.version,semantic:t.semantic,rev:0,paused:false,model,library,config:engine.config,card:fresh(engine,id,at)})
      else{
        check(!quarantine(old,templates))
        if(old.anchor!==origin)storeCard({...old,anchor:origin,rev:old.rev+1})
      }
    }
    return
  }
  if(a.type==='pause'){
    const c=data.cards.find(c=>c.id===a.card.id)
    check(c&&c.rev===a.card.rev&&!quarantine(c,templates))
    storeCard({...c,paused:!c.paused,rev:c.rev+1})
    return
  }
  if(a.type==='start'){
    const open=data.sessions.filter(s=>!s.ended).sort((x,y)=>y.updated-x.updated)[0]
    check(open?.id===a.replace?.id&&open?.rev===a.replace?.rev)
    if(open)save({id:open.id,rev:open.rev+1,updated:at,ended:true,cancelled:true,back:false,skipped:[]})
    check(!data.sessions.some(s=>s.id===a.id)&&queue(data,templates,at).next)
    advance({id:a.id,rev:0,updated:at,back:false,skipped:[],ended:false})
    return
  }
  const prior=data.sessions.find(s=>s.id===a.session.id)
  check(prior&&!prior.cancelled&&prior.rev===a.session.rev&&prior.current===a.session.current)
  const next={...prior,rev:prior.rev+1,updated:at}
  const base={id:crypto.randomUUID(),session:prior.id,zone,day:day(at),at,source:'srs' as const,prior,settings:data.settings}
  if(a.type==='undo'){
    check(!data.sessions.some(s=>s.id!==prior.id&&!s.ended))
    const original=effective(data.events).find(e=>e.id===prior.undo&&e.session===prior.id)
    check(original)
    const before=data.cards.find(c=>c.id===original.cardId)
    check(before&&before.rev===original.after.rev&&!quarantine(before,templates))
    const after={...original.before,rev:before.rev+1}
    storeCard(after)
    event({...base,type:'undo',target:original.id,cardId:before.id,before,after,oldDue:due(before)})
    save({...original.prior,rev:next.rev,updated:at,cardRev:after.rev,undo:undefined})
    return
  }
  check(!prior.ended)
  if(a.type==='finish'){save({...next,ended:true});return}
  const c=queue(data,templates,at,prior).ready.find(c=>c.id===prior.current)
  if(a.type==='sync'){
    if(!c||c.rev!==prior.cardRev)advance(next)
    return
  }
  check(c&&c.rev===prior.cardRev)
  if(a.type==='skip'){advance({...next,skipped:[...prior.skipped,c.id]});return}
  if(a.type==='flip'){check(!prior.back);save({...next,back:true});return}
  if(a.type==='grade'){
    check(prior.back)
    const {card,revlog}=applyGrade(engine,c.card,a.rating,at)
    const template=templates.get(c.id)!
    const after={...c,version:template.version,rev:c.rev+1,card,config:engine.config}
    storeCard(after)
    event({...base,type:'grade',cardId:c.id,rating:a.rating,oldDue:due(c),before:c,after,log:revlog})
    advance({...next,lastItem:template.deckTitle?template.id.split('/').slice(0,2).join('/'):template.item.id,undo:base.id})
  }
}
