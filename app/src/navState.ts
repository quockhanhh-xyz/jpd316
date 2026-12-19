import type {Run} from './drillSession.ts'

export type NavSection='home'|'library'|'practice'|'review'|'settings'|'none'

export type NavLinkState={
  to:string
  ariaCurrent?:'page'|'true'
  active:boolean
}

export type HeaderNavState={
  home:NavLinkState
  library:NavLinkState
  practice:NavLinkState
  review:NavLinkState
  settings:NavLinkState
  activeSection:NavSection
  isFocusMode:boolean
  contextTrail?:{
    sectionLabel:string
    title:string
    switchTo:string
    switchLabel:string
  }
}

export function resolveHeaderNav(input:{
  pathname:string
  deckId:string
  deckTitle:string
  modelCount:number
  runs:Run[]
}):HeaderNavState{
  const {pathname,deckId,deckTitle,modelCount,runs}=input
  const parts=pathname.split('/')
  const section=parts[1]??''
  const slug=parts[2]??''
  const tail=parts[parts.length-1]??''

  const activeRun=section==='results'||(section==='practice'&&slug==='run')
    ?runs.find(r=>r.id===tail)
    :undefined
  const mixed=activeRun?.editions

  // Preserve lesson-scoped practice destination when in a lesson; never collapse lesson practice to course-wide.
  const isRealDeck=deckId!=='station-demo'
  const practiceTo=mixed
    ?'/mix'
    :section==='practice'&&slug&&slug!=='run'
      ?'/practice/'+slug
      :isRealDeck
        ?'/practice/'+deckId
        :modelCount>0
          ?'/choose-practice'
          :'/practice'

  let activeSection:NavSection='none'
  if(pathname==='/'||pathname==='')activeSection='home'
  else if(section==='library'||section==='import'||section==='reader')activeSection='library'
  else if(section==='choose-practice'||section==='mix'||section==='practice'||section==='results'||section==='errors'||section==='again'||section==='sessions')activeSection='practice'
  else if(section==='review')activeSection='review'
  else if(section==='settings'||section==='data'||section.startsWith('backup-'))activeSection='settings'
  else if(section==='study'||section==='learn')activeSection='library'

  const exact=(target:string)=>pathname===target
  const linkState=(sec:NavSection,to:string):NavLinkState=>{
    if(activeSection!==sec)return {to,active:false}
    return {to,active:true,ariaCurrent:exact(to)?'page':'true'}
  }

  const isFocusMode=(section==='practice'&&slug==='run')||(section==='review'&&slug==='run')

  // Single lesson context bar when outside /study and /reader (which own their own single lesson header).
  let contextTrail:HeaderNavState['contextTrail']
  if(isRealDeck&&['practice','errors','results'].includes(section)){
    const sectionLabel=section==='errors'?'Sổ lỗi':section==='results'?'Kết quả':slug==='run'?'Đang luyện':'Luyện tập'
    contextTrail={
      sectionLabel,
      title:mixed?`Luyện nhiều bài · ${Object.keys(mixed).length} bài`:deckTitle,
      switchTo:mixed?'/mix':'/choose-practice',
      switchLabel:'Đổi bài'
    }
  }

  return {
    home:linkState('home','/'),
    library:linkState('library','/library'),
    practice:linkState('practice',practiceTo),
    review:linkState('review','/review'),
    settings:linkState('settings','/settings'),
    activeSection,
    isFocusMode,
    contextTrail
  }
}
