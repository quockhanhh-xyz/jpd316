import assert from 'node:assert/strict'
import {rebuild} from '../app/src/history.ts'
import {studyModel,digest} from '../app/src/pack.ts'
import {quizRows} from '../app/src/quizPlan.ts'
import {standard} from '../app/src/drillPlan.ts'
import {createRun,totalsFor} from '../app/src/drillSession.ts'

const sizes=[[320,568],[390,844],[740,360],[768,1024],[1280,720],[1366,768],[1440,900]]
const dimensions=(p,width,height)=>p.setViewportSize({width,height})
const choices=p=>p.locator('.options button')
async function measure(p,long=false){
 await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
 const rects=await choices(p).evaluateAll(nodes=>nodes.map(el=>{
  const {x,y,width,height}=el.getBoundingClientRect()
  const points=[[.1,.15],[.9,.15],[.1,.85],[.9,.85],[.5,.5]]
  return {x,y,width,height,hits:points.filter(([a,b])=>el.contains(document.elementFromPoint(x+a*width,y+b*height))).length,
   overflow:el.scrollWidth-el.clientWidth,scroll:el.closest('.questionBody').scrollTop}
 }))
 assert.equal(rects.length,4)
 assert.deepEqual(await p.locator('.options button>span').allTextContents(),['A','B','C','D'])
 for(const r of rects){
  assert.ok(r.height>=43.9&&r.overflow<=1)
  if(!long)assert.ok(r.hits===5&&r.scroll===0,JSON.stringify([p.viewportSize(),rects]))
 }
 const [a,b,c,d]=rects
 if(long||p.viewportSize().width<690)assert.ok(a.y<b.y&&b.y<c.y&&c.y<d.y)
 else if(p.viewportSize().height>=500)assert.ok(a.x<b.x&&a.y===b.y&&a.y<c.y&&c.y===d.y&&c.x<d.x)
 if(long&&d.hits!==5){
  await choices(p).last().evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  assert.ok(await choices(p).last().evaluate(el=>{
   const r=el.getBoundingClientRect()
   return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))&&
    r.bottom<=document.querySelector('.runNav').getBoundingClientRect().top+1
  }))
 }
 return rects
}
export async function testAbcd({test,go,btn,wait,list,copy,restore,freshPage,snap,idle}){
 await test('A–D · graded taps, keyboard, responsive states, exam draft and restore',async p=>{
  await go(p,'study/jp-l01')
  await wait(p,'.vItems a')
  const data=await copy(p)
  const m=studyModel(rebuild(data.stores.books,true).find(b=>b.id==='jp-l01'))
  const {forward}=quizRows(m.bank)
  const q=forward.find(q=>q.prompt==='作る')
  const items=[q,...forward.filter(x=>x!==q).slice(0,7)]
  const make=(qs,mode,seed)=>({...createRun(qs,{...standard,mode,count:qs.length},m.deck,seed),edition:m.book.stamp})
  const guide=make(items,'guide',0),exam=make(items.slice(0,4),'exam',1771)
  const long=make([forward.find(x=>x.group==='grammar'&&x.options.some(o=>o.text.length>48))],'guide',22)
  long.filter.quiz=true
  data.display.auto=false
  data.stores.runs=[guide,exam,long]
  data.counts.runs=3
  delete data.checksum
  data.checksum=await digest(JSON.parse(JSON.stringify(data)))
  const t=await freshPage()
  const open=async r=>{await go(t,'practice/run/'+r.id);await wait(t,'.options button')}
  const state=async r=>{await idle(t);return (await list(t,'runs')).find(x=>x.id===r.id)}
  const shot=async name=>{
   for(const [w,h] of [[320,568],[1280,720]]){
    await dimensions(t,w,h)
    if(name==='exam')await measure(t)
    await snap(t,'abcd-'+name)
   }
  }
  try{
   await restore(t,data)
   await btn(t,'Phục hồi vào hồ sơ trống').click()
   await wait(t,'.srsHero')
   await open(guide)
   await t.emulateMedia({reducedMotion:'reduce'})
   for(const [w,h] of sizes){await dimensions(t,w,h);await measure(t)}
   await shot('ask')
   await btn(t,'Chế độ tối').click()
   await measure(t)
   const buttons=choices(t)
   await buttons.first().focus()
   for(let i=1;i<=3;i++){
    await t.keyboard.press('Tab')
    assert.ok(await buttons.nth(i).evaluate(e=>document.activeElement===e&&e.matches(':focus-visible')))
   }
   await t.keyboard.down('Enter')
   try{await t.keyboard.down('Enter');await wait(t,'.isCorrect')}finally{await t.keyboard.up('Enter')}
   assert.equal((await state(guide)).attempts.length,1)
   assert.equal((await t.locator('.explanation').innerText()).trim(),'Chính xác')
   await btn(t,'Chế độ sáng').click()
   await shot('right')
   await btn(t,'Tiếp theo').click()
   await buttons.last().dblclick()
   await wait(t,'.isWrong')
   assert.ok(await buttons.last().evaluate(e=>e.classList.contains('isWrong')))
   assert.equal(await t.locator('.options button:disabled').count(),4)
   assert.equal((await state(guide)).attempts.length,2)
   await shot('wrong')
   await t.reload();await wait(t,'.isWrong')
   assert.deepEqual((await state(guide)).options,guide.options)
   for(const pos of [1,1,0,1,2,2,0]){
    await btn(t,'Tiếp theo').click()
    const button=buttons.nth(pos)
    if(pos===2)await button.press('Space')
    else await button.click()
    await wait(t,'.isCorrect')
    assert.ok(await button.evaluate(e=>e.classList.contains('isCorrect')))
   }
   const done=await state(guide)
   assert.equal(totalsFor(done).retry,1)
   assert.equal(totalsFor(done).wrong,1)
   assert.equal(totalsFor(done).right,7)
   await open(long)
   for(const [w,h] of sizes){
    await dimensions(t,w,h)
    await t.locator('.questionBody').evaluate(el=>{el.scrollTop=0})
    await measure(t,true)
   }
   await dimensions(t,320,568)
   await buttons.last().click()
   await wait(t,'.explanation')
   await snap(t,'abcd-long')
   await open(exam)
   await dimensions(t,1280,720)
   const hidden=async()=>{
    assert.equal(await t.locator('.isCorrect,.isWrong,.explanation,.options [aria-label]').count(),0)
    assert.doesNotMatch(await t.locator('.options').ariaSnapshot(),/Chính xác|Chưa đúng|Đáp án đúng|đã chọn sai/)
    assert.equal((await state(exam)).attempts.length,0)
   }
   await buttons.last().click();await hidden()
   await buttons.last().press('Space');await hidden()
   assert.equal((await state(exam)).drafts[q.id],'')
   await buttons.last().click()
   await btn(t,'Xem lại câu').click()
   await btn(t,'Câu tiếp').click()
   await buttons.last().click();await hidden()
   await btn(t,'Câu trước').click()
   assert.equal(await buttons.last().getAttribute('aria-pressed'),'true')
   await buttons.nth(1).click();await hidden()
   await shot('exam')
   await t.reload();await wait(t,'.options .isDraft')
   assert.equal(await buttons.nth(1).getAttribute('aria-pressed'),'true')
   assert.deepEqual((await state(exam)).flags,[q.id])
   assert.deepEqual((await state(exam)).options,exam.options)
   await btn(t,'Câu tiếp').click()
   await btn(t,'Câu tiếp').click()
   await buttons.last().click();await hidden()
   await btn(t,'Nộp bài').click()
   await btn(t,'Xác nhận nộp').click()
   await wait(t,'.reportPage')
   const result=await state(exam)
   assert.deepEqual(result.attempts.map(a=>a.verdict),['right','wrong','right','blank'])
   assert.equal(totalsFor(result).right,2)
   assert.equal((await list(t,'reviewEvents')).length,0)
   assert.equal((await list(t,'cardStates')).length,0)
  }finally{await t.context().close()}
 })
}
