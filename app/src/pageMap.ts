import {z} from 'zod'
export const pageMap=z.strictObject({
  status:z.enum(['complete','partial','index','absent','editorial']),
  pages:z.array(z.tuple([z.number().int().positive(),z.enum(['left','right','whole']),z.union([z.number().int().positive(),z.string().regex(/^[ivxl]+$/)])])).max(4000)
})
export function pageKeys(map:z.infer<typeof pageMap>|undefined,max:number,single?:boolean){
  if(!map)return
  const allowed=new Set<string>(),numbers=new Set<number|string>()
  let last=-1,prev=0
  for(const [pdf,side,n] of map.pages){
    const pos=2*pdf+Number(side==='right')
    const whole=side==='whole'
    single??=whole
    if(pdf>max||last>=pos||whole!==single||numbers.has(n)||typeof n==='number'&&(map.status==='index'||n<=prev||!whole&&n%2!==pos%2))
      throw Error('Sai thứ tự, số in hoặc nửa trang nguồn.')
    last=pos
    if(typeof n==='number')prev=n
    numbers.add(n)
    allowed.add([pdf,side,n].join('/'))
  }
  if((map.status==='absent'||map.status==='editorial')!==!allowed.size)throw Error('Kiểm tra trạng thái nguồn.')
  return allowed
}
