import {planMix} from '../app/src/mix.ts'
import {strict as assert} from 'node:assert'
import {stores} from './legacy.mjs'
import {studyModel} from '../app/src/pack.ts'
import {rebuild} from '../app/src/history.ts'
import {choose,pool} from '../app/src/drillPlan.ts'
import {questionMatchesFilter} from '../app/src/sourceFilters.ts'

export async function uxFinal({fresh,root,B,L,shot,idle,picker,mode,route,press,multi,single}){
 const exam='Kiểm tra tổng hợp',word='新た'
 const ids=p=>p.locator('.vItems [data-unit]').evaluateAll(ls=>ls.map(e=>e.dataset.unit))
 const path=async p=>(await stores(p,['reading'])).reading.find(r=>r.journey)?.journey
 const draft=p=>p.evaluate(()=>{
  const name='jpd316:practice:v1:single:'+location.hash.split('/')[2].split('?')[0]+':'
  const entry=history.state.usr?.practiceKey??history.state.key??'default'
  return JSON.parse(sessionStorage.getItem(name+entry))
 })
 const clean=async p=>{
  const state=await stores(p,['runs','reviewEvents','cardStates','attempts'])
  for(const values of Object.values(state))assert.equal(values.length,0)
 }
 const setup=async(p,n=8)=>{
  await p.goto(root+'#/study/jp-l01')
  await p.locator('.vItems [data-unit]').first().waitFor()
  await p.goto(root+'#/choose-practice')
  const deck='jp-l'+String(n).padStart(2,'0')
  await p.locator('.vChoose').selectOption(deck)
  await p.locator('a[href="#/practice/'+deck+'"]').first().click()
  await p.locator('.configuration').waitFor()
 }
 const change=async(p,n)=>{
  await picker(p,n)
  await route(p,'practice/jp-l'+String(n).padStart(2,'0'))
  await p.locator('.configuration').waitFor()
  await idle(p)
 }
 const find=async(p,n=1)=>{
  await p.goto(root)
  if(n===1)await p.locator('[data-resume-study]').click()
  else await picker(p,n)
  await p.getByLabel('Tìm trong bài').fill(n===1?word:'許可する')
  await p.locator('.vItems [data-unit]').waitFor()
  const a=await ids(p)
  assert.equal(a.length,1)
  return a
 }
 const open=async p=>{
  await B(p,'Học mới').click()
  await B(p,'Học 1 mục').waitFor()
 }
 const start=async(p,a)=>{
  await B(p,'Học 1 mục').click()
  await p.locator('.vBottom[data-scope=group]').waitFor()
  const j=await path(p)
  assert.deepEqual(j.ids,a)
  assert.equal(j.index,0)
  assert.ok(j.token)
  return j
 }
 const verifyPrivate=async p=>{
  const leaked=await p.evaluate(words=>words.some(w=>JSON.stringify([location.href,history.state,{...sessionStorage},{...localStorage}]).includes(w)),[word,'許可する'])
  assert.equal(leaked,false,'search text persisted')
 }
 const fail=[]
 async function check(name,w,h,test){
  const p=await fresh(w,h)
  try{
   await test(p,()=>shot(p,name+'-'+w))
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
   console.log('PASS',name,w)
  }catch(e){
   console.error('FAIL',name,w,String(e).slice(0,380),e.stack.split('\n').find(l=>l.includes('uxFinal.mjs')))
   fail.push(name+' '+w)
  }finally{await p.context().close()}
 }
 for(const [w,h] of [[1366,768],[390,844]]){
  for(const n of [1,8])await check('picker'+n,w,h,async(p,snap)=>{
   const a=await find(p,n)
   await open(p)
   await verifyPrivate(p)
   await p.reload()
   await p.locator('dialog[open] .journey').waitFor()
   await snap()
   await verifyPrivate(p)
   assert.equal(await path(p),undefined)
   if(await B(p,'Học 5 mục').isVisible()){
    await B(p,'Học 5 mục').click()
    await p.locator('.vBottom[data-scope=group]').waitFor()
    assert.fail('Unauthorized expansion to '+(await path(p)).ids.length+' IDs')
   }
   assert.equal(await p.getByText(/Bộ lọc đã hết hiệu lực/).count(),1)
   await B(p,'Lọc lại').click()
   await p.locator('dialog[open]').waitFor({state:'detached'})
   const input=p.getByLabel('Tìm trong bài')
   await idle(p)
   assert.ok(await input.evaluate(e=>document.activeElement===e))
   assert.equal(await path(p),undefined)
   await input.fill(n===1?word:'許可する')
   await open(p)
   await start(p,a)
   await clean(p)
  })
  await check('summary',w,h,async(p,snap)=>{
   const a=await find(p)
   await open(p)
   const j=await start(p,a)
   if(w<800){
    await p.reload()
    await B(p,'Tổng kết').waitFor()
    assert.deepEqual(await path(p),j)
   }
   await B(p,'Tổng kết').click()
   await p.locator('.vSummary').waitFor()
   if(w>=800){
    await p.getByText(/Đã hết mục mới/).waitFor()
    await p.reload()
    await p.locator('.vSummary').waitFor()
   }
   await snap()
   const done=await path(p)
   assert.deepEqual(done,{...j,index:1})
   assert.equal(await p.locator('.vSummary button',{hasText:/Học \d+ mục tiếp theo/}).count(),0)
   await p.getByText(/Đã hết mục mới/).waitFor()
   await L(p,'Tự nhớ nhóm này').waitFor()
   await B(p,'Học cả phần').click()
   await B(p,'Học 5 mục').waitFor()
   assert.deepEqual(await path(p),done)
   await B(p,'Học 5 mục').click()
   await p.locator('.vBottom[data-scope=group]').waitFor()
   const next=await path(p)
   assert.equal(next.ids.length,5)
   assert.ok(!next.ids.includes(a[0]))
   assert.notEqual(next.token,j.token)
  })
  await check('exam',w,h,async(p,snap)=>{
   await setup(p)
   await mode(p,exam)
   await B(p,'10 câu').click()
   const prior=await draft(p)
   const m=studyModel(rebuild((await stores(p,['books'])).books).find(b=>b.id==='jp-l08'))
   const expected=choose(pool(m.bank.filter(q=>questionMatchesFilter(q,m,prior.sf)),prior.f),prior.f,prior.seed)
   await mode(p,exam)
   await snap()
   assert.equal((await draft(p)).f.count,10)
   assert.deepEqual(await draft(p),prior)
   await clean(p)
   await B(p,'Bắt đầu 10 câu').click()
   await p.locator('.questionCard').waitFor()
   const {runs:[r]}=await stores(p,['runs'])
   assert.equal(r.questions.length,10)
   assert.deepEqual(r.questions.map(q=>q.id),expected.map(q=>q.id))
   assert.ok(r.questions.every(q=>q.deckId==='jp-l08'))
  })
  await check('write',w,h,async(p,snap)=>{
   const [id]=await find(p)
   await p.locator('.vItems [data-unit]').click()
   await L(p,'Luyện mục này').click()
   await B(p,'Nhật → Việt').click()
   await multi(p)
   await single(p,'jp-l01')
   await press(B(p,'Nhật → Việt'))
   await mode(p,'Luyện viết')
   await snap()
   await press(B(p,'Nhật → Việt'))
   assert.equal(await p.locator('.startPracticeBtn').innerText(),'Bắt đầu 1 câu')
   await clean(p)
   await B(p,'Bắt đầu 1 câu').click()
   await p.locator('.questionCard').waitFor()
   const {runs:[r]}=await stores(p,['runs'])
   assert.equal(r.filter.skill,'toVi')
   assert.deepEqual(r.questions.map(q=>[q.deckId,q.itemId,q.form,q.direction]),[['jp-l01',id,'type','ja-vi']])
  })
  await check('lesson',w,h,async(p,snap)=>{
   await setup(p)
   await mode(p,exam)
   await B(p,'10 câu').click()
   const eight=await draft(p)
   await change(p,20)
   await B(p,'3 câu').click()
   const twenty=await draft(p)
   await change(p,8)
   await snap()
   assert.equal((await draft(p)).f.mode,'exam')
   assert.deepEqual(await draft(p),eight)
   await B(p,'Bắt đầu 10 câu').waitFor()
   await B(p,'2 câu').click()
   await p.reload()
   await B(p,'Bắt đầu 2 câu').waitFor()
   await change(p,20)
   assert.deepEqual(await draft(p),twenty)
   for(const n of [2,3,10]){
    await p.goBack()
    await B(p,'Bắt đầu '+n+' câu').waitFor()
   }
   assert.deepEqual(await draft(p),eight)
   await p.goForward()
   await B(p,'Bắt đầu 3 câu').waitFor()
   await p.goForward()
   await B(p,'Bắt đầu 2 câu').waitFor()
   await clean(p)
  })
 }
 await check('reselect-scope',1440,900,async p=>{
  await setup(p)
  await p.locator('.configuration summary').click()
  await B(p,'Từ vựng').click()
  await press(B(p,'Từ vựng'))
  await B(p,'Cả bài').click()
  await press(B(p,'Từ vựng'))
 })
 for(const [w,h] of [[1440,900],[390,844]])await check('modes',w,h,async p=>{
  await setup(p)
  for(const title of ['Học có hướng dẫn','Thẻ ghi nhớ','Luyện viết','Ghép cặp',exam]){
   await mode(p,title)
   if(title==='Thẻ ghi nhớ')await B(p,'Việt → Nhật').click()
   if(title==='Luyện viết')await B(p,'Song song').click()
   await B(p,title==='Ghép cặp'?'3 cặp':'Tất cả').click()
   const ref=await draft(p),start=await p.locator('.startPracticeBtn').innerText()
   assert.equal(ref.f.count,title==='Ghép cặp'?3:0)
   const mobile=w===390
   const button=B(p,mobile?'Đổi chế độ':title)
   await button.scrollIntoViewIfNeeded()
   const state=()=>p.evaluate(()=>[history.state.key,history.length,scrollY])
   for(const key of ['Enter','Space','pointer']){
    await button.focus()
    const pos=await state()
    let target=button
    if(mobile){
     await button.tap()
     target=p.locator('.modePickerOption[aria-pressed=true]')
     await target.waitFor()
    }
    if(key==='pointer')await (mobile?target.tap():target.click())
    else await target.press(key)
    if(mobile)await p.locator('.modePickerDialog[open]').waitFor({state:'detached'})
    await idle(p)
    assert.ok(await button.evaluate(el=>el===document.activeElement),title+' focus')
    assert.deepEqual(await state(),pos,title+' position')
    assert.deepEqual(await draft(p),ref)
    assert.equal(await p.locator('.startPracticeBtn').innerText(),start)
   }
  }
  await clean(p)
 })
 const summary=async p=>{
  await B(p,'Tổng kết').click()
  await p.locator('.vSummary').waitFor()
 }
 const newGroup=async(p,n=1)=>{
  await B(p,'Học mới').click()
  await p.locator('.journey summary').click()
  await p.locator('.journey input[type=number]').fill(String(n))
  await B(p,'Học '+n+' mục').click()
  await p.locator('.vBottom[data-scope=group]').waitFor()
  return path(p)
 }
 await check('sequence',844,390,async p=>{
  await find(p)
  const input=p.getByLabel('Tìm trong bài')
  await input.fill('zzzzz-no-results')
  await p.locator('.vItems [data-unit]').first().waitFor({state:'detached'})
  await B(p,'Học mới').click()
  await p.getByText(/Đã hết mục phù hợp/).waitFor()
  assert.ok(await B(p,'Chọn mục để học').isDisabled())
  await p.keyboard.press('Escape')
  await p.locator('dialog[open]').waitFor({state:'detached'})
  await input.fill('')
  await B(p,'Bộ lọc').click()
  const d=p.locator('dialog[open]')
  await d.getByLabel('Nguồn').selectOption('s')
  await d.getByLabel('Phần').selectOption('s:frame-notice')
  await B(p,'Áp dụng').click()
  await d.waitFor({state:'detached'})
  const allowed=await ids(p)
  const first=await newGroup(p)
  assert.equal(first.section,'s:frame-notice')
  assert.deepEqual(first.ids,[allowed[0]])
  await summary(p)
  await B(p,'Học 1 mục tiếp theo').click()
  await p.locator('.vBottom[data-scope=group]').waitFor()
  const second=await path(p)
  assert.deepEqual(second.ids,[allowed[1]])
  assert.notEqual(first.token,second.token)
  await summary(p)
  await p.getByText(/Đã hết mục mới/).waitFor()
  assert.equal(await p.locator('.vSummary button',{hasText:/Học \d+ mục/}).count(),0)
  await B(p,'Lọc lại').click()
  await B(p,'Học mới').click()
  await p.getByText(/Đã hết mục phù hợp/).waitFor()
  await p.goBack()
  await p.locator('dialog[open]').waitFor({state:'detached'})
  assert.equal((await path(p)).token,second.token)
  await clean(p)
 })
 await check('whole',320,568,async p=>{
  await p.goto(root+'#/study/jp-l08')
  await B(p,'Học mới').click()
  await B(p,'Học 5 mục').waitFor()
  await p.reload()
  await B(p,'Học 5 mục').waitFor()
  assert.equal(await path(p),undefined)
  await p.goBack()
  await p.locator('dialog[open]').waitFor({state:'detached'})
  await p.goForward()
  await B(p,'Học 5 mục').click()
  await p.locator('.vBottom[data-scope=group]').waitFor()
  const j=await path(p)
  await p.reload()
  for(const id of j.ids.slice(1)){
   await B(p,'Mục tiếp theo').click()
   await p.waitForURL('**/'+id)
  }
  await summary(p)
  await p.reload()
  await B(p,'Học 5 mục tiếp theo').click()
  await p.locator('.vBottom[data-scope=group]').waitFor()
  const next=await path(p)
  assert.equal(next.ids.length,5)
  assert.ok(next.ids.every(id=>!j.ids.includes(id)))
  await clean(p)
 })
 const expired=async p=>{
  await p.locator('.handoffBar[role=alert]').waitFor()
  assert.ok(await p.locator('[data-start-practice]').isDisabled())
  await clean(p)
 }
 await check('invalid',1366,768,async p=>{
  await setup(p)
  for(const fault of ['json','stamp','source','removed']){
   await B(p,'10 câu').click()
   await p.evaluate(fault=>{
    const prefix='jpd316:practice:v1:',name=prefix+history.state.configured
    const data=JSON.parse(sessionStorage.getItem(name))
    if(fault==='stamp')data.lesson.stamp='changed'
    if(fault==='source')data.sf.source='missing'
    if(fault==='removed')sessionStorage.removeItem(name)
    else sessionStorage.setItem(name,fault==='json'?'{':JSON.stringify(data))
   },fault)
   await p.reload()
   await expired(p)
   await B(p,'Xóa phạm vi, luyện cả bài').click()
   await B(p,'Bắt đầu 5 câu').waitFor()
  }
  await B(p,'Đã gắn sao').click()
  await change(p,20)
  await change(p,8)
  await press(B(p,'Đã gắn sao'))
  assert.ok(await p.locator('[data-start-practice]').isDisabled())
  await p.goto(root+'#/practice/jp-l08?mode=write')
  await pressAfterLoad(p,'Song song')
  await clean(p)
 })
 async function pressAfterLoad(p,name){
  await B(p,name).waitFor()
  await press(B(p,name))
 }
 await check('tab-memory',768,1024,async p=>{
  await p.addInitScript(()=>{
   const write=Storage.prototype.setItem
   Storage.prototype.setItem=function(k,v){
    if(this===sessionStorage)throw new DOMException('Blocked','QuotaExceededError')
    return write.call(this,k,v)
   }
  })
  await setup(p,1)
  await change(p,8)
  await mode(p,exam)
  await B(p,'10 câu').click()
  await change(p,20)
  await change(p,8)
  await B(p,'Bắt đầu 10 câu').waitFor()
  for(const how of ['Escape','Back','Đóng',8]){
   const btn=B(p,'Đổi bài')
   await btn.click()
   const d=p.getByRole('dialog',{name:'Đổi bài'})
   await d.waitFor()
   if(how==='Escape')await p.keyboard.press('Escape')
   else if(how==='Back')await p.goBack()
   else if(how===8)await d.locator('[aria-current=true]').click()
   else await B(p,how).click()
   await d.waitFor({state:'detached'})
   await idle(p)
   assert.ok(await btn.evaluate(e=>document.activeElement===e),String(how))
   await B(p,'Bắt đầu 10 câu').waitFor()
  }
  const q=await p.context().newPage()
  await setup(q)
  await B(q,'Bắt đầu 5 câu').waitFor()
  await B(q,'3 câu').click()
  await q.close()
  await B(p,'Bắt đầu 10 câu').waitFor()
  await p.reload()
  await expired(p)
  await find(p)
  await open(p)
  await p.reload()
  await B(p,'Học cả phần').waitFor()
  assert.equal(await path(p),undefined)
  await B(p,'Học cả phần').click()
  await B(p,'Học 5 mục').waitFor()
  assert.equal(await path(p),undefined)
 })
 await check('eviction',1366,768,async p=>{
  await find(p)
  await p.getByLabel('Tìm trong bài').fill('a')
  await p.getByText(/mục · .*câu/).first().waitFor()
  const a=await ids(p)
  assert.ok(a.length>5)
  const g=await newGroup(p)
  assert.ok(a.includes(g.ids[0]))
  await summary(p)
  await B(p,'Học 1 mục tiếp theo').waitFor()
  // A real route inserts at least the route and history index into the 240-key cache.
  const count=await p.evaluate(async()=>{
   const seen=new Set()
   for(let i=0;i<122;i++){
    const link=document.querySelector('a[href="'+(i%2?'#/':'#/library')+'"]')
    if(!link)break
    const prev=history.state.key
    link.click()
    const target=i%2?'[data-resume-study]':'.vBooks'
    for(let j=0;j<90&&!document.querySelector(target);j++)await new Promise(r=>requestAnimationFrame(r))
    if(!document.querySelector(target)||prev===history.state.key)break
    seen.add(history.state.key)
   }
   return seen.size
  })
  assert.ok(count>120,'navigation entries '+count)
  await p.goto(root+'#/study/jp-l01')
  await B(p,'Xem tổng kết').click()
  await p.getByText(/Bộ lọc đã hết hiệu lực/).waitFor()
  assert.equal(await B(p,'Học 1 mục tiếp theo').count(),0)
  assert.deepEqual((await path(p)).ids,g.ids)
  await L(p,'Tự nhớ nhóm này').click()
  await p.locator('.configuration').waitFor()
  assert.equal((await draft(p)).entry.journey,g.token)
  await change(p,8)
  await change(p,1)
  assert.equal((await draft(p)).entry.journey,g.token)
  await clean(p)
 })
 await check('manual',390,844,async p=>{
  await p.goto(root+'#/study/jp-l01')
  await B(p,'Học mới').click()
  await p.locator('.journey summary').click()
  await p.locator('.journey select').first().selectOption({label:'Tự chọn'})
  const picks=p.locator('.journey .pick')
  await picks.nth(2).click()
  await picks.first().click()
  const labels=await picks.evaluateAll(els=>[els[2],els[0]].map(e=>e.textContent.split(' · ').at(-1)))
  await B(p,'Học 2 mục').click()
  await p.locator('.vBottom[data-scope=group]').waitFor()
  const group=await path(p)
  assert.equal(group.ids.length,2)
  for(const [i,id] of group.ids.entries()){
   if(i)await B(p,'Mục tiếp theo').click()
   await p.waitForURL('**/'+id)
   await p.locator('.vDetail[data-item="'+id+'"]').waitFor()
   assert.equal(await p.locator('.vHeadword h2').innerText(),labels[i])
  }
  await summary(p)
  await p.reload()
  await p.getByText(/Đã hết mục mới/).waitFor()
  assert.deepEqual((await path(p)).visited,group.ids)
  await clean(p)
 })
 await check('mixed-plan',1366,768,async p=>{
  await setup(p)
  await mode(p,exam)
  await B(p,'10 câu').click()
  const orig=await draft(p)
  await multi(p)
  await B(p,'06–10').click()
  await p.locator('summary',{hasText:'Bộ lọc'}).click()
  await p.getByLabel('Nguồn',{exact:true}).selectOption({index:1})
  const mix=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('jpd316:practice:v1:mix')))
  const ref=await mix()
  for(let i=0;i<5;i++){
   await single(p,'jp-l08')
   assert.deepEqual(await draft(p),orig)
   await multi(p)
   assert.deepEqual(await mix(),ref)
  }
  const models=rebuild((await stores(p,['books'])).books).map(b=>studyModel(b)).filter(m=>ref.selection.some(s=>s.id===m.deck.id)).sort((a,b)=>a.deck.id.localeCompare(b.deck.id))
  assert.equal(models.length,5)
  const {questions}=planMix(models,ref.f,[],[],ref.seed,ref.sf)
  assert.ok(questions.length>0)
  await p.locator('[data-start-practice]').click()
  await p.locator('.questionCard').waitFor()
  const {runs:[r],reviewEvents}=await stores(p,['runs','reviewEvents'])
  assert.deepEqual(r.questions.map(q=>q.id),questions.map(q=>q.id))
  assert.ok(r.questions.every(q=>/^jp-l(0[6-9]|10)$/.test(q.deckId)))
  assert.equal(reviewEvents.length,0)
 })
 assert.deepEqual(fail,[])
}
