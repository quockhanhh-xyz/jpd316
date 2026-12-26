import {compress} from './history.ts'
import type {Place} from './model.ts'

export type Options = {dark:boolean, ruby:boolean, vi:boolean,auto:boolean,hanViet:boolean,hanVietInList:boolean}
export const defaults:Options={dark:false,ruby:true,vi:true,auto:true,hanViet:true,hanVietInList:false}
export function loadOptions():Options{
  const saved=JSON.parse(localStorage.getItem('jpd316:display')??'{}')
  return displayOptions(saved)
}
export function displayOptions(saved?:Partial<Options>|null):Options{
  return {dark:saved?.dark===true,ruby:saved?.ruby!==false,vi:saved?.vi!==false,auto:saved?.auto!==false,
    hanViet:saved?.hanViet!==false,hanVietInList:saved?.hanVietInList===true}
}
export function storeOptions(o:Options){localStorage.setItem('jpd316:display',JSON.stringify(o))}
export const oldStores=['sessions','runs','attempts','mistakes','stars']
export const reviewStores=['cardStates','reviewEvents','reviewSessions','reviewSettings']
export const bookStores=['books','heads','reading']
let connection:Promise<IDBDatabase>|undefined
export function openStudy(){
  return connection??=new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open('jpd316-study',6)
    req.onupgradeneeded=e=>{
      const db=req.result
      if(e.oldVersion<6){db.createObjectStore('studySets',{keyPath:'id'});db.createObjectStore('flips',{keyPath:'id'})}
      if(e.oldVersion<1)db.createObjectStore('sessions',{keyPath:'deck'})
      if(e.oldVersion<2){
        db.createObjectStore('runs',{keyPath:'id'})
        db.createObjectStore('attempts',{keyPath:'id'})
        db.createObjectStore('mistakes',{keyPath:'key'})
        db.createObjectStore('stars',{keyPath:'key'})
      }
      if(e.oldVersion<3){
        const cards=db.createObjectStore('cardStates',{keyPath:'id'})
        cards.createIndex('due','card.dueAt')
        cards.createIndex('phase','card.state')
        const events=db.createObjectStore('reviewEvents',{keyPath:'id'})
        events.createIndex('day','day')
        events.createIndex('card','cardId')
        events.createIndex('undo','target',{unique:true})
        db.createObjectStore('reviewSessions',{keyPath:'id'})
        db.createObjectStore('reviewSettings',{keyPath:'id'})
      }
      if(e.oldVersion===4){
        const tx=req.transaction!,s=tx.objectStore('books'),r=s.getAll()
        r.onsuccess=()=>{
          try{for(const change of compress(r.result))s.put(change)}
          catch{tx.abort()}
        }
      }
      if(e.oldVersion<4){
        db.createObjectStore('books',{keyPath:'stamp'}).createIndex('deck','id')
        db.createObjectStore('heads',{keyPath:'id'})
        db.createObjectStore('reading',{keyPath:'id'})
      }
    }
    req.onerror=()=>reject(Error('Không mở được kho phiên.'))
    req.onblocked=()=>window.dispatchEvent(new Event('studyblocked'))
    req.onsuccess=()=>{
      const db=req.result
      window.dispatchEvent(new Event('studyready'))
      db.onclose=()=>{connection=undefined}
      db.onversionchange=()=>{db.close();connection=undefined}
      resolve(db)
    }
  }).catch(e=>{connection=undefined;throw e})
}
export async function loadPlace(deck:string):Promise<Place|undefined>{
  const db=await openStudy()
  return new Promise((resolve,reject)=>{
    const r=db.transaction('sessions').objectStore('sessions').get(deck)
    r.onsuccess=()=>resolve(r.result)
    r.onerror=()=>reject(r.error)
  })
}
export async function savePlace(place:Place){
  const db=await openStudy()
  return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('sessions','readwrite')
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(tx.error)
    tx.objectStore('sessions').put(place)
  })
}
