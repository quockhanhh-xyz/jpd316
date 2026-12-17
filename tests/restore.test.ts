import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
// @ts-expect-error Test fixture shared with Chrome scripts.
import {fixtureV2} from './legacy.mjs'
import {loadDeck} from '../app/src/model.ts'
import {validateBackup} from '../app/src/backup.ts'
import {createRun,transition,type Run} from '../app/src/drillSession.ts'
import {makeBank} from '../app/src/demo/drills.ts'
import {standard} from '../app/src/drillPlan.ts'
const deck=loadDeck(JSON.parse(readFileSync('app/src/demo/station.json','utf8')))
function legacy(database:number){
  const stores=fixtureV2()
  if(database===3)Object.assign(stores,{cardStates:[],reviewEvents:[],reviewSessions:[],reviewSettings:[]})
  const encode=()=>JSON.stringify({format:'jpd316-progress',version:1,database,exportedAt:Date.now(),display:{dark:false,vi:true,ruby:true},stores})
  return {stores,encode,draft:stores.runs.find((r:Run)=>r.filter.mode==='write'&&!r.attempts.length) as Run}
}
for(const [label,corrupt] of [
  ['lời giải khi chưa trả lời',(r:Run)=>{r.stage='answer'}],
  ['kết quả ghép lặp trong Luyện viết',(r:Run)=>{r.matches=[r.order[0],r.order[0]]}]
] as const)test('Từ chối '+label+' ở v2 và v3',async()=>{
  for(const v of [2,3]){
    const {encode,draft}=legacy(v)
    await validateBackup(encode(),deck)
    corrupt(draft)
    await assert.rejects(validateBackup(encode(),deck))
  }
})
test('Giữ ghép dở, thẻ lật, đề chờ nộp và học lại hợp lệ',async()=>{
  const {stores,encode}=legacy(3)
  const qs=makeBank(deck).filter(q=>q.skill==='meaning').slice(0,4)
  const start=(mode:Run['filter']['mode'])=>createRun(qs,{...standard,mode},deck,7)
  const id=qs[0].id
  const pair=transition(transition(start('match'),{type:'left',id}),{type:'right',id})
  const guide=transition(start('guide'),{type:'grade',value:qs[0].options[1].text})
  stores.runs.push(pair,guide,transition(start('cards'),{type:'flip'}),transition(start('exam'),{type:'confirm'}))
  stores.attempts.push(...pair.attempts,...guide.attempts)
  await validateBackup(encode(),deck)
})
