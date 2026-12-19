import {enabled,evidence} from './evidence.mjs'
import {example} from './packFixture.mjs'
import {rebuild} from '../app/src/history.ts'
import {studyModel,canonical} from '../app/src/pack.ts'
import {url} from '../app/src/model.ts'
import {mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises'
import {chromium} from 'playwright'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
function fixture(){
  const x=example(),a=x.activities[0]
  for(let i=1;i<=4;i++){
    const item=x.items[i]
    item.activity='activity-'+i
    item.group=i
    item.refs[0].group=i
    x.activities.unshift({...a,id:item.activity,title:'Lượt '+i,lines:[{id:'line-'+i,ja:item.ja,vi:item.vi,parts:[{item:item.id,anchor:'tag-'+i,text:item.ja,kana:item.kana}]}],questions:[{...a.questions[0],id:'story-'+i}]})
    const char={...item,id:'char-'+i,sense:'char-sense-'+i,kind:'kanji',targets:[],reason:'Tra cứu',refs:[{...item.refs[0],id:'char-ref-'+i}]}
    x.items.push(char)
  }
  x.items[1].activities=[x.items[1].activity,x.activities[0].id]
  return x
}
export async function lessons(api){
 const {privateTest,clean,root,use,open,visit,f,click,ready,link,choose,idle,snap,checkWidth,exportFile,restore,sameStores,file,readAndRate,modes,input}=api
 if(!clean&&!privateTest)throw Error('Chọn --private hoặc --clean')
 await use()
 await open(file(fixture()))
 const saved=await snap()
 assert.equal(saved.books[0].pack.activities.length,5)
 assert.equal(await f('[data-activity]').count(),0)
 assert.equal(await f('.vTabs a').count(),3)
 await visit('/practice/'+saved.heads[0].id,'.configuration')
 assert.equal(await f('select[aria-label="Hoạt động"]').count(),0)
 const garden=studyModel(rebuild(saved.books,true)[0])
 assert.equal(garden.bank.some(q=>q.skill==='story'),false)
 assert.ok(garden.units.filter(x=>x.kind==='kanji').length>=4)
 assert.equal(new Set(garden.units.filter(x=>x.kind==='kanji').map(x=>x.group)).size,4)
 assert.ok(await f('[data-start-practice]').isEnabled())
 console.log('PASS preserved five activities, three tabs, four character groups, story excluded')
 if(clean)return
 const {JPD_PACK_UPDATE:next,JPD_CATALOG_02:catalog,JPD_PACK_02:second}=process.env
 if(!next||!catalog||!second)throw Error('Thiếu biến cho bài cập nhật, danh mục hoặc gói thứ hai')
 const shot=async name=>{
   if(!enabled)return
   await api.page.evaluate(()=>document.fonts.ready)
   await evidence(api.page,name+'.png',await api.page.screenshot({animations:'disabled'}))
 }
 const model=async index=>{
   const data=await snap()
   const h=data.heads[index]
   return studyModel(rebuild(data.books,true).find(b=>b.stamp===h.stamp))
 }
 const go=async v=>{await visit(url(v),'.gloss');await idle()}
 await use();await open(input)
 const firstEdition=await model(0)
 const oldFamilies=new Map()
 for(const q of firstEdition.bank.filter(q=>q.skill==='reading')){
   const key=canonical([q.prompt,q.answers])
   if(!oldFamilies.has(key))oldFamilies.set(key,[])
   oldFamilies.get(key).push(q)
 }
 const families=[...oldFamilies.values()].filter(x=>x.length>1)
 assert.equal(families.length,5)
 const trio=families.find(x=>x.length===3)
 for(const q of trio.slice(0,2)){
    await go(q.origins[0])
    await f('.verify summary').click();await f('.verify .secondary').first().click()
    await f('.verify .secondary').waitFor({state:'detached'})
    await click('Chọn kỹ năng')
    await f('.enrollList label').filter({hasText:'Cách đọc cả từ'}).locator('input').check()
    await click('Lưu lựa chọn (1)');await ready('.enrollDone');await click('Đóng')
 }
 await visit('/review','.srsHero');await click('Bắt đầu ôn')
 for(const rate of ['Nhớ','Quên']){await click('Hiện đáp án');await click(rate)}
 await ready('.srsResult')
 const prior=await snap()
 await choose(next);await click('Xác nhận cập nhật');await ready('.gloss')
 const update=await model(0)
 for(const family of families){
   const nextQs=family.map(q=>update.bank.find(x=>x.id===q.id))
   assert.ok(nextQs.every(q=>q.equivalent===nextQs[0].id))
 }
 await visit('/review/cards','.manageList')
 const duplicates=f('main .sheet button[aria-pressed]')
 assert.equal(await duplicates.count(),2)
 await duplicates.nth(1).click();await idle()
 assert.ok(await duplicates.nth(1).getAttribute('aria-pressed')==='true')
 await shot('duplicates')
 await go(trio[2].origins[0]);await click('Chọn kỹ năng')
 const option=f('.enrollList label').filter({hasText:'Cách đọc cả từ'})
 assert.ok((await option.textContent()).includes('Đã có'))
 await click('Đóng')
 const resolved=await snap()
 for(const k of ['reviewEvents','cardStates'])assert.ok(canonical(prior[k])===canonical(resolved[k]))
 const aliasCopy=await exportFile();await use();await restore(aliasCopy);await sameStores(resolved)
 console.log('PASS five audited families, existing independent schedules, resolve and restore')
 await readAndRate(input,true)
 const old=await model(0)
 await visit('/review/cards','.manageList')
 await f('.managed summary').first().click();await click('Tạm dừng');await idle()
 const place=old.bank.find(q=>q.skill==='reading'&&q.origins.length>1&&q.group==='word'&&old.units.find(x=>x.id===q.itemId).links.length>=2).origins[0]
 await go(place)
 await link('Luyện mục này');await f('[data-start-practice]').click()
 await f('.response input').fill('ああ');await click('Kiểm tra');await click('Xem kết quả')
 await ready('.reportPage')
 await go(place)
 await link('Luyện mục này');await f('[data-start-practice]').click()
 await f('.response input').fill('あ');await idle();await link('Tạm dừng')
 const previous=await snap()
 assert.ok(previous.cardStates.some(x=>x.paused))
 await choose(next);await ready('.book .sheet');await click('Hủy');await sameStores(previous)
 await choose(next);await click('Xác nhận cập nhật');await ready('.gloss')
 const after=await snap()
 for(const k of ['cardStates','reviewEvents','runs','stars','mistakes'])assert.ok(canonical(after[k])===canonical(previous[k]))
 const first=await model(0)
 assert.ok(first.book.edits.some(e=>e.field==='note'))
 await visit('/errors/'+first.book.id,'.page')
 await click('Luyện tất cả mục yếu (1)')
 await ready('.response input')
 const q=(await snap()).runs.find(r=>r.stage==='ask'&&r.filter.scope==='errors').questions[0]
 await f('.response input').fill(q.answers[0]);await click('Kiểm tra');await click('Xem kết quả')
 await ready('.reportPage')
 assert.ok((await snap()).mistakes.every(x=>x.fixed))
 await shot('corrected')
 await visit('/library','.bookHero');await link('Học mới')
 await click('Học 5 mục tiếp theo');await click('Học mục đầu tiên');await ready('.gloss')
 await click('Mục tiếp theo');await idle()
 const v=(await snap()).reading[0]
 assert.equal(v.journey.index,1);assert.equal(v.journey.ids.length,5)
 await api.page.reload();await ready('.gloss')
 assert.ok(await f('.bilingual rt').count())
 const toggle=async name=>f('main button[role=switch]').nth(name).click()
 await toggle(0);assert.equal(await f('.bilingual rt').count(),0)
 await toggle(1);assert.equal(await f('.bilingual p').count(),0)
 await toggle(0);await toggle(1)
 await checkWidth();await shot('reader')
 const t=Date.now()
 await open(second)
 const m=await model(1),last=m.book.pack.activities.at(-1)
 console.log('open second + model ms',Date.now()-t)
 const n=await f('[data-activity]').count()
 assert.equal(n,5)
 await f('[data-activity]').last().click()
 await ready('.scriptLine')
 await click('Đã luyện nói');await idle();await shot('fifth')
 const fifth=api.page.url()
 await f('.scriptLine a').nth(1).click()
 await ready('.gloss')
 await link('← Về câu trong bài')
 assert.ok(api.page.url().includes(last.id))
 await link('Luyện hoạt động · '+last.title);await ready('.configuration')
 assert.equal(await f('select[aria-label="Hoạt động"]').inputValue(),last.id)
 await f('[data-start-practice]').click();await ready('.questionCard')
 const run=(await snap()).runs.find(r=>r.stage==='ask'&&r.questions[0].deckId===m.book.id)
 assert.ok(run.questions.every(q=>q.activity===last.id||m.units.find(x=>x.id===q.itemId)?.activities?.includes(last.id)))
 await api.page.goto(fifth);await ready('.scriptLine')
 await api.page.setViewportSize({width:1280,height:850});await checkWidth()
 await api.page.setViewportSize({width:360,height:820});await click('Chế độ tối');await checkWidth();await shot('mobile')
 await click('Chế độ sáng');await api.page.setViewportSize({width:1440,height:950})
 const lookup=m.units.find(x=>x.kind==='word'&&x.links.some(id=>m.units.some(y=>y.id===id&&y.kind==='read')))
 const read=lookup.links.find(id=>m.units.some(y=>y.id===id&&y.kind==='read'))
 await go(m.places.get(lookup.id)[0])
 await f('[data-related="'+read+'"]').click();await ready('[data-item="'+read+'"]')
 await link('← Về câu trong bài');await ready('.scriptLine')
 await link('Từ vựng')
 const search=f('input[aria-label="Tìm mục"]')
 await search.fill(lookup.kana)
 await f('[data-unit="'+lookup.id+'"]').click()
 await ready('.gloss')
 await api.page.reload();await ready('.gloss')
 await click('Về danh sách đã lọc')
 assert.ok(await search.inputValue()===lookup.kana)
 await click('Tùy chỉnh')
 await f('select[aria-label="Trạng thái"]').selectOption({label:'Chưa trả lời'})
 assert.equal(await f('[data-unit="'+lookup.id+'"]').count(),1)
 await visit('/library','.bookHero')
 await f('.bookHero').filter({hasText:first.book.pack.title}).getByText('Tiếp tục học').first().click()
 await ready('.gloss');assert.ok(api.page.url().endsWith(url(v.place)))
 await idle()
 const checkpoint=(await snap()).reading.find(x=>x.id===first.book.id)
 const original=previous.runs.find(r=>r.stage==='done'&&r.questions[0].itemId===place.item&&Object.values(r.first).some(a=>a.verdict==='wrong'))
 await visit('/results/'+original.id,'.summaryBox')
 await f('.reviewItem summary').first().click()
 await link('Về mục gốc')
 await ready('.gloss');await f('[data-related]').first().click()
 await api.page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight))
 await api.page.waitForTimeout(390);await api.page.reload();await ready('.gloss')
 await link('Quay lại lời giải');await ready('.reviewItem[open]')
 assert.ok(canonical((await snap()).reading.find(x=>x.id===first.book.id))===canonical(checkpoint))
 const keep=await snap()
 await visit('/data','.picker')
 await f('.picker input').setInputFiles(catalog)
 await click('Đóng danh mục');await api.page.reload();await ready('.picker')
 await sameStores(keep)
 await visit('/library','.bookHero');await shot('library')
 await idle()
 const start=Date.now(),text=await exportFile(),mid=Date.now()
 await evidence(api.page,'sample.json',text)
 await shot('backup')
 await use();await restore(text);await sameStores(keep)
 console.log('PASS two packs, old draft, paused, wrong then right, resume, ruby and manifest, bytes/export/restore ms',Buffer.byteLength(text),mid-start,Date.now()-mid)
 await shot('restored')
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
   for(const b of [first,m]){
    await z.goto(root+'#'+url(b.places.get(b.units.find(x=>x.kind==='grammar').id)[0]))
    await z.locator('.bilingual rt').first().waitFor()
    assert.ok(await z.evaluate(()=>devicePixelRatio===1.25&&document.documentElement.scrollWidth<=innerWidth+1))
   }
   console.log('PASS Chrome zoom 125% both decks')
 }finally{await ctx?.close();await rm(dir,{recursive:true,force:true,maxRetries:5})}
 for(const source of [next,second]){
   await use();await open(source)
   const item=(await model(0)).bank.find(q=>q.group==='word'&&q.skill==='reading')
   await go(item.origins[0]);await link('Luyện mục này');await f('[data-start-practice]').click()
   await f('.response input').fill(item.answers[0]);await click('Kiểm tra');await click('Xem kết quả')
   await ready('.reportPage')
   await modes()
 }
}
