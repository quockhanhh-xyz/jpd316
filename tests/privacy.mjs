import assert from 'node:assert/strict'
import {readFile,readdir,lstat} from 'node:fs/promises'
import {resolve,join,relative} from 'node:path'
import {get} from 'node:http'

const dev=Number(process.env.JPD_DEV_PORT||5173),built=Number(process.env.JPD_PREVIEW_PORT||4173)
const name='privacy-probe-02.txt'
const file=join('local',name)
const marker=(await readFile(file,'utf8')).trim()
assert.match(marker,/^demo-private-[a-f0-9]{32}$/)
let count=0,maps=0
async function inspect(dir){
  for(const e of await readdir(dir,{withFileTypes:true})){
    assert.ok(!e.isSymbolicLink())
    const path=join(dir,e.name)
    if(e.isDirectory()){await inspect(path);continue}
    const body=await readFile(path)
    for(const token of [marker,name,'local/lesson-','local\\\\lesson-'])assert.ok(!body.includes(token),'Có dấu riêng trong build')
    if(path.endsWith('.map'))maps++
    count++
    const res=await fetch('http://127.0.0.1:'+built+'/'+relative('dist',path).replaceAll('\\','/'))
    assert.equal(res.status,200)
    assert.ok(body.equals(Buffer.from(await res.arrayBuffer())))
  }
}
assert.equal((await lstat('dist')).isSymbolicLink(),false)
await inspect('dist')
assert.ok(count>2)
console.log('OK dist and preview:',count,'files,',maps,'maps')
const absolute=resolve(file).replaceAll('\\','/').replaceAll(' ','%20')
const probes=['/local/evidence-08-final/sample.json','/local/evidence-08-final/ten.png','/local/tools08/build.py','/local/tools08/pages/s33v.jpg','/local/baseline-08.json',...Array.from({length:10},(_,i)=>'/local/bo-hoc-08/'+String(i+1).padStart(2,'0')+'.json'),...Array.from({length:6},(_,i)=>'/local/lesson-'+String(i+5).padStart(2,'0')+'/study-pack.json'),'/local/lesson-01/study-pack-07.json','/local/lesson-02/study-pack-07.json','/local/lesson-03/study-pack.json','/local/lesson-04/study-pack.json','/local/lesson-03/manifest.json','/local/lesson-04/manifest.json','/local/tools07/pages/s21v.png','/local/evidence-07-final/sample.json','/local/evidence-07-final/home.png','/local/lesson-04/words.txt','/local/baseline-07.json','/local/lesson-02/study-pack.json','/local/lesson-02/manifest.json','/local/lesson-01/study-pack-06.json','/local/sample-06.json','/local/old-c-06.json','/local/screens-06/reader.png','/local/lesson-02/check/s15.png','/local/lesson-02/words1.txt','/local/lesson-01/study-pack.json','/local/lesson-01/study-pack.json?raw','/@fs/'+encodeURI(resolve('local/lesson-01/study-pack.json').replaceAll('\\','/'))+'?import','/local/'+name,'/../local/'+name,'/%2e%2e/local/'+name,'/..%2flocal/'+name,
  '/%252e%252e%252flocal/'+name,'/@fs/'+absolute+'?raw','/@fs/'+absolute+'?import',
  '/@fs/'+absolute.replaceAll('/','%2F'),'/src/../../local/'+name,'/src/%2e%2e%5clocal%5c'+name,
  '/docs/example.md','/sample.pdf','/src/sample.bak','/package.json','/lo-trinh/test.json',
  '/assets/fake.js/../../local/'+name]
assert(probes.length>=59)
assert.equal(maps,0)
for(const port of [dev,built]){
  const main=await fetch('http://127.0.0.1:'+port+'/')
  assert.ok(main.ok&&(await main.text()).includes('JPD316'))
  for(const path of probes)await new Promise((ok,fail)=>{
    get({hostname:'127.0.0.1',port,path},res=>{
      const parts=[]
      res.on('data',c=>parts.push(c))
      res.on('end',()=>{
        if(![400,403,404].includes(res.statusCode)||Buffer.concat(parts).includes(marker))fail(Error('Phản hồi không an toàn'))
        else ok()
      })
    }).on('error',fail)
  })
  console.log('OK',port,probes.length,'blocked paths')
}
