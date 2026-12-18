import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {readFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises'
import {example} from './packFixture.mjs'
import {enabled,evidence} from './evidence.mjs'
import {url} from '../app/src/model.ts'
import {rebuild} from '../app/src/history.ts'
import {canonical,studyModel} from '../app/src/pack.ts'

export async function batch(api){
 const {privateTest,use,visit,f,click,ready,link,idle,snap,checkWidth,exportFile,restore,sameStores,file,modes}=api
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
 const learn=async q=>{
   await visit(url(q.origins[0]),'.gloss');await link('Tự nhớ mục này');await f('[data-start-practice]').click()
   if(await f('.configuration .callout').count())await f('[data-start-practice]').click()
   await ready('.response input')
 }
 const correct=async q=>{
   await f('.response input').fill(q.answers[0]);await click('Kiểm tra');await click('Xem kết quả');await ready('.reportPage')
 }
 const srs=s=>canonical([s.cardStates,s.reviewSessions,s.reviewEvents,s.reviewSettings])

 const measure=async(label,task)=>{
   const start=performance.now(),result=await task()
   console.log(label,Math.round(performance.now()-start),'ms')
   return result
 }
 const show=async(files)=>{
   await visit('/import','.batch')
   await f('.batch input').setInputFiles(files)
   await ready('.batchRow')
   await idle()
   assert.equal(await f('.batchRow').count(),files.length)
 }
 const commit=async n=>{
   await click('Xác nhận nhập '+n+' bài')
   await ready('.batch a.primary')
   const heading=await f('.batch h2').textContent()
   assert.ok(heading.startsWith('Đã lưu '+n+' bài'))
   assert.equal(await f('.batch [role=alert]').count(),0)
   assert.ok(!/Chưa thể|Chưa lưu|Không thể/.test(heading))
   await idle()
 }
 const reload=async()=>{await api.page.reload();await ready('.batch')}
 const incoming=async s=>{
   assert.equal(await f('.batch button.primary').isDisabled(),true)
   await click('Hủy');await idle()
   assert.equal(await f('.batch input').evaluate(x=>document.activeElement===x),true)
   await sameStores(s)
 }
 if(!privateTest||process.argv.includes('--synthetic')){
   const stub=(i,v=1)=>({...example(v,'test-'+i),lesson:'lesson-'+i,title:'Vườn '+i})
   const seeds=Array.from({length:20},(_,i)=>stub(i+1))
   await use()
   await visit('/import','.batch')
   const fresh=await snap()
   assert.equal(Object.keys(fresh).length,12)
   await f('.batch input').setInputFiles([...seeds,seeds[0]].map(file))
   await ready('.batch [role=alert]');await sameStores(fresh)
   await show([file(seeds[0]),file(stub(1,2))])
   assert.equal(await f('.batchRow [role=alert]').count(),2)
   await incoming(fresh)
   await show([{...file('bad'),name:'long-name-'.repeat(16)+'.json'},file({stores:{}}),{...file(''),buffer:Buffer.alloc(12*1024*1024+1)}])
   assert.equal(await f('.batchRow [role=alert]').count(),3)
   await pageSize(360,740);await shot('invalid');await incoming(fresh)
   await show(seeds.slice(0,3).map(file))
   await api.page.evaluate(()=>{
     const add=IDBObjectStore.prototype.add
     let count=0
     IDBObjectStore.prototype.add=function(...args){
       const request=add.apply(this,args)
       if(this.name==='books'&&++count===2)this.transaction.abort()
       return request
     }
   })
   await click('Xác nhận nhập 3 bài');await ready('.batch [role=alert]')
   await reload();await sameStores(fresh)
   await show(seeds.slice(0,3).map(file))
   await api.page.evaluate(()=>{
     const add=IDBObjectStore.prototype.add
     let count=0
     IDBObjectStore.prototype.add=function(...args){
       if(this.name==='books'&&++count===2)throw new DOMException('Full','QuotaExceededError')
       return add.apply(this,args)
     }
   })
   await click('Xác nhận nhập 3 bài');await ready('.batch [role=alert]')
   await reload();await sameStores(fresh)
   const other=await api.page.context().newPage()
   await other.goto(api.page.url())
   await other.locator('.batch input').setInputFiles([file(stub(5))])
   await other.locator('.batchRow').waitFor()
   await show([file(stub(1)),file(stub(2))]);await commit(2)
   const two=await snap()
   await other.locator('.batch button.primary').click()
   await other.locator('.batch [role=alert]').waitFor({timeout:8000})
   await other.close();await reload();await sameStores(two)
   await show([file({...seeds[0],title:'Sửa'}),file(seeds[1])]);await incoming(two)
   await show([file(stub(1,2)),file(seeds[1]),file(seeds[2]),file('bad')])
   assert.deepEqual((await f('.batchRow strong').allTextContents()).sort(),['Cập nhật','Đã có','Thêm mới','Không hợp lệ'].sort())
   await sameStores(two)
   await f('.batchRow').filter({hasText:'Không hợp lệ'}).locator('button').click()
   await ready('.batch button.primary:enabled')
   await f('.batch button.primary').evaluate(el=>{el.click();el.click()})
   await ready('.batch a.primary');await reload()
   const three=await snap()
   assert.equal(three.heads.length,3);assert.equal(three.books.length,4)
   await show([file(stub(1))]);await incoming(three)
   await use()
   await api.open(file(stub(1)))
   await f('.scriptLine a').click();await click('Ghi chú và chỉnh sửa')
   await api.page.getByRole('textbox',{name:'Diễn giải',exact:true}).fill('Hoa trong luống.')
   await click('Lưu chỉnh sửa');await ready('.privateEdit .textlink')
   const edited=await snap()
   await show([file(stub(1,2)),file(stub(2))])
   assert.equal(await f('.batch button.primary').isDisabled(),true)
   await click('Giữ của tôi')
   await sameStores(edited)
   await commit(2)
   const resolved=await snap()
   assert.equal(model(resolved,'test-1').units[0].detail,'Hoa trong luống.')
   await use()
   await measure('20 preview',()=>show(seeds.toReversed().map(file)))
   await measure('20 save',()=>commit(20))
   await visit('/library','.shelfEntry')
   assert.deepEqual(await f('.shelfEntry h2').allTextContents(),seeds.map(x=>x.title))
   const all=await snap()
   assert.equal(all.cardStates.length,0)
   const backup=await exportFile()
   await use();await restore(backup);await sameStores(all)
   console.log('PASS 20 mixed, duplicates, limits, cancellation, stale tab, abort, order and backup')
   if(!privateTest)return
 }
 const packs=await Promise.all(Array.from({length:10},async(_,i)=>{
   const num=String(i+1).padStart(2,'0')
   const path='local/bo-hoc-08/'+num+'.json'
   const raw=await readFile(path,'utf8')
   assert.ok(raw===await readFile(process.env['JPD_PACK_'+num+(i<2?'_07':'')],'utf8'))
   const p=JSON.parse(raw)
   assert.equal(p.deckId,'jp-l'+num)
   return {p,path}
 }))
 const all=packs.map(x=>x.path).toReversed()
 if(!process.argv.includes('--journey')){
   await use()
   const before=await snapAfterOpen()
   await measure('10 preview',()=>show(all))
   await sameStores(before)
   await shot('ten')
   await measure('save 10',()=>commit(10));await link('Bắt đầu Bài 1');await ready('.scriptLine')
   assert.ok(api.page.url().includes(packs[0].p.deckId))
   const free=await snap()
   assert.equal(free.heads.length,10);assert.equal(free.cardStates.length,0)
   for(const {p} of packs){
     const m=model(free,p.deckId)
     const q=m.bank.find(q=>q.group==='word'&&q.skill==='reading')
     await learn(q);await correct(q);await modes(p.deckId)
     assert.ok(srs(await snap())===srs(free))
   }
   const completed=await snap()
   const exported=await exportFile()
   await use();await restore(exported);await sameStores(completed)
   console.log('PASS 50/50 plus restore',api.root)
   for(const {p} of [packs[4],packs[9]]){
     const q=model(completed,p.deckId).bank.find(q=>q.group==='word'&&q.skill==='reading')
     await visit(url(q.origins[0]),'.gloss');await enroll()
   }
   const added=await snap()
   assert.equal(added.cardStates.length,2)
   await visit('/review','.srsHero')
   await click('Bắt đầu ôn')
   for(const grade of ['Nhớ','Quên']){
     await click('Hiện đáp án');await ready('.srsRatings');await click(grade)
   }
   await ready('.srsResult')
   const rated=await snap()
   assert.equal(rated.reviewEvents.length,added.reviewEvents.length+2)
   await api.page.reload();await ready('.srsResult')
   await click('Hoàn tác lần chấm gần nhất');await idle()
   assert.equal((await snap()).reviewEvents.length,rated.reviewEvents.length+1)
   console.log('PASS two explicitly enrolled readings, grade, forget, undo')
   if(process.argv.includes('--matrix'))return
 }
 async function snapAfterOpen(){await visit('/import','.batch');return snap()}
 const seed=await readFile('local/evidence-07-final/sample.json','utf8')
 const old=JSON.parse(seed).stores
 const root=api.root
 const count=async n=>{
   await measure(n+' library',async()=>{
     await visit('/library','.shelfEntry')
     await api.page.reload();await ready('.shelfEntry')
     assert.deepEqual(await f('.shelfEntry h2').allTextContents(),packs.slice(0,n).map(x=>x.p.title))
   })
   await measure(n+' search',async()=>{
     const u=packs[0].p.items.find(x=>x.kind==='word'&&x.kana&&/\p{Script=Han}/u.test(x.ja))
     await api.page.getByLabel('Bài',{exact:true}).selectOption(packs[0].p.deckId)
     const search=api.page.getByLabel('Tìm trong mọi bài')
     for(const lookup of [u.ja,u.kana,u.vi]){
       await search.fill(lookup);await ready('.shelfEntry .pick')
       assert.equal(await f('.shelfEntry').count(),1)
       assert.ok((await f('.shelfEntry .pick').allTextContents()).some(t=>t.includes(u.ja)))
     }
   })
   await visit('/library','.shelfEntry')
   await api.page.getByLabel('Bài',{exact:true}).selectOption('')
   await measure(n+' switch',async()=>{
     await f('.shelfEntry').nth(n-1).getByText('Mở đầu bài').click()
     await ready('.scriptLine')
   })
 }
 await use()
 await measure('restore 4',()=>restore(seed))
 const four=await snap()
 assert.ok(canonical(four)===canonical(old))
 await count(4)
 await measure('export 4',exportFile)
 await use();await restore(seed)
 await show([all[0],'local/evidence-07-final/sample.json'])
 await incoming(four)
 await measure('preview 6',()=>show(all.slice(0,6)))
 await sameStores(four)
 await pageSize(360,780)
 await f('.batch h2').evaluate(e=>e.scrollIntoView({block:'start'}))
 await shot('preview-six')
 await api.page.keyboard.press('Tab')
 assert.ok(await api.page.evaluate(()=>document.activeElement?.closest('.batch')!==null))
 await measure('save 6',()=>commit(6))
 const combined=await snap()
 assert.equal(combined.heads.length,10)
 for(const [key,rows] of Object.entries(four)){
   if(key==='books'||key==='heads'){
     assert.equal(combined[key].length,rows.length+6)
     for(const row of rows)assert.ok(combined[key].some(x=>canonical(x)===canonical(row)))
   }else assert.ok(canonical(combined[key])===canonical(rows),key)
 }
 await link('Học tiếp');await ready('.gloss')
 assert.match(await f('.journey').textContent(),/Mục 2\/5/)
 await checkWidth();await shot('resume')
 await pageSize(1280,850)
 const resume=await snap()
 await measure('preview again 10',()=>show(all))
 assert.equal(await f('.batchRow strong').filter({hasText:'Đã có'}).count(),10)
 await incoming(resume)
 await count(10)
 await visit('/library','.shelfEntry')
 await shot('library')
 let reached=0
 for(const [i,{p}] of packs.entries()){
   await visit('/library','.shelfEntry')
   await f('.shelfEntry').nth(i).getByText('Mở đầu bài').click()
   await ready('.scriptLine')
   assert.equal(await f('[data-activity]').count(),p.activities.length)
   for(const name of ['Furigana','Nghĩa Việt']){
     const button=api.page.getByRole('switch',{name,exact:true}).first()
     const current=await button.getAttribute('aria-checked')
     await button.click();assert.notEqual(await button.getAttribute('aria-checked'),current)
     await button.click()
   }
   for(const [j,a] of p.activities.entries()){
     await f('[data-activity]').nth(j).click();await ready('[data-sentence="'+a.lines[0].id+'"]')
     await f('.scriptLine a').first().click();await ready('.gloss')
     await link('← Về câu trong bài');await ready('.scriptLine')
     assert.ok(api.page.url().includes(a.id))
     reached++
   }
   if(i>=4){
     await pageSize(i===6?360:i===8?768:1280,820)
     const draft=api.page.getByLabel('Nháp vận dụng')
     const solution=p.activities.at(-1).application.answer
     const input=solution+' · '+(i+1)
     await f('fieldset .pick').first().click()
     await draft.fill(input)
     await api.page.getByText('Đối chiếu bài làm',{exact:true}).click()
     await idle()
     assert.ok((await f('main').textContent()).includes(solution))
     await draft.evaluate(e=>e.scrollIntoView({block:'center'}));await checkWidth()
     await shot('application-'+(i+1))
     await api.page.reload();await ready('.scriptLine')
     assert.ok(await draft.inputValue()===input)
     await pageSize(1280,820)
   }
 }
 console.log('PASS',reached,'activities, six applications')
 await click('Chế độ tối')
 await pageSize(360,760);await shot('dark')
 await api.page.reload();await ready('.scriptLine')
 // Wait for the reader's 250 ms scroll bookmark, then compare the same snapshot at all three stages.
 await api.page.waitForTimeout(500)
 await visit('/review/backup','.srsFile')
 const saved=await snap()
 assert.ok(srs(combined)===srs(saved))
 assert.equal(saved.reading.filter(x=>x.drafts?.some(y=>y.applied&&y.text)).length>=6,true)
 const text=await measure('export 10',exportFile)
 const onDisk=JSON.parse(text).stores
 const compareReading=(a,b)=>a.reading.forEach((r,i)=>{
   const next=b.reading[i]
   for(const k of new Set([...Object.keys(r),...Object.keys(next)]))if(canonical(r[k])!==canonical(next[k]))console.log('reading changed',i,k)
 })
 compareReading(saved,onDisk)
 assert.ok(canonical(saved)===canonical(onDisk),'before export')
 console.log('sample bytes',Buffer.byteLength(text),Object.entries(saved).map(([k,v])=>k+' '+v.length).join(', '))
 if(enabled)await evidence(api.page,'sample.json',text)
 await use();await visit('/review/backup','.srsFile')
 const empty=await snap()
 await f('.srsFile input').setInputFiles(file(text));await click('Hủy');await sameStores(empty)
 await f('.srsFile input').setInputFiles(file('{bad'));await f('.reviewPrefs [role=status]').filter({hasText:'không hợp lệ'}).waitFor()
 await sameStores(empty)
 assert.equal(await api.page.getByText('Phục hồi vào hồ sơ trống',{exact:true}).count(),0)
 await measure('restore 10',()=>restore(text))
 const restored=await snap()
 compareReading(saved,restored)
 for(const k of Object.keys(saved)){
   if(JSON.stringify(restored[k])!==JSON.stringify(saved[k]))console.log(k,'object key order check',canonical(restored[k])===canonical(saved[k]))
   assert.ok(canonical(restored[k])===canonical(saved[k]),k)
 }
 const second=JSON.parse(await exportFile())
 assert.ok(canonical(second.stores)===canonical(JSON.parse(text).stores))
 assert.deepEqual(second.display,JSON.parse(text).display)
 console.log('PASS 07 plus six and reload, cancelled, invalid, 08 to third profile, all stores')
 const books=packs.map(({p})=>model(saved,p.deckId))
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
   console.log('PASS Chrome zoom 125% library, daily, errors and ten decks')
 }finally{await ctx?.close();await rm(dir,{recursive:true,force:true,maxRetries:5})}


}
