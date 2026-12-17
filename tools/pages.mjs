// Publish exactly the owner's approved, byte-pinned edition. Do not traverse
// a user directory or copy a wildcard tree into the static site.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {lstat,readFile,mkdir,readdir,writeFile} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {packFile,digest} from '../app/src/pack.ts'

const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const approved='e20043d8bf0fbd2c4177d168971e0d4a50768af47847a62efe4813511720a70c'
const expected=new Set()
async function list(dir){
  const paths=[]
  assert((await lstat(dir)).isDirectory())
  for(const entry of await readdir(dir,{withFileTypes:true})){
    assert(!entry.isSymbolicLink())
    const path=dir+'/'+entry.name
    if(entry.isDirectory())paths.push(...await list(path))
    else {assert(entry.isFile());paths.push(path)}
  }
  return paths
}
const inputs=await list('course')
const assets=await list('dist')
for(const name of assets)assert.match(name,/^dist\/(index\.html|assets\/[\w.-]+\.(js|css|woff2|png))$/)
async function publish(path,meta){
  assert(!expected.has(path))
  expected.add(path)
  assert(inputs.includes(path))
  const data=await readFile(path)
  assert.equal(sha(data),meta.sha256,path)
  if(meta.bytes)assert.equal(data.length,meta.bytes,path)
  const file=join('dist',path)
  await mkdir(dirname(file),{recursive:true})
  await writeFile(file,data,{flag:'wx'})
  return data
}
const catalog=JSON.parse(await publish('course/index.json',{sha256:approved}))
assert.equal(catalog.version,'11.0')
assert.equal(catalog.lessons.length,20)
assert.deepEqual(Object.fromEntries(catalog.sources.map(s=>[s.id,s.pages.length])),{s:155,k:108,w:198})
let items=0
for(const [i,lesson] of catalog.lessons.entries()){
  const name=String(i+1).padStart(2,'0')+'.json'
  assert.equal(lesson.number,i+1)
  const bytes=await publish('course/books/'+name,lesson)
  const pack=await packFile(new File([bytes],name))
  assert.equal(await digest(pack),lesson.hash)
  assert.equal(pack.deckId,lesson.id)
  assert.equal(pack.datasetVersion,lesson.version)
  assert.equal(pack.lesson,lesson.lesson)
  items+=pack.items.length
}
assert.equal(items,5032)
for(const book of catalog.sources){
  for(const [i,page] of book.pages.entries()){
    assert.equal(page.number,i+1)
    const data=await publish('course/pages/'+book.id+page.number+'.jpg',page)
    assert.equal(data.readUInt16BE(0),0xffd8)
  }
}
assert.equal(expected.size,482)
assert.deepEqual(new Set(inputs),expected)

const licenses=[]
for(const pkg of ['@fontsource-variable/noto-sans-jp','@fontsource/be-vietnam-pro','react','react-dom','scheduler','react-router','react-router-dom','cookie','set-cookie-parser','lucide-react','zod','ts-fsrs','tailwindcss']){
  const dir='node_modules/'+pkg
  const file=(await readdir(dir)).find(f=>/^license(\.md|\.txt)?$/i.test(f))
  assert(file,pkg)
  licenses.push(pkg+'\n'+await readFile(join(dir,file),'utf8'))
}
await writeFile('dist/licenses.txt',licenses.join('\n\n'))
const html=await readFile('dist/index.html','utf8')
assert(html.includes('<head>')&&!/ (src|href)="\//.test(html))
const head=`<head>
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'">
  <meta name="jpd-library" data-pages content="${approved}">
  <meta name="description" content="Mở JPD316 để học 20 bài tiếng Nhật trung cấp, tra 3 cuốn sách, làm đề và ôn theo lịch cá nhân.">
  <link rel="license" href="./licenses.txt">
  <link rel="preload" href="./course/index.json?v=${approved}" as="fetch" crossorigin="anonymous">`
await writeFile('dist/index.html',html.replace('<head>',head))
assert.deepEqual(new Set(await list('dist')),new Set([...assets,'dist/licenses.txt',...[...expected].map(p=>'dist/'+p)]))
console.log('JPD316 Pages OK · 20 lessons ·',items,'items · 461 pages ·',expected.size,'verified files')
