import {createServer,preview} from 'vite'
import {existsSync} from 'node:fs'
import {mkdir,readFile,writeFile,unlink} from 'node:fs/promises'
import {randomBytes} from 'node:crypto'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

assert(!process.env.JPD_SITE,'Local tests require JPD_SITE unset')
const task=process.argv[2]
assert(['privacy','scale'].includes(task))
const probe='local/privacy-probe-02.txt'
const host='127.0.0.1'
let dev,site,created
try{
  if(task==='privacy'&&!existsSync(probe)){
    await mkdir('local',{recursive:true})
    const marker='demo-private-'+randomBytes(16).toString('hex')
    await writeFile(probe,marker,{flag:'wx'})
    created=marker
  }
  dev=await createServer({server:{host,port:5173,strictPort:false}})
  await dev.listen()
  process.env.JPD_DEV_PORT=String(dev.httpServer.address().port)
  if(task==='scale'){
    process.env.JPD_PACK??=resolve('course/books/01.json')
    console.log('Scale · demo',process.env.JPD_DEV_PORT)
    await import('./scale.mjs')
  }else{
    site=await preview({preview:{host,port:4173,strictPort:false}})
    process.env.JPD_PREVIEW_PORT=String(site.httpServer.address().port)
    await import('./privacy.mjs')
  }
}finally{
  await Promise.all([site?.close(),dev?.close()])
  if(created&&await readFile(probe,'utf8')===created)await unlink(probe)
}
