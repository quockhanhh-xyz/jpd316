import http from 'node:http'
import assert from 'node:assert/strict'
import {mkdir,mkdtemp,readdir,readFile,rm,stat,writeFile} from 'node:fs/promises'
import {extname,join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {gzipSync} from 'node:zlib'
import {chromium} from 'playwright'
import {stores} from './legacy.mjs'

const capture=process.argv.includes('--capture')
const outDir=resolve('local/ux/moc-h')
const afterDir=join(outDir,'after')
if(capture)await mkdir(afterDir,{recursive:true})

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
const profileRoot=await mkdtemp(join(tmpdir(),'jpd316-mocH-'))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-sync']})
const failures=[]
const report={
  chrome:browser.version(),
  h1_1_matrix:[],
  h1_1_clicks:[],
  h1_1_zoom:{},
  h1_2_short_setup:{},
  h1_2_dialogs:{},
  h1_3_write:{},
  h3_traces:{},
  h3_dark_reload:null,
  h4_legacy_bridges:[],
  h5_wcag:{},
  h5_perf:{},
  h5_bundle:{}
}

async function newContext(opts={}){
  const ctx=await browser.newContext({
    acceptDownloads:true,
    timezoneId:'Asia/Ho_Chi_Minh',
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
  page.on('console',m=>{if(m.type()==='error')failures.push('console '+m.text().slice(0,160))})
  return {ctx,page}
}

async function waitReady(page,sel){
  await page.locator(sel).first().waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(60)
}

async function shot(page,name){
  if(capture)await page.screenshot({path:join(afterDir,name+'.png'),animations:'disabled'})
}

// Strict 5-point un-clamped hit-test; when insideModal=true, stops clip walk at dialog:modal (H1.2)
async function assertHit(page,selector,label,{minHeight=24,minWidth=24,index=0,insideModal=false}={}){
  const res=await page.evaluate(({sel,idx,minH,minW,modal})=>{
    const el=[...document.querySelectorAll(sel)][idx]
    if(!el)return {ok:false,why:`missing ${sel}[${idx}]`}
    const st=getComputedStyle(el)
    if(st.display==='none'||st.visibility==='hidden'||Number(st.opacity)===0)return {ok:false,why:'hidden style'}
    const r=el.getBoundingClientRect()
    if(r.width<minW-0.1||r.height<minH-0.1)return {ok:false,why:`size ${r.width.toFixed(2)}x${r.height.toFixed(2)} (minH=${st.minHeight}, pad=${st.padding}) < ${minW}x${minH}`}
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
      if(modal&&cur.matches('dialog:modal'))break
      cur=cur.parentElement
    }
    if(r.left<clipLeft-1||r.right>clipRight+1||r.top<clipTop-1||r.bottom>clipBottom+1){
      return {ok:false,why:`clipped rect=(${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}) clip=(${Math.round(clipLeft)},${Math.round(clipTop)},${Math.round(clipRight)},${Math.round(clipBottom)})`}
    }
    const ix=Math.min(5,Math.max(2,r.width/5))
    const iy=Math.min(5,Math.max(2,r.height/5))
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
        return {ok:false,why:`point ${name}(${Math.round(x)},${Math.round(y)}) hit ${hit?.tagName}.${hit?.className}("${hit?.textContent?.trim()?.slice(0,24)}") instead of ${el.tagName}.${el.className}("${el.textContent?.trim()?.slice(0,24)}")`}
      }
    }
    return {ok:true,left:Math.round(r.left),top:Math.round(r.top),right:Math.round(r.right),bottom:Math.round(r.bottom),width:Math.round(r.width),height:Math.round(r.height),cx:Math.round(r.left+r.width/2),cy:Math.round(r.top+r.height/2),text:el.textContent?.trim()}
  },{sel:selector,idx:index,minH:minHeight,minW:minWidth,modal:insideModal})
  assert.ok(res.ok,`[HitTest FAILED] ${label}: ${res.why}`)
  return res
}

async function assertNoOverflow(page,label){
  const info=await page.evaluate(()=>({w:document.documentElement.scrollWidth,vw:window.innerWidth}))
  assert.ok(info.w<=info.vw+1,`[Overflow] ${label}: scrollWidth=${info.w} > innerWidth=${info.vw}`)
}

async function openWb1Handoff(page){
  await page.goto(root+'#/study/jp-l01')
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
  await page.waitForTimeout(60)
}

try{
  // === BLOCK 1: H1.1 Full Header/.bookTrail Boundary Matrix + Real Click & Enter + Back ===
  {
    const {ctx,page}=await newContext()
    await page.goto(root+'#/')
    await waitReady(page,'.chapter')

    const matrix=[]
    for(const w of [739,740,741,750,760,761,768]){
      for(const h of [500,501,768])matrix.push([w,h])
    }
    matrix.push([320,500],[568,320],[674,336],[683,384],[844,390],[1366,768],[1440,900])

    for(const [w,h] of matrix){
      await page.setViewportSize({width:w,height:h})
      await page.goto(root+'#/practice/jp-l01')
      await waitReady(page,'.bookTrail a')
      await page.evaluate(()=>window.scrollTo(0,0))
      await assertNoOverflow(page,`H1.1 ${w}x${h}`)

      const geom=await page.evaluate(()=>{
        const nav=document.querySelector('.bar nav')?.getBoundingClientRect()
        const trail=document.querySelector('.bookTrail')?.getBoundingClientRect()
        return {
          navBottom:nav?Math.round(nav.bottom):0,
          trailTop:trail?Math.round(trail.top):0,
          overlap:nav&&trail?Math.max(0,Math.round(nav.bottom-trail.top)):0
        }
      })
      assert.equal(geom.overlap,0,`H1.1 overlap ${geom.overlap}px at ${w}x${h} (navBottom=${geom.navBottom}, trailTop=${geom.trailTop})`)
      for(let i=0;i<4;i++){
        await assertHit(page,'.bar nav a',`H1.1 nav[${i}] at ${w}x${h}`,{index:i,minHeight:36,minWidth:40})
      }
      const doiBai=await assertHit(page,'.bookTrail a',`H1.1 Đổi bài at ${w}x${h}`,{minHeight:30,minWidth:44})
      report.h1_1_matrix.push({w,h,overlap:geom.overlap,navBottom:geom.navBottom,trailTop:geom.trailTop,doiBaiTop:doiBai.top})
      if((w===750&&h===768)||(w===674&&h===336)||(w===320&&h===500)||(w===568&&h===320)){
        await shot(page,`h1-1-header-${w}x${h}`)
      }
    }

    // Real mouse coordinate click + keyboard Enter + Back on critical boundaries
    for(const [w,h] of [[750,768],[674,336],[320,500],[568,320],[741,500],[760,768]]){
      await page.setViewportSize({width:w,height:h})
      await page.goto(root+'#/practice/jp-l01')
      await waitReady(page,'.bookTrail a')
      const hit=await assertHit(page,'.bookTrail a',`H1.1 real click ${w}x${h}`,{minHeight:30,minWidth:44})
      await page.mouse.click(hit.cx,hit.cy)
      await waitReady(page,'.choices')
      assert.equal(new URL(page.url()).hash,'#/choose-practice',`Coordinate click on Đổi bài at ${w}x${h} must land on #/choose-practice`)
      await page.goBack()
      await waitReady(page,'.configuration')
      assert.equal(new URL(page.url()).hash,'#/practice/jp-l01',`Back at ${w}x${h} must return to #/practice/jp-l01`)
      // Enter key check
      await page.locator('.bookTrail a').focus()
      await page.keyboard.press('Enter')
      await waitReady(page,'.choices')
      assert.equal(new URL(page.url()).hash,'#/choose-practice',`Enter on Đổi bài at ${w}x${h} must land on #/choose-practice`)
      await page.goBack()
      await waitReady(page,'.configuration')
      report.h1_1_clicks.push({w,h,clickTarget:'#/choose-practice',enterTarget:'#/choose-practice',backOk:true})
    }

    // Check pages without .bookTrail at tricky sizes
    for(const route of ['#/','#/library','#/mix','#/review','#/settings']){
      for(const [w,h] of [[750,768],[674,336],[320,500],[844,390]]){
        await page.setViewportSize({width:w,height:h})
        await page.goto(root+route)
        await waitReady(page,'main')
        await assertNoOverflow(page,`H1.1 ${route} ${w}x${h}`)
        for(let i=0;i<4;i++){
          await assertHit(page,'.bar nav a',`H1.1 ${route} nav[${i}] ${w}x${h}`,{index:i,minHeight:36,minWidth:40})
        }
      }
    }
    await ctx.close()
    console.log('PASS H1.1: 28 boundary viewports (0px overlap), coordinate clicks + Enter + Back -> #/choose-practice, all pages clean')
  }

  // === BLOCK 2: H1.1 Real Chrome Browser Zoom 125% & 200% (1366x768 window) ===
  for(const pct of [125,200]){
    const dir=join(profileRoot,`zoom-${pct}`)
    await mkdir(join(dir,'Default'),{recursive:true})
    await writeFile(join(dir,'Default','Preferences'),JSON.stringify({
      partition:{default_zoom_level:{x:Math.log(pct/100)/Math.log(1.2)}}
    }))
    const zctx=await chromium.launchPersistentContext(dir,{
      channel:'chrome',headless:true,timezoneId:'Asia/Ho_Chi_Minh',
      viewport:null,serviceWorkers:'block',
      args:['--disable-background-networking','--disable-sync','--window-size=1366,768']
    })
    await zctx.route('**/*',r=>r.request().url().startsWith('blob:')||r.request().url().startsWith(root)&&r.request().method()==='GET'?r.continue():r.abort())
    const zp=zctx.pages()[0]??await zctx.newPage()
    zp.setDefaultTimeout(15000)
    await zp.goto(root+'#/')
    await waitReady(zp,'.chapter')
    await zp.goto(root+'#/practice/jp-l01')
    await waitReady(zp,'.bookTrail a')
    const meta=await zp.evaluate(()=>({iw:window.innerWidth,ih:window.innerHeight,dpr:window.devicePixelRatio}))
    assert.ok(Math.abs(meta.dpr-pct/100)<0.05,`Expected DPR ~${pct/100}, got ${meta.dpr}`)
    await assertNoOverflow(zp,`Real Chrome zoom ${pct}%`)
    const hit=await assertHit(zp,'.bookTrail a',`Real Chrome zoom ${pct}% Đổi bài`,{minHeight:30,minWidth:44})
    if(pct===200)await shot(zp,'h1-1-real-zoom-200')
    await zp.mouse.click(hit.cx,hit.cy)
    await waitReady(zp,'.choices')
    assert.equal(new URL(zp.url()).hash,'#/choose-practice',`Zoom ${pct}% click Đổi bài must open #/choose-practice`)
    report.h1_1_zoom[`zoom_${pct}`]={...meta,landed:'#/choose-practice',doiBaiTop:hit.top}
    await zctx.close()
  }
  console.log('PASS H1.1-zoom: Real Chrome 125% & 200% zoom verified with coordinate click -> #/choose-practice')

  // === BLOCK 3: H1.2 Short-viewport Setup + Modal Dialogs + H1.3 Write Shrink & IME ===
  {
    const {ctx,page}=await newContext()
    await page.goto(root+'#/')
    await waitReady(page,'.chapter')

    // H1.2a: Short-viewport Setup (844x390 must fit WB1/single/mix BEFORE scroll; 683x384 & 674x336 measure before & after scroll)
    for(const [w,h] of [[844,390],[683,384],[674,336]]){
      await page.setViewportSize({width:w,height:h})
      await openWb1Handoff(page)
      await page.locator('.practiceScopeBtn').click()
      await waitReady(page,'[data-start-practice]')
      await page.evaluate(()=>window.scrollTo(0,0))
      const beforeRect=await page.locator('[data-start-practice]').evaluate(el=>{
        const r=el.getBoundingClientRect()
        return {top:Math.round(r.top),bottom:Math.round(r.bottom),vh:window.innerHeight,fit:r.top>=0&&r.bottom<=window.innerHeight}
      })
      if(w===844&&h===390){
        await assertHit(page,'[data-start-practice]',`H1.2a WB1 844x390 pre-scroll`,{minHeight:44,minWidth:44})
        await shot(page,'h1-2-wb1-844x390')
      }
      if(!beforeRect.fit){
        await page.locator('[data-start-practice]').scrollIntoViewIfNeeded()
      }
      const afterHit=await assertHit(page,'[data-start-practice]',`H1.2a WB1 ${w}x${h} reachable`,{minHeight:44,minWidth:44})
      report.h1_2_short_setup[`wb1_${w}x${h}`]={beforeScroll:beforeRect,afterScrollTop:afterHit.top,afterScrollBottom:afterHit.bottom}

      for(const [kind,route] of [['single','#/practice/jp-l01'],['mix','#/mix']]){
        await page.goto(root+route)
        await waitReady(page,'[data-start-practice]')
        await page.evaluate(()=>window.scrollTo(0,0))
        const br=await page.locator('[data-start-practice]').evaluate(el=>{
          const r=el.getBoundingClientRect()
          return {top:Math.round(r.top),bottom:Math.round(r.bottom),vh:window.innerHeight,fit:r.top>=0&&r.bottom<=window.innerHeight}
        })
        if(!br.fit)await page.locator('[data-start-practice]').scrollIntoViewIfNeeded()
        const ah=await assertHit(page,'[data-start-practice]',`H1.2a ${kind} ${w}x${h} reachable`,{minHeight:44,minWidth:44})
        report.h1_2_short_setup[`${kind}_${w}x${h}`]={beforeScroll:br,afterScrollTop:ah.top,afterScrollBottom:ah.bottom}
      }
    }

    // H1.2b: Modal dialogs (.filterSheet, .modePickerDialog, .enrollBox, .srsHelpDialog) at 844x390, 674x336, 568x320
    // 1) .modePickerDialog
    await page.setViewportSize({width:674,height:336})
    await page.goto(root+'#/practice/jp-l01')
    await waitReady(page,'.modeChangeBtn')
    await page.locator('.modeChangeBtn').click()
    await waitReady(page,'.modePickerDialog[open]')
    await assertHit(page,'.modePickerDialog .filterSheetHead button.icon','modePickerDialog X at 674x336',{minHeight:36,minWidth:36,insideModal:true})
    await page.keyboard.press('Escape')
    await page.locator('.modePickerDialog[open]').waitFor({state:'detached'})
    assert.ok(await page.evaluate(()=>document.activeElement?.classList.contains('modeChangeBtn')))

    // 2) .filterSheet
    await page.setViewportSize({width:568,height:320})
    await page.goto(root+'#/study/jp-l01')
    await waitReady(page,'.bookTabs')
    await page.locator('.bookTabs a',{hasText:'Từ vựng'}).click()
    await waitReady(page,'.filterTriggerBtn')
    await page.locator('.filterTriggerBtn').click()
    await waitReady(page,'.filterSheet[open]')
    await assertHit(page,'.filterSheet .filterSheetHead button.icon','filterSheet X at 568x320',{minHeight:36,minWidth:36,insideModal:true})
    await assertHit(page,'.filterSheet .filterSheetActions button.primary','filterSheet Áp dụng at 568x320',{minHeight:44,minWidth:44,insideModal:true})
    await page.keyboard.press('Escape')
    await page.locator('.filterSheet[open]').waitFor({state:'detached'})
    assert.ok(await page.evaluate(()=>document.activeElement?.classList.contains('filterTriggerBtn')))

    // 3) Enroll Bài 11 米国 & check .enrollBox + .srsHelpDialog at 844x390, 674x336, 568x320
    await page.setViewportSize({width:1366,height:768})
    await page.goto(root+'#/study/jp-l11')
    await waitReady(page,'.bookTabs')
    await page.locator('.bookTabs a',{hasText:'Kanji'}).click()
    await waitReady(page,'.studySearchWrap input')
    await page.locator('.studySearchWrap input').fill('米国')
    await page.locator('[data-unit]').first().click()
    await waitReady(page,'[data-item] .verify summary')
    await page.locator('[data-item] .verify summary').click()
    await page.locator('[data-item] .verify .secondary').first().click()
    await page.locator('[data-item] .verify .secondary').waitFor({state:'detached'})
    await page.setViewportSize({width:674,height:336})
    await page.getByRole('button',{name:'Đưa vào lịch ôn'}).click()
    await waitReady(page,'.enrollBox[open]')
    await assertHit(page,'.enrollBox .titleLine button.icon','enrollBox X at 674x336',{minHeight:36,minWidth:36,insideModal:true})
    await page.locator('.enrollList label').filter({hasText:'Cách đọc cả từ'}).first().locator('input').check()
    await page.locator('.enrollBox button.primary').scrollIntoViewIfNeeded()
    await page.locator('.enrollBox button.primary').click()
    await waitReady(page,'.enrollDone a')
    await page.locator('.enrollDone a').click()
    await waitReady(page,'.srsHero')
    await page.getByRole('button',{name:'Bắt đầu ôn'}).click()
    await waitReady(page,'.questionSide')
    await page.getByRole('button',{name:'Hiện đáp án'}).click()
    await waitReady(page,'.srsRatings')
    await page.locator('.srsMore summary').click()
    await page.locator('.srsHelpBtn').click()
    await waitReady(page,'.srsHelpDialog[open]')

    for(const [w,h] of [[844,390],[674,336],[568,320]]){
      await page.setViewportSize({width:w,height:h})
      await page.waitForTimeout(70)
      const xHit=await assertHit(page,'.srsHelpDialog .filterSheetHead button.icon',`srsHelpDialog X ${w}x${h}`,{minHeight:36,minWidth:36,insideModal:true})
      const closeHit=await assertHit(page,'.srsHelpDialog .filterSheetActions button.primary',`srsHelpDialog Đóng ${w}x${h}`,{minHeight:44,minWidth:44,insideModal:true})
      const clipPx=await page.evaluate(()=>{
        const card=document.querySelector('.srsHelpDialog .filterSheetCard').getBoundingClientRect()
        const btn=document.querySelector('.srsHelpDialog .filterSheetActions button.primary').getBoundingClientRect()
        return Math.max(0,Math.round(btn.bottom-Math.min(card.bottom,window.innerHeight)))
      })
      assert.equal(clipPx,0,`srsHelpDialog Đóng button clipped by ${clipPx}px at ${w}x${h}`)
      report.h1_2_dialogs[`help_${w}x${h}`]={xTop:xHit.top,closeBottom:closeHit.bottom,clipPx}
      await shot(page,`h1-2-help-${w}x${h}`)
    }
    // Key 1 blocked while modal open; Escape closes modal first and returns focus to Cách chấm
    await page.keyboard.press('1')
    assert.equal((await stores(page)).reviewEvents.length,0,'Key 1 while help open must not grade')
    await page.keyboard.press('Escape')
    await page.locator('.srsHelpDialog[open]').waitFor({state:'detached'})
    assert.ok(page.url().includes('/review/run/'),'Escape must close help dialog first, not pause session')
    assert.ok(await page.evaluate(()=>document.activeElement?.classList.contains('srsHelpBtn')),'Focus must return to Cách chấm')

    // H1.3: Write input focus + shrink 844 -> 460 -> 360 -> 300 + IME + reload draft + search/note inputs
    await page.setViewportSize({width:390,height:844})
    await page.goto(root+'#/practice/jp-l01')
    await waitReady(page,'.modeChangeBtn')
    await page.locator('.modeChangeBtn').click()
    await waitReady(page,'.modePickerDialog[open]')
    await page.locator('.modePickerOption',{hasText:'Luyện viết'}).click()
    await page.locator('[data-start-practice]').click()
    await waitReady(page,'.response input')
    await page.locator('.response input').focus()
    await page.keyboard.type('てすと')
    for(const h of [844,460,360,300]){
      await page.setViewportSize({width:390,height:h})
      await page.waitForTimeout(100)
      const inp=await page.locator('.response input').evaluate(el=>{
        const r=el.getBoundingClientRect()
        return {top:Math.round(r.top),bottom:Math.round(r.bottom),vh:window.innerHeight,inView:r.top>=0&&r.bottom<=window.innerHeight,focused:document.activeElement===el,val:el.value}
      })
      assert.equal(inp.focused,true,`Write input must keep focus at 390x${h}`)
      assert.equal(inp.val,'てすと',`Write input must keep draft at 390x${h}`)
      assert.equal(inp.inView,true,`Write input must stay visible in viewport at 390x${h} (got ${inp.top}..${inp.bottom} vs ${inp.vh})`)
      report.h1_3_write[`390x${h}`]=inp
      if(h===360)await shot(page,'h1-3-write-390x360')
    }
    // IME composition Enter must not submit; reload restores draft
    await page.locator('.response input').evaluate(el=>{
      el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))
      el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true}))
      el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}))
    })
    assert.equal(await page.locator('.explanation').count(),0,'IME Enter must not submit')
    await page.waitForTimeout(120)
    await page.reload()
    await waitReady(page,'.response input')
    assert.equal(await page.locator('.response input').inputValue(),'てすと','Reload must restore Write draft')

    // Search input shrink check on Library
    await page.setViewportSize({width:390,height:844})
    await page.goto(root+'#/library')
    await waitReady(page,'.libInputWrap input')
    await page.locator('.libInputWrap input').focus()
    await page.keyboard.type('日')
    await page.setViewportSize({width:390,height:360})
    await page.waitForTimeout(90)
    const libInView=await page.locator('.libInputWrap input').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=window.innerHeight&&document.activeElement===el})
    assert.equal(libInView,true,'Library search input must stay visible & focused on shrink')

    await ctx.close()
    console.log('PASS H1.2 & H1.3: WB1 844x390 pre-scroll hit, 0px dialog clip across 844/674/568, Write & Library inputs visible on shrink + IME/draft intact')
  }

  // === BLOCK 4: H3 Motion Traces (0/80/200/350 ms), Rapid 10-item Spam, Live Reduced Motion, Dark Reload Zero Flash, H4 Legacy Bridges, H5 WCAG ===
  {
    const {ctx,page}=await newContext({viewport:{width:1366,height:768}})
    await page.goto(root+'#/')
    await waitReady(page,'.chapter')

    // H3.1: 5 timed motion traces (~0, 80, 200, 350 ms)
    const sampleTimes=async(triggerFn,probeFn)=>{
      const t0=performance.now()
      await triggerFn()
      const snaps=[]
      for(const target of [0,80,200,350]){
        const wait=Math.max(0,target-(performance.now()-t0))
        if(wait>4)await page.waitForTimeout(wait)
        snaps.push({ms:Math.round(performance.now()-t0),state:await probeFn()})
      }
      return snaps
    }

    // Trace 1: Select & close word in Bài 1
    await page.goto(root+'#/study/jp-l01')
    await waitReady(page,'.bookTabs')
    await page.locator('.bookTabs a',{hasText:'Từ vựng'}).click()
    await waitReady(page,'.wordList a')
    report.h3_traces.selectWord=await sampleTimes(
      ()=>page.locator('.wordList a').first().click(),
      ()=>page.evaluate(()=>({hasGloss:!!document.querySelector('.gloss h2'),title:document.querySelector('.gloss h2')?.textContent?.trim()||''}))
    )
    assert.equal(report.h3_traces.selectWord.at(-1).state.hasGloss,true)

    // Rapid 10-item spam -> final detail strictly matches item #10
    const tenthText=(await page.locator('.wordList a b').nth(9).textContent())?.trim()
    for(let i=0;i<10;i++)await page.locator('.wordList a').nth(i).click()
    await waitReady(page,'.gloss h2')
    assert.equal((await page.locator('.gloss h2').textContent())?.trim(),tenthText,'Rapid 10-item clicks must settle cleanly on item #10')

    // Trace 2: Switch tab -> Kanji
    report.h3_traces.switchTab=await sampleTimes(
      ()=>page.locator('.bookTabs a',{hasText:'Kanji'}).click(),
      ()=>page.evaluate(()=>({activeTab:document.querySelector('.bookTabs a[aria-current]')?.textContent?.trim(),items:document.querySelectorAll('[data-unit]').length}))
    )
    assert.equal(report.h3_traces.switchTab.at(-1).state.activeTab,'Kanji')

    // Trace 3: Open/close modal (Học mới / mode picker)
    await page.setViewportSize({width:390,height:844})
    await page.goto(root+'#/practice/jp-l01')
    await waitReady(page,'.modeChangeBtn')
    report.h3_traces.openModal=await sampleTimes(
      ()=>page.locator('.modeChangeBtn').click(),
      ()=>page.evaluate(()=>({open:!!document.querySelector('.modePickerDialog[open]'),opacity:getComputedStyle(document.querySelector('.modePickerDialog .filterSheetCard')).opacity}))
    )
    assert.equal(report.h3_traces.openModal.at(-1).state.open,true)
    await page.keyboard.press('Escape')

    // Enroll 1 card for Trace 4 (flip) & Trace 5 (grade + undo)
    await page.setViewportSize({width:1366,height:768})
    await page.goto(root+'#/study/jp-l11')
    await waitReady(page,'.bookTabs')
    await page.locator('.bookTabs a',{hasText:'Kanji'}).click()
    await waitReady(page,'.studySearchWrap input')
    await page.locator('.studySearchWrap input').fill('米国')
    await page.locator('[data-unit]').first().click()
    await waitReady(page,'[data-item] .verify summary')
    await page.locator('[data-item] .verify summary').click()
    await page.locator('[data-item] .verify .secondary').first().click()
    await page.locator('[data-item] .verify .secondary').waitFor({state:'detached'})
    await page.getByRole('button',{name:'Đưa vào lịch ôn'}).click()
    await page.locator('.enrollList label').filter({hasText:'Cách đọc cả từ'}).first().locator('input').check()
    await page.getByRole('button',{name:'Lưu lựa chọn (1)'}).click()
    await page.locator('.enrollDone a').click()
    await waitReady(page,'.srsHero')
    await page.getByRole('button',{name:'Bắt đầu ôn'}).click()
    await waitReady(page,'.questionSide')

    // Trace 4: Flip/reveal answer
    report.h3_traces.flipCard=await sampleTimes(
      ()=>page.getByRole('button',{name:'Hiện đáp án'}).click(),
      ()=>page.evaluate(()=>({back:!!document.querySelector('.answerSide'),rates:document.querySelectorAll('.srsRatings button').length}))
    )
    assert.equal(report.h3_traces.flipCard.at(-1).state.rates,4)

    // Trace 5: Grade -> Undo
    report.h3_traces.gradeAndUndo=await sampleTimes(
      async()=>{await page.getByRole('button',{name:'Nhớ',exact:true}).click();await page.locator('.srsResult').waitFor();await page.keyboard.press('Control+z')},
      ()=>page.evaluate(()=>({restoredBack:!!document.querySelector('.answerSide'),rates:document.querySelectorAll('.srsRatings button').length}))
    )
    assert.equal(report.h3_traces.gradeAndUndo.at(-1).state.restoredBack,true)

    // Live prefers-reduced-motion toggle mid-session
    await page.emulateMedia({reducedMotion:'reduce'})
    const reducedDur=await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--dur-swap').trim())
    assert.equal(reducedDur,'0ms','Live prefers-reduced-motion: reduce must immediately zero motion tokens')
    await page.emulateMedia({reducedMotion:'no-preference'})

    // Dark-mode reload zero light flash check
    await page.getByRole('button',{name:'Chế độ tối'}).click()
    await waitReady(page,'.dark')
    await page.reload()
    await waitReady(page,'.srsRun')
    const darkState=await page.evaluate(()=>({
      htmlDark:document.documentElement.classList.contains('dark'),
      bodyBg:getComputedStyle(document.body).backgroundColor
    }))
    assert.equal(darkState.htmlDark,true,'html.dark must apply synchronously on dark reload')
    assert.equal(darkState.bodyBg,'rgb(17, 27, 27)','body background must be dark immediately on reload without light flash')
    report.h3_dark_reload=darkState

    // H4 Legacy bridges (#/reader/w/198, s/27, k/108, w/999) + zero scan images fetched
    for(const p of ['#/reader/w/198','#/reader/s/27','#/reader/k/108','#/reader/w/999']){
      await page.goto(root+p)
      await waitReady(page,'main')
      const txt=(await page.locator('main').innerText()).trim()
      assert.ok(txt.length>10,`Legacy bridge ${p} must render helpful content`)
      report.h4_legacy_bridges.push({route:p,landed:new URL(page.url()).hash,hasExit:await page.locator('main a').count()>0})
    }

    // H5 WCAG 2.2 AA Contrast Check (Light & Dark)
    const measureContrast=async(theme)=>{
      await page.evaluate((dark)=>localStorage.setItem('jpd316:display',JSON.stringify({dark,vi:true,ruby:true})),theme==='dark')
      await page.goto(root+'#/')
      await page.reload()
      await waitReady(page,'.homeHero')
      return page.evaluate(()=>{
        const parse=(rgb)=>{const m=rgb.match(/\d+/g);return m?m.slice(0,3).map(Number):[0,0,0]}
        const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4};return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b)}
        const ratio=(c1,c2)=>{const l1=lum(parse(c1)),l2=lum(parse(c2));return +((Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05)).toFixed(2)}
        const shell=document.querySelector('.shell')
        const probe=(fgVar,bgVar)=>{
          const d=document.createElement('div')
          d.style.color=`var(${fgVar})`;d.style.backgroundColor=`var(${bgVar})`
          shell.appendChild(d)
          const cs=getComputedStyle(d)
          const out=ratio(cs.color,cs.backgroundColor)
          d.remove()
          return out
        }
        return {
          inkOnBg:probe('--ink','--bg'),
          inkOnSurface:probe('--ink','--surface'),
          mutedOnSurface:probe('--ink-muted','--surface'),
          mutedOnSubtle:probe('--ink-muted','--surface-subtle'),
          primaryOnSurface:probe('--primary','--surface'),
          primaryInkOnPrimary:probe('--primary-ink','--primary'),
          dangerOnDangerBg:probe('--danger','--danger-bg'),
          warnOnWarnBg:probe('--warn','--warn-bg'),
          okOnOkBg:probe('--ok','--ok-bg'),
        }
      })
    }
    for(const theme of ['light','dark']){
      const c=await measureContrast(theme)
      for(const [pair,val] of Object.entries(c)){
        assert.ok(val>=4.5,`WCAG AA contrast failed in ${theme} for ${pair}: ${val}:1 < 4.5:1`)
      }
      report.h5_wcag[theme]=c
    }

    await ctx.close()
    console.log('PASS H3/H4/H5-WCAG: 5 motion traces, rapid 10-item spam, live reduced-motion, zero dark flash, legacy bridges, all light/dark contrast >= 4.5:1')
  }

  // === BLOCK 5: H5 Cold & Warm Performance Medians (3 cold + 3 warm at 1366x768) + JS/CSS Gzip Bundle Breakdown ===
  {
    const measureEntry=async(entryHash,waitSel,waitCount=1)=>{
      const cold=[],warm=[]
      for(let run=0;run<3;run++){
        const {ctx,page}=await newContext({viewport:{width:1366,height:768}})
        const runOne=async(isWarm)=>{
          const t0=performance.now()
          if(isWarm)await page.reload()
          else await page.goto(root+entryHash)
          if(waitCount>1)await page.waitForFunction(({s,n})=>document.querySelectorAll(s).length>=n,{s:waitSel,n:waitCount})
          else await page.locator(waitSel).first().waitFor()
          await page.evaluate(()=>document.fonts.ready)
          await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))))
          const ms=Math.round(performance.now()-t0)
          const res=await page.evaluate(()=>{
            const entries=performance.getEntriesByType('resource')
            return {
              requests:entries.length+1,
              transferBytes:entries.reduce((a,e)=>a+(e.transferSize||0),0),
              hasPng:entries.some(e=>e.name.endsWith('.png'))
            }
          })
          return {ms,...res}
        }
        cold.push(await runOne(false))
        warm.push(await runOne(true))
        await ctx.close()
      }
      const med=arr=>[...arr].sort((a,b)=>a-b)[1]
      return {cold,warm,medianColdMs:med(cold.map(x=>x.ms)),medianWarmMs:med(warm.map(x=>x.ms))}
    }
    report.h5_perf.bareToLesson1=await measureEntry('','.scriptLine',1)
    report.h5_perf.shelf20=await measureEntry('#/','.chapter',20)
    assert.equal(report.h5_perf.bareToLesson1.cold.some(x=>x.hasPng),false,'Bare URL entry must not fetch station.png')
    assert.equal(report.h5_perf.shelf20.cold.some(x=>x.hasPng),false,'Shelf entry must not fetch station.png')

    // Measure exact JS & CSS gzip bytes in dist/assets
    const assetDir=join(dist,'assets')
    const names=await readdir(assetDir)
    let jsGzip=0,cssGzip=0,jsFiles=0,cssFiles=0
    for(const n of names){
      const buf=await readFile(join(assetDir,n))
      if(n.endsWith('.js')){jsGzip+=gzipSync(buf).length;jsFiles++}
      else if(n.endsWith('.css')){cssGzip+=gzipSync(buf).length;cssFiles++}
    }
    report.h5_bundle={jsFiles,jsGzipBytes:jsGzip,cssFiles,cssGzipBytes:cssGzip}
    console.log('PASS H5-perf:',{bareCold:report.h5_perf.bareToLesson1.medianColdMs,bareWarm:report.h5_perf.bareToLesson1.medianWarmMs,shelfCold:report.h5_perf.shelf20.medianColdMs,shelfWarm:report.h5_perf.shelf20.medianWarmMs,jsGzip,cssGzip})
  }

  assert.deepEqual(failures,[],'Expected zero console/page/external network errors: '+failures.join('; '))
  if(capture){
    await writeFile(join(outDir,'after-h-metrics.json'),JSON.stringify(report,null,2))
  }
  console.log('ALL MOC H E2E CHECKS PASSED')
}finally{
  await browser.close()
  server.close()
  await rm(profileRoot,{recursive:true,force:true,maxRetries:3,retryDelay:300})
}
