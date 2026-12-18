import assert from 'node:assert/strict'
import test from 'node:test'
import {availability,hasSources,needsCourse,usable} from '../app/src/availability.ts'

test('Không mời học từ lô chưa thể lưu, giữ bài riêng và đích phục hồi',()=>{
  const stored=[{id:'one',rev:4}]
  const incoming=[{id:'one',rev:1},{id:'two',rev:1}]
  assert.equal(availability(false,0,0),'loading')
  assert.equal(availability(true,0,1),'missing')
  assert.equal(availability(true,1,1),'saved-only')
  for(const access of ['missing','loading','read-error','write-error','saved-only'] as const){
    assert.deepEqual(usable(access,[],incoming),[])
    assert.deepEqual(usable(access,stored,incoming),stored)
    for(const path of ['/import','/data','/review/backup'])assert(!needsCourse(access,path,[]))
    for(const path of ['/study/two','/practice/two','/errors/two'])assert(needsCourse(access,path,stored))
    assert(!needsCourse(access,'/study/one',stored))
  }
  assert.deepEqual(usable('ready',stored,incoming),[stored[0],incoming[1]])
})
test('Phiên hỗn hợp chỉ mở khi đủ tất cả nguồn',()=>{
  assert(!hasSources(['one','two'],[{id:'one'}]))
  assert(!hasSources([],[]))
  assert(hasSources(['one','two'],[{id:'two'},{id:'one'}]))
})
