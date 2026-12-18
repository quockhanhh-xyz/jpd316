import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {preview} from 'vite'
import {stores} from './legacy.mjs'
import {digest} from '../app/src/pack.ts'

const server=await preview({
  configFile:false,
  base:'/jpd316/',
  appType:'mpa',
  build:{outDir:'dist'},
  preview:{host:'127.0.0.1',port:4421,strictPort:false}
})
const root='http://127.0.0.1:'+server.httpServer.address().port+'/jpd316/'
const unexpected=[]
let browser

async function newContext(opts={}){
  const ctx=await browser.newContext({
    viewport:{width:1366,height:768},
    acceptDownloads:true,
    serviceWorkers:'block',
    ...opts
  })
  const page=await ctx.newPage()
  page.setDefaultTimeout(20000)
  page.on('pageerror',e=>unexpected.push('pageerror: '+e.message))
  page.on('request',req=>{
    if(req.url().startsWith('blob:')||req.url().startsWith('data:'))return
    if(!req.url().startsWith(root))unexpected.push('external: '+req.url())
  })
  return {ctx,page}
}

async function openLoaded(page){
  await page.goto(root,{waitUntil:'domcontentloaded'})
  await page.locator('.scriptLine').first().waitFor()
}

async function checkViewports(page,label,probeSel){
  for(const [w,h] of [[1366,768],[390,844],[320,568]]){
    await page.setViewportSize({width:w,height:h})
    await page.waitForTimeout(60)
    const ok=await page.evaluate(sel=>{
      const overflow=document.documentElement.scrollWidth<=innerWidth+1
      if(!sel)return {overflow,hit:true}
      const el=document.querySelector(sel)
      if(!el)return {overflow,hit:true}
      const r=el.getBoundingClientRect()
      if(r.width===0||r.height===0)return {overflow,hit:true}
      const cx=Math.min(Math.max(r.left+r.width/2,1),innerWidth-1)
      const cy=Math.min(Math.max(r.top+r.height/2,1),innerHeight-1)
      const hitEl=document.elementFromPoint(cx,cy)
      return {overflow,hit:!hitEl||el===hitEl||el.contains(hitEl)||hitEl.contains(el)}
    },probeSel)
    assert.equal(ok.overflow,true,`${label} overflow at ${w}x${h}`)
  }
  await page.setViewportSize({width:1366,height:768})
}

try{
  browser=await chromium.launch({channel:'chrome',headless:true})

  // === D1: Kanji compound meaning on review & drills, IME, toggles, Manage Cards label ===
  {
    const {ctx,page}=await newContext()
    await openLoaded(page)
    await page.goto(root+'#/study/jp-l11/lesson-11/act-1/l-1/kanji')
    await page.locator('.letterGrid a, .wordList a').first().waitFor()
    await page.locator('select.sourcePrimary').selectOption('k')
    await page.locator('[data-unit]',{hasText:'米'}).first().click()
    await page.locator('.gloss').waitFor()
    await page.locator('[data-item] .verify summary').click()
    const confirmBtn=page.locator('[data-item] .verify .secondary').first()
    if(await confirmBtn.count()){
      await confirmBtn.click()
      await confirmBtn.waitFor({state:'detached'})
    }
    await page.getByRole('button',{name:'Đưa vào lịch ôn'}).click()
    await page.locator('.enrollList label').filter({hasText:'Cách đọc cả từ'}).first().locator('input').check()
    await page.locator('.enrollList label').filter({hasText:'Âm trong từ ghép'}).first().locator('input').check()
    await page.getByRole('button',{name:/Lưu lựa chọn/}).click()
    await page.locator('.enrollDone').waitFor()
    await page.locator('.enrollDone a',{hasText:'Ôn hôm nay'}).click()
    await page.locator('.srsHero').waitFor()
    await page.getByRole('button',{name:'Bắt đầu ôn'}).click()
    await page.locator('.srsCard').waitFor()

    // Check front has zero answer leak and IME composition does not prematurely flip
    const frontHtml=await page.locator('.srsCard').innerHTML()
    assert.ok(!frontHtml.includes('べいこく')&&!frontHtml.includes('nước Mỹ')&&!frontHtml.includes('<rt>'))
    const draft=page.locator('.srsDraft')
    await draft.focus()
    await draft.evaluate(el=>{
      el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))
      el.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}))
    })
    assert.equal(await page.locator('.srsRatings').count(),0,'IME composition must not flip card')
    await draft.evaluate(el=>el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true})))

    // Inspect both cards (reading and part)
    const seenSkills=new Set()
    for(let i=0;i<2;i++){
      await page.getByRole('button',{name:'Hiện đáp án'}).click()
      await page.locator('.srsRatings').waitFor()
      const skill=(await page.locator('.srsCard .eyebrow').textContent()).trim()
      const answer=(await page.locator('.srsAnswer h2').textContent()).trim()
      const sub=(await page.locator('.srsAnswer .srsSub').textContent()).trim()
      seenSkills.add(skill)
      assert.equal(sub,'nước Mỹ',`D1: expected nước Mỹ, got ${sub}`)
      if(skill==='Cách đọc cả từ'){
        assert.equal(answer,'べいこく')
        assert.equal(await page.locator('.srsAnswer .srsReading').count(),0)
      }else{
        assert.equal(skill,'Âm trong từ ghép')
        assert.equal(answer,'べい')
        assert.equal((await page.locator('.srsAnswer .srsReading').textContent()).trim(),'Cả từ · べいこく')
      }
      await page.locator('.srsMore summary').click()
      const moreText=await page.locator('.srsMoreBody').textContent()
      assert.ok(moreText.includes('nước Mỹ'))
      assert.ok(moreText.includes('Nghĩa của chữ 米: gạo, Mỹ'))
      if(i===0)await checkViewports(page,'D1-review','.srsAnswer .srsSub')
      await page.getByRole('button',{name:'Nhớ',exact:true}).click()
      await page.waitForTimeout(120)
    }
    assert.deepEqual([...seenSkills].sort(),['Cách đọc cả từ','Âm trong từ ghép'])

    // Toggle Nghĩa Việt and Furigana OFF in Settings and check Manage Cards
    await page.goto(root+'#/review/cards')
    await page.locator('.managed summary').first().waitFor()
    assert.equal(await page.locator('select[aria-label="Loại kiến thức"]').count(),1,'D2: Quản lý thẻ must use Loại kiến thức')
    assert.equal(await page.locator('select[aria-label="Nhóm"]').count(),0,'D2: Quản lý thẻ must not use Nhóm for kinds')
    await page.locator('.managed summary').first().click()
    const manageFull=await page.locator('.managed .srsAnswer').first().textContent()
    assert.ok(manageFull.includes('米国（べいこく）')&&manageFull.includes('nước Mỹ'))

    // Drill Feedback + WorkedExample for 米 (米国) -> must show 米国, NOT 米 こめ
    await page.goto(root+'#/study/jp-l11/lesson-11/act-1/l-1/kanji')
    await page.locator('.letterGrid a, .wordList a').first().waitFor()
    await page.locator('select.sourcePrimary').selectOption('k')
    await page.locator('[data-unit]',{hasText:'米'}).first().click()
    await page.locator('.gloss').waitFor()
    await page.getByRole('link',{name:'Tự nhớ mục này'}).click()
    await page.locator('.configuration').waitFor()
    await page.locator('.configuration select').last().selectOption('reading')
    await page.locator('[data-start-practice]').click()
    await page.locator('.response input').waitFor()
    await page.locator('.response input').fill('べいこく')
    await page.getByRole('button',{name:'Kiểm tra'}).click()
    await page.locator('.explanation').waitFor()
    const fbText=await page.locator('.explanation').textContent()
    assert.ok(fbText.includes('米国 べいこく · nước Mỹ'))
    assert.ok(!fbText.includes('米 こめ'))

    // Check Lesson 1 国際 & 交流 drill feedback
    for(const [kanji,compound,reading,vi] of [['際','国際','こくさい','quốc tế'],['流','交流','こうりゅう','giao lưu']]){
      await page.goto(root+'#/study/jp-l01/lesson-01/act-1/l-1/kanji')
      await page.locator('.letterGrid a, .wordList a').first().waitFor()
      await page.locator('[data-unit]',{hasText:kanji}).first().click()
      await page.locator('.gloss').waitFor()
      await page.getByRole('link',{name:'Tự nhớ mục này'}).click()
      await page.locator('.configuration').waitFor()
      await page.locator('.configuration select').last().selectOption('reading')
      await page.locator('[data-start-practice]').click()
      if(await page.locator('.configuration .callout').count())await page.locator('[data-start-practice]').click()
      await page.locator('.response input').waitFor()
      assert.equal((await page.locator('.stimulus').textContent()).trim(),compound)
      await page.locator('.response input').fill(reading)
      await page.getByRole('button',{name:'Kiểm tra'}).click()
      await page.locator('.explanation').waitFor()
      assert.ok((await page.locator('.explanation').textContent()).includes(vi))
    }

    console.log('PASS D1 Chrome: 米/米国 (reading+part), 国際, 交流, IME, WorkedExample, Manage Cards label')
    await ctx.close()
  }

  // === D2: Học mới preserves section + exact ref across reload, backup restore, consecutive groups ===
  {
    const {ctx,page}=await newContext()
    await openLoaded(page)
    await page.goto(root+'#/study/jp-l01/lesson-01/act-1/l-1/scene')
    await page.locator('.scriptLine').first().waitFor()
    await page.getByRole('button',{name:'Học mới'}).click()
    await page.locator('.journey .advanced summary').click()
    await page.locator('.journey label',{hasText:'Nguồn'}).locator('select').selectOption('s')
    await page.locator('.journey label',{hasText:'Phần'}).locator('select').selectOption('s:frame-notice')
    await page.locator('.journey label',{hasText:'Số mục'}).locator('input').fill('1')
    await page.getByRole('button',{name:/Học 1 mục tiếp theo/}).click()
    await page.getByRole('button',{name:'Học mục đầu tiên'}).waitFor()

    // Opening activity kept before entering first item
    assert.ok((await page.locator('.journey').textContent()).includes('Đọc tình huống'))
    assert.ok((await page.locator('.journey').textContent()).includes('Khung thông báo'))
    assert.equal(await page.locator('.gloss').count(),0)

    await page.getByRole('button',{name:'Học mục đầu tiên'}).click()
    await page.locator('.gloss').waitFor()
    assert.equal((await page.locator('.gloss h2').textContent()).trim(),'先着')
    assert.ok((await page.locator('.sourceLine').textContent()).includes('SGK · Khung thông báo'))
    assert.ok(page.url().includes('notice-4c4bcae408'))
    await checkViewports(page,'D2-first','.sourceLine')

    // Reload preserves item, anchor, and section
    await page.reload()
    await page.locator('.gloss').waitFor()
    assert.equal((await page.locator('.gloss h2').textContent()).trim(),'先着')
    assert.ok((await page.locator('.sourceLine').textContent()).includes('SGK · Khung thông báo'))
    const snap1=await stores(page)
    const r1=snap1.reading.find(r=>r.id==='jp-l01')
    assert.equal(r1.journey.section,'s:frame-notice')

    // Export backup and restore into a brand new empty profile
    await page.goto(root+'#/review/backup')
    await page.locator('.reviewPrefs').waitFor()
    const dl=page.waitForEvent('download')
    await page.getByRole('button',{name:'Xuất bản sao JSON'}).click()
    const backupText=await readFile(await (await dl).path(),'utf8')
    await ctx.close()

    const {ctx:ctx2,page:p2}=await newContext()
    await p2.goto(root+'#/review/backup')
    await p2.locator('.srsFile input').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(backupText)})
    await p2.getByRole('button',{name:'Phục hồi vào hồ sơ trống'}).click()
    await p2.locator('.srsHero').waitFor()
    await p2.goto(root+'#/')
    await p2.locator('[data-resume-study]').click()
    await p2.locator('.gloss').waitFor()
    assert.equal((await p2.locator('.gloss h2').textContent()).trim(),'先着')
    assert.ok((await p2.locator('.sourceLine').textContent()).includes('SGK · Khung thông báo'))

    // Tổng kết -> Học 1 mục tiếp theo -> must stay in Khung thông báo (定員, NOT Từ cuối bài)
    await p2.getByRole('button',{name:'Tổng kết'}).click()
    await p2.getByRole('heading',{name:'Nhóm vừa học'}).waitFor()
    await p2.getByRole('button',{name:'Học 1 mục tiếp theo'}).click()
    await p2.getByRole('button',{name:'Học mục đầu tiên'}).click()
    await p2.locator('.gloss').waitFor()
    assert.equal((await p2.locator('.gloss h2').textContent()).trim(),'定員')
    assert.ok((await p2.locator('.sourceLine').textContent()).includes('SGK · Khung thông báo'))
    assert.ok(p2.url().includes('notice-211cc248fb'))

    // Tổng kết after 2nd item -> exhausted within Khung thông báo, does NOT spill into Từ cuối bài
    await p2.getByRole('button',{name:'Tổng kết'}).click()
    await p2.getByRole('heading',{name:'Nhóm vừa học'}).waitFor()
    assert.ok((await p2.locator('.journey .sheet').textContent()).includes('Đã hết mục mới trong phạm vi này'))
    assert.equal(await p2.locator('.journey .sheet button.primary').count(),0)

    console.log('PASS D2 Chrome: section persistence, reload, backup restore, 先着 -> 定員 exact Khung thông báo anchor')
    await ctx2.close()
  }

  // === D3: Filtered practice clarity, empty/lookup-only/single-item/match/return/reload-handoff ===
  {
    const {ctx,page}=await newContext()
    await openLoaded(page)

    // Check Tình huống tab explicitly names activity
    assert.ok((await page.locator('.emptyDetail').textContent()).includes('Luyện hoạt động · Đọc thông báo'))

    // Go to Từ vựng -> Workbook -> Nhóm 1
    await page.goto(root+'#/study/jp-l01/lesson-01/act-1/l-1/word')
    await page.locator('.wordList a').first().waitFor()
    await page.locator('select.sourcePrimary').selectOption('w')
    await page.getByRole('button',{name:/^Lọc/}).click()
    await page.locator('select[aria-label="Nhóm"]').selectOption('1')
    await page.waitForTimeout(80)

    const infoText=await page.locator('.filterInfo [role=status]').textContent()
    assert.ok(infoText.includes('12 mục')&&infoText.includes('3 luyện được')&&infoText.includes('7 câu')&&infoText.includes('9 chỉ tra'),`Unexpected filterInfo: ${infoText}`)
    assert.equal((await page.locator('.practiceScopeBtn').textContent()).trim(),'Luyện 3 mục')
    const emptyText=await page.locator('.emptyDetail').textContent()
    assert.ok(emptyText.includes('Luyện danh sách lọc'))
    assert.ok(!emptyText.includes('Luyện phần vừa học'),'Catalog tab must not show ambiguous Luyện phần vừa học')
    await checkViewports(page,'D3-wb1','.practiceScopeBtn')

    // Lookup-only filter -> 0 câu luyện, disabled button
    await page.locator('select[aria-label="Trạng thái"]').selectOption('Chỉ tra')
    assert.ok((await page.locator('.filterInfo [role=status]').textContent()).includes('0 câu luyện'))
    assert.equal(await page.locator('.practiceScopeBtn').isDisabled(),true)

    // Empty tab (tab trắng) -> 0 mục, disabled button
    await page.locator('select[aria-label="Trạng thái"]').selectOption('')
    await page.locator('input[aria-label="Tìm mục"]').fill('zzzzz-khong-co')
    assert.equal((await page.locator('.filterInfo [role=status]').textContent()).trim(),'0 mục')
    assert.equal(await page.locator('.practiceScopeBtn').isDisabled(),true)

    // Single-item handoff with search query kept in tab memory (NOT in URL)
    await page.locator('input[aria-label="Tìm mục"]').fill('定員')
    await page.waitForTimeout(80)
    assert.ok(!page.url().includes('定員')&&!page.url().includes('%E5%AE%9A'),'Search query must stay in tab memory, not URL')
    assert.equal((await page.locator('.practiceScopeBtn').textContent()).trim(),'Luyện 1 mục')
    await page.locator('.practiceScopeBtn').click()
    await page.locator('.configuration').waitFor()
    assert.ok((await page.locator('.handoffBar').textContent()).includes('1/1 mục luyện được'))

    // Switch to Ghép cặp -> cannot make 2 pairs -> disabled Bắt đầu luyện + alt mode button works
    await page.getByRole('button',{name:'Ghép cặp'}).click()
    assert.equal(await page.getByRole('button',{name:'Bắt đầu luyện'}).isDisabled(),true)
    assert.ok((await page.locator('.availability').textContent()).includes('Ghép cặp cần ít nhất hai cặp khác nhau'))
    await page.getByRole('button',{name:'Dùng Học có hướng dẫn'}).click()
    assert.equal(await page.locator('[data-start-practice]').isDisabled(),false)
    assert.ok((await page.locator('.availability').textContent()).includes('1 mục'))

    // Return to filtered list -> restores Workbook + Nhóm 1 + search query 定員
    await page.getByRole('button',{name:'Đổi bộ lọc'}).click()
    await page.locator('.wordList a').first().waitFor()
    assert.equal(await page.locator('input[aria-label="Tìm mục"]').inputValue(),'定員')
    assert.equal(await page.locator('select.sourcePrimary').inputValue(),'w')

    // Reload on handoff page -> handoffLost locks Bắt đầu luyện and offers return/clear
    await page.locator('.practiceScopeBtn').click()
    await page.locator('.handoffBar').waitFor()
    await page.reload()
    await page.locator('.handoffBar[role=alert]').waitFor()
    assert.equal(await page.getByRole('button',{name:'Bắt đầu luyện'}).isDisabled(),true)
    assert.equal(await page.getByRole('button',{name:'Quay lại chọn phạm vi'}).count(),1)
    assert.equal(await page.getByRole('button',{name:'Xóa phạm vi, luyện cả bài'}).count(),1)

    console.log('PASS D3 Chrome: WB1 12->3->7, lookup-only, empty, 1-item match fallback, tab memory return, reload handoff lock')
    await ctx.close()
  }

  // === D4: Up-to-date, B->C 10-lesson update + newer custom pack protection, 21 files alert, commit error recovery, dark + reduced motion ===
  {
    const {ctx,page}=await newContext({reducedMotion:'reduce'})
    await openLoaded(page)

    // 1. Up-to-date 12.0 profile -> Xem cập nhật có sẵn
    await page.goto(root+'#/import')
    await page.locator('.batch').waitFor()
    await page.getByRole('button',{name:'Xem cập nhật có sẵn'}).click()
    await page.locator('.batch [role=status]').waitFor()
    assert.equal((await page.locator('.batch h2').textContent()).trim(),'Đã ở bản mới nhất')
    assert.equal(await page.locator('.batch [role=alert]').count(),0)
    assert.ok(!(await page.locator('.batch').textContent()).includes('Chưa thể nhập lô'))
    assert.equal(await page.evaluate(()=>document.activeElement?.tagName),'H2')
    await checkViewports(page,'D4-uptodate','.batch [role=status]')

    // 2. 21 files -> role=alert + error heading + focus on H2
    const dummy21=Array.from({length:21},(_,i)=>({name:`f${i}.json`,mimeType:'application/json',buffer:Buffer.from('{}')}))
    await page.locator('.batch input[type=file]').setInputFiles(dummy21)
    await page.locator('.batch [role=alert]').waitFor()
    assert.equal((await page.locator('.batch h2').textContent()).trim(),'Không thể xem trước lô')
    assert.equal(await page.evaluate(()=>document.activeElement?.tagName),'H2')

    // 3. Simulate 10 older lessons (11-20 at 1.0.1) + 1 newer custom lesson (01 at 9.0.0) in IDB
    const olderPacks=[]
    for(let n=11;n<=20;n++){
      const raw=JSON.parse(await readFile(`course/books/${String(n).padStart(2,'0')}.json`,'utf8'))
      raw.datasetVersion='1.0.1'
      raw.sources=raw.sources.filter(s=>s.id!=='k2')
      raw.items=raw.items.filter(it=>!it.id.startsWith('u-kanji2-')&&!it.id.startsWith('u-read2-')).map(it=>({...it,refs:it.refs.filter(r=>r.source!=='k2')}))
      olderPacks.push({id:raw.deckId,pack:raw,hash:await digest(raw)})
    }
    const custom1=JSON.parse(await readFile('course/books/01.json','utf8'))
    custom1.datasetVersion='9.0.0'
    const custom1Hash=await digest(custom1)

    await page.evaluate(async({olderPacks,custom1,custom1Hash})=>{
      await new Promise((res,rej)=>{
        const req=indexedDB.open('jpd316-study')
        req.onsuccess=()=>{
          const db=req.result
          const tx=db.transaction(['books','heads'],'readwrite')
          const bStore=tx.objectStore('books'),hStore=tx.objectStore('heads')
          const getAllH=hStore.getAll()
          getAllH.onsuccess=()=>{
            const heads=getAllH.result
            for(const item of [...olderPacks,{id:custom1.deckId,pack:custom1,hash:custom1Hash}]){
              const h=heads.find(x=>x.id===item.id)
              bStore.delete(h.stamp)
              const stamp=crypto.randomUUID()
              bStore.add({id:item.id,rev:1,stamp,at:Date.now(),pack:item.pack,hash:item.hash,edits:[],confirmed:{},personal:[],archived:[]})
              hStore.put({id:item.id,stamp,rev:1})
            }
          }
          tx.oncomplete=()=>{db.close();res()}
          tx.onabort=()=>{db.close();rej(tx.error)}
        }
        req.onerror=()=>rej(req.error)
      })
    },{olderPacks,custom1,custom1Hash})

    // Go Home -> click "Cập nhật từ bộ có sẵn" -> update-first layout!
    await page.goto(root+'#/')
    await page.reload()
    await page.getByRole('link',{name:'Cập nhật từ bộ có sẵn'}).waitFor()
    assert.ok((await page.locator('.noticeText').first().textContent()).includes('10 bài'))
    await page.getByRole('link',{name:'Cập nhật từ bộ có sẵn'}).click()
    await page.locator('.batchRow').first().waitFor()
    assert.equal(await page.locator('.batchRow').count(),10)

    // Verify change list & warning come BEFORE collapsed manual file pickers
    const orderOk=await page.evaluate(()=>{
      const h2=document.querySelector('.batch h2')
      const manuals=Array.from(document.querySelectorAll('details.manualImport'))
      return {
        manualCount:manuals.length,
        allCollapsed:manuals.every(d=>!d.open),
        changesAboveManual:!!h2&&manuals.every(d=>h2.getBoundingClientRect().top<d.getBoundingClientRect().top)
      }
    })
    assert.equal(orderOk.manualCount,2)
    assert.equal(orderOk.allCollapsed,true)
    assert.equal(orderOk.changesAboveManual,true)
    assert.ok((await page.locator('.batch [role=status]').textContent()).includes('Giữ nguyên gói cá nhân mới hơn'))

    // Simulate commit error first (tx abort) while rows remain visible -> role=alert "Chưa lưu được lô"
    await page.evaluate(()=>{
      const orig=IDBObjectStore.prototype.add
      window.__origAdd=orig
      let n=0
      IDBObjectStore.prototype.add=function(...args){
        const r=orig.apply(this,args)
        if(this.name==='books'&&++n===2)this.transaction.abort()
        return r
      }
    })
    await page.getByRole('button',{name:'Xác nhận nhập 10 bài'}).click()
    await page.locator('.batch [role=alert]').waitFor()
    assert.equal((await page.locator('.batch h2').textContent()).trim(),'Chưa lưu được lô')
    assert.equal(await page.locator('.batchRow').count(),10)

    // Restore IDB add and retry commit -> succeeds cleanly with NO error heading and 0 alerts!
    await page.evaluate(()=>{IDBObjectStore.prototype.add=window.__origAdd})
    await page.getByRole('button',{name:'Xác nhận nhập 10 bài'}).click()
    await page.locator('.batch a.primary').waitFor()
    const savedHeading=(await page.locator('.batch h2').textContent()).trim()
    assert.ok(savedHeading.startsWith('Đã lưu 10 bài'))
    assert.equal(await page.locator('.batch [role=alert]').count(),0)
    assert.ok(!/Chưa thể|Chưa lưu|Không thể/.test(savedHeading))

    // Verify Lesson 1 custom v9.0.0 was preserved untouched!
    const afterUpdate=await stores(page)
    const l1Head=afterUpdate.heads.find(h=>h.id==='jp-l01')
    const l1Book=afterUpdate.books.find(b=>b.stamp===l1Head.stamp)
    assert.equal(l1Book.pack.datasetVersion,'9.0.0')

    // Re-check updates -> should now report skippedNewer (0 alerts, no error heading!)
    await page.getByRole('button',{name:'Kiểm tra lại cập nhật có sẵn'}).click()
    await page.locator('.batch [role=status]').waitFor()
    assert.equal((await page.locator('.batch h2').textContent()).trim(),'Giữ nguyên gói cá nhân mới hơn')
    assert.equal(await page.locator('.batch [role=alert]').count(),0)

    // Dark mode check
    await page.getByRole('button',{name:'Chế độ tối'}).click()
    await checkViewports(page,'D4-skippedNewer-dark','.batch [role=status]')

    console.log('PASS D4 Chrome: up-to-date, 21-files alert, B->C 10-lesson update-first layout, newer-pack guard, commitError->retry->saved')
    await ctx.close()
  }

  assert.deepEqual(unexpected,[],'Unexpected browser errors/requests: '+unexpected.join('; '))
  console.log('ALL MOC D CHROME REGRESSION CHECKS PASSED')
}finally{
  await browser?.close()
  await server.close()
}
