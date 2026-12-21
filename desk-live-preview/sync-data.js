import {decodeStore,encodeStore} from '../note-annotations/core.js?v=annotations-photos1';
const enc=new TextEncoder(),dec=new TextDecoder();
export const allowed=k=>/^(study-notes-(theme|toc-collapsed)|study-bookshelf:justice-heart:(position|bookmarks|highlights|readingPrefs|flow)|mystudy:(desk:(journal|recent):v1|annotation-pens:v1|annotations:v1:.+|reading:v1:(note|last):.+))$/.test(k);
export function snapshot(){
 return Object.fromEntries(Object.keys(localStorage).filter(allowed).sort().map(k=>[k,localStorage.getItem(k)]));
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function combine(base,left,right){
 if(same(left,right)||same(right,base))return left;
 if(same(left,base))return right;
 if(left===undefined||right===undefined)return left??right;
 if(Array.isArray(left)&&Array.isArray(right)){
  const index=list=>new Map((list||[]).map(v=>[v.id??v.cfi??(v.day?v.day+':'+v.target:v.kind+':'+v.index),v]));
  const a=index(base),b=index(left),c=index(right);
  return [...new Set([...b.keys(),...c.keys()])].map(k=>combine(a.get(k),b.get(k),c.get(k))).filter(Boolean);
 }
 const newer=(left.updated||0)>(right.updated||0)?left:right;
 if(left.comments&&right.comments)return {...newer,comments:combine(base?.comments,left.comments,right.comments)};
 if(left.records&&right.records)return {...right,records:combine(base?.records,left.records,right.records)};
 if(left.entries&&right.entries&&Array.isArray(left.entries))return {...right,entries:combine(base?.entries,left.entries,right.entries).sort((a,b)=>b.updated-a.updated).slice(0,6)};
 if(left.notes&&right.notes&&left.visits&&right.visits){
  const out={version:1};
  for(const k of ['deleted','notes','visits'])out[k]=combine(base?.[k],left[k],right[k]).sort((a,b)=>b.updated-a.updated);
  out.notes=out.notes.filter(n=>!out.deleted.some(d=>d.id===n.id&&d.updated>=n.updated));
  return out;
 }
 return newer;
}
export async function merge(base,local,remote,key){
 const result=Object.create(null);
 for(const k of new Set([...Object.keys(local),...Object.keys(remote)])){
  if(!allowed(k))throw Error('FORMAT');
  const [a,b,c]=[base[k],local[k],remote[k]];
  let value;
  if(b===c||c===a)value=b;
  else if(b===a)value=c;
  else if(!b||!c)value=b??c;
  else if(k.includes('annotations:v1:')){
   const docs=[a,b,c].map(x=>x&&JSON.parse(x)),id=docs[1].documentId,priv=docs[1].private;
   const lists=await Promise.all(docs.map(d=>d?decodeStore(d,id,key,priv):[]));
   const records=combine(...lists);
   value=same(records,lists[2])?c:JSON.stringify(await encodeStore(records,id,key,priv));
  }else if(/:desk:|:(bookmarks|highlights)$|:note:/.test(k)){
   value=JSON.stringify(combine(...[a,b,c].map(x=>x?JSON.parse(x):undefined)));
  }else value=c;
  if(value!==undefined)result[k]=value;
 }
 return result;
}
export async function seal(data,key,aad){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const bytes=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(aad)},key,enc.encode(JSON.stringify(data))));
 let s=String.fromCharCode(...iv);
 for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(s);
}
export async function unseal(data,key,aad){
 const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
 const result=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:enc.encode(aad)},key,bytes.slice(12))));
 if(!result||Array.isArray(result)||typeof result!=='object'||Object.entries(result).some(([k,v])=>!allowed(k)||typeof v!=='string'))throw Error('FORMAT');
 return result;
}
