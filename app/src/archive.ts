// A single uncompressed container. The embedded JSON keeps its own payload hash.
export const archiveLimit=96*1024*1024
const chunkSize=4*1024*1024,headerSize=4096
const fatal=()=>new TextDecoder('utf-8',{fatal:true})
const hash=async(data:Blob)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await data.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('')
async function manifest(source:Blob){
 if(!source.size||source.size>archiveLimit)throw Error('Chỉ nhận tối đa 96 MiB dữ liệu chưa nén. Giữ nguyên hồ sơ nguồn.')
 const parts=[]
 for(let i=0;i<source.size;i+=chunkSize)parts.push(await hash(source.slice(i,i+chunkSize)))
 return JSON.stringify({format:'JPD316-archive',version:1,size:source.size,chunkSize,parts,sha256:await hash(source)})
}
export async function archiveFile(source:Blob){
 const header=await manifest(source)
 if(header.length>headerSize)throw Error('Mục lục quá lớn.')
 return new Blob([header.padEnd(headerSize),source],{type:'application/octet-stream'})
}
export async function readArchive(file:Blob,rescue=false){
 if(file.size>archiveLimit+(rescue?0:headerSize))throw Error('Vượt giới hạn hồ sơ lớn 96 MiB.')
 const payload=rescue?file:file.slice(headerSize)
 if(!rescue){
  const header=fatal().decode(await file.slice(0,headerSize).arrayBuffer())
  if(header!==(await manifest(payload)).padEnd(headerSize))throw Error('Sai mục lục, thứ tự, dung lượng hoặc băm của phần dữ liệu.')
 }
 return fatal().decode(await payload.arrayBuffer())
}
