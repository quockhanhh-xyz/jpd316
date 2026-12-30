import {mkdtempDisposable,mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {chromium} from 'playwright'
import {preview} from 'vite'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {stores} from './legacy.mjs'

assert.ok(!process.env.JPD_SITE)
const channel=process.env.JPD_BROWSER||'chrome'
const capture=process.argv.includes('--capture')
const folder='local/han-viet/HV-02/'+channel+'/'
if(capture)mkdirSync(folder,{recursive:true})
const server=await preview({configFile:false,appType:'mpa',base:'/jpd316/',build:{outDir:'dist'},preview:{host:'127.0.0.1',port:4458,strictPort:false}})
const root='http://127.0.0.1:'+server.httpServer.address().port+'/jpd316/'
const records=[],errors=[]
const lessons=Array.from({length:20},(_,i)=>JSON.parse(readFileSync('course/books/'+String(i+1).padStart(2,'0')+'.json','utf8')))
const words=lessons[0].items
const id=ja=>words.find(x=>x.ja===ja).id
const select=(p,name)=>p.getByRole('button',{name,exact:true})
const sw=(p,name)=>p.getByRole('switch',{name,exact:true})
const next=p=>p.locator('.vBottom button:last-child')
const term=(p,i)=>p.locator('[data-unit="'+i+'"]')
const detail=(p,i)=>p.locator('.vDetail[data-item="'+i+'"] .vEntry h2').waitFor()
const ready=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
const shot=async(p,key)=>{if(capture){await p.screenshot({path:folder+key+'.png',animations:'disabled'})}}
async function lesson(p){
  await p.goto(root)
  await p.locator('[data-resume-study]').click()
  await p.locator('.vItems [data-unit]').first().waitFor()
}
async function group(p,custom=[],kind=false){
  await select(p,'Tùy chọn').click()
  await select(p.locator('dialog[open]'),'Học mới').click()
  const pane=p.locator('dialog .journey')
  if(custom.length||kind)await pane.locator('summary').click()
  if(kind)await pane.getByLabel('Loại kiến thức').selectOption('word')
  if(custom.length){
    await pane.getByLabel('Phạm vi').selectOption({label:'Tự chọn'})
    for(const ja of custom)await select(pane,ja).first().click()
  }
  await select(p,'Học '+(custom.length||5)+' mục tiếp theo').click()
  await p.locator('.vBottom[data-scope=group]').waitFor()
}
const names=['参加費','完成する','ラッキー','性格','掲示板']
let browser
async function test(name,fn,width=1366,height=768,touch=false,profile){
  const context=profile??await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,serviceWorkers:'block'})
  context.setDefaultTimeout(20000)
  await context.route('**/*',route=>{
    const req=route.request()
    if(req.method()==='GET'&&(req.url().startsWith(root)||req.url().startsWith('blob:')))return route.continue()
    errors.push('unexpected request')
    return route.abort()
  })
  context.on('page',p=>{
    p.on('pageerror',e=>errors.push(e.message.slice(0,150)))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,150))})
    p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().split('?')[0])})
    p.on('requestfailed',r=>{if(!r.failure()?.errorText.includes('ERR_ABORTED'))errors.push(r.failure()?.errorText)})
  })
  const p=await context.newPage()
  try{
    let alarm
    try{
      await Promise.race([fn(p,context),new Promise((_,fail)=>{alarm=setTimeout(()=>fail(Error('Timed out: '+name)),240000)})])
    }finally{clearTimeout(alarm)}
    assert.deepEqual(errors,[])
    console.log('PASS',name)
  }catch(e){
    await shot(p,'error').catch(()=>{})
    console.log(p.url(),(await p.locator('body').innerText()).slice(0,280),errors)
    throw e
  }finally{await context.close()}
}

const expected=new Map(readFileSync('tools/hanViet/items.tsv','utf8').trim().split(/\r?\n/).slice(1).map(line=>{
  const [deck,item,,status,hv]=line.split('\t')
  return [deck+'/'+item,status==='checked'?hv.toUpperCase():null]
}))
const sizes=[[1366,768],[1280,720],[768,1024],[740,360],[390,844],[320,568]]
const toggle=p=>select(p,'Phân tích Hán tự')
const option='Âm Hán Việt',listOption='Hiện trong danh sách'
const part=(p,i)=>p.locator('.vHanPart>button').nth(i)
const switches=['Furigana','Nghĩa Việt',option]
const state=async p=>stores(p,['reading','cardStates','stars','reviewEvents','attempts','mistakes','studySets'])
const waitOff=async p=>p.locator('dialog[open]').waitFor({state:'detached'})
const settings=async p=>{await p.goto(root+'#/settings');await sw(p,option).waitFor()}
const prefs=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('jpd316:display')))
const set=async(p,name,value)=>{
  const loc=sw(p,name)
  if(await loc.getAttribute('aria-checked')!==String(value))await loc.click()
  await p.locator('[role=switch][aria-checked="'+value+'"]').and(loc).waitFor()
}
const waitPref=async(p,name,value)=>p.locator('[role=switch][aria-checked="'+value+'"]').and(sw(p,name)).waitFor()
const closeTools=async p=>{await p.keyboard.press('Escape');await waitOff(p)}
const view=async(p,x,n=1,flags=[true,true,true],tag='detail',initial=true)=>{
  await detail(p,x.id)
  await ready(p)
  const [ruby,vi,hv]=flags
  const text=hv?expected.get(lessons[n-1].deckId+'/'+x.id):null
  assert.notEqual(text,undefined)
  const info=await p.locator('.vDetail').evaluate(el=>{
    const box=el.querySelector('.vDetailBody')
    const content=box.querySelector('.vEntry')
    const element=sel=>content.querySelector(sel)
    const rect=node=>node.getBoundingClientRect().toJSON()
    const pos=sel=>{const node=element(sel);if(node)return {...rect(node),text:node.textContent,lang:node.lang,size:parseFloat(getComputedStyle(node).fontSize)}}
    const l=element('.vHanLine')
    const lum=color=>{
      const [r,g,b]=color.match(/[0-9]+/g).slice(0,3).map(v=>{const c=Number(v)/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4})
      return r*.2126+g*.7152+b*.0722+.05
    }
    const contrast=l?lum(getComputedStyle(l).color)/lum(getComputedStyle(el).backgroundColor):1
    return {word:pos('h2'),sound:pos('.vHanLine'),kana:pos('.reading'),meaning:pos('.glossMeaning'),pos:pos('.vPos'),
      hasOrder:!!l&&l.previousElementSibling===element('.vHeadword h2'),count:content.querySelectorAll('.vHanLine').length,
      toggle:!!element('.vHanToggle'),contrast:Math.max(contrast,1/contrast),height:rect(box).height,box:rect(box),
      y:box.scrollTop,windowY:scrollY,windowX:scrollX,overflow:Math.max(document.documentElement.scrollWidth-innerWidth,box.scrollWidth-box.clientWidth),
      footer:rect(el.querySelector('.vBottom')),width:innerWidth}
  })
  const label=[tag,n,x.ja,info.width].join(' ')
  assert.equal(info.word.text,x.ja,label)
  assert.equal(info.word.lang,'ja')
  assert.equal(info.count,Number(!!text),label)
  assert.equal(info.toggle,!!text,label)
  assert.equal(info.sound?.text??null,text,label)
  assert.equal(info.kana?.text,ruby&&x.kana&&x.kana!==x.ja?x.kana:undefined,label)
  assert.equal(info.meaning?.text,vi?x.vi:undefined,label)
  assert.equal(info.pos?.text,x.pos==='Từ hoặc cụm từ'?undefined:x.pos||undefined)
  if(initial)assert.equal(info.y,0,label)
  assert.equal(info.windowY,0,label)
  assert.ok(!info.windowX&&info.overflow<=1,label)
  if(text){
    assert.equal(info.sound.lang,'vi')
    assert.ok(info.hasOrder)
    const gap=info.sound.y-info.word.bottom
    assert.ok(gap>=3.95&&gap<=8.05,label+' gap '+gap)
    assert.ok(info.sound.size>=14&&info.sound.size<=18&&info.sound.size<info.word.size)
    assert.ok(info.contrast>=4.5,label+' contrast '+info.contrast)
    if(initial)assert.ok(info.sound.bottom<=info.box.bottom+1&&info.word.y>=info.box.top-1,label+' invisible')
  }else{
    assert.equal(await p.locator('.vEntry .vHanParts,.vEntry [aria-label*="Hán tự"],.vEntry [title*="Hán tự"]').count(),0)
  }
  let bottom=0
  for(const node of [info.word,info.sound,info.kana,info.meaning,info.pos].filter(Boolean)){
    assert.ok(node.top>=bottom-1,label+' overlap')
    bottom=node.bottom
  }
  records.push({tag,n,id:x.id,...info})
}
async function target(p,loc=next(p)){
  await ready(p)
  const info=await loc.evaluate(el=>{
    const r=el.getBoundingClientRect()
    const points=[[.5,.5],[.1,.1],[.9,.1],[.1,.9],[.9,.9]].map(([a,b])=>{
      const x=r.left+a*r.width,y=r.top+b*r.height
      return {x,y,hit:el.contains(document.elementFromPoint(x,y))}
    })
    return {points,rect:r.toJSON(),width:innerWidth,height:innerHeight,scroll:scrollY}
  })
  records.push(info)
  assert.ok(info.rect.height>=43.9&&info.rect.width>=43.9&&!info.scroll)
  assert.ok(info.rect.bottom<=info.height+1&&info.rect.top>=0&&info.points.every(v=>v.hit),JSON.stringify(info))
  return info.points[0]
}
const word=ja=>words.find(x=>x.ja===ja)
async function example(p,w,touch){
  await lesson(p)
  await group(p,names)
  for(let i=0;i<names.length;i++){
    if(i){
      const point=await target(p)
      if(touch)await p.touchscreen.tap(point.x,point.y)
      else await p.mouse.click(point.x,point.y)
    }
    await view(p,word(names[i]),1,undefined,'group')
    assert.equal(await p.locator('.vBottom small').innerText(),'Nhóm '+(i+1)+' / 5')
    assert.equal(await p.locator('.vHanToggle[aria-expanded=true]').count(),0)
    if(i<3)await shot(p,'group-'+w+'-'+(i+1))
    if(!i){
      if(touch)await toggle(p).tap()
      else await toggle(p).click()
      assert.deepEqual(await p.locator('.vHanPart>button>b').allTextContents(),['参','加','費'])
      assert.deepEqual(await p.locator('.vHanPart>button>strong').allTextContents(),['THAM','GIA','PHÍ'])
      await target(p)
      await shot(p,'analysis-'+w)
      if(i===0&&w===1366)await part(p,1).press('Enter')
    }
  }
  await target(p)
  await select(p,'Tổng kết').click()
  await p.locator('.vSummary').waitFor()
  const path=(await state(p)).reading.find(r=>r.id==='jp-l01').journey
  assert.deepEqual(path.visited,names.map(id))
  assert.equal(path.index,5)
  await select(p,'Kết thúc buổi học').click()
  await select(p,'Mở rộng').click()
  await term(p,id('事前予約')).click()
  await view(p,word('事前予約'),1,undefined,'lookup')
  assert.equal(await p.locator('.vDetail .vPrimary,.vDetail .addSrs,.vDetail [aria-label="Luyện mục này"]').count(),0)
  await shot(p,'lookup-'+w)
  await select(p,'Danh sách').click()
  await group(p,['参加費'])
  await view(p,word('参加費'))
  assert.equal(await p.locator('.vBottom small').innerText(),'Nhóm 1 / 1')
  await target(p,select(p,'Tổng kết'))
  await select(p,'Tổng kết').click()
  await p.locator('.vSummary').waitFor()
}
async function layers(p){
  await lesson(p)
  await group(p)
  await view(p,word('新た'))
  await p.keyboard.press('ArrowDown')
  await view(p,word('掲示板'))
  await select(p,'Mục trước').click()
  await view(p,word('新た'))
  await p.keyboard.press('ArrowDown')
  await detail(p,id('掲示板'))
  await p.reload()
  await view(p,word('掲示板'))
  assert.equal(await p.locator('.vBottom small').innerText(),'Nhóm 2 / 5')
  await term(p,id('参加費')).click()
  await view(p,word('参加費'))
  await p.locator('.privateEdit button').first().click()
  const draft=p.locator('.privateEdit textarea').first()
  await draft.fill('Thử giữ nháp')
  await toggle(p).press('Space')
  const pane=p.locator('.vHanParts')
  await pane.waitFor()
  assert.equal(await toggle(p).getAttribute('aria-controls'),await pane.getAttribute('id'))
  await part(p,0).press('Enter')
  const info=p.locator('.vHanInfo:visible')
  const detailText=await info.innerText()
  assert.match(detailText,/On.*|Kun/)
  for(const s of ['サン','まいる','Bộ','Số nét','8'])assert.ok(detailText.includes(s))
  await shot(p,'on-kun')
  await part(p,2).click()
  const open=select(p,'Xem chữ 費')
  await open.focus()
  await ready(p)
  const location=()=>p.evaluate(()=>[location.href,scrollY,...['.vItems','.vDetailBody'].map(s=>document.querySelector(s).scrollTop)])
  const baseline=await state(p),where=await location()
  for(const action of ['Back','Escape','Đóng']){
    await open.press('Enter')
    const modal=p.getByRole('dialog',{name:'Kanji · Bài 4'})
    await modal.waitFor()
    assert.equal(await modal.locator('.vEntry h2').innerText(),'費')
    assert.equal(await modal.locator('.vStar,.addSrs,.vHanToggle').count(),0)
    await shot(p,'kanji')
    if(action==='Back')await p.goBack()
    else if(action==='Escape')await p.keyboard.press('Escape')
    else await select(modal,'Đóng').click()
    await waitOff(p)
    assert.ok(await open.evaluate(el=>document.activeElement===el))
    assert.equal(await draft.inputValue(),'Thử giữ nháp')
    assert.deepEqual(await location(),where)
    assert.deepEqual(await state(p),baseline)
  }
  await p.keyboard.press('Escape')
  assert.equal(await part(p,2).getAttribute('aria-expanded'),'false')
  assert.ok(await part(p,2).evaluate(el=>document.activeElement===el))
  await p.keyboard.press('Escape')
  assert.equal(await toggle(p).getAttribute('aria-expanded'),'false')
  assert.ok(await toggle(p).evaluate(el=>document.activeElement===el))
  await select(p,'Quay lại nhóm').click()
  await view(p,word('掲示板'))
  assert.equal(await p.locator('.vBottom small').innerText(),'Nhóm 2 / 5')
}

async function preferences(p,ctx){
  await p.addInitScript(()=>{
    if(localStorage.getItem('jpd316:display')===null)localStorage.setItem('jpd316:display',JSON.stringify({dark:true,vi:false,ruby:false,auto:false}))
  })
  await lesson(p)
  await term(p,id('参加費')).click()
  const fee=word('参加費')
  await view(p,fee,1,[false,false,true],'legacy')
  await shot(p,'dark')
  assert.equal(await p.locator('.vHanList').count(),0)
  const peer=await ctx.newPage()
  await settings(peer)
  await waitPref(peer,option,true)
  await waitPref(peer,listOption,false)
  await set(peer,listOption,true)
  await term(p,fee.id).locator('.vHanList').waitFor()
  await set(peer,'Giao diện tối',false)
  await select(p,'Tùy chọn').click()
  await shot(p,'switches')
  for(let mask=0;mask<8;mask++){
    const flags=switches.map((_,i)=>!!(mask&(1<<i)))
    for(let i=0;i<3;i++)await set(p,switches[i],flags[i])
    await waitPref(peer,option,flags[2])
    assert.equal(await sw(p,listOption).isDisabled(),!flags[2])
    assert.equal(await sw(p,listOption).getAttribute('aria-checked'),'true')
    await view(p,fee,1,flags,'mask-'+mask)
    const row=term(p,fee.id)
    assert.equal(await row.locator('.vHanList').count(),Number(flags[2]))
    assert.equal(await row.locator('small[lang=ja]').count(),Number(flags[0]))
    if(!flags[2]){
      const hidden=await p.locator('.vPage').evaluate(el=>[...el.querySelectorAll('.vEntry,.vRow')].some(e=>e.outerHTML.includes('THAM GIA PHÍ')))
      assert.equal(hidden,false)
    }
  }
  await closeTools(p)
  await p.reload()
  await view(p,fee)
  assert.deepEqual(await prefs(p),{dark:false,auto:false,ruby:true,vi:true,hanViet:true,hanVietInList:true})
  await toggle(p).click()
  await part(p,0).click()
  await set(peer,option,false)
  await p.locator('.vHanLine').waitFor({state:'detached'})
  assert.equal(await p.locator('.vHanPart,.vHanToggle,.vHanList').count(),0)
  await set(peer,option,true)
  await toggle(p).waitFor()
  assert.equal(await toggle(p).getAttribute('aria-expanded'),'false')
  await shot(peer,'settings')
  await peer.close()
}
async function search(p){
  await lesson(p)
  const q=p.getByLabel('Tìm trong bài'),fee=word('参加費')
  await q.fill('  tham  gia   PHI  ')
  await term(p,fee.id).waitFor()
  assert.equal(await p.locator('.vItems [data-unit]').count(),1)
  await select(p,'Tùy chọn').click()
  await set(p,listOption,true)
  await closeTools(p)
  const r=term(p,fee.id)
  assert.equal(await r.locator('.vHanList').innerText(),'THAM GIA PHÍ')
  assert.equal(await r.locator('.vHanList+small[lang=ja]').innerText(),'さんかひ')
  await select(p,'Gắn sao 参加費').click()
  await select(p,'Bỏ sao 参加費').waitFor()
  assert.equal(await p.locator('.vEntry').count(),0)
  await select(p,'Bộ lọc').click()
  await p.getByRole('combobox',{name:'Trạng thái',exact:true}).selectOption('Sao')
  await select(p,'Áp dụng').click()
  await r.click()
  await view(p,fee)
  await shot(p,'search-in-lesson')
  await select(p,'Danh sách').click()
  await r.waitFor()
  assert.equal(await q.inputValue(),'  tham  gia   PHI  ')
  await q.press('Escape')
  assert.equal(await p.locator('.vItems [data-unit]').count(),1)
  await select(p,'Xóa bộ lọc').click()
  await q.fill('su tien du uoc')
  await p.getByRole('button',{name:/Xem 1 mục trong Mở rộng/}).click()
  await term(p,id('事前予約')).click()
  await view(p,word('事前予約'))
  await select(p,'Danh sách').click()
  await p.goto(root+'#/library')
  const all=p.getByLabel('Tìm trong mọi bài')
  await all.fill('tham gia')
  await all.dispatchEvent('compositionstart')
  await all.fill('tham gia phi')
  assert.ok(await p.locator('[data-result-key]').count()>1)
  await all.dispatchEvent('compositionend')
  await term(p,fee.id).waitFor()
  await p.getByLabel('Bài',{exact:true}).selectOption('jp-l01')
  await p.getByLabel('Loại kiến thức').selectOption('word')
  assert.equal(await p.locator('[data-result-key]').count(),1)
  await shot(p,'library')
  await r.click()
  await view(p,fee)
  await p.goBack()
  await r.waitFor()
  await ready(p)
  assert.equal(await all.inputValue(),'tham gia phi')
  assert.equal(await p.getByLabel('Bài',{exact:true}).inputValue(),'jp-l01')
  assert.ok(await r.evaluate(el=>document.activeElement===el))
  await select(p,'Xóa tìm kiếm').click()
  await all.fill('日')
  assert.match(await p.locator('.vPad [role=status]').innerText(),/48 mục trong 17 bài/)
  await all.press('Escape')
  await all.fill('ThAm   Gia    PhÍ')
  await r.waitFor()
  await p.goto(root+'#/settings')
  await set(p,option,false)
  await p.goto(root+'#/library')
  await all.fill('tham gia ph')
  await r.waitFor()
  assert.equal(await p.locator('.vHanList').count(),0)
  assert.ok(!(await r.evaluate(el=>el.outerHTML)).includes('THAM GIA PHÍ'))
  await r.click()
  await view(p,fee,1,[true,true,false])
}
async function acrossLessons(p){
  let count=0
  await lesson(p)
  for(const [i,pack] of lessons.entries()){
    const n=i+1
    if(i){
      await p.goto(root+'#/library')
      const card=p.locator('[data-lesson="'+n+'"]')
      await card.locator('summary').click()
      await card.getByRole('link',{name:'Từ vựng',exact:true}).click()
      await p.locator('.vStudy[data-book="'+pack.deckId+'"]').waitFor()
    }
    const candidates=pack.items.filter(x=>x.kind==='word'||x.kind==='lookup')
    const has=x=>!!expected.get(pack.deckId+'/'+x.id)
    const x=candidates.find(u=>u.kind==='word'&&has(u)&&u.targets.some(t=>t.checked))
    const lookup=candidates.find(u=>u.kind==='lookup'&&has(u)&&candidates.filter(v=>v.ja===u.ja).length===1&&!/[〜…＿]/.test(u.ja)&&!u.refs.some(r=>r.label.includes('Dấu hiệu')))
    const kana=candidates.find(u=>u.kind==='word'&&!has(u))
    assert.ok(x&&lookup&&kana)
    await group(p,[x.ja],true)
    await view(p,x,n,undefined,'sweep-word')
    await target(p)
    await select(p,'Danh sách').click()
    for(const u of [lookup,kana]){
      await select(p,u===lookup?'Mở rộng':'Từ chính').click()
      await term(p,u.id).click()
      await view(p,u,n,undefined,u===lookup?'sweep-lookup':'sweep-kana')
      await target(p)
      count++
    }
    if(n===20){
      const long=candidates.find(u=>u.ja==='第二次世界大戦')
      await p.setViewportSize({width:320,height:568})
      await select(p,'Danh sách').click()
      await select(p,'Mở rộng').click()
      await term(p,long.id).click()
      await view(p,long,n,undefined,'long')
      await shot(p,'long')
      await target(p)
    }
    count++
    if(n%5===0)console.log('  checked',n,'lessons')
  }
  assert.equal(count,60)
  assert.equal((await state(p)).cardStates.length,0)
}
async function responsive(p){
  await lesson(p)
  const ids=await p.locator('.vItems [data-unit]').evaluateAll(els=>els.map(el=>el.dataset.unit))
  await term(p,ids[0]).click()
  for(const [width,height] of sizes){
    await p.setViewportSize({width,height})
    await view(p,word('新た'),1,undefined,'viewport')
    await target(p)
    await shot(p,'screen-'+width)
    await toggle(p).click()
    await target(p)
    await toggle(p).click()
  }
  await p.setViewportSize({width:1366,height:768})
  await p.emulateMedia({reducedMotion:'reduce'})
  const center=await target(p)
  for(const i of ids.slice(1,11)){
    await p.mouse.click(center.x,center.y)
    await view(p,words.find(u=>u.id===i),1,undefined,'stationary')
    const {x,y}=await target(p)
    assert.ok(Math.abs(x-center.x)<1&&Math.abs(y-center.y)<1)
  }
  await term(p,id('年々')).click()
  await view(p,word('年々'))
  await toggle(p).press('Enter')
  assert.match(await part(p,1).innerText(),/Lặp lại 年/)
  await part(p,1).press('Space')
  assert.equal(await p.locator('.vHanInfo:visible').count(),1)
  await p.emulateMedia({forcedColors:'active'})
  await p.keyboard.press('Escape')
  assert.ok(await part(p,1).evaluate(el=>el===document.activeElement&&getComputedStyle(el).outlineStyle!=='none'))
  await target(p)
  await shot(p,'contrast')
  await p.emulateMedia({forcedColors:'none'})
  await term(p,id('掲示板')).click()
  await view(p,word('掲示板'))
  await toggle(p).click()
  const before=await state(p)
  const noCard=await p.locator('.vHanPart').count()
  let noTarget=0
  for(let i=0;i<noCard;i++){
    await part(p,i).click()
    const pane=p.locator('.vHanInfo:visible')
    assert.ok(await pane.locator('dl').count())
    if(!await pane.locator('button').count())noTarget++
  }
  assert.ok(noTarget>0)
  assert.deepEqual(await state(p),before)
}

async function blocked(p){
  await p.addInitScript(()=>{
    const setItem=Storage.prototype.setItem
    Storage.prototype.setItem=function(k,v){
      if(k==='jpd316:display')throw new DOMException('Quota','QuotaExceededError')
      return setItem.call(this,k,v)
    }
  })
  await settings(p)
  await set(p,listOption,true)
  await set(p,option,false)
  await set(p,'Furigana',false)
  await set(p,'Nghĩa Việt',false)
  assert.match(await p.locator('main [role=alert]').first().innerText(),/Không lưu/)
  assert.equal(await prefs(p),null)
  // A new document loses in-memory choices when storage is blocked. Follow the actual in-app links.
  const start=await p.evaluate(()=>performance.timeOrigin)
  await p.getByRole('link',{name:'Trang chủ',exact:true}).click()
  await p.locator('[data-resume-study]').click()
  await term(p,id('参加費')).click()
  assert.equal(await p.evaluate(()=>performance.timeOrigin),start)
  await view(p,word('参加費'),1,[false,false,false])
  await select(p,'Tùy chọn').click()
  await set(p,option,true)
  await closeTools(p)
  await view(p,word('参加費'),1,[false,false,true])
  assert.equal(await term(p,id('参加費')).locator('.vHanList').count(),1)
  await p.reload()
  await view(p,word('参加費'))
  assert.equal(await p.locator('.vHanList').count(),0)
}
async function transfer(p){
  await lesson(p)
  await group(p,names)
  await detail(p,id(names[0]))
  await select(p,'Tùy chọn').click()
  await set(p,listOption,true)
  await set(p,option,false)
  await set(p,'Furigana',false)
  await closeTools(p)
  const before=await state(p)
  await p.goto(root+'#/review/backup')
  const [file]=await Promise.all([p.waitForEvent('download'),select(p,'Xuất bản sao JSON').click()])
  const data=readFileSync(await file.path())
  const {display,database,version}=JSON.parse(data)
  assert.deepEqual(display,{dark:false,vi:true,ruby:false,auto:true,hanViet:false,hanVietInList:true})
  assert.deepEqual([database,version],[6,4])
  await test('Restore into a blank profile',async q=>{
    await q.goto(root+'#/review/backup')
    await q.locator('.srsFile input').setInputFiles({name:'hv-test.json',mimeType:'application/json',buffer:data})
    await select(q,'Phục hồi vào hồ sơ trống').click()
    await q.locator('.srsHero').waitFor()
    await q.reload()
    await q.locator('.srsHero').waitFor()
    assert.deepEqual(await state(q),before)
    assert.deepEqual(await prefs(q),display)
    await settings(q)
    await waitPref(q,option,false)
    await waitPref(q,listOption,true)
    await set(q,option,true)
    await lesson(q)
    await view(q,word('参加費'),1,[false,true,true])
    assert.equal(await q.locator('.vBottom small').innerText(),'Nhóm 1 / 5')
    assert.equal(await term(q,id('参加費')).locator('.vHanList').count(),1)
  })
}

// Browser profile preference, not CSS scaling. A fresh profile never touches a learner's Chrome settings.
async function zoom(){
  const tmp=await mkdtempDisposable(join(tmpdir(),'jpd316-hv2-'))
  let ctx
  try{
    const profileDir=join(tmp.path,'Default')
    await mkdir(profileDir)
    const level=Math.log(2)/Math.log(1.2)
    await writeFile(join(profileDir,'Preferences'),JSON.stringify({partition:{default_zoom_level:{x:level}},profile:{default_zoom_level:level}}))
    ctx=await chromium.launchPersistentContext(tmp.path,{channel,viewport:null,args:['--window-size=1366,768','--force-device-scale-factor=1']})
    await test('Real browser zoom 200%',async p=>{
      await lesson(p)
      const size=await p.evaluate(()=>({ratio:devicePixelRatio,width:innerWidth,height:innerHeight,outer:outerWidth}))
      console.log('zoom',size)
      records.push(size)
      assert.ok(Math.abs(size.ratio-2)<.01&&size.width<=size.outer*.52)
      await group(p,names)
      await view(p,word('参加費'),1,undefined,'zoom')
      await target(p)
      if(capture){
        // Playwright's default clip uses CSS pixels and cuts off the footer at browser zoom 200%.
        const session=await p.context().newCDPSession(p)
        try{
          const {data}=await session.send('Page.captureScreenshot',{format:'png',fromSurface:true})
          const png=Buffer.from(data,'base64')
          assert.ok(png.readUInt32BE(16)>=size.width*size.ratio-2&&png.readUInt32BE(20)>=size.height*size.ratio-2)
          writeFileSync(folder+'zoom-200.png',png)
        }finally{await session.detach()}
      }
      await toggle(p).click()
      await target(p)
    },1366,768,false,ctx)
  }finally{await ctx?.close();await tmp.remove()}
}
try{
 browser=await chromium.launch({channel})
 console.log(channel,browser.version())
 await test('Nonadjacent group, lookup and single item on desktop',p=>example(p,1366,false))
 await test('Group on a touch viewport',p=>example(p,390,true),390,844,true)
 await test('Default group, return, reload, notes, read-only Kanji and layer focus',layers)
 await test('Display options, eight combinations, local persistence, two tabs',preferences)
 await test('In-lesson and library search, IME, star and filters',search)
 await test('Pre-scroll placement, ten taps at a fixed point and forced colors',responsive)
 await test('20 real groups, 20 lookup items and 20 kana words',acrossLessons)
 await test('Blocked preference writes',blocked)
 await test('Backup switches and group',transfer)
 await zoom()
 }finally{
   if(capture)writeFileSync(folder+'metrics.json',JSON.stringify(records,null,2))
   await browser?.close()
   await server.close()
 }
