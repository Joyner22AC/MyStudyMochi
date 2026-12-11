import {validateEnvelope} from './crypto.js?v=shared-password-20261211';

export function validateBundle(bundle,{allowEmpty=false}={}){
  if(!bundle||typeof bundle!=='object'||Array.isArray(bundle)||Object.keys(bundle).sort().join(',')!=='kind,records,v'||
     bundle.v!==1||bundle.kind!=='mystudy-shared-keys'||!Array.isArray(bundle.records)||bundle.records.length>4||(!allowEmpty&&!bundle.records.length))throw Error('BUNDLE_FORMAT');
  const seen=new Set();
  for(const record of bundle.records){validateEnvelope(record,record?.id);if(seen.has(record.id))throw Error('BUNDLE_FORMAT');seen.add(record.id);}
  if(JSON.stringify(bundle).length>16384)throw Error('BUNDLE_FORMAT');
  return bundle;
}
export async function loadShared(){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
  try{
    const url=new URL('site-keys.json',import.meta.url);url.searchParams.set('t',String(Date.now()));
    const response=await fetch(url,{cache:'no-store',credentials:'omit',signal:controller.signal});
    if(!response.ok)throw Error('SHARED_UNAVAILABLE');
    const text=await response.text();if(text.length>16384)throw Error('BUNDLE_FORMAT');
    return validateBundle(JSON.parse(text),{allowEmpty:true});
  }finally{clearTimeout(timer);}
}
export const localPrefix=`mystudy:local-key:v1:${new URL('./',import.meta.url).pathname}:`;
export function localEnvelope(id){
  try{const text=localStorage.getItem(localPrefix+id);return text&&text.length<=4096?validateEnvelope(JSON.parse(text),id):null;}catch{return null;}
}
