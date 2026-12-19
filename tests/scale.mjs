import {chromium} from 'playwright'
import {digest,consent} from '../app/src/pack.ts'
import {rebuild} from '../app/src/history.ts'
import {original,added,stores} from './legacy.mjs'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const root='http://127.0.0.1:'+Number(process.env.JPD_DEV_PORT||5173)+'/'
assert.ok(process.env.JPD_PACK)
const b=await chromium.launch({channel:'chrome'})
async function page(){
  const p=await (await b.newContext()).newPage()
  p.setDefaultTimeout(45000)
  await p.route('**/*',r=>r.request().url().startsWith(root)?r.continue():r.abort())
  return p
}
async function download(p){
  const button=p.getByRole('button',{name:'Xuất bản sao JSON',exact:true})
  await button.waitFor({state:'visible'})
  const t=Date.now()
  const [downloaded]=await Promise.all([p.waitForEvent('download'),button.click()])
  const s=await readFile(await downloaded.path(),'utf8')
  console.log('export ms, bytes',Date.now()-t,Buffer.byteLength(s))
  return s
}
try{
 const p=await page()
 await p.route(root,r=>r.fulfill({contentType:'text/html',body:'<input type=file>'}),{times:1})
 await p.goto(root);await p.locator('input').setInputFiles(process.env.JPD_PACK)
 const pack=await p.locator('input').evaluate(async e=>JSON.parse(await e.files[0].text()))
 const hash=await digest(pack),goals=pack.items.filter(x=>x.targets.length).map(x=>Object.fromEntries(x.targets.map(t=>[t.id,consent(x,t)])))
 assert.equal(goals.length,129)
 const size=await p.evaluate(async({goals,hash,names})=>{
   const pack=JSON.parse(await document.querySelector('input').files[0].text())
   const db=await new Promise(ok=>{
     const r=indexedDB.open('jpd316-study',4)
     r.onupgradeneeded=()=>{for(const n of names){
       const s=r.result.createObjectStore(n,{keyPath:n==='books'?'stamp':n==='sessions'?'deck':['mistakes','stars'].includes(n)?'key':'id'})
       if(n==='books')s.createIndex('deck','id')
       if(n==='cardStates'){s.createIndex('due','card.dueAt');s.createIndex('phase','card.state')}
       if(n==='reviewEvents'){s.createIndex('day','day');s.createIndex('card','cardId');s.createIndex('undo','target',{unique:true})}
     }}
     r.onsuccess=()=>ok(r.result)
   })
   const tx=db.transaction(['books','heads'],'readwrite')
   let bytes=0
   const edits=[],confirmed={},id=pack.deckId
   for(let i=0;i<=160;i++){
     const stamp=crypto.randomUUID(),at=Date.now(),rev=i+1
     if(i&&i<=129)Object.assign(confirmed,goals[i-1])
     if(i>129){const x=pack.items[i-130];edits.push({item:x.id,sense:x.sense,base:'',value:'Ghi chú '+i,rev:1,at,deleted:false,field:'note'})}
     const row={id,rev,pack,stamp,at,hash,personal:[],archived:[],edits,confirmed}
     bytes+=new TextEncoder().encode(JSON.stringify(row)).length
     tx.objectStore('books').add(row);tx.objectStore('heads').put({stamp,id,rev})
   }
   await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=no})
   db.close()
   return bytes
 },{goals,hash,names:[...original,...added]})
 console.log(b.version(),'old bytes',size)
 const ver=p=>p.evaluate(async()=>(await indexedDB.databases())[0].version)
 await p.goto(root+'#/backup-v4');await p.reload()
 const saved=await download(p);assert.equal(await ver(p),4)
 assert.ok(Buffer.byteLength(saved)<5*1048576)
 const data=JSON.parse(saved).stores
 const check=rows=>{
   assert.equal(rows.length,161);assert.equal(rows.filter(x=>x.pack).length,1)
   const all=rebuild(rows,true)
   for(const [i,v] of all.entries()){
     assert.equal(v.hash,hash)
     assert.deepEqual(v.confirmed,Object.assign({},...goals.slice(0,i)))
     assert.equal(v.edits.length,Math.max(0,i-129))
   }
 }
 check(data.books)
 await p.addInitScript(()=>{const put=IDBObjectStore.prototype.put
   IDBObjectStore.prototype.put=function(v){if(this.name==='books'&&v.rev===85){this.transaction.abort();throw Error('test')}return put.call(this,v)}
 })
 await p.goto(root+'#/review/backup');await p.reload();await p.waitForTimeout(2000)
 assert.equal(await ver(p),4)
 const q=await p.context().newPage(),t=Date.now()
 await q.goto(root+'#/review/backup');await q.locator('.reviewPrefs').waitFor()
 console.log('upgrade + open ms',Date.now()-t)
 assert.equal(await ver(q),6)
 const actual=JSON.parse(await download(q)).stores
 assert.deepEqual(actual.studySets,[])
 assert.deepEqual(actual.flips,[])
 assert.equal(await digest({...data,studySets:[],flips:[]}),await digest(actual))
 const a=await page();await a.goto(root+'#/review/backup')
 const start=Date.now()
 await a.locator('input[type=file]').setInputFiles({name:'copy.json',mimeType:'application/json',buffer:Buffer.from(saved)})
 await a.getByRole('button',{name:'Phục hồi vào hồ sơ trống',exact:true}).click()
 await a.locator('.srsHero').waitFor()
 console.log('restore ms',Date.now()-start)
 const restored=await stores(a)
 assert.equal(await digest(restored),await digest(data))
 check(restored.books)
 const last=rebuild(restored.books).at(-1)
 await a.evaluate(async({id,hash,edits,rev,stamp})=>{
   const db=await new Promise(ok=>{const r=indexedDB.open('jpd316-study');r.onsuccess=()=>ok(r.result)})
   const tx=db.transaction(['heads','books'],'readwrite')
   for(let i=0;i<200;i++){
     const parent=stamp,at=Date.now()
     stamp=crypto.randomUUID();rev++
     tx.objectStore('books').add({id,hash,stamp,rev,at,parent,edits:[{...edits[0],at,rev,value:'Note '+i}]})
     tx.objectStore('heads').put({id,rev,stamp})
   }
   await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=no})
   db.close()
 },{id:last.id,hash,rev:last.rev,stamp:last.stamp,edits:last.edits})
 await a.goto(root+'#/review/backup')
 const extended=await download(a)
 const more=JSON.parse(extended).stores
 assert.equal(more.books.length,361)
 assert.equal(more.books.filter(r=>r.pack).length,1)
 const second=await page(),opened=Date.now()
 await second.goto(root+'#/review/backup');await second.locator('.reviewPrefs').waitFor()
 const arrived=Date.now()
 await second.locator('input[type=file]').setInputFiles({name:'extended.json',mimeType:'application/json',buffer:Buffer.from(extended)})
 await second.getByRole('button',{name:'Phục hồi vào hồ sơ trống',exact:true}).click()
 await second.locator('.srsHero').waitFor()
 const finished=Date.now()
 assert.equal(await digest(await stores(second,[...original,...added,'studySets','flips'])),await digest(more))
 await second.reload();await second.locator('.srsHero').waitFor()
 assert.equal(await digest(await stores(second,[...original,...added,'studySets','flips'])),await digest(more))
 console.log('361 blank open, restore, check and reopen ms',arrived-opened,finished-arrived,Date.now()-finished)
 assert.equal(rebuild(more.books,true).at(-1).edits[0].value,'Note 199')
 console.log('PASS rollback transaction + v4 direct export, v6 migrate & restore')
}finally{await b.close()}
