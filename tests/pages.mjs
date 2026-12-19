import assert from 'node:assert/strict'
import {readdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {preview} from 'vite'
import {stores} from './legacy.mjs'

async function listTree(dir){
  const out=[]
  for(const e of await readdir(dir,{withFileTypes:true})){
    const p=dir+'/'+e.name
    if(e.isDirectory())out.push(...await listTree(p))
    else out.push(p)
  }
  return out
}
const remote=process.env.JPD_SITE
if(!remote){
  const files=await listTree('dist')
  assert.equal(files.some(f=>/\.(jpe?g|pdf)$/i.test(f)||f.startsWith('dist/course/pages/')),false,'dist must not contain book scan images or PDFs')
  assert.equal(files.filter(f=>f.startsWith('dist/course/')).length,21,'dist/course must contain exactly 21 files')
}
const server=remote?null:await preview({configFile:false,base:'/jpd316/',appType:'mpa',
  build:{outDir:'dist'},preview:{host:'127.0.0.1',port:4399,strictPort:false}})
const root=remote??'http://127.0.0.1:'+server.httpServer.address().port+'/jpd316/'
const unexpected=[]
let browser
try{
  browser=await chromium.launch({channel:'chrome',headless:true})
  async function fresh(mobile=false){
    const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:768},
      isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'})
    // Chromium may suppress CSP errors in its console when a library catches them.
    await ctx.addInitScript(()=>{
      document.addEventListener('securitypolicyviolation',event=>{
        console.error('JPD316 CSP violation: '+event.effectiveDirective)
      })
    })
    const p=await ctx.newPage()
    p.on('console',message=>{
      if(message.type()==='error'&&message.text().startsWith('JPD316 CSP violation:'))unexpected.push(message.text())
    })
    p.setDefaultTimeout(remote?90000:18000)
    if(process.env.JPD_DEBUG)p.on('framenavigated',f=>console.log('opening',f.url()))
    p.on('request',req=>{
      if(req.url().startsWith('blob:')||req.url().startsWith('data:'))return
      if(req.url().includes('/course/pages/')||/\.jpe?g(\?|$)/i.test(req.url()))unexpected.push('Unexpected scan image request: '+req.url())
      if(req.method()!=='GET'||!req.url().startsWith(root))unexpected.push('Unexpected: '+req.method()+' '+req.url())
    })
    p.on('response',res=>{if(res.status()>=400)unexpected.push(res.status()+' '+res.url())})
    p.on('pageerror',err=>unexpected.push(err.message))
    p.on('filechooser',()=>unexpected.push('Unexpected file chooser'))
    return p
  }
  async function wait(p,selector){
    try{
      if(process.env.JPD_DEBUG)console.log('waiting for',selector)
      await p.locator(selector).first().waitFor()
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),selector+' overflow')
    }catch(error){
      console.error(p.url(),(await p.locator('body').innerText()).slice(0,320),unexpected.slice(0,3))
      throw error
    }
  }
  const a=await fresh()
  const t=Date.now()
  await a.goto(root,{waitUntil:'domcontentloaded'})
  await wait(a,'.vHero')
  assert.equal((await stores(a,['heads'])).heads.length,0)
  await a.locator('[data-resume-study]').click()
  await wait(a,'.wordList a')
  assert.match(a.url(),/#[/]study[/]jp-l01[/]/)
  const initial=await stores(a,['heads','cardStates'])
  assert.equal(initial.heads.length,20)
  assert.equal(initial.cardStates.length,0)
  const pages=()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('/course/pages/')||/\.jpe?g(\?|$)/i.test(e.name)).length
  assert.equal(await a.evaluate(pages),0)
  console.log('PASS fresh entry, 20 lessons, no book images fetched, time (ms)',Date.now()-t)
  await a.goBack()
  await wait(a,'.vHero')
  await a.locator('nav a[href="#/library"]').click()
  await wait(a,'.chapter')
  assert.equal(a.url(),root+'#/library')
  assert.equal(await a.locator('.chapter').count(),20)
  assert.equal(await a.locator('.volume').count(),0,'No book scan reader cards on lightweight shelf')
  // Quick shortcut from lesson card to Từ vựng tab (real expand -> tab flow)
  await a.locator('.chapter').first().locator('summary').click()
  await a.locator('.chapter').first().locator('.chapterTabs a',{hasText:'Từ vựng'}).click()
  await wait(a,'.wordList a')
  assert.ok(a.url().includes('/word/'))
  await a.goBack()
  await wait(a,'.chapter')
  await a.locator('.lessonName').last().click()
  await wait(a,'.wordList a')
  await a.locator('.wordList a').first().click()
  await wait(a,'.gloss')
  const target=a.url()
  assert.ok(target.includes('jp-l20'))
  await a.waitForTimeout(900)
  await a.goto('about:blank')
  await a.goto(root)
  await a.locator('[data-resume-study]').click()
  await wait(a,'.gloss')
  assert.equal(a.url(),target)
  // Presentation hides the editorial reference. The stored book keeps all refs.
  assert.equal(await a.locator('[data-item] a[href*="/reader/"]').count(),0)
  assert.equal(await a.locator('[data-item] details.locations').count(),0)
  assert.equal((await a.locator('.vEntry').innerText()).includes('SGK'),false)
  console.log('PASS Back, shelf shortcuts, lesson 20, resume at item, no scan links')
  await a.goto(root+'#/mix')
  await wait(a,'.mix')
  await a.getByRole('button',{name:'Đề nhanh · 20 câu'}).click()
  await a.getByRole('button',{name:'Bắt đầu 20 câu'}).click()
  await wait(a,'.questionCard')
  await a.getByRole('button',{name:'Câu tiếp'}).click()
  await a.getByText('Câu 2 / 20',{exact:true}).waitFor()
  await a.waitForTimeout(1000)
  const run=a.url()
  await a.goto('about:blank')
  await a.goto(root)
  await a.locator('[data-resume-study]').click()
  await wait(a,'.questionCard')
  assert.equal(a.url(),run)
  await a.getByText('Câu 2 / 20',{exact:true}).waitFor()
  console.log('PASS mixed exam with 20 questions, resume question 2')
  await a.context().close()

  const p=await fresh(true)
  await p.goto(root+'#/review/backup')
  await wait(p,'.srsFile')
  assert.equal((await stores(p,['heads','runs'])).heads.length,0)
  // Legacy #/reader/:source/:page routes: single lesson, dual lesson, unmapped fallback (zero JPEG requests)
  await p.goto(root+'#/reader/w/198')
  await wait(p,'.readerBridge')
  assert.ok((await p.locator('.readerBridge').innerText()).includes('Bài 12'))
  await p.goto(root+'#/reader/s/27')
  await wait(p,'.bridgeChoice')
  assert.equal(await p.locator('.bridgeChoice').count(),2)
  await p.goto(root+'#/reader/k/108')
  await wait(p,'.readerBridge')
  assert.ok((await p.locator('.readerBridge').innerText()).includes('Về thư viện'))
  await p.goto(root+'#/reader/w/999')
  await wait(p,'.readerBridge')
  assert.ok((await p.locator('.readerBridge').innerText()).includes('Về thư viện'))
  await p.goto(root+'#/review')
  await wait(p,'.srsHero')
  const clean=await stores(p,['heads','runs'])
  assert.equal(clean.heads.length+clean.runs.length,0)
  await p.goto('about:blank')
  await p.goto(root)
  await p.locator('[data-resume-study]').click()
  await wait(p,'.wordList a')
  assert.match(p.url(),/#[/]study[/]jp-l01[/]/)
  assert.equal(await p.evaluate(pages),0)
  console.log('PASS mobile, clean restore route, legacy reader bridges, review, separate progress')
  assert.deepEqual(unexpected,[])
}finally{
  await browser?.close()
  await server?.close()
}
