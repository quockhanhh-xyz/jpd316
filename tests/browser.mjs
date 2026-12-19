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
const row=id=>'[data-entry="'+id+'"]'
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
  await ready('.wordList')
  await click(row('west'))
  await ready('.entry')
  await shot('lookup')
  assert.ok((await text('.entry h2')).includes('西'))
}
try{
  if(clean)server=await (await import('vite')).preview({preview:{port,strictPort:true}})
  await launch()
  await first()
  assert.deepEqual(failures,[])
  console.log('OK home, demo, lookup')

  await click('[data-related="k-west"]')
  await ready('.facts')
  assert.ok((await text('.entry h2')).includes('西'))
  await click('[data-related="west"]')
  await ready('.entry .pos')
  assert.deepEqual(await find('.vTabs a').allTextContents(),['Từ vựng','Ngữ pháp','Kanji'])
  await find('.vTabs a').nth(1).click()
  await click('.wordList a')
  await ready('.entry .correction')
  await page.goBack()
  await find('.entry').waitFor({state:'detached'})
  const old=root+'#/learn/rendezvous/messages/confirm/scene/read/confirm-west-1/west'
  await page.goto(old)
  await ready('.entryActions')
  await page.waitForURL(/confirm\/word\/read\/confirm-west-1\/west/)
  const valid=page.url()
  await page.reload()
  await ready('.entry')
  assert.equal(page.url(),valid)
  await page.goto(valid+'-missing')
  await ready('.wordList')
  await page.waitForURL(url=>!url.hash.includes('missing'))
  assert.equal(await find('.entry').count(),0)
  await page.goto(valid)
  await ready('.entryActions')
  await context.close()
  await launch()
  await page.goto(root)
  await link('Tiếp tục học').click()
  await ready('.entry')
  assert.equal(page.url(),valid)
  console.log('OK three groups, links between entries, Back, old URL, reload, persistent profile and invalid ID')
  for(const theme of ['light','dark']){
    if(theme==='dark')await role('Chế độ tối').click()
    for(const width of [1440,1280,1152,768,390,360,320]){
      await page.setViewportSize({width,height:width<400?640:900})
      await frame()
      await ready('.entry')
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
      assert.ok(await find('.vDetail .vStar').isVisible())
      if(width===360||width===1440)await shot(theme+'-'+width)
    }
  }
  await role('Chế độ sáng').click()
  await page.setViewportSize({width:1440,height:900})
  await link('Danh sách').click()
  const input=page.locator('.vIndex input')
  await input.focus()
  await input.evaluate(e=>e.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true})))
  await input.fill('西')
  await input.evaluate(e=>e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,isComposing:true})))
  await focused('.vIndex input')
  await input.evaluate(e=>e.dispatchEvent(new CompositionEvent('compositionend',{data:'西',bubbles:true})))
  await ready(row('west'))
  await page.goto(valid)
  await ready('.entryActions')
  console.log('OK light and dark at 320–1440, resize and IME')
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
  await keyTo('.resume a')
  await ready('.entryActions')
  await keyTo('.vDetail a')
  await ready('.wordList')
  await keyTo(row('west'))
  await ready('.entry')
  await keyTo('[data-related="k-west"]')
  await ready('.facts')
  await keyTo('[data-related="west"]')
  await ready('.entry .pos')
  console.log('OK Tab, Enter, home > resume > list > word > kanji > word')
  await context.addInitScript(()=>{
    for(const name of ['indexedDB','localStorage'])Object.defineProperty(window,name,{get(){throw new DOMException('blocked','SecurityError')}})
  })
  await page.goto(root)
  await page.reload()
  await ready('.warning')
  await link('Vào học thử').click()
  await click(row('west'))
  await ready('.entry')
  console.log('OK storage denied, temporary learning available')
  await context.close()
  await launch(true)
  await page.goto(root)
  await link('Vào học thử').click()
  await click(row('west'))
  await ready('.entry')
  for(const theme of ['light','dark']){
    if(theme==='dark'){await role('Chế độ tối').click();await ready('.dark .entry')}
    assert.ok(await page.evaluate(()=>{
      const visible=el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.bottom<=innerHeight&&r.right<=innerWidth}
      return Math.abs(devicePixelRatio-1.25)<0.001&&
        [document.documentElement,...document.querySelectorAll('.vSplit,.vDetail,.vIndex')].every(el=>el.scrollWidth<=el.clientWidth+1)&&
        ['.vDetail .vStar','.vDetail a','.entry h2'].every(s=>visible(document.querySelector(s)))
    }))
    if(theme==='light')await shot('zoom')
  }
  await link('Danh sách').click()
  await ready(row('west'))
  console.log('OK Chrome zoom 125%, light and dark')

  assert.deepEqual(failures,[])
  console.log('OK',port,requests,'HTTP requests, local GET only')
} finally {
  if(failures.length)console.error(failures.slice(0,8))
  await context?.close()
  await server?.close()
  await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:400})
}
