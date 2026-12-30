import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {mkdir,writeFile,mkdtempDisposable} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {chromium} from 'playwright'
import {preview} from 'vite'
import {stores} from './legacy.mjs'
import {rebuild} from '../app/src/history.ts'
import {studyModel,digest} from '../app/src/pack.ts'
import {quizRows} from '../app/src/quizPlan.ts'
import {standard} from '../app/src/drillPlan.ts'
import {createRun} from '../app/src/drillSession.ts'
import {writingQuestions} from '../app/src/writing.ts'
import {scopedQuestion,sources} from '../app/src/mix.ts'

assert.ok(!process.env.JPD_SITE)
const channel=process.env.JPD_BROWSER||'chrome'
const capture=process.argv.includes('--capture')
const out='local/han-viet/HV-03/'+channel+'/'
if(capture)mkdirSync(out,{recursive:true})
const server=await preview({configFile:false,base:'/jpd316/',appType:'mpa',build:{outDir:'dist'},preview:{host:'127.0.0.1',port:4462,strictPort:false}})
const root='http://127.0.0.1:'+server.httpServer.address().port+'/jpd316/'
const sizes=[[320,568],[390,844],[740,360],[768,1024],[1280,720],[1366,768],[1440,900]]
const fee='参加費',sound='THAM GIA PHÍ',lookup='事前予約',lookupSound='SỰ TIỀN DỰ ƯỚC'
const errors=[],metrics=[]
let browser
const btn=(p,name)=>p.getByRole('button',{name,exact:true})
const go=(p,route)=>p.goto(root+'#/'+route)
const idle=p=>p.locator('.saving').waitFor({state:'detached'})
const ready=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
const wait=(p,s)=>p.locator(s).first().waitFor()
const shot=async(p,name)=>{
 if(!capture)return
 const path=out+name+'.png'
 if(!p.viewportSize()||name==='pending-font'){
  const s=await p.context().newCDPSession(p)
  try{writeFileSync(path,Buffer.from((await s.send('Page.captureScreenshot',{format:'png'})).data,'base64'))}finally{await s.detach()}
 }else await p.screenshot({path,animations:'disabled'})
}
async function test(name,run,profile){
 const ctx=profile??await browser.newContext({viewport:{width:1366,height:768},serviceWorkers:'block',hasTouch:true})
 try{
  ctx.setDefaultTimeout(18000)
  await ctx.route('**/*',route=>{
   const req=route.request()
   if(req.method()==='GET'&&(req.url().startsWith(root)||req.url().startsWith('blob:')))return route.continue()
   errors.push('unexpected request')
   return route.abort()
  })
  ctx.on('page',p=>{
   p.on('pageerror',e=>errors.push(e.message.slice(0,180)))
   p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))})
   p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().split('?')[0])})
   p.on('requestfailed',r=>{if(!r.failure()?.errorText.includes('ERR_ABORTED'))errors.push(r.failure()?.errorText)})
  })
  const p=await ctx.newPage()
  let alarm
  try{
   await Promise.race([run(p),new Promise((_,fail)=>{alarm=setTimeout(()=>fail(Error('Timed out '+name)),150000)})])
   assert.deepEqual(errors,[])
   console.log('PASS',name)
  }catch(e){
   console.error(name,errors,p.url(),(await p.locator('body').innerText({timeout:1500}).catch(()=>'' )).slice(0,460))
   await shot(p,'error').catch(()=>{})
   throw e
  }finally{clearTimeout(alarm)}
 }finally{await ctx.close()}
}
async function hidden(p,marker=sound){
 const main=p.locator('main').last()
 assert.equal(await p.locator('.hvLine,.hvRead,.hvTerm,.hvPanel,.vHanLine,.vHanParts,.vHanToggle,.vHanList').count(),0)
 for(const str of [await main.evaluate(e=>e.outerHTML),await main.ariaSnapshot()]){
  assert.ok(!str.includes(marker)&&!str.includes('Phân tích Hán tự'))
 }
}
async function shown(p,marker=sound){
 const line=p.locator('.hvLine')
 await line.first().waitFor()
 assert.deepEqual(await line.allTextContents(),[marker])
 assert.equal(await line.getAttribute('lang'),'vi')
 assert.equal(await p.locator('button button,button a,a button,.options .hvLine').count(),0)
 assert.equal(await p.locator('.hvRead').count(),1)
}
async function hit(p,el,label){
 await ready(p)
 const r=await el.evaluate(b=>{
  const r=b.getBoundingClientRect()
  return {width:innerWidth,height:innerHeight,box:r.toJSON(),scroll:scrollY,overflow:document.documentElement.scrollWidth-innerWidth,
   points:[[.5,.5],[.1,.15],[.9,.15],[.1,.85],[.9,.85]].map(([a,c])=>b.contains(document.elementFromPoint(r.x+r.width*a,r.y+r.height*c)))}
 })
 metrics.push({label,...r})
 assert.ok(!r.scroll&&r.overflow<2&&r.box.height>=43.9&&r.box.width>=43.9&&r.points.every(Boolean),label+' '+JSON.stringify(r))
}
const snapState=async p=>{
 await idle(p)
 return digest(await stores(p,['runs','flips','attempts','stars','mistakes','studySets','reading','cardStates','reviewSessions','reviewEvents']))
}
async function inspect(p,name,kanji=false){
 const before=await snapState(p)
 const trigger=p.locator('.hvRead')
 await trigger.press('Enter')
 const panel=p.getByRole('dialog',{name:'Phân tích Hán tự',exact:true})
 await panel.waitFor()
 await panel.locator('.vHanPart button[aria-controls]').last().press('Space')
 await wait(p,'.hvPanel .vHanInfo:visible dl')
 await shot(p,name+'-parts')
 if(kanji){
  await btn(p,'Xem chữ 費').click()
  await wait(p,'dialog .vLetter')
  const url=p.url()
  await p.goBack()
  await p.locator('dialog .vLetter').waitFor({state:'detached'})
  assert.equal(p.url(),url)
  assert.ok(await panel.isVisible())
  await p.goForward()
  await wait(p,'dialog .vLetter')
  assert.equal(p.url(),url)
  await p.keyboard.press('Escape')
  await p.locator('dialog .vLetter').waitFor({state:'detached'})
  assert.ok(await panel.isVisible())
 }
 await p.keyboard.press('Escape')
 await panel.waitFor({state:'detached'})
 assert.ok(await trigger.evaluate(el=>el===document.activeElement))
 assert.equal(await snapState(p),before)
}
async function lesson(p){
 await p.goto(root)
 await p.locator('[data-resume-study]').click()
 await wait(p,'.vItems [data-unit]')
}
const row=(p,ja)=>p.locator('.vItems .vTerm').filter({has:p.getByText(ja,{exact:true})}).first()
async function detail(p,ja){
 await row(p,ja).click()
 await p.locator('.vHeadword h2').getByText(ja,{exact:true}).or(p.locator('.vHeadword h2').filter({hasText:ja})).first().waitFor()
}
async function star(p,ja){
 await detail(p,ja)
 await p.locator('.vDetail .vStar').click()
 await wait(p,'.vDetail .vStar[aria-pressed=true]')
 await idle(p)
}
async function flip(p){
 await lesson(p)
 await star(p,fee)
 assert.equal(await p.locator('.vHanLine').innerText(),sound)
 await btn(p,'Danh sách').click()
 await btn(p,'Mở rộng').click()
 await star(p,lookup)
 await p.getByRole('link',{name:'Bộ học',exact:true}).first().click()
 await btn(p,'Ôn ngay').click()
 await wait(p,'.vFace')
 const seen=[]
 for(let i=0;i<2;i++){
  const ja=await p.locator('.vFace strong').innerText()
  seen.push(ja)
  const expected=ja===fee?sound:lookupSound
  await hidden(p,expected)
  await shot(p,'flip-'+ja+'-front')
  await p.locator('.vFace').click()
  await wait(p,'.vBack')
  await shown(p,expected)
  await shot(p,'flip-'+ja+'-back')
  await inspect(p,'flip-'+ja,ja===fee)
  for(const [width,height] of sizes){
   await p.setViewportSize({width,height})
   await hit(p,p.locator('.vFace'),'flip')
   await hit(p,p.locator('.hvRead'),'inspect')
  }
  await btn(p,'Đảo chiều thẻ').click()
  await p.locator('.vBack').waitFor({state:'detached'})
  await hidden(p,expected)
  await p.reload()
  await wait(p,'.vFace')
  await hidden(p,expected)
  await p.locator('.vFace').tap()
  await wait(p,'.vBack')
  assert.equal(await p.locator('.vBack b').innerText(),ja)
  await shown(p,expected)
  await shot(p,'flip-'+ja+'-reverse')
  await btn(p,'Đảo chiều thẻ').click()
  await p.locator('.vBack').waitFor({state:'detached'})
  if(!i){
   await btn(p,'Tiếp theo').click()
   await p.getByText('2 / 2',{exact:true}).waitFor()
  }
 }
 assert.deepEqual(new Set(seen),new Set([fee,lookup]))
}

async function fixture(p){
 await lesson(p)
 await go(p,'review/backup')
 const [d]=await Promise.all([p.waitForEvent('download'),btn(p,'Xuất bản sao JSON').click()])
 const data=JSON.parse(readFileSync(await d.path(),'utf8'))
 const models=rebuild(data.stores.books,true).map(studyModel)
 const m=models.find(v=>v.deck.id==='jp-l01')
 const {forward,reverse}=quizRows(m.bank)
 const f=forward.find(q=>q.prompt===fee),b=reverse.find(q=>q.itemId===f.itemId)
 const other=forward.find(q=>q.prompt==='完成する')
 const base=m.bank.find(q=>q.id===f.id)
 const written=writingQuestions(base)
 const make=(qs,mode,extra={},seed=1)=>({...createRun(qs,{...standard,count:qs.length,mode,...extra},m.deck,seed),edition:m.book.stamp})
 function fourth(q,right,rest=[]){
  for(let i=0;i<256;i++){
   const r=make([q,...rest],'guide',{quiz:true},i)
   const option=q.options.find(x=>x.id===r.options[q.id][3])
   if(q.answers.includes(option.text)===right)return r
  }
  throw Error('D missing')
 }
 const second=models.find(v=>v.deck.id==='jp-l02')
 const secondQ=quizRows(second.bank).forward.find(q=>q.group==='word'&&second.hanViet(second.units.find(x=>x.id===q.itemId)))
 const mixed=[f,secondQ].map(scopedQuestion)
 const multi={...createRun(mixed,{...standard,count:2,mode:'exam'},m.deck,55),editions:sources(mixed,models)}
 const legacy=[9,1,11].map((n,i)=>models.find(x=>x.book.id==='jp-l'+String(n).padStart(2,'0')).bank.find(q=>q.options.length===i+2&&q.approved)).map(scopedQuestion)
 const old={...createRun(legacy,{...standard,mode:'cards'},m.deck,72),filter:{...standard,count:3},editions:sources(legacy,models)}
 const runs={
  cards:make([base,m.bank.find(q=>q.id===other.id)],'cards'),
  reverse:make([base],'cards',{direction:'reverse'}),
  reading:make([m.bank.find(q=>q.itemId===f.itemId&&q.skill==='reading')],'cards',{direction:'reading'}),
  guide:make([f,other],'guide'),
  quiz:fourth(f,true,[b]),wrong:fourth(b,false),
  mixed:multi,old,
  match:make([base,m.bank.find(q=>q.id===other.id)],'match'),
  write:make(written,'write')
 }
 data.display={...data.display,auto:false,hanViet:true,hanVietInList:true}
 data.stores.runs=Object.values(runs)
 data.counts.runs=data.stores.runs.length
 delete data.checksum
 data.checksum=await digest(JSON.parse(JSON.stringify(data)))
 const secondSound=second.hanViet(second.units.find(x=>x.id===secondQ.itemId)).text
 return {data,runs,secondSound,other:other.answers[0]}
}
async function restore(p,data){
 await go(p,'review/backup')
 await p.locator('.srsFile input').setInputFiles({name:'hoc-thu.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
 await btn(p,'Phục hồi vào hồ sơ trống').click()
 await wait(p,'.srsHero')
}
const active=async(p,r,sel='.options button')=>{
 await go(p,'practice/run/'+r.id)
 await wait(p,sel)
 await idle(p)
}
const saved=async(p,r)=>{
 await idle(p)
 return (await stores(p,['runs'])).runs.find(x=>x.id===r.id)
}
const d=p=>p.locator('.options button').nth(3)
const results=async p=>{
 await wait(p,'.reviewItem')
 await idle(p)
}
async function cards(p,runs){
 for(const name of ['cards','reverse','reading']){
  const r=runs[name]
  await active(p,r,'.flashFace')
  await hidden(p)
  await shot(p,name+'-front')
  await btn(p,'Lật thẻ').press('Space')
  await wait(p,'.backFace')
  await shown(p)
  await shot(p,name+'-back')
  await inspect(p,name,name==='cards')
  assert.equal((await saved(p,r)).attempts.length,0)
  for(const [width,height] of sizes){
   await p.setViewportSize({width,height})
   for(const label of ['Đã nhớ','Chưa nhớ','Lật thẻ'])await hit(p,btn(p,label),name+label)
  }
  await btn(p,'Lật thẻ').click()
  await p.locator('.backFace').waitFor({state:'detached'})
  await hidden(p)
  if(name==='cards'){
   await btn(p,'Sau').click()
   await p.getByText('Thẻ 2 / 2',{exact:true}).waitFor()
   await hidden(p,'HOÀN THÀNH')
   await btn(p,'Lật thẻ').click()
   await wait(p,'.backFace')
   await shown(p,'HOÀN THÀNH')
  }
 }
}
async function choices(p,runs,secondSound,other){
 await active(p,runs.quiz)
 await hidden(p)
 await d(p).click()
 await wait(p,'.explanation')
 assert.equal((await p.locator('.explanation').innerText()).trim(),'Chính xác')
 await hidden(p)
 await btn(p,'Tiếp theo').click()
 await wait(p,'.options button:enabled')
 await hidden(p)
 await btn(p,'Bỏ qua').click()
 await wait(p,'.explanation.incorrect')
 await shown(p)
 await btn(p,'Xem kết quả').click()
 await results(p)
 const one=p.locator('.reviewItem').first()
 await one.locator('summary').click()
 assert.equal(await one.locator('.hvLine').innerText(),sound)
 await active(p,runs.wrong)
 await hidden(p)
 for(const [width,height] of sizes){
  await p.setViewportSize({width,height})
  await hit(p,d(p),'D')
 }
 await d(p).click()
 await wait(p,'.isWrong')
 assert.ok(await d(p).evaluate(el=>el.matches('.isWrong')))
 await shown(p)
 for(const [width,height] of sizes){
  await p.setViewportSize({width,height})
  await hit(p,btn(p,'Tiếp theo'),'Next after wrong answer')
 }
 await inspect(p,'reverse-wrong',true)
 await shot(p,'reverse-wrong')
 await p.reload()
 await wait(p,'.explanation')
 await shown(p)
 await btn(p,'Tiếp theo').click()
 await wait(p,'.options button:enabled')
 await hidden(p)
 await btn(p,'Chưa nhớ').click()
 await wait(p,'.explanation')
 await shown(p)
 await btn(p,'Xem kết quả').click()
 await results(p)
 await btn(p,'Luyện lại câu sai').click()
 await wait(p,'.options button:enabled')
 await hidden(p)
 await active(p,runs.guide)
 await hidden(p)
 await btn(p,'Chưa nhớ').click()
 await wait(p,'.explanation')
 await shown(p)
 await shot(p,'guide-wrong')
 await btn(p,'Tiếp theo').click()
 await wait(p,'.options button:enabled')
 await hidden(p,'HOÀN THÀNH')
 await btn(p,'Bỏ qua').click()
 await wait(p,'.explanation')
 await shown(p,'HOÀN THÀNH')
 await active(p,runs.old)
 for(const n of [2,3,4]){
  await wait(p,'.options button:enabled')
  await hidden(p)
  assert.equal(await p.locator('.options button').count(),n)
  const q=runs.old.questions[n-2]
  const idx=runs.old.options[q.id].indexOf(q.options.find(o=>o.text===q.answers[0]).id)
  await p.locator('.options button').nth(idx).click()
  await wait(p,'.explanation')
  await hidden(p)
  if(n!==4)await btn(p,'Tiếp theo').click()
 }
 await active(p,runs.match,'.pairGrid')
 for(const [ja,vi] of [[fee,'phí tham dự'],['完成する',other]]){
  await hidden(p)
  await p.locator('.pairText').getByText(ja,{exact:true}).or(p.getByText(ja,{exact:true})).first().click()
  await p.getByText(vi,{exact:true}).click()
 }
 await btn(p,'Xem kết quả').click()
 await results(p)
 await p.locator('.reviewItem summary').first().click()
 await wait(p,'.reviewItem[open] .hvLine')
 await active(p,runs.mixed)
 await hidden(p)
 await btn(p,'Xem lại câu').click()
 await d(p).click()
 await idle(p)
 await hidden(p)
 await shot(p,'exam-draft')
 await btn(p,'Câu tiếp').click()
 await wait(p,'.examMap')
 await hidden(p,secondSound)
 await d(p).click()
 await idle(p)
 await p.reload()
 await wait(p,'.examMap')
 await hidden(p,secondSound)
 await btn(p,'Câu trước').click()
 await p.locator('.options button').first().click()
 await idle(p)
 await hidden(p)
 await btn(p,'Câu tiếp').click()
 await btn(p,'Kiểm tra bài').click()
 await wait(p,'.confirmExam')
 await hidden(p)
 await btn(p,'Tiếp tục làm').click()
 await wait(p,'.examMap')
 await hidden(p)
 await btn(p,'Kiểm tra bài').click()
 assert.equal((await saved(p,runs.mixed)).attempts.length,0)
 await btn(p,'Xác nhận nộp').click()
 await results(p)
 assert.equal((await saved(p,runs.mixed)).attempts.length,2)
 for(const [i,s] of [sound,secondSound].entries()){
  const item=p.locator('.reviewItem').nth(i)
  await item.locator('summary').click()
  assert.equal(await item.locator('.hvLine').innerText(),s)
 }
 await shot(p,'exam-results')
}

async function writing(p,r){
 await active(p,r,'.writeCard input')
 for(const [i,q] of r.questions.entries()){
  const input=p.locator('.writeCard input')
  await input.waitFor()
  await hidden(p)
  await p.locator('.writeHintBtn').click()
  await input.fill('aa')
  await input.dispatchEvent('compositionstart')
  await input.press('Enter')
  await hidden(p)
  assert.equal(await p.locator('.explanation').count(),0)
  await input.dispatchEvent('compositionend')
  await idle(p)
  if(i===0)await shot(p,'writing-hint')
  await input.fill('あああ')
  await btn(p,'Kiểm tra').click()
  await wait(p,'.explanation.incorrect')
  await shown(p)
  assert.ok((await p.locator('.explanation').innerText()).includes(q.answers[0]))
  if(i===0){
   await shot(p,'writing-wrong')
   await inspect(p,'writing')
  }
  await btn(p,'Thử lại').click()
  await input.waitFor()
  await hidden(p)
  await input.fill(q.answers[0])
  await btn(p,'Kiểm tra').click()
  await wait(p,'.explanation:not(.incorrect)')
  await shown(p)
  const snapshot=await saved(p,r)
  assert.equal(snapshot.first[q.id].verdict,'wrong')
  assert.equal(snapshot.attempts.at(-1).verdict,'right')
  assert.ok(snapshot.attempts.at(-1).retry)
  assert.ok(!JSON.stringify(snapshot).includes(sound))
  await btn(p,i===r.questions.length-1?'Xem kết quả':'Tiếp theo').click()
 }
 await results(p)
 await go(p,'errors/jp-l01')
 await wait(p,'.errorRow')
 const first=p.locator('.errorRow').first()
 assert.equal(await first.locator('.hvLine').innerText(),sound)
 await shot(p,'mistake')
 await first.locator('input[type=checkbox]').check()
 await p.getByRole('button',{name:/Luyện mục đã chọn/}).click()
 await wait(p,'.questionBody')
 await hidden(p)
}
async function schedule(p,n){
 await lesson(p)
 await detail(p,fee)
 await btn(p,'Thêm vào lịch').click()
 await wait(p,'.vScheduled')
 await go(p,'review')
 await btn(p,'Bắt đầu ôn').click()
 await wait(p,'.questionSide')
 await hidden(p)
 if(n===1)await shot(p,'due-front')
 await btn(p,'Hiện đáp án').click()
 await wait(p,'.answerSide')
 await shown(p)
 if(n===1){
  await shot(p,'due-back')
  for(const [width,height] of sizes){
   await p.setViewportSize({width,height})
   for(const b of await p.locator('.srsRatings button').all())await hit(p,b,'rate')
  }
 }
 const before=await stores(p,['cardStates','reviewEvents','reviewSessions'])
 assert.equal(before.reviewEvents.length,0)
 assert.equal(await p.locator('.srsRatings time').count(),4)
 await inspect(p,'fsrs-'+n,n===1)
 assert.deepEqual(await stores(p,['cardStates','reviewEvents','reviewSessions']),before)
 await p.locator('.srsPrompt h1').focus()
 await p.keyboard.down(String(n))
 try{
  await p.keyboard.down(String(n))
  await wait(p,'.srsRun .questionSide,.srsResult')
 }finally{await p.keyboard.up(String(n))}
 const next=await stores(p,['cardStates','reviewEvents'])
 assert.equal(next.reviewEvents.length,1)
 assert.equal(next.reviewEvents[0].rating,n)
 assert.ok(!JSON.stringify(next).includes(sound))
 await hidden(p)
 await btn(p,'Hoàn tác lần chấm gần nhất').click()
 await p.waitForFunction(async()=>{
  const db=await new Promise((ok,no)=>{const r=indexedDB.open('jpd316-study');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})
  try{return await new Promise(ok=>{const r=db.transaction('reviewEvents').objectStore('reviewEvents').count();r.onsuccess=()=>ok(r.result===2)})}finally{db.close()}
 })
 const undone=await stores(p,['cardStates','reviewEvents'])
 assert.equal(undone.reviewEvents.filter(e=>e.type==='undo').length,1)
 assert.deepEqual(undone.cardStates.map(c=>c.card),before.cardStates.map(c=>c.card))
 await p.reload()
 await wait(p,'.srsCard')
 if(await p.locator('.questionSide').count())await hidden(p)
 else await shown(p)
}

async function interruptedExam(p,init){
 await restore(p,init.data)
 const r=init.runs.mixed
 await active(p,r)
 await d(p).click()
 await btn(p,'Câu tiếp').click()
 await d(p).click()
 await btn(p,'Kiểm tra bài').click()
 await wait(p,'.confirmExam')
 const before=await saved(p,r)
 await p.evaluate(()=>{
  const put=IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put=function(...args){
   const request=put.apply(this,args)
   if(this.name==='runs'&&args[0].stage==='done'){
    IDBObjectStore.prototype.put=put
    this.transaction.abort()
   }
   return request
  }
 })
 await btn(p,'Xác nhận nộp').click()
 await p.getByRole('alert').filter({hasText:'Không lưu được phiên luyện'}).waitFor()
 await hidden(p)
 assert.deepEqual(await saved(p,r),before)
 await shot(p,'exam-save-failed')
 await p.reload()
 await active(p,r,'.confirmExam')
 await hidden(p,init.secondSound)
 assert.deepEqual(await saved(p,r),before)
 await btn(p,'Tiếp tục làm').click()
 await wait(p,'.options button')
 await hidden(p,init.secondSound)
 assert.ok(await d(p).evaluate(el=>el.getAttribute('aria-pressed')==='true'))
}
async function lateFont(p){
 const held=Promise.withResolvers()
 let count=0
 await p.route(/\.woff2(?:\?|$)/,async route=>{
  count++
  await held.promise
  await route.fallback()
 })
 try{
  await p.goto(root,{waitUntil:'domcontentloaded'})
  await p.locator('[data-resume-study]').click()
  await wait(p,'.vItems [data-unit]')
  await detail(p,fee)
  await wait(p,'.vHanLine')
  assert.ok(count>0)
  assert.equal(await p.locator('.vHanLine').innerText(),sound)
  const id=await p.locator('.vHeadword h2+.vHanLine').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight)
  assert.ok(id)
  await shot(p,'pending-font')
 }finally{held.resolve()}
 await ready(p)
 await p.locator('.vHanToggle').click()
 await wait(p,'.vHanPart')
 const here=p.url()
 for(const id of ['02','20','11']){
  await go(p,'study/jp-l'+id)
  await wait(p,'.vItems [data-unit]')
  assert.equal(await p.locator('.vHanInfo:visible,.hvPanel').count(),0)
  assert.ok(!(await p.locator('.vDetail').allTextContents()).join('').includes(sound))
 }
 await p.goto(here)
 await wait(p,'.vHeadword h2+.vHanLine')
 assert.equal(await p.locator('.vHanLine').innerText(),sound)
}
async function flipped(p){
 await lesson(p)
 await star(p,fee)
 if(await btn(p,'Danh sách').isVisible())await btn(p,'Danh sách').click()
 await p.getByRole('link',{name:'Bộ học',exact:true}).first().click()
 await btn(p,'Ôn ngay').click()
 await wait(p,'.vFace')
 await hidden(p)
 await p.locator('.vFace').click()
 await shown(p)
}
async function preferences(p){
 await p.emulateMedia({reducedMotion:'reduce'})
 await flipped(p)
 await p.locator('.hvRead').click()
 await wait(p,'.hvPanel')
 const peer=await p.context().newPage()
 await go(peer,'settings')
 const toggle=peer.getByRole('switch',{name:'Âm Hán Việt',exact:true})
 await toggle.click()
 await p.locator('.hvLine').waitFor({state:'detached'})
 await hidden(p)
 assert.ok((await p.locator('.vFace').innerText()).includes('phí tham dự'))
 await toggle.click()
 await shown(p)
 assert.equal(await p.locator('dialog[open]').count(),0)
 await peer.getByRole('switch',{name:'Giao diện tối',exact:true}).click()
 await wait(p,'.shell.dark')
 await p.bringToFront()
 await p.setViewportSize({width:390,height:844})
 await hit(p,p.locator('.hvRead'),'dark')
 await shot(p,'flip-dark')
 await p.emulateMedia({forcedColors:'active',reducedMotion:'reduce'})
 await hit(p,p.locator('.hvRead'),'forced colors')
 await shot(p,'flip-forced')
 await inspect(p,'forced')
}
async function zoom(percent){
 const tmp=await mkdtempDisposable(join(tmpdir(),'jpd316-hv3-'))
 let ctx
 try{
  const dir=join(tmp.path,'Default')
  await mkdir(dir)
  const level=Math.log(percent/100)/Math.log(1.2)
  await writeFile(join(dir,'Preferences'),JSON.stringify({partition:{default_zoom_level:{x:level}},profile:{default_zoom_level:level}}))
  ctx=await chromium.launchPersistentContext(tmp.path,{channel,viewport:null,args:['--window-size=1366,768','--force-device-scale-factor=1']})
  await test('Browser zoom '+percent+'%',async p=>{
   await flipped(p)
   const size=await p.evaluate(()=>({ratio:devicePixelRatio,width:innerWidth,height:innerHeight,outer:outerWidth}))
   assert.ok(Math.abs(size.ratio-percent/100)<.01&&size.width<=size.outer*100/percent+2)
   metrics.push(size)
   await hit(p,p.locator('.vFace'),'zoom '+percent)
   await hit(p,p.locator('.hvRead'),'zoom '+percent)
   await shot(p,'zoom-'+percent)
   await inspect(p,'zoom-'+percent)
  },ctx)
 }finally{await ctx?.close();await tmp.remove()}
}
async function group(p){
 await lesson(p)
 await btn(p,'Tùy chọn').click()
 await btn(p.locator('dialog[open]'),'Học mới').click()
 const pane=p.locator('dialog .journey')
 await pane.locator('summary').click()
 await pane.getByLabel('Phạm vi').selectOption({label:'Tự chọn'})
 await btn(pane,fee).first().click()
 await btn(p,'Học 1 mục tiếp theo').click()
 await wait(p,'.vBottom[data-scope=group]')
 await ready(p)
 assert.equal(await p.locator('.vHeadword h2').innerText(),fee)
 assert.equal(await p.locator('.vHeadword h2+.vHanLine').innerText(),sound)
 assert.equal(await p.locator('.vDetail .reading').first().innerText(),'さんかひ')
 assert.equal(await p.locator('.vDetail .glossMeaning').first().innerText(),'phí tham dự')
 await shot(p,'study')
}

try{
 browser=await chromium.launch({channel})
 console.log(channel,browser.version())
 await test('Study group · original reading order',group)
 await test('Word, lookup, stars, flip, reverse, refresh',flip)
 let init
 await test('fixture',async p=>{init=await fixture(p)})
 await test('Restore, cards, A–D, review, retry, pairs, mixed exam',async p=>{
  await restore(p,init.data)
  await cards(p,init.runs)
  await choices(p,init.runs,init.secondSound,init.other)
 })
 await test('Four writing modes, IME, retry, first score and mistakes',async p=>{
  await restore(p,init.data)
  await writing(p,init.runs.write)
 })
 await test('Interrupted exam commit preserves drafts and hides reading',p=>interruptedExam(p,init))
 for(let n=1;n<=4;n++)await test('FSRS grade and undo '+n,p=>schedule(p,n))
 await test('Two tabs, reading off, dark, forced colors and reduced motion',preferences)
 for(const percent of [125,200])await zoom(percent)
 await test('Delayed fonts and fast lesson changes',lateFont)
}finally{
 if(capture)writeFileSync(out+'measurements.json',JSON.stringify(metrics,null,2))
 await browser?.close()
 await server.close()
}
