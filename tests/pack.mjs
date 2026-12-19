import {chromium} from 'playwright'
import {stores} from './legacy.mjs'
import {example} from './packFixture.mjs'
import {enabled,evidence} from './evidence.mjs'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const flag=x=>process.argv.includes('--'+x)
const clean=flag('clean'),privateTest=flag('private'),preview=flag('preview')
const port=clean?4186:preview?4173:5173,root='http://127.0.0.1:'+port+'/'
const input=process.env.JPD_PACK,catalog=process.env.JPD_CATALOG
if(privateTest&&(!input||!catalog))throw Error('Cần JPD_PACK và JPD_CATALOG.')
const marker=flag('probe')?(await readFile('local/privacy-probe-02.txt','utf8')).trim():'temporary-note-908'
const failures=[],metrics={}
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const file=x=>({name:'example.json',mimeType:'application/json',buffer:Buffer.from(typeof x==='string'?x:JSON.stringify(x))})
let server,page,browser
const f=s=>page.locator(s),button=name=>page.getByRole('button',{name,exact:true})
const click=async name=>button(name).first().click()
const ready=async s=>f(s).first().waitFor()
const idle=async()=>{await page.waitForTimeout(120);await f('.saving').first().waitFor({state:'detached'})}
const visit=async(path,selector)=>{await page.goto(root+'#'+path);await ready(selector)}
const snap=async()=>{await idle();return {...await stores(page),...await stores(page,['studySets','flips'])}}
const shot=async name=>{
  if(!enabled||flag('lessons')||flag('course'))return
  await page.evaluate(()=>document.fonts.ready)
  await evidence(page,name+'.png',await page.screenshot({animations:'disabled'}))
}
const use=async()=>{
  const c=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:950},serviceWorkers:'block'})
  await c.addInitScript(()=>{window.fakeNow=Date.parse('2026-12-14T01:00:00Z');Date.now=()=>window.fakeNow})
  await c.route('**/*',r=>{
    if(r.request().url().startsWith(root)&&r.request().method()==='GET'&&!r.request().url().includes(marker))return r.continue()
    failures.push('network');return r.abort()
  })
  page=await c.newPage()
  page.on('pageerror',e=>{failures.push(e.name);if(!privateTest)console.log(e.stack?.slice(0,350))})
  page.on('console',m=>{if(m.type()==='error'||m.text().includes(marker))failures.push('console')})
  page.setDefaultTimeout(flag('batch')?45000:7000)
}
const choose=async value=>{await visit('/import','.fileBox');await f('.fileBox input').setInputFiles(value)}
const open=async value=>{
  await choose(value)
  await ready('.book .sheet')
  await click('Xác nhận nhập')
  await ready('.wordList a')
  await idle()
}
const exportFile=async()=>{
  await visit('/review/backup','.reviewPrefs')
  const d=page.waitForEvent('download')
  await click('Xuất bản sao JSON')
  return readFile(await (await d).path(),'utf8')
}
const restore=async text=>{
  await visit('/review/backup','.reviewPrefs')
  await f('.srsFile input').setInputFiles(file(text))
  await click('Phục hồi vào hồ sơ trống')
  await ready('.srsHero')
}
async function readAndRate(value,real){
  await use()
  if(real){
    await visit('/','.home')
    await checkWidth()
    await shot('empty')
  }
  const start=performance.now()
  await open(value)
  metrics.open=Math.round(performance.now()-start)
  await shot(real?'lesson':'garden')
  await f('.wordList a').first().click()
  await ready('.gloss')
  const origin=page.url()
  const answer=await f('.reading').first().textContent()
  await click('Ghi chú và chỉnh sửa')
  await page.getByLabel('Ghi chú',{exact:true}).fill(marker)
  await click('Lưu chỉnh sửa')
  await ready('.myNote')
  await f('.vDetail .vStar').click()
  await f('a').filter({hasText:'Luyện mục này'}).first().click()
  await f('[data-start-practice]').click()
  await ready('.response input')
  await f('.response input').evaluate(el=>{
    el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))
    el.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'Enter',isComposing:true}))
    el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}))
  })
  await page.waitForTimeout(230)
  assert.equal(await f('.myNote,rt,.explanation').count(),0)
  await f('.response input').fill('ああ')
  await idle();await page.reload();await ready('.response input')
  assert.equal(await f('.response input').inputValue(),'ああ')
  await click('Kiểm tra')
  await ready('.incorrect')
  await click('Thử lại')
  await f('.response input').fill(answer)
  await click('Kiểm tra')
  await click('Xem kết quả')
  await ready('.reportPage')
  const free=await snap()
  assert.equal(free.cardStates.length+free.reviewEvents.length,0)
  assert.equal(free.mistakes[0].fixed,true)
  await page.goto(origin);await ready('.vEntry')
  assert.equal(await f('.verify').count(),0)
  const t=performance.now()
  await click('Chọn kỹ năng')
  await page.keyboard.press('Escape')
  await f('dialog.vDialog[open]').waitFor({state:'detached'})
  assert.ok(await button('Chọn kỹ năng').evaluate(e=>document.activeElement===e))
  await click('Chọn kỹ năng')
  const choices=f('dialog.vDialog input:enabled')
  assert.ok(await choices.count()>=2)
  for(const label of ['Nghĩa Nhật → Việt','Cách đọc cả từ'])await f('.enrollList label').filter({hasText:label}).locator('input').check()
  await click('Lưu lựa chọn (2)')
  await ready('.enrollDone')
  metrics.select=Math.round(performance.now()-t)
  await visit('/review','.srsHero')
  await click('Bắt đầu ôn')
  for(const rate of ['Nhớ','Quên']){
    await ready('.questionSide')
    assert.equal(await f('rt,.srsAnswer,.myNote').count(),0)
    assert.ok(!(await f('body').textContent()).includes(marker))
    await click('Hiện đáp án')
    await ready('.srsRatings')
    const tick=performance.now()
    await click(rate)
    await ready(rate==='Quên'?'.srsResult':'.questionSide')
    metrics.grade=Math.round(performance.now()-tick)
  }
  await click('Hoàn tác lần chấm gần nhất')
  await ready('.srsRatings')
  await click('Nhớ')
  await ready('.srsResult')
  await page.reload();await ready('.srsResult')
  if(real)await shot('undo-rated')
  const saved=await snap()
  assert.equal(saved.reviewEvents.length,4)
  const e=performance.now(),backup=await exportFile()
  metrics.export=Math.round(performance.now()-e)
  assert.equal(hash(JSON.parse(backup).stores),hash(saved))
  await use()
  const r=performance.now()
  await restore(backup)
  metrics.restore=Math.round(performance.now()-r)
  assert.equal(hash(await snap()),hash(saved))
  await shot(real?'restored':'garden-restored')
  console.log('PASS import, study, draft, correction, enrollment, review, undo, current restore',metrics,Buffer.byteLength(backup),browser.version())
}
async function lastSlot(text){
  const prev=page
  await use()
  await restore(text)
  await visit('/review/settings','.reviewPrefs')
  await page.getByLabel('Thẻ mới',{exact:true}).fill('1')
  await click('Lưu cài đặt')
  await click('Bắt đầu ôn');await click('Hiện đáp án');await ready('.answerSide')
  const deckBefore=(await snap()).reviewSessions.find(s=>!s.ended).current.split('/')[0]
  const other=await page.context().newPage()
  other.setDefaultTimeout(8000)
  await other.goto(root+'#/review')
  const btn=(p,name)=>p.getByRole('button',{name,exact:true})
  await btn(other,'Bắt đầu lại').click()
  await other.locator('dialog').getByRole('button',{name:'Bắt đầu lại'}).click()
  await btn(other,'Bỏ qua').click()
  await btn(other,'Hiện đáp án').click()
  await other.locator('.answerSide').waitFor()
  const sessions=(await snap()).reviewSessions
  assert.equal(sessions.filter(s=>s.cancelled).length,1)
  assert.notEqual(sessions.find(s=>!s.ended).current.split('/')[0],deckBefore)
  if(await btn(page,'Nhớ').isVisible())await btn(page,'Nhớ').evaluate(b=>b.click())
  await btn(other,'Nhớ').click()
  await page.waitForTimeout(350)
  const after=await snap()
  assert.equal(after.reviewEvents.length,1)
  await other.close();await page.context().close()
  page=prev
  console.log('PASS two decks compete for one slot, one effective event')
}
async function collision(){
  await use()
  for(const deck of ['garden','garden-two']){
    await open(file(example(1,deck)))
    await f('.wordList a').first().click()
    await click('Chọn kỹ năng')
    await f('dialog.vDialog input').first().check()
    await click('Lưu lựa chọn (1)');await ready('.enrollDone')
    await click('Đóng')
    await link('Luyện mục này');await f('[data-start-practice]').click()
    await f('.response input').fill('な');await click('Kiểm tra')
    await click('Xem kết quả');await ready('.reportPage')
  }
  const two=await snap()
  await lastSlot(await exportFile())
  await page.addInitScript(()=>{delete window.BroadcastChannel})
  await page.reload();await ready('.reviewPrefs')
  assert.equal(two.mistakes.length,2);assert.equal(two.cardStates.length,2)
  await visit('/review','.srsHero')
  await click('Bắt đầu ôn');await click('Hiện đáp án')
  const original=page
  const current=(await snap()).reviewSessions[0].current.split('/')[0]
  page=await original.context().newPage()
  page.setDefaultTimeout(flag('batch')?45000:7000)
  const changed=example(2,current)
  changed.items[0].kana='ばな';changed.items[0].targets[0].answers=['ばな']
  await choose(file(changed));await click('Xác nhận cập nhật')
  await ready('.gloss')
  await original.getByRole('button',{name:'Nhớ',exact:true}).click()
  await original.getByText(/Học liệu vừa thay đổi/).waitFor()
  await idle()
  assert.equal((await snap()).reviewEvents.length,0)
  await visit('/review/cards','.managed')
  assert.equal(await f('.managed').filter({has:f('[role=alert]')}).count(),1)
  await visit('/review','.srsHero')
  if(await button('Bắt đầu lại').isVisible()){
    await click('Bắt đầu lại');await f('dialog').getByRole('button',{name:'Bắt đầu lại'}).click()
  }else await click('Bắt đầu ôn')
  await click('Hiện đáp án');await click('Nhớ')
  await ready('.srsResult')
  const rated=await snap()
  assert.equal(rated.reviewEvents.length,1)
  assert.ok(!rated.reviewEvents[0].cardId.startsWith(current+'/'))
  await original.close()
  console.log('PASS same ids isolated, update after reveal, stale grade rejected, second deck still available')
}
async function larger(text){
  const input=JSON.parse(text)
  const {stores}=input
  const {scheduler,parseDates}=await import('../app/src/scheduler.ts')
  const {day}=await import('../app/src/reviewPlan.ts')
  const {digest}=await import('../app/src/pack.ts')
  const exemplar=stores.reviewEvents.find(e=>e.type==='grade')
  const engine=await scheduler(exemplar.settings.retention)
  const before=JSON.parse(JSON.stringify(exemplar.before),parseDates)
  const events=[]
  let state=before
  const sessionId=crypto.randomUUID()
  for(let i=0;i<1000;i++){
    const at=+state.card.dueAt
    const {card,revlog}=engine.review({card:state.card,now:new Date(at),grade:1})
    const after={...state,card,rev:state.rev+1}
    const prior={id:sessionId,rev:i,current:state.id,back:true,skipped:[],cardRev:state.rev,updated:at,ended:false}
    events.push({...exemplar,id:crypto.randomUUID(),rating:1,at,day:day(at),session:sessionId,prior,oldDue:at,before:state,after,log:revlog})
    state=after
  }
  stores.reviewEvents=events;stores.cardStates=[state]
  stores.reviewSessions=[{id:sessionId,rev:1000,updated:+state.card.dueAt,back:false,skipped:[],ended:true}]
  for(const k of Object.keys(stores))input.counts[k]=stores[k].length
  delete input.checksum
  input.checksum=await digest(input)
  const bytes=JSON.stringify(input)
  await use()
  const tick=performance.now()
  await restore(bytes)
  const loaded=performance.now()
  const out=await exportFile()
  const written=performance.now()
  const output=JSON.parse(out)
  assert.equal(output.stores.reviewEvents.length,1000)
  assert.equal(hash(output.stores.cardStates),hash(JSON.parse(bytes).stores.cardStates))
  await page.evaluate(t=>{window.fakeNow=t},+state.card.dueAt)
  await visit('/review','.srsHero')
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await click('Bắt đầu ôn');await click('Hiện đáp án')
  const gradeStart=performance.now()
  await click('Nhớ');await ready('.srsResult')
  console.log('PASS 1000 synthetic events, bytes, restore/export/grade ms',Buffer.byteLength(bytes),Math.round(loaded-tick),Math.round(written-loaded),Math.round(performance.now()-gradeStart))
}
async function sameStores(before){
  assert.equal(hash(await snap()),hash(before))
}
const link=async name=>page.getByRole('link',{name,exact:true}).first().click()
async function checkWidth(){
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  assert.ok((await f('main').ariaSnapshot()).includes('heading'))
}
async function modes(deck){
  const baseline=await snap()
  const path='/practice/'+(deck??baseline.heads[0].id)
  for(const mode of ['Thẻ ghi nhớ','Ghép cặp','Kiểm tra tổng hợp','Học có hướng dẫn']){
    await visit(path,'.configuration')
    await click(mode)
    await f('[data-start-practice]').click()
    if(mode==='Thẻ ghi nhớ'){
      await click('Lật thẻ');await click('Đã nhớ');await click('Kết thúc')
    }else if(mode==='Ghép cặp'){
      await ready('.pairGrid')
      const run=(await snap()).runs.find(r=>r.filter.mode==='match'&&(!deck||r.questions[0].deckId===deck))
      for(const key of run.pairLeft){
        await f('.pairGrid > div:first-child button').nth(run.pairLeft.indexOf(key)).click()
        await f('.pairGrid > div:last-child button').nth(run.pairRight.indexOf(key)).click()
      }
      await click('Xem kết quả')
    }else if(mode==='Kiểm tra tổng hợp'){
      await click('Nộp bài');await click('Xác nhận nộp')
    }else{
      await ready('.questionCard')
      for(let i=0;i<12&&!await f('.reportPage').count();i++){
        await click('Bỏ qua')
        await ready('.explanation')
        await f('.questionCard .drillActions .primary').click()
        await page.waitForTimeout(100)
      }
    }
    await ready('.reportPage')
  }
  const rows=await snap()
  assert.equal(new Set(rows.runs.filter(r=>r.stage==='done'&&(!deck||r.questions[0].deckId===deck)).map(r=>r.filter.mode)).size,5)
  assert.equal(hash(rows.reviewEvents),hash(baseline.reviewEvents))
  assert.equal(hash(rows.cardStates),hash(baseline.cardStates))
  if(flag('batch')){
    assert.equal(hash(rows.reviewSettings),hash(baseline.reviewSettings))
    assert.equal(hash(rows.reviewSessions),hash(baseline.reviewSessions))
    console.log('PASS five modes completed for',deck)
    return
  }
  const backup=await exportFile()
  await use();await restore(backup);await sameStores(rows)
  if(flag('stress'))await larger(backup)
  console.log('PASS five modes, independent SRS, re-import all modes')
}
async function update(){
  await use()
  await visit('/','.home')
  const base=await snap()
  for(const raw of ['{',{format:'jpd316-progress'}, {...example(),schemaVersion:99},{...example(),title:'<img src="x">'}]){
    await choose(file(raw));await ready('main [role=alert]')
    await sameStores(base)
  }
  await choose(file(example()));await click('Hủy');await sameStores(base)
  await open(file(example()))
  await f('.wordList a').first().click()
  await click('Ghi chú và chỉnh sửa')
  await page.getByRole('textbox',{name:'Diễn giải',exact:true}).fill('Cánh hoa trong vườn.')
  await click('Lưu chỉnh sửa');await ready('.gloss')
  await ready('.privateEdit .textlink')
  await f('.vDetail .vStar').click()
  const first=await snap()
  await choose(file(example()))
  await page.getByText(/Đã có cùng nội dung/).waitFor()
  await sameStores(first)
  await choose(file(example(2)))
  await page.getByText(/Xung đột/).first().waitFor()
  await checkWidth()
  await f('.bookForm').last().scrollIntoViewIfNeeded()
  await shot('conflict')
  assert.ok(await button('Xác nhận cập nhật').isDisabled())
  await click('Hủy');await sameStores(first)
  await choose(file(example(2)))
  await click('Giữ của tôi')
  const editor=await page.context().newPage()
  await editor.goto(root+'#'+['','study','garden','garden-class','outside','scene-a','scene','red','plant-0'].join('/'))
  await editor.getByRole('button',{name:'Ghi chú và chỉnh sửa'}).click()
  await editor.getByLabel('Ghi chú',{exact:true}).fill('note-on-other-tab')
  await editor.getByRole('button',{name:'Lưu chỉnh sửa'}).click()
  await editor.locator('.myNote').waitFor()
  await editor.close()
  await click('Xác nhận cập nhật')
  await page.getByText(/Giữ phần đang gõ/).waitFor()
  const concurrent=await snap()
  assert.equal(concurrent.books.length,first.books.length+1)
  await page.reload();await choose(file(example(2)));await click('Giữ của tôi')
  await page.evaluate(()=>{
    const add=IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add=function(...args){
      const request=add.apply(this,args)
      if(this.name==='books')this.transaction.abort()
      return request
    }
  })
  await click('Xác nhận cập nhật')
  await page.getByText(/Ghi thất bại/).first().waitFor()
  await sameStores(concurrent)
  await page.reload();await choose(file(example(2)));await click('Giữ của tôi');await click('Xác nhận cập nhật')
  await ready('.gloss')
  if(await f('.vEntry summary').isVisible())await f('.vEntry summary').click()
  await page.getByText('Cánh hoa trong vườn.',{exact:true}).waitFor()
  await ready('.myNote')
  await open(file(example(1,'garden-two')))
  await f('.wordList a').first().click()
  await ready('.gloss')
  assert.equal(await f('.myNote').count(),0)
  await f('.vDetail .vStar').click()
  const both=await snap()
  assert.equal(both.stars.length,2);assert.equal(both.reading.length,2)
  const text=await exportFile()
  await use();await restore(text);await sameStores(both)
  console.log('PASS file errors, preview, cancel, repeat, 3-way conflict, two tabs, abort, two decks, transfer')
}
async function paths(){
  await use()
  await visit('/','.hero')
  const baseline=await snap()
  await choose(catalog);await ready('main [role=alert]');await sameStores(baseline)
  await choose(input);await ready('.book .sheet');await shot('preview')
  await click('Hủy');await sameStores(baseline)
  await open(input)
  const origin=page.url()
  await f('.scriptLine a').first().click();await ready('.gloss')
  await shot('word')
  const itemURL=page.url()
  const follow=async kind=>{
    const url=await f('[data-related]').evaluateAll((els,k)=>els.find(el=>el.dataset.related.includes(k))?.href,kind)
    assert.ok(url);await page.goto(url);await ready('.gloss')
  }
  await follow('trace')
  const connected=page.url()
  for(let i=0;i<2;i++){
    await f('[data-related*="kanji"]').nth(i).click();await ready('.gloss')
    await link('← Về câu trong bài');await ready('.scriptLine')
    await page.goto(connected);await ready('.gloss')
  }
  await page.goto(itemURL)
  await follow('grammar')
  await shot('grammar')
  await f('[data-item] .verify summary').click()
  assert.ok(await f('.target').count()>=2)
  for(let i=0;i<4;i++){
    await page.goto(origin);await ready('.scriptLine')
    await f('[data-activity]').nth(i).click()
    await f('.bookForm textarea').first().fill('test')
    await click('Xem lời giải');await ready('.modelAnswer')
  }
  await page.goto(origin)
  await f('.scriptLine a').nth(3).click()
  await ready('.gloss')
  const word=await f('.gloss h2').textContent()
  const references=f('[data-ref]')
  assert.ok(await references.count()>=3)
  for(const key of ['end','notice','task']){
    if(!await f('.locations').evaluate(n=>n.open))await f('.locations summary').click()
    await f('[data-ref^="'+key+'-"]').click()
    assert.ok((await f('.gloss h2').textContent())===word)
    await link('Luyện mục này')
    await f('[data-start-practice]').click()
    await ready('.response input')
    const answer=(await snap()).runs.find(r=>r.stage==='ask').questions[0].answers[0]
    await f('.response input').fill(answer)
    await click('Kiểm tra');await link('Về mục gốc')
    assert.ok(page.url().includes('/'+key+'-'))
    await link('Quay lại lời giải');await click('Xem kết quả');await ready('.reportPage')
    await page.goto(origin);await f('.scriptLine a').nth(3).click()
  }
  await f('[data-item] .verify summary').click();await f('[data-item] .verify .secondary').click()
  await f('[data-item] .verify .secondary').waitFor({state:'detached'})
  for(const [index,key] of ['notice','task'].entries()){
    if(!await f('.locations').evaluate(n=>n.open))await f('.locations summary').click()
    await f('[data-ref^="'+key+'-"]').click()
    await click('Chọn kỹ năng')
    await f('.enrollList label').filter({hasText:index?'Cách đọc cả từ':'Nghĩa Nhật → Việt'}).locator('input').check()
    await click('Lưu lựa chọn (1)');await ready('.enrollDone');await click('Đóng')
  }
  const enrolled=(await snap()).cardStates
  assert.ok(enrolled.length===2&&new Set(enrolled.map(c=>c.anchor)).size===2)
  await visit('/review','.srsHero')
  await click('Bắt đầu ôn')
  for(const name of ['Nhớ','Quên']){
    await click('Hiện đáp án')
    await ready('.srsRatings')
    await click(name)
  }
  await ready('.srsResult')
  const after=await snap()
  const [soon,later]=after.cardStates.map(c=>+new Date(c.card.dueAt)).sort((a,b)=>a-b)
  assert.ok(soon<later)
  await visit('/review','.srsHero')
  await page.evaluate(t=>{window.fakeNow=t;window.dispatchEvent(new Event('focus'))},soon-1)
  await idle()
  assert.equal(await button('Bắt đầu ôn').count(),0)
  await page.evaluate(t=>{window.fakeNow=t;window.dispatchEvent(new Event('focus'))},soon)
  await button('Bắt đầu ôn').waitFor()
  assert.ok((await f('.srsHero h2').textContent()).includes('1 thẻ'))
  await page.goto(origin);await ready('.scriptLine')
  await link('Từ vựng')
  const tick=performance.now()
  await f('input[type=search]').fill(word)
  await ready('[data-unit]')
  metrics.search=Math.round(performance.now()-tick)
  await link('Kanji')
  await ready('.letterGrid')
  await page.setViewportSize({width:1280,height:850})
  await checkWidth();await shot('kanji')
  await click('Danh sách')
  await page.setViewportSize({width:360,height:820})
  await click('Chế độ tối')
  await checkWidth();await shot('mobile')
  await page.setViewportSize({width:1440,height:900})
  await page.reload();await ready('.bookTabs')
  await visit('/','.bookHero')
  const saved=await snap()
  await choose(input)
  await page.getByText(/Đã có cùng nội dung/).waitFor()
  await sameStores(saved)
  await visit('/data','.picker')
  await f('.picker input').setInputFiles(catalog)
  await click('Đóng danh mục')
  await page.reload();await ready('.picker')
  await sameStores(saved)
  console.log('PASS activity paths, three sources, keyboard accessible headings, dark 360, 1280, private catalog, search ms',metrics.search)
}
try{
  if(clean)server=await (await import('vite')).preview({preview:{port,strictPort:true}})
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-sync']})
  if(flag('lessons')||flag('course')||flag('batch')){
    const task=flag('batch')?(await import('./batch.mjs')).batch:flag('course')?(await import('./course.mjs')).course:(await import('./lessons.mjs')).lessons
    await task({get page(){return page},failures,privateTest,clean,root,use,open,visit,f,click,ready,link,choose,idle,snap,checkWidth,exportFile,restore,sameStores,file,readAndRate,modes,input,marker,preview})
  }else{
  if(!flag('paths'))await readAndRate(file(example()),false)
  if(!flag('paths'))await update()
  if(!flag('paths'))await collision()
  if(privateTest){
    if(!flag('paths')){await readAndRate(input,true);await modes()}
    await paths()
  }
  }
  assert.deepEqual(failures,[])
}finally{await browser?.close();await server?.close()}
