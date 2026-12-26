// The digest pins bytes, not distribution rights. Check those separately.
// Do not traverse a user directory or copy book scan images / PDFs into the static site.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {lstat,readFile,mkdir,readdir,writeFile} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {packFile,digest} from '../app/src/pack.ts'
import {parseIndex} from '../app/src/included.ts'

const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
export const approved='db5796663e5e953857cc1ed2ed096176cde829369e1b6a483c68091f30dbca5f'
const expected=new Set()
async function list(dir,skipPages=false){
  const paths=[]
  assert((await lstat(dir)).isDirectory())
  for(const entry of await readdir(dir,{withFileTypes:true})){
    assert(!entry.isSymbolicLink())
    const path=dir+'/'+entry.name
    if(skipPages&&path==='course/pages')continue
    if(entry.isDirectory())paths.push(...await list(path,skipPages))
    else {assert(entry.isFile());paths.push(path)}
  }
  return paths
}
const inputs=await list('course',true)
const assets=await list('dist')
for(const name of assets)assert.match(name,/^dist\/(index\.html|assets\/train-[\w-]+\.svg|assets\/[\w.-]+\.(js|css|woff2|png))$/)
async function publish(path,meta){
  assert(!expected.has(path))
  expected.add(path)
  assert(inputs.includes(path),'Thiếu tệp nguồn: '+path)
  const data=await readFile(path)
  assert.equal(sha(data),meta.sha256,path)
  if(meta.bytes)assert.equal(data.length,meta.bytes,path)
  const file=join('dist',path)
  await mkdir(dirname(file),{recursive:true})
  await writeFile(file,data,{flag:'wx'})
  return data
}
const catalog=parseIndex(JSON.parse(await publish('course/index.json',{sha256:approved})))
assert.equal(catalog.version,'12.0')
assert.equal(catalog.mode,'knowledge')
assert.equal(catalog.schema,2)
assert.equal(catalog.lessons.length,20)
assert.deepEqual(Object.fromEntries(catalog.sources.map(s=>[s.id,s.totalPages])),{w:198,s:155,k:108,k2:103})
for(const s of catalog.sources)assert.equal('pages' in s,false,'Không giữ mảng pages giả trong bản nhẹ')
let items=0
let courseBytes=Buffer.byteLength(await readFile('course/index.json'))
for(const [i,lesson] of catalog.lessons.entries()){
  const name=String(i+1).padStart(2,'0')+'.json'
  assert.equal(lesson.number,i+1)
  const bytes=await publish('course/books/'+name,lesson)
  courseBytes+=bytes.length
  const pack=await packFile(new File([bytes],name))
  assert.equal(await digest(pack),lesson.hash)
  assert.equal(pack.deckId,lesson.id)
  assert.equal(pack.datasetVersion,lesson.version)
  assert.equal(pack.lesson,lesson.lesson)
  items+=pack.items.length
}
assert.equal(items,5406)
assert.equal(expected.size,21)
assert.deepEqual(new Set(inputs),expected)
assert.ok(courseBytes<15*1024*1024,'Dữ liệu bộ học vượt trần 15 MiB: '+courseBytes)

const licenses=[await readFile('tools/hanViet/NOTICE.txt','utf8')]
for(const pkg of ['@fontsource-variable/noto-sans-jp','@fontsource/be-vietnam-pro','react','react-dom','scheduler','react-router','react-router-dom','cookie','set-cookie-parser','lucide-react','zod','ts-fsrs','wanakana','tailwindcss']){
  const dir='node_modules/'+pkg
  const file=(await readdir(dir)).find(f=>/^license(\.md|\.txt)?$/i.test(f))
  assert(file,pkg)
  licenses.push(pkg+'\n'+await readFile(join(dir,file),'utf8'))
}
await writeFile('dist/licenses.txt',licenses.join('\n\n'))
const html=await readFile('dist/index.html','utf8')
assert(html.includes('<head>')&&!/ (src|href)="\//.test(html))
assert(html.includes('<script src="./assets/theme.js"></script>')&&assets.includes('dist/assets/theme.js'))
const head=`<head>
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'">
  <meta name="jpd-library" data-pages content="${approved}">
  <meta name="description" content="Mở JPD316 để học 20 bài tiếng Nhật trung cấp (Từ vựng, Ngữ pháp, Kanji), luyện 5 chế độ và ôn theo lịch FSRS cá nhân.">
  <link rel="license" href="./licenses.txt">
  <link rel="preload" href="./course/index.json?v=${approved}" as="fetch" crossorigin="anonymous">`
await writeFile('dist/index.html',html.replace('<head>',head))
const outFiles=await list('dist')
for(const f of outFiles){
  assert.equal(/\.(jpe?g|pdf)$/i.test(f),false,'Không cho phép ảnh sách hoặc PDF trong dist: '+f)
  assert.equal(f.startsWith('dist/course/pages/'),false,'Không cho phép dist/course/pages/: '+f)
}
assert.deepEqual(new Set(outFiles),new Set([...assets,'dist/licenses.txt',...[...expected].map(p=>'dist/'+p)]))
console.log('JPD316 Pages OK (knowledge) · 20 lessons ·',items,'items ·',expected.size,'verified files ·',(courseBytes/1048576).toFixed(2),'MiB')
