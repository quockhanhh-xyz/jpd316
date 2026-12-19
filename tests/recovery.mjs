import {chromium} from 'playwright'
import {evidence} from './evidence.mjs'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {example} from './packFixture.mjs'
import {stores} from './legacy.mjs'
import {digest} from '../app/src/pack.ts'
const clean=process.argv.includes('--clean'),baseline=process.argv.includes('--baseline')
const root='http://127.0.0.1:'+(clean?4187:5173)+'/'
const server=clean?await (await import('vite')).preview({preview:{port:4187,strictPort:true}}):undefined
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
async function fresh(){
  const c=await browser.newContext({serviceWorkers:'block'})
  await c.route('**/*',r=>r.request().url().startsWith(root)&&r.request().method()==='GET'?r.continue():r.abort())
  const p=await c.newPage()
  p.setDefaultTimeout(9000)
  p.on('pageerror',e=>errors.push(e.name))
  return p
}
const file=x=>({name:'test.json',mimeType:'application/json',buffer:Buffer.from(typeof x==='string'?x:JSON.stringify(x))})
const click=(p,name)=>p.getByRole('button',{name,exact:true}).first().click()
const ready=(p,s)=>p.locator(s).first().waitFor()
const nav=async(p,path)=>{await p.goto(root+'#'+path);await p.waitForTimeout(150)}
async function save(p,path='/review/backup'){
  await nav(p,path)
  const down=p.waitForEvent('download')
  await click(p,'Xuất bản sao JSON')
  return readFile(await (await down).path(),'utf8')
}
async function recover(data,label){
  const p=await fresh()
  await nav(p,'/review/backup')
  await p.locator('.srsFile input').setInputFiles(file(data))
  await p.locator('main [role=status]').filter({hasText:/hợp lệ ·/}).waitFor()
  assert.ok(await p.getByRole('button',{name:'Phục hồi vào hồ sơ trống'}).isEnabled(),label+' rejected')
  await click(p,'Phục hồi vào hồ sơ trống');await ready(p,'.srsHero')
  console.log('OK restore',label)
  return p
}
async function changed(p,version){
  const x=example(version)
  if(version===2){x.activities[0].lines[0].parts[1].anchor='other';x.items[0].refs[0].id='ref-new'}
  await nav(p,'/import')
  await p.locator('.fileBox input').setInputFiles(file(x))
  await click(p,version===1?'Xác nhận nhập':'Xác nhận cập nhật')
  await ready(p,version===1?'.wordList a':'.gloss')
}
async function answer(p,value){
  await p.locator('.response input').fill(value)
  await click(p,'Kiểm tra');await click(p,'Xem kết quả');await ready(p,'.reportPage')
  await p.waitForTimeout(200)
}
try{
  const p=await fresh()
  await changed(p,1)
  await p.locator('.wordList a').first().click()
  await p.locator('.vDetail .vStar').click();await click(p,'Ghi chú và chỉnh sửa')
  await p.getByLabel('Ghi chú',{exact:true}).fill('Thử lưu')
  await click(p,'Lưu chỉnh sửa');await ready(p,'.myNote')
  await p.getByText('Luyện mục này',{exact:true}).click()
  await p.locator('[data-start-practice]').click();await answer(p,'な')
  const a=await save(p)
  await recover(a,'A')
  await changed(p,2)
  const b=await save(p)
  await recover(b,'B')
  await nav(p,'/errors/garden')
  await click(p,'Luyện tất cả mục yếu (1)');await answer(p,'はな')
  const c=await save(p)
  if(baseline)await evidence(p,'retry.json',c)
  const restored=await recover(c,'C')
  const result=await stores(restored)
  assert.equal(result.runs.length,2)
  assert.equal(result.stars.length,1)
  assert.deepEqual(result.mistakes[0].events.map(x=>x.verdict),['wrong','right'])
  assert.deepEqual(result.mistakes[0].events.map(x=>x.context.anchor),['ref-0','other'])
  assert.deepEqual(result.reviewEvents,JSON.parse(a).stores.reviewEvents)
  assert.ok((await save(restored)).includes('Thử lưu'))
  await recover(await save(restored),'C2')
  await nav(p,'/library')
  const book=p.locator('.chapter').first()
  await p.goto(root+'#'+(await book.locator('a.lessonName').getAttribute('href')).split('#')[1])
  await ready(p,'.gloss')
  await p.locator('.myNote').filter({hasText:'Thử lưu'}).waitFor()
  await click(p,'Ghi chú và chỉnh sửa')
  await p.locator('.privateEdit textarea').first().fill('Ghi sau cập nhật')
  await click(p,'Lưu chỉnh sửa');await p.locator('.myNote').filter({hasText:'Ghi sau cập nhật'}).waitFor()
  const saved=await stores(p)
  await click(p,'Ghi chú và chỉnh sửa');await click(p,'Lưu chỉnh sửa')
  await p.getByText('Ghi chú và chỉnh sửa',{exact:true}).waitFor()
  assert.deepEqual((await stores(p)).books,saved.books)
  await nav(p,'/library')
  await book.locator('summary').click()
  await book.getByText('Quay lại bản trước').click();await click(p,'Xác nhận cập nhật')
  await p.locator('.myNote').filter({hasText:'Ghi sau cập nhật'}).waitFor()
  const rolled=JSON.parse(await save(p))
  assert.equal(rolled.stores.books.filter(b=>b.pack).length,2)
  assert.deepEqual(rolled.stores.runs,JSON.parse(c).stores.runs)
  await recover(rolled,'rollback + note')
  const invalid=JSON.parse(c)
  invalid.stores.runs[0].questions[0].senseId='bogus'
  delete invalid.checksum;invalid.checksum=await digest(invalid)
  const probe=await fresh();await nav(probe,'/review/backup')
  await probe.locator('.srsFile input').setInputFiles(file(invalid))
  await probe.getByText(/Bản sao không hợp lệ/).waitFor()
  const source=JSON.parse(c)
  const earlier=source.stores.runs.find(r=>r.filter.scope!=='errors')
  const retry=source.stores.runs.find(r=>r.filter.scope==='errors')
  retry.contexts=earlier.contexts
  for(const a of [...retry.attempts,...Object.values(retry.first),...source.stores.attempts,...source.stores.mistakes.flatMap(e=>e.events)])if(a.run===retry.id)a.context=earlier.attempts[0].context
  delete source.checksum;source.checksum=await digest(source)
  const before=process.env.JPD_OLD_C&&!clean?await readFile(process.env.JPD_OLD_C,'utf8'):JSON.stringify(source)
  const choose=x=>probe.locator('.srsFile input').setInputFiles(file(x))
  const untouched=await stores(probe)
  for(const change of [s=>s.runs[0].questions[0].deckId='bad',s=>s.runs[0].attempts=[],s=>s.runs.find(r=>r.filter.scope==='errors').contexts[retry.questions[0].id].anchor='ghost',null]){
    const invalid=JSON.parse(before)
    delete invalid.checksum
    if(change)change(invalid.stores)
    invalid.checksum=change?await digest(invalid):'0'.repeat(64)
    await choose(a);await probe.getByText(/hợp lệ ·/).waitFor()
    await choose(invalid);await probe.getByText(/Bản sao không hợp lệ/).waitFor()
  }
  await choose(before);await click(probe,'Hủy sửa')
  assert.deepEqual(await stores(probe),untouched)
  await choose(before)
  const down=probe.waitForEvent('download')
  await click(probe,'Xác nhận và lưu bản đã sửa')
  const fixed=await readFile(await (await down).path(),'utf8')
  assert.notEqual(JSON.parse(fixed).checksum,JSON.parse(before).checksum)
  const after=await recover(fixed,'legacy C')
  assert.deepEqual((await stores(after)).mistakes[0].events.map(x=>x.context.anchor),['ref-0','other'])
  await choose(c)
  await probe.getByText(/hợp lệ ·/).waitFor()
  await probe.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('test','QuotaExceededError')}})
  await click(probe,'Phục hồi vào hồ sơ trống')
  await probe.getByText(/Ghi thất bại/).waitFor()
  assert.deepEqual(await stores(probe),untouched)
  console.log('OK preference quota abort')
  if(process.env.JPD_OLD_C&&!clean){
    const v4=await fresh()
    await v4.route(root,r=>r.fulfill({contentType:'text/html',body:'<html></html>'}),{times:1})
    await v4.goto(root)
    await v4.evaluate(rows=>new Promise((ok,no)=>{
      const r=indexedDB.open('jpd316-study',4)
      r.onupgradeneeded=()=>{
        for(const [name,values] of Object.entries(rows)){
          const keyPath=name==='books'?'stamp':name==='sessions'?'deck':['mistakes','stars'].includes(name)?'key':'id'
          const store=r.result.createObjectStore(name,{keyPath})
          for(const value of values)store.add(value)
        }
      }
      r.onsuccess=()=>{r.result.close();ok()}
      r.onerror=no
    }),JSON.parse(before).stores)
    await v4.goto(root+'#/backup-v4');await v4.reload()
    await click(v4,'Xuất bản sao JSON')
    const d=v4.waitForEvent('download')
    await click(v4,'Xác nhận và lưu bản đã sửa')
    const exported=await readFile(await (await d).path(),'utf8')
    assert.equal(await v4.evaluate(async()=>(await indexedDB.databases())[0].version),4)
    const verified=await recover(exported,'legacy C from v4 database')
    assert.deepEqual((await stores(verified)).mistakes[0].events.map(e=>e.verdict),['wrong','right'])
  }
  assert.deepEqual(errors,[])
}finally{await browser.close();await server?.close()}
