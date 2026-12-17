import {mkdir,lstat,realpath,readFile,writeFile} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {createHash} from 'node:crypto'
const index=process.argv.indexOf('--capture')
let dir
if(index>=0){
  const name=process.argv[index+1]
  if(!/^local\/evidence-(?:09|10|11)-[a-z0-9-]{1,40}$/.test(name??'')||process.argv.includes('--clean'))throw Error('Cần --capture local/evidence-10-<tên-mới>')
  const root=resolve('local')
  if((await lstat(root)).isSymbolicLink()||await realpath(root)!==root)throw Error('Không dùng liên kết')
  dir=resolve(name)
  await mkdir(dir)
}
export const enabled=!!dir
export async function evidence(page,name,data){
  if(!dir)return
  if(!/^[a-z0-9-]+\.(png|json)$/.test(name)||await realpath(dir)!==dir||(await lstat(dir)).isSymbolicLink())throw Error('Đích không hợp lệ')
  await writeFile(join(dir,name),data,{flag:'wx'})
  const metadata={name,environment:process.argv[1].includes('tools11')?'personal':process.argv.includes('--static')?'static':process.argv.includes('--preview')?'preview':'dev',
    command:'node '+(process.argv[1].includes('tools11')?'local/tools11/':process.argv[1].includes('tools10')?'local/tools10/':process.argv[1].includes('tools09')?'local/tools09/':'tests/')+process.argv[1].split(/[\\/]/).at(-1)+' '+process.argv.slice(2).filter(x=>/^--[a-z-]+$|^local\/evidence-(?:09|10|11)-[a-z0-9-]+$/.test(x)).join(' '),sha256:createHash('sha256').update(data).digest('hex'),bytes:Buffer.byteLength(data),
    app:JSON.parse(await readFile('package.json','utf8')).version,at:new Date().toISOString(),browser:page.context().browser()?.version()??await page.evaluate(()=>navigator.userAgent),
    viewport:page.viewportSize(),scale:await page.evaluate(()=>devicePixelRatio),flags:process.argv.slice(2).filter(x=>x.startsWith('--'))}
  await writeFile(join(dir,name+'.info.json'),JSON.stringify(metadata,null,2),{flag:'wx'})
}
