import {uxFinal} from './uxFinal.mjs'
import {studyModel,validatePack} from '../app/src/pack.ts'
import {choose,pool} from '../app/src/drillPlan.ts'
import {questionMatchesFilter} from '../app/src/sourceFilters.ts'
import {changes} from '../app/src/books.ts'
import {readFileSync} from 'node:fs'
import {difference,rebuild} from '../app/src/history.ts'
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {preview} from 'vite'
import {stores} from './legacy.mjs'

assert.ok(!process.env.JPD_SITE)
const channel=process.env.JPD_BROWSER||'chrome'
const capture=process.argv.includes('--capture')
const before=process.argv.includes('--baseline')
const out=process.env.JPD_UX_OUTPUT||'local/ux-learning'
const dir=out+'/'+(before?'before':channel)
if(capture)mkdirSync(dir,{recursive:true})
const checks=[],errors=[],measurements=[]
const server=await preview({configFile:false,base:'/jpd316/',appType:'mpa',build:{outDir:'dist'},preview:{host:'127.0.0.1',port:4320,strictPort:false}})
const root='http://127.0.0.1:'+server.httpServer.address().port+'/jpd316/'
let browser
const B=(p,name)=>p.getByRole('button',{name,exact:true})
const L=(p,name)=>p.getByRole('link',{name,exact:true})
const idle=async p=>{
 await p.locator('.saving').waitFor({state:'detached'})
 await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
}
const shot=async(p,key)=>{await idle(p);if(capture)await p.screenshot({path:dir+'/'+key+'.png',animations:'disabled'})}
async function fresh(w=1312,h=905,touch=w<800,opts={}){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:touch,hasTouch:touch,serviceWorkers:'block',...opts})
 await ctx.route('**/*',r=>{
  if(r.request().method()==='GET'&&r.request().url().startsWith(root))return r.continue()
  errors.push('unexpected request')
  return r.abort()
 })
 await ctx.addInitScript(()=>document.addEventListener('securitypolicyviolation',ev=>console.error('CSP violation '+ev.effectiveDirective)))
 const p=await ctx.newPage()
 p.setDefaultTimeout(25000)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
 // Reload and teardown can cancel in-flight downloads from the previous document.
 const generation=new WeakMap()
 let documentId=0
 ctx.on('request',r=>{
  if(r.isNavigationRequest())documentId++
  generation.set(r,documentId)
 })
 ctx.on('requestfailed',r=>{
  const reason=r.failure()?.errorText
  if(reason==='net::ERR_ABORTED'&&(p.isClosed()||generation.get(r)!==documentId)){
   console.log('Canceled during navigation',r.resourceType())
   return
  }
  errors.push('failed '+r.resourceType()+' '+reason)
 })
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status())})
 return p
}
async function mode(p,title){
 if(await B(p,'Đổi chế độ').isVisible()){
  await B(p,'Đổi chế độ').click()
  await p.locator('.modePickerOption',{hasText:title}).click()
 }else await B(p,title).click()
}
const face=p=>p.locator('.vFace')
const tab=(p,multi)=>L(p,multi?'Nhiều bài':'Một bài')
async function contrastCases(w,h,name){
 const p=await fresh(w,h)
 await p.goto(root)
 await p.locator('[data-resume-study]').waitFor()
 await shot(p,name+'-home')
 const home=await B(p,'Đổi bài').count()
 await p.locator('[data-resume-study]').click()
 await p.locator('.vItems [data-unit]').first().waitFor()
 await shot(p,name+'-list')
 const group=await B(p,'Học mới').count()
 await B(p,'Ôn thẻ').click()
 await face(p).waitFor()
 assert.equal(await face(p).locator('strong').innerText(),'新た')
 const current=async()=> (await stores(p,['flips'])).flips[0]
 const source=JSON.parse(readFileSync('course/books/01.json','utf8')).items
 assert.equal(source.filter(x=>['lookup','word'].includes(x.kind)).length,232)
 assert.deepEqual((await current()).members.map(v=>v.key),source.filter(x=>x.kind==='word').map(x=>'jp-l01/'+x.id))
 await shot(p,name+'-card')
 const extra=await B(p,'Lật thẻ').count(),cancel=await B(p,'Hủy phiên').count()
 await face(p).click()
 await p.locator('.vBack').waitFor()
 await shot(p,name+'-reveal')
 await L(p,'Tạm dừng').click()
 await p.goto(root+'#/')
 await p.locator('[data-resume-study]').waitFor()
 await shot(p,name+'-pause')
 if(!before){
  const paused=p.locator('[data-resume-study]')
  assert.match(await p.locator('.vLandText h2').innerText(),/Thẻ ghi nhớ · Bài 1/)
  assert.equal(await paused.getAttribute('href'),'#/flip/'+(await current()).id)
  await hit(p,B(p,'Đổi bài'),'picker after pause')
  await B(p,'Đổi bài').click()
  await p.getByRole('dialog',{name:'Đổi bài'}).waitFor()
  await p.keyboard.press('Escape')
  await p.locator('dialog').waitFor({state:'detached'})
  await paused.click()
  await p.locator('.vBack').waitFor()
  assert.equal((await current()).back,true)
 }
 await p.goto(root+'#/study/jp-l01')
 await p.locator('.vItems [data-unit]').first().click()
 await L(p,'Luyện mục này').click()
 await B(p,'Bắt đầu 1 câu').waitFor()
 await shot(p,name+'-single')
 if(!before){
  await hit(p,tab(p,false),'one switch')
  await hit(p,tab(p,true),'mix switch')
  await hit(p,B(p,'Bắt đầu 1 câu'),'one question')
 }
 const mismatch=await p.locator('.pick[aria-pressed=true]',{hasText:'5 câu'}).count()
 await p.goto(root+'#/choose-practice')
 await p.locator('.vChoose').selectOption('jp-l08')
 await p.locator('a[href="#/practice/jp-l08"]').first().click()
 await p.locator('.configuration').waitFor()
 await mode(p,'Kiểm tra tổng hợp')
 await B(p,'10 câu').click()
 await shot(p,name+'-exam')
 await tab(p,true).click()
 await B(p,'06–10').click()
 await shot(p,name+'-mix')
 await p.goBack()
 await p.locator('.configuration').waitFor()
 await shot(p,name+'-exam-back')
 const exam=await p.locator('.setupLaunchTitle h2').innerText()
 const size=await p.locator('.startPracticeBtn').innerText()
 await p.goForward()
 await p.locator('.mixScopePill').waitFor()
 await shot(p,name+'-mix-forward')
 const mix=await p.locator('.mixScopePill').innerText()
 await tab(p,false).click()
 await p.locator('.configuration, .vChoose').first().waitFor()
 const route=new URL(p.url()).hash
 const actual={name,home,group,extra,cancel,mismatch,exam,size,mix,route}
 checks.push(actual)
 console.log(actual)
 await p.context().close()
}
async function picker(p,n,query){
 const b=B(p,'Đổi bài')
 await b.click()
 const d=p.locator('dialog[open]')
 await d.locator('.vLesson').first().waitFor()
 assert.equal(await d.locator('.vLesson').count(),20)
 if(query)await d.getByLabel('Tìm bài').fill(query)
 await d.locator('.vLesson').filter({has:p.locator('strong',{hasText:new RegExp('^Bài '+n+'$')})}).click()
}
async function firstSteps(){
 const p=await fresh(390,844)
 await p.goto(root)
 const b=B(p,'Đổi bài')
 await b.click()
 const input=p.getByLabel('Tìm bài')
 const rows=p.locator('.vLessons .vLesson')
 await rows.last().waitFor()
 const jp=await rows.nth(7).locator('[lang=ja]').innerText()
 await shot(p,'picker')
 for(const v of ['8','08','Bài 8',jp]){
  await input.fill(v)
  assert.equal(await rows.count(),1)
  assert.equal(await rows.locator('strong').innerText(),'Bài 8')
 }
 await input.fill('saihoc')
 await B(p,'Xóa tìm kiếm').click()
 assert.equal(await rows.count(),20)
 for(const key of ['Escape','Back','Đóng']){
  if(key==='Escape')await p.keyboard.press(key)
  if(key==='Back')await p.goBack()
  if(key==='Đóng')await B(p,'Đóng').click()
  await rows.first().waitFor({state:'detached'})
  await idle(p)
  assert.ok(await b.evaluate(el=>el===document.activeElement),key+' focus')
  if(key!=='Đóng')await b.click()
 }
 assert.equal((await stores(p,['reading'])).reading.length,0)
 await p.locator('[data-resume-study]').click()
 await B(p,'Học mới').click()
 await shot(p,'group-dialog')
 assert.ok(!(await stores(p,['reading'])).reading[0]?.journey)
 await B(p,'Học 5 mục').click()
 await p.locator('.vBottom[data-scope=group]').waitFor()
 const journey=(await stores(p,['reading'])).reading[0].journey
 assert.equal(journey.ids.length,5)
 assert.equal(journey.index,0)
 await B(p,'Mục tiếp theo').click()
 await p.waitForURL('**/'+journey.ids[1])
 const previous=p.url()
 await shot(p,'group')
 await B(p,'Danh sách').click()
 await picker(p,8,'08')
 await p.locator('[data-book=jp-l08]').waitFor()
 await picker(p,20)
 await p.locator('[data-book=jp-l20]').waitFor()
 await picker(p,1)
 await p.waitForURL(previous)
 await p.locator('.vBottom[data-scope=group]').waitFor()
 await p.context().close()
 console.log('PASS picker search, dismiss, focus, three steps, 1 → 8 → 20 → 1')
}

const route=async(p,path)=>{
 await p.waitForURL('**/#/'+path)
 // A hash change can precede React committing the new lesson. Both lessons
 // have a configuration form, so wait for the destination title as well.
 const lesson=path.match(/^practice\/jp-l(\d+)(?:\?|$)/)
 if(lesson)await p.locator('.bookTrail b',{hasText:new RegExp('Bài '+Number(lesson[1])+'\\b')}).waitFor({state:'attached'})
}
const single=async(p,id)=>{
 await tab(p,false).click()
 await route(p,'practice/'+id)
 await p.locator('.configuration').waitFor()
}
const multi=async p=>{
 await tab(p,true).click()
 await p.locator('.mixScopePill').waitFor()
}
const press=async(el,val=true)=>assert.equal(await el.getAttribute('aria-pressed'),String(val))
async function continuity(){
 const p=await fresh()
 await p.goto(root)
 await p.locator('[data-resume-study]').click()
 await p.locator('.vItems [data-unit]').first().click()
 const word=p.url()
 await L(p,'Luyện mục này').click()
 await B(p,'Bắt đầu 1 câu').waitFor()
 await B(p,'Nhật → Việt').click()
 await multi(p)
 await single(p,'jp-l01')
 await press(B(p,'Nhật → Việt'))
 assert.match(await p.locator('.setupScopeLine').innerText(),/新た/)
 await L(p,'Về chỗ đang đọc').click()
 await p.waitForURL(word)
 await L(p,'Luyện mục này').click()
 await press(B(p,'Việt → Nhật'))
 await L(p,'Luyện tập').first().click()
 await p.locator('.vChoose').selectOption('jp-l08')
 await p.locator('a[href="#/mix"]').first().click()
 await single(p,'jp-l08')
 await p.goBack()
 await p.locator('.mix').waitFor()
 await p.goBack()
 await p.locator('.vChoose').waitFor()
 assert.equal(await p.locator('.vChoose').inputValue(),'jp-l08')
 await p.locator('a[href="#/practice/jp-l08"]').first().click()
 await mode(p,'Kiểm tra tổng hợp')
 await B(p,'10 câu').click()
 await p.locator('.configuration summary').click()
 await p.getByLabel('Nguồn',{exact:true}).selectOption('s')
 await p.getByRole('combobox',{name:'Kỹ năng',exact:true}).selectOption('meaning')
 await B(p,'Bắt đầu 10 câu').waitFor()
 const state=()=>p.evaluate(()=>({length:history.length,key:history.state.key,scroll:scrollY}))
 await tab(p,false).focus()
 const start=await state()
 await tab(p,false).press('Enter')
 assert.deepEqual(await state(),start)
 assert.ok(await tab(p,false).evaluate(el=>el===document.activeElement))
 await multi(p)
 await p.locator('.mix button',{hasText:'06–10'}).click()
 await p.locator('summary',{hasText:'Bộ lọc'}).click()
 const [source]=await p.getByLabel('Nguồn',{exact:true}).selectOption({index:1})
 assert.ok(source)
 await B(p,'Đề nhanh · 20 câu').click()
 await p.locator('.quickExamConfirm').waitFor()
 for(let i=0;i<5;i++){
  await single(p,'jp-l08')
  if(i===1)await p.reload()
  await B(p,'Bắt đầu 10 câu').waitFor()
  assert.equal(await p.locator('.setupLaunchTitle h2').innerText(),'Kiểm tra tổng hợp')
  assert.equal(await p.getByLabel('Nguồn',{exact:true}).inputValue(),'s')
  assert.equal(await p.getByRole('combobox',{name:'Kỹ năng',exact:true}).inputValue(),'meaning')
  assert.ok(await p.locator('.configuration details.advanced').evaluate(d=>d.open))
  await multi(p)
  if(i===2)await p.reload()
  await p.locator('.mix button',{hasText:'06–10'}).waitFor()
  await press(p.locator('.mix button',{hasText:'06–10'}))
  await press(B(p,'01–05'),false)
  assert.equal(await p.locator('.mixScopePill').innerText(),'5/20 bài')
  assert.equal(await p.getByLabel('Nguồn',{exact:true}).inputValue(),source)
  assert.equal(await p.locator('.quickExamConfirm').count(),0)
  assert.deepEqual(await p.locator('.mixBooks input:checked').evaluateAll(a=>a.map(e=>[...e.closest('.mixBooks').querySelectorAll('input')].indexOf(e)+1)),[6,7,8,9,10])
 }
 await single(p,'jp-l08')
 await picker(p,20)
 await route(p,'practice/jp-l20')
 await p.locator('.configuration').waitFor()
 assert.equal(await p.getByLabel('Nguồn',{exact:true}).inputValue(),'')
 await p.goBack()
 await route(p,'practice/jp-l08')
 await B(p,'Bắt đầu 10 câu').waitFor()
 assert.equal((await stores(p,['runs'])).runs.length,0)
 const data=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('jpd316:practice:v1:single:jp-l08:'+history.state.usr.practiceKey)))
 const {books}=await stores(p,['books'])
 const book=rebuild(books).find(b=>b.id==='jp-l08')
 const m=studyModel(book)
 const expected=choose(pool(m.bank.filter(q=>questionMatchesFilter(q,m,data.sf)),data.f),data.f,data.seed)
 await B(p,'Bắt đầu 10 câu').click()
 await p.locator('.questionCard').waitFor()
 const {runs:[r],reviewEvents}=await stores(p,['runs','reviewEvents'])
 assert.deepEqual(r.questions.map(q=>q.id),expected.map(q=>q.id))
 assert.equal(r.questions.length,10)
 assert.ok(r.questions.every(q=>q.deckId==='jp-l08'&&q.skill==='meaning'))
 assert.equal(reviewEvents.length,0)
 measurements.push({case:'exercise',deck:r.questions[0].deckId,ids:r.questions.map(q=>q.id),seed:data.seed})
 await p.context().close()
 console.log('PASS current item, new entry, hub, selected link, 5 cycles, F5, explicit change, exam IDs')
}
async function handoff(){
 const p=await fresh()
 await p.goto(root+'#/mix')
 await single(p,'jp-l01')
 await p.goto(root+'#/study/jp-l01')
 await p.getByLabel('Tìm trong bài').fill('新た')
 await p.getByText('1 mục · 2 câu',{exact:true}).waitFor()
 await p.locator('.vPractice').click()
 await p.locator('.handoffMeta').waitFor()
 const old=await p.locator('.handoffMeta').innerText()
 await multi(p)
 await single(p,'jp-l01')
 assert.equal(await p.locator('.handoffMeta').innerText(),old)
 await B(p,'Đổi bộ lọc').click()
 await p.locator('.vPractice').waitFor()
 await idle(p)
 assert.equal(await p.getByLabel('Tìm trong bài').inputValue(),'新た')
 await p.locator('.vPractice').click()
 await multi(p)
 await single(p,'jp-l01')
 await p.reload()
 await p.locator('.handoffBar[role=alert]').waitFor()
 assert.ok(await p.locator('[data-start-practice]').isDisabled())
 await B(p,'Xóa phạm vi, luyện cả bài').click()
 await B(p,'Bắt đầu 5 câu').waitFor()
 await multi(p)
 await p.locator('.mix button',{hasText:'06–10'}).click()
 await p.evaluate(()=>{
  const key='jpd316:practice:v1:mix',draft=JSON.parse(sessionStorage.getItem(key))
  draft.selection[0].stamp='changed'
  sessionStorage.setItem(key,JSON.stringify(draft))
 })
 await p.reload()
 await p.getByText(/Bài đã thay đổi/).waitFor()
 assert.ok(await p.locator('[data-start-practice]').isDisabled())
 await p.locator('.mix button',{hasText:'06–10'}).click()
 assert.ok(await p.locator('[data-start-practice]').isEnabled())
 assert.equal((await stores(p,['runs'])).runs.length,0)
 await p.evaluate(()=>sessionStorage.setItem('jpd316:practice:v1:mix','{'))
 await p.reload()
 await p.getByText(/Không đọc được cấu hình cũ/).waitFor()
 assert.ok(await p.locator('[data-start-practice]').isDisabled())
 await p.context().close()
 console.log('PASS direct mix, list handoff and return, expired scope, version mismatch')
}

async function scopes(){
 const p=await fresh(390,844)
 await p.goto(root)
 await p.locator('[data-resume-study]').click()
 await p.getByLabel('Tìm trong bài').fill('新た')
 await p.getByText('1 mục · 2 câu',{exact:true}).waitFor()
 await B(p,'Học mới').click()
 await B(p,'Học 1 mục').click()
 await p.locator('.vBottom[data-scope=group]').waitFor()
 const {reading:[r]}=await stores(p,['reading'])
 assert.deepEqual(r.journey.ids,[await p.locator('.vDetail').getAttribute('data-item')])
 await p.locator('.vDetail .vStar').click()
 await p.locator('.vDetail .vStar[aria-pressed=true]').waitFor()
 await B(p,'Tùy chọn').click()
 await L(p,'Tự nhớ nhóm này').click()
 await B(p,'Bắt đầu 2 câu').waitFor()
 await multi(p)
 await single(p,'jp-l01')
 await p.reload()
 await B(p,'Bắt đầu 2 câu').waitFor()
 assert.match(await p.locator('.availability').innerText(),/1\/1 mục/)
 await p.locator('[data-start-practice]').click()
 await p.locator('.questionCard').waitFor()
 const {runs:[run]}=await stores(p,['runs'])
 assert.equal(run.filter.journey,r.journey.token)
 assert.equal(run.questions.length,2)
 assert.ok(run.questions.every(q=>q.itemId===r.journey.ids[0]))
 await p.goto(root+'#/practice/jp-l01?mode=write')
 await p.locator('.configuration').waitFor()
 await p.locator('.configuration').getByRole('button',{name:'Đã gắn sao',exact:true}).click()
 await multi(p)
 await tab(p,false).click()
 await route(p,'practice/jp-l01?mode=write')
 await press(p.locator('.configuration').getByRole('button',{name:'Đã gắn sao',exact:true}))
 assert.equal(await p.locator('.setupLaunchTitle h2').innerText(),'Luyện viết')
 assert.ok(await p.evaluate(()=>!Object.values(sessionStorage).some(x=>x.includes('新た'))))
 assert.equal((await stores(p,['runs'])).runs.length,1)
 await p.context().close()
 console.log('PASS filtered new group, scope after F5, exact group questions, stars and direct writing')
}

async function blocked(){
 const p=await fresh()
 await p.addInitScript(()=>Object.defineProperty(window,'sessionStorage',{get(){throw new Error('blocked')}}))
 await p.goto(root+'#/choose-practice')
 await B(p,'Thẻ ghi nhớ').click()
 await face(p).waitFor()
 const source=JSON.parse(readFileSync('course/books/01.json','utf8')).items
 assert.equal(source.length,290)
 const attached=new Set(['unit-wm-021213add8','unit-wm-43ce3f7399','unit-wm-d63cc0df02','unit-wm-ed04fabe63',
  'unit-wm-39df6aa16e','unit-wm-a53dce6631','unit-wm-9dfd761d46','unit-586ab31faf','unit-98938504b6','unit-wm-e5160ca9ec','unit-f3fea1fa3c'])
 const cards=(await stores(p,['flips'])).flips[0].members
 assert.equal(cards.length,279)
 assert.deepEqual(cards.map(v=>v.key).sort(),source.filter(x=>!attached.has(x.id)).map(x=>'jp-l01/'+x.id).sort())
 await p.goto(root+'#/study/jp-l01')
 await p.locator('.vItems [data-unit]').first().click()
 await L(p,'Luyện mục này').click()
 await B(p,'Nhật → Việt').click()
 await multi(p)
 await single(p,'jp-l01')
 await press(B(p,'Nhật → Việt'))
 await multi(p)
 await p.reload()
 await single(p,'jp-l01')
 await p.locator('.handoffBar[role=alert]').waitFor()
 assert.ok(await p.locator('[data-start-practice]').isDisabled())
 assert.equal((await stores(p,['runs'])).runs.length,0)
 await p.context().close()
 console.log('PASS 290 source entries, 279 lesson cards, blocked storage, memory fallback and safe recovery')
}

async function journeyFlip(){
 const p=await fresh(390,844)
 await p.goto(root)
 await picker(p,8,'Bài 8')
 await B(p,'Học mới').click()
 await B(p,'Học 5 mục').click()
 await p.locator('.vBottom[data-scope=group]').waitFor()
 const state=async()=>stores(p,['flips','stars','cardStates','reviewEvents','runs','attempts','reading'])
 const orig=await state(),g=orig.reading.find(r=>r.id==='jp-l08').journey
 assert.equal(g.ids.length,5)
 const id=g.ids[0]
 assert.equal(await p.locator('.vDetail').getAttribute('data-item'),id)
 const title=await p.locator('.vHeadword h2').innerText()
 await p.locator('.vDetail .vStar').click()
 await p.locator('.vDetail .vStar[aria-pressed=true]').waitFor()
 await L(p,'Bộ học').click()
 await B(p,'Ôn ngay').click()
 const card=face(p)
 await card.waitFor()
 assert.equal(await card.locator('strong').innerText(),title)
 assert.equal(await card.locator('.vFlipHint').innerText(),'Chạm để lật')
 const prior=await state()
 assert.equal(prior.flips[0].members[0].key,'jp-l08/'+id)
 assert.equal(prior.flips[0].members.length,1)
 const verify=async(back,rev)=>{
  await p.locator('.vFace[aria-pressed='+back+']').waitFor()
  await idle(p)
  const {flips:[flip]}=await state()
  assert.equal(flip.back,back)
  assert.equal(flip.rev,prior.flips[0].rev+rev)
  assert.equal(flip.index,0)
 }
 await card.focus()
 await card.press('Enter')
 await verify(true,1)
 await card.press('Space')
 await verify(false,2)
 assert.equal(await card.locator('.vFlipHint').innerText(),'')
 await card.tap()
 await verify(true,3)
 await p.locator('.hvRead').tap()
 const parts=p.locator('.hvPanel .vHanPart>button')
 await parts.first().waitFor()
 let found=false
 for(let i=0;i<await parts.count();i++){
  await parts.nth(i).tap()
  const link=p.locator('.hvPanel button[aria-haspopup=dialog]')
  if(await link.count()){
   await link.tap()
   await p.locator('dialog .vLetter').waitFor()
   await p.goBack()
   await p.locator('dialog .vLetter').waitFor({state:'detached'})
   found=true
   break
  }
 }
 assert.ok(found,'linked kanji for '+title)
 await B(p,'Đóng').click()
 await p.locator('.hvPanel').waitFor({state:'detached'})
 await verify(true,3)
 const url=p.url()
 await L(p,'Tạm dừng').click()
 await L(p,'Tiếp tục').click()
 await p.waitForURL(url)
 await p.reload()
 await verify(true,3)
 const menu=B(p,'Tùy chọn phiên')
 assert.equal(await B(p,'Hủy phiên').count(),0)
 await menu.press('Enter')
 await p.keyboard.press('Escape')
 assert.equal(await menu.getAttribute('aria-expanded'),'false')
 await verify(true,3)
 const cancel=async()=>{
  await menu.click()
  await B(p,'Hủy phiên').click()
  await B(p,'Giữ lại').waitFor()
  assert.ok(await B(p,'Giữ lại').evaluate(el=>el===document.activeElement))
 }
 await cancel()
 await shot(p,'cancel')
 await B(p,'Giữ lại').click()
 assert.ok(await menu.evaluate(el=>el===document.activeElement))
 await verify(true,3)
 await cancel()
 await B(p,'Hủy phiên').click()
 await route(p,'sessions')
 const final=await state()
 assert.deepEqual(final.flips,[])
 for(const key of ['cardStates','reviewEvents','runs','attempts'])assert.deepEqual(final[key],orig[key])
 assert.deepEqual(final.stars,prior.stars)
 assert.equal(final.reading[0].journey.token,g.token)
 await p.context().close()
 console.log('PASS lesson 8 → group → star → flip (Enter/Space/touch) → lookup → pause → F5 → cancel, unchanged FSRS')
}

async function banner(){
 const p=await fresh(320,568)
 await p.goto(root+'#/review/backup')
 await p.locator('.srsFile').waitFor()
 const pack=JSON.parse(readFileSync('course/books/01.json','utf8'))
 pack.datasetVersion='0.8.0'
 const book=(await changes(validatePack(pack))).resolve({})
 await p.evaluate(async book=>{
  const db=await new Promise((ok,fail)=>{
   const r=indexedDB.open('jpd316-study')
   r.onsuccess=()=>ok(r.result)
   r.onerror=()=>fail(r.error)
  })
  await new Promise((ok,fail)=>{
   const tx=db.transaction(['heads','books'],'readwrite')
   const {id,stamp,rev}=book
   tx.objectStore('heads').add({id,stamp,rev})
   tx.objectStore('books').add(book)
   tx.oncomplete=ok
   tx.onabort=()=>fail(tx.error)
  })
  db.close()
 },difference(book))
 await p.goto(root)
 await p.locator('[data-resume-study]').waitFor()
 await p.reload()
 await B(p,'Để sau').waitFor()
 await idle(p)
 await shot(p,'update')
 await hit(p,B(p,'Đổi bài'),'change with update')
 await B(p,'Đổi bài').click()
 await B(p,'Đóng').click()
 await B(p,'Để sau').click()
 assert.equal((await stores(p,['heads'])).heads[0].stamp,book.stamp)
 await p.context().close()
 console.log('PASS valid update fixture, offered and postponed, same edition')
}

async function hit(p,el,label){
 const data=await el.evaluate(e=>{
  const {x,y,width:w,height:h}=e.getBoundingClientRect()
  const points=[[w/2,h/2],[6,6],[w-6,6],[6,h-6],[w-6,h-6]]
  return {x,y,w,h,width:innerWidth,height:innerHeight,scroll:scrollY,overflow:document.documentElement.scrollWidth-innerWidth,
   hits:points.filter(([a,b])=>e.contains(document.elementFromPoint(x+a,y+b))).length}
 })
 const {x,y,w,h,width,height,hits,overflow}=data
 measurements.push({label,...data})
 assert.ok(w>=44&&h>=44&&hits===5&&overflow<=1&&x>=0&&y>=0&&x+w<=width+1&&y+h<=height+1,label+' '+JSON.stringify(data))
 return {x:x+w/2,y:y+h/2}
}
async function contrast(el,label,control=false){
 const ratios=await el.evaluate(e=>{
  const light=color=>{
   const [r,g,b]=color.match(/[0-9.]+/g).map(x=>Number(x)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
   return .2126*r+.7152*g+.0722*b
  }
  const bg=n=>!n?'rgb(255,255,255)':getComputedStyle(n).backgroundColor==='rgba(0, 0, 0, 0)'?bg(n.parentElement):getComputedStyle(n).backgroundColor
  const ratio=(a,b)=>(Math.max(light(a),light(b))+.05)/(Math.min(light(a),light(b))+.05)
  const style=getComputedStyle(e)
  return {text:ratio(style.color,bg(e)),border:ratio(style.borderTopColor,bg(e)),fill:ratio(bg(e),bg(e.parentElement))}
 })
 measurements.push({label,...ratios})
 assert.ok(ratios.text>=4.5&&(!control||Math.max(ratios.fill,ratios.border)>=3),label+JSON.stringify(ratios))
}
async function matrix(){
 const sizes=[[320,568],[390,844],[568,320],[640,320],[667,320],[740,360],[768,1024],[1280,720],[1366,768],[1312,905],[844,390],[1440,900]]
 const p=await fresh(390,844)
 const card=face(p),next=B(p,'Tiếp theo'),reverse=B(p,'Đảo chiều thẻ'),menu=B(p,'Tùy chọn phiên')
 const frames=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 let release,requests=0
 const gate=new Promise(resolve=>release=resolve)
 await p.route('**/*.woff2',async r=>{requests++;await gate;await r.continue()})
 let prior
 try{
  await p.goto(root,{waitUntil:'domcontentloaded'})
  await p.locator('[data-resume-study]').click()
  await B(p,'Ôn thẻ').click()
  await card.waitFor()
  await frames()
  prior=await hit(p,next,'font pending')
  await hit(p,card,'face pending')
  assert.ok(requests>0)
 }finally{release()}
 await idle(p)
 const loaded=await hit(p,next,'font ready')
 assert.ok(Math.abs(prior.y-loaded.y)<2)
 await p.unroute('**/*.woff2')
 const show=async(back)=>{
  await card.tap()
  await p.locator('.vFace[aria-pressed='+back+']').waitFor()
  await frames()
 }
 for(const [width,height] of sizes){
  await p.setViewportSize({width,height})
  await idle(p)
  const place=await hit(p,next,'next')
  await hit(p,menu,'menu')
  await hit(p,L(p,'Tạm dừng'),'pause')
  for(const dir of [false,true]){
   await press(reverse,dir)
   await hit(p,card,'front')
   assert.equal(await card.locator('.hvLine,.vBack').count(),0)
   await show(true)
   await hit(p,card,'answer')
   await hit(p,p.locator('.hvRead'),'inspect')
   const after=await hit(p,next,'next after flip')
   assert.deepEqual(after,place)
   if(width===568&&dir)await shot(p,'landscape')
   await show(false)
   await reverse.tap()
   await p.locator('[aria-label="Đảo chiều thẻ"][aria-pressed='+!dir+']').waitFor()
  }
  assert.equal(await p.evaluate(()=>scrollY),0)
 }
 const before=(await stores(p,['flips'])).flips[0]
 await p.locator('.vFlash .vStar').click()
 await p.locator('.vFlash .vStar[aria-pressed=true]').waitFor()
 await B(p,'Trộn thẻ còn lại').click()
 await p.waitForFunction(()=>!document.querySelector('.saving'))
 const read=async()=>(await stores(p,['flips'])).flips[0]
 const shuffled=await read()
 assert.deepEqual(shuffled.members[0],before.members[0])
 assert.notDeepEqual(shuffled.members,before.members)
 assert.equal(shuffled.back,false)
 const center=await hit(p,card,'drag target')
 await p.mouse.move(center.x,center.y)
 await p.mouse.down()
 await p.mouse.move(center.x+34,center.y+10,{steps:4})
 await p.mouse.up()
 await frames()
 assert.equal((await read()).rev,shuffled.rev)
 await p.evaluate(()=>getSelection()?.removeAllRanges())
 const pos=await hit(p,next,'fixed point')
 for(let i=2;i<=11;i++){
  await p.touchscreen.tap(pos.x,pos.y)
  await p.getByText(i+' / 81',{exact:true}).waitFor()
  assert.deepEqual(await hit(p,next,'fixed '+i),pos)
  assert.equal((await read()).index,i-1)
 }
 await card.focus()
 await p.keyboard.press('ArrowLeft')
 await p.getByText('10 / 81',{exact:true}).waitFor()
 await p.keyboard.press('ArrowRight')
 await p.getByText('11 / 81',{exact:true}).waitFor()
 await p.emulateMedia({forcedColors:'active',reducedMotion:'reduce'})
 await menu.focus()
 await p.keyboard.press('Tab')
 assert.ok(await p.evaluate(()=>document.activeElement.matches(':focus-visible')&&getComputedStyle(document.activeElement).outlineStyle!=='none'))
 await shot(p,'forced')
 await p.context().close()
 for(const dark of [false,true]){
  const q=await fresh(390,844,true,{reducedMotion:dark?'reduce':'no-preference'})
  await q.addInitScript(dark=>localStorage.setItem('jpd316:display',JSON.stringify({dark})),dark)
  await q.goto(root)
  await B(q,'Đổi bài').waitFor()
  await idle(q)
  const name=dark?'dark':'light'
  await hit(q,B(q,'Đổi bài'),'picker '+name)
  await contrast(B(q,'Đổi bài'),'picker '+name,true)
  await contrast(q.locator('[data-resume-study]'),'primary '+name,true)
  if(dark)await shot(q,'dark-home')
  await q.locator('[data-resume-study]').click()
  await B(q,'Học mới').waitFor()
  await hit(q,B(q,'Học mới'),'start '+name)
  await hit(q,B(q,'Ôn thẻ'),'flip '+name)
  await B(q,'Ôn thẻ').click()
  await face(q).waitFor()
  await idle(q)
  await contrast(q.locator('.vFlipHint'),'hint '+name)
  await contrast(B(q,'Tiếp theo'),'next '+name,true)
  const cdp=await q.context().newCDPSession(q)
  await cdp.send('Animation.enable')
  for(const playbackRate of [1,0.1]){
   await cdp.send('Animation.setPlaybackRate',{playbackRate})
   await face(q).tap()
   await q.locator('.vBack').waitFor()
   const motion=await q.locator('.vFlash').evaluate(e=>e.getAnimations({subtree:true}).map(a=>a.effect.getTiming().duration))
   assert.ok(motion.every(ms=>ms<=150))
   measurements.push({label:name+' motion',playbackRate,motion})
   await face(q).tap()
   await q.locator('.vBack').waitFor({state:'detached'})
   assert.equal(await q.locator('.hvRead,.hvLine').count(),0)
  }
  await q.context().close()
 }
 console.log('PASS slow fonts, 5-point hits, 12 sizes × 2 directions, shuffle, 10 fixed taps, keyboard, contrast, motion')
}
const timeout=setTimeout(()=>{process.exitCode=1;void browser?.close()},360000)
try{
 browser=await chromium.launch({channel})
 console.log(channel,browser.version())
 await contrastCases(1312,905,'desktop')
 await contrastCases(390,844,'mobile')
 for(const {name,...result} of checks)assert.deepEqual(result,{home:1,group:1,extra:0,cancel:0,mismatch:0,exam:'Kiểm tra tổng hợp',size:'Bắt đầu 10 câu',mix:'5/20 bài',route:'#/practice/jp-l08'},name)
 await uxFinal({fresh,root,B,L,shot,idle,picker,mode,route,press,multi,single})
 await firstSteps()
 await journeyFlip()
 await continuity()
 await handoff()
 await scopes()
 await blocked()
 await banner()
 await matrix()
 assert.deepEqual(errors,[])
 console.log('PASS',checks.length,'comparisons and all learning journeys')
}finally{
 clearTimeout(timeout)
 if(capture)writeFileSync(dir+'/results.json',JSON.stringify({checks,errors,measurements},null,2))
 await browser?.close()
 await server.close()
}
