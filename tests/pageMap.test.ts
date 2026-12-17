import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseCatalog} from '../app/src/catalog.ts'
import {pageKeys,pageMap} from '../app/src/pageMap.ts'
import {frontTask,validatePack} from '../app/src/pack.ts'
// @ts-expect-error Shared browser fixture.
import {example} from './packFixture.mjs'

test('Mặt hỏi giấu cả biến thể dài nhất mà giữ câu đã lưu',()=>{
  const old={task:'Điền 星 hoặc ほし theo cảnh đêm.',answers:['ほし','星','ほしを'],skill:'gap' as const}
  assert.equal(frontTask(old),'Điền … hoặc … theo cảnh đêm.')
  assert.equal(frontTask({...old,task:'Thêm ほしを.'}),'Thêm ….')
  assert.equal(old.task,'Điền 星 hoặc ほし theo cảnh đêm.')
  assert.deepEqual(old.answers,['ほし','星','ほしを'])
})

test('Trang đôi, phần khuyết, chỉ mục, tự biên và nguồn vắng',()=>{
  const map=pageMap.parse({status:'partial',pages:[[1,'left','iv'],[4,'right',7],[5,'left',10]]})
  assert.equal(pageKeys(map,6,false)?.size,3)
  assert.equal(pageKeys(map,6,false)?.has('5/left/8'),false)
  for(const pages of [[[7,'left',10]],[[1,'right',4]],[[2,'left',6],[3,'left',4]],[[1,'whole',1]],[[2,'left',6],[3,'left',6]]]){
    assert.throws(()=>pageKeys(pageMap.parse({status:'partial',pages}),6,false))
  }
  assert.throws(()=>pageKeys({...map,status:'index'},6))
  assert.throws(()=>pageKeys({...map,status:'absent'},6))
  const p=example()
  p.sources.push({id:'draw',title:'Bản vẽ',edition:'Thử',pages:6,pageMap:map})
  p.sources[0].pageMap={status:'editorial',pages:[]}
  p.sources.push({id:'empty',title:'Phụ lục',edition:'Thử',pages:0,pageMap:{status:'absent',pages:[]}})
  const r=p.items[0].refs[0]
  r.source='draw'
  r.places=[{pdf:5,side:'left',printed:10,zone:'Dòng trên'}]
  validatePack(p)
  r.places[0].printed=8
  assert.throws(()=>validatePack(p))
})
test('Năm hoạt động, bốn nhóm, không có sách bổ sung và một nhóm rỗng',()=>{
  const source={file:'garden',title:'Vườn',pdfPages:5,layout:'spread',edition:'Thử',sha256:'a'.repeat(64),
    pageMap:{status:'complete',pages:[[3,'left',4]]}}
  const d={schemaVersion:1,datasetVersion:'1.0.0',private:true,lesson:1,
    lists:{end:{name:'Cây',expected:3},extra:{name:'Chưa biết',expected:null}},
    config:{opening:[],end:[[1],[1],[],[1]],activities:['a','b','c','d','e'],wordLists:['end']},
    sources:{s:source},items:[1,2,4].map(group=>({id:'id'+group,list:'end',type:'word',group,lesson:1,order:1,
      senseId:'sense'+group,ja:'花',vi:'hoa',locations:[{source:'s',pdf:3,side:'left',printed:4,zone:'Khung'}],
      note:'',origin:'self',glossOrigin:'self',transcription:'visual',reviewEligible:false}))}
  parseCatalog(d)
  const index={...source,pageMap:{status:'index',pages:[[1,'left','ii']]}}
  parseCatalog({...d,sources:{s:source,k:index}})
  parseCatalog({...d,sources:{s:source,w:{...source,pageMap:{status:'absent',pages:[]}}}})
  d.config.end[2]=[1]
  assert.throws(()=>parseCatalog(d))
})
