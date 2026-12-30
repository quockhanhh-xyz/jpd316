import assert from 'node:assert/strict'
import fs from 'node:fs'
import {preview} from 'vite'
import {chromium} from 'playwright'
import {stores} from './legacy.mjs'

const channel=process.env.JPD_BROWSER||'chrome'
assert.ok(['chrome','msedge'].includes(channel))
const output=process.argv.includes('--capture')?'local/ui-v2/UI-04/'+channel+'/':''
if(output)fs.mkdirSync(output,{recursive:true})
const server=await preview({configFile:false,base:'/jpd316/',appType:'mpa',build:{outDir:'dist'},preview:{host:'127.0.0.1',port:4447,strictPort:false}})
const root='http://127.0.0.1:'+server.httpServer.address().port+'/jpd316/'
const checks=[],errors=[],measurements=[],states=[]
let browser
const btn=(p,name)=>p.getByRole('button',{name,exact:true})
const first=(p,sel)=>p.locator(sel).first()
const get=async(p,name)=>(await stores(p,[name]))[name]
const reading=async p=>(await get(p,'reading')).find(x=>x.id==='jp-l01')
const wait=async(p,s)=>first(p,s).waitFor()
const size=async(p,width,height)=>{await p.setViewportSize({width,height});await settle(p)}
const settle=p=>p.evaluate(async()=>{
 await document.fonts.ready
 await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
})
const photo=async(p,name)=>{
 await settle(p)
 if(output)await p.screenshot({path:output+name+'.png',animations:'disabled'})
}
async function inspect(p,locator,label,usable=true){
 await settle(p)
 const info=await locator.evaluate(el=>{
  const r=el.getBoundingClientRect(),vv=visualViewport,ancestors=[]
  const inside=(a,x,y)=>x>=a.left-1&&x<=a.right+1&&y>=a.top-1&&y<=a.bottom+1
  const contains=a=>inside(a,r.left,r.top)&&inside(a,r.right,r.bottom)
  const viewport={left:vv.offsetLeft,top:vv.offsetTop,right:vv.offsetLeft+vv.width,bottom:vv.offsetTop+vv.height}
  let visible=contains(viewport)
  for(let a=el.parentElement;a;a=a.parentElement){
   const style=getComputedStyle(a)
   if(style.overflowX==='visible'&&style.overflowY==='visible')continue
   const box=a.getBoundingClientRect()
   const bounds={left:box.left+a.clientLeft,top:box.top+a.clientTop,right:box.left+a.clientLeft+a.clientWidth,bottom:box.top+a.clientTop+a.clientHeight}
   ancestors.push({name:a.className,bounds,scrollTop:a.scrollTop})
   if(!contains(bounds))visible=false
  }
  const points=[[.5,.5],[.12,.12],[.88,.12],[.12,.88],[.88,.88]].map(([u,v])=>{
   const x=r.left+u*r.width,y=r.top+v*r.height
   return {x,y,hit:el.contains(document.elementFromPoint(x,y))}
  })
  const body=document.querySelector('.vDetailBody')
  return {id:document.querySelector('.vDetail')?.dataset.item,title:document.querySelector('.vEntry h2')?.textContent,
   location:location.hash,progress:document.querySelector('.vBottom small')?.innerText,group:document.querySelector('.vBottom')?.dataset.scope,
   width:innerWidth,height:innerHeight,visible,viewport,ancestors,points,rect:r.toJSON(),disabled:el.matches(':disabled'),windowY:scrollY,
   itemHeight:body?.clientHeight,itemScroll:body?.scrollTop,overflow:document.documentElement.scrollWidth-innerWidth}
 })
 measurements.push({label,...info})
 const hits=info.points.filter(t=>t.hit).length
 assert.ok(info.visible&&hits===5,label+' '+info.width+'×'+info.height+' '+hits+'/5 y='+info.rect.top+'…'+info.rect.bottom)
 assert.equal(info.disabled,!usable,label)
 assert.ok(info.overflow<=1&&info.rect.height>=43.9&&info.rect.width>=43.9,label+' overflow or undersized')
 return info
}
const next=p=>p.locator('.vBottom [aria-label="Mục tiếp theo"]')
const previous=p=>p.locator('.vBottom [aria-label="Mục trước"]')
const row=(p,id)=>p.locator('[data-unit="'+id+'"]')
const item=async(p,id)=>{await wait(p,'.vDetail[data-item="'+id+'"] .vEntry h2');await settle(p)}
const open=async(p,id)=>{await row(p,id).click();await item(p,id)}
const firstId='unit-3c51b2fb33',secondId='unit-20caa7b96a'
async function lesson(p){
 await p.goto(root)
 await p.locator('[data-resume-study]').click()
 await wait(p,'.vItems [data-unit]')
}
async function test(name,run,width=1366,height=768,touch=false){
 const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:'block',hasTouch:touch,isMobile:touch,acceptDownloads:true})
 ctx.setDefaultTimeout(15000)
 await ctx.route('**/*',route=>{
  const r=route.request()
  if(r.method()==='GET'&&(r.url().startsWith(root)||/^(blob:|data:)/.test(r.url())))return route.continue()
  errors.push('external request');return route.abort()
 })
 ctx.on('page',p=>{
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,120))})
  p.on('requestfailed',r=>{if(!r.failure()?.errorText?.includes('ERR_ABORTED'))errors.push(r.failure()?.errorText??'network failure')})
  p.on('pageerror',e=>errors.push(e.message.slice(0,120)))
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().split('?')[0])})
 })
 const p=await ctx.newPage()
 try{await run(p,ctx);checks.push(name);console.log('PASS',name)}
 catch(e){if(output)await p.screenshot({path:output+'error-'+checks.length+'.png'}).catch(()=>{});throw e}
 finally{await ctx.close()}
}
async function reader(p){
 await lesson(p)
 const ids=await p.locator('[data-unit]').evaluateAll(a=>a.map(e=>e.dataset.unit))
 const original=JSON.parse(fs.readFileSync('course/books/01.json','utf8')).items
 assert.equal(original.filter(x=>['lookup','word'].includes(x.kind)).length,232)
 assert.deepEqual(ids,original.filter(x=>x.kind==='word').map(x=>x.id))
 assert.equal(ids[1],secondId)
 await open(p,firstId)
 const n=next(p)
 await inspect(p,n,'新た')
 await inspect(p,previous(p),'start',false)
 assert.match(await p.locator('.vPractice').innerText(),/81 mục.*152 câu/)
 const dims=[[1366,768],[1280,720],[1440,900],[1518,730],[1897,912],[1024,700],[768,1024],[761,680],[760,680],[759,680],[320,568],[390,844],[430,932],[740,360]]
 for(const [w,h] of dims){
  await size(p,w,h)
  const info=await inspect(p,n,'新た')
  assert.ok(info.itemHeight>=Math.min(180,h*.39)&&info.itemScroll===0,'reader space '+w)
  await photo(p,'word-'+w)
  if(w===1366||w===1280){
   const len=await p.evaluate(()=>history.length)
   for(let k=1;k<=10;k++){
    const {x,y}=info.points[0]
    await p.mouse.click(x,y)
    await item(p,ids[k])
    const after=await inspect(p,n,'fixed-'+k)
    assert.equal(after.windowY,0)
    assert.ok(await p.locator('.vDetailTop .vPrimary,.vDetailTop .vScheduled').count()<=1)
    assert.ok(Math.abs(x-after.points[0].x)<1&&Math.abs(y-after.points[0].y)<1,'stationary target')
    assert.equal(after.progress,(k+1)+' / '+ids.length)
    assert.equal(await p.evaluate(()=>history.length),len)
    assert.ok(await row(p,ids[k]).evaluate(el=>{
     const a=el.getBoundingClientRect(),b=el.closest('.vItems').getBoundingClientRect()
     return el.ariaCurrent==='true'&&a.top>=b.top-1&&a.bottom<=b.bottom+1
    }))
    await photo(p,'step-'+w+'-'+k)
   }
   await inspect(p,previous(p),'back');await previous(p).click();await item(p,ids[9])
   await open(p,firstId)
  }
 }
 await size(p,1366,768)
 await first(p,'.vEntry summary').click()
 await inspect(p,n,'more')
 await first(p,'.privateEdit button').click()
 const field=p.locator('.privateEdit textarea').first()
 await field.fill('Thử ghi chú')
 await field.press('ArrowDown')
 await inspect(p,n,'note')
 await btn(p,'Tùy chọn').click()
 await wait(p,'dialog[open]')
 await photo(p,'options')
 await p.keyboard.press('Escape')
 await p.locator('dialog[open]').waitFor({state:'hidden'})
 assert.ok(await btn(p,'Tùy chọn').evaluate(el=>document.activeElement===el))
 assert.equal(await field.inputValue(),'Thử ghi chú')
 await inspect(p,n,'close options')
 await btn(p,'Lưu chỉnh sửa').click()
 await wait(p,'.myNote')
 await btn(p,'Thêm vào lịch').click()
 await wait(p,'.vScheduled')
 await inspect(p,n,'scheduled')
 assert.equal((await reading(p)).place.item,firstId)
 await p.locator('.vDetail .vStar').click()
 await wait(p,'.vDetail .vStar[aria-pressed=true]')
 await btn(p.locator('.vDetail'),'Thêm vào bộ').click()
 await wait(p,'dialog[open]')
 await p.keyboard.press('Escape')
 await inspect(p,n,'star & add')
 const search=p.locator('.vSearch input')
 await search.fill('掲示板')
 await wait(p,'.vBottom:has-text("Ngoài")')
 assert.doesNotMatch(await p.locator('.vBottom').innerText(),/0\s*\//)
 await btn(p.locator('.vBottom'),'Xóa bộ lọc').click()
 await inspect(p,n,'reset')
 await open(p,ids.at(-1))
 await inspect(p,n,'last',false)
 for(const [i,id] of [[1,'unit-grammar-bd8da44787'],[2,'unit-kanji-daa9a311ed']]){
  await p.locator('.vTab').nth(i).click();await open(p,id)
  for(const [w,h] of dims){
   await size(p,w,h);await inspect(p,n,'tab-'+i)
   if([1366,390].includes(w))await photo(p,'tab-'+i+'-'+w)
  }
  await size(p,1366,768)
 }
}
async function groupTest(p){
 await lesson(p)
 const ids=await p.locator('.vItems [data-unit]').evaluateAll(a=>a.map(e=>e.dataset.unit))
 const choose=async(custom=[])=>{
  await btn(p,'Tùy chọn').click()
  await btn(p.locator('dialog[open]'),'Học mới').click()
  if(custom.length){
   const pane=p.locator('dialog .journey')
   await pane.locator('summary').click()
   await pane.getByLabel('Phạm vi').selectOption({label:'Tự chọn'})
   for(const id of custom){
    const name=await row(p,id).locator('b').innerText()
    await btn(pane,name).first().click()
   }
  }
  await btn(p,'Học '+(custom.length||5)+' mục tiếp theo').click()
 }
 const verify=async(i,want,visited)=>{
  await item(p,want[i])
  const path=(await reading(p)).journey
  assert.equal(path.index,i)
  assert.deepEqual(path.ids,want)
  assert.equal(new Set(path.visited).size,visited)
  assert.equal(path.visited.length,visited)
  assert.equal(await p.locator('.vBottom small').innerText(),'Nhóm '+(i+1)+' / '+want.length)
  assert.equal(await next(p).count(),i+1===want.length?0:1)
  assert.ok(p.url().endsWith('/'+want[i]))
  assert.equal(await p.locator('button[aria-label="Mục tiếp theo"]').count(),await next(p).count())
  return path.token
 }
 await choose()
 const want=ids.slice(0,5)
 const token=await verify(0,want,1)
 await photo(p,'group1')
 const move=async(dir=1)=>{
  const b=dir===1?next(p):previous(p)
  const pos=await inspect(p,b,'group '+dir)
  await p.mouse.click(pos.points[0].x,pos.points[0].y)
 }
 await move();await verify(1,want,2);await photo(p,'group2')
 await move(-1);await verify(0,want,2)
 await p.keyboard.press('ArrowDown');await verify(1,want,2)
 await open(p,ids[7])
 assert.equal((await reading(p)).journey.index,1)
 await photo(p,'lookup-from-group')
 await btn(p,'Quay lại nhóm').click();assert.equal(await verify(1,want,2),token)
 await p.reload();assert.equal(await verify(1,want,2),token)
 await btn(p,'Tùy chọn').click()
 await btn(p.locator('dialog[open]'),'Học mới').click()
 await btn(p,'Học 5 mục tiếp theo').click()
 await wait(p,'dialog [role=alert]')
 await p.keyboard.press('Escape')
 await verify(1,want,2)
 for(const i of [2,3,4]){await move();await verify(i,want,i+1)}
 await btn(p,'Tổng kết').click()
 await wait(p,'.vSummary')
 assert.match(await p.locator('.vSummary').innerText(),/Đã xem trong lượt 5 mục/)
 await photo(p,'summary')
 await btn(p,'Kết thúc buổi học').click()
 await wait(p,'.vItems')
 const custom=[ids[6],ids[2],ids[8]]
 await choose(custom)
 for(const [i] of custom.entries()){
  if(i)await move()
  await verify(i,custom,i+1)
 }
 await btn(p,'Tổng kết').click()
 await btn(p,'Kết thúc buổi học').click()
 await choose([firstId])
 await verify(0,[firstId],1)
 await inspect(p,previous(p),'single',false)
 await btn(p,'Tổng kết').click()
 await wait(p,'.vSummary')
 assert.equal((await reading(p)).journey.index,1)
 assert.equal((await get(p,'cardStates')).length,0)
}
async function touchReader(p){
 await lesson(p)
 const ids=await p.locator('[data-unit]').evaluateAll(a=>a.map(e=>e.dataset.unit))
 await open(p,ids[0])
 for(const method of ['tap','key']){
  const pos=await inspect(p,next(p),method)
  if(method==='key')await next(p).focus()
  for(let i=1;i<=10;i++){
   const info=await inspect(p,next(p),method+' '+i)
   assert.ok(Math.abs(info.rect.top-pos.rect.top)<1)
   const {x,y}=pos.points[i%5]
   if(method==='tap')await p.touchscreen.tap(x,y)
   else await p.keyboard.press('ArrowDown')
   await item(p,ids[i]);assert.equal((await reading(p)).place.item,ids[i])
  }
  await btn(p,'Danh sách').click()
  await wait(p,'.vItems')
  assert.ok(await row(p,ids[10]).evaluate(e=>document.activeElement===e))
  await open(p,ids[0])
 }
 await size(p,740,360);await inspect(p,next(p),'landscape')
 await size(p,320,568);await inspect(p,next(p),'portrait')
}
async function styleOf(locator,name){
 const sample=await locator.evaluate(async el=>{
  await Promise.all(el.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{})))
  const s=getComputedStyle(el),r=el.getBoundingClientRect(),row=el.closest('.vRow')
  const fill=n=>n&&getComputedStyle(n).backgroundColor
  return {surface:fill(el),row:fill(row),selected:fill(document.querySelector('.vRow:has([aria-current=true])')),
   shadow:s.boxShadow,outline:s.outlineStyle,outlineWidth:s.outlineWidth,color:s.color,visible:el.matches(':focus-visible'),
   current:el.ariaCurrent,focus:document.activeElement===el,active:el.matches(':active'),transform:s.transform,
   width:r.width,height:r.height,clip:!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}
 })
 states.push({name,...sample})
 return sample
}
async function pressStyle(p,el,name){
 await inspect(p,el,name)
 await el.hover();await settle(p)
 const hover=await styleOf(el,name+'-hover')
 await p.mouse.down()
 try{
  await settle(p)
  const down=await styleOf(el,name+'-down')
  await photo(p,name+'-down')
  assert.ok(down.active&&!down.visible,name+' pointer')
  assert.ok(!/inset/.test(down.shadow)&&down.outline==='none',name+' pointer ring')
  assert.equal(down.transform,'none')
  assert.equal(down.height,hover.height)
  assert.equal(down.width,hover.width)
 }finally{await p.mouse.up()}
}
async function interaction(p){
 await lesson(p)
 await open(p,firstId)
 const link=row(p,secondId),star=btn(p.locator('.vItems'),'Gắn sao 掲示板')
 await p.mouse.move(1,1)
 const idle=await styleOf(link,'idle')
 await link.hover();await settle(p);await photo(p,'hover')
 const hover=await styleOf(link,'hover')
 assert.notEqual(hover.row,hover.selected)
 assert.notEqual(hover.surface,idle.surface)
 await pressStyle(p,link,'row')
 await item(p,secondId);await p.mouse.move(1,1)
 assert.equal((await styleOf(link,'up')).current,'true')
 await photo(p,'up')
 await p.keyboard.press('Tab')
 const keyStar=await styleOf(star,'keyboard-star')
 assert.ok(keyStar.visible&&!keyStar.clip&&keyStar.outline!=='none')
 await photo(p,'key-star')
 await p.keyboard.press('Shift+Tab')
 const key=await styleOf(link,'keyboard-row')
 assert.ok(key.focus&&key.visible&&!key.clip&&key.outline!=='none')
 await photo(p,'keyboard')
 await p.keyboard.press('ArrowDown')
 assert.ok(await p.locator('.vItems a').nth(2).evaluate(el=>el===document.activeElement))
 await item(p,secondId)
 await pressStyle(p,star,'star')
 await wait(p,'.vRow .vStar[aria-pressed=true]')
 await item(p,secondId)
 assert.equal((await get(p,'cardStates')).length,0)
 await photo(p,'star')
 await pressStyle(p,next(p),'next')
 await item(p,await p.locator('[data-unit]').nth(2).getAttribute('data-unit'))
 await btn(p,'Chế độ tối').click()
 await wait(p,'.shell.dark')
 await open(p,firstId)
 await pressStyle(p,link,'dark')
 await item(p,secondId)
 await p.keyboard.press('Tab');await p.keyboard.press('Shift+Tab')
 assert.ok((await styleOf(link,'dark-focus')).visible)
 await photo(p,'dark')
 await p.emulateMedia({forcedColors:'active',reducedMotion:'reduce'})
 await p.keyboard.press('Tab')
 const forced=await styleOf(btn(p.locator('.vItems'),'Bỏ sao 掲示板'),'forced')
 assert.ok(forced.focus&&forced.visible&&forced.outline!=='none')
 await photo(p,'forced')
 await p.emulateMedia({forcedColors:'none'})
 await btn(p,'Tùy chọn').click();await wait(p,'dialog[open]')
 await pressStyle(p,btn(p.locator('dialog'),'Đóng'),'close')
 await p.locator('dialog').waitFor({state:'detached'})
 await inspect(p,next(p),'no backdrop')
 await pressStyle(p,p.locator('.vTab').last(),'tab')
 await wait(p,'.vCell')
 const kanjiStar=first(p,'.vCell .vStar')
 await pressStyle(p,kanjiStar,'kanji')
 assert.equal(await p.locator('.vEntry').count(),0)
}
async function fits(p,selector,label,action,usable=true){
 for(const [w,h] of [[1366,768],[1280,720],[761,680],[390,844],[320,568],[740,360],[568,320],[844,390]]){
  await size(p,w,h)
  const box=await p.locator(selector).evaluate(el=>[
   el.scrollHeight-el.clientHeight,el.scrollWidth-el.clientWidth,el.scrollTop,
   document.documentElement.scrollHeight-innerHeight,scrollY
  ])
  assert.ok(box.every(n=>n<=1),label+' '+w+'×'+h+' overflow or scroll '+box)
  await inspect(p,action,label+' '+w,usable)
 }
}
async function inlineHelp(p){
 const words=[
  ['unit-a0a69cadf3','お làm lời báo lịch sự, giữ らせ khi viết.'],
  ['unit-64b7cbdcb5','予報 dự báo trước, không phải tường thuật thời tiết đã qua.']
 ]
 await lesson(p)
 for(const [id,note] of words){
  await size(p,1366,768)
  await open(p,id)
  const help=p.locator('.vEntry .vExample + .vWordNote')
  assert.equal(await help.innerText(),note)
  assert.ok(await help.isVisible())
  assert.equal(await p.locator('.vEntry details').getByText(note,{exact:true}).count(),0)
  await fits(p,'.vDetailBody',id,next(p))
 }
 await size(p,390,844)
 await btn(p,'Tùy chọn').click()
 const vi=p.getByRole('switch',{name:'Nghĩa Việt'})
 await vi.click()
 await p.locator('.vWordNote').waitFor({state:'detached'})
 assert.equal(await p.locator('.vEntry .glossMeaning,.vEntry .vExample p').count(),0)
 await vi.click()
 await wait(p,'.vWordNote')
 await p.keyboard.press('Escape')
 await p.locator('dialog[open]').waitFor({state:'hidden'})
 await p.locator('.vDetail .vStar').click()
 await wait(p,'.vDetail .vStar[aria-pressed=true]')
 await nav(p,'Bộ học')
 await btn(p,'Ôn ngay').click()
 await wait(p,'.vFace')
 assert.equal(await p.locator('.vFace .vWordNote').count(),0)
 await p.locator('.vFace').click()
 await wait(p,'.vBack .vWordNote')
 assert.equal(await p.locator('.vBack .vWordNote').innerText(),words[1][1])
 await fits(p,'.vFaceScroll','flip card',btn(p,'Hoàn tất'))
 await btn(p,'Đảo chiều thẻ').click()
 await p.locator('.vBack').waitFor({state:'detached'})
 assert.doesNotMatch(await p.locator('.vFace').ariaSnapshot(),/dự báo trước/)
}
async function practiceCards(p){
 await lesson(p)
 await open(p,'unit-64b7cbdcb5')
 await size(p,390,844)
 await link(p,'Luyện mục này')
 await btn(p,'Đổi chế độ').click()
 await first(p,'.modePickerOption:has-text("Thẻ ghi nhớ")').click()
 await p.locator('[data-start-practice]').click()
 await wait(p,'.flashFace')
 assert.equal(await p.locator('.flashFace .vWordNote,.backFace').count(),0)
 await btn(p,'Lật thẻ').click()
 await wait(p,'.flashFace .vWordNote')
 assert.equal(await p.locator('.flashExample .bilingual + .vWordNote').innerText(),'予報 dự báo trước, không phải tường thuật thời tiết đã qua.')
 await fits(p,'.flashFace','practice card',btn(p,'Đã nhớ'))
 await size(p,568,320)
 await inspect(p,btn(p,'Chưa nhớ'),'rate at low height')
 await inspect(p,btn(p,'Lật thẻ'),'turn over')
 await btn(p,'Lật thẻ').click()
 await p.locator('.backFace').waitFor({state:'detached'})
 assert.equal(await p.locator('.flashFace .vWordNote').count(),0)
}
async function wrongChoice(p){
 await lesson(p)
 await open(p,'unit-02a8e3093e')
 await size(p,390,844)
 await link(p,'Luyện mục này')
 await btn(p,'Đổi chế độ').click()
 await first(p,'.modePickerOption:has-text("Học có hướng dẫn")').click()
 await p.locator('[data-start-practice]').click()
 await wait(p,'.questionBody .options')
 assert.equal(await p.locator('.stimulus').innerText(),'星空')
 assert.equal(await p.locator('.explanation').count(),0)
 await fits(p,'.questionBody','choices',btn(p,'Chưa nhớ'))
 await first(p,'.options button:has-text("bầu trời xanh")').click()
 await wait(p,'.options .isWrong')
 assert.equal(await p.locator('.options button:enabled').count(),0)
 await wait(p,'.options .isCorrect')
 await wait(p,'.incorrect .vAnswerWhy')
 const status=p.locator('.incorrect [role=status]')
 assert.ok(await p.locator('.incorrect').evaluate(e=>document.activeElement===e))
 assert.equal(await status.locator('b').innerText(),'trời đầy sao')
 assert.match(await status.innerText(),/“bầu trời xanh” là nghĩa của 青空.*そら.*ぞら/)
 assert.equal(await p.locator('.incorrect summary:has-text("Vì sao")').count(),0)
 await fits(p,'.questionBody','correction',btn(p,'Tiếp theo'))
 await p.reload()
 await wait(p,'.incorrect .vAnswerWhy')
 assert.ok(await status.locator('.vAnswerWhy').isVisible())
 await btn(p,'Tiếp theo').click()
 await wait(p,'.response input')
 assert.equal(await p.locator('.vAnswerWhy').count(),0)
}
async function guided(p){
 await p.goto(root+'#/settings')
 await p.getByRole('switch',{name:'Tự chuyển khi trả lời đúng'}).click()
 await lesson(p)
 await open(p,'unit-fc2896773f')
 await p.getByRole('link',{name:'Luyện mục này'}).click()
 await btn(p,'Đổi chế độ').click()
 await first(p,'.modePickerOption:has-text("Học có hướng dẫn")').click()
 await p.locator('[data-start-practice]').click()
 await wait(p,'.questionCard .options')
 assert.equal(await p.locator('.stimulus').innerText(),'作る')
 assert.equal(await p.locator('.options button').count(),4)
 assert.deepEqual(await p.locator('.options button>span').allTextContents(),['A','B','C','D'])
 for(let i=0;i<4;i++)await inspect(p,p.locator('.options button').nth(i),'option '+'ABCD'[i])
 await photo(p,'question-320')
 const answer=first(p,'.options button:has-text("kết bạn")')
 const submit=btn(p,'Kiểm tra')
 assert.equal(await submit.count(),0)
 await inspect(p,btn(p,'Bỏ qua'),'skip')
 await inspect(p,btn(p,'Chưa nhớ'),'unknown')
 await pressStyle(p,answer,'option')
 await wait(p,'.options button.isCorrect[aria-pressed=true]')
 await photo(p,'selected-320')
 await wait(p,'.explanation')
 assert.equal((await p.locator('.explanation').innerText()).trim(),'Chính xác')
 await photo(p,'feedback-320')
 await inspect(p,btn(p,'Tiếp theo'),'after grade')
 await btn(p,'Tiếp theo').click()
 await wait(p,'.response input')
 await inspect(p,submit,'write',false)
 await size(p,320,320)
 const field=p.locator('.response input')
 await inspect(p,field,'IME')
 await field.fill('つくる')
 await inspect(p,submit,'IME check')
 await field.press('Enter')
 await wait(p,'.explanation')
 assert.equal((await p.locator('.explanation').innerText()).trim(),'Chính xác')
}
const nav=(p,name)=>p.locator('nav').getByRole('link',{name,exact:true}).click()
const link=(p,name)=>p.getByRole('link',{name,exact:true}).first().click()
const idle=p=>p.locator('.saving').waitFor({state:'detached'})
async function learnFlow(p){
 await lesson(p)
 await btn(p,'Tùy chọn').click()
 await btn(p.locator('dialog[open]'),'Học mới').click()
 await btn(p,'Học 5 mục tiếp theo').click()
 await item(p,firstId)
 await inspect(p,next(p),'first');await next(p).click();await item(p,secondId)
 await open(p,'unit-fc2896773f');await btn(p,'Quay lại nhóm').click()
 await item(p,secondId)
 const {ids,token}=(await reading(p)).journey
 for(const id of ids.slice(2)){
  await inspect(p,next(p),'through');await next(p).click();await item(p,id)
 }
 await btn(p,'Tổng kết').click()
 await link(p,'Tự nhớ nhóm này')
 await btn(p,'1 câu').click()
 await p.locator('[data-start-practice]').click()
 await wait(p,'.questionCard')
 const [r]=await get(p,'runs')
 assert.equal(r.filter.journey,token)
 assert.ok(ids.includes(r.questions[0].itemId))
 const input=p.locator('.response input')
 if(await input.count()){await input.fill('あああ');await btn(p,'Kiểm tra').click()}
 else {
  const q=r.questions[0]
  const option=r.options[q.id].findIndex(o=>!q.answers.includes(q.options.find(v=>v.id===o).text))
  assert.ok(option>=0);await p.locator('.options button').nth(option).click()
 }
 await wait(p,'.incorrect')
 await photo(p,'wrong')
 await p.locator('.questionCard .drillActions .primary').click()
 await wait(p,'.reportPage,.questionCard .runNav')
 if(await p.locator('.questionCard .runNav').count()){
  await btn(p,'Bỏ qua').click()
  await p.locator('.questionCard .drillActions .primary').click()
 }
 await wait(p,'.reportPage')
 await photo(p,'results')
 await link(p,'Sổ lỗi')
 await wait(p,'.errorRow')
 await photo(p,'errors')
 await link(p,'Xem mục')
 await wait(p,'.vDetail h2')
 assert.equal(await p.locator('.vSchedule,.privateEdit,.vDetail .vPrimary').count(),0)
 await btn(p,'Quay lại').click()
 await wait(p,'.errorRow')
 await p.goBack()
 await wait(p,'.reportPage')
 await link(p,'Về chỗ đang đọc')
 await wait(p,'.vStudy')
 await p.reload();await wait(p,'.vStudy')
 assert.equal((await reading(p)).journey.visited.length,5)
 assert.equal((await get(p,'cardStates')).length,0)
 assert.ok((await get(p,'mistakes')).length)
}
async function starFlow(p){
 await p.goto(root)
 await nav(p,'Thư viện')
 await p.locator('.vSearch input').fill('からっと')
 await btn(p,'Gắn sao からっと').first().click()
 await btn(p,'Bỏ sao からっと').first().waitFor()
 await nav(p,'Bộ học')
 await btn(p,'Ôn ngay').click()
 await wait(p,'.vFace')
 const face=p.locator('.vFace')
 assert.doesNotMatch(await face.ariaSnapshot(),/khô ráo/)
 const a=await inspect(p,btn(p,'Hoàn tất'),'flip front')
 await p.locator('.vFace').click()
 await wait(p,'.vBack')
 assert.match(await face.innerText(),/khô ráo/)
 await photo(p,'flip')
 await btn(p,'Bỏ sao').click()
 await btn(p,'Gắn sao').waitFor()
 assert.match(await face.innerText(),/khô ráo/)
 const b=await inspect(p,btn(p,'Hoàn tất'),'flip back')
 assert.deepEqual(a.rect,b.rect)
 await btn(p,'Hoàn tất').click()
 await link(p,'Về Bộ học')
 await wait(p,'.vGroup .vEmpty')
 assert.equal((await get(p,'cardStates')).length,0)
 await link(p,'Mở thư viện')
 await p.locator('.vSearch input').fill('新た')
 await open(p,firstId)
 await btn(p,'Chọn kỹ năng').click()
 await first(p,'dialog .enrollList input').check()
 await btn(p,'Lưu lựa chọn (1)').click()
 await wait(p,'.enrollDone')
 assert.ok(await p.locator('.enrollDone a').evaluate(el=>el===document.activeElement))
 await link(p.locator('dialog'),'Ôn hôm nay')
 await btn(p,'Bắt đầu ôn').click()
 await wait(p,'.questionSide')
 assert.equal(await p.locator('.srsRatings button').count(),0)
 await photo(p,'srs-front')
 await btn(p,'Hiện đáp án').click()
 await wait(p,'.srsRatings')
 const ratings=p.locator('.srsRatings button')
 assert.equal(await ratings.count(),4)
 for(const [i,name] of ['Quên','Khó','Nhớ','Dễ'].entries()){
  const el=ratings.nth(i)
  await inspect(p,el,name)
  assert.ok((await el.innerText()).includes(name))
  assert.ok((await el.locator('time').innerText()).trim())
 }
 await photo(p,'ratings')
 await pressStyle(p,btn(p,'Nhớ'),'rating')
 await btn(p,'Hoàn tác lần chấm gần nhất').waitFor()
 assert.equal((await get(p,'reviewEvents')).length,1)
 await btn(p,'Hoàn tác lần chấm gần nhất').click()
 await wait(p,'.questionSide,.srsRatings')
 await p.reload();await wait(p,'.srsCard')
 const events=await get(p,'reviewEvents')
 assert.deepEqual(events.map(e=>e.type).sort(),['grade','undo'])
 assert.equal((await get(p,'stars')).length,0)
 assert.equal((await get(p,'cardStates')).length,1)
}
async function existingFlow(p){
 await p.goto(root+'#/settings')
 await p.getByRole('switch',{name:'Tự chuyển khi trả lời đúng'}).click()
 await lesson(p)
 await p.locator('.vSearch input').fill('掲示板')
 await p.locator('.vPractice').click()
 await p.locator('[data-start-practice]').click()
 await wait(p,'.options button')
 await first(p,'.options button').click()
 await wait(p,'.options .isCorrect')
 await wait(p,'.explanation')
 await btn(p,'Tiếp theo').click()
 await wait(p,'.response input')
 await p.locator('.response input').fill('てすと')
 await idle(p)
 await link(p,'Tạm dừng')
 await nav(p,'Trang chủ')
 await p.reload()
 await p.locator('[data-resume-study]').click()
 await wait(p,'.response input')
 const session=p.url()
 assert.equal(await p.locator('.response input').inputValue(),'てすと')
 await link(p,'Tạm dừng');await nav(p,'Trang chủ')
 await p.locator('.vQuick a[href="#/sessions"]').click()
 await photo(p,'sessions')
 await link(p,'Tiếp tục')
 assert.equal(p.url(),session)
 await btn(p,'Hủy phiên').click();await p.keyboard.press('Escape')
 await p.locator('dialog').waitFor({state:'detached'})
 assert.equal(await p.locator('.response input').inputValue(),'てすと')
 await btn(p,'Hủy phiên').click()
 await btn(p.locator('dialog'),'Hủy phiên').click()
 await wait(p,'.vNarrow')
 await p.reload();await wait(p,'.vNarrow')
 assert.equal(await p.locator('.vSession').count(),0)
 const snapshot=await stores(p,['runs','attempts','mistakes'])
 assert.equal(snapshot.attempts.length,1)
 assert.ok(snapshot.runs[0].cancelled)
 assert.deepEqual(snapshot.runs[0].drafts,{})
 await nav(p,'Trang chủ')
 await link(p,'Sao lưu và phục hồi')
 const [download]=await Promise.all([p.waitForEvent('download'),btn(p,'Xuất bản sao JSON').click()])
 const data=fs.readFileSync(await download.path())
 const q=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
 try{
  await q.route('**/*',r=>r.request().url().startsWith(root)?r.continue():r.abort())
  q.on('pageerror',err=>errors.push(err.message))
  await q.goto(root)
  await link(q,'Sao lưu và phục hồi')
  await q.locator('.srsFile input').setInputFiles({name:'test.json',mimeType:'application/json',buffer:data})
  await btn(q,'Phục hồi vào hồ sơ trống').click()
  await wait(q,'.srsHero')
  await q.reload();await wait(q,'.srsHero')
  assert.deepEqual(await stores(q,['runs','attempts','mistakes']),snapshot)
  await nav(q,'Trang chủ')
  await q.locator('.vQuick a[href="#/sessions"]').click()
  await wait(q,'.vNarrow')
  assert.equal(await q.locator('.vSession').count(),0)
  await photo(q,'restored')
 }finally{await q.close()}
}
async function longCard(p){
 await lesson(p)
 await p.locator('.vTab').nth(1).click()
 await btn(p,'Gắn sao 〜において／〜における').click()
 await btn(p,'Bỏ sao 〜において／〜における').waitFor()
 await nav(p,'Bộ học')
 await btn(p,'Ôn ngay').click()
 await wait(p,'.vFace')
 await link(p,'Tạm dừng')
 await wait(p,'.vSession')
 await nav(p,'Bộ học')
 await btn(p,'Ôn ngay').click()
 const dialog=p.locator('dialog[open]')
 await btn(dialog,'Bắt đầu lại').click()
 await btn(dialog,'Giữ lại').waitFor()
 assert.ok(await btn(dialog,'Giữ lại').evaluate(el=>el===document.activeElement))
 await p.keyboard.press('Enter')
 await dialog.waitFor({state:'hidden'})
 assert.equal((await get(p,'flips')).length,1)
 await btn(p,'Ôn ngay').click()
 await link(dialog,'Tiếp tục')
 await wait(p,'.vFace')
 await photo(p,'long-front')
 const position=await inspect(p,btn(p,'Hoàn tất'),'long-front')
 await p.locator('.vFace').click()
 await wait(p,'.vBack')
 await photo(p,'long-back')
 const back=await inspect(p,btn(p,'Hoàn tất'),'long-back')
 assert.deepEqual(position.rect,back.rect)
 const area=p.locator('.vFaceScroll')
 assert.ok(await area.evaluate(el=>{
  el.scrollTop=el.scrollHeight
  return el.lastElementChild.getBoundingClientRect().bottom<=el.getBoundingClientRect().bottom+1
 }))
 await btn(p,'Hoàn tất').click()
 await link(p,'Về Bộ học')
 await btn(p,'Tạo bộ học').click()
 const name='Từ cần luyện trong tuần '+'日本語'.repeat(11)
 await p.getByLabel('Tên bộ học').fill(name)
 await p.locator('dialog [type=checkbox]').check()
 await btn(p.locator('dialog'),'Tạo bộ học').click()
 await wait(p,'.vGroup h2:has-text("Từ cần")')
 await photo(p,'set-name')
 await btn(p,'Xóa bộ').click()
 await inspect(p,btn(p.locator('dialog'),'Đóng'),'long dialog')
 await photo(p,'delete-long')
 await btn(p,'Giữ lại').click()
 assert.equal((await get(p,'studySets')).length,1)
 await nav(p,'Thư viện')
 await p.locator('.lessonName').first().click()
 await first(p,'.vTab').click()
 await btn(p,'Tùy chọn').click()
 await btn(p,'Chọn nhiều').click()
 const checks=p.locator('.vItems [type=checkbox]')
 await checks.first().check()
 await checks.nth(7).check()
 await inspect(p,btn(p,'Thêm vào bộ'),'multi')
 await btn(p,'Thêm vào bộ').click()
 await p.locator('dialog .vLine').first().click()
 await p.locator('.vSelection').waitFor({state:'detached'})
 assert.equal((await get(p,'studySets'))[0].members.length,3)
 assert.equal((await get(p,'cardStates')).length,0)
}
async function interrupted(p,ctx){
 await lesson(p)
 const l=row(p,firstId)
 const pointer=await inspect(p,l,'touch-cancel')
 const cdp=await ctx.newCDPSession(p)
 const {x,y}=pointer.points[0]
 await p.evaluate(()=>document.addEventListener('pointercancel',()=>{document.body.dataset.cancelled='1'},{once:true}))
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
 await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})
 await wait(p,'body[data-cancelled="1"]')
 assert.equal((await styleOf(l,'pointercancel')).active,false)
 assert.equal(await p.locator('.vEntry').count(),0)
 await btn(p,'Tùy chọn').click()
 await btn(p.locator('dialog[open]'),'Học mới').click()
 await btn(p,'Học 5 mục tiếp theo').click()
 await item(p,firstId)
 const saved=(await reading(p)).journey
 await p.evaluate(async()=>{
  const db=await new Promise((ok,fail)=>{const req=indexedDB.open('jpd316-study');req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)})
  await new Promise((ok,fail)=>{
   const tx=db.transaction('reading','readwrite'),s=tx.objectStore('reading'),request=s.get('jp-l01')
   request.onsuccess=()=>s.put({...request.result,journey:{...request.result.journey,source:'absent-synthetic-source'}})
   tx.oncomplete=ok;tx.onabort=()=>fail(tx.error)
  })
  db.close()
 })
 await p.reload()
 await btn(p,'Kiểm tra nhóm').click()
 await wait(p,'dialog .journey [role=alert]')
 await btn(p,'Chọn lại phạm vi').click()
 await btn(p,'Học 5 mục tiếp theo').click()
 await btn(p,'Học nhóm khác').waitFor()
 await p.goBack()
 await p.locator('dialog').waitFor({state:'detached'})
 const current=(await reading(p)).journey
 assert.equal(current.token,saved.token)
 assert.deepEqual(current.visited,saved.visited)
 assert.equal(current.index,0)
}
async function routeMatrix(p){
 await p.goto(root)
 await wait(p,'.vHero')
 await p.locator('[data-resume-study]').click()
 await wait(p,'.vItems a')
 const pages=[['','.vHero'],['library','.chapter'],['choose-practice','.vPage'],['sets','.vGroup'],['sessions','.vNarrow'],['practice/jp-l01','.drillPage'],['mix','.mixFilters'],['errors/jp-l01','.errorTools'],['again','main'],['review','.srsHero'],['review/cards','main'],['review/settings','main'],['review/backup','.reviewPrefs'],['settings','main'],['import','main'],['data','main'],['reader/w/198','main'],['reader/s/27','main'],['reader/k/108','main'],['reader/w/999','main']]
 for(const [path,sel] of pages){
  await p.goto(root+'#/'+path)
  await wait(p,sel)
  for(const [w,h] of [[1366,768],[390,844],[320,568]]){
   await size(p,w,h)
   const info=await p.evaluate(()=>({full:document.documentElement.scrollWidth,view:innerWidth,heading:document.querySelector('main h1')?.textContent}))
   assert.ok(info.full<=info.view+1,path+' overflows at '+w+': '+info.full)
   states.push({name:path||'Home',...info})
   await photo(p,'page-'+(path.replaceAll('/','-')||'home')+'-'+w)
  }
 }
}
async function fontTest(p){
 let unblock,requested
 const barrier=new Promise(r=>{unblock=r}),font=new Promise(r=>{requested=r})
 const release=setTimeout(unblock,12000)
 await p.route('**/*.woff2',async r=>{requested();await barrier;await r.continue()})
 try{
  await p.goto(root,{waitUntil:'domcontentloaded'})
  await Promise.race([font,p.waitForTimeout(9000).then(()=>{throw Error('no font request')})])
  await p.locator('[data-resume-study]').click()
  await wait(p,'.vItems [data-unit]')
  await row(p,firstId).click()
  await wait(p,'.vEntry h2')
  const rect=await next(p).boundingBox()
  assert.ok(rect.y+rect.height<=p.viewportSize().height)
 }finally{clearTimeout(release);unblock()}
 await inspect(p,next(p),'after font')
 await btn(p,'Tùy chọn').click()
 await p.getByText('Thêm từ cá nhân',{exact:true}).click()
 const kana=p.getByLabel('Hiragana',{exact:true})
 await kana.fill('てすと')
 await p.goBack()
 await inspect(p,next(p),'after browser back')
 await btn(p,'Tùy chọn').click()
 await p.getByText('Thêm từ cá nhân',{exact:true}).click()
 assert.equal(await kana.inputValue(),'てすと')
 await p.keyboard.press('Escape')
 await p.locator('dialog[open]').waitFor({state:'detached'})
 await inspect(p,next(p),'after close')
 await next(p).click()
 await item(p,secondId)
}
try{
 browser=await chromium.launch({channel})
 console.log(channel,browser.version())
 await test('Pinned reader, three sections, filters and notes',reader)
 await test('Journey order, lookup, return, reload, summary and custom groups',groupTest)
 await test('Touch and keyboard navigation',touchReader,390,844,true)
 await test('Pointer states, keyboard, dark, forced colors',interaction)
 await test('Four choices with fixed actions at 320',guided,320,568,true)
 await test('Notes below the example and on the back only',inlineHelp)
 await test('Practice card reveals the note only on the back',practiceCards)
 await test('Wrong choice explained without an extra click',wrongChoice)
 await test('New learner to mistakes to lesson',learnFlow)
 await test('Library to starred flip to schedule, grade and undo',starFlow,390,844,true)
 await test('Continue, pause, cancel, transfer to a fresh profile',existingFlow,390,844,true)
 await test('Long content, collection names and selection',longCard,320,568,true)
 await test('Canceled touch and invalid journey source',interrupted,390,844,true)
 await test('Routes in three sizes',routeMatrix)
 await test('Late font delivery, change of size and quick back',fontTest)
 assert.equal(checks.length,15)
 assert.deepEqual(errors,[])
}finally{
 if(output)fs.writeFileSync(output+'report.json',JSON.stringify({checks,channel,version:browser?.version(),errors,states,measurements},null,2))
 await browser?.close()
 await server.close()
}
