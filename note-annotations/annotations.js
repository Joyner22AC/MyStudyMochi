import {anchorFromRange,anchorFromElement,resolveAnchor,renderMarks,validateRecords,encodeStore,decodeStore} from './core.js?v=annotations-photos1';

const script=document.querySelector('script[data-note-annotations]');
const privateArticle=document.getElementById('course-article');
const privateMode=!!privateArticle;
let root=privateMode?document.getElementById('current-content'):document.querySelector('main.article,.article');
if(root&&!window.MochiAnnotations){
const base=new URL('./',import.meta.url),prefix='mystudy:annotations:v1:'+base.pathname+':';
const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('annotations.css?v=annotations-photos1',base);document.head.append(css);
const host=document.createElement('div');host.dataset.annotationUi='';host.className='ma-host';
host.innerHTML=`<button type="button" class="ma-entry" aria-label="打开批注列表" title="批注列表" hidden>本页批注 <span data-count></span></button>
<div class="ma-tools" role="toolbar" aria-label="选区批注" hidden><div class="ma-styles"><button type="button" data-style="highlight">高亮</button><button type="button" data-style="underline">划线</button><button type="button" data-style="wavy">波浪线</button></div><div class="ma-colors" role="group" aria-label="标记颜色"><button type="button" data-color="amber" aria-label="黄色" title="黄色"></button><button type="button" data-color="green" aria-label="绿色" title="绿色"></button><button type="button" data-color="blue" aria-label="蓝色" title="蓝色"></button><button type="button" data-color="rose" aria-label="粉色" title="粉色"></button></div><div class="ma-tool-actions"><button type="button" data-link-selection hidden>关联标记</button><button type="button" data-write>写批注</button><button type="button" data-copy>复制</button><button type="button" data-remove hidden>删除标记</button><button type="button" data-dismiss aria-label="关闭选区菜单">×</button></div></div>
<div class="ma-shade" hidden></div><aside class="ma-drawer" role="dialog" aria-modal="false" aria-label="本页批注" hidden><header><h2>本页批注 <span data-total></span></h2><button type="button" data-close-list aria-label="关闭批注列表">×</button></header><div class="ma-list-controls"><input type="search" data-search placeholder="搜索原文或批注" aria-label="搜索批注"><select data-filter aria-label="筛选批注"><option value="all">全部标记</option><option value="comments">有批注</option><option value="highlight">高亮</option><option value="underline">划线</option><option value="wavy">波浪线</option></select></div><div class="ma-list" tabindex="-1"></div><footer><span data-privacy></span><div><button type="button" data-export>导出备份</button><button type="button" data-markdown>导出 Markdown</button><button type="button" data-import>导入备份</button></div><input type="file" data-file accept=".json,application/json" hidden></footer></aside>
<dialog class="ma-editor" aria-labelledby="ma-editor-title"><header><h2 id="ma-editor-title">批注</h2><button type="button" data-close-editor aria-label="关闭批注">×</button></header><blockquote data-quote></blockquote><div class="ma-thread"></div><form><label for="ma-comment">我的批注</label><textarea id="ma-comment" maxlength="2000" rows="4" placeholder="写下理解、疑问或补充"></textarea><p class="ma-private-label"></p><div class="ma-editor-actions"><button type="button" data-jump>回到原文</button><button type="button" data-reanchor hidden>重新关联</button><button type="button" data-delete-entry>删除标记</button><button type="submit" data-save>保存批注</button></div><p role="status" class="ma-editor-status"></p></form></dialog><p class="ma-toast" role="status" aria-live="polite" hidden></p>`;
document.body.append(host);
const $=s=>host.querySelector(s),entry=$('.ma-entry'),tools=$('.ma-tools'),drawer=$('.ma-drawer'),editor=$('.ma-editor'),list=$('.ma-list'),shade=$('.ma-shade'),toast=$('.ma-toast');
let docId='',key=null,records=[],located=new Map(),currentAnchor=null,currentId=null,editingComment=null,epoch=0,selectionTimer=null,contextTimer=null,toastTimer=null,painting=false,queue=Promise.resolve(),unsaved=false,lastEnvelope=null;
let pinned=false,pendingRelink=null,backupDialog=null;
let preference={style:'highlight',color:'amber'};
try{const p=JSON.parse(localStorage.getItem('mystudy:annotation-pens:v1'));if(['highlight','underline','wavy'].includes(p?.style)&&['amber','green','blue','rose'].includes(p?.color))preference=p;}catch{}
const uid=()=>crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
function notice(text,permanent=false){clearTimeout(toastTimer);toast.textContent=text;toast.hidden=false;if(!permanent)toastTimer=setTimeout(()=>toast.hidden=true,3000);}
function active(){return !!docId&&(!privateMode||!!key);}
function contextId(){
 if(privateMode){const route=privateArticle.dataset.noteRoute;return privateArticle.classList.contains('active')&&/^[a-z0-9-]{1,40}$/i.test(route||'')?(script?.dataset.courseId||'radar-board')+':'+route:'';}
 return decodeURI(location.pathname).replace(/index\.html$/,'');
}
const peek=document.createElement('div');
peek.hidden=true;peek.className='ma-peek';peek.setAttribute('role','tooltip');host.append(peek);
let delay,hovered,touch=false;
function hidePeek(){clearTimeout(delay);hovered=null;peek.hidden=true;peek.replaceChildren();}
function preview(mark,x,y){
 hidePeek();
 const ids=mark.dataset.mochiMark.split(',');
 const comments=records.filter(r=>ids.includes(r.id)).flatMap(r=>r.comments);
 if(!comments.length)return;
 hovered=mark;
 delay=setTimeout(()=>{
  if(!mark.isConnected||!active()||editor.open||!drawer.hidden||!tools.hidden||!getSelection()?.isCollapsed)return;
  for(const c of comments){const p=document.createElement('p');p.textContent=c.text;peek.append(p);thumbs(peek,c.images);}
  const rect=[...mark.getClientRects()].find(r=>x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom)||mark.getBoundingClientRect();
  peek.hidden=false;
  const h=peek.offsetHeight,w=peek.offsetWidth;
  peek.style.left=Math.max(10,Math.min(innerWidth-w-10,x-w/2))+'px';
  peek.style.top=Math.max(8,rect.top>h+16?rect.top-h-8:Math.min(innerHeight-h-8,rect.bottom+8))+'px';
 },230);
}
root.addEventListener('pointerover',e=>{
 if(e.pointerType!=='mouse')return;
 const mark=e.target.closest('[data-mochi-mark]');
 if(mark&&mark!==hovered)preview(mark,e.clientX,e.clientY);
});
root.addEventListener('pointerout',e=>{
 if(hovered&&!hovered.contains(e.relatedTarget)&&!peek.contains(e.relatedTarget)){clearTimeout(delay);delay=setTimeout(hidePeek,180);}
});
peek.onpointerenter=()=>clearTimeout(delay);
peek.onpointerleave=hidePeek;
document.addEventListener('pointerdown',e=>{touch=e.pointerType==='touch';if(!peek.contains(e.target))hidePeek()},true);
window.addEventListener('scroll',hidePeek,{passive:true});
window.addEventListener('blur',hidePeek);
window.addEventListener('pagehide',hidePeek);
function hideTools(){tools.hidden=true;pinned=false;}
function paint(){
 if(!active())return;painting=true;observer.disconnect();
 try{located=renderMarks(root,records);hidePeek();
 const heading=root.querySelector('h1');
 if(!root.contains(entry)){if(heading)heading.after(entry);else root.prepend(entry);}
 const missing=records.filter(r=>!located.get(r.id)).length;
 entry.querySelector('[data-count]').textContent=[records.length||'',missing?missing+' 条待定位':''].filter(Boolean).join(' · ');if(!drawer.hidden)renderList();}
 finally{painting=false;watch();}
}
function readStored(id){try{const text=localStorage.getItem(prefix+id);return text&&text.length<3000000?JSON.parse(text):null;}catch{return null;}}
async function context(){
 const next=contextId();if(next===docId)return;
 hidePeek();epoch++;pendingRelink=null;closeEditor();closeList();hideTools();records=[];currentId=null;currentAnchor=null;lastEnvelope=null;docId=next;entry.hidden=!active();
 if(!active())return;
 const token=epoch,stored=readStored(docId);if(stored){try{const value=await decodeStore(stored,docId,key,privateMode);if(token!==epoch)return;records=value;lastEnvelope=stored;}catch{if(token===epoch)notice('批注备份暂时无法读取；原有记录未覆盖。',true);}}
 if(token===epoch)paint();
}
function persist(){
 const snapshot=JSON.parse(JSON.stringify(records)),id=docId,sessionKey=key;
 queue=queue.catch(()=>{}).then(async()=>{
  const envelope=await encodeStore(snapshot,id,sessionKey,privateMode);const text=JSON.stringify(envelope);
  try{localStorage.setItem(prefix+id,text);}catch{if(id===docId){unsaved=true;lastEnvelope=envelope;notice('本次批注未能保存到浏览器，请先导出备份。',true);}return false;}
  if(id===docId){unsaved=false;lastEnvelope=envelope;}return true;
 }).catch(()=>{notice('批注未能保存，请先导出备份。',true);return false;});
 return queue;
}
function penState(){host.querySelectorAll('[data-style]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.style===preference.style)));host.querySelectorAll('[data-color]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.color===preference.color)));}
function rememberPen(){try{localStorage.setItem('mystudy:annotation-pens:v1',JSON.stringify(preference));}catch{}penState();}
function rangeRect(anchor){const target=resolveAnchor(root,anchor);if(!target)return null;const bounds=target.element?[target.element.getBoundingClientRect()]:Array.from(target.range.getClientRects());return bounds.filter(r=>r.width&&r.height&&r.bottom>0&&r.top<innerHeight).at(-1)||null;}
function positionTools(anchor){
 const rect=rangeRect(anchor);if(!rect){hideTools();return;}
 tools.hidden=false;tools.style.visibility='hidden';const bounds=tools.getBoundingClientRect();
 const view=visualViewport,left=view?.offsetLeft||0,top=view?.offsetTop||0,width=view?.width||innerWidth,height=view?.height||innerHeight;
 tools.style.left=Math.max(left+8,Math.min(left+width-bounds.width-8,rect.left+rect.width/2-bounds.width/2))+'px';
 const y=rect.top-bounds.height-9;tools.style.top=Math.max(top+8,Math.min(top+height-bounds.height-8,y<top+8?rect.bottom+9:y))+'px';tools.style.visibility='';
}
function selectAnchor(anchor,id=null){pinned=!!id||anchor.kind==='formula';currentAnchor=anchor;currentId=id;const mark=records.find(r=>r.id===id);if(mark)preference={style:mark.style,color:mark.color};penState();$('[data-remove]').hidden=!mark;positionTools(anchor);}
function capture(){
 if(!active()||editor.open||!drawer.hidden||tools.contains(document.activeElement))return;
 const selection=getSelection();if(!selection||selection.isCollapsed||!selection.rangeCount){if(!pinned)hideTools();return;}
 const range=selection.getRangeAt(0);if(!root.contains(range.commonAncestorContainer))return hideTools();
 const anchor=anchorFromRange(root,range);if(!anchor)return hideTools();
 const existing=records.find(r=>r.anchor.kind==='text'&&r.anchor.exact===anchor.exact&&r.anchor.start===anchor.start&&r.anchor.end===anchor.end);
 selectAnchor(anchor,pendingRelink||existing?.id||null);$('[data-link-selection]').hidden=!pendingRelink;
}
function scheduleSelection(){clearTimeout(selectionTimer);selectionTimer=setTimeout(capture,150);}
function selectedEntry(){
 let record=records.find(r=>r.id===currentId);if(record)return record;
 if(!currentAnchor||!active())return null;
 if(records.length>=500){notice('本页标记已达上限，请导出并整理后再添加。');return null;}
 const now=Date.now();record={id:uid(),anchor:currentAnchor,style:preference.style,color:preference.color,comments:[],created:now,updated:now};try{validateRecords([...records,record]);}catch{notice('本页批注较多，请导出并整理后再添加。');return null;}records.push(record);currentId=record.id;return record;
}
async function applyPen(){if(pendingRelink)return notice('请先点击关联标记。');const record=selectedEntry();if(!record)return;record.style=preference.style;record.color=preference.color;record.updated=Date.now();pinned=true;getSelection()?.removeAllRanges();paint();await persist();if(currentAnchor)positionTools(currentAnchor);$('[data-remove]').hidden=false;}
const picker=document.createElement('input'),tray=document.createElement('div'),addPhoto=document.createElement('button');
picker.type='file';picker.accept='image/png,image/jpeg,image/webp';picker.multiple=true;picker.hidden=true;
tray.className='ma-photos';addPhoto.type='button';addPhoto.textContent='＋ 图片';addPhoto.title='选择图片或在输入框粘贴截图';
$('.ma-editor-actions').prepend(addPhoto,picker);$('textarea').after(tray);
const viewer=document.createElement('dialog');
viewer.className='ma-zoom';viewer.setAttribute('aria-label','图片预览，点击关闭');host.append(viewer);
viewer.onclick=()=>viewer.close();viewer.onclose=()=>viewer.replaceChildren();
let photos=[],generation=0,processing=false;
function thumbs(parent,images,editable=false){
 for(const [i,src] of (images||[]).entries()){
  const img=new Image(),btn=document.createElement('button');
  img.src=src;img.alt='批注图片 '+(i+1);btn.type='button';btn.className='ma-thumb';btn.append(img);
  btn.onclick=()=>{const full=img.cloneNode();viewer.replaceChildren(full);viewer.showModal()};
  parent.append(btn);
  if(editable){
   const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','移除第'+(i+1)+'张图片');
   remove.onclick=()=>setPhotos(photos.filter((_,j)=>j!==i));parent.append(remove);
  }
 }
}
function setPhotos(images=[]){
 generation++;processing=false;photos=[...images];tray.replaceChildren();thumbs(tray,photos,true);
 addPhoto.disabled=photos.length>=3;$('[data-save]').disabled=false;
}
async function compress(file){
 if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>16*1024*1024)throw Error();
 const img=new Image(),url=URL.createObjectURL(file);
 try{
  img.src=url;await img.decode();
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  for(const size of [1920,1440,1080,800,600]){
   const scale=Math.min(1,size/Math.max(img.naturalWidth,img.naturalHeight));
   canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   let src=canvas.toDataURL('image/webp',.86);
   if(!src.startsWith('data:image/webp;'))src=canvas.toDataURL('image/jpeg',.86);
   if(src.length<=320000)return src;
  }
  throw Error();
 }finally{URL.revokeObjectURL(url)}
}
async function attach(files){
 if(processing||!files.length)return;
 const msg=$('.ma-editor-status'),token=generation;
 if(photos.length+files.length>3){msg.textContent='每条批注最多 3 张图片。';return}
 processing=true;addPhoto.disabled=true;$('[data-save]').disabled=true;msg.textContent='正在处理图片…';
 const next=[...photos];
 try{
  for(const file of files){next.push(await compress(file));if(token!==generation)return}
  msg.textContent='';setPhotos(next);
 }catch{if(token===generation){setPhotos(photos);msg.textContent='无法添加，请选择 16 MB 以内的 PNG、JPEG 或 WebP 图片。'}}
}
addPhoto.onclick=()=>picker.click();
picker.onchange=()=>{attach([...picker.files]);picker.value=''};
$('textarea').placeholder='写下想法，或粘贴截图';
$('textarea').onpaste=e=>{const files=[...e.clipboardData.files];if(files.length){e.preventDefault();attach(files)}};


function openEditor(record){
 setPhotos();
 currentId=record.id;currentAnchor=record.anchor;hideTools();editingComment=null;$('textarea').value='';$('[data-save]').textContent='保存批注';$('.ma-editor-status').textContent='';
 const quote=$('[data-quote]');quote.replaceChildren();const found=record.anchor.kind==='formula'&&resolveAnchor(root,record.anchor);if(found?.element){const clone=found.element.cloneNode(true);clone.removeAttribute('data-mochi-mark');quote.append(clone);}else quote.textContent=record.anchor.kind==='formula'?'公式（待重新定位）':record.anchor.exact;$('.ma-private-label').textContent=privateMode?'仅自己可见 · 本机加密保存':'仅自己可见 · 保存在当前浏览器';
 renderThread(record);$('[data-reanchor]').hidden=!!located.get(record.id);if(!editor.open)editor.showModal();$('textarea').focus({preventScroll:true});
}
function closeEditor(){viewer.close();setPhotos();$('.ma-thread').replaceChildren();if(editor.open)editor.close();$('textarea').value='';editingComment=null;}
function renderThread(record){
 const thread=$('.ma-thread');thread.replaceChildren();
 if(!record.comments.length){const p=document.createElement('p');p.className='ma-empty';p.textContent='还没有批注。';thread.append(p);}
 for(const comment of record.comments){
  const card=document.createElement('article'),text=document.createElement('p'),time=document.createElement('time'),actions=document.createElement('div');
  text.textContent=comment.text;time.textContent=new Date(comment.updated).toLocaleString('zh-CN');
  for(const [title,run]of [['编辑',()=>{setPhotos(comment.images);editingComment=comment.id;$('textarea').value=comment.text;$('[data-save]').textContent='更新批注';$('textarea').focus();}],['删除',async()=>{record.comments=record.comments.filter(c=>c.id!==comment.id);record.updated=Date.now();await persist();renderThread(record);if(!drawer.hidden)renderList();}]]){const b=document.createElement('button');b.type='button';b.textContent=title;b.addEventListener('click',run);actions.append(b);}
  card.append(text);thumbs(card,comment.images);card.append(document.createElement("br"),time,actions);thread.append(card);
 }
}
function jump(record){
 const target=resolveAnchor(root,record.anchor);if(!target){notice('正文已经更新，请选中正确原文后重新关联。');return;}
 const node=target.element||target.range.startContainer.parentElement;
 let parent=node.parentElement;while(parent&&parent!==root){if(parent.tagName==='DETAILS')parent.open=true;parent=parent.parentElement;}
 closeEditor();closeList();node.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 node.classList.add('ma-locate');setTimeout(()=>node.classList.remove('ma-locate'),1800);
}
function renderList(){
 $('[data-total]').textContent=String(records.length);list.replaceChildren();const query=$('[data-search]').value.toLowerCase(),filter=$('[data-filter]').value;
 const shown=records.filter(r=>(filter==='all'||filter==='comments'&&r.comments.length||r.style===filter)&&((r.anchor.exact||'')+' '+r.comments.map(c=>c.text).join(' ')).toLowerCase().includes(query)).sort((a,b)=>(a.anchor.start||0)-(b.anchor.start||0)||a.created-b.created);
 if(!shown.length){const p=document.createElement('p');p.className='ma-empty';p.textContent=records.length?'没有符合条件的批注。':'选中文字后，可划线、高亮或写批注；公式也可以直接点选。';list.append(p);}
 for(const record of shown){
  const card=document.createElement('article');card.className='ma-list-card';card.dataset.annotationId=record.id;
  const quote=document.createElement('button');quote.type='button';quote.className='ma-list-quote ma-'+record.color;quote.textContent=record.anchor.kind==='formula'?'公式批注':record.anchor.exact;quote.addEventListener('click',()=>jump(record));
  const preview=document.createElement('p');preview.textContent=record.comments.at(-1)?.text||(record.comments.at(-1)?.images?.length?'图片批注':'')||({highlight:'高亮',underline:'划线',wavy:'波浪线'}[record.style]);
  const actions=document.createElement('div');const edit=document.createElement('button');edit.type='button';edit.textContent=record.comments.length?'查看 '+record.comments.length+' 条批注':'写批注';edit.addEventListener('click',()=>openEditor(record));
  actions.append(edit);if(!located.get(record.id)){const state=document.createElement('span');state.textContent='待重新定位';actions.append(state);}
  card.append(quote,preview,actions);list.append(card);
 }
}
function openList(){hidePeek();if(!active())return;hideTools();drawer.hidden=false;shade.hidden=false;$('[data-privacy]').textContent=privateMode?'仅自己可见 · 批注在本机加密保存':'仅自己可见 · 保存在当前浏览器';$('[data-markdown]').hidden=privateMode;renderList();$('[data-search]').focus({preventScroll:true});}
function closeList(){drawer.hidden=true;shade.hidden=true;}
function download(data,name,type){
 if(/MyStudyMochiAndroid\//.test(navigator.userAgent)){
  backupDialog=document.createElement('dialog');backupDialog.className='ma-editor';backupDialog.innerHTML='<header><h2>批注备份</h2><button type="button" aria-label="关闭备份">×</button></header><p style="padding:0 20px">请全选复制以下备份，另存为对应文件。</p><textarea readonly rows="8" style="width:calc(100% - 40px);margin:0 20px 20px" aria-label="备份内容"></textarea>';
  backupDialog.querySelector('textarea').value=data;host.append(backupDialog);const close=()=>{backupDialog?.close();backupDialog?.remove();backupDialog=null;};backupDialog.querySelector('button').addEventListener('click',close);backupDialog.addEventListener('cancel',e=>{e.preventDefault();close();});backupDialog.showModal();return;
 }
 const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function exportJSON(){
 await queue;if(!active())return;
 try{const envelope=await encodeStore(records,docId,key,privateMode);download(JSON.stringify(envelope,null,2),'MyStudyMochi-本页批注'+(privateMode?'-加密':'')+'.json','application/json');notice(privateMode?'已导出加密批注备份。':'已导出本页批注备份。');}catch{notice('暂时无法导出，请保留当前页面后重试。',true);}
}
host.querySelectorAll('[data-style]').forEach(button=>button.addEventListener('click',()=>{preference.style=button.dataset.style;rememberPen();applyPen();}));
host.querySelectorAll('[data-color]').forEach(button=>button.addEventListener('click',()=>{preference.color=button.dataset.color;rememberPen();applyPen();}));
tools.addEventListener('pointerdown',event=>{if(event.pointerType==='mouse')event.preventDefault();});
$('[data-write]').addEventListener('click',async()=>{if(pendingRelink)return notice('请先点击关联标记。');const record=selectedEntry();if(!record)return;getSelection()?.removeAllRanges();paint();await persist();openEditor(record);});
$('[data-copy]').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(currentAnchor?.exact||'');notice('已复制。');}catch{notice('无法直接复制，请使用系统的复制菜单。');}});
async function removeCurrent(){if(!currentId)return;records=records.filter(r=>r.id!==currentId);currentId=null;currentAnchor=null;closeEditor();hideTools();paint();await persist();notice('标记已删除。');}
$('[data-remove]').addEventListener('click',removeCurrent);$('[data-delete-entry]').addEventListener('click',removeCurrent);$('[data-dismiss]').addEventListener('click',()=>{pendingRelink=null;toast.hidden=true;hideTools();$('[data-link-selection]').hidden=true;});
$('[data-jump]').addEventListener('click',()=>{const record=records.find(r=>r.id===currentId);if(record)jump(record);});
$('[data-reanchor]').addEventListener('click',()=>{pendingRelink=currentId;closeEditor();closeList();hideTools();notice('请在正文选中新位置，再点击“关联标记”。',true);});
$('[data-link-selection]').addEventListener('click',async()=>{const record=records.find(r=>r.id===pendingRelink);if(!record||!currentAnchor)return;toast.hidden=true;getSelection()?.removeAllRanges();record.anchor=currentAnchor;record.updated=Date.now();pendingRelink=null;$('[data-link-selection]').hidden=true;paint();await persist();openEditor(record);});
$('.ma-editor form').addEventListener('submit',async event=>{
 event.preventDefault();const record=records.find(r=>r.id===currentId),text=$('textarea').value.trim();if(!record||processing||(!text&&!photos.length))return;
 const next=JSON.parse(JSON.stringify(record));const now=Date.now(),comment=next.comments.find(c=>c.id===editingComment);
 if(comment){comment.text=text.slice(0,2000);comment.updated=now;}else{if(next.comments.length>=30){$('.ma-editor-status').textContent='此处批注较多，请整理后再添加。';return;}next.comments.push({id:uid(),text:text.slice(0,2000),created:now,updated:now});}
 const target=comment||next.comments.at(-1);if(photos.length)target.images=[...photos];else delete target.images;
 next.updated=now;try{validateRecords(records.map(r=>r===record?next:r));}catch{$('.ma-editor-status').textContent='本页批注较多，请导出并整理后再添加。';return;}Object.assign(record,next);const ok=await persist();if(record.id!==currentId||!editor.open)return;setPhotos();editingComment=null;$('textarea').value='';$('[data-save]').textContent='保存批注';renderThread(record);$('.ma-editor-status').textContent=ok?'已保存。':'本次未能保存，请先导出备份。';if(!drawer.hidden)renderList();
});
$('[data-close-editor]').addEventListener('click',closeEditor);editor.addEventListener('cancel',()=>{$('textarea').value='';});entry.addEventListener('click',openList);$('[data-close-list]').addEventListener('click',closeList);shade.addEventListener('click',closeList);
$('[data-search]').addEventListener('input',renderList);$('[data-filter]').addEventListener('change',renderList);$('[data-export]').addEventListener('click',exportJSON);
$('[data-markdown]').addEventListener('click',()=>{if(privateMode)return;const text=['# 本页批注',...records.map(r=>'\n> '+(r.anchor.exact||'公式').replace(/\n/g,'\n> ')+'\n\n'+r.comments.map(c=>[c.text,...(c.images||[]).map(src=>'![批注图片]('+src+')')].join('\n')).join('\n\n'))].join('\n');download(text,'MyStudyMochi-本页批注.md','text/markdown');});
$('[data-import]').addEventListener('click',()=>$('[data-file]').click());
$('[data-file]').addEventListener('change',async event=>{
 const file=event.target.files?.[0],token=epoch;if(!file)return;
 try{if(file.size>3000000)throw Error();const envelope=JSON.parse(await file.text()),incoming=await decodeStore(envelope,docId,key,privateMode);if(token!==epoch)return;const merged=new Map(records.map(r=>[r.id,r]));for(const r of incoming){const old=merged.get(r.id);if(!old||r.updated>old.updated)merged.set(r.id,r);}const next=validateRecords([...merged.values()]);records=next;paint();await persist();notice('备份已合并，不重复添加已有标记。');}
 catch{notice('备份无效、属于其他页面，或无法用当前密钥解锁。原有批注未替换。',true);}finally{event.target.value='';}
});
document.addEventListener('selectionchange',scheduleSelection);document.addEventListener('pointerup',scheduleSelection);document.addEventListener('touchend',scheduleSelection,{passive:true});
document.addEventListener('click',event=>{
 if(entry.contains(event.target)||host.contains(event.target)||!active())return;
 const marked=event.target.closest('[data-mochi-mark]');if(marked&&root.contains(marked)){
  const ids=marked.dataset.mochiMark.split(','),record=records.filter(r=>ids.includes(r.id)).sort((a,b)=>b.updated-a.updated)[0];if(record&&!pendingRelink&&getSelection()?.isCollapsed){
   if(touch&&record.comments.length){openEditor(record);$('[data-close-editor]').focus({preventScroll:true});}
   else selectAnchor(record.anchor,record.id);return;
  }
 }
 const formula=event.target.closest('.math-inline,.math-display,[role=math],mjx-container');if(formula&&root.contains(formula)&&getSelection()?.isCollapsed){const anchor=anchorFromElement(root,formula);if(anchor){const record=records.find(r=>r.anchor.kind==='formula'&&r.anchor.signature===anchor.signature&&r.anchor.path===anchor.path);selectAnchor(anchor,pendingRelink||record?.id);$('[data-link-selection]').hidden=!pendingRelink;return;}}
 if(getSelection()?.isCollapsed)hideTools();
});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&viewer.open){event.preventDefault();event.stopImmediatePropagation();viewer.close();return;}if(event.key==='Escape'&&!peek.hidden){event.stopImmediatePropagation();hidePeek();return;}if(backupDialog?.open&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();backupDialog.close();backupDialog.remove();backupDialog=null;return;}if(event.key==='Escape'&&(editor.open||!drawer.hidden||!tools.hidden)){event.preventDefault();event.stopImmediatePropagation();if(editor.open)closeEditor();else if(!drawer.hidden)closeList();else hideTools();}},true);
window.addEventListener('scroll',()=>{if(pinned&&currentAnchor)positionTools(currentAnchor);else hideTools();},{passive:true});window.addEventListener('resize',()=>{hideTools();if(!drawer.hidden)shade.hidden=false;});
const observer=new MutationObserver(()=>{if(painting)return;clearTimeout(contextTimer);contextTimer=setTimeout(()=>{if(contextId()!==docId)context();else if(active())paint();},120);});
function watch(){observer.observe(privateArticle||root,{subtree:true,childList:true,...(privateMode?{attributes:true,attributeFilter:['class','data-note-route']}:{})});}
window.addEventListener('mystudy:private-session',event=>{const candidate=event.detail?.key;if(candidate?.algorithm?.name==='AES-GCM'&&candidate.extractable===false&&candidate.usages.includes('encrypt')){key=candidate;const old=docId;docId='';context();}});
window.addEventListener('pagehide',event=>{closeEditor();closeList();hideTools();if(!event.persisted){records=[];key=null;docId='';}});
Object.defineProperty(window,'MochiAnnotations',{value:{get count(){return records.length;},get private(){return privateMode;},flush:()=>queue}});
penState();watch();context();if(privateMode)window.dispatchEvent(new Event('mystudy:request-private-session'));
}
