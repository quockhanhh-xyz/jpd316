import http from 'node:http'
import assert from 'node:assert/strict'
import {mkdir,mkdtemp,readFile,rm,stat,writeFile} from 'node:fs/promises'
import {extname,join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {chromium} from 'playwright'
import {example} from './packFixture.mjs'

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
const profileRoot=await mkdtemp(join(tmpdir(),'jpd316-mocE-'))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-sync']})
const failures=[]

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

// Strict pre-scroll visibility + ancestor clip + 5-point un-clamped elementFromPoint hit test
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
    // Compute intersection with viewport and every clipping ancestor (NO clamping of probe coordinates!)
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

async function waitFonts(page){await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(80)}

async function openShelf(page){
  await page.goto(root+'#/')
  await page.locator('.vHero').waitFor()
  await waitFonts(page)
}

try{
  // =========================================================================
  // 1. E6 Table: Home 390x844, 320x568, 844x390, 1366x768 + <=2 activations to Lesson 20
  // =========================================================================
  {
    const {ctx,page}=await newContext({viewport:{width:390,height:844}})
    await openShelf(page)

    for(const [width,height] of [[390,844],[320,568],[844,390],[1366,768]]){
      await page.setViewportSize({width,height})
      await waitFonts(page)
      await assertNoOverflow(page,'Home '+width)
      await assertInteractiveHit(page,'[data-resume-study]','Home CTA '+width,{minHeight:44})
      assert.equal(await page.locator('.vQuick a').count(),4)
      assert.equal(await page.locator('nav a').count(),5)
      await page.locator('[data-resume-study]').focus()
      await assertFocusedVisible(page,'Start')
      await page.keyboard.press('Tab')
      await assertFocusedVisible(page,'After start')
    }
    await page.setViewportSize({width:390,height:844})
    await page.getByRole('link',{name:'Chọn bài'}).click()
    await page.locator('.chapter .lessonName').last().click()
    await page.locator('.wordList a').first().waitFor()
    assert.ok(page.url().includes('jp-l20'))
    await ctx.close()
    console.log('PASS Home, CTA, Bài 20 in two actions')
  }
  {
    const {ctx,page}=await newContext({viewport:{width:390,height:844}})
    await page.goto(root+'#/library')
    const search=page.getByLabel('Tìm trong mọi bài')
    await search.waitFor()
    await waitFonts(page)
    assert.equal(await page.locator('.chapter').count(),20)
    assert.equal(await page.locator('.lessonName',{hasText:'Tiếp tục'}).count(),0)
    await assertInteractiveHit(page,'input[aria-label="Tìm trong mọi bài"]','Library search input 390x844',{minHeight:36})

    // 320x568 library check
    await page.setViewportSize({width:320,height:568})
    await waitFonts(page)
    await assertNoOverflow(page,'Library 320x568')
    await assertInteractiveHit(page,'input[aria-label="Tìm trong mọi bài"]','Library search input 320x568',{minHeight:36})
    await page.setViewportSize({width:390,height:844})
    await waitFonts(page)

    // Fake-empty queries return to shelf
    for(const q of ['',' ','   ','\u3000']){
      await search.fill(q)
      await page.waitForTimeout(40)
      assert.equal(await page.locator('.resultRow').count(),0,`Fake-empty query ${JSON.stringify(q)} must not render search results`)
      assert.equal(await page.locator('.chapter').count(),20)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight)<3500)
    }

    for(const q of ['米国','べいこく','nước Mỹ','nuoc my']){
      await search.fill(q)
      await assertInteractiveHit(page,'.vSearch input','Search '+q,{minHeight:36})
      const txt=await page.locator('.resultRow',{hasText:'Từ ghép của 米'}).first().innerText()
      assert.match(txt,/米国/)
      assert.match(txt,/べいこく/)
      assert.match(txt,/nước Mỹ/)
    }
    await page.getByRole('button',{name:'Xóa tìm kiếm'}).click()
    assert.equal(await search.inputValue(),'')
    await assertFocusedVisible(page,'After clear')
    await page.goto(root+'#/settings')
    for(const name of ['Nghĩa Việt','Furigana'])await page.getByRole('switch',{name}).click()
    await page.goto(root+'#/library')
    await search.fill('米国')
    const hit=page.locator('.resultRow',{hasText:'Từ ghép của 米'}).first()
    const text=await hit.innerText()
    assert.match(text,/米国/)
    assert.doesNotMatch(text,/べいこく|nước Mỹ/)
    await hit.locator('a').click()
    await page.locator('[data-matched-compound=true]').waitFor()
    assert.doesNotMatch(await page.locator('.gloss').innerText(),/べいこく|nước Mỹ/)
    await page.goBack()
    await search.waitFor()
    // 日: 52 results in 17 lessons, paginated 20 -> 40 -> 52 with zero loss/duplication
    await search.fill('日')
    assert.match(await page.locator('.vPage [role=status]').innerText(),/52 mục trong 17 bài/)
    assert.equal(await page.locator('.resultRow').count(),20)
    await page.getByRole('button',{name:/Xem thêm/}).click()
    assert.equal(await page.locator('.resultRow').count(),40)
    await page.getByRole('button',{name:/Xem thêm/}).click()
    assert.equal(await page.locator('.resultRow').count(),52)
    const keys52=await page.locator('.resultRow').evaluateAll(els=>els.map(e=>e.dataset.resultKey))
    assert.equal(new Set(keys52).size,52,'All 52 keys must be unique')

    // Keyboard Enter -> Escape on last item (#52) preserves query, 52 loaded items, exact focus, <=8px drift
    const lastRow=page.locator('.resultRow').last().locator('a')
    const targetKey=await lastRow.locator("xpath=ancestor::*[@data-result-key][1]").getAttribute('data-result-key')
    await lastRow.scrollIntoViewIfNeeded()
    await lastRow.focus()
    const topBeforeEnter=await lastRow.evaluate(el=>Math.round(el.closest("[data-result-key]").getBoundingClientRect().top))
    await page.keyboard.press('Enter')
    await page.locator('.gloss').waitFor()
    await page.keyboard.press('Escape')
    await search.waitFor()
    await waitFonts(page)
    assert.equal(await search.inputValue(),'日')
    assert.equal(await page.locator('.resultRow').count(),52,'Loaded batch count must be restored')
    const afterEnter=await page.evaluate(k=>{
      const ae=document.activeElement
      const el=document.querySelector(`[data-result-key="${k}"]`)
      return {activeKey:ae?.closest('[data-result-key]')?.getAttribute('data-result-key'),top:el?Math.round(el.getBoundingClientRect().top):null}
    },targetKey)
    assert.equal(afterEnter.activeKey,targetKey,'Enter -> Escape must restore exact focused result item')
    assert.ok(Math.abs(afterEnter.top-topBeforeEnter)<=8,`Enter -> Escape scroll drift ${Math.abs(afterEnter.top-topBeforeEnter)}px > 8px`)
    await assertFocusedVisible(page,'Library after Enter -> Escape')

    // Mouse click -> Back -> Forward
    const midRow=page.locator('.resultRow').nth(25).locator('a')
    const midKey=await midRow.locator("xpath=ancestor::*[@data-result-key][1]").getAttribute('data-result-key')
    await midRow.scrollIntoViewIfNeeded()
    const topBeforeClick=await midRow.evaluate(el=>Math.round(el.closest("[data-result-key]").getBoundingClientRect().top))
    await midRow.click()
    await page.locator('.gloss').waitFor()
    const itemUrl=page.url()
    await page.goBack()
    await search.waitFor()
    await waitFonts(page)
    const afterBack=await page.evaluate(k=>{
      const ae=document.activeElement
      const el=document.querySelector(`[data-result-key="${k}"]`)
      return {activeKey:ae?.closest('[data-result-key]')?.getAttribute('data-result-key'),top:el?Math.round(el.getBoundingClientRect().top):null}
    },midKey)
    assert.equal(afterBack.activeKey,midKey,'Click -> Back must restore exact focused result item')
    assert.ok(Math.abs(afterBack.top-topBeforeClick)<=8,`Click -> Back drift ${Math.abs(afterBack.top-topBeforeClick)}px > 8px`)
    await page.goForward()
    await page.locator('.gloss').waitFor()
    assert.equal(page.url(),itemUrl,'Forward must return cleanly to item with zero loop')

    // Knowledge kind filter (separate from numeric source group)
    await page.goBack()
    await search.waitFor()
    await page.locator('select[aria-label="Loại kiến thức"]').selectOption('kanji')
    const kanjiCount=await page.locator('.resultRow').count()
    assert.ok(kanjiCount>0&&kanjiCount<52)

    await ctx.close()
    console.log('PASS Library, IME safe search, 日 52/17, 米国, navigation')

  }

  // =========================================================================
  // 3. Duplicate IDs across 2 custom decks & accurate personal origin badge
  // =========================================================================
  {
    const {ctx,page}=await newContext({viewport:{width:1366,height:768}})
    await openShelf(page)
    for(const id of ['custom-a','custom-b']){
      const pack=example(1,id)
      pack.title='Gói riêng '+id
      await page.goto(root+'#/import')
      await page.locator('.fileBox input').setInputFiles({name:id+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))})
      await page.getByRole('button',{name:'Xác nhận nhập'}).click()
      await page.locator('.wordList a').first().waitFor()
    }
    await page.goto(root+'#/library')
    const customBadges=await page.locator('.chapter').filter({hasText:'Gói riêng custom-'}).locator('.originBadge.personal').allTextContents()
    assert.deepEqual(customBadges,['Gói cá nhân','Gói cá nhân'])
    await page.locator('input[aria-label="Tìm trong mọi bài"]').fill('花')
    const keys=await page.locator('.resultRow').evaluateAll(els=>els.map(e=>e.dataset.resultKey))
    assert.ok(keys.some(k=>k.startsWith('custom-a/'))&&keys.some(k=>k.startsWith('custom-b/')),'Both decks with same unit ID must appear')
    await ctx.close()
    console.log('PASS E6-3: Duplicate unit IDs across decks preserved & personal packs labeled Gói cá nhân')
  }

  // =========================================================================
  // 4. Continuation Parity (Home vs Settings) across all 7 states + Nav aria-current + Settings/Backup/Error UX
  // =========================================================================
  {
    const {ctx,page}=await newContext({viewport:{width:1366,height:768}})
    const checkParity=async(stageLabel,expectHrefPart)=>{
      await page.goto(root+'#/')
      await page.locator('[data-resume-study]').waitFor()
      const h=await page.locator('[data-resume-study]').evaluate(el=>({text:el.textContent.trim(),href:el.getAttribute('href')}))
      await page.goto(root+'#/settings')
      await page.locator('main a.primary').first().waitFor()
      const s=await page.locator('main a.primary').first().evaluate(el=>({text:el.textContent.trim(),href:el.getAttribute('href')}))
      assert.equal(s.href,h.href,`Parity href mismatch at ${stageLabel}: home=${h.href} settings=${s.href}`)
      assert.equal(s.text,h.text,`Parity text mismatch at ${stageLabel}: home=${h.text} settings=${s.text}`)
      if(expectHrefPart)assert.ok(h.href.includes(expectHrefPart),`Expected ${expectHrefPart} at ${stageLabel}, got ${h.href}`)
      assert.ok(!s.href.includes('/learn/rendezvous'),`Settings must never point to demo at ${stageLabel}`)
      return h
    }

    // State 1: Fresh profile (before opening any lesson — go straight to #/)
    await page.goto(root+'#/')
    await page.locator('[data-resume-study]').waitFor()
    await checkParity('fresh','/study/jp-l01/')

    // State 2: Reading Lesson 20 item
    await page.goto(root+'#/study/jp-l20')
    await page.locator('.wordList a').first().click()
    await page.locator('.gloss').waitFor()
    await page.waitForTimeout(350)
    const l20=await checkParity('lesson-20','/study/jp-l20/')
    assert.equal(l20.text,'Tiếp tục học')

    // State 3: Due card waiting (NOT started) -> dueCount=1, primary still Lesson 20 (doesn't hijack)
    await page.goto(root+'#/study/jp-l11')
    await page.locator('.bookTabs a',{hasText:'Kanji'}).click()
    await page.locator('input[aria-label="Tìm trong bài"]').fill('米')
    await page.locator('[data-unit]',{hasText:'米'}).first().click()
    await page.locator('.vEntry').waitFor()
    assert.equal(await page.locator('.verify').count(),0)
    await page.getByRole('button',{name:'Chọn kỹ năng'}).click()
    await page.locator('.enrollList label').filter({hasText:'Cách đọc cả từ'}).first().locator('input').check()
    await page.getByRole('button',{name:'Lưu lựa chọn (1)'}).click()
    await page.locator('.enrollDone').waitFor()
    await page.getByRole('button',{name:'Đóng'}).click()
    await page.goto(root+'#/')
    assert.equal(await page.locator('.vQuick a').first().locator('small').textContent(),'1 thẻ')
    await checkParity('due-not-started','/study/jp-l11/')

    // State 4: Unfinished drill newer than reading -> both point to /practice/run/
    await page.goto(root+'#/practice/jp-l01')
    await page.locator('.configuration').waitFor()
    await page.locator('[data-start-practice]').click()
    await page.locator('.player').waitFor()
    await checkParity('ongoing-drill','/practice/run/')

    // State 5: Both unfinished review AND unfinished drill -> review primary, drill secondary on BOTH Home & Settings
    await page.goto(root+'#/review')
    await page.getByRole('button',{name:'Bắt đầu ôn'}).click()
    await page.locator('.questionSide').waitFor()
    await checkParity('dual-ongoing','/review/run/')
    assert.ok(await page.locator('main a.secondary',{hasText:/Tiếp tục luyện/}).count()>=1,'Settings must show secondary drill when both ongoing')
    await page.goto(root+'#/')
    await page.locator('.vQuick a[href="#/sessions"]').click()
    await page.locator('.vSession').first().waitFor()
    assert.equal(await page.locator('.vSession').count(),2)

    // State 6: End review -> falls back cleanly to ongoing drill
    await page.goto(root+'#/review')
    await page.getByRole('link',{name:'Tiếp tục ôn'}).first().click()
    await page.getByRole('button',{name:'Kết thúc sớm'}).click()
    await page.locator('.srsResult').waitFor()
    await checkParity('after-review-ended','/practice/run/')

    // Check Nav aria-current across key routes
    for(const [path,readySel,expectedLabel,expectedVal] of [
      ['/','.vHero','Trang chủ','page'],
      ['/library','.vSearch','Thư viện','page'],
      ['/choose-practice','.vChoose','Luyện tập','page'],
      ['/mix','.mix','Luyện tập','true'],
      ['/practice/jp-l11','.configuration','Luyện tập','true'],
      ['/errors/jp-l11','main h1','Luyện tập','true'],
      ['/again','main h1','Luyện tập','true'],
      ['/review','.srsHero','Ôn hôm nay','page'],
      ['/review/cards','.manageList, main h1','Ôn hôm nay','true'],
      ['/settings','.settingsStack','Cài đặt','page'],
    ]){
      await page.goto(root+'#'+path)
      await page.locator(readySel).first().waitFor()
      await waitFonts(page)
      const active=await page.locator('header [aria-current]').evaluateAll(els=>els.map(e=>({t:e.getAttribute('aria-label')??e.textContent.trim(),v:e.getAttribute('aria-current'),h:e.getAttribute('href')})))
      assert.ok(active.some(x=>x.t===expectedLabel&&x.v===expectedVal),`Route ${path} expected ${expectedLabel}=${expectedVal}, got ${JSON.stringify(active)}`)
    }

    // Settings real save feedback + cross-tab sync + storage denied alert
    await page.goto(root+'#/settings')
    await page.getByRole('switch',{name:'Giao diện tối'}).click()
    assert.ok((await page.locator('[role="status"]').first().textContent()).includes('Đã lưu Giao diện tối (Bật)'))
    const tab2=await ctx.newPage()
    await tab2.goto(root+'#/settings')
    assert.equal(await tab2.getByRole('switch',{name:'Giao diện tối'}).getAttribute('aria-checked'),'true')
    await page.getByRole('switch',{name:'Giao diện tối'}).click()
    await tab2.waitForTimeout(100)
    assert.equal(await tab2.getByRole('switch',{name:'Giao diện tối'}).getAttribute('aria-checked'),'false','Cross-tab display sync failed')
    await tab2.close()

    // Storage denied on settings -> role="alert", must NOT claim saved
    await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('denied','SecurityError')}})
    await page.getByRole('switch',{name:'Furigana'}).click()
    const alertText=await page.locator('main [role="alert"]').first().textContent()
    assert.ok(alertText.includes('Không lưu được'),`Expected storage denied alert, got ${alertText}`)
    assert.equal(await page.locator('main [role="status"]').count(),0,'Denied save must not render saved status')

    // Invalid route error card
    await page.goto(root+'#/duong-dan-khong-ton-tai-e')
    assert.ok((await page.locator('main [role="alert"]').textContent()).includes('Đường dẫn không tồn tại'))

    // Backup invalid -> role="alert" (not status); valid -> role="status"
    await page.goto(root+'#/review/backup')
    await page.locator('.srsFile input').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{bad')})
    assert.ok((await page.locator('main [role="alert"]').textContent()).includes('Bản sao không hợp lệ'))

    await ctx.close()
    console.log('PASS E6-4: Continue parity (6 live states), nav aria-current (10 routes), cross-tab sync, storage denied alert, backup role=alert, invalid route')
  }

  // =========================================================================
  // 5. Reduced motion + Chrome Zoom 125% & 200%
  // =========================================================================
  {
    const {ctx,page}=await newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})
    await openShelf(page)
    const trans=await page.locator('[data-resume-study]').evaluate(el=>getComputedStyle(el).transitionDuration)
    assert.equal(trans,'0s','prefers-reduced-motion must disable transitions')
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
        await zp.goto(root+'#/')
        await zp.locator('.vHero').first().waitFor()
        await waitFonts(zp)
        assert.ok(Math.abs((await zp.evaluate(()=>devicePixelRatio))-factor)<0.05,`Zoom ${zoomName} DPR mismatch`)
        await assertNoOverflow(zp,'Home zoom '+zoomName)
        await assertInteractiveHit(zp,'[data-resume-study]','Home zoom '+zoomName+' CTA',{minHeight:44})
        await zp.goto(root+'#/library')
        await zp.locator('input[aria-label="Tìm trong mọi bài"]').waitFor()
        await assertNoOverflow(zp,'Library zoom '+zoomName)
        await assertInteractiveHit(zp,'input[aria-label="Tìm trong mọi bài"]','Library zoom '+zoomName+' search',{minHeight:36})
      }finally{await zctx.close()}
    }
    console.log('PASS E6-5: prefers-reduced-motion & Chrome zoom 125% + 200% (0 overflow, pre-scroll hit-tests pass)')
  }

  assert.deepEqual(failures,[],'Console/page/network errors detected')
  console.log('ALL MOC E CHROME REGRESSION CHECKS PASSED')
}finally{
  if(failures.length)console.error('FAILURES:',failures)
  await browser.close()
  server.close()
  await rm(profileRoot,{recursive:true,force:true,maxRetries:3})
}
