import {readFileSync,writeFileSync,readdirSync,mkdirSync,copyFileSync,lstatSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const out='local/JPD316 - Bản học cá nhân'
const build=process.argv.includes('--create')
if(build){mkdirSync(out);mkdirSync(join(out,'dist'))}
const give=(key,data)=>{
 const f=join(out,key)
 if(build)writeFileSync(f,data,{flag:'wx'})
 assert.ok(readFileSync(f).equals(Buffer.from(data)),key)
}
const files={}
for(const f of readdirSync('dist',{recursive:true})){
 const path=join('dist',f)
 const stat=lstatSync(path)
 assert.ok(!stat.isSymbolicLink())
 if(stat.isDirectory()){if(build)mkdirSync(join(out,path));continue}
 const key=f.replaceAll('\\','/')
 assert.match(key,/^(?:index\.html|assets\/[\w.-]+\.(?:js|css|woff2|png))$/)
 const body=readFileSync(path)
 files[key]=createHash('sha256').update(body).digest('hex')
 if(build)copyFileSync(path,join(out,path),1)
 assert.ok(readFileSync(join(out,path)).equals(body))
}
const version=JSON.parse(readFileSync('package.json')).version
give('release.json',JSON.stringify({version,files}))
give('serve.mjs',readFileSync('tools/serve.mjs'))
give('BAT-DAU.cmd',[
 '@echo off','setlocal','chcp 65001 >nul','cd /d "%~dp0"','where node.exe >nul 2>nul','if errorlevel 1 (',' echo Can cai Node.js 24 tro len.',' pause',' exit /b 1',')','node.exe "%~dp0serve.mjs" %*','if errorlevel 1 pause',''].join('\r\n'))
give('DOC-TRUOC.txt','JPD316 '+version+'\r\nMở BAT-DAU.cmd bằng nhấp đúp. Máy cần Node.js 24 trở lên. Giữ cửa sổ đang chạy.\r\nDùng http://127.0.0.1:5173/ trong đúng trình duyệt và hồ sơ cũ. Dự phòng chạy node serve.mjs --no-open tại đây. Nhấn Ctrl+C để dừng.\r\nSao lưu trước khi cập nhật. Người mới chọn Nhập bộ học liệu và chọn cả 20 JSON trong bộ học riêng. Nếu đổi máy, phục hồi bản sao vào hồ sơ trống trước khi nhập thêm bài.\r\nKhông di chuyển riêng dist. Có thể chép cả thư mục này, không cần Internet khi học.')
assert.equal(readdirSync(out,{recursive:true}).length,Object.keys(files).length+6)
console.log('PASS release',version,Object.keys(files).length)
