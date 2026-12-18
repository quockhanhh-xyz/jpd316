import http from 'node:http'
import assert from 'node:assert/strict'
import {mkdir,mkdtemp,readFile,rm,stat,writeFile} from 'node:fs/promises'
import {extname,join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {chromium} from 'playwright'
import {example} from './packFixture.mjs'

const capture=process.argv.includes('--capture')
const captureDir=resolve('local/ux/moc-f/after')
if(capture)await mkdir(captureDir,{recursive:true})

const dist=resolve('dist')
const mime={
  '.html':'text/html; charset=utf-8',
  '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8',
  '.json':'application/json; charset=utf-8',
  '.woff2':'font/woff2',
  '.svg':'image/svg+xml',
  '.png':'image/png',
}

function serve(){
  return new Promise(ok=>{
    const s=http.createServer(async(req,res)=>{
      const path=new URL(req.url,'http://127.0.0.1').pathname
      if(!path.startsWith('/jpd316/')){res.writeHead(404);res.end();return}
      let file=join(dist,path.slice('/jpd316/'.length)||'index.html')
      try{
        if((await stat(file)).isDirectory())file=join(file,'index.html')
        const body=await readFile(file)
        res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'})
        res.end(body)
      }catch{res.writeHead(404);res.end()}
    })
    s.listen(0,'127.0.0.1',()=>ok({server:s,root:`http://127.0.0.1:${s.address().port}/jpd316/`}))
  })
}

const {server,root}=await serve()
const profileRoot=await mkdtemp(join(tmpdir(),'jpd316-mocF-'))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-sync']})
const failures=[]
const metrics={}

async function newContext(opts={}){
  const ctx=await browser.newContext({
    acceptDownloads:true,
    viewport:opts.viewport??{width:1366,height:768},
    reducedMotion:opts.reducedMotion??'no-preference',
    serviceWorkers:'block',
  })
  await ctx.route('**/*',route=>{
    const r=route.request()
    if(r.url().startsWith('blob:')||r.url().startsWith(root)&&r.method()==='GET')return route.continue()
    failures.push('external '+r.url())
    return route.abort()
  })
  const page=await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>failures.push('pageerror '+e.message))
  page.on('console',m=>{if(m.type()==='error')failures.push('console '+m.text().slice(0,140))})
  return {ctx,page}
}

async function waitFonts(page){
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(80)
}

async function shot(page,name){
  if(capture)await page.screenshot({path:join(captureDir,name+'.png')})
}

// Strict pre-scroll visibility + ancestor clip intersection + 5-point un-clamped elementFromPoint
async function assertInteractiveHit(page,selector,label,{minHeight=24,index=0}={}){
  const res=await page.evaluate(({sel,idx,minH})=>{
    const els=[...document.querySelectorAll(sel)]
    const el=els[idx]
    if(!el)return {ok:false,why:'missing element '+sel+'['+idx+']'}
    const st=getComputedStyle(el)
    if(st.display==='none'||st.visibility==='hidden'||Number(st.opacity)===0)return {ok:false,why:'hidden style'}
    const r=el.getBoundingClientRect()
    if(r.width<=0||r.height<=0)return {ok:false,why:'zero rect'}
    if(r.height<minH)return {ok:false,why:`height ${Math.round(r.height)} < ${minH}`}
    let clipLeft=0,clipTop=0,clipRight=window.innerWidth,clipBottom=window.innerHeight
    let cur=el.parentElement
    while(cur&&cur!==document.documentElement){
      const cs=getComputedStyle(cur)
      if(/(hidden|auto|scroll|clip)/.test(cs.overflowX+cs.overflowY)){
        const cr=cur.getBoundingClientRect()
        clipLeft=Math.max(clipLeft,cr.left)
        clipTop=Math.max(clipTop,cr.top)
        clipRight=Math.min(clipRight,cr.right)
        clipBottom=Math.min(clipBottom,cr.bottom)
      }
      cur=cur.parentElement
    }
    if(r.left<clipLeft-1||r.right>clipRight+1||r.top<clipTop-1||r.bottom>clipBottom+1){
      return {ok:false,why:`outside clip/viewport rect=(${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}) clip=(${Math.round(clipLeft)},${Math.round(clipTop)},${Math.round(clipRight)},${Math.round(clipBottom)})`}
    }
    const ix=Math.min(6,Math.max(2,r.width/5))
    const iy=Math.min(6,Math.max(2,r.height/5))
    const pts=[
      ['center',r.left+r.width/2,r.top+r.height/2],
      ['tl',r.left+ix,r.top+iy],
      ['tr',r.right-ix,r.top+iy],
      ['bl',r.left+ix,r.bottom-iy],
      ['br',r.right-ix,r.bottom-iy],
    ]
    for(const [name,x,y] of pts){
      const hit=document.elementFromPoint(x,y)
      if(!hit||(hit!==el&&!el.contains(hit))){
        return {ok:false,why:`point ${name}(${Math.round(x)},${Math.round(y)}) hit ${hit?.tagName}.${hit?.className} instead of ${el.tagName}.${el.className}`}
      }
    }
    return {ok:true,top:Math.round(r.top),bottom:Math.round(r.bottom),height:Math.round(r.height),width:Math.round(r.width)}
  },{sel:selector,idx:index,minH:minHeight})
  assert.ok(res.ok,`[HitTest FAILED] ${label}: ${res.why}`)
  return res
}

async function assertFocusedVisible(page,label){
  const res=await page.evaluate(()=>{
    const el=document.activeElement
    if(!el||el===document.body||el===document.documentElement)return {ok:false,why:'no element focused'}
    const r=el.getBoundingClientRect()
    if(r.width<=0||r.height<=0)return {ok:false,why:'zero rect'}
    if(r.top<0||r.bottom>window.innerHeight||r.left<0||r.right>window.innerWidth){
      return {ok:false,why:`focused outside viewport (${Math.round(r.top)}..${Math.round(r.bottom)} vs ${window.innerHeight})`}
    }
    const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
    if(!hit||(hit!==el&&!el.contains(hit))){
      return {ok:false,why:`focused center covered by ${hit?.tagName}.${hit?.className}`}
    }
    return {ok:true,tag:el.tagName,cls:el.className}
  })
  assert.ok(res.ok,`[Focus FAILED] ${label}: ${res.why}`)
}

async function assertNoOverflow(page,label){
  const info=await page.evaluate(()=>({w:document.documentElement.scrollWidth,vw:window.innerWidth}))
  assert.ok(info.w<=info.vw+1,`[Overflow] ${label}: scrollWidth=${info.w} > innerWidth=${info.vw}`)
}

async function openL1VocabFromShelf(page){
  await page.goto(root+'#/')
  await page.locator('.chapter').first().waitFor()
  const det=page.locator('.chapter').first().locator('details')
  if(!await det.evaluate(el=>el.open))await det.locator('summary').click()
  await page.locator('.chapter').first().locator('.chapterTabs a',{hasText:'Từ vựng'}).click()
  await page.locator('.wordList a').first().waitFor()
  await waitFonts(page)
}

async function measureListMetrics(page){
  return page.evaluate(()=>{
    const list=document.querySelector('.listScroll')
    const fbar=document.querySelector('.filterBar')
    const lr=list?.getBoundingClientRect()
    const rows=[...document.querySelectorAll('.wordList a')]
    const fullRows=lr?rows.filter(el=>{const r=el.getBoundingClientRect();return r.top>=lr.top-1&&r.bottom<=Math.min(lr.bottom,window.innerHeight)+1}).length:0
    return {
      vw:window.innerWidth,vh:window.innerHeight,
      listTop:lr?Math.round(lr.top):null,
      listHeight:lr?Math.round(lr.height):null,
      fullRows,
      filterScrollOverflow:fbar?Math.max(0,fbar.scrollHeight-fbar.clientHeight):0
    }
  })
}

try{
  // =========================================================================
  // 1. F1: Consistent "mục" progress unit & fresh Library "Mở bài" (0 "Tiếp tục học")
  // =========================================================================
  {
    const {ctx,page}=await newContext({viewport:{width:390,height:844}})
    // Open #/ directly on a genuinely fresh profile (zero reading history)
    await page.goto(root+'#/')
    await page.locator('.chapter').first().waitFor()
    await waitFonts(page)
    const homeL1=await page.locator('.chapter').first().locator('.chapterStat').textContent()
    assert.equal(homeL1.trim(),'0/129 mục',`Home L1 must show 0/129 mục, got ${homeL1}`)
    const homeHasCau=await page.locator('.chapter .chapterStat').evaluateAll(els=>els.some(e=>e.textContent.includes('câu')))
    assert.equal(homeHasCau,false,'Home must not use "câu" for eligible item ratio')

    // Go to Library on fresh profile -> 0 "Tiếp tục học", 20 "Mở bài", 0/129 mục, and opening shelf writes ZERO reading records!
    await page.goto(root+'#/library')
    await page.locator('.shelfEntry').first().waitFor()
    await waitFonts(page)
    const freshLib=await page.evaluate(async()=>{
      const entries=[...document.querySelectorAll('.shelfEntry')]
      const cont=entries.filter(e=>[...e.querySelectorAll('a')].some(a=>a.textContent.trim()==='Tiếp tục học')).length
      const open=entries.filter(e=>[...e.querySelectorAll('a')].some(a=>a.textContent.trim()==='Mở bài')).length
      const startDup=entries.filter(e=>[...e.querySelectorAll('a')].some(a=>a.textContent.trim()==='Mở đầu bài')).length
      const firstStat=entries[0]?.querySelector('.shelfStatLine')?.textContent?.trim()
      const readCount=await new Promise(ok=>{
        const req=indexedDB.open('jpd316-study')
        req.onsuccess=()=>{
          const db=req.result
          if(!db.objectStoreNames.contains('reading')){db.close();ok(0);return}
          const tx=db.transaction('reading','readonly').objectStore('reading').count()
          tx.onsuccess=()=>{db.close();ok(tx.result)}
        }
      })
      return {entries:entries.length,cont,open,startDup,firstStat,readCount}
    })
    assert.equal(freshLib.entries,20)
    assert.equal(freshLib.cont,0,'Fresh Library must have 0 "Tiếp tục học"')
    assert.equal(freshLib.open,20,'Fresh Library must show 20 "Mở bài"')
    assert.equal(freshLib.startDup,0,'Fresh Library must not duplicate Mở bài with Mở đầu bài')
    assert.equal(freshLib.firstStat,'0/129 mục')
    assert.equal(freshLib.readCount,0,'Opening shelf must not write reading progress')
    metrics.f1=freshLib

    // Study an item in Bài 1 -> Library Bài 1 shows "Học tiếp" + "Mở đầu bài" while Bài 2..20 stay "Mở bài"
    await page.locator('.shelfEntry').first().getByRole('link',{name:'Mở bài'}).click()
    await page.locator('.scriptLine a').first().waitFor()
    await page.locator('.scriptLine a').first().click()
    await page.locator('.gloss').waitFor()
    await page.waitForTimeout(260)
    await page.goto(root+'#/library')
    await page.locator('.shelfEntry').first().waitFor()
    assert.equal(await page.locator('.shelfEntry').nth(0).getByRole('link',{name:'Học tiếp'}).count(),1)
    assert.equal(await page.locator('.shelfEntry').nth(0).getByRole('link',{name:'Mở đầu bài'}).count(),1)
    assert.equal(await page.locator('.shelfEntry').nth(1).getByRole('link',{name:'Mở bài'}).count(),1)

    // Import personal pack (example) -> verify lookup/personal shelf labels cleanly
    const custom=example(1,'personal-lookup-test')
    custom.title='Gói riêng chỉ tra'
    for(const it of custom.items){it.kind='lookup';it.targets=[];it.reason='Chỉ tra cứu'}
    await page.goto(root+'#/import')
    await page.locator('.fileBox input').setInputFiles({name:'custom.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(custom))})
    await page.getByRole('button',{name:'Xác nhận nhập'}).click()
    await page.locator('.scriptLine').first().waitFor()
    await page.goto(root+'#/library')
    const customCard=page.locator('.shelfEntry').filter({hasText:'Gói riêng chỉ tra'})
    await customCard.waitFor()
    assert.ok((await customCard.locator('.shelfStatLine').first().textContent()).includes('Chỉ tra cứu'))
    await ctx.close()
    console.log('PASS F1: 0/129 mục consistent, fresh Library 20 Mở bài / 0 Tiếp tục học / 0 writes, studied Học tiếp, lookup-only Chỉ tra cứu')
  }

  // =========================================================================
  // 2. F2: F6 acceptance table (390x844, 320x568, WB1 draft filter sheet, 844x390, 1024x768, 1366x768)
  // =========================================================================
  {
    // 390x844
    const {ctx,page}=await newContext({viewport:{width:390,height:844}})
    await openL1VocabFromShelf(page)
    await assertNoOverflow(page,'F2 390x844 closed')
    const m390=await measureListMetrics(page)
    metrics.word_390x844=m390
    assert.ok(m390.listTop<=320,`390x844 listTop=${m390.listTop} > 320`)
    assert.ok(m390.fullRows>=5,`390x844 fullRows=${m390.fullRows} < 5`)
    assert.equal(m390.filterScrollOverflow,0,'390x844 filterBar must not overflow vertically')
    await assertInteractiveHit(page,'.practiceScopeBtn','390x844 practiceScopeBtn',{minHeight:40})
    await assertInteractiveHit(page,'input[aria-label="Tìm mục"]','390x844 search input',{minHeight:36})
    await assertInteractiveHit(page,'select.sourcePrimary','390x844 source select',{minHeight:36})
    await assertInteractiveHit(page,'.filterTriggerBtn','390x844 filter trigger',{minHeight:36})
    await shot(page,'word-390x844')

    // WB1 via draft modal Filter Sheet at 390x844: test draft isolation, Đặt lại (draft only), Hủy/Escape focus return, Áp dụng
    await page.locator('select.sourcePrimary').selectOption('w')
    await page.waitForTimeout(50)
    const wbAllCount=await page.locator('.wordList a').count()
    assert.equal(wbAllCount,106)
    await page.locator('.filterTriggerBtn').click()
    await page.locator('dialog.filterSheet[open]').waitFor()
    await page.locator('dialog.filterSheet select[aria-label="Nhóm"]').selectOption('1')
    const previewTxt=await page.locator('.filterDraftPreview').textContent()
    assert.ok(previewTxt.includes('12 mục')&&previewTxt.includes('3 luyện được')&&previewTxt.includes('7 câu')&&previewTxt.includes('9 chỉ tra'),`Unexpected draft preview: ${previewTxt}`)
    // Live list behind modal MUST still have 106 items until Áp dụng!
    assert.equal(await page.locator('.wordList a').count(),106,'Draft filter must not mutate live list before Áp dụng')
    await shot(page,'filter-sheet-390x844')
    // Đặt lại resets ONLY draft
    await page.locator('dialog.filterSheet').getByRole('button',{name:'Đặt lại'}).click()
    assert.equal(await page.locator('dialog.filterSheet select[aria-label="Nhóm"]').inputValue(),'')
    // Pick Nhóm 1 then Escape -> discards draft & returns focus to Lọc trigger
    await page.locator('dialog.filterSheet select[aria-label="Nhóm"]').selectOption('1')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(60)
    assert.equal(await page.locator('dialog.filterSheet[open]').count(),0)
    assert.equal(await page.locator('.wordList a').count(),106,'Escape must discard draft filter')
    assert.equal(await page.evaluate(()=>document.activeElement?.classList.contains('filterTriggerBtn')),true,'Escape must return focus to Lọc button')
    // Now reopen, pick Nhóm 1, click Áp dụng -> live list updates to 12 items, Lọc (1), zero filter overflow, Luyện 3 mục hit-testable!
    await page.locator('.filterTriggerBtn').click()
    await page.locator('dialog.filterSheet[open]').waitFor()
    await page.locator('dialog.filterSheet select[aria-label="Nhóm"]').selectOption('1')
    await page.locator('dialog.filterSheet').getByRole('button',{name:'Áp dụng'}).click()
    await page.waitForTimeout(80)
    assert.equal(await page.locator('dialog.filterSheet[open]').count(),0)
    assert.equal(await page.locator('.wordList a').count(),12)
    assert.ok((await page.locator('.filterInfo [role=status]').textContent()).includes('12 mục · 3 luyện được · 7 câu · 9 chỉ tra'))
    const mWb390=await measureListMetrics(page)
    metrics.wb1_390x844=mWb390
    assert.equal(mWb390.filterScrollOverflow,0)
    await assertInteractiveHit(page,'.practiceScopeBtn','390x844 WB1 practice button',{minHeight:40})
    await shot(page,'wb1-390x844')
    await ctx.close()

    // 320x568
    const {ctx:c320,page:p320}=await newContext({viewport:{width:320,height:568}})
    await openL1VocabFromShelf(p320)
    await assertNoOverflow(p320,'F2 320x568 closed')
    const m320=await measureListMetrics(p320)
    metrics.word_320x568=m320
    assert.ok(m320.listTop<=285,`320x568 listTop=${m320.listTop} > 285`)
    assert.ok(m320.fullRows>=3,`320x568 fullRows=${m320.fullRows} < 3`)
    assert.equal(m320.filterScrollOverflow,0,'320x568 filterBar must not overflow vertically')
    await assertInteractiveHit(p320,'input[aria-label="Tìm mục"]','320x568 search input',{minHeight:34})
    await assertInteractiveHit(p320,'select.sourcePrimary','320x568 source select',{minHeight:34})
    await assertInteractiveHit(p320,'.filterTriggerBtn','320x568 filter button',{minHeight:34})
    await assertInteractiveHit(p320,'.practiceScopeBtn','320x568 practice button',{minHeight:38})
    await shot(p320,'word-320x568')

    // Apply WB1 at 320x568 via modal Filter Sheet
    await p320.locator('select.sourcePrimary').selectOption('w')
    await p320.locator('.filterTriggerBtn').click()
    await p320.locator('dialog.filterSheet[open]').waitFor()
    await p320.locator('dialog.filterSheet select[aria-label="Nhóm"]').selectOption('1')
    await p320.locator('dialog.filterSheet').getByRole('button',{name:'Áp dụng'}).click()
    await p320.waitForTimeout(80)
    const mWb320=await measureListMetrics(p320)
    metrics.wb1_320x568=mWb320
    assert.equal(mWb320.filterScrollOverflow,0,'320x568 WB1 must have zero filterBar scroll')
    assert.equal(await p320.locator('.wordList a').count(),12)
    await assertInteractiveHit(p320,'.practiceScopeBtn','320x568 WB1 practice button',{minHeight:38})
    await shot(p320,'wb1-320x568')
    await c320.close()

    // 844x390 landscape
    const {ctx:c844,page:p844}=await newContext({viewport:{width:844,height:390}})
    await openL1VocabFromShelf(p844)
    await assertNoOverflow(p844,'F2 844x390')
    await p844.locator('select.sourcePrimary').selectOption('w')
    await p844.locator('.filterTriggerBtn').click()
    await p844.locator('dialog.filterSheet[open]').waitFor()
    await p844.locator('dialog.filterSheet select[aria-label="Nhóm"]').selectOption('1')
    await p844.locator('dialog.filterSheet').getByRole('button',{name:'Áp dụng'}).click()
    await p844.waitForTimeout(80)
    const mWb844=await measureListMetrics(p844)
    metrics.wb1_844x390=mWb844
    assert.equal(mWb844.filterScrollOverflow,0)
    await assertInteractiveHit(p844,'.practiceScopeBtn','844x390 WB1 practice button',{minHeight:32})
    await assertInteractiveHit(p844,'.studyHomeBtn','844x390 back home link',{minHeight:32})
    await shot(p844,'wb1-844x390')
    await c844.close()

    // 1024x768 & 1366x768 2-column check + accurate empty detail guidance
    const {ctx:c1024,page:p1024}=await newContext({viewport:{width:1024,height:768}})
    await openL1VocabFromShelf(p1024)
    await assertNoOverflow(p1024,'F2 1024x768')
    const emptyTxt=await p1024.locator('.emptyDetail').textContent()
    assert.ok(!emptyTxt.includes('Dùng Trước và Tiếp theo'),'Empty pane must not prematurely mention Trước/Tiếp theo')
    const leftBefore=await p1024.locator('.sourcePane').evaluate(el=>Math.round(el.getBoundingClientRect().width))
    await p1024.locator('.wordList a').first().click()
    await p1024.locator('.gloss').waitFor()
    const leftAfter=await p1024.locator('.sourcePane').evaluate(el=>Math.round(el.getBoundingClientRect().width))
    assert.ok(Math.abs(leftBefore-leftAfter)<=1,`Left column width shifted ${leftBefore} -> ${leftAfter}`)
    await c1024.close()
    console.log(`PASS F2: 390x844 (y=${m390.listTop}, ${m390.fullRows} rows), 320x568 (y=${m320.listTop}, ${m320.fullRows} rows), WB1 modal draft/cancel/apply, 844x390, 1024x768`)
  }

  // =========================================================================
  // 3. F3: Continuous typing with detail open + IME + Row 53 same-size (<=2px) & resize (390->320)
  // =========================================================================
  {
    const {ctx,page}=await newContext({viewport:{width:1366,height:768}})
    await openL1VocabFromShelf(page)
    await page.locator('.wordList a').first().click()
    await page.locator('.gloss').waitFor()
    assert.equal((await page.locator('.gloss h2').textContent()).trim(),'新た')

    const input=page.locator('input[aria-label="Tìm mục"]')
    await input.click()
    await input.pressSequentially('tham',{delay:25})
    await page.waitForTimeout(80)
    const afterTham=await page.evaluate(()=>({
      val:document.querySelector('input[aria-label="Tìm mục"]').value,
      focused:document.activeElement===document.querySelector('input[aria-label="Tìm mục"]'),
      rows:document.querySelectorAll('.wordList a').length,
      detailTitle:document.querySelector('.gloss h2')?.textContent?.trim(),
      outNotice:document.querySelector('.outOfFilterNotice')?.textContent?.trim(),
      stepButtons:document.querySelectorAll('.stepBar button').length
    }))
    metrics.f3_typing=afterTham
    assert.equal(afterTham.val,'tham',`Typing lost chars: got "${afterTham.val}"`)
    assert.equal(afterTham.focused,true,'Focus jumped out of search input while typing')
    assert.equal(afterTham.rows,2,'Expected 2 results for tham')
    assert.equal(afterTham.detailTitle,'新た','Detail must stay on 新た without auto-switching')
    assert.ok(afterTham.outNotice?.includes('không còn trong bộ lọc'))
    assert.equal(afterTham.stepButtons,0,'Out-of-filter detail must not allow stepping outside filtered set')
    await shot(page,'f3-typing-1366')

    // IME Escape during composition must not clear query or close detail
    await input.evaluate(el=>{
      el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))
      el.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',isComposing:true,bubbles:true}))
      el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}))
    })
    assert.equal(await input.inputValue(),'tham','IME Escape must not clear query')
    assert.equal(await page.locator('dialog.lookup[open]').count(),1,'IME Escape must not close detail')

    // Clear and type 'dinh' sequentially
    await page.getByRole('button',{name:'Xóa tìm mục'}).click()
    assert.equal(await input.inputValue(),'')
    assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector('input[aria-label="Tìm mục"]')),true)
    await input.pressSequentially('dinh',{delay:25})
    assert.equal(await input.inputValue(),'dinh')
    assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector('input[aria-label="Tìm mục"]')),true)

    // Close out-of-filter detail -> focuses valid filtered row cleanly
    await page.locator('[data-close-study]').click()
    await page.waitForTimeout(80)
    assert.equal(await page.locator('dialog.lookup[open]').count(),0)
    assert.equal(await page.evaluate(()=>document.activeElement?.matches('.wordList a')),true,'Closing out-of-filter detail must focus valid row')
    await ctx.close()

    // Row 53 続く: same-size close (Button, Escape, Back) at 320, 390, 1366 (<=2 CSS px drift) + 390->320 resize return visible!
    const driftResults=[]
    for(const [w,h] of [[320,568],[390,844],[1366,768]]){
      const {ctx:rc,page:rp}=await newContext({viewport:{width:w,height:h}})
      await openL1VocabFromShelf(rp)
      const row53=rp.locator('.wordList a').nth(52)
      await row53.scrollIntoViewIfNeeded()
      const key53=await row53.getAttribute('data-unit')
      for(const method of ['closeBtn','escape','back']){
        const before=await rp.evaluate(k=>{
          const el=document.querySelector(`[data-unit="${k}"]`)
          const list=document.querySelector('.listScroll')
          return {top:el.getBoundingClientRect().top,scroll:list.scrollTop}
        },key53)
        await rp.locator(`[data-unit="${key53}"]`).click()
        await rp.locator('.gloss').waitFor()
        if(method==='closeBtn')await rp.locator('[data-close-study]').click()
        else if(method==='escape')await rp.keyboard.press('Escape')
        else await rp.goBack()
        await rp.waitForTimeout(100)
        const after=await rp.evaluate(k=>{
          const el=document.querySelector(`[data-unit="${k}"]`)
          const list=document.querySelector('.listScroll')
          return {
            top:el.getBoundingClientRect().top,
            scroll:list.scrollTop,
            focused:document.activeElement===el,
            winY:window.scrollY,
            dialogs:document.querySelectorAll('dialog.lookup[open]').length
          }
        },key53)
        const drift=Math.abs(after.top-before.top)
        driftResults.push({vp:`${w}x${h}`,method,drift:Number(drift.toFixed(2)),focused:after.focused})
        assert.equal(after.dialogs,0,`Dialog stayed open after ${method} at ${w}x${h}`)
        assert.equal(after.focused,true,`Focus lost after ${method} at ${w}x${h}`)
        assert.ok(drift<=2,`Scroll drift ${drift}px > 2px for ${method} at ${w}x${h}`)
        assert.equal(after.winY,0,'Window must not drift vertically')
      }
      await rc.close()
    }
    metrics.f3_same_size_drifts=driftResults

    // Resize 390x844 -> open row 53 続く -> resize 320x568 -> Escape -> visible & focused & clickable!
    {
      const {ctx:rc,page:rp}=await newContext({viewport:{width:390,height:844}})
      await openL1VocabFromShelf(rp)
      const row53=rp.locator('.wordList a').nth(52)
      await row53.scrollIntoViewIfNeeded()
      const key53=await row53.getAttribute('data-unit')
      await row53.click()
      await rp.locator('.gloss').waitFor()
      assert.equal(await rp.locator('dialog.lookup[open]').count(),1)
      await rp.setViewportSize({width:320,height:568})
      await rp.waitForTimeout(100)
      assert.equal(await rp.locator('dialog.lookup[open]').count(),1,'Resizing must not close open lookup dialog')
      await rp.keyboard.press('Escape')
      await rp.waitForTimeout(120)
      const afterResize=await rp.evaluate(k=>{
        const el=document.querySelector(`[data-unit="${k}"]`)
        const r=el.getBoundingClientRect()
        const list=document.querySelector('.listScroll').getBoundingClientRect()
        return {
          key:k,focused:document.activeElement===el,
          top:Math.round(r.top),bottom:Math.round(r.bottom),
          listTop:Math.round(list.top),listBottom:Math.round(list.bottom),
          visible:r.top>=list.top-1&&r.bottom<=Math.min(list.bottom,window.innerHeight)+1,
          dialogs:document.querySelectorAll('dialog.lookup[open]').length
        }
      },key53)
      metrics.f3_resize=afterResize
      assert.equal(afterResize.dialogs,0,'No lookup dialog may remain after Escape')
      assert.equal(afterResize.focused,true,'Row 53 must receive focus after resize + Escape')
      assert.equal(afterResize.visible,true,`Row 53 off-screen after 390->320 resize: top=${afterResize.top}..${afterResize.bottom} vs ${afterResize.listTop}..${afterResize.listBottom}`)
      await assertInteractiveHit(rp,`[data-unit="${key53}"]`,'Row 53 after 390->320 resize',{minHeight:40})
      await shot(rp,'f3-resize-320')

      // Also test stepping Tiếp theo x2 then Escape returns to last viewed item
      await rp.locator(`[data-unit="${key53}"]`).click()
      await rp.locator('.stepBar span',{hasText:'53 / 232'}).waitFor()
      await rp.locator('[data-step="next"]').click()
      await rp.locator('.stepBar span',{hasText:'54 / 232'}).waitFor()
      await rp.locator('[data-step="next"]').click()
      await rp.locator('.stepBar span',{hasText:'55 / 232'}).waitFor()
      const steppedTitle=(await rp.locator('.gloss h2').textContent()).trim()
      await rp.keyboard.press('Escape')
      await rp.locator('dialog.lookup[open]').waitFor({state:'detached'})
      const focusedTitle=await rp.evaluate(()=>document.activeElement?.querySelector('b')?.textContent?.trim())
      assert.equal(focusedTitle,steppedTitle,'Escape after Tiếp theo must return focus to last viewed item')
      await rc.close()
    }
    console.log('PASS F3: continuous typing tham/dinh + IME + 9/9 same-size <=2px + 390->320 resize visible + stepping return')
  }

  // =========================================================================
  // 4. F4: Kanji reading (貯), Read-only (叶える/惣菜), In-lesson compound search (米国), 肩, シェフ, ～において, Tình huống, Toggles
  // =========================================================================
  {
    const {ctx,page}=await newContext({viewport:{width:390,height:844}})
    // Bài 20 Kanji: 貯 (no standalone ちょきん!) & 叶える (Chỉ đọc, zero enroll/practice)
    await page.goto(root+'#/study/jp-l20/lesson-20/act-1/l-1/kanji')
    await page.locator('.letterGrid a, .wordList a').first().waitFor()
    await waitFonts(page)
    await page.locator('input[aria-label="Tìm mục"]').fill('貯')
    await page.waitForTimeout(60)
    const choGridTxt=await page.locator('.letterGrid a').first().innerText()
    assert.ok(choGridTxt.includes('チョ')&&!choGridTxt.includes('ちょきん'),`貯 grid must show On/Kun not ちょきん: ${choGridTxt}`)
    await shot(page,'f4-cho-grid-390')
    await page.getByRole('button',{name:'Danh sách'}).click()
    const choListTxt=await page.locator('.wordList a').first().innerText()
    assert.ok(choListTxt.includes('チョ')&&!choListTxt.includes('ちょきん'),`貯 list must show On/Kun not ちょきん: ${choListTxt}`)

    // 叶える in Bài 20 Kanji tab
    await page.locator('input[aria-label="Tìm mục"]').fill('叶える')
    await page.waitForTimeout(60)
    const kanaeruRow=page.locator('.wordList a').first()
    const kanaeruTxt=await kanaeruRow.innerText()
    assert.ok(kanaeruTxt.includes('かなえる')&&kanaeruTxt.includes('Chỉ đọc'),`Unexpected 叶える row: ${kanaeruTxt}`)
    await kanaeruRow.click()
    await page.locator('.gloss').waitFor()
    assert.equal(await page.locator('.lookup').getByRole('link',{name:'Tự nhớ mục này'}).count(),0,'Read-only must not allow practice')
    assert.equal(await page.locator('.lookup .enrollBox').count(),0,'Read-only must not allow SRS enroll')
    await shot(page,'f4-kanaeru-390')
    await page.keyboard.press('Escape')

    // Bài 11 Kanji: 米国 / べいこく / nước Mỹ / nuoc my -> shows matched compound, opens 米 with highlighted 米国, plus 惣菜 read-only
    await page.goto(root+'#/study/jp-l11/lesson-11/act-1/l-1/kanji')
    await page.locator('.letterGrid a, .wordList a').first().waitFor()
    for(const q of ['米国','べいこく','nước Mỹ','nuoc my']){
      await page.locator('input[aria-label="Tìm mục"]').fill(q)
      await page.waitForTimeout(50)
      const hitTxt=await page.locator('.letterGrid a, .wordList a').first().innerText()
      assert.ok(hitTxt.includes('米国')&&hitTxt.includes('べいこく')&&hitTxt.includes('nước Mỹ')&&hitTxt.includes('Từ ghép của 米'),`In-lesson Kanji query ${q} failed: ${hitTxt}`)
    }
    await shot(page,'f4-beikoku-390')
    await page.locator('.letterGrid a, .wordList a').first().click()
    await page.locator('.gloss').waitFor()
    assert.equal((await page.locator('.gloss h2').textContent()).trim(),'米','Detail heading must remain 米')
    assert.equal((await page.locator('.gloss h3').textContent()).trim(),'gạo, Mỹ','Kanji meaning must stay intact')
    assert.equal(await page.locator('[data-matched-compound="true"]').count(),1,'Matched compound 米国 must be highlighted in detail')
    assert.ok((await page.locator('[data-matched-compound="true"]').textContent()).includes('米国'))
    await shot(page,'f4-beikoku-detail-390')
    await page.keyboard.press('Escape')

    // 惣菜 in Bài 11 Kanji tab
    await page.locator('input[aria-label="Tìm mục"]').fill('惣菜')
    await page.waitForTimeout(50)
    await page.locator('.letterGrid a, .wordList a').first().click()
    await page.locator('.gloss').waitFor()
    assert.ok((await page.locator('.gloss').innerText()).includes('そうざい'))
    assert.equal(await page.locator('.lookup .enrollBox').count(),0)
    await page.keyboard.press('Escape')

    // Bài 12 Kanji: 肩 clean detail
    await page.goto(root+'#/study/jp-l12/lesson-12/act-1/l-1/kanji')
    await page.locator('.letterGrid a, .wordList a').first().waitFor()
    await page.locator('input[aria-label="Tìm mục"]').fill('肩')
    await page.locator('.letterGrid a, .wordList a').first().click()
    await page.locator('.gloss').waitFor()
    const kataTxt=await page.locator('.gloss').innerText()
    assert.ok(kataTxt.includes('Hán Việt: Kiên')&&kataTxt.includes('Bộ 130 · 肉')&&kataTxt.includes('8 nét'))
    await page.keyboard.press('Escape')

    // Bài 2 Từ vựng: シェフ (no duplicate katakana, Cụm dùng, first example + expandable 2nd example)
    await page.goto(root+'#/study/jp-l02/lesson-02/act-1/l-1/word')
    await page.locator('.wordList a').first().waitFor()
    await page.locator('input[aria-label="Tìm mục"]').fill('シェフ')
    await page.waitForTimeout(50)
    assert.equal(await page.locator('.wordList a').first().locator('small').count(),0,'シェフ list row must not repeat katakana')
    await page.locator('.wordList a').first().click()
    await page.locator('.gloss').waitFor()
    assert.equal(await page.locator('.gloss .reading').count(),0,'シェフ detail must not repeat katakana')
    const chefDetail=await page.locator('.gloss').innerText()
    assert.ok(chefDetail.includes('Cụm dùng')&&chefDetail.includes('シェフのおすすめ')&&chefDetail.includes('Thêm 1 ví dụ'))
    await shot(page,'f4-chef-390')
    await page.keyboard.press('Escape')

    // Bài 1 Ngữ pháp: ～において／～における (Cách nối -> Ví dụ -> Giải thích -> ✗/✓ Lỗi thường gặp)
    await page.goto(root+'#/study/jp-l01/lesson-01/act-1/l-1/grammar')
    await page.locator('.wordList a').first().waitFor()
    await page.locator('.wordList a').filter({hasText:'において'}).first().click()
    await page.locator('.gloss').waitFor()
    const gramOrder=await page.locator('.gloss').evaluate(el=>{
      const t=el.innerText
      return {
        forms:t.indexOf('Cách nối'),
        examples:t.indexOf('Ví dụ'),
        explain:t.indexOf('Giải thích và lưu ý'),
        mistake:t.indexOf('Lỗi thường gặp'),
        hasSymbols:t.includes('✗')&&t.includes('Tránh dùng')&&t.includes('✓')&&t.includes('Nên dùng')
      }
    })
    assert.ok(gramOrder.forms>0&&gramOrder.examples>gramOrder.forms&&gramOrder.explain>gramOrder.examples&&gramOrder.mistake>gramOrder.explain,`Unexpected grammar section order: ${JSON.stringify(gramOrder)}`)
    assert.equal(gramOrder.hasSymbols,true,'Grammar mistake box must show ✗/✓ symbols and labels')
    await shot(page,'f4-grammar-390')
    await page.keyboard.press('Escape')

    // Bài 1 Tình huống: open 2 phrases in same sentence & return to exact anchor; model hidden until clicked
    await page.goto(root+'#/study/jp-l01/lesson-01/act-1/l-1/scene')
    await page.locator('.scriptLine a').first().waitFor()
    assert.equal(await page.locator('.modelAnswer').count(),0,'Model answer must stay hidden before clicking Xem lời giải')
    await shot(page,'f4-scene-390')
    const firstAnchor=await page.locator('.scriptLine a').nth(0).getAttribute('data-anchor')
    await page.locator('.scriptLine a').nth(0).click()
    await page.locator('.gloss').waitFor()
    await page.keyboard.press('Escape')
    await page.waitForTimeout(80)
    assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-anchor')),firstAnchor,'Closing phrase in scene must return focus to exact anchor')

    // Mobile Hiển thị popover toggles Furigana & Nghĩa Việt consistently
    await page.locator('.displayToggle').click()
    await page.locator('#lesson-display-panel').waitFor()
    await page.locator('#lesson-display-panel').getByRole('switch',{name:'Furigana'}).click()
    await page.locator('#lesson-display-panel').getByRole('switch',{name:'Nghĩa Việt'}).click()
    assert.equal(await page.locator('.scriptLine rt').count(),0,'Furigana OFF must hide ruby in scene')
    assert.equal(await page.locator('.scriptLine p').count(),0,'Nghĩa Việt OFF must hide translations in scene')
    // Turn both back ON
    await page.locator('#lesson-display-panel').getByRole('switch',{name:'Furigana'}).click()
    await page.locator('#lesson-display-panel').getByRole('switch',{name:'Nghĩa Việt'}).click()
    await page.keyboard.press('Escape')
    await ctx.close()
    console.log('PASS F4: 貯/叶える/米国/惣菜/肩/シェフ/において/Tình huống/switches verified')
  }

  // =========================================================================
  // 5. F5: Mutually exclusive Học mới & Tiến độ popovers + Escape focus return + draft preservation
  // =========================================================================
  {
    const {ctx,page}=await newContext({viewport:{width:390,height:844}})
    await openL1VocabFromShelf(page)

    // Open Học mới -> expand Tùy chỉnh -> change Số mục to 3 (unsaved choice!)
    await page.getByRole('button',{name:'Học mới'}).click()
    await page.locator('.journey .sheet').waitFor()
    await page.locator('.journey details.advanced summary').click()
    await page.locator('.journey input[type="number"]').fill('3')

    // Open Tiến độ -> Học mới MUST close immediately! Only 1 open!
    await page.locator('.statsToggle').click()
    await page.locator('#lesson-stats-panel').waitFor()
    assert.equal(await page.locator('.journey .sheet').count(),0,'Opening Tiến độ must close Học mới')
    assert.equal(await page.locator('#lesson-stats-panel').count(),1)
    await shot(page,'f5-stats-single-390')

    // Escape closes Tiến độ and returns focus to statsToggle
    await page.keyboard.press('Escape')
    await page.waitForTimeout(60)
    assert.equal(await page.locator('#lesson-stats-panel').count(),0)
    assert.equal(await page.evaluate(()=>document.activeElement?.classList.contains('statsToggle')),true,'Escape must return focus to Tiến độ trigger')

    // Reopen Học mới -> unsaved choice (size=3) MUST be preserved!
    await page.getByRole('button',{name:'Học mới'}).click()
    await page.locator('.journey .sheet').waitFor()
    assert.equal(await page.locator('.journey input[type="number"]').inputValue(),'3','Reopening Học mới must preserve unsaved choices')
    await shot(page,'f5-journey-single-390')

    // Open Hiển thị -> Học mới closes!
    await page.locator('.displayToggle').click()
    await page.locator('#lesson-display-panel').waitFor()
    assert.equal(await page.locator('.journey .sheet').count(),0,'Opening Hiển thị must close Học mới')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(60)
    assert.equal(await page.locator('#lesson-display-panel').count(),0)
    assert.equal(await page.evaluate(()=>document.activeElement?.classList.contains('displayToggle')),true)
    await ctx.close()
    console.log('PASS F5: Học mới / Tiến độ / Hiển thị strictly mutually exclusive, Escape returns focus, draft preserved')
  }

  // =========================================================================
  // 6. Dark theme, reduced motion, Tab visibility, and Chrome Zoom 125% + 200%
  // =========================================================================
  {
    const {ctx,page}=await newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})
    await openL1VocabFromShelf(page)
    await page.goto(root+'#/settings')
    await page.getByRole('switch',{name:'Giao diện tối'}).click()
    await openL1VocabFromShelf(page)
    assert.equal(await page.locator('.shell.dark').count(),1)
    await assertNoOverflow(page,'Dark 390x844')
    await assertInteractiveHit(page,'.practiceScopeBtn','Dark 390x844 practice button',{minHeight:40})
    const trans=await page.locator('.practiceScopeBtn').evaluate(el=>getComputedStyle(el).transitionDuration)
    assert.equal(trans,'0s','prefers-reduced-motion must disable transitions')
    await page.keyboard.press('Tab')
    await assertFocusedVisible(page,'Dark 390x844 Tab focus')
    await shot(page,'word-dark-390x844')
    await ctx.close()

    for(const [zoomName,factor] of [['125%',1.25],['200%',2.0]]){
      const dir=join(profileRoot,'zoom-'+zoomName.replace('%',''))
      await mkdir(join(dir,'Default'),{recursive:true})
      await writeFile(join(dir,'Default','Preferences'),JSON.stringify({partition:{default_zoom_level:{x:Math.log(factor)/Math.log(1.2)}}}))
      const zctx=await chromium.launchPersistentContext(dir,{
        channel:'chrome',headless:true,viewport:null,serviceWorkers:'block',
        args:['--disable-background-networking','--disable-sync','--window-size=1366,768']
      })
      await zctx.route('**/*',r=>r.request().url().startsWith(root)?r.continue():r.abort())
      try{
        const zp=zctx.pages()[0]??await zctx.newPage()
        await openL1VocabFromShelf(zp)
        assert.ok(Math.abs((await zp.evaluate(()=>devicePixelRatio))-factor)<0.05)
        await assertNoOverflow(zp,'Study zoom '+zoomName)
        await assertInteractiveHit(zp,'.practiceScopeBtn','Study zoom '+zoomName+' practice button',{minHeight:36})
        await assertInteractiveHit(zp,'input[aria-label="Tìm mục"]','Study zoom '+zoomName+' search',{minHeight:36})
      }finally{await zctx.close()}
    }
    console.log('PASS F6-extra: Dark theme, reduced motion, Tab focus, Chrome zoom 125% & 200%')
  }

  if(capture){
    await writeFile(join(captureDir,'metrics.json'),JSON.stringify(metrics,null,2),'utf8')
  }
  assert.deepEqual(failures,[],'Console/page/network errors detected')
  console.log('ALL MOC F CHROME REGRESSION CHECKS PASSED')
}finally{
  if(failures.length)console.error('FAILURES:',failures)
  await browser.close()
  server.close()
  await rm(profileRoot,{recursive:true,force:true,maxRetries:3})
}
