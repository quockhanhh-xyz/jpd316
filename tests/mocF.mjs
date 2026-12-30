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
  await page.goto(root+'#/library')
  await page.locator('.chapter').first().waitFor()
  const det=page.locator('.chapter').first().locator('details')
  if(!await det.evaluate(el=>el.open))await det.locator('summary').click()
  await page.locator('.chapter').first().locator('.chapterTabs a',{hasText:'Từ vựng'}).click()
  await page.locator('.wordList a').first().waitFor()
  await waitFonts(page)
}

async function measureListMetrics(page){
  return page.evaluate(()=>{
    const list=document.querySelector('.vItems')
    const fbar=document.querySelector('.vToolbar')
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
 const study=async(p,id,tab)=>{
  await p.goto(root+'#/study/jp-l'+id)
  const book=p.locator('main[data-book="jp-l'+id+'"]')
  await book.locator('.vTab',{hasText:tab}).click()
  await book.locator('.vTab[aria-current=page]',{hasText:tab}).waitFor()
  await book.locator('[data-unit]').first().waitFor()
  await waitFonts(p)
 }
 const filter=page=>page.getByRole('button',{name:'Bộ lọc',exact:true})
 const showReadings=async page=>{
  // The previous lane still has a search field until the router commits.
  await page.getByRole('button',{name:'Đọc thêm',exact:true}).click()
  await page.locator('.vLanes [aria-pressed=true]',{hasText:'Đọc thêm'}).waitFor({state:'attached'})
 }
 const search=p=>p.getByLabel('Tìm trong bài')
 const chapter=p=>p.locator('.lessonName')
 const open=async(p,text)=>{
  await search(p).fill(text)
  const row=p.locator('[data-unit]').first().filter({hasText:text})
  const id=await row.getAttribute('data-unit')
  assert.ok(id)
  await row.click()
  // A previous card may still be visible while the route changes.
  await p.locator('.vDetail[data-item="'+id+'"] .vEntry').waitFor()
 }
 {
  const {ctx,page}=await newContext()
  await page.goto(root+'#/')
  await page.locator('.vHero').waitFor()
  assert.equal(await page.locator('.vQuick small').count(),4)
  await page.goto(root+'#/library')
  await chapter(page).first().waitFor()
  assert.equal(await chapter(page).count(),20)
  assert.equal(await chapter(page).filter({hasText:/0 \/ [0-9]+ mục đã xem/}).count(),20)
  await chapter(page).first().click()
  await page.locator('[data-unit]').first().click()
  await page.locator('.vEntry').waitFor()
  await page.locator('nav a[href="#/library"]').click()
  await chapter(page).first().filter({hasText:'1 / 290 mục đã xem'}).waitFor()
  await chapter(page).first().click()
  await page.locator('.vEntry').waitFor()
  await page.goto(root+'#/import')
  const pack=example(1,'personal-f')
  await page.locator('.fileBox input').setInputFiles({name:'personal.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))})
  await page.getByRole('button',{name:'Xác nhận nhập'}).click()
  await page.locator('.wordList a').first().waitFor()
  await page.goto(root+'#/library')
  await page.locator('.originBadge.personal').waitFor()
  assert.equal(await chapter(page).count(),21)
  await ctx.close()
  console.log('PASS F1: seen vs total items, personal pack, exact resume')
 }
 for(const [width,height] of [[390,844],[320,568],[844,390],[1024,768],[1366,768]]){
  const {ctx,page}=await newContext({viewport:{width,height}})
  await openL1VocabFromShelf(page)
  const m=await measureListMetrics(page)
  metrics[width]=m
  if(width===390){assert.ok(m.listTop<=320);assert.ok(m.fullRows>=5)}
  if(width===320){assert.ok(m.listTop<=285);assert.ok(m.fullRows>=3)}
  assert.equal(m.filterScrollOverflow,0)
  await assertNoOverflow(page,'Study '+width)
  await assertInteractiveHit(page,'.vSearch input','Search '+width,{minHeight:36})
  await assertInteractiveHit(page,'button[aria-label="Bộ lọc"]','Filter '+width,{minHeight:44})
  await shot(page,'study-'+width)
  const list=page.locator('.wordList a')
  const total=await list.count()
  const dialog=page.locator('dialog')
  for(const apply of [false,true]){
   await filter(page).click()
   await dialog.getByLabel('Nguồn').selectOption('w')
   await dialog.getByLabel('Nhóm').selectOption('1')
   assert.equal(await list.count(),total)
   if(!apply){
    await dialog.getByText('Xóa bộ lọc').click()
    assert.equal(await dialog.getByLabel('Nguồn').inputValue(),'')
    await page.keyboard.press('Escape')
    assert.ok(await filter(page).evaluate(t=>document.activeElement===t))
   }else await dialog.getByText('Áp dụng').click()
  }
  assert.equal(await list.count(),3)
  assert.match(await page.locator('.vIndex [role=status]').innerText(),/3 mục · 7 câu/)
  await assertNoOverflow(page,'WB1 '+width)
  await page.getByText('Xóa bộ lọc',{exact:true}).click()
  assert.equal(await list.count(),total)
  if([320,390,1366].includes(width)){
   const q=search(page)
   for(const text of ['tham','dinh']){
    await q.fill('');await q.pressSequentially(text)
    assert.equal(await q.inputValue(),text)
    await assertFocusedVisible(page,'typing '+text)
   }
   await q.fill('')
   await q.dispatchEvent('compositionstart')
   await q.fill('定員')
   assert.equal(await list.count(),total)
   await q.dispatchEvent('compositionend')
   assert.ok(await list.count()<total)
   await q.press('Escape')
   assert.equal(await list.count(),total)
   for(const method of ['close','escape','back']){
    const link=list.nth(18)
    await link.evaluate(e=>e.scrollIntoView({block:'center'}))
    await link.focus()
    await waitFonts(page)
    const before=await link.boundingBox()
    await link.press('Enter')
    await page.locator('.gloss h2').waitFor()
    if(method==='close')await page.getByRole('button',{name:'Danh sách',exact:true}).click()
    if(method==='escape')await page.keyboard.press('Escape')
    if(method==='back')await page.goBack()
    await page.locator('.gloss').waitFor({state:'detached'})
    await waitFonts(page)
    const after=await link.boundingBox()
    assert.ok(Math.abs(before.y-after.y)<=2,method+' drift '+width+' '+(before.y-after.y))
    assert.ok(Math.abs(before.width-after.width)<=1)
    assert.ok(await link.evaluate(e=>document.activeElement===e),method+' focus')
   }
   await list.nth(18).click()
   await page.getByRole('button',{name:'Mục tiếp theo'}).click()
   await list.nth(19).and(page.locator('[aria-current=true]')).waitFor({state:'attached'})
   await page.keyboard.press('Escape')
   await page.locator('.gloss').waitFor({state:'detached'})
   await list.nth(19).waitFor()
   assert.ok(await list.nth(19).evaluate(e=>document.activeElement===e))
  }
  await ctx.close()
 }
 console.log('PASS F2 & F3: WB1 isolation, IME, 9 returns, next and previous')
 {
  const {ctx,page}=await newContext()
  await study(page,'20','Kanji')
  await search(page).fill('貯')
  const first=page.locator('[data-unit]').first()
  assert.match(await first.innerText(),/チョ/)
  assert.doesNotMatch(await first.innerText(),/ちょきん/)
  await filter(page).click()
  await page.getByLabel('Dạng lưới').uncheck()
  await page.getByText('Áp dụng',{exact:true}).click()
  assert.match(await first.innerText(),/チョ/)
  assert.doesNotMatch(await first.innerText(),/ちょきん/)
  await showReadings(page)
  await open(page,'叶える')
  assert.match(await first.innerText(),/かなえる/)
  assert.match(await first.innerText(),/Chỉ đọc/)
  assert.equal(await page.locator('.vDetail button.vPrimary,.vDetail .vScheduled,.vDetail a[href*="practice"]').count(),0)
  await study(page,'11','Kanji')
  for(const term of ['米国','べいこく','nước Mỹ','nuoc my']){
   await search(page).fill(term)
   const hit=await first.innerText()
   for(const text of ['米国','べいこく','nước Mỹ','Từ ghép của 米'])assert.ok(hit.includes(text),term+' '+hit)
  }
  await first.click()
  assert.equal(await page.locator('.gloss h2').textContent(),'米')
  assert.equal(await page.locator('.gloss h3').textContent(),'gạo, Mỹ')
  assert.match(await page.locator('[data-matched-compound=true]').textContent(),/米国/)
  await showReadings(page)
  await open(page,'惣菜')
  assert.match(await page.locator('.gloss').innerText(),/そうざい/)
  await study(page,'12','Kanji')
  await open(page,'肩')
  const kata=await page.locator('.gloss').textContent()
  for(const s of ['Kiên','Bộ 130 · 肉','8 nét'])assert.ok(kata.includes(s))
  await study(page,'02','Từ vựng')
  await open(page,'シェフ')
  assert.equal(await first.locator('small').count(),0)
  assert.equal(await page.locator('.reading').count(),0)
  assert.match(await page.locator('.gloss').innerText(),/シェフのおすすめ/)
  assert.equal(await page.locator('.vExample').count(),2)
  await study(page,'01','Ngữ pháp')
  await open(page,'において')
  const grammar=await page.locator('.gloss').textContent()
  assert.match(grammar,/N＋において/)
  assert.ok(await page.locator('.vForm').first().evaluate(e=>!!(e.compareDocumentPosition(document.querySelector('.vExample'))&Node.DOCUMENT_POSITION_FOLLOWING)))
  assert.ok(grammar.includes('における bổ nghĩa cho danh từ'))
  const original=page.url()
  await page.goto(original.replace('/grammar/','/scene/'))
  await page.locator('.vPattern').waitFor()
  assert.equal(page.url(),original)
  assert.equal(await page.locator('.scriptLine,.modelAnswer,.sourceLine').count(),0)
  await page.getByRole('button',{name:'Tùy chọn'}).click()
  for(const name of ['Furigana','Nghĩa Việt'])await page.getByRole('switch',{name}).click()
  assert.equal(await page.locator('.gloss rt,.gloss h3,.vExample p').count(),0)
  await page.locator('dialog[open]').getByRole('button',{name:'Học mới'}).click()
  await page.locator('.journey .advanced summary').click()
  const count=page.locator('.journey input[type=number]')
  await count.fill('3')
  await filter(page).click()
  await page.keyboard.press('Escape')
  assert.equal(await count.inputValue(),'3')
  assert.ok(await filter(page).evaluate(e=>e===document.activeElement))
  await ctx.close()
  console.log('PASS F4 & F5: Kanji, compounds, read-only, grammar, old links, switches and draft')
 }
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
    await assertInteractiveHit(page,'.vPractice','Dark 390x844 practice button',{minHeight:40})
    const trans=await page.locator('.vPractice').evaluate(el=>getComputedStyle(el).transitionDuration)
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
        await assertInteractiveHit(zp,'.vPractice','Study zoom '+zoomName+' practice button',{minHeight:36})
        await assertInteractiveHit(zp,'input[aria-label="Tìm trong bài"]','Study zoom '+zoomName+' search',{minHeight:36})
        await zp.locator('[data-unit="unit-3c51b2fb33"]').click()
        await zp.locator('.vEntry h2').waitFor()
        await waitFonts(zp)
        await assertNoOverflow(zp,'Reader zoom '+zoomName)
        await assertInteractiveHit(zp,'.vBottom [aria-label="Mục tiếp theo"]','Reader zoom '+zoomName,{minHeight:44})
        await zp.locator('.vBottom [aria-label="Mục tiếp theo"]').click()
        await zp.locator('.vDetail[data-item="unit-20caa7b96a"]').waitFor()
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
