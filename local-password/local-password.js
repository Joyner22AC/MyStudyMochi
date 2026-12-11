import {sealKey,openKey,validateEnvelope,decodeDocumentKey} from './crypto.js?v=shared-password-20261211';
import {loadShared,localEnvelope,localPrefix} from './shared-store.js?v=shared-password-20261211';

const base=new URL('./',import.meta.url);
const prefix=localPrefix;
const controls=[];
const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('local-password.css?v=shared-password-20261211',base);document.head.append(css);
let active=null,busy=false,generation=0,pendingCheck=null;
const dialog=document.createElement('dialog');dialog.className='local-password-dialog';dialog.setAttribute('aria-labelledby','local-password-heading');
dialog.innerHTML=`<button type="button" data-close aria-label="关闭">×</button><h2 id="local-password-heading"></h2><p data-description></p>
<form><div data-original><label>原来的解锁密钥<input type="password" data-key autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="第一次设置时粘贴原密钥"></label><button type="button" data-original-file-button>选择原密钥文件</button><input type="file" data-original-file accept=".txt,text/plain" hidden></div>
<label data-password-label>本机密码<input type="password" data-password autocomplete="off" autocapitalize="off" spellcheck="false"></label>
<div data-confirm-wrap><label>再输入一次密码<input type="password" data-confirm autocomplete="off" autocapitalize="off" spellcheck="false"></label></div>
<p data-guidance></p><button type="submit" data-submit></button><p role="status" aria-live="polite"></p></form>
<div data-secondary><button type="button" data-reset>用原密钥重新设置</button><button type="button" data-import>导入加密备份</button><button type="button" data-unlock-mode hidden>返回密码解锁</button></div>
<div data-shared-tools><a data-shared-settings target="_blank" rel="noopener">设置全设备密码</a><button type="button" data-local-mode hidden>使用本机备用密码</button><button type="button" data-shared-mode hidden>使用全设备密码</button></div>
<details data-management><summary>管理本机密码</summary><div data-secondary><button type="button" data-change>更改密码</button><button type="button" data-export>导出加密备份</button><button type="button" data-remove>移除此设备的密码</button></div></details>
<details data-backup-copy hidden><summary>复制加密备份内容</summary><p>只包含密文。可全选复制并另存为 .json 文件，再在另一设备导入。</p><textarea data-backup-text readonly rows="5" aria-label="加密密钥备份内容"></textarea></details>
<input type="file" data-import-file accept=".json,application/json" hidden>`;
document.body.append(dialog);
const $=selector=>dialog.querySelector(selector),status=$('[role=status]');
const rawInput=$('[data-key]'),password=$('[data-password]'),confirm=$('[data-confirm]');
let mode='unlock',record=null,imported=false,source='local',sharedRecords=new Map(),sharedPromise=null,sharedError=false;
$('[data-shared-settings]').href=new URL('setup.html',base);

function stored(id){return localEnvelope(id);}
function refreshButtons(){controls.forEach(c=>c.button.textContent=sharedRecords.has(c.id)?'用密码解锁':stored(c.id)?'用本机密码解锁':'设置本机密码');}
function refreshShared(){
  if(!sharedPromise)sharedPromise=loadShared().then(bundle=>{sharedRecords=new Map(bundle.records.map(record=>[record.id,record]));sharedError=false;}).catch(()=>{sharedRecords=new Map();sharedError=true;}).finally(()=>{sharedPromise=null;refreshButtons();});
  return sharedPromise;
}
function save(value,id){
  try{localStorage.setItem(prefix+id,JSON.stringify(value));if(!localStorage.getItem(prefix+id))throw Error();}
  catch{throw Error('STORAGE');}
  refreshButtons();
}
function message(text,error=false){status.textContent=text;status.dataset.error=String(error);}
function clearFields(){rawInput.value='';password.value='';confirm.value='';$('[data-original-file]').value='';$('[data-import-file]').value='';$('[data-backup-text]').value='';$('[data-backup-copy]').hidden=true;}
function setMode(next){
  mode=next;clearFields();message('');$('[data-management]').open=false;
  const setup=mode==='setup',change=mode==='change',shared=source==='shared';
  $('#local-password-heading').textContent=shared?'全设备密码':setup?'设置本机密码':change?'更改本机密码':'用密码解锁';
  $('[data-description]').textContent=active.label+' · '+(shared?'输入已发布的全设备密码，无需在此设备导入密钥。':setup?'首次设置需要原来的解锁密钥。':'仅在当前浏览器或 App 中处理。');
  $('[data-original]').hidden=!setup;$('[data-confirm-wrap]').hidden=!setup&&!change;
  $('[data-password-label]').firstChild.textContent=shared?'全设备密码':change?'当前密码':setup?'设置密码（至少 12 个字符）':'本机密码';
  // Changing a password needs an independent new-password pair.
  $('[data-new-wrap]').hidden=!change;
  $('[data-confirm-wrap] label').firstChild.textContent=change?'再次输入新密码':'再输入一次密码';
  $('[data-submit]').textContent=setup?'保存并解锁':change?'保存新密码':imported?'导入并解锁':'解锁';
  $('[data-guidance]').textContent=shared?'密码区分大小写与空格。更改全设备密码需要重新生成并发布加密包。':setup?'只保存本机备用的加密密钥，不会修改全设备密码。请保留原密钥。':change?'新密码至少 12 个字符。旧的备份仍使用旧密码，改好后请重新导出。':'密码区分大小写和空格。忘记密码时，可用原密钥重新设置。';
  $('[data-reset]').hidden=setup;$('[data-unlock-mode]').hidden=!record||mode==='unlock';
  $('[data-management]').hidden=shared||!record||imported||mode!=='unlock';
  $('[data-import]').hidden=shared;
  $('[data-reset]').textContent=shared?'用原密钥设置本机备用密码':'用原密钥重新设置';
  $('[data-local-mode]').hidden=!shared||!stored(active.id);
  $('[data-shared-mode]').hidden=shared||!sharedRecords.has(active.id);
  (setup?rawInput:password).focus({preventScroll:true});
}
const newWrap=document.createElement('div');newWrap.dataset.newWrap='';newWrap.hidden=true;
newWrap.innerHTML='<label>新密码（至少 12 个字符）<input type="password" data-new-password autocomplete="off" autocapitalize="off" spellcheck="false"></label>';
$('[data-confirm-wrap]').before(newWrap);
const newPassword=$('[data-new-password]');
async function open(control){
  if(!crypto?.subtle){control.button.textContent='当前环境不支持本机密码，请使用原密钥';return;}
  active=control;record=null;imported=false;source='local';const token=++generation;newPassword.value='';clearFields();mode='loading';
  $('form').hidden=true;$('[data-secondary]').hidden=true;$('[data-management]').hidden=true;$('[data-shared-tools]').hidden=true;
  $('#local-password-heading').textContent='正在读取解锁设置…';$('[data-description]').textContent=control.label;message('');dialog.showModal();$('[data-close]').focus();
  await refreshShared();if(token!==generation||!active)return;
  record=sharedRecords.get(control.id)||stored(control.id);source=sharedRecords.has(control.id)?'shared':'local';
  $('form').hidden=false;$('[data-secondary]').hidden=false;$('[data-shared-tools]').hidden=false;setMode(record?'unlock':'setup');
  if(sharedError)message('暂时无法读取全设备设置。可关闭后重试，或使用原密钥、本机备用密码。',true);
}
function close(){generation++;pendingCheck?.abort();clearFields();newPassword.value='';record=null;imported=false;active=null;dialog.close();}
function useKey(control,key){
  control.input.value=key;
  if(control.form)control.form.requestSubmit();else control.submit.click();
  // Existing unlock handlers read synchronously; do not leave raw keys in inputs.
  queueMicrotask(()=>{control.input.value='';});
}
async function verify(control,encoded){
  const raw=decodeDocumentKey(encoded);let sealed,plain;
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),20000);
  pendingCheck=abort;
  try{
    const response=await fetch(control.url,{cache:'no-store',credentials:'same-origin',signal:abort.signal});
    if(!response.ok)throw Error('RESOURCE');
    sealed=new Uint8Array(await response.arrayBuffer());
    if(sealed.length<36||new TextDecoder().decode(sealed.subarray(0,8))!==control.magic)throw Error('RESOURCE');
    const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
    plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:sealed.subarray(8,20),tagLength:128,...(control.aad?{additionalData:new TextEncoder().encode(control.aad)}:{})},key,sealed.subarray(20)));
    if(control.magic==='MYBOOK01'&&(plain[0]!==0x50||plain[1]!==0x4b))throw Error('RESOURCE');
  }finally{clearTimeout(timer);if(pendingCheck===abort)pendingCheck=null;raw.fill(0);sealed?.fill(0);plain?.fill(0);}
}
function errorText(error){
  if(error.message==='STORAGE')return '此浏览器不允许保存本机数据。请允许网站存储，或继续使用原密钥。';
  if(error.message==='PASSWORD_LENGTH')return '密码需要 12～256 个字符，建议使用较长、独有的口令。';
  if(error.message==='MISMATCH')return '两次输入的密码不一致，请重新输入。';
  if(error.message==='RESOURCE'||error.name==='AbortError'||error.name==='TypeError')return '暂时无法验证原密钥，请检查网络后重试；现有设置未更改。';
  if(mode==='setup')return '原密钥不正确，或资料无法通过完整性校验。现有设置未更改。';
  if(source==='shared')return '全设备密码不正确，或密钥包无法通过校验。若刚改过密码，请关闭窗口后重新打开。';
  return '密码不正确，或加密备份已损坏。请重试，也可使用原密钥重新设置。';
}
$('form').addEventListener('submit',async event=>{
  event.preventDefault();if(busy||!active||mode==='loading')return;
  const token=generation,control=active,currentMode=mode,isImport=imported;
  let encoded,pass=password.value,next=newPassword.value,confirmation=confirm.value;
  busy=true;dialog.querySelectorAll('button:not([data-close])').forEach(b=>b.disabled=true);message(currentMode==='setup'?'正在本机验证原密钥并加密保存…':'正在本机处理…');
  try{
    if(currentMode==='setup'){
      if(pass!==confirmation)throw Error('MISMATCH');
      if([...pass].length<12||[...pass].length>256)throw Error('PASSWORD_LENGTH');
      encoded=rawInput.value.trim();decodeDocumentKey(encoded).fill(0);
      // Authenticate against the actual document before replacing a saved key.
      await verify(control,encoded);if(token!==generation)return;
      const value=await sealKey(encoded,pass,control.id);if(token!==generation)return;
      save(value,control.id);
    }else{
      encoded=await openKey(record,pass,control.id);
      if(currentMode==='change'){
        if(next!==confirmation)throw Error('MISMATCH');
        const value=await sealKey(encoded,next,control.id);if(token!==generation)return;
        save(value,control.id);record=value;setMode('unlock');message('密码已更改。请重新导出加密备份。');return;
      }
      if(isImport){await verify(control,encoded);if(token!==generation)return;save(record,control.id);}
    }
    if(token!==generation)return;
    close();useKey(control,encoded);
  }catch(error){if(token===generation)message(errorText(error),true);}
  finally{
    encoded=null;pass=null;next=null;confirmation=null;
    if(token===generation){rawInput.value='';password.value='';confirm.value='';newPassword.value='';}
    busy=false;dialog.querySelectorAll('button').forEach(b=>b.disabled=false);
  }
});
$('[data-close]').addEventListener('click',close);
dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
dialog.addEventListener('keydown',event=>{event.stopPropagation();});
$('[data-reset]').addEventListener('click',()=>{source='local';record=stored(active.id);setMode('setup');});
$('[data-local-mode]').addEventListener('click',()=>{source='local';record=stored(active.id);setMode(record?'unlock':'setup');});
$('[data-shared-mode]').addEventListener('click',()=>{source='shared';record=sharedRecords.get(active.id);setMode('unlock');});
$('[data-unlock-mode]').addEventListener('click',()=>{imported=false;record=stored(active.id);setMode(record?'unlock':'setup');});
$('[data-change]').addEventListener('click',()=>setMode('change'));
$('[data-export]').addEventListener('click',()=>{
  const data=validateEnvelope(record,active.id),blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob);
  const androidApp=/MyStudyMochiAndroid\//.test(navigator.userAgent);
  const a=document.createElement('a');a.href=url;a.download=`MyStudyMochi-${active.id}-加密密钥备份.json`;if(!androidApp)a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  $('[data-backup-text]').value=JSON.stringify(data,null,2);$('[data-backup-copy]').hidden=false;$('[data-backup-copy]').open=androidApp;
  message(androidApp?'可在下方全选复制加密备份，另存为 .json 文件。':'已请求下载加密备份。如未下载，可展开下方复制备份内容。');
});
$('[data-remove]').addEventListener('click',()=>{
  if(!window.confirm('移除此设备保存的加密密钥？原资料和原密钥不受影响，下次可重新设置。'))return;
  try{localStorage.removeItem(prefix+active.id);}catch{message('无法移除，请检查网站存储设置。',true);return;}
  refreshButtons();record=null;setMode('setup');message('已移除此设备的备用密码设置，全设备密码不受影响。');
});
$('[data-original-file-button]').addEventListener('click',()=>$('[data-original-file]').click());
$('[data-original-file]').addEventListener('change',async event=>{
  const file=event.target.files?.[0],token=generation;if(!file)return;
  if(file.size>1024){message('请选择原来的 TXT 密钥文件。',true);return;}
  try{const text=(await file.text()).trim();decodeDocumentKey(text).fill(0);if(token===generation)rawInput.value=text;}catch{if(token===generation)message('无法读取有效的原密钥，请确认文件。',true);}finally{event.target.value='';}
});
$('[data-import]').addEventListener('click',()=>$('[data-import-file]').click());
$('[data-import-file]').addEventListener('change',async event=>{
  const file=event.target.files?.[0],token=generation;if(!file)return;
  try{
    if(file.size>4096)throw Error('FORMAT');
    const value=validateEnvelope(JSON.parse(await file.text()),active.id);if(token!==generation)return;
    record=value;imported=true;setMode('unlock');message('已读取加密备份，输入它的密码后才会保存在此设备。');
  }catch{if(token===generation)message('备份文件无效，或属于另一个分区。原有设置未更改。',true);}finally{event.target.value='';}
});
window.addEventListener('pagehide',()=>{generation++;pendingCheck?.abort();clearFields();newPassword.value='';record=null;active=null;if(dialog.open)dialog.close();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){generation++;pendingCheck?.abort();clearFields();newPassword.value='';}});
window.addEventListener('storage',refreshButtons);

function attach(control){
  if(!control.input||(!control.form&&!control.submit)||control.input.dataset.localPasswordAttached)return;
  control.input.dataset.localPasswordAttached='true';const button=document.createElement('button');button.type='button';button.className='local-password-entry';button.dataset.localPassword=control.id;
  button.textContent=stored(control.id)?'用本机密码解锁':'设置本机密码';control.button=button;controls.push(control);
  const row=control.form||control.input.closest('.manual-unlock,.unlock-row')||control.input.parentElement;
  const actions=document.createElement('div');actions.className='local-password-actions';
  const sharedLink=document.createElement('a');sharedLink.href=new URL('setup.html',base);sharedLink.target='_blank';sharedLink.rel='noopener';sharedLink.textContent='全设备密码设置';sharedLink.className='local-password-entry';
  row.after(actions);actions.append(button,sharedLink);
  button.addEventListener('click',()=>open(control));
}
const shelf=document.getElementById('shelf-key');
if(shelf)attach({id:'bookshelf',label:'我的书架',input:shelf,form:document.getElementById('shelf-unlock-form'),url:document.getElementById('home-stage').dataset.cipherHref,magic:'MYBOOK01',aad:'bookshelf/justice-heart/edition-1'});
const book=document.getElementById('key-input');
if(book&&!new URLSearchParams(location.search).has('embedded'))attach({id:'bookshelf',label:'我的书架',input:book,form:document.getElementById('unlock-form'),url:'books/justice-heart.epub.enc',magic:'MYBOOK01',aad:'bookshelf/justice-heart/edition-1'});
const course=document.getElementById('course-key');
if(course)attach({id:'radar-course',label:'加密学习空间',input:course,submit:document.getElementById('course-unlock'),url:'sealed/i.bin',magic:'RADNOTE1',aad:'radar-course-v1/i'});
const panel=document.getElementById('manual-panel'),manual=document.getElementById('manual-key');
if(manual&&panel?.dataset.encryptedUrl)attach({id:panel.dataset.documentTitle?.includes('CSP2025T')?'csp-manual':'dsp-textbook',label:panel.dataset.documentTitle||'参考教材',input:manual,submit:document.getElementById('manual-unlock'),url:panel.dataset.encryptedUrl,magic:'CSPMENC1'});
refreshShared();
