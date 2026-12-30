import {z} from 'zod'
import type {Journey} from './books.ts'

type Limits=Pick<Journey,'source'|'section'|'group'|'kind'>
const marker=z.object({
 token:z.uuid(),stamp:z.uuid(),deck:z.string().min(1),kind:z.string(),
 source:z.string(),section:z.string(),group:z.string(),state:z.enum(['all','primary','empty'])
})
const markers=z.array(marker).max(40)
const key='jpd316:study-range:v1'
export type Range='all'|'primary'|string[]
export function identity(deck:string,stamp:string,token:string|undefined,s:Limits){
 return {deck,stamp,token:token??'',kind:s.kind??'',source:s.source??'',section:s.section??'',group:s.group??''}
}
type Identity=ReturnType<typeof identity>
export type StudyRange={context:Identity,range:Range}
function saved(){
 try{return markers.parse(JSON.parse(sessionStorage.getItem(key)??'[]'))}
 catch{return []}
}
// A persisted marker can authorize a deliberate whole section or indicate
// exhaustion. A subset, even one that matches the whole list, stays in RAM.
export function saveMarker({context,range}:StudyRange){
 if(Array.isArray(range)&&range.length)return
 const value=marker.safeParse({...context,state:Array.isArray(range)?'empty':range})
 if(!value.success)return
 try{
  const others=saved().filter(v=>v.token!==context.token)
  sessionStorage.setItem(key,JSON.stringify([...others.slice(-39),value.data]))
 }catch{/* The current tab still has its in-memory proof. */}
}
export function resolveRange(expected:Identity,live?:StudyRange):Range|undefined{
 if(!expected.token||!expected.stamp||!expected.deck)return
 const actual=live?.context??saved().find(v=>v.token===expected.token)
 if(!actual||Object.keys(expected).some(k=>expected[k as keyof Identity]!==actual[k as keyof Identity]))return
 if(live)return live.range
 if('state' in actual)return actual.state==='empty'?[]:actual.state==='primary'?'primary':actual.state==='all'?'all':undefined
}
export function withinRange<T extends {id:string}>(range:Range|undefined,eligible:T[]){
 if(range==='all')return eligible
 if(!range||range==='primary')return []
 const byId=new Map(eligible.map(x=>[x.id,x]))
 return range.flatMap(id=>byId.get(id)??[])
}
