import {snapshot,merge,seal,unseal} from './sync-data.js';
import {loadShared} from '../local-password/shared-store.js';
import {openKey,decodeDocumentKey} from '../local-password/crypto.js';
const button=document.createElement('button'),dialog=document.createElement('dialog');
button.textContent='跨设备同步';
button.style.cssText='margin:10px 0;padding:8px 14px;border:1px solid currentColor;border-radius:12px;color:inherit;background:transparent;cursor:pointer';
document.querySelector('#catalog-title').after(button);
dialog.style.cssText='width:min(340px,80vw);padding:24px;border:0;border-radius:18px;background:#faf4e7;color:#382d23;font:15px/1.7 system-ui';
dialog.innerHTML=`<style>#mochi-cloud::backdrop{background:#160e0970}#mochi-cloud :is(input,button){font:inherit;padding:8px;border:1px solid #80634355;border-radius:9px;margin:5px 0;background:#fffaf1;color:inherit}#mochi-cloud input{width:100%;box-sizing:border-box}#mochi-cloud button{cursor:pointer}#mochi-cloud button[type=submit]{background:#534737;color:white;padding-inline:16px}</style>
<button id="exit" aria-label="关闭" style="float:right">×</button><strong>跨设备同步</strong>
<p style="font-size:13px">仅在个人设备上使用。首次连接将合并本机和云端记录。所有设备请使用同一邮箱。</p>
<form><details><summary>服务配置</summary><input name="project" placeholder="项目编号" required pattern="[a-z0-9]{20}"><input name="publish" placeholder="Supabase 可发布密钥" required pattern="sb_publishable_[A-Za-z0-9_-]+"></details>
<input type="email" name="email" placeholder="邮箱" required><button type="button" id="send">发送验证码</button>
<input name="otp" autocomplete="one-time-code" inputmode="numeric" placeholder="邮箱验证码" required>
<input name="password" type="password" autocomplete="off" placeholder="全设备解锁密码" required>
<button type="submit">解锁并同步</button></form>
<div hidden id="actions"><button id="now">立即同步</button> <button id="stop">断开同步</button></div>
<p role="status"></p><small>连接在本次书房会话内有效。离线时保留本机修改。同步后重新打开页面可查看更新。</small>`;
dialog.id='mochi-cloud';document.body.append(dialog);
const $=s=>dialog.querySelector(s),form=$('form'),fields=form.elements,status=$('p[role]');
const config='mochi-cloud-config-v1';
let session,busy=false;
try{
 const [project,publish,email]=JSON.parse(localStorage.getItem(config)||'[]');
 if(project){fields.project.value=project;fields.publish.value=publish;fields.email.value=email}
 else {fields.project.value='fmnxtjvyoocxtqixaaft';fields.publish.value='sb_publishable_rKorjOA_D0skPcuZp1y3Mw_0lOKrQE1';}
}catch{$('details').open=true}
fields.otp.placeholder='粘贴邮件中的登录链接或验证码';
fields.otp.inputMode='text';
$('#send').textContent='发送登录邮件';
button.onclick=()=>dialog.showModal();
$('#exit').onclick=()=>dialog.close();
dialog.onclose=()=>{fields.password.value='';fields.otp.value=''};
dialog.onkeydown=e=>e.stopPropagation();
function service(){
 if(!fields.project.checkValidity()||!fields.publish.checkValidity()||!fields.email.checkValidity())throw Error('CONFIG');
 return {url:'https://'+fields.project.value+'.supabase.co',api:fields.publish.value,email:fields.email.value.trim()};
}
async function api(s,path,body,method=body?'POST':'GET'){
 const headers={apikey:s.api,'Content-Type':'application/json',Prefer:'return=representation'};
 if(s.token)headers.Authorization='Bearer '+s.token;
 const r=await fetch(s.url+path,{method,headers,body:body&&JSON.stringify(body),signal:AbortSignal.timeout(15000),cache:'no-store',redirect:'error'});
 if(!r.ok)throw Error(String(r.status));
 return r.json();
}
function message(text){status.textContent=text}
$('#send').onclick=async()=>{
 $('#send').disabled=true;
 try{const s=service();await api(s,'/auth/v1/otp',{email:s.email,create_user:true});message('在邮件里长按或右键复制登录链接，粘贴到此处。请勿直接打开链接。')}
 catch{message('发送失败，请检查服务配置、邮箱和发送频率。')}
 finally{$('#send').disabled=false}
};
function baseline(id,value){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('mochi-sync',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('base');
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('base',value?'readwrite':'readonly'),store=tx.objectStore('base');
   const op=value?store.put(value,id):store.get(id);
   tx.oncomplete=()=>{db.close();resolve(op.result)};
   tx.onabort=()=>{db.close();reject(tx.error)};
  };
 });
}
form.onsubmit=async e=>{
 e.preventDefault();if(busy)return;busy=true;
 try{
  const s=service(),password=fields.password.value,otp=fields.otp.value.trim();
  fields.password.value='';message('正在本机解锁…');
  const row=(await loadShared()).records.find(x=>x.id==='radar-course');
  const bytes=decodeDocumentKey(await openKey(row,password,row.id));
  try{
   s.course=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
   const material=await crypto.subtle.importKey('raw',bytes,'HKDF',false,['deriveKey']);
   let verification={type:'email',email:s.email,token:otp};
   if(otp.startsWith('https://')){
    const url=new URL(otp),token_hash=url.searchParams.get('token'),type=url.searchParams.get('type');
    if(url.origin!==s.url||url.pathname!=='/auth/v1/verify'||!token_hash||!['signup','magiclink','email'].includes(type))throw Error('LINK');
    verification={type,token_hash};
   }
   const auth=await api(s,'/auth/v1/verify',verification);
   if(auth.user.email.toLowerCase()!==s.email.toLowerCase())throw Error('EMAIL');
   s.token=auth.access_token;s.refresh=auth.refresh_token;s.exp=auth.expires_at;s.id='mochi/v1/'+s.url+'/'+auth.user.id;
   const enc=new TextEncoder();
   s.key=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode(s.id),info:enc.encode('study-sync')},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }finally{bytes.fill(0)}
  localStorage.setItem(config,JSON.stringify([fields.project.value,s.api,s.email]));
  session=s;fields.otp.value='';form.hidden=true;$('#actions').hidden=false;
 }catch{message('无法连接，请检查全设备密码、邮箱验证码及服务配置。')}
 finally{busy=false}
 if(session)sync();
};
$('#stop').onclick=()=>{session=null;form.hidden=false;$('#actions').hidden=true;button.textContent='跨设备同步';message('已断开，本机记录保留。')};
async function sync(){
 const s=session;if(!s||busy)return;
 busy=true;message('正在同步…');
 try{
  if(s.exp<Date.now()/1000+90){
   const a=await api(s,'/auth/v1/token?grant_type=refresh_token',{refresh_token:s.refresh});
   s.token=a.access_token;s.refresh=a.refresh_token;s.exp=a.expires_at;
  }
  const path='/rest/v1/mochi_vault',saved=await baseline(s.id);
  const base=saved?await unseal(saved,s.key,s.id+'/base'):{};
  for(let attempt=0;attempt<4;attempt++){
   const [row]=await api(s,path+'?select=revision,payload');
   const rev=row?.revision||0,remote=row?await unseal(row.payload,s.key,s.id+'/'+rev):{};
   const local=snapshot(),out=await merge(base,local,remote,s.course);
   const changes=(a,b)=>[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>a[k]!==b[k]);
   const diff=changes(local,out);
   if(session!==s)return;
   if(changes(remote,out).length){
    const payload=await seal(out,s.key,s.id+'/'+(rev+1));
    if(session!==s)return;
    try{
     const rows=await api(s,path+(rev?'?revision=eq.'+rev:''),{revision:rev+1,payload},rev?'PATCH':'POST');
     if(!rows.length)continue;
    }catch(err){if(err.message==='409')continue;throw err}
   }
   if(session!==s)return;
   if(changes(local,snapshot()).length)continue;
   for(const k of diff){
    if(out[k]===undefined)localStorage.removeItem(k);else localStorage.setItem(k,out[k]);
    window.dispatchEvent(new StorageEvent('storage',{key:k,newValue:out[k]??null,oldValue:local[k]??null,storageArea:localStorage}));
   }
   if(diff.length||changes(base,out).length)await baseline(s.id,await seal(out,s.key,s.id+'/base'));
   s.changed ||= diff.length>0;
   message('已同步 · '+new Date().toLocaleTimeString()+(s.changed?'。重新打开页面可查看更新。':''));
   button.textContent=s.changed?'已同步 · 有更新':'已同步';return;
  }
  throw Error('BUSY');
 }catch(err){
  if(session===s){button.textContent='同步待重试';message(err.message==='401'?'请断开后重新验证邮箱。':'同步未完成，请检查网络和数据库配置。稍后自动重试。')}
 }finally{busy=false}
}
$('#now').onclick=sync;
window.addEventListener('online',sync);
window.addEventListener('visibilitychange',sync);
let timer;
window.addEventListener('storage',e=>{if(e.isTrusted){clearTimeout(timer);timer=setTimeout(sync,1800)}});
setInterval(()=>{if(!document.hidden)sync()},30000);
