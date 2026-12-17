export function example(v=1,deckId='garden'){
  const words=[['花','はな','hoa'],['枝','えだ','cành'],['庭','にわ','vườn'],['種','たね','hạt giống'],['葉','は','lá']]
  const target={checked:true,schedule:true,reason:'',semantic:'basic',reverse:false,distractors:[]}
  const items=words.map(([ja,kana,vi],i)=>({
    id:'plant-'+i,kind:'word',ja,kana,vi,sense:'meaning-'+i,order:i,group:1,activity:'outside',
    detail:i?'Danh từ.':v===1?'Bông của cây.':'Bộ phận có cánh hoa.',pos:'Danh từ',usage:'',examples:[],links:[],forms:[],contrast:'',wrong:'',right:'',why:'',try:'',
    han:'',radical:'',strokes:0,on:'',kun:'',compounds:[],reason:'',
    refs:[{id:'ref-'+i,label:'Vườn',form:ja,order:i,group:1,source:'self',places:[]}],
    targets:[{...target,id:'read-'+i,skill:'reading',task:'Gõ cách đọc.',prompt:ja,answers:[kana],why:vi},
      {...target,id:'mean-'+i,skill:'meaning',task:'Chọn nghĩa.',prompt:ja,answers:[vi],why:vi,distractors:[{text:'đá',why:'Đá là 石.'}]}]
  }))
  return {format:'jpd316-study-pack',schemaVersion:1,datasetVersion:v+'.0.0',privacy:'private',language:'ja-vi',deckId,lesson:'garden-class',title:'Vườn nhỏ · '+deckId,author:'Tự viết',
    sources:[{id:'self',title:'Sân nhà',pages:0,edition:'Tự viết'}],index:[],items,activities:[{id:'outside',title:'Thăm vườn',role:'Khách',goal:'Gọi tên cây',task:'Có gì đang nở?',hint:'Nhìn màu sắc.',answer:'Hoa đỏ.',produce:'Tả vườn.',model:'きれいですね。',audio:'Tự đọc.',
      lines:[{id:'scene-a',ja:'赤い花です。',vi:'Đây là hoa đỏ.',parts:[{text:'赤い'},{text:'花',kana:'はな',anchor:'red',item:'plant-0'},{text:'です。'}]}],
      questions:[{...target,id:'color',skill:'story',task:'Hoa màu gì?',prompt:'色',answers:['đỏ'],why:'赤い',schedule:false,distractors:[{text:'trắng',why:'白い là trắng.'}]}]}]}
}
