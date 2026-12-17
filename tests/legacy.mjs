import {readFileSync} from 'node:fs'
import {loadDeck,initial} from '../app/src/model.ts'
import {makeBank} from '../app/src/demo/drills.ts'
import {standard} from '../app/src/drillPlan.ts'
import {createRun,transition,toMistakes,totalsFor} from '../app/src/drillSession.ts'
import assert from 'node:assert/strict'

export const original=['sessions','runs','attempts','mistakes','stars']
export const added=['cardStates','reviewEvents','reviewSessions','reviewSettings','books','heads','reading']
export function fixtureV2(){
  const deck=loadDeck(JSON.parse(readFileSync(new URL('../app/src/demo/station.json',import.meta.url),'utf8')))
  const bank=makeBank(deck)
  const place={...initial(deck),sentence:'confirm',anchor:'confirm-west-1',item:'west',offset:12}
  const qs=['west','east','below','clock','meet'].map(id=>bank.find(q=>q.id==='read-'+id))
  let exam=createRun(qs,{...standard,mode:'exam'},deck,5,place)
  for(const [index,q] of qs.entries()){
    exam=transition(exam,{type:'goto',index})
    exam=transition(exam,{type:'draft',value:index?q.answers[0]:'にしくち'})
  }
  exam=transition(transition(exam,{type:'confirm'}),{type:'submit'})
  const write=()=>createRun([qs[0]],{...standard,mode:'write'},deck,9,place,exam.id)
  const retry=transition(transition(write(),{type:'grade',value:'にしぐち'}),{type:'next'})
  const draft=transition(write(),{type:'draft',value:'にし'})
  const attempts=[...exam.attempts,...retry.attempts]
  assert.equal(totalsFor(exam).right,4)
  assert.equal(totalsFor(retry).right,1)
  return JSON.parse(JSON.stringify({sessions:[place],runs:[exam,retry,draft],attempts,mistakes:toMistakes([],attempts),stars:[{key:'west'}]}))
}
export async function seedV2(page,root,hold=false){
  const rows=fixtureV2()
  await page.route(root,r=>r.fulfill({status:200,contentType:'text/html',body:'<html lang="vi"></html>'}),{times:1})
  await page.goto(root)
  await page.evaluate(({rows,hold})=>new Promise((ok,fail)=>{
    const r=indexedDB.open('jpd316-study',2)
    r.onupgradeneeded=()=>{
      for(const name of Object.keys(rows)){
        const store=r.result.createObjectStore(name,{keyPath:name==='sessions'?'deck':['stars','mistakes'].includes(name)?'key':'id'})
        for(const row of rows[name])store.add(row)
      }
    }
    r.onerror=()=>fail()
    r.onsuccess=()=>{
      localStorage.setItem('jpd316:display',JSON.stringify({dark:false,ruby:true,vi:true}))
      if(hold)window.oldDb=r.result
      else r.result.close()
      ok()
    }
  }),{rows,hold})
  return rows
}
export async function stores(page,names=[...original,...added]){
  return page.evaluate(async names=>{
    const db=await new Promise((ok,fail)=>{const r=indexedDB.open('jpd316-study');r.onsuccess=()=>ok(r.result);r.onerror=()=>fail()})
    const tx=db.transaction(names)
    const rows=await Promise.all(names.map(name=>new Promise(ok=>{
      const r=tx.objectStore(name).getAll()
      r.onsuccess=()=>ok([name,r.result])
    })))
    db.close()
    return JSON.parse(JSON.stringify(Object.fromEntries(rows)))
  },names)
}
export function compareOld(rows,expected){
  for(const name of original){
    const key=x=>x.id||x.key||x.deck
    const order=(a,b)=>key(a).localeCompare(key(b))
    assert.deepEqual(rows[name].slice().sort(order),expected[name].slice().sort(order))
  }
}
