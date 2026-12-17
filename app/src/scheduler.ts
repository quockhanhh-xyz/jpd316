import {DefaultScheduler,Rating} from 'ts-fsrs'

export const model='FSRS-7'
export const library='ts-fsrs@6.0.1'
export const grades=[Rating.Again,Rating.Hard,Rating.Good,Rating.Easy] as const
export type RatingValue=typeof grades[number]
export const ratings={
  1:['Quên','Again','Quên hoặc trả lời sai.'],
  2:['Khó','Hard','Đúng nhưng rất vất vả.'],
  3:['Nhớ','Good','Đúng với nỗ lực bình thường.'],
  4:['Dễ','Easy','Nhớ đúng ngay lập tức.']
}
export function scheduler(retention:number){
  if(!(retention>0&&retention<1))throw Error('Mục tiêu cần lớn hơn 0% và nhỏ hơn 100%.')
  return DefaultScheduler({version:model,desiredRetention:retention,enableShortTerm:true,
    learningSteps:['1m','10m'],relearningSteps:['10m'],enableFuzz:false})
}
export type Engine=Awaited<ReturnType<typeof scheduler>>
export type Memory=ReturnType<Engine['newCard']>
export type Log=ReturnType<Engine['review']>['revlog']
export const fresh=(s:Engine,id:string,t:number)=>s.newCard({cardId:id,now:new Date(t)})
export const predict=(s:Engine,card:Memory,t:number)=>Array.from(s.preview({card,now:new Date(t)}))
export const applyGrade=(s:Engine,card:Memory,grade:RatingValue,t:number)=>s.review({card,grade,now:new Date(t)})

// IndexedDB clones Date natively. Revive only the scheduler's UTC fields in JSON.
export function parseDates(key:string,value:unknown){
  if(['dueAt','lastReviewAt','reviewTime'].includes(key)&&value!==null){
    if(typeof value!=='string'||new Date(value).toISOString()!==value)throw Error('Sai mốc UTC.')
    return new Date(value)
  }
  return value
}
