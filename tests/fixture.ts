const row={id:'tree',type:'vocabulary',list:'extra',lesson:1,group:1,order:1,ja:'木',vi:'cây',senseId:'tree-a',
  locations:[{source:'memo',pdf:3,side:'left',printed:2,zone:'a'}],origin:'demo',glossOrigin:'demo',transcription:'visual',
  reviewEligible:false,note:'',related:['tree-b']}
export const fixture=()=>structuredClone({schemaVersion:1,datasetVersion:'sample',lesson:1,private:true,
  sources:{memo:{file:'demo',title:'Ghi chú',pdfPages:5,layout:'spread',edition:'demo',sha256:'a'.repeat(64),blank:[5]}},
  lists:{extra:{name:'Từ',expected:null}},items:[row,{...row,id:'tree-b',order:2,related:[],locations:[{...row.locations[0],zone:'b'}]}]})
