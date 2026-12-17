import assert from 'node:assert/strict'
import {readFile,mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises'
import {chromium} from 'playwright'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {seedV2} from './legacy.mjs'
import {example} from './packFixture.mjs'
import {enabled,evidence} from './evidence.mjs'
import {url} from '../app/src/model.ts'
import {rebuild} from '../app/src/history.ts'
import {canonical,studyModel,validatePack} from '../app/src/pack.ts'
import {parseCatalog,totals,vocabulary} from '../app/src/catalog.ts'
import {progress,candidates,studyGroups} from '../app/src/progress.ts'

export async function course(api){
 const {privateTest,clean,root,use,open,visit,f,click,ready,link,choose,idle,snap,checkWidth,exportFile,restore,sameStores,file,modes}=api
 if(!clean&&!privateTest)throw Error('Chọn --private hoặc --clean.')
 const shot=async name=>{
   if(!enabled)return
   await api.page.evaluate(()=>document.fonts.ready)
   await evidence(api.page,name+'.png',await api.page.screenshot({animations:'disabled'}))
 }
 const pageSize=async(width,height)=>{await api.page.setViewportSize({width,height});await checkWidth()}
 const model=(s,id)=>studyModel(rebuild(s.books,true).find(b=>b.stamp===s.heads.find(h=>h.id===id).stamp))
 const enroll=async()=>{
   await f('.verify summary').first().click();await f('.verify .secondary').first().click()
   await f('.verify .secondary').first().waitFor({state:'detached'})
   await click('Đưa vào lịch ôn')
   await f('.enrollList label').filter({hasText:'Cách đọc cả từ'}).first().locator('input').check()
   await click('Lưu lựa chọn (1)');await ready('.enrollDone');await click('Đóng lựa chọn')
 }
 const home=async()=>{
   await visit('/','.dayQueue strong')
   return Number(await f('.dayQueue strong').textContent())
 }
 const setClock=async when=>{await api.page.evaluate(t=>{window.fakeNow=t;window.dispatchEvent(new Event('focus'))},when);await idle()}
 const now=Date.parse('2026-12-14T01:00:00Z')
 const learn=async q=>{
   await visit(url(q.origins[0]),'.gloss');await link('Tự nhớ mục này');await click('Bắt đầu luyện')
   if(await api.page.getByRole('button',{name:'Bắt đầu phiên khác'}).count())await click('Bắt đầu phiên khác')
   await ready('.response input')
 }
 const correct=async q=>{
   await f('.response input').fill(q.answers[0]);await click('Kiểm tra');await click('Xem kết quả');await ready('.reportPage')
 }
 const srs=s=>canonical([s.cardStates,s.reviewSessions,s.reviewEvents,s.reviewSettings])
 const requireInput=async name=>{
   if(!process.env[name])throw Error('Thiếu '+name)
   return JSON.parse(await readFile(process.env[name],'utf8'))
 }
 const packs=[],cats=[],times={}
 if(privateTest)for(const [i,key] of ['01_07','02_07','03','04'].entries()){
   const pk='JPD_PACK_'+key,ck='JPD_CATALOG'+(i?'_'+key.slice(0,2):'')
   const p=validatePack(await requireInput(pk)),d=parseCatalog(await requireInput(ck))
   if(p.deckId!=='jp-l0'+(i+1)||p.datasetVersion!==['1.2.0','1.1.0','1.0.0','1.0.0'][i]||d.lesson!==i+1)throw Error('Sai bộ hoặc phiên bản '+pk)
   packs.push({p,path:process.env[pk]});cats.push({d,path:process.env[ck]})
 }
 if(!process.argv.includes('--resume-only')||clean||enabled){
 await use()
 for(const id of ['garden','other']){
   const p=example(1,id)
   p.title+=' · '+'季節の花と小さな庭'.repeat(6)
   const copy=structuredClone(p.items[0])
   copy.id='duplicate';copy.sense='alt-meaning';copy.vi='hoa trang trí';copy.refs[0].id='ref-dup'
   copy.targets=[{...copy.targets[0],id:'same-reading',equivalent:'read-0'}]
   p.items[0].targets[0].equivalent='read-0'
   p.items.push(copy)
   if(id==='other'){
     p.items[0].vi='họa tiết hoa';p.items[0].targets[1].answers=[p.items[0].vi]
   }
   await open(file(p));await f('.scriptLine a').first().click();await ready('.gloss');await enroll()
 }
 const before=await snap()
 assert.equal(before.cardStates.length,2)
 assert.equal(await home(),2)
 await pageSize(360,740)
 await visit('/review/cards','.manageList')
 await f('.managed summary').first().click();await click('Tạm dừng');await idle()
 assert.equal(await home(),1)
 const after=await snap()
 assert.equal(after.cardStates.filter(x=>x.paused).length,1)
 assert.ok(after.cardStates.some(x=>before.cardStates.some(y=>canonical(x)===canonical(y))))
 const m=model(after,'garden')
 for(const k of [0,1,2,5]){
   const previous=m.units.slice(k).map(x=>x.id)
   const stats=progress(m.bank,[],{seen:previous,answered:[]})
   assert.equal(candidates(m,stats,{activity:m.book.pack.activities[0].id},studyGroups[0]).length,k)
 }
 const demoCopy=await exportFile()
 await use();await restore(demoCopy);await sameStores(after)
 assert.equal(await home(),1)
 console.log('PASS two decks with same IDs, families, independent schedules, long titles and 0/1/2/5 candidates')
 if(clean)return
 await use()
 const demo=await seedV2(api.page,root)
 await api.page.reload();await ready('.hero')
 await visit('/data','.picker')
 const fresh=await snap()
 for(const {d,path} of cats){
   await f('.picker input').setInputFiles(path);await ready('[data-stat]')
   const {count,locations}=totals(d.items),words=vocabulary(d)
   assert.deepEqual((await f('[data-stat]').allTextContents()).map(Number),[count,locations,0,words.count,words.senses])
   if(d.lesson===2){
     await f('main select').nth(2).selectOption('box')
     assert.match(await f('.pager [role=status]').textContent(),/43 dòng/)
   }
   await click('Đóng danh mục');await api.page.reload();await ready('.picker');await sameStores(fresh)
 }
 console.log('PASS four catalogs including dynamic vocabulary, filter and unchanged stores')

 for(const i of [3,0,2,1]){
   const t=Date.now()
   await open(packs[i].path)
   times['import'+(i+1)]=Date.now()-t
   assert.equal((await snap()).cardStates.length,0)
   const a=packs[i].p.activities
   assert.equal(await f('[data-activity]').count(),a.length)
   for(const [j,act] of a.entries()){
     await f('[data-activity]').nth(j).click();await ready('[data-sentence="'+act.lines[0].id+'"]')
     await f('.scriptLine a').first().click();await ready('.gloss')
     if(await f('[data-related]').count())await f('[data-related]').first().click()
     await link('← Về câu trong bài');await ready('.scriptLine')
     assert.ok(api.page.url().includes(act.id))
   }
 }
 console.log('PASS file picker order 4/1/3/2 and all activities')
 const free=await snap()
 for(const {p} of packs){
   const m=model(free,p.deckId)
   const q=m.bank.find(q=>q.group==='word'&&q.skill==='reading')
   await learn(q);await correct(q)
   await modes(p.deckId)
   assert.ok(srs(await snap())===srs(free))
 }
 const withDemo=await snap()
 assert.ok(withDemo.sessions.some(s=>s.sentence===demo.sessions[0].sentence&&s.anchor===demo.sessions[0].anchor))
 await visit('/results/'+demo.runs[0].id,'.summaryBox')
 assert.ok((await f('.summaryBox').textContent()).includes('4/5'))
 await visit('/results/'+demo.runs[1].id,'.summaryBox')
 await api.page.getByText('1/1',{exact:true}).waitFor()
 await visit('/practice/run/'+demo.runs[2].id,'.response input')
 assert.equal(await f('.response input').inputValue(),demo.runs[2].drafts[demo.runs[2].order[0]])
 console.log('PASS twenty finished mode/deck pairs and legacy demo place, 4/5, 1/1, draft')
 }
 const sample=await readFile('local/sample-06.json','utf8')
 await use();await restore(sample)
 const old=JSON.parse(sample).stores
 await sameStores(old)
 const next=async()=>{
   await ready('.book .sheet')
   for(const b of await api.page.getByRole('button',{name:'Giữ của tôi'}).all())await b.click()
   await click('Xác nhận cập nhật');await ready('.bookTabs');await idle()
 }
 for(const {p,path} of packs.slice(0,2)){
   const saved=await snap()
   await choose(path);await ready('.book .sheet');await click('Hủy');await sameStores(saved)
   await choose(path);await next()
   const updated=await snap()
   await choose(path);await api.page.getByText(/Đã có cùng nội dung/).waitFor();await sameStores(updated)
   await visit('/library','.bookHero')
   const row=f('.bookHero').filter({hasText:p.title})
   await row.locator('summary').first().click()
   await row.getByText('Quay lại bản trước').click()
   await next()
   assert.equal(model(await snap(),p.deckId).book.pack.datasetVersion,model(old,p.deckId).book.pack.datasetVersion)
   await choose(path);await next()
 }
 for(const k of ['cardStates','stars','reviewSettings','runs','reviewEvents','reviewSessions','attempts','mistakes','sessions'])assert.ok(canonical((await snap())[k])===canonical(old[k]),k)
 console.log('PASS restored 06, cancel, updates, same, rollback and return, prior history')
 for(const v of packs.slice(2))await open(v.path)
 const state=await snap(),books=packs.map(({p})=>model(state,p.deckId))
 assert.ok(books[0].book.edits.some(e=>e.field==='note'))
 assert.equal(state.reading.find(r=>r.id===books[0].book.id).journey.index,1)
 const [one,two,three,four]=books
 const journey=async()=> (await snap()).reading.find(r=>r.id===three.book.id).journey
 const library=async m=>{
   await visit('/library','.bookHero')
   return f('.bookHero').filter({hasText:m.book.pack.title})
 }
 await (await library(three)).getByText('Học mới',{exact:true}).click()
 await click('Học 5 mục tiếp theo')
 const ids=(await journey()).ids
 for(let i=0;i<2;i++){
   await click('Học mục đầu tiên');await ready('.gloss')
   for(let j=1;j<5;j++){
     await click('Mục tiếp theo');await idle()
     if(j===1){
       await api.page.reload();await ready('.gloss')
       assert.equal((await journey()).index,j)
       await (await library(three)).getByText('Tiếp tục học').first().click();await ready('.gloss')
     }
   }
   await click('Tổng kết');await idle()
   assert.equal((await journey()).visited.length,5)
   if(!i){
     await click('Học 5 mục tiếp theo');await idle()
     assert.ok(!(await journey()).ids.some(x=>ids.includes(x)))
   }else await click('Kết thúc buổi học')
 }
 await idle()
 for(const m of [three,four]){
   await (await library(m)).getByText('Mở đầu bài').first().click();await ready('.scriptLine')
   await f('[data-activity]').last().click()
   const draft=api.page.getByLabel('Nháp vận dụng')
   await draft.fill('Lịch và lộ trình mẫu '+m.book.id)
   await api.page.getByLabel('Tự trả lời trước khi xem lời giải').fill('Bản nháp mẫu')
   await idle()
   await api.page.reload();await ready('.scriptLine')
   assert.ok((await draft.inputValue()).endsWith(m.book.id))
   assert.ok(!(await snap()).reading.find(r=>r.id===m.deck.id).answered.includes(m.book.pack.activities.at(-1).id))
   if(m===three){
     await click('Xem lời giải');await idle()
     assert.ok(!(await snap()).reading.find(r=>r.id===m.deck.id).answered.includes(m.book.pack.activities.at(-1).id))
     await click('Lưu câu viết');await idle()
     const row=(await snap()).reading.find(r=>r.id===m.deck.id)
     assert.equal(row.written.length,1);assert.ok(!row.spoken)
   }
   if(m===four){
     await f('fieldset .pick').first().click()
     await f('.routePlan').evaluate(e=>e.scrollIntoView({block:'center'}))
     await shot('route')
   }
   await api.page.getByText('Đối chiếu bài làm',{exact:true}).click()
 }
 const word=two.bank.find(q=>q.group==='word'&&q.skill==='reading')
 await setClock(now+60000)
 await learn(word);await click('Chưa nhớ');await ready('.explanation');await api.page.reload();await ready('.explanation')
 await setClock(now+70000)
 await click('Thử lại');await correct(word)
 const retry=progress(two.bank,(await snap()).runs)
 assert.equal(retry.unknown.size,0)
 assert.ok(retry.answered.has(word.itemId))
 await setClock(now+120000)
 await learn(word);await click('Chưa nhớ');await click('Xem kết quả');await ready('.reportPage')
 assert.equal(progress(two.bank,(await snap()).runs).unknown.size,1)
 await visit('/again','main .sheet')
 await f('main .sheet .pick').first().click();await ready('.errorTools')
 await link('Về ngữ cảnh');await ready('.gloss');await link('Quay lại lời giải');await ready('.errorTools')
 assert.ok(api.page.url().includes('?status=unknown'))
 assert.ok(srs(await snap())===srs(old))
 console.log('PASS two full groups, resume and reload, draft applications, unknown, retry and context')
 await setClock(now)
 await visit(url(four.bank.find(q=>q.group==='word'&&q.skill==='reading').origins[0]),'.gloss');await enroll()
 await (await library(one)).getByText('Tiếp tục học').first().click();await ready('.gloss')
 const compatible=api.page.getByText('Tiếp tục với mục tương thích',{exact:true})
 await compatible.click()
 await idle()
 const start=Date.now(),count=await home()
 times.home=Date.now()-start
 await pageSize(1440,900);await api.page.evaluate(()=>window.scrollTo(0,0));await shot('home')
 await api.page.keyboard.press('Tab');assert.ok(await api.page.evaluate(()=>document.activeElement!==document.body))
 await pageSize(1280,620);await click('Chế độ tối');await shot('dark')
 await pageSize(360,740);await shot('phone')
 await visit('/library','.courseIndex')
 assert.equal(await f('.courseIndex li').count(),20)
 await checkWidth()
 await click('Chế độ sáng');await pageSize(1280,830)
 const search=Date.now()
 await f('input[aria-label="Tìm trong mọi bài"]').fill(four.units[0].kana)
 await ready('.shelfEntry .pick')
 times.search=Date.now()-search
 await f('input[aria-label="Tìm trong mọi bài"]').fill('')
 await shot('library')
 await visit('/review','.srsHero strong')
 assert.equal(Number(await f('.srsHero strong').first().textContent()),count)
 assert.equal(count,1)
 const saved=await snap()
 assert.equal(saved.heads.length,4)
 assert.ok(saved.cardStates.some(x=>x.paused))
 assert.equal(saved.reading.find(x=>x.id===one.book.id).journey.index,1)
 assert.equal(saved.reading.filter(x=>x.drafts?.some(d=>d.applied&&d.text)).length,2)
 const t=Date.now(),text=await exportFile()
 times.bytes=Buffer.byteLength(text);times.export=Date.now()-t
 await use()
 const r=Date.now();await restore(text);times.restore=Date.now()-r
 await sameStores(saved)
 await evidence(api.page,'sample.json',text)
 await shot('restored')
 const change=Date.now()
 await (await library(four)).getByText('Mở đầu bài').first().click();await ready('.scriptLine')
 times.switch=Date.now()-change
 await f('[data-activity]').last().click();await ready('.routePlan')
 assert.ok((await api.page.getByLabel('Nháp vận dụng').inputValue()).endsWith(four.book.id))
 await idle()
 await visit('/review','.srsHero')
 await click('Bắt đầu ôn');await click('Hiện đáp án')
 const g=Date.now()
 await click('Nhớ');await ready('.srsResult');times.grade=Date.now()-g
 const rated=await snap()
 assert.ok(rated.reviewEvents.length===saved.reviewEvents.length+1)
 assert.equal(await home(),0)
 const due=Date.parse(rated.cardStates.find(c=>!c.paused&&c.id.startsWith(four.book.id+'/')).card.dueAt)
 const again=await exportFile()
 await use();await restore(again);await sameStores(rated)
 await setClock(due-1)
 const earlier=await home()
 await setClock(due)
 assert.equal(await home(),earlier+1)
 await use();await restore(text)
 await visit('/review','.srsHero')
 await click('Bắt đầu ôn');await click('Hiện đáp án');await click('Nhớ');await ready('.srsResult')
 const repeat=await snap()
 assert.ok(canonical(repeat.cardStates.map(c=>c.card))===canonical(rated.cardStates.map(c=>c.card)))
 await api.page.reload();await ready('.srsResult');await click('Hoàn tác lần chấm gần nhất');await idle()
 assert.equal(await home(),1)
 console.log('PASS 12 stores twice, profile 3, grade, deterministic due, millisecond, undo and home counts',JSON.stringify(times))
 const dir=await mkdtemp(join(tmpdir(),'jpd-test-'))
 let ctx
 try{
   await mkdir(join(dir,'Default'))
   await writeFile(join(dir,'Default','Preferences'),JSON.stringify({partition:{default_zoom_level:{x:Math.log(1.25)/Math.log(1.2)}}}))
   ctx=await chromium.launchPersistentContext(dir,{channel:'chrome',headless:true,viewport:null,serviceWorkers:'block',args:['--disable-background-networking','--disable-sync','--window-size=1440,900']})
   await ctx.route('**/*',r=>r.request().url().startsWith(root)?r.continue():r.abort())
   const z=await ctx.newPage()
   await z.goto(root+'#/review/backup');await z.locator('.srsFile input').setInputFiles(file(text))
   await z.getByText('Phục hồi vào hồ sơ trống').click();await z.locator('.srsHero').waitFor()
   for(const path of ['/','/library','/again']){
    await z.goto(root+'#'+path);await z.locator(path==='/'?'.dayPlan':path==='/library'?'.bookHero':'main h1').first().waitFor()
    assert.ok(await z.evaluate(()=>devicePixelRatio===1.25&&document.documentElement.scrollWidth<=innerWidth+1))
   }
   for(const b of books){
    await z.goto(root+'#'+url(b.places.get(b.units.find(x=>x.kind==='grammar').id)[0]))
    await z.locator('.bilingual rt').first().waitFor()
    assert.ok(await z.evaluate(()=>devicePixelRatio===1.25&&document.documentElement.scrollWidth<=innerWidth+1))
   }
   console.log('PASS Chrome zoom 125% library, daily, errors and four decks')
 }finally{await ctx?.close();await rm(dir,{recursive:true,force:true,maxRetries:5})}

}
