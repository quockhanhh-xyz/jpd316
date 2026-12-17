import { z } from 'zod'

const value = z.string().trim().min(1)
const id = value.regex(/^[a-z][a-z0-9-]*$/)
const ruby = z.object({text:value,kana:value.optional()})
const part = ruby.extend({segments:z.array(ruby).optional(), item:id.optional(),
  occurrence:id.optional(), offset:z.number().int().nonnegative().optional()})
const line = z.object({id, ja:value, vi:value, parts:z.array(part).min(1)})
const base = z.object({id, ja:value, vi:value, kana:value, source:id, senseId:id,status:z.literal('demo')})
const item = z.discriminatedUnion('kind',[
  base.extend({kind:z.literal('word'),pos:value,collocation:z.object({ja:value,vi:value}),kanji:z.array(id),examples:z.array(line).min(2)}),
  base.extend({kind:z.literal('grammar'),form:value,change:value,nuance:value,examples:z.array(line).min(3),
    wrong:value,right:value,why:value}),
  base.extend({kind:z.literal('kanji'),han:value,on:value,kun:value,radical:value,strokes:z.number().int().positive(),
    structure:value,compounds:z.array(z.object({text:value,read:value,meaning:value})).min(2),references:z.array(id).min(1)})
])
const deckSchema=z.object({
  schemaVersion:z.literal(1), datasetVersion:value, id, status:z.literal('demo'), source:id,
  sources:z.array(z.object({id,label:value,url:z.string().url().startsWith('https://').optional()})),
  lesson:z.object({id,title:value,role:value,goal:value,
    activity:z.object({id,title:value,dialogue:z.array(line.extend({speaker:value})).min(4).max(6)}),
    practice:z.object({id,title:value,ask:value,hint:value,sample:line,explain:value})}),
  items:z.array(item).min(1)
})

export type Deck=z.infer<typeof deckSchema>
export type Part=z.infer<typeof part>
export type Line=z.infer<typeof line>
export type Item=z.infer<typeof item>
export const tabs=['scene','word','grammar','kanji'] as const
export type Tab=typeof tabs[number]
export const steps=['read','say','hint','sample'] as const
export type Step=typeof steps[number]
export type Place={deck:string,lesson:string,activity:string,sentence:string,tab:Tab,step:Step,
  item?:string,anchor?:string,offset:number,scroll:number,panelScroll:number}
export const fold=(s:string)=>s.toLowerCase().normalize('NFKC').normalize('NFD')
  .replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).trim()
export function matches(x:Item, query:string) {
  const keys=[x.ja,x.vi,x.kana,...(x.kind==='kanji'?[x.han,x.on,x.kun,...x.compounds.flatMap(c=>[c.text,c.read,c.meaning])]:[])]
  return keys.some(k=>fold(k).includes(fold(query)))
}

export function loadDeck(raw:unknown): Deck {
  const d=deckSchema.parse(raw)
  const all=new Set<string>()
  const register=(key:string)=>{
    if(all.has(key)) throw Error('ID trùng')
    all.add(key)
  }
  const {lesson:l}=d
  const sources=new Map(d.sources.map(s=>[s.id,s]))
  const index=new Map(d.items.map(x=>[x.id,x]))
  const used=new Set<string>()
  ;[d.id,l.id,l.activity.id,l.practice.id,...sources.keys()].forEach(register)
  if(sources.size!==d.sources.length || !sources.has(d.source)) throw Error('Nguồn không hợp lệ')
  function verify(sentence:Line,context=false){
    register(sentence.id)
    let joined=''
    for(const p of sentence.parts){
      if(p.segments && (p.kana || p.segments.map(s=>s.text).join('')!==p.text)) throw Error('Ruby sai')
      if(p.item || p.occurrence || p.offset!==undefined){
        if(!p.item || !p.occurrence || p.offset!==joined.length || !context) throw Error('Sai vị trí')
        register(p.occurrence)
        const term=index.get(p.item)
        if(!term || term.ja.replace(/^〜/,'')!==p.text) throw Error('Tham chiếu sai')
        used.add(p.item)
      }
      joined+=p.text
    }
    if(joined!==sentence.ja) throw Error('Không khớp câu gốc')
  }
  l.activity.dialogue.forEach(s=>verify(s,true))
  verify(l.practice.sample)
  for(const x of d.items){
    register(x.id);register(x.senseId)
    if(!sources.has(x.source)) throw Error('Thiếu nguồn')
    if(x.kind==='kanji'){
      if(x.references.some(r=>!sources.get(r)?.url) || x.compounds.some(c=>!c.text.includes(x.ja))) throw Error('Nguồn chữ hoặc từ ghép sai')
    }else{
      x.examples.forEach(s=>verify(s))
      if(x.kind==='word') for(const k of x.kanji){
        const related=index.get(k)
        if(related?.kind!=='kanji'||!x.ja.includes(related.ja)) throw Error('Liên kết chữ sai')
        if(used.has(x.id)) used.add(k)
      }
    }
  }
  if(d.items.some(x=>!used.has(x.id))) throw Error('Thiếu đường về ngữ cảnh')
  return d
}

export function initial(d:Deck):Place {
  const l=d.lesson
  return {deck:d.id,lesson:l.id,activity:l.activity.id,sentence:l.activity.dialogue[0].id,
    tab:'scene',step:'read',offset:0,scroll:0,panelScroll:0}
}

export function restore(d:Deck,raw:Partial<Place>){
  const p=initial(d)
  const defaults={place:p,changed:true}
  if(raw.deck!==p.deck || raw.lesson!==p.lesson) return defaults
  const sentence=d.lesson.activity.dialogue.find(s=>s.id===raw.sentence)
  if(!sentence) return defaults
  p.sentence=sentence.id
  const anchor=sentence.parts.find(t=>t.occurrence && t.occurrence===raw.anchor)
  p.anchor=anchor?.occurrence
  p.offset=anchor?.offset??0
  if(raw.tab && tabs.includes(raw.tab)) p.tab=raw.tab
  if(raw.step && steps.includes(raw.step)) p.step=raw.step
  p.activity=p.step==='read'?d.lesson.activity.id:d.lesson.practice.id
  if(d.items.some(x=>x.id===raw.item)) p.item=raw.item
  if(!p.item && raw.item) p.tab='scene'
  if(p.tab!=='scene' || p.item) {p.step='read';p.activity=d.lesson.activity.id}
  if(Number.isFinite(raw.scroll))p.scroll=Math.max(0,raw.scroll!)
  if(Number.isFinite(raw.panelScroll))p.panelScroll=Math.max(0,raw.panelScroll!)
  return {place:p,changed:p.sentence!==raw.sentence||p.tab!==raw.tab||p.item!==raw.item||
    p.anchor!==raw.anchor||p.step!==raw.step||p.activity!==raw.activity}
}

export function url(p:Place){
  if(p.deck!=='station-demo')return ['/study',p.deck,p.lesson,p.activity,p.sentence,p.tab,p.anchor||'-',p.item||'-'].join('/')
  return ['/learn',p.lesson,p.activity,p.sentence,p.tab,p.step,p.anchor||'-',p.item||'-'].join('/')
}
export function parseLink(d:Deck,path:string){
  const [lesson,activity,sentence,tab,step,anchor,item,...rest]=path.replace(/^\/learn\/?/,'').split('/')
  const result=restore(d,{deck:d.id,lesson,activity,sentence,tab:tab as Tab,step:step as Step,
    anchor:anchor==='-'?undefined:anchor,item:item==='-'?undefined:item})
  if(rest.length || path!==url(result.place)) result.changed=true
  return result
}
