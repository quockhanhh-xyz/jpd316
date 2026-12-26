import {chromium} from 'playwright'
import {seedV2,stores as legacyStores,compareOld,added,original} from './legacy.mjs'
import assert from 'node:assert/strict'
import {mkdtemp,readFile,rm,mkdir,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'

const clean=process.argv.includes('--clean')
const port=clean?4185:process.argv.includes('--preview')?4173:5173
let server
const root='http://127.0.0.1:'+port+'/'
import {enabled as capture,evidence} from './evidence.mjs'
const privateFile=process.argv.includes('--catalog')?process.env.JPD_CATALOG:undefined
if(process.argv.includes('--catalog')&&!privateFile)throw Error('Thiếu JPD_CATALOG để thử bộ chọn tệp.')
import {DefaultScheduler} from 'ts-fsrs'
import {parseDates} from '../app/src/scheduler.ts'
const startTime=Date.parse('2026-12-14T01:00:00.000Z')
async function mock(ctx){
  await ctx.addInitScript(t=>{window.testTime=t;Date.now=()=>window.testTime},startTime)
}
const profile=await mkdtemp(join(tmpdir(),'jpd316-test-'))
const failures=[]
let requests=0
let context,page
const marker=process.argv.includes('--probe')?await readFile('local/privacy-probe-02.txt','utf8').then(s=>s.trim()):null
async function launch(zoom=false){
  const dir=join(profile,zoom?'zoom':'normal')
  if(zoom){
    await mkdir(join(dir,'Default'),{recursive:true})
    await writeFile(join(dir,'Default','Preferences'),JSON.stringify({partition:{default_zoom_level:{x:Math.log(1.25)/Math.log(1.2)}}}))
  }
  context=await chromium.launchPersistentContext(dir,{channel:'chrome',headless:true,timezoneId:'America/Los_Angeles',viewport:zoom?null:{width:1440,height:900},serviceWorkers:'block',args:['--disable-background-networking','--disable-sync','--window-size=1440,900']})
  await mock(context)
  await context.route('**/*',route=>{
    const r=route.request()
    requests++
    if(r.url().startsWith('blob:'+root))return route.continue()
    if(!r.url().startsWith(root)||r.method()!=='GET'||(marker&&r.url().includes(marker))){
      failures.push('Yêu cầu ngoài phạm vi')
      return route.abort()
    }
    return route.continue()
  })
  context.on('response',r=>{
    if(r.status()>=400)failures.push('HTTP '+r.status()+' '+new URL(r.url()).pathname.split('/').at(-1))
  })
  page=context.pages()[0]??await context.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>failures.push('JS '+e.name))
  page.on('console',msg=>{if(msg.type()==='error'||msg.text().includes('にしくち')||marker&&msg.text().includes(marker))failures.push('console')})
  page.on('websocket',ws=>{
    if(!ws.url().startsWith('ws://127.0.0.1:'+port+'/'))failures.push('WebSocket ngoài')
    ws.on('framesent',({payload})=>{
      if(!String(payload).includes('ping'))failures.push('Gửi ngoài nhịp Vite')
    })
  })
}
const find=s=>page.locator(s)
const role=(name,r='button')=>page.getByRole(r,{name,exact:true})
const link=name=>role(name,'link')
const click=async s=>{await find(s).first().click();await frame()}
const frame=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
const ready=async s=>{await find(s).first().waitFor();await page.evaluate(()=>document.fonts.ready)}
async function shot(name){
  if(!capture)return
  await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())))
  const path=name+'.png'
  if(name==='zoom'){
    await page.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>null))))
    const client=await context.newCDPSession(page)
    const pic=await client.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false})
    await evidence(page,path,Buffer.from(pic.data,'base64'))
    await client.detach()
  }else await evidence(page,path,await page.screenshot({animations:'disabled',fullPage:true}))
}

const btn=async name=>{await role(name).click();await frame()}
const go=async name=>{await link(name).first().click();await frame()}
const idle=async()=>{await frame();await find('.saving').waitFor({state:'detached'})}
const refresh=async selector=>{await idle();await page.reload();await ready(selector)}

const read='Cách đọc cả từ',meaning='Nghĩa Nhật → Việt',reverse='Nhớ từ Việt → Nhật'
const main='/review',manager='/review/cards',prefs='/review/settings',backup='/review/backup'
const visit=async(path,selector)=>{await page.goto(root+'#'+path);await ready(selector)}
const entry=n=>'/learn/rendezvous/messages/'+(n===3?'suggest/scene/read/suggest':'confirm/scene/read/confirm')+'-west-1/west'
const confirm='Hoàn tác lần chấm gần nhất'
const jump=async t=>page.evaluate(t=>{window.testTime=t},t)
const stores=(p,names=[...original,...added,'studySets','flips'])=>legacyStores(p,names)
const snapshot=async(names)=>{await idle();return stores(page,names)}
const native=await DefaultScheduler()
async function download(p=page){
  const task=p.waitForEvent('download')
  await p.getByRole('button',{name:'Xuất bản sao JSON'}).click()
  const file=await task
  return readFile(await file.path(),'utf8')
}
async function choose(names,take=false){
  await btn('Chọn kỹ năng')
  await ready('.enrollList')
  for(const name of names)await page.locator('.enrollList label').filter({hasText:name}).first().locator('input').check()
  if(take)await shot('choose')
  await btn('Lưu lựa chọn ('+names.length+')')
  await click('.enrollDone a')
  await ready('.srsHero')
  await idle()
}
async function layout(){
  await page.evaluate(()=>document.fonts.ready)
  const problems=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.reviewPage,.srsCard,.srsHero,.srsRatings,.enrollBox,.managed,.srsBars,.reviewPrefs,.srsPrompt')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className||'page'))
  assert.deepEqual(problems,[])
}
async function narrow(){
  for(const width of [1440,1280,360]){
    await page.setViewportSize({width,height:850})
    await layout()
  }
  await page.setViewportSize({width:1440,height:900})
}
async function migrate(){
  const old=await context.newPage()
  const expected=await seedV2(old,root,true)
  await page.goto(root+'#/backup-v2')
  const v2=await download()
  assert.equal(JSON.parse(v2).database,2)
  compareOld(JSON.parse(v2).stores,expected)
  await page.goto(root+'#/review')
  await page.reload()
  await page.getByText('Tab cũ đang giữ kho dữ liệu').waitFor()
  await old.close()
  await ready('.srsHero')
  const rows=await snapshot()
  for(const k of added)assert.equal(rows[k].length,0)
  compareOld(rows,expected)
  assert.equal(await page.evaluate(async()=> (await indexedDB.databases())[0].version),6)
  console.log('OK v2 readonly export before upgrade, blocked old connection, v6 reopens and preserves five stores')
  return {expected,v2}
}
async function exercise(){
  await settings('12','87')
  await visit(entry(3),'.entryActions')
  await choose([meaning])
  const first=(await snapshot()).cardStates[0]
  assert.equal(first.anchor,'suggest-west-1')
  await visit(entry(6),'.entryActions')
  await btn('Chọn kỹ năng')
  await page.keyboard.press('Escape')
  await find('dialog[open]').waitFor({state:'detached'})
  assert.equal(await find('.entryActions').count(),1)
  await choose([meaning,read,reverse],true)
  const baseline=await snapshot()
  assert.equal(baseline.reviewSettings[0].newLimit,12)
  assert.equal(baseline.cardStates.length,3)
  const known=baseline.cardStates.find(c=>c.id===first.id)
  assert.equal(known.anchor,'confirm-west-1')
  assert.deepEqual(first.card,known.card)
  await narrow()
  await shot('today')
  await btn('Bắt đầu ôn')
  await ready('.questionSide')
  assert.equal(await find('.eyebrow').last().textContent(),meaning)
  await page.keyboard.press('Space')
  await ready('.answerSide')
  await btn('Nhớ')
  await ready('.questionSide')
  const next=await snapshot()
  assert.equal(next.reviewEvents.length,1)
  for(const c of baseline.cardStates.filter(c=>c.id!==first.id))assert.deepEqual(next.cardStates.find(x=>x.id===c.id),c)
  assert.equal(await find('.srsCard .eyebrow').textContent(),reverse)
  assert.ok(!(await find('body').innerHTML()).includes('西口'))
  await btn('Bỏ qua')
  await ready('.questionSide')
  assert.equal(await find('.srsCard .eyebrow').textContent(),read)
  const before=await snapshot()
  const c=before.cardStates.find(c=>c.id.includes('/reading'))
  assert.ok(c)
  for(const s of [await find('body').innerHTML(),await find('body').ariaSnapshot(),decodeURI(page.url())])
    assert.ok(!s.includes('にしぐち')&&!s.includes('cửa Tây'))
  assert.equal(await find('rt,ruby,.srsAnswer,.srsRatings,a[href*="learn"]').count(),0)
  for(const n of '1234')await page.keyboard.press(n)
  await narrow()
  await shot('front')
  await find('.srsDraft').focus()
  await page.keyboard.type('1234 ')
  await page.keyboard.press('Control+z')
  await find('.srsDraft').evaluate(el=>{
    el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))
    document.querySelector('.reveal').click()
    document.body.dispatchEvent(new KeyboardEvent('keydown',{key:' ',isComposing:true,bubbles:true}))
    el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}))
  })
  assert.equal(await find('.questionSide').count(),1)
  assert.deepEqual(await snapshot(),before)
  await find('.srsDraft').fill('にしくち')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await ready('.srsRatings')
  assert.ok((await find('.srsCard').textContent()).includes('にしくち'))
  assert.equal((await snapshot()).reviewEvents.length,1)
  assert.equal(await find('.srsExample a').first().textContent(),'Xem mục')
  await go('Xem mục')
  await ready('.entryActions')
  assert.ok(page.url().includes('confirm-west-1'))
  await go('Quay lại')
  await ready('.srsRatings')
  await go('Tạm dừng')
  await go('JPD316 · Trang chủ')
  await ready('.home a[href="#/review"]')
  assert.ok(await link('Tiếp tục học').count()&&await link('Tiếp tục luyện').count())
  await context.close()
  await launch()
  await page.goto(root)
  await click('.home a[href="#/review"]')
  await go('Tiếp tục ôn')
  await ready('.answerSide')
  await page.evaluate(()=>{
    for(const opts of [{repeat:true},{isComposing:true},{keyCode:229}]){
      document.body.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'1',...opts}))
    }
  })
  assert.equal((await snapshot()).reviewEvents.length,1)
  const memory=JSON.parse(JSON.stringify(c.card),parseDates)
  const preview=async t=>{
    const expected=[...native.preview({card:memory,now:new Date(t)})].map(x=>x.card.dueAt.toISOString())
    await page.waitForFunction(values=>[...document.querySelectorAll('.srsRatings time')].map(x=>x.dateTime).join()===values.join(),expected)
    return expected
  }
  await preview(startTime)
  const at=startTime+90000
  await jump(at)
  const expected=await preview(at)
  await narrow()
  await shot('back')
  await page.setViewportSize({width:360,height:800})
  await btn('Chế độ tối')
  await layout()
  await shot('mobile-dark')
  await btn('Chế độ sáng')
  await page.setViewportSize({width:1440,height:900})
  await find('.srsRatings button').first().evaluate(b=>{b.click();b.click()})
  await ready('.srsResult')
  const rated=await snapshot()
  assert.equal(rated.reviewEvents.length,2)
  const saved=rated.cardStates.find(x=>x.id===c.id)
  assert.equal(saved.card.dueAt,expected[0])
  assert.deepEqual(saved.card,JSON.parse(JSON.stringify(native.review({card:memory,now:new Date(at),grade:1}).card)))
  await shot('result')
  await refresh('.srsResult')
  await jump(at)
  await page.keyboard.press('Control+z')
  await ready('.answerSide')
  await preview(at)
  const undone=await snapshot()
  const restored=undone.cardStates.find(x=>x.id===c.id)
  assert.deepEqual(restored.card,c.card)
  assert.equal(undone.reviewEvents.length,3)
  const voided=undone.reviewEvents.find(e=>e.type==='undo')
  assert.equal(voided.target,rated.reviewEvents.find(e=>e.rating===1).id)
  assert.equal(undone.reviewSessions[0].current,c.id)
  assert.equal(undone.reviewSessions[0].back,true)
  assert.deepEqual(undone.reviewSessions[0].skipped,before.reviewSessions[0].skipped)
  await shot('undo')
  await page.keyboard.press('Control+z')
  assert.equal((await snapshot()).reviewEvents.length,3)
  console.log('OK independent schedules, hidden front, keyboard, IME, close/reopen, real preview values, double click, undo last',new Date(at).toISOString(),expected)
  return {at,expected,c,baseline,undone}
}

async function temporary(){
  const temp=await context.browser().newContext({timezoneId:'America/Los_Angeles',serviceWorkers:'block'})
  await mock(temp)
  await temp.route('**/*',route=>{
    const r=route.request()
    if(!r.url().startsWith(root)||r.method()!=='GET')failures.push('Ngoài phạm vi bản sao')
    return r.url().startsWith(root)&&r.method()==='GET'?route.continue():route.abort()
  })
  const copy=await temp.newPage()
  copy.setDefaultTimeout(9000)
  copy.on('pageerror',e=>failures.push(e.name))
  return copy
}
async function importFile(p,content,valid=true,occupied=false){
  await p.goto(root+'#'+backup)
  await p.locator('.reviewPrefs input').setInputFiles({name:'copy.json',mimeType:'application/json',buffer:Buffer.from(content)})
  if(!valid){await p.getByText(/Bản sao không hợp lệ/).waitFor();return}
  await p.getByText(/hợp lệ ·/).waitFor()
  await p.getByRole('button',{name:'Phục hồi vào hồ sơ trống'}).click()
  if(occupied)await p.getByText(/Chỉ phục hồi vào hồ sơ trống/).waitFor()
  else await p.locator('.srsHero').waitFor()
}
async function upgradeThree(undone){
  const p=await temporary()
  const names=[...original,...added.slice(0,4)]
  const rows=Object.fromEntries(names.map(k=>[k,undone[k]]))
  try{
    await p.route(root,r=>r.fulfill({contentType:'text/html',body:'<html></html>'}),{times:1})
    await p.goto(root)
    await p.evaluate(rows=>new Promise((ok,fail)=>{
      const r=indexedDB.open('jpd316-study',3)
      r.onupgradeneeded=()=>{
        for(const [name,values] of Object.entries(rows)){
          const s=r.result.createObjectStore(name,{keyPath:name==='sessions'?'deck':['mistakes','stars'].includes(name)?'key':'id'})
          if(name==='cardStates'){s.createIndex('due','card.dueAt');s.createIndex('phase','card.state')}
          if(name==='reviewEvents'){s.createIndex('day','day');s.createIndex('card','cardId');s.createIndex('undo','target',{unique:true})}
          for(const value of values){
            const row=JSON.parse(JSON.stringify(value),(k,v)=>['lastReviewAt','dueAt','reviewTime'].includes(k)&&v?new Date(v):v)
            s.add(row)
          }
        }
      }
      r.onerror=()=>fail()
      r.onsuccess=()=>{r.result.close();localStorage.setItem('jpd316:display',JSON.stringify({dark:true,vi:false,ruby:true}));ok()}
    }),rows)
    await p.goto(root+'#/backup-v3');await p.reload()
    const download=p.waitForEvent('download')
    await p.getByRole('button',{name:'Xuất bản sao JSON'}).click()
    const text=await readFile(await (await download).path(),'utf8')
    assert.deepEqual(JSON.parse(text).stores,rows)
    assert.equal(await p.evaluate(async()=> (await indexedDB.databases())[0].version),3)
    await p.getByRole('link',{name:'Ôn hôm nay'}).click()
    await p.reload()
    await p.locator('.srsHero').waitFor()
    assert.deepEqual(await stores(p),undone)
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('jpd316:display')).dark),true)
    const v3=await temporary()
    try{await importFile(v3,text);assert.deepEqual(await stores(v3),undone)}finally{await v3.context().close()}
    console.log('OK preflight v3, direct upgrade to v6 and restore all nine stores including grade and undo')
  }finally{await p.context().close()}
}
async function compareBackups({expected,v2},{at,c,expected:estimates,baseline,undone}){
  await upgradeThree(undone)
  compareOld(undone,{...expected,sessions:baseline.sessions})
  assert.equal(undone.sessions[0].anchor,'confirm-west-1')
  const cursor=page.url()
  await visit(backup,'.reviewPrefs')
  const file=await download()
  assert.deepEqual(JSON.parse(file).stores,undone)
  assert.equal(undone.reviewSettings[0].oldLimit,87)
  const copy=await temporary()
  try{
    await importFile(copy,v2)
    compareOld(await stores(copy),expected)
  }finally{await copy.context().close()}
  const twin=await temporary()
  try{
    await importFile(twin,file)
    assert.deepEqual(await stores(twin),undone)
    assert.deepEqual(await twin.evaluate(()=>JSON.parse(localStorage.getItem('jpd316:display'))),{dark:false,ruby:true,vi:true,auto:true,hanViet:true,hanVietInList:false})
    await importFile(twin,'{',false)
    await importFile(twin,file,true,true)
    assert.deepEqual(await stores(twin),undone)
    for(const p of [page,twin]){
      await p.evaluate(t=>{window.testTime=t},at)
      await p.goto(cursor)
      await p.locator('.answerSide').waitFor()
      await p.keyboard.press('3')
      await p.locator('.srsResult').waitFor()
    }
    const rows=await snapshot()
    const other=await stores(twin)
    assert.deepEqual(other.cardStates,rows.cardStates)
    const graded=rows=>rows.reviewEvents.find(e=>e.type==='grade'&&!undone.reviewEvents.some(o=>o.id===e.id))
    assert.ok(graded(rows)?.log)
    assert.deepEqual(graded(other).log,graded(rows).log)
    assert.equal(rows.cardStates.find(x=>x.id===c.id).card.dueAt,estimates[2])
    assert.equal(rows.reviewEvents.length,4)
    assert.equal(rows.reviewEvents.filter(e=>e.cardId===c.id&&e.type==='grade'&&!rows.reviewEvents.some(x=>x.target===e.id)).length,1)
    assert.ok((await find('.srsResult h1').textContent()).includes('2 thẻ · 2 lượt'))
    compareOld(rows,undone)
  }finally{await twin.context().close()}
  await visit('/results/'+expected.runs[0].id,'.summaryBox')
  assert.ok((await find('.summaryBox').textContent()).includes('4/5'))
  assert.ok(await find('.summaryBox .addSrs').count())
  await visit('/results/'+expected.runs[1].id,'.summaryBox')
  await page.getByText('1/1',{exact:true}).waitFor()
  await visit('/practice/run/'+expected.runs[2].id,'.response input')
  assert.equal(await find('.response input').inputValue(),'にし')
  await visit('/errors','.errorRow')
  assert.ok(await find('.errorRow .addSrs').count())
  console.log('OK v2 and v6 restore, invalid and duplicate imports rejected, equal Good on two profiles, original 4/5, corrected 1/1 and draft')
}

async function settings(newLimit,oldLimit='100',goal='90'){
  await visit(prefs,'.reviewPrefs')
  for(const [i,value] of [newLimit,oldLimit].entries()){
    const checkbox=find('.reviewPrefs input[type=checkbox]').nth(i)
    await checkbox.setChecked(value===null)
    if(value!==null)await find('.reviewPrefs input[type=number]').nth(i).fill(value)
  }
  const advanced=find('.reviewPrefs details.advanced')
  if(!(await advanced.evaluate(e=>e.open)))await advanced.locator('summary').click()
  await find('.reviewPrefs input[type=number]').last().fill(goal)
  await btn('Lưu cài đặt')
  await ready('.srsHero')
}
async function fault(mode){
  const previous=await snapshot()
  await page.evaluate(mode=>{
    if(mode==='closed'){
      const original=IDBDatabase.prototype.transaction
      IDBDatabase.prototype.transaction=function(...args){
        if(args[1]==='readwrite'){
          IDBDatabase.prototype.transaction=original
          throw new DOMException('Connection closing','InvalidStateError')
        }
        return original.apply(this,args)
      }
      return
    }
    const original=IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add=function(...args){
      if(this.name==='reviewEvents'){
        IDBObjectStore.prototype.add=original
        if(mode==='quota')throw new DOMException('full','QuotaExceededError')
        const req=original.apply(this,args)
        req.onsuccess=()=>this.transaction.abort()
        return req
      }
      return original.apply(this,args)
    }
  },mode)
  await btn('Quên')
  await page.getByText(/Chưa lưu được lịch ôn/).waitFor()
  assert.ok(await find('.answerSide').count())
  assert.deepEqual(await snapshot(),previous)
}
async function manageAndDue(){
  const before=(await snapshot()).cardStates
  await settings('0','0','92')
  assert.deepEqual((await snapshot()).cardStates,before)
  assert.ok(await role('Ôn thêm hôm nay').count())
  await settings(null,null)
  assert.equal((await snapshot()).reviewSettings[0].oldLimit,null)
  await settings('1','0')
  await btn('Ôn thêm hôm nay')
  await btn('Bắt đầu ôn')
  await btn('Hiện đáp án')
  await fault('quota')
  await fault('closed')
  await fault('abort')
  await btn('Quên')
  await ready('.srsResult')
  const rows=await snapshot(),graded=rows.cardStates.find(x=>x.id.includes('/reverse'))
  assert.equal(rows.reviewEvents.length,5)
  const at=Date.parse(graded.card.dueAt)
  await go('Về Ôn hôm nay')
  await jump(at-1)
  await page.waitForTimeout(1150)
  assert.equal(await role('Bắt đầu ôn').count(),0)
  await jump(at)
  await role('Bắt đầu ôn').waitFor()
  await shot('forecast')
  await visit(manager,'.managed')
  await find('[aria-label="Tìm kiếm"]').fill('cua tay')
  await find('select[aria-label="Loại kiến thức"]').selectOption('word')
  await find('select[aria-label="Kỹ năng"]').selectOption('reverse')
  await find('select[aria-label="Trạng thái"]').selectOption({label:'Có thể ôn'})
  assert.equal(await find('.managed').count(),1)
  await click('.managed summary')
  await btn('Tạm dừng')
  assert.equal(await find('.managed').count(),0)
  await visit(entry(6),'.entryActions')
  await choose([reverse])
  const paused=(await snapshot()).cardStates.find(x=>x.id===graded.id)
  assert.equal(paused.paused,true)
  assert.deepEqual(paused.card,graded.card)
  await jump(at+7*86400000)
  await visit(manager,'.managed')
  await find('select[aria-label="Trạng thái"]').selectOption({label:'Tạm dừng'})
  await click('.managed summary')
  await btn('Bật lại')
  await find('select[aria-label="Trạng thái"]').selectOption({label:'Có thể ôn'})
  assert.equal(await find('.managed').count(),1)
  await find('select[aria-label="Trạng thái"]').selectOption('')
  await find('select[aria-label="Kỹ năng"]').selectOption('reading')
  await click('.managed summary')
  await narrow()
  await shot('history')
  await visit(main,'.srsHero')
  await page.getByText(/Tách riêng 3 thẻ quá hạn/).waitFor()
  assert.equal((await snapshot()).cardStates.find(x=>x.id===graded.id).card.dueAt,graded.card.dueAt)
  await btn('Bắt đầu ôn')
  await btn('Kết thúc sớm')
  assert.equal((await snapshot()).reviewEvents.length,5)
  console.log('OK next-grade settings, 0, unlimited, extra, write failures (quota, connection, abort), deadline -1 ms then exact without reload, paused re-add, 7 days late')
}
async function privacy(){
  const before=await snapshot()
  if(privateFile){
    await visit('/data','.picker')
    const pick=page.waitForEvent('filechooser')
    await role('Chọn tệp để xem danh mục').click()
    await (await pick).setFiles(resolve(privateFile))
    await ready('.metrics')
    assert.equal(await find('[data-stat="Đủ điều kiện ôn"]').textContent(),'0')
    await btn('Đóng danh mục')
    await refresh('.picker')
    assert.equal(await find('input[type=file]').evaluate(e=>e.files.length),0)
    assert.deepEqual(await snapshot(),before)
    console.log('OK private chooser does not change any of 14 stores')
  }
  if(marker)assert.ok(!JSON.stringify(before).includes(marker))
  const expected=Object.keys(before).sort()
  assert.deepEqual(expected,[...original,...added,'studySets','flips'].sort())
}

async function twoSkills(){
  const originalPage=page
  page=await temporary()
  try{
    await visit(entry(6),'.entryActions')
    await choose([meaning,read])
    await btn('Bắt đầu ôn')
    await btn('Hiện đáp án')
    await btn('Nhớ')
    await ready('.questionSide')
    await btn(confirm)
    await ready('.answerSide')
    assert.equal(await find('.srsCard .eyebrow').textContent(),meaning)
    assert.ok((await snapshot()).cardStates.every(x=>x.card.reps===0))
    await btn('Nhớ')
    await ready('.questionSide')
    await btn('Hiện đáp án')
    await btn('Quên')
    await refresh('.srsResult')
    const rows=await snapshot()
    const get=tag=>rows.cardStates.find(c=>c.id.endsWith(tag)).card
    assert.ok(get('/meaning').dueAt>get('/reading').dueAt)
    assert.equal(rows.mistakes.length+rows.attempts.length,0)
    await go('Về Ôn hôm nay')
    await jump(Date.parse(get('/reading').dueAt))
    await btn('Bắt đầu ôn')
    await ready('.questionSide')
    assert.equal(await find('.srsCard .eyebrow').textContent(),read)
    assert.equal((await snapshot()).sessions[0].anchor,'confirm-west-1')
    console.log('OK two skills from message 6, undo mid-session, only forgotten reading returns, no free attempts')
  }finally{await page.context().close();page=originalPage}
}
async function competing(){
  await context.close()
  await launch(true)
  await visit(entry(6),'.entryActions')
  await choose([meaning,read,reverse])
  await settings('1')
  const beforeMidnight=Date.parse('2026-12-14T16:59:00Z')
  await jump(beforeMidnight)
  await btn('Bắt đầu ôn')
  await btn('Hiện đáp án')
  const first=page.url()
  const other=await context.newPage()
  other.setDefaultTimeout(9000)
  await other.goto(root+'#/review')
  await other.evaluate(t=>{window.testTime=t},beforeMidnight)
  const button=(p,name)=>p.getByRole('button',{name,exact:true})
  await button(other,'Bắt đầu lại').click()
  await other.locator('dialog').getByRole('button',{name:'Bắt đầu lại'}).click()
  await button(other,'Bỏ qua').click()
  await other.locator('.srsCard .eyebrow').filter({hasText:reverse}).waitFor()
  await button(other,'Hiện đáp án').click()
  await other.locator('.answerSide').waitFor()
  const rate=p=>button(p,'Nhớ').evaluate(b=>{b.click();b.click()})
  if(await button(page,'Nhớ').isVisible())await rate(page)
  await rate(other)
  await page.waitForTimeout(500)
  let rows=await snapshot()
  assert.equal(rows.reviewEvents.length,1)
  assert.equal(rows.cardStates.filter(c=>c.card.reps===1).length,1)
  assert.ok(rows.reviewSessions.some(s=>s.cancelled&&first.endsWith(s.id)))
  const winner=rows.reviewEvents[0].session
  await other.close()
  await visit(main,'.srsHero')
  assert.ok((await find('.srsHero h2').textContent()).includes('0 thẻ'))
  await jump(beforeMidnight+120000)
  await role('Bắt đầu ôn').waitFor()
  assert.ok((await find('.srsHero h2').textContent()).includes('1 thẻ'))
  await btn('Bắt đầu ôn')
  await btn('Hiện đáp án')
  const same=await context.newPage()
  same.setDefaultTimeout(9000)
  await same.goto(page.url())
  await same.evaluate(t=>{window.testTime=t},beforeMidnight+120000)
  await same.locator('.answerSide').waitFor()
  await Promise.all([rate(page),rate(same)])
  await page.waitForTimeout(500)
  rows=await snapshot()
  assert.equal(rows.reviewEvents.length,2)
  assert.equal(new Set(rows.reviewEvents.map(e=>e.day)).size,2)
  assert.ok(await find('.reviewNotice').count()||await same.locator('.reviewNotice').count())
  await page.goto(first.slice(0,first.lastIndexOf('/')+1)+winner)
  await ready('.srsResult')
  await same.goto(root+'#'+manager)
  await same.locator('.managed').first().waitFor()
  const label=rows.reviewEvents.find(e=>e.session===winner).cardId.includes('/reverse')?reverse:meaning
  const target=same.locator('.managed').filter({hasText:label}).first()
  await target.locator('summary').click()
  await target.getByRole('button',{name:'Tạm dừng'}).click()
  await target.getByRole('button',{name:'Bật lại'}).waitFor()
  await btn(confirm)
  await page.getByText(/Thao tác cũ chưa được ghi/).waitFor()
  assert.equal((await snapshot()).reviewEvents.length,2)
  await same.close()
  console.log('OK two tabs competing for last slot and same card, VN midnight in Los Angeles, stale undo blocked')
}
async function zoom(){
  assert.ok(Math.abs(await page.evaluate(()=>devicePixelRatio)-1.25)<.001)
  await visit(main,'.srsHero')
  await layout()
  await btn('Chế độ tối')
  await layout()
  await shot('zoom')
  await visit(manager,'.managed')
  await layout()
  await click('.managed summary')
  await layout()
  console.log('OK Chrome 125%, 1440, 1280, 360, light and dark')
}

try{
  if(clean)server=await (await import('vite')).preview({preview:{port,strictPort:true}})
  await launch()
  const old=await migrate()
  const sample=await exercise()
  await compareBackups(old,sample)
  await manageAndDue()
  await privacy()
  await twoSkills()
  await competing()
  await zoom()
  assert.deepEqual(failures,[])
  console.log('OK',port,requests,'requests within local scope')
} catch(e){
  if(!page.isClosed()&&!privateFile)console.error((await page.locator('body').innerText()).slice(0,400))
  throw e
} finally{
  if(failures.length)console.error(failures.slice(0,5))
  await context?.close()
  await server?.close()
  await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:400})
}
