import {State} from 'ts-fsrs'
import {type Engine,type Memory,type Log,type RatingValue,library,model} from './scheduler.ts'
import type {Templates} from './reviewCards.ts'

export const zone='Asia/Ho_Chi_Minh'
const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'})
const clock=new Intl.DateTimeFormat('vi-VN',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
export const day=(at:number)=>calendar.format(at)
export const time=(at:Date|number)=>clock.format(at)
export const dateName=(date:string)=>date.slice(8)+'/'+date.slice(5,7)
export const dayLength=86400000
export const phase=['Mới','Đang học','Ôn cũ','Học lại']
export type Settings={id:'preferences',rev:number,newLimit:number|null,oldLimit:number|null,retention:number,extra?:string}
export const defaultsSrs:Settings={id:'preferences',rev:0,newLimit:15,oldLimit:100,retention:0.9}
export type Scheduled={id:string,semantic:string,version:string,rev:number,paused:boolean,anchor:string,
  library:string,model:string,config:Engine['config'],card:Memory}
export type SessionSrs={id:string,rev:number,updated:number,current?:string,cardRev?:number,back:boolean,
  skipped:string[],lastItem?:string,undo?:string,ended:boolean}
type RecordBase={id:string,session:string,source:'srs',zone:string,at:number,day:string,cardId:string,
  before:Scheduled,after:Scheduled,prior:SessionSrs,oldDue:number,settings:Settings}
export type Graded=RecordBase&{type:'grade',rating:RatingValue,log:Log}
export type ReviewEvent=Graded|RecordBase&{type:'undo',target:string}
export type ReviewData={cards:Scheduled[],events:ReviewEvent[],sessions:SessionSrs[],settings:Settings}
export function effective(events:ReviewEvent[]){
  const voided=new Set(events.flatMap(e=>e.type==='undo'?[e.target]:[]))
  return events.filter((e):e is Graded=>e.type==='grade'&&!voided.has(e.id))
}
export function timing(e:Graded){
  return e.before.card.state===State.New?'new':day(e.oldDue)===e.day?'onTime':'late'
}
export function quarantine(c:Scheduled,templates:Templates){
  const t=templates.get(c.id)
  if(!t||c.id!==c.card.cardId||t.semantic!==c.semantic)return 'Thiếu mã hoặc nghĩa đã thay đổi. Lịch cũ được giữ để đối chiếu.'
  if(t.duplicate)return 'Lịch đọc trùng. Chọn một lịch hoạt động trong Quản lý thẻ.'
  if(t.blocked)return 'Cần xác nhận lại mục tiêu trong bài học. Hạn cũ được giữ nguyên.'
  if(c.model!==model||c.library!==library)return 'Cần kiểm tra phiên bản bộ lập lịch.'
  return ''
}
export const due=(c:Scheduled)=>c.card.dueAt.getTime()
const priority=[3,1,2,0]
export function queue(data:ReviewData,templates:Templates,now:number,session?:SessionSrs){
  const today=day(now),prefs=data.settings
  const attempts=effective(data.events).filter(e=>e.day===today)
  const count=(state:number)=>attempts.filter(e=>e.before.card.state===state).length
  const newCount=count(State.New),oldCount=count(State.Review)
  const room=(limit:number|null,n:number)=>limit===null||today===prefs.extra?Infinity:Math.max(0,limit-n)
  let newRoom=room(prefs.newLimit,newCount),oldRoom=room(prefs.oldLimit,oldCount)
  const ready:Scheduled[]=[],future:Scheduled[]=[],limited:Scheduled[]=[],paused:Scheduled[]=[],held:Scheduled[]=[],skipped:Scheduled[]=[]
  const order=new Map([...templates.keys()].map((k,i)=>[k,i]))
  const all=data.cards.slice().sort((a,b)=>priority[a.card.state]-priority[b.card.state]||due(a)-due(b)||(order.get(a.id)??0)-(order.get(b.id)??0))
  const overdue:Scheduled[]=[]
  for(const c of all){
    if(quarantine(c,templates)){held.push(c);continue}
    if(c.paused){paused.push(c);continue}
    if(due(c)>now){future.push(c);continue}
    if(c.card.state!==State.New&&day(due(c))<today)overdue.push(c)
    if(session?.skipped.includes(c.id)){skipped.push(c);continue}
    if((c.card.state===State.New&&newRoom--<=0)||(c.card.state===State.Review&&oldRoom--<=0))limited.push(c)
    else ready.push(c)
  }
  // Preserve phase priority. Space siblings within a phase, leaving the stored deadline untouched.
  const next=ready.find(c=>c.card.state===ready[0].card.state&&(templates.get(c.id)?.deckTitle?c.id.split('/').slice(0,2).join('/'):templates.get(c.id)?.item.id)!==session?.lastItem)??ready[0]
  const forecast=Array.from({length:7},(_,i)=>{
    const date=day(now+i*dayLength)
    return {date,count:[...ready,...limited,...future,...skipped].filter(c=>c.card.state!==State.New&&day(due(c))===date).length}
  })
  const nearest=future.sort((a,b)=>due(a)-due(b))[0]
  const midnight=Date.parse(day(now+dayLength)+'T00:00:00+07:00')
  const reset=limited.some(c=>c.card.state===State.New?prefs.newLimit!==0:prefs.oldLimit!==0)
  const wake=Math.min(nearest?due(nearest):Infinity,reset?midnight:Infinity)
  return {today,ready,future,limited,paused,held,skipped,overdue,newCount,oldCount,attempts,forecast,next,wake,
    waiting:skipped.length+limited.length+ready.length,midnight}
}
