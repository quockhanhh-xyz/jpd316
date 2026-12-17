import {createServer} from 'node:http'
import {readFileSync,lstatSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {spawn} from 'node:child_process'

const host='127.0.0.1',port=5173,url='http://'+host+':'+port+'/'
const sha=buf=>createHash('sha256').update(buf).digest('hex')
const open=()=>{
 console.log('Địa chỉ học '+url+' · Dùng đúng trình duyệt và hồ sơ cũ.')
 if(!process.argv.includes('--no-open')&&process.platform==='win32'){
  const child=spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,detached:true,stdio:'ignore'})
  child.on('error',()=>console.log('Hãy mở địa chỉ trên bằng trình duyệt đang học.'));child.unref()
 }
}
function start(){
 if(Number(process.versions.node.split('.')[0])<24)throw Error('Cần Node.js 24 trở lên.')
 const base=new URL('./',import.meta.url)
 const read=path=>{
  const name=fileURLToPath(new URL(path,base))
  if(lstatSync(name).isSymbolicLink())throw Error('Không mở liên kết.')
  return readFileSync(name)
 }
 const raw=read('release.json'),release=JSON.parse(raw),tag=sha(raw)
 const mime={js:'text/javascript',css:'text/css',html:'text/html',woff2:'font/woff2',png:'image/png'}
 const files=new Map()
 if(lstatSync(new URL('dist/',base)).isSymbolicLink()||lstatSync(new URL('dist/assets/',base)).isSymbolicLink())throw Error()
 for(const [key,sum] of Object.entries(release.files)){
  if(!/^(?:index\.html|assets\/[\w-][\w.-]*\.(?:js|css|woff2|png))$/.test(key)||key.includes('..'))throw Error('Tên tệp không hợp lệ.')
  const data=read('dist/'+key)
  if(sha(data)!==sum)throw Error('Tệp không khớp bản dựng.')
  files.set('/'+key,{data,type:mime[key.split('.').at(-1)]})
 }
 if(!files.has('/index.html'))throw Error('Thiếu trang chính.')
 const server=createServer((req,res)=>{
  const path=req.url.split('?')[0]
  const file=files.get(path==='/'?'/index.html':path)
  if(req.headers.host!==host+':'+port||!file||!['GET','HEAD'].includes(req.method)){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':file.type,'Content-Length':file.data.length,'Cache-Control':'no-store',
   'X-JPD316':tag,'Content-Security-Policy':"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
   'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'})
  res.end(req.method==='HEAD'?undefined:file.data)
 })
 server.on('error',async e=>{
   if(e.code==='EADDRINUSE'){
    const response=await fetch(url,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(2000)}).catch(()=>null)
    if(response?.headers.get('x-jpd316')===tag){console.log('Bản này đang chạy.');open();return}
    console.error('Cổng 5173 đang được dùng. Nếu là bản cũ, sao lưu rồi nhấn Ctrl+C tại cửa sổ đã chạy nó. Nếu là ứng dụng khác, kiểm tra và giải phóng cổng khi an toàn. Không đổi địa chỉ.')
   }else console.error('Không mở được máy chủ cục bộ.')
   process.exitCode=1
 })
 server.listen(port,host,()=>{console.log('JPD316 '+release.version+' · Giữ cửa sổ này khi học. Nhấn Ctrl+C để dừng.');open()})
 process.once('SIGINT',()=>{server.close();server.closeAllConnections()})
}
try{start()}catch(e){console.error('Kiểm tra Node 24 và sao chép lại toàn bộ thư mục ứng dụng.',e.code??'');process.exitCode=1}
