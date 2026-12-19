import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {preview} from 'vite'
import {stores} from './legacy.mjs'
import fs from 'node:fs'
import path from 'node:path'

assert(!process.env.JPD_SITE,'Use local Pages only')
const channel=process.argv[2]??'chrome'
assert(['chrome','msedge'].includes(channel))
const out=process.env.JPD_RC_OUT
const log={channel,cases:[],failures:[],errors:[],shots:{},paint:[]}
const write=()=>{if(out){fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,channel+'.json'),JSON.stringify(log,null,2))}}
const server=await preview({configFile:false,base:'/jpd316/',appType:'mpa',build:{outDir:'dist'},preview:{host:'127.0.0.1',port:4547,strictPort:false}})
const base='http://127.0.0.1:'+server.httpServer.address().port+'/jpd316/'
let b
const first=(p,s)=>p.locator(s).first()
const btn=(p,name)=>p.getByRole('button',{name,exact:true}).first()
const ready=(p,s)=>first(p,s).waitFor()
const shot=async(p,name)=>{
  if(!out)return
  const file=channel+'-'+name+'.png'
  await p.screenshot({path:path.join(out,file),animations:'disabled'})
}
const heads=async p=>(await stores(p,['heads'])).heads
const list=async p=>{
  await ready(p,'.vHero [data-resume-study]')
  assert.equal(new Set((await heads(p)).map(h=>h.id)).size,0)
}
const all=async p=>{
  await ready(p,'.wordList a')
  const rows=await heads(p)
  assert.equal(rows.length,20)
  assert.equal(new Set(rows.map(h=>h.id)).size,20)
}
async function test(name,run){
 const ctx=await b.newContext({viewport:{width:390,height:844},locale:'vi-VN',serviceWorkers:'block',colorScheme:'light'})
 ctx.setDefaultTimeout(25000)
 const expected=new Set()
 const extraContexts=[]
 const problems=[]
 function monitor(ctx){
 ctx.on('page',p=>{
   p.on('pageerror',e=>problems.push('js '+e.message.slice(0,140)))
   p.on('console',m=>{
     if(m.type()!=='error')return
     if(expected.has(new URL(m.location().url||'about:blank').pathname)&&m.text().includes('Failed to load resource'))return
     problems.push('console '+m.text().slice(0,140))
   })
 })
 ctx.on('request',r=>{
   if(r.url().startsWith('blob:')||r.url().startsWith('data:'))return
   if(!r.url().startsWith(base)||r.method()!=='GET'||r.url().includes('/course/pages/'))problems.push('scope')
 })
 ctx.on('requestfailed',r=>{if(!expected.has(new URL(r.url()).pathname)&&r.failure()?.errorText!=='net::ERR_ABORTED')problems.push('failed '+new URL(r.url()).pathname)})
 ctx.on('response',r=>{if(r.status()>=400&&!expected.has(new URL(r.url()).pathname))problems.push('http '+r.status())})
 }
 monitor(ctx)
 const separate=async()=>{
   const second=await b.newContext({serviceWorkers:'block'})
   extraContexts.push(second)
   monitor(second)
   return second.newPage()
 }
 try{
   const p=await ctx.newPage()
   await run(p,expected,ctx,separate)
   assert.deepEqual(problems,[])
   log.cases.push(name); console.log('ok',name)
 }catch(e){
   log.failures.push([name,e.stack.slice(0,600)])
   console.error('FAIL',name,e.stack.slice(0,420))
 }finally{
   await Promise.all(extraContexts.map(c=>c.close()))
   await ctx.close()
   log.errors.push(...problems)
   write()
 }
}
const intercept=async(p,expected,file,code)=>{
 const target=new URL('course/'+file+'.json',base)
 expected.add(target.pathname)
 const pattern=target.href+'?v=*'
 const mock=r=>{
   assert.match(r.request().url(),/\?v=[0-9a-f]{64}$/)
   return code?r.fulfill({status:code,contentType:'application/json',body:'{}'}):r.abort('internetdisconnected')
 }
 await p.route(pattern,mock)
 return ()=>p.unroute(pattern,mock)
}
const retry=p=>btn(p,'Thử lại')
const observe=async(p,name)=>{
  await ready(p,'[role=alert]')
  await p.evaluate(()=>document.fonts.ready)
  const result={alerts:await p.locator('[role=alert]').allInnerTexts(),actions:await p.locator('.vHero a,.vHero button').allInnerTexts(),count:(await heads(p)).length,chapters:await p.locator('.chapter').count()}
  log.shots[name]=result
  await shot(p,name)
  return result
}
async function cold(p,expected,[name,file,code,route]){
  const off=await intercept(p,expected,file,code)
  await p.goto(base+route)
  const state=await observe(p,name)
  assert.equal(state.count,0)
  assert.equal(state.alerts.length,1)
  assert(!state.alerts[0].includes('vẫn có thể học bài đã lưu'))
  assert.equal(state.chapters,0)
  assert.equal(await p.locator('[data-resume-study],.chapter,.vHero a,.wordList,.questionCard,.mixFilters').count(),0)
  assert.equal(await retry(p).count(),1)
  if(file!=='index')assert.match(state.alerts[0],new RegExp('Bài '+Number(file.slice(-2))+'\\b'))
  if(code===200)assert.match(state.alerts[0],/xác minh/)
  await off()
  await p.waitForFunction(()=>document.activeElement?.matches('.courseNotice button'))
  assert(await retry(p).evaluate(e=>document.activeElement===e))
  await p.keyboard.press('Tab')
  assert(await p.evaluate(()=>document.activeElement?.tagName==='A'))
  await p.keyboard.press('Shift+Tab')
  await p.keyboard.press('Enter')
  await p.locator('[role=alert]').waitFor({state:'detached'})
  if(route==='#/'){
    await list(p)
    await first(p,'[data-resume-study]').click()
    await all(p)
  }else if(route===''||route.startsWith('#/study')){
    if(!route)await first(p,'[data-resume-study]').click()
    await all(p)
    assert(p.url().includes(route||'#/study/jp-l01/'))
  }else{
    await ready(p,route==='#/mix'?'.mix':route==='#/review'?'.srsHero':route==='#/library'?'main input':'.configuration')
    assert(p.url().endsWith(route))
  }
}
const dark='rgb(16, 29, 26)',light='rgb(247, 249, 248)'
async function paint(p,label,want,route){
 const start=Promise.withResolvers(),gate=Promise.withResolvers()
 const hold=async r=>{start.resolve();await gate.promise;await r.continue()}
 const pattern='**/assets/index-*.js'
 await p.route(pattern,hold)
 const read=()=>p.evaluate(()=>({bg:getComputedStyle(document.body).backgroundColor,scheme:getComputedStyle(document.documentElement).colorScheme,
    paint:performance.getEntriesByType('paint').map(e=>[e.name,e.startTime]),content:!!document.body.innerText.trim()}))
 let before
 let timer
 try{
   const loading=route===undefined?p.reload({waitUntil:'commit'}):p.goto(base+route,{waitUntil:'commit'})
   await loading
   await Promise.race([start.promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('missing main bundle')),12000)})])
   await p.waitForFunction(()=>performance.getEntriesByName('first-contentful-paint').length&&document.body.innerText.trim())
   before=await read()
   await shot(p,label+'-first')
 }finally{
   clearTimeout(timer)
   gate.resolve()
   await p.waitForLoadState("domcontentloaded")
   await p.unroute(pattern,hold)
 }
 await ready(p,route?.startsWith('#/study/')?'.wordList':'.vHero')
 const after=await read()
 log.paint.push({label,before,after})
 await shot(p,label+'-ready')
 assert.deepEqual(before.paint.map(x=>x[0]),['first-paint','first-contentful-paint'])
 for(const state of [before,after]){
   assert.equal(state.content,true)
   assert.equal(state.bg,want)
   assert.equal(state.scheme,want===dark?'dark':'light')
 }
}
const cases=[
 ['partial','books/20',404,'#/'],['corrupt','books/11',200,'#/'],['index','index',503,'#/'],
 ['first','books/01',503,''],['mid','books/10',0,'#/study/jp-l11'],['search','books/20',404,'#/library'],
 ['practice','books/19',404,'#/practice/jp-l01'],['mix','books/02',404,'#/mix'],['review','books/12',404,'#/review']
]
try{
 b=await chromium.launch({channel,headless:true})
 log.version=b.version()
 for(const c of cases)await test(c[0],(p,x)=>cold(p,x,c))
 await test('dark',async p=>{
   await p.goto(base+'#/')
   await list(p)
   await btn(p,'Chế độ tối').click()
   await p.locator('html.dark').waitFor()
   await paint(p,'dark',dark)
 })
await test('saved and partial',async(p,expected,ctx,separate)=>{
 await p.goto(base)
 await first(p,'[data-resume-study]').click()
 await all(p)
 await p.goto(base+'#/review/backup')
 await ready(p,'.reviewPrefs')
 const off=await intercept(p,expected,'index',503)
 await p.reload()
 await ready(p,'[role=alert]')
 await p.goto(base+'#/library')
 await ready(p,'.chapter')
 assert.equal((await heads(p)).length,20)
 assert.equal(await p.locator('.chapter').count(),20)
 await first(p,'.lessonName').click()
 await all(p)
 await off()
 await p.goto(base+'#/review/backup')
 await ready(p,'.reviewPrefs')
 // Synthetic independent profile containing the exact first edition of lesson one.
 const original=await stores(p,['books','heads'])
 const q=await separate()
 try{
   q.setDefaultTimeout(25000)
   await q.goto(base+'#/review/backup')
   await ready(q,'.reviewPrefs')
   await q.evaluate(async data=>{
     const db=await new Promise((ok,fail)=>{const r=indexedDB.open('jpd316-study');r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)})
     await new Promise((ok,fail)=>{
       const tx=db.transaction(['books','heads'],'readwrite')
       for(const key of ['books','heads'])for(const row of data[key])tx.objectStore(key).add(row)
       tx.oncomplete=ok;tx.onabort=()=>fail(tx.error)
     })
     db.close()
   },Object.fromEntries(Object.entries(original).map(([k,v])=>[k,v.filter(r=>r.id==='jp-l01')])))
   const restore=await intercept(q,expected,'books/20',404)
   await q.goto('about:blank')
   await q.goto(base+'#/library')
   const state=await observe(q,'saved')
   assert.equal(state.count,1)
   await first(q,'.lessonName').click()
   await ready(q,'.wordList')
   assert.equal((await heads(q)).length,1)
   assert.equal(state.chapters,1)
   await q.goto(base+'#/library')
   const search=first(q,'[aria-label="Tìm trong mọi bài"]')
   await search.fill('日')
   await q.goto(base+'#/study/jp-l20')
   await ready(q,'[role=alert]')
   assert.equal(await q.locator('.wordList').count(),0)
   await restore()
   await retry(q).click()
   await all(q)
   assert(q.url().includes('jp-l20'))
 }finally{await q.context().close()}
})
await test('race',async(p,x,c)=>{
 const q=await c.newPage()
 await Promise.all([p,q].map(async page=>{await page.goto(base+'#/');await list(page)}))
 await Promise.all([p,q].map(page=>first(page,'[data-resume-study]').click()))
 await Promise.all([p,q].map(all))
 assert.equal((await stores(q,['books'])).books.length,20)
})
await test('slow',async(p,expected)=>{
 const restore=await intercept(p,expected,'books/20',404)
 await p.goto(base+'#/')
 await ready(p,'[role=alert]')
 await restore()
 let count=0
 const gate=Promise.withResolvers()
 await p.route('**/course/books/20.json*',async r=>{count++;await gate.promise;await r.continue()})
 try{
   const request=p.waitForRequest('**/course/books/20.json*')
   await retry(p).evaluate(b=>{b.click();b.click();b.click()})
   await request
   assert.equal((await heads(p)).length,0)
   assert.equal(await p.locator('[data-resume-study]').count(),0)
 }finally{gate.resolve()}
 await list(p)
 assert.equal(count,1)
})
for(const [label,value,route,os,want] of [
 ['light',JSON.stringify({dark:false,vi:false,ruby:false}),'','dark',light],
 ['deep',JSON.stringify({dark:true,vi:false,ruby:true}),'#/study/jp-l01','light',dark],
 ['bad','{','#/','dark',light],
 ['missing',null,'#/','dark',light],
 ['denied',null,'#/','dark',light]
]){
 await test(label,async p=>{
   await p.emulateMedia({colorScheme:os})
   await p.addInitScript(({value,label})=>{
     if(value!==null)localStorage.setItem('jpd316:display',value)
     if(label==='denied')Object.defineProperty(window,'localStorage',{get(){throw new DOMException('blocked','SecurityError')}})
   },{value,label})
   await paint(p,label,want,route)
   if(label!=='denied')assert.equal(await p.evaluate(()=>localStorage.getItem('jpd316:display')),value)
 })
}
await test('tabs',async(p,x,c)=>{
 await p.goto(base+'#/')
 await list(p)
 const q=await c.newPage()
 await q.goto(base+'#/settings')
 await ready(q,'header.vTop')
 await btn(p,'Chế độ tối').click()
 await ready(q,'html.dark')
 await q.goto(base+'#/library')
 await ready(q,'main input')
 await q.goBack()
 await ready(q,'html.dark')
 await btn(p,'Chế độ sáng').click()
 await ready(q,'html.light')
 await q.goForward()
 await ready(q,'html.light')
})
await test('atomic-write',async p=>{
 await p.goto(base+'#/')
 await list(p)
 await p.evaluate(()=>{
   const add=IDBObjectStore.prototype.add
   let i=0
   IDBObjectStore.prototype.add=function(...args){
     if(this.name==='books'&&++i===7)this.transaction.abort()
     return add.apply(this,args)
   }
 })
 await first(p,'[data-resume-study]').click()
 await ready(p,'[role=alert]')
 assert.match(await first(p,'[role=alert]').innerText(),/Không lưu/)
 assert.equal((await heads(p)).length,0)
 assert.equal((await stores(p,['books'])).books.length,0)
 await retry(p).click()
 await all(p)
})
await test('read recovery',async p=>{
 await p.addInitScript(()=>{
   const open=indexedDB.open.bind(indexedDB)
   indexedDB.open=(...a)=>{
     if(!window.allowed)throw new DOMException('denied','SecurityError')
     return open(...a)
   }
 })
 await p.goto(base+'#/')
 await ready(p,'.courseNotice')
 assert.equal(await retry(p).count(),1)
 assert.match(await first(p,'[role=alert]').innerText(),/Không đọc/)
 await p.evaluate(()=>{window.allowed=true})
 await retry(p).click()
 await list(p)
 await first(p,'[data-resume-study]').click()
 await all(p)
})
await test('another tab wins while retrying',async(p,expected,c)=>{
 const off=await intercept(p,expected,'books/20',404)
 await p.goto(base+'#/')
 await ready(p,'.courseNotice')
 await off()
 const gate=Promise.withResolvers()
 const stale=p.waitForRequest('**/course/books/20.json*')
 await p.route('**/course/books/20.json*',async r=>{
   await gate.promise
   await r.fulfill({status:200,body:'{}'})
 })
 try{
   await retry(p).click()
   await stale
   const q=await c.newPage()
   await q.goto(base)
   await first(q,'[data-resume-study]').click()
   await all(q)
   await ready(p,'.vHero')
   assert.equal((await heads(p)).length,20)
 }finally{gate.resolve()}
 await p.waitForLoadState('networkidle')
 assert.equal(await p.locator('[role=alert]').count(),0)
 assert.equal((await heads(p)).length,20)
})
await test('mixed draft refuses a missing source',async(p,expected)=>{
 await p.goto(base+'#/mix')
 await first(p,'[data-start-practice]').click()
 await ready(p,'.runHeader')
 await p.waitForFunction(()=>!document.querySelector('.saving'))
 const url=p.url()
 const prior=(await stores(p,['runs'])).runs
 const ids=Object.keys(prior[0].editions)
 assert(ids.length>1)
 const id=ids.at(-1)
 const file='books/'+id.slice(-2)
 await p.evaluate(async id=>{
   const db=await new Promise((ok,fail)=>{const q=indexedDB.open('jpd316-study');q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error)})
   await new Promise((ok,fail)=>{
     const tx=db.transaction(['heads','books'],'readwrite')
     const req=tx.objectStore('heads').get(id)
     req.onsuccess=()=>{tx.objectStore('books').delete(req.result.stamp);tx.objectStore('heads').delete(id)}
     tx.oncomplete=ok;tx.onabort=()=>fail(tx.error)
   })
   db.close()
 },id)
 const off=await intercept(p,expected,file,404)
 await p.reload()
 await p.getByText(/Thiếu nguồn của phiên luyện/).waitFor()
 assert.equal(await p.locator('.runHeader').count(),0)
 assert.deepEqual((await stores(p,['runs'])).runs,prior)
 await p.goto(base+'#/mix')
 await ready(p,'.mix')
 assert.equal(await p.locator('.resumeRunCard').count(),0)
 await p.goto(url)
 await off()
 await retry(p).click()
 await ready(p,'.runHeader')
 assert.equal(p.url(),url)
 assert.deepEqual((await stores(p,['runs'])).runs,prior)
})
 }finally{await b?.close();await server.close();write()}
assert.deepEqual(log.failures,[])
assert.deepEqual(log.errors,[])
assert.equal(log.cases.length,cases.length+14)
