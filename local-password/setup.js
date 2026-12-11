import {sealKey,openKey,decodeDocumentKey} from './crypto.js?v=shared-password-20261211';
import {RESOURCES,verifyResource} from './resources.js?v=shared-password-20261211';
import {loadShared,validateBundle,localEnvelope} from './shared-store.js?v=shared-password-20261211';

const $=id=>document.getElementById(id),form=$('shared-setup-form'),status=$('shared-status');
let existing=new Map(),bundle=null,busy=false,epoch=0,controller=null;
const rows=[];
function message(text,error=false){status.textContent=text;status.dataset.error=String(error);}
function wipe(){document.querySelectorAll('input[type=password]').forEach(input=>input.value='');document.querySelectorAll('input[type=file]').forEach(input=>input.value='');}
function invalidateResult(){bundle=null;$('shared-result').hidden=true;$('shared-output').value='';}
function sourceChanged(row){
  row.body.hidden=!row.enabled.checked;
  row.input.hidden=row.source.value==='shared';row.fileButton.hidden=row.source.value!=='raw';
  row.input.setAttribute('aria-label',row.control.label+(row.source.value==='local'?'的本机密码':'的原密钥'));
  row.input.placeholder=row.source.value==='local'?'输入此分区已有的本机密码':'粘贴此分区的原密钥';row.input.value='';
  $('shared-current-wrap').hidden=!rows.some(row=>row.enabled.checked&&row.source.value==='shared');
}
function buildRows(){
  for(const control of RESOURCES){
    const wrap=document.createElement('section');wrap.className='shared-resource';wrap.dataset.resource=control.id;
    const label=document.createElement('label');label.className='shared-check';const enabled=document.createElement('input');enabled.type='checkbox';enabled.checked=existing.has(control.id)||(!existing.size&&control.id==='bookshelf');label.append(enabled,document.createTextNode(control.label));
    const body=document.createElement('div');body.className='shared-resource-body';
    const source=document.createElement('select');source.setAttribute('aria-label',control.label+'验证方式');
    const choices=[['raw','使用原密钥']];if(localEnvelope(control.id))choices.unshift(['local','使用已有本机密码']);if(existing.has(control.id))choices.unshift(['shared','使用当前全设备密码']);
    for(const [value,text]of choices){const option=document.createElement('option');option.value=value;option.textContent=text;source.append(option);}
    const input=document.createElement('input');input.type='password';input.autocomplete='off';input.autocapitalize='off';input.spellcheck=false;
    const fileButton=document.createElement('button');fileButton.type='button';fileButton.className='shared-file';fileButton.textContent='选择原密钥文件';
    const file=document.createElement('input');file.type='file';file.accept='.txt,text/plain';file.hidden=true;
    const row={control,wrap,enabled,body,source,input,fileButton,file};rows.push(row);
    body.append(source,input,fileButton,file);wrap.append(label,body);$('shared-resources').append(wrap);sourceChanged(row);
    enabled.addEventListener('change',()=>{sourceChanged(row);invalidateResult();});source.addEventListener('change',()=>{sourceChanged(row);invalidateResult();});
    fileButton.addEventListener('click',()=>file.click());
    file.addEventListener('change',async()=>{const picked=file.files?.[0],token=epoch;if(!picked)return;try{if(picked.size>1024)throw Error();const value=(await picked.text()).trim();decodeDocumentKey(value).fill(0);if(token===epoch)input.value=value;}catch{message('请选择原来的 TXT 密钥文件。',true);}finally{file.value='';}});
  }
}
function cancel(){epoch++;controller?.abort();wipe();if(busy)message('已取消，没有生成或发布任何设置。');}
form.addEventListener('input',()=>{if(!busy)invalidateResult();});
form.addEventListener('submit',async event=>{
  event.preventDefault();if(busy)return;
  const selected=rows.filter(row=>row.enabled.checked),password=$('shared-new').value,current=$('shared-current').value,token=++epoch;
  invalidateResult();
  if(!selected.length){message('请至少选择一项内容。',true);return;}
  if([...password].length<20||[...password].length>256){message('全设备密码需要 20～256 个字符，建议用一句较长、独有的话。',true);return;}
  if(password!==$('shared-confirm').value){message('两次输入的新密码不一致。',true);return;}
  busy=true;form.querySelectorAll('input,select,button').forEach(el=>el.disabled=true);$('shared-cancel').disabled=false;$('shared-cancel').hidden=false;
  const records=[];let encoded;
  try{
    for(const [i,row]of selected.entries()){
      message(`正在本机验证${row.control.label}（${i+1}/${selected.length}）…`);
      if(row.source.value==='shared')encoded=await openKey(existing.get(row.control.id),current,row.control.id);
      else if(row.source.value==='local')encoded=await openKey(localEnvelope(row.control.id),row.input.value,row.control.id);
      else{encoded=row.input.value.trim();decodeDocumentKey(encoded).fill(0);}
      if(token!==epoch)return;
      controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),20000);
      try{await verifyResource(row.control,encoded,controller.signal);}finally{clearTimeout(timeout);}
      if(token!==epoch)return;
      records.push(await sealKey(encoded,password,row.control.id));encoded=null;
      if(token!==epoch)return;
    }
    bundle=validateBundle({v:1,kind:'mystudy-shared-keys',records});$('shared-output').value=JSON.stringify(bundle,null,2);$('shared-result').hidden=false;
    message('加密包已生成，仅保留密文。下载后发布一次即可在其他设备使用。');$('shared-result').scrollIntoView({block:'start',behavior:'smooth'});
  }catch(error){
    if(token===epoch)message(error.message==='FORMAT'?'密钥格式不正确，请检查当前项目的原密钥。':error.message==='RESOURCE'||error.name==='AbortError'||error.name==='TypeError'?'无法完成验证，请检查网络与资料地址后重试。':'密钥或现有密码不正确，未生成加密包。',true);
  }finally{encoded=null;wipe();busy=false;controller=null;form.querySelectorAll('input,select,button').forEach(el=>el.disabled=false);$('shared-cancel').hidden=true;}
});
$('shared-cancel').addEventListener('click',cancel);
$('shared-download').addEventListener('click',()=>{
  if(!bundle)return;
  if(/MyStudyMochiAndroid\//.test(navigator.userAgent)){message('请用下方“复制加密包”，另存为 .json 文件后发布。');$('shared-output').focus();$('shared-output').select();return;}
  const url=URL.createObjectURL(new Blob([JSON.stringify(bundle,null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='MyStudyMochi-全设备加密包.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
$('shared-copy').addEventListener('click',async()=>{
  if(!bundle)return;
  try{await navigator.clipboard.writeText(JSON.stringify(bundle,null,2));message('已复制加密包。可以另存为 .json 文件交给维护者发布。');}
  catch{$('shared-output').focus();$('shared-output').select();message('请手动复制已选中的加密包内容。');}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
window.addEventListener('pagehide',()=>{cancel();invalidateResult();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&busy){event.preventDefault();cancel();}});
(async()=>{
  try{const current=await loadShared();existing=new Map(current.records.map(record=>[record.id,record]));$('shared-state').textContent=existing.size?'已有全设备密码。重新发布时，下方选择的项目会替换旧包；未选择的项目将移出全设备解锁。':'尚未发布全设备密钥包。完成下方设置后，需要发布一次加密包。';}
  catch{$('shared-state').textContent='暂时无法读取线上设置。你仍可用原密钥生成新包；发布时请核对要保留的项目。';}
  buildRows();
})();
