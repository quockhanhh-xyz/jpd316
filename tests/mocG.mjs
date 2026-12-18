import http from 'node:http'
import assert from 'node:assert/strict'
import {mkdir,mkdtemp,readFile,rm,stat,writeFile} from 'node:fs/promises'
import {extname,join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {chromium} from 'playwright'
import {DefaultScheduler} from 'ts-fsrs'
import {stores} from './legacy.mjs'
import {parseDates} from '../app/src/scheduler.ts'

const capture=process.argv.includes('--capture')
const captureDir=resolve('local/ux/moc-g/after')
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
const profileRoot=await mkdtemp(join(tmpdir(),'jpd316-mocG-'))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-sync']})
const failures=[]
const metrics={setup:{},mix:{},wb1:{},fsrs:{},flash320:{},guided390:{},fCarryover320:{}}

async function newContext(opts={}){
  const ctx=await browser.newContext({
    acceptDownloads:true,
    timezoneId:'Asia/Ho_Chi_Minh',
    viewport:opts.viewport??{width:1366,height:768},
    reducedMotion:opts.reducedMotion??'no-preference',
    serviceWorkers:'block',
  })
  if(opts.fixedNow){
    await ctx.addInitScript(t=>{window.testTime=t;Date.now=()=>window.testTime},opts.fixedNow)
  }
  await ctx.route('**/*',route=>{
    const r=route.request()
    if(r.url().startsWith('blob:')||r.url().startsWith(root)&&r.method()==='GET')return route.continue()
    failures.push('external '+r.url())
    return route.abort()
  })
  const page=await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>failures.push('pageerror '+e.message))
  page.on('console',m=>{if(m.type()==='error')failures.push('console '+m.text().slice(0,160))})
  return {ctx,page}
}

async function waitReady(page,sel){
  await page.locator(sel).first().waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(70)
}

async function shot(page,name){
  if(capture)await page.screenshot({path:join(captureDir,name+'.png'),animations:'disabled'})
}

async function assertNoOverflow(page,label){
  const info=await page.evaluate(()=>({w:document.documentElement.scrollWidth,vw:window.innerWidth}))
  assert.ok(info.w<=info.vw+1,`[Overflow] ${label}: scrollWidth=${info.w} > innerWidth=${info.vw}`)
}

// Strict pre-scroll visibility + ancestor clip intersection + 5-point un-clamped elementFromPoint
async function assertHit(page,selector,label,{minHeight=44,minWidth=44,index=0}={}){
  const res=await page.evaluate(({sel,idx,minH,minW})=>{
    const el=[...document.querySelectorAll(sel)][idx]
    if(!el)return {ok:false,why:`missing ${sel}[${idx}]`}
    const st=getComputedStyle(el)
    if(st.display==='none'||st.visibility==='hidden'||Number(st.opacity)===0)return {ok:false,why:'hidden style'}
    const r=el.getBoundingClientRect()
    if(r.width<minW||r.height<minH)return {ok:false,why:`size ${Math.round(r.width)}x${Math.round(r.height)} < ${minW}x${minH}`}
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
      if(x<0||y<0||x>=window.innerWidth||y>=window.innerHeight){
        return {ok:false,why:`point ${name}(${Math.round(x)},${Math.round(y)}) outside viewport`}
      }
      const hit=document.elementFromPoint(x,y)
      if(!hit||(hit!==el&&!el.contains(hit))){
        return {ok:false,why:`point ${name}(${Math.round(x)},${Math.round(y)}) hit ${hit?.tagName}.${hit?.className} instead of ${el.tagName}.${el.className}`}
      }
    }
    return {ok:true,top:Math.round(r.top),bottom:Math.round(r.bottom),width:Math.round(r.width),height:Math.round(r.height),text:el.textContent?.trim()}
  },{sel:selector,idx:index,minH:minHeight,minW:minWidth})
  assert.ok(res.ok,`[HitTest FAILED] ${label}: ${res.why}`)
  return res
}

async function discoverDecks(page){
  await page.goto(root+'#/')
  await waitReady(page,'.chapter')
  const hrefs=await page.evaluate(()=>[...document.querySelectorAll('.chapter .lessonName')].map(a=>a.getAttribute('href')||''))
  const ids=hrefs.map(h=>h.match(/#\/study\/([^/]+)/)?.[1]||'').filter(Boolean)
  assert.equal(ids.length,20,'Pages bundle 12.0 must expose 20 lessons')
  return {l1:ids[0],l11:ids[10],l20:ids[19],all:ids}
}

async function openWb1Handoff(page,l1){
  await page.goto(root+`#/study/${l1}`)
  await waitReady(page,'.bookTabs')
  await page.locator('.bookTabs a',{hasText:'Từ vựng'}).click()
  await waitReady(page,'.sourcePrimary')
  await page.locator('.sourcePrimary').selectOption('w')
  await page.waitForTimeout(50)
  if(await page.locator('.filterFields select[aria-label="Nhóm"]').isVisible()){
    await page.locator('.filterFields select[aria-label="Nhóm"]').selectOption('1')
  }else{
    await page.locator('.filterTriggerBtn').click()
    if(await page.locator('.filterSheet[open]').count()){
      await page.locator('.filterSheet select[aria-label="Nhóm"]').selectOption('1')
      await page.getByRole('button',{name:'Áp dụng'}).click()
    }else{
      await waitReady(page,'.filterFields select[aria-label="Nhóm"]')
      await page.locator('.filterFields select[aria-label="Nhóm"]').selectOption('1')
    }
  }
  await page.waitForTimeout(80)
  return page
}

try{
  const sizes=[[1366,768],[390,844],[360,800],[320,568]]

  // === BLOCK 1: G2 Setup (Bài 1, Mix, WB1 Handoff) + F carry-over 320px button >= 44px ===
  {
    const {ctx,page}=await newContext()
    const {l1}=await discoverDecks(page)

    // 1A. Bài 1 default Setup at all 4 viewports
    for(const [w,h] of sizes){
      await page.setViewportSize({width:w,height:h})
      await page.goto(root+`#/practice/${l1}`)
      await waitReady(page,'.configuration')
      await page.evaluate(()=>window.scrollTo(0,0))
      const avail=(await page.locator('.availability').first().textContent())?.trim()||''
      assert.ok(avail.includes('129 mục · 4 hoạt động · 248 câu khả dụng'),`Expected 129+4 breakdown at ${w}x${h}, got: ${avail}`)
      assert.ok(!avail.includes('133 mục kiến thức'),'Must not merge 129 items + 4 stories into 133')
      const hit=await assertHit(page,'[data-start-practice]',`Setup Bài 1 ${w}x${h}`)
      assert.equal(hit.text,'Bắt đầu 5 câu')
      await assertNoOverflow(page,`Setup Bài 1 ${w}x${h}`)
      metrics.setup[`${w}x${h}`]=hit
      if(w===1366||w===390||w===320)await shot(page,`setup-bai01-${w}x${h}`)
    }

    // Mobile mode picker dialog at 320x568: open, check 5 modes, Escape returns focus
    await page.setViewportSize({width:320,height:568})
    await page.locator('.modeChangeBtn').click()
    await waitReady(page,'.modePickerDialog[open]')
    assert.equal(await page.locator('.modePickerOption').count(),5,'Mobile mode picker must expose all 5 modes')
    await page.keyboard.press('Escape')
    await page.locator('.modePickerDialog[open]').waitFor({state:'detached'})
    assert.ok(await page.evaluate(()=>document.activeElement?.classList.contains('modeChangeBtn')),'Escape must return focus to modeChangeBtn')

    // 1B. Multi-lesson /mix at all 4 viewports + units + Quick Exam protection
    for(const [w,h] of sizes){
      await page.setViewportSize({width:w,height:h})
      await page.goto(root+'#/mix')
      await waitReady(page,'.mixLaunch')
      await page.evaluate(()=>window.scrollTo(0,0))
      const hit=await assertHit(page,'[data-start-practice]',`Mix default ${w}x${h}`)
      assert.equal(hit.text,'Bắt đầu 10 câu')
      await assertNoOverflow(page,`Mix default ${w}x${h}`)
      metrics.mix[`${w}x${h}`]=hit
      if(w===390||w===320)await shot(page,`mix-${w}x${h}`)
    }

    // Verify /mix cards & match units + no raw candidate edges labeled as pairs
    await page.setViewportSize({width:390,height:844})
    await page.locator('.mixFilters select').first().selectOption('cards')
    await page.waitForTimeout(80)
    assert.equal(await page.locator('select[aria-label="Số thẻ"]').count(),1,'Cards mode must label Số thẻ')
    assert.ok((await page.locator('[data-start-practice]').textContent()).includes('Học 10 thẻ'))
    await page.locator('.mixFilters select').first().selectOption('match')
    await page.waitForTimeout(80)
    assert.equal(await page.locator('select[aria-label="Số cặp"]').count(),1,'Match mode must label Số cặp')
    assert.ok((await page.locator('[data-start-practice]').textContent()).includes('Ghép 6 cặp'))
    const mixMatchStatus=(await page.locator('.mixLaunch [role=status]').textContent())||''
    assert.ok(mixMatchStatus.includes('6 cặp ghép được (từ ')&&mixMatchStatus.includes('ứng viên)'),'Match status must separate matchable pairs from raw candidate edges')

    // Quick Exam 20/50 protection when narrowed to 01-05 + Workbook
    await page.getByRole('button',{name:'01–05'}).click()
    await page.locator('.mixFilters select[aria-label="Nguồn"]').selectOption('w')
    await page.waitForTimeout(80)
    assert.ok((await page.locator('.mixScopePill').textContent()).includes('5/20 bài'))
    await page.getByRole('button',{name:'Đề nhanh · 20 câu'}).click()
    await waitReady(page,'.quickExamConfirm')
    // Cancel keeps 5/20 + Workbook intact
    await page.getByRole('button',{name:'Giữ cấu hình cũ'}).click()
    assert.equal(await page.locator('.quickExamConfirm').count(),0)
    assert.ok((await page.locator('.mixScopePill').textContent()).includes('5/20 bài'))
    assert.equal(await page.locator('.mixFilters select[aria-label="Nguồn"]').inputValue(),'w')
    // Confirm applies 20/20 AND allows undo back to 5/20 + Workbook
    await page.getByRole('button',{name:'Đề nhanh · 20 câu'}).click()
    await waitReady(page,'.quickExamConfirm')
    await page.getByRole('button',{name:'Áp dụng đề 20 câu'}).click()
    await waitReady(page,'.quickExamRestorable')
    assert.ok((await page.locator('.mixScopePill').textContent()).includes('20/20 bài'))
    await page.getByRole('button',{name:'Quay lại cấu hình trước'}).click()
    assert.ok((await page.locator('.mixScopePill').textContent()).includes('5/20 bài'))
    assert.equal(await page.locator('.mixFilters select[aria-label="Nguồn"]').inputValue(),'w')

    // 1C. F carry-over 320x568 .practiceScopeBtn height >= 44px while listTop <= 285 and fullRows >= 3
    await page.setViewportSize({width:320,height:568})
    await page.goto(root+`#/study/${l1}`)
    await waitReady(page,'.bookTabs')
    await page.locator('.bookTabs a',{hasText:'Từ vựng'}).click()
    await waitReady(page,'.wordList a')
    const f320=await page.evaluate(()=>{
      const btn=document.querySelector('.practiceScopeBtn')
      const list=document.querySelector('.listScroll')
      const br=btn?.getBoundingClientRect()
      const lr=list?.getBoundingClientRect()
      const rows=[...document.querySelectorAll('.wordList a')].filter(el=>{const r=el.getBoundingClientRect();return lr&&r.top>=lr.top-1&&r.bottom<=Math.min(lr.bottom,window.innerHeight)+1}).length
      return {btnH:br?Math.round(br.height):0,listTop:lr?Math.round(lr.top):999,fullRows:rows}
    })
    assert.ok(f320.btnH>=44,`320x568 .practiceScopeBtn height ${f320.btnH} < 44`)
    assert.ok(f320.listTop<=285,`320x568 listTop ${f320.listTop} > 285`)
    assert.ok(f320.fullRows>=3,`320x568 fullRows ${f320.fullRows} < 3`)
    metrics.fCarryover320=f320

    // 1D. WB1 handoff at all 4 viewports + 5-mode table + ID verification in IndexedDB + paused filtered resume separation
    for(const [w,h] of sizes){
      await page.setViewportSize({width:w,height:h})
      await openWb1Handoff(page,l1)
      await page.locator('.practiceScopeBtn').click()
      await waitReady(page,'.configuration')
      await page.evaluate(()=>window.scrollTo(0,0))
      const hit=await assertHit(page,'[data-start-practice]',`WB1 handoff ${w}x${h}`)
      assert.equal(hit.text,'Bắt đầu 5 câu')
      await assertNoOverflow(page,`WB1 handoff ${w}x${h}`)
      metrics.wb1[`${w}x${h}`]=hit
      if(w===390||w===320)await shot(page,`setup-wb1-${w}x${h}`)
    }

    // Verify all 5 modes on WB1 handoff (desktop 1366x768)
    await page.setViewportSize({width:1366,height:768})
    await openWb1Handoff(page,l1)
    await page.locator('.practiceScopeBtn').click()
    await waitReady(page,'.configuration')
    for(const [modeLabel,expectedAvail,expectedBtn] of [
      ['Học có hướng dẫn','7 câu khả dụng','Bắt đầu 5 câu'],
      ['Thẻ ghi nhớ','3 thẻ khả dụng','Học 3 thẻ'],
      ['Luyện viết','4 câu khả dụng','Bắt đầu 4 câu'],
      ['Ghép cặp','3 cặp khả dụng','Ghép 3 cặp'],
      ['Kiểm tra tổng hợp','7 câu khả dụng','Bắt đầu 5 câu'],
    ]){
      await page.locator('.modeList button',{hasText:modeLabel}).click()
      await page.waitForTimeout(50)
      assert.ok((await page.locator('.availability').textContent()).includes(expectedAvail),`WB1 ${modeLabel} avail`)
      assert.equal((await page.locator('[data-start-practice]').textContent()).trim(),expectedBtn,`WB1 ${modeLabel} CTA`)
    }
    // Start WB1 Guided run -> check saved IDs in IndexedDB -> Pause -> confirm resumeRunCard distinguishes filtered run vs new Cả bài setup
    await page.locator('.modeList button',{hasText:'Học có hướng dẫn'}).click()
    await page.locator('[data-start-practice]').click()
    await waitReady(page,'.questionCard')
    const snap1=await stores(page)
    const wbRun=snap1.runs.find(r=>r.stage!=='done')
    assert.ok(wbRun&&wbRun.questions.length===5,'WB1 guided run must save 5 questions')
    assert.ok(new Set(wbRun.questions.map(q=>q.itemId)).size<=3,'WB1 questions must stay within the 3 trainable WB1 items')
    await page.getByRole('link',{name:'Tạm dừng'}).click()
    await waitReady(page,'.resumeRunCard')
    const resumeCardText=(await page.locator('.resumeRunCard').textContent())||''
    assert.ok(resumeCardText.includes('Phạm vi riêng · 3 mục'),'Resume card must display paused WB1 filtered scope')
    assert.ok(resumeCardText.includes('Tiếp tục · câu 1/5'),'Resume card must display exact resume progress')
    assert.ok((await page.locator('.setupScopeLine').textContent()).includes('Cả bài'),'New setup below must explicitly show Cả bài')
    await ctx.close()
    console.log('PASS G2: above-the-fold Setup (Bai 1, Mix, WB1) across 4 viewports, 129+4 count, Mix units & Quick Exam guard, WB1 5 modes + IDs')
  }

  // === BLOCK 2: G3 Five modes + Results + ErrorBook + Zero SRS mutation ===
  {
    const {ctx,page}=await newContext()
    const {l1}=await discoverDecks(page)

    // 2A. Guided story collapsed speaker labels at 390x844
    await page.setViewportSize({width:390,height:844})
    await page.goto(root+`#/practice/${l1}`)
    await waitReady(page,'.configuration')
    await page.locator('.configuration select').last().selectOption('story')
    await page.locator('[data-start-practice]').click()
    await waitReady(page,'.questionCard')
    const guidedInfo=await page.evaluate(()=>({
      speakers:[...document.querySelectorAll('.dialogueExtract .dialogueSpeaker')].map(el=>el.textContent?.trim()),
      lines:[...document.querySelectorAll('.dialogueExtract .dialogueLines p')].length,
      height:Math.round(document.querySelector('.dialogueExtract')?.getBoundingClientRect().height||0)
    }))
    assert.equal(guidedInfo.speakers.length,1,'Consecutive identical speaker Đọc thông báo must collapse to 1 header')
    assert.ok(guidedInfo.lines>=2,'All Japanese lines must be preserved')
    metrics.guided390=guidedInfo
    await shot(page,'guided-dialogue-390x844')
    // Complete guided question 1 then finish or pause; let's finish all 5 quickly via skip so no draft blocks next tests
    for(let i=0;i<5;i++){
      if(await page.locator('.reportPage').count())break
      await page.getByRole('button',{name:'Bỏ qua'}).click()
      await waitReady(page,'.explanation')
      await page.locator('.questionCard .drillActions .primary').click()
      await page.waitForTimeout(80)
    }
    await waitReady(page,'.reportPage')

    // 2B. Free Flashcards at 320x568: BOTH Chưa nhớ & Đã nhớ visible & 5-pt hit-testable simultaneously after flip
    await page.setViewportSize({width:320,height:568})
    await page.goto(root+`#/practice/${l1}`)
    await waitReady(page,'.configuration')
    await page.locator('.modeChangeBtn').click()
    await waitReady(page,'.modePickerDialog[open]')
    await page.locator('.modePickerOption',{hasText:'Thẻ ghi nhớ'}).click()
    await page.locator('[data-start-practice]').click()
    await waitReady(page,'.flashFace')
    await page.getByRole('button',{name:'Lật thẻ'}).click()
    await waitReady(page,'.backFace')
    const missedHit=await assertHit(page,'.flashRateRow button:first-child','Flashcard 320 Chưa nhớ')
    const knownHit=await assertHit(page,'.flashRateRow button:nth-child(2)','Flashcard 320 Đã nhớ')
    assert.equal(missedHit.text,'Chưa nhớ')
    assert.equal(knownHit.text,'Đã nhớ')
    metrics.flash320={missed:missedHit,known:knownHit}
    await assertNoOverflow(page,'Flashcard back 320x568')
    await shot(page,'flash-back-320x568')
    await page.locator('.flashRateRow button:nth-child(2)').click()
    await page.getByRole('button',{name:'Kết thúc'}).click()
    await waitReady(page,'.summaryBox')
    assert.ok((await page.locator('.summaryBox h1').textContent()).includes('Tự đánh giá · 1/5 đã nhớ'))

    // 2C. Write mode at 320x568: IME Enter does not submit, draft persists on reload, grade works
    await page.goto(root+`#/practice/${l1}`)
    await waitReady(page,'.configuration')
    await page.locator('.modeChangeBtn').click()
    await waitReady(page,'.modePickerDialog[open]')
    await page.locator('.modePickerOption',{hasText:'Luyện viết'}).click()
    await page.locator('[data-start-practice]').click()
    await waitReady(page,'.response input')
    const inputEl=page.locator('.response input')
    await inputEl.evaluate(el=>{
      el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))
      el.value='てすと'
      el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true}))
      el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}))
    })
    assert.equal(await page.locator('.explanation').count(),0,'IME Enter must not submit Write question')
    await inputEl.fill('あああ')
    await page.waitForTimeout(160)
    await page.reload()
    await waitReady(page,'.response input')
    assert.equal(await page.locator('.response input').inputValue(),'あああ','Draft must survive reload')
    await page.getByRole('button',{name:'Kiểm tra'}).click()
    await waitReady(page,'.explanation')
    await assertNoOverflow(page,'Write graded 320x568')
    // Pause and check ErrorBook uses "Loại kiến thức" label
    await page.goto(root+`#/errors/${l1}`)
    await waitReady(page,'.errorTools')
    assert.equal(await page.locator('.errorTools select[aria-label="Loại kiến thức"]').count(),1,'ErrorBook must label Loại kiến thức')

    // 2D. Match mode at 320x568: balanced 2 cols, line-break: strict on Japanese buttons (no orphaned ー), complete round
    await page.goto(root+`#/practice/${l1}`)
    await waitReady(page,'.configuration')
    await page.locator('.modeChangeBtn').click()
    await waitReady(page,'.modePickerDialog[open]')
    await page.locator('.modePickerOption',{hasText:'Ghép cặp'}).click()
    await page.locator('[data-start-practice]').click()
    if(await page.locator('.configuration .callout').count())await page.locator('[data-start-practice]').click()
    await waitReady(page,'.pairGrid')
    const matchCss=await page.evaluate(()=>{
      const btn=document.querySelector('.pairGrid button[lang="ja"]')
      return btn?getComputedStyle(btn).lineBreak:''
    })
    assert.equal(matchCss,'strict','Japanese Match buttons must enforce line-break: strict to prevent orphaned ー')
    await assertNoOverflow(page,'Match 320x568')
    await shot(page,'match-320x568')
    const runMatch=(await stores(page)).runs.find(r=>r.filter.mode==='match'&&r.stage!=='done')
    for(const key of runMatch.pairLeft){
      await page.locator('.pairGrid > div:first-child button').nth(runMatch.pairLeft.indexOf(key)).click()
      await page.locator('.pairGrid > div:last-child button').nth(runMatch.pairRight.indexOf(key)).click()
    }
    await page.getByRole('button',{name:'Xem kết quả'}).click()
    await waitReady(page,'.summaryBox')

    // 2E. Exam mode mobile 390x844: collapsible map + blank confirm + ZERO SRS mutation across all 5 modes!
    await page.setViewportSize({width:390,height:844})
    await page.goto(root+`#/practice/${l1}`)
    await waitReady(page,'.configuration')
    await page.locator('.modeChangeBtn').click()
    await waitReady(page,'.modePickerDialog[open]')
    await page.locator('.modePickerOption',{hasText:'Kiểm tra tổng hợp'}).click()
    await page.locator('[data-start-practice]').click()
    if(await page.locator('.configuration .callout').count())await page.locator('[data-start-practice]').click()
    await waitReady(page,'.examMapBar')
    await page.locator('.examMapToggle').click()
    await waitReady(page,'.examMapBody.isOpen .jump button')
    await page.locator('.examMapBody .jump button').nth(2).click()
    await page.getByText('Câu 3 / 5').waitFor()
    await page.locator('.examSubmitBtn').click()
    await waitReady(page,'.confirmExam')
    assert.ok((await page.locator('.confirmExam').textContent()).includes('Còn 5 câu bỏ trống'))
    await page.getByRole('button',{name:'Xác nhận nộp'}).click()
    await waitReady(page,'.summaryBox')
    assert.ok(await page.getByRole('button',{name:'Xem lại 5 câu bỏ trống'}).count()===1)

    const afterFree=await stores(page)
    assert.equal(afterFree.cardStates.length,0,'Free practice across all 5 modes must NEVER create SRS cardStates')
    assert.equal(afterFree.reviewEvents.length,0,'Free practice across all 5 modes must NEVER create SRS reviewEvents')
    await ctx.close()
    console.log('PASS G3: Guided collapsed speaker, Flashcard 320 2-button fit, Write IME/draft, Match strict line-break, Exam mobile map, 0 SRS mutation')
  }

  // === BLOCK 3: G4 Empty Today/Manage, Switches OFF, Settings confirm + G5 FSRS 4-button dock, drift <= 2px, Help modal, Undo, Focus, Interval parity ===
  {
    const fixedNow=Date.parse('2026-12-18T02:00:00.000Z')
    const {ctx,page}=await newContext({fixedNow})
    const {l11}=await discoverDecks(page)

    // 3A. Empty #/review & empty #/review/cards at 390x844
    await page.setViewportSize({width:390,height:844})
    await page.goto(root+'#/review')
    await waitReady(page,'.srsEmptyHero')
    assert.equal(await page.locator('.srsBars').count(),0,'Empty #/review must hide empty 7-day forecast')
    assert.equal(await page.locator('.queueCard').count(),0,'Empty #/review must hide 0-filled queue cards')
    await assertNoOverflow(page,'Empty review 390x844')
    await shot(page,'empty-review-390x844')

    await page.goto(root+'#/review/cards')
    await waitReady(page,'.srsEmptyManage')
    assert.equal(await page.locator('.srsFilters').count(),0,'Empty Manage Cards must not show noisy filter boxes')
    assert.ok((await page.locator('.srsEmptyManage').textContent()).includes('Chưa có thẻ nào trong lịch ôn'))
    await assertNoOverflow(page,'Empty manage 390x844')
    await shot(page,'empty-manage-390x844')

    // 3B. Settings save feedback banner
    await page.goto(root+'#/review/settings')
    await waitReady(page,'.reviewPrefs')
    await page.getByRole('button',{name:'Lưu cài đặt'}).click()
    await waitReady(page,'.srsHero')
    assert.ok((await page.locator('[role="status"]').first().textContent()).includes('Đã lưu cài đặt'))

    // 3C. Enroll Bài 11 米 (米国: Cách đọc cả từ + Nghĩa chữ Kanji)
    await page.setViewportSize({width:1366,height:768})
    await page.goto(root+`#/study/${l11}`)
    await waitReady(page,'.bookTabs')
    await page.locator('.bookTabs a',{hasText:'Kanji'}).click()
    await waitReady(page,'.sourcePane')
    await page.locator('.studySearchWrap input').fill('米国')
    await page.locator('[data-unit]').first().click()
    await waitReady(page,'.gloss')
    await page.locator('[data-item] .verify summary').click()
    await page.locator('[data-item] .verify .secondary').first().click()
    await page.locator('[data-item] .verify .secondary').waitFor({state:'detached'})
    await page.getByRole('button',{name:'Đưa vào lịch ôn'}).click()
    await waitReady(page,'.enrollList')
    await page.locator('.enrollList label').filter({hasText:'Cách đọc cả từ'}).first().locator('input').check()
    await page.locator('.enrollList label').filter({hasText:'Âm trong từ ghép'}).first().locator('input').check()
    await page.getByRole('button',{name:'Lưu lựa chọn (2)'}).click()
    await waitReady(page,'.enrollDone')

    // 3D. Manage Cards with BOTH switches OFF at 390x844: raw t.why collapsed inside <details class="sourceWhy">
    await page.setViewportSize({width:390,height:844})
    await page.evaluate(()=>localStorage.setItem('jpd316:display',JSON.stringify({dark:false,vi:false,ruby:false})))
    await page.goto(root+'#/review/cards')
    await page.reload()
    await waitReady(page,'.managed')
    // Search input must be FIRST inside .srsFilters and clear returns focus
    await page.locator('.srsFilters [aria-label="Tìm kiếm"]').fill('zzzz-not-found')
    await waitReady(page,'.srsEmptyFiltered')
    assert.ok((await page.locator('.srsEmptyFiltered').textContent()).includes('Không có thẻ phù hợp'))
    await page.locator('.srsFilters [aria-label="Xóa tìm kiếm"]').click()
    assert.ok(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')==='Tìm kiếm'),'Clear search must return focus to search input')
    await waitReady(page,'.managed')
    const readingCard=page.locator('.managed').filter({hasText:'Cách đọc cả từ'}).first()
    await readingCard.locator('summary').first().click()
    await readingCard.locator('.sourceWhy').waitFor()
    const collapsedText=await readingCard.innerText()
    assert.ok(!collapsedText.includes('nước Mỹ'),'With both switches OFF, raw Vietnamese meaning must NOT show before expanding Giải thích nguồn')
    assert.ok(!collapsedText.includes('米国（べいこく）'),'With both switches OFF, raw furigana/why must NOT show before expanding Giải thích nguồn')
    await shot(page,'manage-off-390x844')
    await readingCard.locator('.sourceWhy summary').click()
    assert.ok((await readingCard.innerText()).includes('nước Mỹ'),'Expanding Giải thích nguồn must reveal untouched source explanation')
    await page.evaluate(()=>localStorage.setItem('jpd316:display',JSON.stringify({dark:false,vi:true,ruby:true})))

    // 3E. FSRS Review Session: 4/4 rating buttons visible & 5-pt hit-testable BEFORE scroll across 320, 360, 390, 1366, 844x390
    //     BOTH right after flip AND after opening Ví dụ và giải thích, with drift <= 2 CSS px!
    await page.goto(root+'#/review')
    await page.reload()
    await waitReady(page,'.srsHero')
    await page.getByRole('button',{name:'Bắt đầu ôn'}).click()
    await waitReady(page,'.questionSide')

    // Front face must not leak answer or learn links
    assert.equal(await page.locator('rt,ruby,.srsAnswer,.srsRatings,a[href*="learn"]').count(),0,'Front face must not leak answer/ruby/links')
    await page.getByRole('button',{name:'Hiện đáp án'}).click()
    await waitReady(page,'.srsRatings')

    // Verify D1 answer/meaning preserved
    const ansText=(await page.locator('.srsAnswer').innerText())||''
    assert.ok(ansText.includes('べいこく')||ansText.includes('べい'),'Answer must match skill')
    assert.ok(ansText.includes('nước Mỹ'),'Sub-meaning must be nước Mỹ for 米国')

    // Verify FSRS interval predictions match DefaultScheduler natively
    const snapBeforeGrade=await stores(page)
    const activeSess=snapBeforeGrade.reviewSessions.find(s=>!s.ended)
    const activeCard=snapBeforeGrade.cardStates.find(c=>c.id===activeSess.current)
    const native=await DefaultScheduler()
    const mem=JSON.parse(JSON.stringify(activeCard.card),parseDates)
    const expectedDue=[...native.preview({card:mem,now:new Date(fixedNow)})].map(x=>x.card.dueAt.toISOString())
    const renderedDue=await page.evaluate(()=>[...document.querySelectorAll('.srsRatings time')].map(t=>t.dateTime))
    assert.deepEqual(renderedDue,expectedDue,'All 4 rating buttons must match real ts-fsrs preview dueAt timestamps')

    const fsrsSizes=[[320,568],[360,800],[390,844],[1366,768],[844,390]]
    for(const [w,h] of fsrsSizes){
      await page.setViewportSize({width:w,height:h})
      await page.evaluate(()=>{window.scrollTo(0,0);document.querySelector('.srsCardBody')?.scrollTo(0,0)})
      await page.waitForTimeout(70)
      await assertNoOverflow(page,`FSRS flip ${w}x${h}`)

      const beforeHits=[]
      for(let i=0;i<4;i++){
        beforeHits.push(await assertHit(page,'.srsRatings button',`FSRS flip ${w}x${h} btn[${i}]`,{index:i,minHeight:44,minWidth:44}))
      }
      if(w===320||w===390||w===1366)await shot(page,`fsrs-flip-${w}x${h}`)

      // Open Ví dụ và giải thích -> 4/4 buttons STILL pass 5-pt hit-test & drift <= 2 CSS px!
      const more=page.locator('.srsMore')
      await more.locator('summary').click()
      await page.waitForTimeout(70)
      const afterHits=[]
      for(let i=0;i<4;i++){
        afterHits.push(await assertHit(page,'.srsRatings button',`FSRS expand ${w}x${h} btn[${i}]`,{index:i,minHeight:44,minWidth:44}))
      }
      const maxDrift=Math.max(...beforeHits.map((b,i)=>Math.max(Math.abs(b.top-afterHits[i].top),Math.abs(b.bottom-afterHits[i].bottom))))
      assert.ok(maxDrift<=2,`FSRS ${w}x${h} rating button drift ${maxDrift}px > 2px when expanding Ví dụ và giải thích`)
      if(w===320||w===390)await shot(page,`fsrs-expand-${w}x${h}`)
      await more.locator('summary').click()
      await page.waitForTimeout(40)
      metrics.fsrs[`${w}x${h}`]={beforeTop:beforeHits[0].top,afterTop:afterHits[0].top,maxDrift,visibleCount:4}
    }

    // 3F. Cách chấm modal dialog at 320x568: blocks key 1, Escape closes modal FIRST & returns focus to Cách chấm
    await page.setViewportSize({width:320,height:568})
    await page.locator('.srsHelpBtn').click()
    await waitReady(page,'.srsHelpDialog[open]')
    await shot(page,'fsrs-help-modal-320x568')
    await page.keyboard.press('1')
    await page.waitForTimeout(80)
    assert.equal((await stores(page)).reviewEvents.length,0,'Key 1 while Cách chấm modal open must NOT grade card')
    await page.keyboard.press('Escape')
    await page.locator('.srsHelpDialog[open]').waitFor({state:'detached'})
    assert.ok(page.url().includes('/review/run/'),'First Escape must close Cách chấm modal, NOT pause session')
    assert.ok(await page.evaluate(()=>document.activeElement?.classList.contains('srsHelpBtn')),'Escape must return focus to Cách chấm button')
    for(let i=0;i<4;i++){
      await assertHit(page,'.srsRatings button',`FSRS after-help 320 btn[${i}]`,{index:i,minHeight:44,minWidth:44})
    }

    // 3G. Dark mode check on FSRS 390x844
    await page.setViewportSize({width:390,height:844})
    await page.getByRole('button',{name:'Chế độ tối'}).click()
    await waitReady(page,'.dark .srsRatings')
    for(let i=0;i<4;i++){
      await assertHit(page,'.srsRatings button',`FSRS dark 390 btn[${i}]`,{index:i,minHeight:44,minWidth:44})
    }
    await shot(page,'fsrs-dark-390x844')
    await page.getByRole('button',{name:'Chế độ sáng'}).click()

    // 3H. Grade -> Undo -> Re-grade -> Finish -> Completion h1 focused ONCE -> Reload does NOT hijack focus
    await page.getByRole('button',{name:'Nhớ',exact:true}).click()
    await waitReady(page,'.questionSide')
    await page.keyboard.press('Control+z')
    await waitReady(page,'.answerSide')
    await page.getByRole('button',{name:'Dễ',exact:true}).click()
    await waitReady(page,'.questionSide')
    await page.getByRole('button',{name:'Hiện đáp án'}).click()
    await waitReady(page,'.srsRatings')
    await page.getByRole('button',{name:'Nhớ',exact:true}).click()
    await waitReady(page,'.srsResult')

    const focusAfterEnd=await page.evaluate(()=>({
      tag:document.activeElement?.tagName,
      inResult:!!document.activeElement?.closest('.srsResult'),
      h1:document.querySelector('.srsResult h1')?.textContent?.trim()
    }))
    assert.equal(focusAfterEnd.tag,'H1','Completion must move focus to .srsResult h1')
    assert.equal(focusAfterEnd.inResult,true)
    assert.equal(focusAfterEnd.h1,'Đã ôn 2 thẻ · 2 lượt')
    metrics.fsrs.completionFocus=focusAfterEnd
    await shot(page,'fsrs-result-390x844')

    // Reload result page -> must NOT steal focus onto h1, and effective events = 2 (total events = 4 including undone + undo)
    await page.reload()
    await waitReady(page,'.srsResult')
    const focusAfterReload=await page.evaluate(()=>document.activeElement?.tagName)
    assert.notEqual(focusAfterReload,'H1','Reloading ended review must NOT hijack focus onto h1')
    const finalStores=await stores(page)
    assert.equal(finalStores.reviewEvents.length,4,'Audit log must keep grade + undo + regrade + grade2 = 4 records')
    const undoneTargets=new Set(finalStores.reviewEvents.filter(e=>e.type==='undo').map(e=>e.target))
    const eff=finalStores.reviewEvents.filter(e=>e.type==='grade'&&!undoneTargets.has(e.id))
    assert.equal(eff.length,2,'Exactly 2 effective grade events after undo + regrade')

    // 3I. Zoom 200% (simulated 683x384 / 1024x768) + reduced motion sanity check
    await page.setViewportSize({width:1024,height:768})
    await page.goto(root+'#/review')
    await waitReady(page,'.srsHero')
    await assertNoOverflow(page,'Review 1024x768')

    await ctx.close()
    console.log('PASS G4 & G5: Empty states, switches OFF sourceWhy, 4/4 FSRS buttons <=2px drift across 5 viewports, Help modal, Undo, Completion focus, interval parity')
  }

  // === BLOCK 4: Reduced motion + 200% zoom viewport (683x384 equivalent on 1366x768) ===
  {
    const {ctx,page}=await newContext({viewport:{width:683,height:384},reducedMotion:'reduce'})
    const {l1}=await discoverDecks(page)
    await page.goto(root+`#/practice/${l1}`)
    await waitReady(page,'.configuration')
    await assertNoOverflow(page,'Setup 200% equiv 683x384 reduced-motion')
    await page.goto(root+'#/mix')
    await waitReady(page,'.mixLaunch')
    await assertNoOverflow(page,'Mix 200% equiv 683x384 reduced-motion')
    await ctx.close()
    console.log('PASS G6: reduced motion + 200% zoom equivalent zero overflow')
  }

  assert.deepEqual(failures,[],'Expected zero console/page/external network errors: '+failures.join('; '))
  if(capture){
    await writeFile(join(captureDir,'after-metrics.json'),JSON.stringify(metrics,null,2))
  }
  console.log('ALL MOC G E2E CHECKS PASSED')
}finally{
  await browser.close()
  server.close()
  await rm(profileRoot,{recursive:true,force:true,maxRetries:3,retryDelay:300})
}
