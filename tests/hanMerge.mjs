import assert from 'node:assert/strict'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {preview} from 'vite'
import {stores} from './legacy.mjs'
import {digest} from '../app/src/pack.ts'

assert.ok(!process.env.JPD_SITE)
const channel=process.env.JPD_BROWSER||'chrome'
const capture=process.argv.includes('--capture')
const out='local/han-viet/pre-merge/'+channel+'/'
if(capture)mkdirSync(out,{recursive:true})
const errors=[],servers=[],points=[]
let browser
async function serve(outDir){
 const server=await preview({configFile:false,base:'/jpd316/',appType:'mpa',build:{outDir},preview:{host:'127.0.0.1',port:4464,strictPort:false}})
 servers.push(server)
 return 'http://127.0.0.1:'+server.httpServer.address().port+'/jpd316/'
}
const B=(p,name)=>p.getByRole('button',{name,exact:true})
const wait=(p,s)=>p.locator(s).first().waitFor()
const shot=async(p,name)=>{if(capture)await p.screenshot({path:out+name+'.png',animations:'disabled'})}
const idle=async p=>{
 await p.locator('.saving').waitFor({state:'detached'})
 await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
}
async function start(root,route=''){
 const ctx=await browser.newContext({viewport:{width:1366,height:768},serviceWorkers:'block',hasTouch:true,isMobile:true})
 await ctx.route('**/*',r=>{
  if(r.request().method()==='GET'&&r.request().url().startsWith(root))return r.continue()
  errors.push('Request outside fixture')
  return r.abort()
 })
 const p=await ctx.newPage()
 p.setDefaultTimeout(15000)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,180))})
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status())})
 await p.goto(root+route)
 return p
}
const fee='参加費',long='人間は生きものであることの再認識'
async function star(p,root,word){
 await p.goto(root+'#/library')
 await p.getByLabel('Tìm trong mọi bài').fill(word)
 const id=word===fee?'unit-trace-8659fa0774':'u-ext-f1710b8769d9'
 await p.locator('[data-unit="'+id+'"]').first().click()
 await wait(p,'.vDetail[data-item="'+id+'"]')
 await p.locator('.vDetail .vStar').click()
 await wait(p,'.vDetail .vStar[aria-pressed=true]')
 await idle(p)
}
async function flip(p){
 await p.getByRole('link',{name:'Bộ học',exact:true}).first().click()
 await B(p,'Ôn ngay').click()
 await wait(p,'.vFace')
}
const sizes=[[568,320],[640,320],[667,320],[667,375],[740,360],[844,390],[320,568],[390,844]]
async function measure(p,locator,tag){
 const row=await locator.evaluate(el=>{
  const r=el.getBoundingClientRect(),host=document.querySelector('.vFaceScroll').getBoundingClientRect()
  const hits=[[3,3],[r.width-4,3],[r.width/2,r.height/2],[3,r.height-4],[r.width-4,r.height-4]].map(([x,y])=>el.contains(document.elementFromPoint(r.x+x,r.y+y)))
  return {w:innerWidth,h:innerHeight,top:r.top,bottom:r.bottom,height:r.height,visible:Math.min(host.bottom,r.bottom)-Math.max(r.top,host.top),hits,
   overflow:document.documentElement.scrollWidth-innerWidth,scroll:document.querySelector('.vFaceScroll').scrollTop}
 })
 points.push({tag,...row})
 return row
}
const historyKey=p=>p.evaluate(()=>history.state.key)
async function atDepth(p,n,url){
 await p.waitForFunction(n=>document.querySelectorAll('dialog[open]').length===n,n)
 await idle(p)
 assert.equal(p.url(),url)
 assert.equal(await p.locator('.hvPanel').count(),Number(n>0))
 assert.equal(await p.locator('dialog .vLetter').count(),Number(n===2))
}
async function panel(p){
 await p.locator('.hvRead').tap()
 await wait(p,'.hvPanel')
}
async function kanji(p){
 await p.locator('.hvPanel .vHanPart>button').last().click()
 await B(p,'Xem chữ 費').click()
 await wait(p,'dialog .vLetter')
}
async function historyTest(root){
 const p=await start(root)
 await star(p,root,fee)
 await star(p,root,long)
 await flip(p)
 if(await p.locator('.vFace strong').innerText()!==fee)await B(p,'Tiếp theo').click()
 await p.locator('.vFace strong').filter({hasText:fee}).waitFor()
 await p.setViewportSize({width:390,height:844})
 await p.locator('.vFace').tap()
 await wait(p,'.hvRead')
 await idle(p)
 const url=p.url(),base=await historyKey(p)
 const snap=async()=>digest(await stores(p,['flips','stars','runs','attempts','cardStates','reviewSessions','reviewEvents']))
 const before=await snap()
 const original=async()=>{
  await atDepth(p,0,url)
  assert.equal(await historyKey(p),base)
  assert.equal(await p.locator('.hvLine').innerText(),'THAM GIA PHÍ')
  assert.ok(await p.locator('.hvRead').evaluate(el=>el===document.activeElement))
  assert.equal(await snap(),before)
 }
 await panel(p)
 await p.goBack()
 await original()
 await p.goForward()
 await atDepth(p,1,url)
 await kanji(p)
 await shot(p,'kanji')
 await p.goBack()
 await atDepth(p,1,url)
 assert.ok(await B(p,'Xem chữ 費').evaluate(el=>el===document.activeElement))
 await shot(p,'panel')
 await p.goBack()
 await original()
 await shot(p,'return')
 await p.goForward()
 await atDepth(p,1,url)
 await p.goForward()
 await atDepth(p,2,url)
 await p.keyboard.press('Escape')
 await atDepth(p,1,url)
 await B(p,'Đóng').click()
 await original()
 await panel(p)
 await kanji(p)
 await p.locator('dialog[open]').last().getByRole('button',{name:'Đóng',exact:true}).click()
 await atDepth(p,1,url)
 await p.keyboard.press('Escape')
 await original()

 // The new face must not consume a Forward intended for the previous answer.
 const next=await B(p,'Tiếp theo').isVisible()?'Tiếp theo':'Trước'
 await B(p,next).click()
 await p.locator('.hvRead').waitFor({state:'detached'})
 await p.locator('.vFace').click()
 await wait(p,'.hvRead')
 const changed=await p.locator('.hvLine').innerText()
 assert.notEqual(changed,'THAM GIA PHÍ')
 await p.goForward()
 await p.waitForFunction(k=>history.state.key===k,base)
 await atDepth(p,0,url)
 assert.equal(await p.locator('.hvLine').innerText(),changed)
 await B(p,next==='Tiếp theo'?'Trước':'Tiếp theo').click()
 await p.locator('.hvRead').waitFor({state:'detached'})
 await p.locator('.vFace').click()
 await panel(p)
 await kanji(p)
 const peer=await p.context().newPage()
 await peer.goto(root+'#/settings')
 const pref=peer.getByRole('switch',{name:'Âm Hán Việt',exact:true})
 await pref.click()
 await p.locator('.hvRead').waitFor({state:'detached'})
 await p.waitForFunction(k=>history.state.key===k,base)
 await atDepth(p,0,url)
 await pref.click()
 await wait(p,'.hvRead')
 await p.bringToFront()
 await p.goBack()
 await p.waitForURL('**/#/sets')
 await p.context().close()
 console.log('PASS Back and Forward, nested focus, Escape, close, next card and other tab')
}
async function geometry(root,word){
 const p=await start(root)
 await star(p,root,word)
 await flip(p)
 for(const reverse of [false,true]){
  if(reverse)await B(p,'Đảo chiều thẻ').click()
  for(const [width,height] of sizes){
   await p.setViewportSize({width,height})
   const button=p.locator('.vFace')
   await idle(p)
   const controls=p.locator('.vControls')
   assert.equal(await controls.locator('button').count(),2)
   const before=await controls.boundingBox()
   await button.tap()
   await wait(p,'.hvRead')
   await idle(p)
   const tag=(word===fee?'short':'long')+(reverse?'-vi':'-ja')
   assert.equal(await p.locator(reverse?'.vBack b':'.vFace strong').innerText(),word)
   assert.equal(await p.locator('.vFace .hvRead').count(),0)
   for(const [label,el] of [['lookup',p.locator('.hvRead')],['flip',button],['next',B(p,'Hoàn tất')]]){
    const r=await measure(p,el,tag+'-'+label)
    assert.ok(r.hits.every(Boolean)&&r.height>=43.9&&!r.scroll&&r.overflow<2&&r.top>=0&&r.bottom<=height+.1,JSON.stringify(r))
    if(label==='lookup')assert.ok(r.visible>=r.height-.1)
    if(label==='flip')assert.deepEqual(await controls.boundingBox(),before)
   }
   if(width===568||width===390)await shot(p,tag+'-'+width)
   if(width===568){
    const offset=()=>p.locator('.vFace').evaluate(el=>el.scrollTop)
    const scrolled=await p.locator('.vFace').evaluate(el=>{el.scrollTop=el.scrollHeight;return el.scrollTop})
    const url=p.url()
    await panel(p)
    await p.goBack()
    await atDepth(p,0,url)
    assert.equal(await offset(),scrolled)
   }
   await button.click()
   await p.locator('.hvRead').waitFor({state:'detached'})
  }
 }
 await p.context().close()
 console.log('PASS two directions × eight sizes × three controls × five points',word)
}
async function backups(root,withCompatibility){
 const p=await start(root)
 await star(p,root,fee)
 await flip(p)
 await p.locator('.vFace').click()
 await wait(p,'.vBack')
 await idle(p)
 await p.goto(root+'#/review/backup')
 const take=async name=>{
  const [download]=await Promise.all([p.waitForEvent('download'),B(p,name).click()])
  const data=JSON.parse(readFileSync(await download.path(),'utf8'))
  const {checksum,...payload}=data
  assert.equal(await digest(payload),checksum)
  assert.equal(data.version,4)
  assert.equal(data.database,6)
  assert.equal(data.stores.stars.length,1)
  assert.ok(data.stores.flips[0].back)
  return data
 }
 const full=await take('Xuất bản sao JSON')
 if(!withCompatibility){
  await p.context().close()
  return {full}
 }
 assert.equal(full.display.hanViet,true)
 assert.equal(full.display.hanVietInList,false)
 await p.getByText('Dùng lại phiên bản trước Hán Việt',{exact:true}).click()
 const compatible=await take('Xuất bản sao tương thích')
 const {dark,vi,ruby,auto}=full.display
 assert.deepEqual(compatible.display,{dark,vi,ruby,auto})
 assert.equal(await digest(compatible.stores),await digest(full.stores))
 assert.deepEqual(compatible.counts,full.counts)
 assert.deepEqual(compatible.versions,full.versions)
 assert.deepEqual((await take('Xuất bản sao JSON')).display,full.display)
 await shot(p,'backup')
 await p.context().close()
 return {full,compatible}
}
async function restore(root,data,label,reject=false){
 const p=await start(root,'#/review/backup')
 await wait(p,'.srsFile')
 const keys=Object.keys(data.stores)
 const initial=await digest(await stores(p,keys))
 await p.locator('.srsFile input').setInputFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
 const apply=B(p,'Phục hồi vào hồ sơ trống')
 if(reject){
  await p.getByText(/Bản sao không hợp lệ hoặc khác phiên bản/).first().waitFor()
  assert.equal(await apply.count(),0)
  assert.equal(await digest(await stores(p,keys)),initial)
 }else{
  await apply.click()
  await wait(p,'.srsHero')
  assert.equal(await digest(await stores(p,keys)),await digest(data.stores))
  await p.goto(root+'#/sets')
  await p.getByText(fee,{exact:true}).first().waitFor()
  await shot(p,label)
 }
 await p.context().close()
 console.log('PASS',label)
}
async function matrix(root,previous){
 const {full,compatible}=await backups(root,true)
 await restore(root,full,'full-current')
 await restore(root,compatible,'compatible-current')
 await restore(root,{...compatible,display:{...compatible.display,auto:!compatible.display.auto}},'tampered',true)
 // Extra local check against a separately built historical release. CI needs only the current dist.
 if(previous){
  const old=await serve(previous)
  const legacy=await backups(old,false)
  await restore(old,legacy.full,'old-old')
  await restore(root,legacy.full,'old-current')
  await restore(old,full,'old-rejects-full',true)
  await restore(old,compatible,'compatible-old')
 }
}

const limit=setTimeout(()=>{console.error('Timed out testing history or backup');process.exitCode=1;void browser?.close()},300000)
try{
 const root=await serve('dist')
 browser=await chromium.launch({channel})
 console.log(channel,browser.version())
 await historyTest(root)
 for(const word of [long,fee])await geometry(root,word)
 assert.equal(points.length,96)
 await matrix(root,process.argv.find(arg=>arg.startsWith('--previous='))?.slice('--previous='.length))
 assert.deepEqual(errors,[])
}finally{
 clearTimeout(limit)
 if(capture)writeFileSync(out+'points.json',JSON.stringify(points,null,2))
 await browser?.close()
 for(const server of servers)await server.close()
}
