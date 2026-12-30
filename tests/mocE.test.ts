import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {studyModel,type Book} from '../app/src/pack.ts'
import {loadDeck} from '../app/src/model.ts'
import {parseIndex,type Collection} from '../app/src/included.ts'
import {computeResumePlan,firstPlaceOf} from '../app/src/resumeTarget.ts'
import {resolveHeaderNav} from '../app/src/navState.ts'
import {
  availableKinds,
  classifyBookOrigin,
  formatSearchHitDisplay,
  normalizeQuery,
  searchLibrary,matchUnitWithReason
} from '../app/src/librarySearch.ts'
import {defaultsSrs,type ReviewData} from '../app/src/reviewPlan.ts'
import {library as schedLib,model as schedModel} from '../app/src/scheduler.ts'
import type {Reading} from '../app/src/books.ts'
import type {Run} from '../app/src/drillSession.ts'

const stationRaw=JSON.parse(await readFile(resolve('app/src/demo/station.json'),'utf8'))
const demoDeck=loadDeck(stationRaw)

const indexRaw=JSON.parse(await readFile(resolve('course/index.json'),'utf8'))
const course:Collection=parseIndex(indexRaw)

async function loadCourseModels(){
  const books:Book[]=await Promise.all(course.lessons.map(async l=>{
    const file=String(l.number).padStart(2,'0')+'.json'
    const pack=JSON.parse(await readFile(resolve('course/books',file),'utf8'))
    return {
      id:l.id,
      stamp:`stamp-${l.id}`,
      rev:1,
      at:1700000000000+l.number,
      hash:l.hash,
      pack,
      edits:[],
      personal:[],
      archived:[],
      confirmed:{}
    }
  }))
  return books.map(studyModel)
}

const models=await loadCourseModels()
const allTemplates=new Map(models.flatMap(m=>[...m.cards.entries()]))
const emptyReview:ReviewData={cards:[],events:[],sessions:[],settings:defaultsSrs}

test('E2: computeResumePlan chọn đúng đích theo thứ tự ưu tiên trên mọi trạng thái',()=>{
  const now=Date.parse('2026-12-18T04:00:00Z')
  // 1. Fresh profile with 20 lessons -> Bắt đầu Bài 1
  const fresh=computeResumePlan({
    models,library:course,reading:[],runs:[],reviewData:emptyReview,
    reviewTemplates:allTemplates,reviewLoaded:true,now,demo:demoDeck,hasCourseSignal:true
  })
  assert.equal(fresh.primary.kind,'start-lesson')
  assert.equal(fresh.primary.label,'Bắt đầu Bài 1')
  assert.ok(fresh.primary.to.startsWith('/study/jp-l01/'))
  assert.equal(fresh.primary.isDemo,false)

  // 2. Reading Lesson 20 with exact anchor & journey section
  const l20=models[19]
  const l20Place=l20.places.get(l20.units[0].id)![0]
  const reading20:Reading[]=[{
    id:l20.deck.id,at:now-5000,place:l20Place,seen:[],answered:[],
    journey:{stamp:l20.book.stamp,ids:[l20.units[0].id],index:0,started:now-5000,visited:[],activity:l20Place.activity,source:'s',section:'s:frame-notice',group:'1'}
  }]
  const atL20=computeResumePlan({
    models,library:course,reading:reading20,runs:[],reviewData:emptyReview,
    reviewTemplates:allTemplates,reviewLoaded:true,now,demo:demoDeck,hasCourseSignal:true
  })
  assert.equal(atL20.primary.kind,'reading')
  assert.equal(atL20.primary.label,'Tiếp tục học')
  assert.ok(atL20.primary.to.includes(l20Place.anchor!))

  // 3. Ongoing drill newer than reading -> drill wins
  const q1=models[0].bank.find(q=>q.approved)!
  const drillNewer:Run={
    id:'run-1',rev:1,version:q1.version,updated:now-1000,source:'free',signature:'sig-1',
    filter:{mode:'guide',scope:'all',groups:[],skill:'all',direction:'meaning',count:5},
    questions:[q1],order:[q1.id],cursor:0,stage:'ask',options:{},drafts:{},
    attempts:[],first:{},flags:[],round:1,flipped:[],matches:[],pairLeft:[],pairRight:[],
    from:firstPlaceOf(models[0]),contexts:{}
  }
  const withDrill=computeResumePlan({
    models,library:course,reading:reading20,runs:[drillNewer],reviewData:emptyReview,
    reviewTemplates:allTemplates,reviewLoaded:true,now,demo:demoDeck,hasCourseSignal:true
  })
  assert.equal(withDrill.primary.kind,'drill')
  assert.equal(withDrill.primary.to,'/practice/run/run-1')
  assert.equal(withDrill.primary.label,'Tiếp tục luyện · Câu 1/1')

  // 4. Tie timestamp (drill.updated === reading.at) -> reading wins per strict >, drill stays secondaryOngoing
  const drillTie:Run={...drillNewer,id:'run-tie',updated:reading20[0].at}
  const withTie=computeResumePlan({
    models,library:course,reading:reading20,runs:[drillTie],reviewData:emptyReview,
    reviewTemplates:allTemplates,reviewLoaded:true,now,demo:demoDeck,hasCourseSignal:true
  })
  assert.equal(withTie.primary.kind,'reading')
  assert.equal(withTie.secondaryOngoing?.to,'/practice/run/run-tie')

  // 5. Ongoing review + ongoing drill simultaneously -> review primary, drill secondaryOngoing
  const firstCardId=[...allTemplates.keys()][0]
  const reviewWithSession:ReviewData={
    ...emptyReview,
    sessions:[{id:'srs-1',rev:1,updated:now-3000,current:firstCardId,back:false,skipped:[],ended:false}]
  }
  const both=computeResumePlan({
    models,library:course,reading:reading20,runs:[drillNewer],reviewData:reviewWithSession,
    reviewTemplates:allTemplates,reviewLoaded:true,now,demo:demoDeck,hasCourseSignal:true
  })
  assert.equal(both.primary.kind,'review')
  assert.equal(both.primary.to,'/review/run/srs-1')
  assert.equal(both.primary.label,'Tiếp tục ôn')
  assert.equal(both.secondaryOngoing?.to,'/practice/run/run-1')

  // 6. Ended review & ended drill -> ignored, returns to reading
  const ended=computeResumePlan({
    models,library:course,reading:reading20,
    runs:[{...drillNewer,stage:'done',ended:now}],
    reviewData:{...reviewWithSession,sessions:[{...reviewWithSession.sessions[0],ended:true}]},
    reviewTemplates:allTemplates,reviewLoaded:true,now,demo:demoDeck,hasCourseSignal:true
  })
  assert.equal(ended.primary.kind,'reading')
  assert.equal(ended.secondaryOngoing,undefined)

  // 7. Due card without started session -> dueCount counted separately, does NOT hijack reading
  const dueTpl=allTemplates.get(firstCardId)!
  const dueReview:ReviewData={
    ...emptyReview,
    cards:[{
      id:firstCardId,semantic:dueTpl.semantic,version:dueTpl.version,rev:1,
      paused:false,anchor:'a',library:schedLib,model:schedModel,
      config:{desiredRetention:[0.9,0.9],weights:[]} as never,
      card:{cardId:firstCardId,dueAt:new Date(now-60000),stability:0,difficulty:0,elapsedDays:0,scheduledDays:0,learningSteps:0,reps:0,lapses:0,state:0} as never
    }]
  }
  const unblockedTemplates=new Map([...allTemplates.entries()].map(([k,v])=>[k,k===firstCardId?{...v,blocked:false}:v]))
  const withDue=computeResumePlan({
    models,library:course,reading:reading20,runs:[],reviewData:dueReview,
    reviewTemplates:unblockedTemplates,reviewLoaded:true,now,demo:demoDeck,hasCourseSignal:true
  })
  assert.equal(withDue.dueCount,1)
  assert.equal(withDue.primary.kind,'reading')

  // 8. Loading / Empty course / Explicit demo states
  const loading=computeResumePlan({
    models:[],reading:[],runs:[],reviewData:emptyReview,
    reviewTemplates:new Map(),reviewLoaded:false,now,demo:demoDeck,ready:false,hasCourseSignal:true
  })
  assert.equal(loading.primary.kind,'loading')
  assert.equal(loading.primary.isDemo,false)

  const emptyCourse=computeResumePlan({
    models:[],reading:[],runs:[],reviewData:emptyReview,
    reviewTemplates:new Map(),reviewLoaded:true,now,demo:demoDeck,ready:true,hasCourseSignal:true
  })
  assert.equal(emptyCourse.primary.kind,'empty')
  assert.equal(emptyCourse.primary.isDemo,false)

  const demoMode=computeResumePlan({
    models:[],reading:[],runs:[],reviewData:emptyReview,
    reviewTemplates:new Map(),reviewLoaded:true,now,demo:demoDeck,ready:true,hasCourseSignal:false
  })
  assert.equal(demoMode.primary.kind,'demo')
  assert.equal(demoMode.primary.label,'Vào học thử')
  assert.equal(demoMode.primary.isDemo,true)
})

test('E2: resolveHeaderNav phân biệt chính xác aria-current page vs nhóm đang chọn và giữ phạm vi luyện theo bài',()=>{
  const home=resolveHeaderNav({pathname:'/',deckId:'station-demo',deckTitle:'',modelCount:20,runs:[]})
  assert.equal(home.home.ariaCurrent,'page')
  assert.equal(home.practice.to,'/choose-practice')
  assert.equal(home.contextTrail,undefined)

  const mix=resolveHeaderNav({pathname:'/mix',deckId:'station-demo',deckTitle:'',modelCount:20,runs:[]})
  assert.equal(mix.practice.active,true)
  assert.equal(mix.practice.ariaCurrent,'true')

  const pracL11=resolveHeaderNav({pathname:'/practice/jp-l11',deckId:'jp-l11',deckTitle:'Bài 11 · ライフスタイル',modelCount:20,runs:[]})
  assert.equal(pracL11.practice.to,'/practice/jp-l11')
  assert.equal(pracL11.practice.ariaCurrent,'page')
  assert.equal(pracL11.contextTrail?.title,'Bài 11 · ライフスタイル')
  assert.equal(pracL11.contextTrail?.switchLabel,'Đổi bài')

  const errL11=resolveHeaderNav({pathname:'/errors/jp-l11',deckId:'jp-l11',deckTitle:'Bài 11 · ライフスタイル',modelCount:20,runs:[]})
  assert.equal(errL11.practice.active,true)
  assert.equal(errL11.practice.ariaCurrent,'true')

  const again=resolveHeaderNav({pathname:'/again',deckId:'station-demo',deckTitle:'',modelCount:20,runs:[]})
  assert.equal(again.practice.active,true)
  assert.equal(again.practice.ariaCurrent,'true')

  const study=resolveHeaderNav({pathname:'/study/jp-l11/lesson-11/act-1/l-1/scene',deckId:'jp-l11',deckTitle:'Bài 11 · ライフスタイル',modelCount:20,runs:[]})
  assert.equal(study.activeSection,'library')
  assert.equal(study.practice.to,'/practice/jp-l11')
  assert.equal(study.contextTrail,undefined)

  const revCards=resolveHeaderNav({pathname:'/review/cards',deckId:'station-demo',deckTitle:'',modelCount:20,runs:[]})
  assert.equal(revCards.review.active,true)
  assert.equal(revCards.review.ariaCurrent,'true')
})

test('E4: chuẩn hóa tìm kiếm chặn truy vấn rỗng giả, lý do khớp 米国/べいこく/nước Mỹ/nuoc my, đếm 日 và trùng ID khác deck',()=>{
  // Fake-empty queries
  for(const raw of ['',' ','   ','\u3000','\u3000  \t\n','\u0301']){
    assert.equal(normalizeQuery(raw),'',`Expected empty for ${JSON.stringify(raw)}`)
    const res=searchLibrary(models,course,{query:raw})
    assert.equal(res.active,false)
    assert.equal(res.total,0)
  }

  // Exact compound match reason on 米 (Bài 11)
  for(const q of ['米国','べいこく','nước Mỹ','nuoc my','  nuoc   my  ']){
    const res=searchLibrary(models,course,{query:q})
    assert.equal(res.total,1,`Expected 1 match for ${q}, got ${res.total}`)
    const hit=res.hits[0]
    assert.equal(hit.deckId,'jp-l11')
    assert.equal(hit.unit.ja,'米')
    assert.equal(hit.reason.kind,'compound')
    assert.equal(hit.reason.compound?.text,'米国')
    assert.equal(hit.reason.compound?.read,'べいこく')
    assert.equal(hit.reason.compound?.meaning,'nước Mỹ')

    const full=formatSearchHitDisplay(hit,{vi:true,ruby:true})
    assert.equal(full.primaryJa,'米国')
    assert.equal(full.reading,'べいこく')
    assert.equal(full.meaning,'nước Mỹ')
    assert.ok(full.subline.includes('Từ ghép của 米 · Bài 11'))

    const noVi=formatSearchHitDisplay(hit,{vi:false,ruby:true})
    assert.equal(noVi.meaning,undefined)
    assert.equal(noVi.reading,'べいこく')

    const noRuby=formatSearchHitDisplay(hit,{vi:true,ruby:false})
    assert.equal(noRuby.reading,undefined)
    assert.equal(noRuby.meaning,'nước Mỹ')

    const bothOff=formatSearchHitDisplay(hit,{vi:false,ruby:false})
    assert.equal(bothOff.reading,undefined)
    assert.equal(bothOff.meaning,undefined)
    assert.equal(bothOff.primaryJa,'米国')
  }

  // 52 raw matches; four reviewed pairs share a row.
  const raw=models.flatMap(m=>m.units.filter(x=>matchUnitWithReason(x,'日',m)).map(x=>[m.deck.id,x.ja]))
  assert.equal(raw.length,52)
  assert.deepEqual(raw.filter(([d,t],i)=>raw.findIndex(([a,b])=>d===a&&t===b)!==i).map(x=>x[1]).sort(),['曜日によって変わる','日替わりメニュー','休館日','先日'].sort())
  const hi=searchLibrary(models,course,{query:'日'})
  assert.equal(hi.total,48)
  assert.deepEqual(new Set(hi.hits.map(h=>h.deckId+'/'+h.unit.ja)),new Set(raw.map(r=>r.join('/'))))
  assert.equal(hi.lessonCount,17)
  assert.equal(new Set(hi.hits.map(h=>h.key)).size,48)

  // Dynamic kind filter separated from source group
  const kinds=availableKinds(models)
  assert.ok(kinds.some(k=>k.value==='word'&&k.label==='Từ vựng'))
  assert.ok(kinds.some(k=>k.value==='kanji'&&k.label==='Kanji'))
  const hiKanji=searchLibrary(models,course,{query:'日',kind:'kanji'})
  assert.ok(hiKanji.total>0&&hiKanji.total<48)
  assert.ok(hiKanji.hits.every(h=>h.unit.kind==='kanji'))

  // Duplicate unit IDs across two different decks must BOTH be kept
  const dupBookA=models[0].book
  const dupPackB=structuredClone(dupBookA.pack)
  dupPackB.deckId='custom-dup'
  dupPackB.title='Gói trùng ID'
  const dupBookB:Book={...dupBookA,id:'custom-dup',stamp:'stamp-custom-dup',pack:dupPackB}
  const dupModels=[models[0],studyModel(dupBookB)]
  const targetWord=models[0].units.find(u=>u.kind==='word')!
  const dupSearch=searchLibrary(dupModels,course,{query:targetWord.ja})
  const matchingSameId=dupSearch.hits.filter(h=>h.unit.id===targetWord.id)
  assert.equal(matchingSameId.length,2)
  assert.deepEqual(matchingSameId.map(h=>h.deckId).sort(),['custom-dup','jp-l01'])
})

test('E4: classifyBookOrigin phân biệt chính xác bộ có sẵn, bản đã sửa, bản cũ, gói cá nhân và nhãn trung tính',()=>{
  const l01=models[0].book
  assert.deepEqual(classifyBookOrigin(l01,course,true),{kind:'bundled',label:'Bộ có sẵn'})

  const edited:Book={...l01,edits:[{item:'x',sense:'s',field:'note',base:'',value:'ghi chú',at:1,rev:1,deleted:false}]}
  assert.deepEqual(classifyBookOrigin(edited,course,true),{kind:'bundled-edited',label:'Bộ có sẵn · Đã sửa'})

  const outdated:Book={...l01,hash:'0'.repeat(64),pack:{...l01.pack,datasetVersion:'1.0.0'}}
  assert.deepEqual(classifyBookOrigin(outdated,course,true),{kind:'bundled-outdated',label:'Bộ có sẵn (bản cũ)'})

  const newer:Book={...l01,hash:'f'.repeat(64),pack:{...l01.pack,datasetVersion:'9.0.0'}}
  assert.deepEqual(classifyBookOrigin(newer,course,true),{kind:'custom-newer',label:'Gói cá nhân mới hơn'})

  const personal:Book={...l01,id:'my-custom-deck'}
  assert.deepEqual(classifyBookOrigin(personal,course,true),{kind:'personal',label:'Gói cá nhân'})

  // Without manifest loaded in course mode -> neutral label, never guessing personal
  assert.deepEqual(classifyBookOrigin(personal,undefined,true),{kind:'neutral',label:'Học liệu đã lưu'})
})
