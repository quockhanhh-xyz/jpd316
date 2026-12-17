import {fixture} from './fixture.ts'

import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdtemp,readFile,rm,mkdir,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'

const clean=process.argv.includes('--clean')
const port=clean?4183:process.argv.includes('--preview')?4173:5173
let server
const root='http://127.0.0.1:'+port+'/'
import {enabled as capture,evidence} from './evidence.mjs'
const privateFile=process.argv.includes('--catalog')?process.env.JPD_CATALOG:undefined
if(process.argv.includes('--catalog')&&!privateFile)throw Error('Thiếu JPD_CATALOG để thử bộ chọn tệp.')
const profile=await mkdtemp(join(tmpdir(),'jpd316-test-'))
const failures=[]
let requests=0
let context,page
const marker=process.argv.includes('--probe')?await readFile('local/privacy-probe-02.txt','utf8').then(s=>s.trim()):null
async function launch(zoom=false){
  const dir=join(profile,zoom?'zoom':'normal')
  if(zoom){
    await mkdir(join(dir,'Default'),{recursive:true})
    await writeFile(join(dir,'Default','Preferences'),JSON.stringify({partition:{default_zoom_level:{x:Math.log(1.25)/Math.log(1.2)}}}))
  }
  context=await chromium.launchPersistentContext(dir,{channel:'chrome',headless:true,viewport:zoom?null:{width:1440,height:900},serviceWorkers:'block',args:['--disable-background-networking','--disable-sync','--window-size=1440,900']})
  await context.route('**/*',route=>{
    const r=route.request()
    requests++
    if(!r.url().startsWith(root)||r.method()!=='GET'||(marker&&r.url().includes(marker))){
      failures.push('Yêu cầu ngoài phạm vi')
      return route.abort()
    }
    return route.continue()
  })
  context.on('response',r=>{
    if(r.status()>=400)failures.push('HTTP '+r.status()+' '+new URL(r.url()).pathname.split('/').at(-1))
  })
  page=context.pages()[0]??await context.newPage()
  page.setDefaultTimeout(9000)
  page.on('pageerror',e=>failures.push('JS '+e.name))
  page.on('console',msg=>{if(msg.type()==='error')failures.push('console '+(privateFile?'error':msg.text().slice(0,130)))})
  page.on('websocket',ws=>{
    if(!ws.url().startsWith('ws://127.0.0.1:'+port+'/'))failures.push('WebSocket ngoài')
    ws.on('framesent',({payload})=>{
      if(!String(payload).includes('ping'))failures.push('Gửi ngoài nhịp Vite')
    })
  })
}
const find=s=>page.locator(s)
const role=(name,r='button')=>page.getByRole(r,{name,exact:true})
const link=name=>role(name,'link')
const click=async s=>{await find(s).first().click();await frame()}
const text=async s=>find(s).first().textContent()
const focused=async s=>page.waitForFunction(s=>document.activeElement?.matches(s),s)
const frame=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
const ready=async s=>{await find(s).first().waitFor();await page.evaluate(()=>document.fonts.ready)}
const occurrence=id=>'[data-occurrence="'+id+'"]'
const related=id=>'[data-related="'+id+'"]'
const tab=id=>'[data-tab="'+id+'"]'
async function shot(name){
  if(!capture)return
  await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())))
  const path=name+'.png'
  if(name==='zoom'){
    const client=await context.newCDPSession(page)
    const pic=await client.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false})
    await evidence(page,path,Buffer.from(pic.data,'base64'))
    await client.detach()
  }else await evidence(page,path,await page.screenshot({animations:'disabled',fullPage:true}))
}
async function first(){
  await page.goto(root)
  await ready('.home')
  await shot('home')
  await link('Vào học thử').click()
  await ready('.message')
  await click(occurrence('suggest-west-1'))
  await ready('.entry')
  await shot('lookup')
  assert.equal(await text('.entry strong'),'西口')
}
try{
  if(clean)server=await (await import('vite')).preview({preview:{port,strictPort:true}})
  await launch()
  await first()
  assert.deepEqual(failures,[])
  console.log('OK home, demo, lookup')

  await click(related('k-west'))
  await ready('.facts')
  assert.equal(await text('.entry strong'),'西')
  await page.goBack()
  await ready(related('k-west'))
  await page.goForward()
  await ready('.facts')
  await click(related('west'))
  await click(related('k-gate'))
  await ready('.facts')
  assert.equal(await text('.entry strong'),'口')
  await page.keyboard.press('Escape')
  await focused(occurrence('suggest-west-1'))
  await click(occurrence('confirm-west-1'))
  await click(related('check'))
  await ready('.correction')
  assert.equal(await find('.entry .example').count(),3)
  await click('.panelFoot .textlink')
  await focused(occurrence('confirm-west-1'))
  await click(tab('word'))
  const search=role('Tìm kiếm','searchbox')
  for(const q of ['にしぐち','cua tay','西口']){
    await search.fill(q)
    assert.equal(await find('.result').count(),1)
    assert.equal(await text('.result strong'),'西口')
  }
  await search.fill('not-found')
  await ready('.empty')
  await search.fill('cua tay')
  await click('.result')
  await role('Mục sau').click()
  await find('.entry strong').filter({hasText:'時計'}).waitFor()
  assert.equal(await text('.entry strong'),'時計')
  await role('Mục trước').click()
  await ready(related('k-west'))
  await page.keyboard.press('Escape')
  await focused('[data-entry="west"]')
  for(const t of ['grammar','kanji']){
    await click(tab(t))
    await click('.result')
    await ready(t==='kanji'?'.compound':'.correction')
    await role('Đóng tra cứu').click()
  }
  await click(tab('scene'))
  await click('.practiceLink')
  await role('Mở gợi ý').click()
  await role('So với câu mẫu').click()
  await page.reload()
  await ready('.practice .example')
  await role('Đọc lại tình huống').click()
  await role('Nghĩa Việt','switch').click()
  assert.equal(await find('.message .translation').count(),0)
  await role('Nghĩa Việt','switch').click()
  await click(occurrence('suggest-west-1'))
  await click(related('k-gate'))
  await role('Chế độ tối').click()
  await ready('.dark .facts')
  await shot('dark')
  await role('Furigana','switch').click()
  await find('.details').evaluate(el=>{el.scrollTop=105})
  await page.waitForFunction(()=>document.querySelector('.details').scrollTop>0)
  const deep=page.url()
  await link('JPD316 · Trang chủ').click()
  await ready('.resume')
  assert.ok((await text('.resume')).includes('口'))
  await context.close()
  await launch()
  await page.goto(root)
  await link('Tiếp tục học').click()
  await ready('.dark .facts')
  assert.equal(await find('rt').count(),0)
  assert.equal(await text('.entry strong'),'口')
  assert.equal(page.url(),deep)
  assert.ok(await find('.details').evaluate(el=>el.scrollTop>0))
  await page.reload()
  await ready('.dark .facts')
  assert.equal(page.url(),deep)
  const invalid=deep.replace(/k-gate$/,'gone')
  await page.goto(invalid)
  await ready('.warning')
  await link('JPD316 · Trang chủ').click()
  await link('Tiếp tục học').click()
  await ready('.facts')
  assert.equal(page.url(),deep)
  await ready('.facts')
  console.log('OK four tabs, practice, history, IME-safe focus, reload, persistent profile, invalid ID')
  await role('Furigana','switch').click()
  await role('Đóng tra cứu').click()
  await focused(occurrence('suggest-west-1'))
  const dims=[[1440,900,1],[1280,800,1],[1152,720,1.25],[360,800,1]]
  const cdp=await context.newCDPSession(page)
  for(const theme of ['dark','light']){
    if(theme==='light')await role('Chế độ sáng').click()
    for(const [width,height,scale] of dims){
      await page.setViewportSize({width,height})
      await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:scale,mobile:false})
      await ready('.message')
      assert.equal(await page.evaluate(()=>window.devicePixelRatio),scale)
      assert.equal(await page.evaluate(()=>document.querySelector('.shell').classList.contains('dark')),theme==='dark')
      await click(occurrence('suggest-west-1'))
      await ready('.details')
      assert.deepEqual(await page.evaluate(()=>{
        const elements=[document.documentElement,...document.querySelectorAll('.center,.details,.panel,.side,.message,.bubble')]
        const inside=el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth}
        return [
          ...elements.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth-el.clientWidth]),
          ...['.panelHead button','.panelFoot .textlink','.marked'].filter(s=>!inside(document.querySelector(s))),
          ...[...document.querySelectorAll('rt')].map(el=>{
            const r=el.getBoundingClientRect(),line=el.closest('.ja').getBoundingClientRect()
            return [r.width,r.height,r.top-line.top,line.bottom-r.bottom]
          }).filter(([w,h,t,b])=>w<=0||h<=0||t< -1||b< -1).slice(0,3)]
      }),[],'geometry '+theme+' '+width)
      if(width===360&&theme==='light')await shot('mobile-panel')

      await page.keyboard.press('Escape')
      await focused(occurrence('suggest-west-1'))
      if(width===360&&theme==='light')await shot('mobile')
      await link('JPD316 · Trang chủ').click()
      await ready('.home')
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await link('Tiếp tục học').click()
      await ready('.message')
    }
  }
  await cdp.send('Emulation.clearDeviceMetricsOverride')
  await page.setViewportSize({width:1440,height:900})
  await click(occurrence('confirm-west-1'))
  await ready('.panel')
  await page.setViewportSize({width:360,height:800})
  await page.keyboard.press('Escape')
  await focused(occurrence('confirm-west-1'))
  await page.setViewportSize({width:1440,height:900})
  await click(occurrence('confirm-west-1'))
  await ready('.panel')
  await find('.panelHead button').evaluate(el=>el.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'Escape',isComposing:true})))
  assert.equal(await find('.panel').count(),1)
  console.log('OK two themes at 1440, 1280, 1152 @1.25, 360; resizing and IME')
  const last=page.url()
  await link('Cài đặt').click()
  await link('Dữ liệu trên máy').click()
  await ready('.picker')
  async function choose(file){
    const chooser=page.waitForEvent('filechooser')
    await role('Chọn tệp để xem danh mục').click()
    await (await chooser).setFiles(file)
  }
  async function fake(data){
    await choose({name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
  }
  for(const [mutate,match] of [
    [d=>{d.schemaVersion=0},'Phiên bản'],
    [d=>{d.items[0].id='tree-b'},'trùng'],
    [d=>{d.items[0].related=['orphan']},'Liên kết'],
    [d=>{d.items[0].locations[0].pdf=9},'Nguồn']
  ]){
    const d=fixture();mutate(d);await fake(d)
    await ready('.picker .warning')
    assert.ok((await text('.picker .warning')).includes(match))
  }
  const demo=fixture()
  if(marker)demo.items[0].vi=marker
  await fake(demo)
  await ready('.metrics')
  assert.deepEqual(await find('.metrics b').allTextContents(),['2','2','0','2','1'])
  await role('Đóng danh mục').click()
  if(privateFile){
    const expected=JSON.parse(process.env.JPD_TOTALS??'[]')
    assert.ok(expected.length>5,'Thiếu các tổng cần đối chiếu')
    for(const action of ['close','reload']){
      await choose(resolve(privateFile))
      await ready('.metrics,.picker .warning')
      if(await find('.picker .warning').count())throw Error('Danh mục bị từ chối. '+await text('.picker .warning'))
      await click('.groups summary')
      const stats=await find('.metrics b').allTextContents()
      for(const k of ['grammar','kanji','read','wm'])stats.push(await text('[data-group="'+k+'"] td:nth-child(2)'))
      assert.ok(stats.join(',')===expected.join(','),'Các tổng không khớp')
      await find('select').nth(0).selectOption({index:1})
      await find('select').nth(0).selectOption({index:0})
      await find('select').nth(1).selectOption('grammar')
      await find('select').nth(2).selectOption('grammar')
      assert.equal(await find('.records details').count(),Math.min(12,expected[5]))
      await click('.records summary')
      assert.ok(await find('.records details[open] li').count()>0)
      await find('input[type=search]').evaluate(el=>{
        const s=document.querySelector('.records summary b').textContent
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,s)
        el.dispatchEvent(new Event('input',{bubbles:true}))
      })
      assert.ok(await find('.records details').count()>0)
      if(action==='close')await role('Đóng danh mục').click()
      else await page.reload()
      await ready('.picker')
      assert.equal(await find('.metrics').count(),0)
      assert.equal(await find('input[type=file]').evaluate(el=>el.files.length),0)
    }
    console.log('OK private file picker, all reference totals and groups, filters, locations, close and reload')
  }
  await link('Tiếp tục học').click()
  await ready('.entry')
  assert.equal(page.url(),last)
  assert.ok(await page.evaluate(async token=>{
    const dbs=await indexedDB.databases()
    if(dbs.length!==1||dbs[0].name!=='jpd316-study')return false
    const db=await new Promise(resolve=>{const req=indexedDB.open(dbs[0].name);req.onsuccess=()=>resolve(req.result)})
    const records=await new Promise(resolve=>{const req=db.transaction('sessions').objectStore('sessions').getAll();req.onsuccess=()=>resolve(req.result)})
    db.close()
    return records.length===1&&records[0].anchor==='confirm-west-1'&&Object.keys(localStorage).every(k=>k==='jpd316:display')&&
      (!token||!JSON.stringify([records,localStorage,sessionStorage]).includes(token))
  },marker))
  console.log('OK file errors, synthetic catalog, bookmark unchanged')
  await link('JPD316 · Trang chủ').click()
  await page.reload()
  await ready('.home')
  async function keyTo(selector){
    for(let i=0;i<55;i++){
      if(await page.evaluate(s=>document.activeElement?.matches(s),selector)){
        await page.keyboard.press('Enter')
        await frame()
        return
      }
      await page.keyboard.press('Tab')
    }
    throw Error('Không đến được bằng Tab '+selector)
  }
  await keyTo('.heroCopy .textlink')
  await ready('.message')
  await keyTo(occurrence('suggest-west-1'))
  await keyTo(related('k-west'))
  await keyTo(related('west'))
  await keyTo(related('suggestion'))
  await page.keyboard.press('Escape')
  await focused(occurrence('suggest-west-1'))
  await keyTo('.bottomAction button')
  await keyTo('.practice .secondary')
  await keyTo('.practice .primary')
  await ready('.practice .example')
  await keyTo('.brand')
  await keyTo('.heroCopy .primary')
  await ready('.practice .example')
  await keyTo('.practice .textlink')
  await ready('.message')
  console.log('OK Tab, Enter, Escape: home > word > kanji > word > grammar > exact origin > hint > sample > home > continue')
  await context.addInitScript(()=>{
    for(const name of ['indexedDB','localStorage'])Object.defineProperty(window,name,{get(){throw new DOMException('blocked','SecurityError')}})
  })
  await page.goto(root)
  await page.reload()
  await ready('.warning')
  await link('Vào học thử').click()
  await click(occurrence('plan-east-2'))
  await ready('.entry')
  console.log('OK storage denied, temporary learning available')
  await context.close()
  await launch(true)
  await page.goto(root)
  await link('Vào học thử').click()
  await click(occurrence('suggest-west-1'))
  await ready('.entry')
  for(const theme of ['light','dark']){
    if(theme==='dark'){await role('Chế độ tối').click();await ready('.dark .entry')}
    assert.ok(await page.evaluate(()=>{
      const visible=el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.bottom<=innerHeight&&r.right<=innerWidth}
      return Math.abs(devicePixelRatio-1.25)<0.001&&
        [document.documentElement,...document.querySelectorAll('.center,.details,.bubble')].every(el=>el.scrollWidth<=el.clientWidth+1)&&
        [...document.querySelectorAll('rt')].every(el=>el.getBoundingClientRect().top>=el.closest('.ja').getBoundingClientRect().top-1)&&
        ['.panelFoot .textlink','.panelHead button','.marked'].every(s=>visible(document.querySelector(s)))
    }))
    if(theme==='light')await shot('zoom')
  }
  await page.keyboard.press('Escape')
  await focused(occurrence('suggest-west-1'))
  console.log('OK Chrome zoom 125%, light and dark')

  assert.deepEqual(failures,[])
  console.log('OK',port,requests,'HTTP requests, local GET only')
} finally {
  if(failures.length)console.error(failures.slice(0,8))
  await context?.close()
  await server?.close()
  await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:400})
}
