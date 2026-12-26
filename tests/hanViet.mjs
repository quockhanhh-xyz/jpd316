// Playwright checks for the data milestone. No learner profile or network.
import {createServer,preview} from 'vite'
import {chromium} from 'playwright'
import {readFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

assert(!process.env.JPD_SITE,'Use a local build with JPD_SITE unset')
const host='127.0.0.1',dir='local/han-viet/HV-01/'
const channel=process.env.JPD_BROWSER||'chrome'
const capture=process.argv.includes('--capture')
if(capture)mkdirSync(dir,{recursive:true})
const index=readFileSync('course/index.json')
const hash=createHash('sha256').update(index).digest('hex')
const lessons=JSON.parse(index).lessons
const packed=i=>readFileSync('course/books/'+String(i).padStart(2,'0')+'.json')
let browser,dev,site

async function verify(server,mode){
  const pages=mode==='pages'
  const origin='http://'+host+':'+server.httpServer.address().port
  const root=origin+(pages?'/jpd316/':'/')
  const issues=[]
  const p=await browser.newPage({viewport:{width:1280,height:720},serviceWorkers:'block'})
  p.setDefaultTimeout(30000)
  p.on('pageerror',e=>issues.push(e.message))
  p.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+r.url())})
  let replaced=false
  await p.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url())
    if(!req.url().startsWith(root)||req.method()!=='GET'){issues.push(req.url());return route.abort()}
    if(pages)return route.continue()
    // Feed the official, unmodified fixtures to the development loader in this
    // one profile. No new HTTP route or file permission is added to the server.
    if(url.pathname==='/'){
      const response=await route.fetch()
      return route.fulfill({response,body:(await response.text()).replace('<head>','<head><meta name="jpd-library" content="'+hash+'">')})
    }
    if(url.pathname==='/bundle/index')return route.fulfill({contentType:'application/json',body:index})
    const id=/^\/bundle\/pack\/(0[1-9]|1\d|20)$/.exec(url.pathname)
    if(id)return route.fulfill({contentType:'application/json',body:packed(id[1])})
    if(mode==='missing'&&url.pathname==='/src/hanVietData.ts'){
      replaced=true
      return route.fulfill({contentType:'text/javascript',body:'export const hanVietData=undefined'})
    }
    return route.continue()
  })
  try{
    await p.goto(root+'#/study/jp-l01')
    const first=p.locator('.vItems a').filter({hasText:'新た'}).first()
    await first.click()
    await p.locator('.gloss h2').first().waitFor()
    assert.equal(await p.locator('.gloss h2').first().innerText(),'新た')
    assert.equal(await p.locator('.gloss .reading').first().innerText(),'あらた')
    assert.equal(await p.locator('.glossMeaning').first().innerText(),'mới')
    if(capture)await p.screenshot({path:dir+channel+'-'+mode+'.png',animations:'disabled'})
    if(!pages){
      const sample=lessons.filter(l=>l.number===1||l.number===20).map(l=>({
        pack:JSON.parse(packed(l.number)),id:l.id,hash:l.hash,edits:[],archived:[],personal:[],confirmed:{},rev:1,at:1,stamp:crypto.randomUUID()
      }))
      const result=await p.evaluate(async books=>{
        const {studyModel}=await import('/src/pack.ts')
        const models=books.map(studyModel)
        const [a,b]=models
        const one=a.units.find(u=>u.ja==='参加費')
        const two=b.units.find(u=>u.kind==='word'&&u.ja==='幸福')
        const kana=a.units.find(u=>u.ja==='ラッキー')
        const errors=[]
        let calls=0
        for(let i=0;i<100;i++){
          for(const [m,u] of [[a,one],[b,two],[a,kana],[b,one]]){
            calls++
            if(!u)throw Error('Missing fixture')
            errors.push(m.hanViet(u,{models})?.text??null)
          }
        }
        return {calls,unique:[...new Set(errors)],events:performance.getEntriesByType('resource').filter(e=>e.name.includes('/bundle/pack/')).length}
      },sample)
      assert.equal(replaced,mode==='missing')
      assert.equal(result.events,20)
      assert.equal(result.calls,400)
      assert.deepEqual(result.unique,replaced?[null]:['THAM GIA PHÍ','HẠNH PHÚC',null])
    }
    assert.deepEqual(issues,[])
    console.log('PASS',channel,mode,'original 新た / あらた / mới',pages?'under /jpd316/':'400 lookups')
  }catch(error){
    console.error(mode,issues.slice(0,3),(await p.locator('body').innerText()).slice(0,180))
    throw error
  }finally{await p.context().close()}
}
try{
  browser=await chromium.launch({channel})
  dev=await createServer({server:{host,port:5173,strictPort:false},logLevel:'error'})
  await dev.listen()
  await verify(dev,'dev')
  await verify(dev,'missing')
  site=await preview({configFile:false,base:'/jpd316/',appType:'mpa',build:{outDir:'dist'},preview:{host,port:4399,strictPort:false}})
  await verify(site,'pages')
}finally{
  await browser?.close()
  await Promise.all([dev?.close(),site?.close()])
}
