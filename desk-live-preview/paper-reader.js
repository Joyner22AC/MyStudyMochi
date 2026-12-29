import * as THREE from './vendor/three.module.js';
import {ViewMotion} from './motion.js';
import {createReaderNavigation} from './reader-navigation.js?v=reading-resume-20261210';

// Carry the live note on the real sheet as it approaches the reading position.
export function createPaperReader({getPaper,getCamera,courses,requestFrame,freezeView,reduced}){
 const travel=new ViewMotion(0,13),saved=new Map();
 let index=-1,base=null,phase='closed',ready=false,timer=null,returnFocus=null,source='desk',paperParent=null;
 const selected=()=>getPaper(index,source);
 function bind(paper){
  paperParent=source!=='desk'?paper.parent:null;if(paperParent)paperParent.parent.attach(paper);
  const sheet=paper.getObjectByName('paper face');
  let veil=sheet.getObjectByName('reading veil');
  if(!veil){
   veil=new THREE.Mesh(sheet.geometry,new THREE.MeshBasicMaterial({color:'#eee4c9',transparent:true,opacity:0,depthWrite:false,toneMapped:false}));
   veil.name='reading veil';veil.position.z=.002;sheet.add(veil);
  }
  return {object:paper,veil,position:paper.position.clone(),quaternion:paper.quaternion.clone(),scale:paper.scale.clone()};
 }
 const host=document.createElement('section');host.id='paper-reader';host.hidden=true;
 host.setAttribute('role','dialog');host.setAttribute('aria-modal','true');host.setAttribute('aria-label','展开的学习笔记');
 host.innerHTML='<header class="paper-reader-bar" id="paper-reader-menu"><button type="button" data-close aria-label="合上笔记，返回原来的书桌视角">← 放回书桌</button><button type="button" data-chapters hidden>章节目录</button><span data-title></span><a data-direct target="_blank" rel="noopener">独立打开 ↗</a><button type="button" data-hide-menu aria-label="收起阅读菜单" title="收起阅读菜单">⌃</button></header><button type="button" class="paper-menu-reveal" data-show-menu aria-label="展开阅读菜单" aria-controls="paper-reader-menu" aria-expanded="true"></button><div class="paper-reader-page"><p data-status role="status">正在展开笔记…</p><div data-failure hidden><p>这份笔记暂时没有打开。</p><button type="button" data-retry>重试</button><a data-backup target="_blank" rel="noopener">直接打开笔记 ↗</a></div></div>';
 document.body.append(host);
 const close=host.querySelector('[data-close]'),status=host.querySelector('[data-status]'),failure=host.querySelector('[data-failure]');
 const page=host.querySelector('.paper-reader-page');
 const frame=document.createElement('iframe');frame.title='学习笔记';frame.allowFullscreen=true;frame.hidden=true;
 host.querySelector('.paper-reader-page').append(frame);
 const navigation=createReaderNavigation({host,frame,getCourse:()=>courses[index],remember,isReading:()=>phase==='reading'});
 const controls=[document.querySelector('.topline'),document.querySelector('.view-control')];
 function busy(value){controls.forEach(el=>{el.inert=value;});document.body.classList.toggle('paper-reading',value);}
 function remember(){
  if(index<0||!ready)return;
  try{frame.contentWindow.MochiReadingProgress?.flush();}catch{}
  try{const entry={href:frame.contentWindow.location.href,scroll:frame.contentWindow.scrollY};saved.set(index,entry);window.dispatchEvent(new CustomEvent('desk:reading-progress',{detail:{kind:'course',index,...entry}}));}catch{}
 }
 function fail(){if(phase==='closed'||travel.target===0)return;navigation.reset();ready=false;frame.hidden=true;status.hidden=true;failure.hidden=false;}
 // Progress records retain the path and anchor but discard the revision.
 const practicePaths=new Set(["../modern-dsp/现代数字信号处理_第一章_时域离散随机信号的分析.html", "../modern-dsp/现代数字信号处理_第三章_LMS自适应滤波.html", "../modern-dsp/现代数字信号处理_第二章_卡尔曼滤波.html", "../modern-dsp/现代数字信号处理_第二章_维纳滤波与线性预测.html", "../modern-dsp/现代数字信号处理_第五章_时频分析.html", "../modern-dsp/现代数字信号处理_第四章_B_参数谱与特征分解.html"].map(path=>new URL(path,location.href).pathname));
 function readerURL(value){
  const url=new URL(value,location.href);
  if(url.origin===location.origin&&practicePaths.has(url.pathname))url.searchParams.set('v',['现代数字信号处理_第一章_时域离散随机信号的分析.html','现代数字信号处理_第二章_维纳滤波与线性预测.html'].some(name=>url.pathname.endsWith(encodeURIComponent(name)))?(url.pathname.includes(encodeURIComponent('第一章_'))?'first-e169562':'z93-0e1e46b'):url.pathname.endsWith(encodeURIComponent('现代数字信号处理_第二章_卡尔曼滤波.html'))?'kf2-f08fb2a':'steps31-c85f3e9');
  return url.href;
 }
 function load(){
  const entry=saved.get(index),href=readerURL(entry?.href||courses[index].href);
  // Returning to the same live page needs no reload or second layout pass.
  if(ready&&frame.contentWindow.location.href===href&&frame.contentDocument?.readyState==='complete'){
   status.hidden=true;failure.hidden=true;frame.hidden=false;
   host.querySelector('[data-direct]').href=href;
   frame.contentDocument.documentElement.getBoundingClientRect();
   frame.contentWindow.scrollTo({top:entry?.scroll||0,behavior:'instant'});
   window.dispatchEvent(new CustomEvent('desk:chapter-opened',{detail:{kind:'course',index,href}}));
   navigation.loaded(frame.contentDocument);return;
  }
  ready=false;status.hidden=false;failure.hidden=true;frame.hidden=true;clearTimeout(timer);
  frame.src=href;
  timer=setTimeout(fail,18000);
 }
 function closeReader(){
  if(phase==='closed'||phase==='closing')return;
  remember();navigation.stop();clearTimeout(timer);host.classList.add('is-closing');
  phase='closing';travel.setTarget(0);requestFrame();
 }
 frame.addEventListener('load',()=>{
  if(index<0||phase==='closed'||phase==='closing')return;
  clearTimeout(timer);
  try{
   const doc=frame.contentDocument;
   if(!doc||/^(Error response|404(?:\b|:))/i.test(doc.title))return fail();
   const current=frame.contentWindow.location.href;
   const updated=readerURL(current);
   if(current!==updated){
    ready=false;frame.hidden=true;status.hidden=false;timer=setTimeout(fail,18000);
    frame.contentWindow.location.replace(updated);return;
   }
   ready=true;status.hidden=true;failure.hidden=true;frame.hidden=false;
   host.querySelector('[data-direct]').href=frame.contentWindow.location.href;
   // A successful original-page load is a visit, never an automatic completion.
   window.dispatchEvent(new CustomEvent('desk:chapter-opened',{detail:{kind:'course',index,href:frame.contentWindow.location.href}}));
   // Same-origin navigation remains inside the original note, including encrypted courses.
   doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented){closeReader();e.preventDefault();}});
   doc.addEventListener('click',e=>{
    const anchor=e.target.closest('a[href]');if(!anchor||anchor.target==='_blank'||e.ctrlKey||e.metaKey)return;
    const url=new URL(anchor.href,frame.contentWindow.location.href);
    const home=new URL('../',location.href),localHome=new URL('../学习笔记_课程总入口.html',location.href),indexHome=new URL('../index.html',location.href);
    if(url.origin===location.origin&&(url.pathname===home.pathname||url.pathname===localHome.pathname||url.pathname===indexHome.pathname)){
     e.preventDefault();closeReader();
    }
   });
   const restored=frame.contentWindow.MochiReadingProgress?.resume();
   const entry=saved.get(index);if(!restored&&entry&&readerURL(entry.href)===frame.contentWindow.location.href){doc.documentElement.getBoundingClientRect();frame.contentWindow.scrollTo({top:entry.scroll,behavior:'instant'});}
   if(phase==='reading'){frame.hidden=false;frame.focus({preventScroll:true});}
   navigation.loaded(doc);
  }catch{fail();}
 });
 frame.addEventListener('error',fail);close.addEventListener('click',closeReader);
 window.addEventListener('pagehide',remember);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)remember();});
 window.addEventListener('mystudy:background',remember);
 host.querySelector('[data-retry]').addEventListener('click',load);
 document.addEventListener('keydown',e=>{
  if(phase==='closed')return;
  if(e.key==='Escape'){closeReader();e.preventDefault();}
  if(e.key==='Tab'&&phase!=='reading'){e.preventDefault();close.focus({preventScroll:true});}
 });
 function open(i,options={}){
  if(phase!=='closed'||!getPaper(i,options.source||'desk'))return;
  freezeView();index=i;source=options.source||'desk';returnFocus=document.activeElement;
  window.MochiReadingProgress?.setActiveCourse(courses[index].href);
  const place=source==='folder'?'活页夹':source==='drawer'?'抽屉':'书桌';close.textContent='← 放回'+place;close.setAttribute('aria-label','合上笔记，放回'+place);
  if(options.resume)saved.set(index,options.resume);
  else {
   const stored=window.MochiReadingProgress?.lastCourse(courses[index].href);
   if(stored)saved.set(index,stored);
  }
  const paper=selected();base=bind(paper);
  phase='opening';busy(true);travel.setTarget(1);
  host.querySelector('[data-title]').textContent=courses[index].title;
  for(const selector of ['[data-direct]','[data-backup]'])host.querySelector(selector).href=courses[index].href;
  host.hidden=false;host.classList.remove('is-readable','is-closing');host.classList.add('is-opening');navigation.reset();page.removeAttribute('style');close.focus({preventScroll:true});
  page.style.width=innerWidth+'px';page.style.height=(innerHeight-host.querySelector('.paper-reader-bar').getBoundingClientRect().height)+'px';
  load();requestFrame();
 }
 function update(dt){
  if(phase==='closed')return;
  if(reduced.matches)travel.finish();else travel.step(dt);
  const paper=selected(),camera=getCamera();if(!paper||!camera)return;
  // Rebind to rebuilt geometry on resize/orientation change, preserving progress.
  if(base.object!==paper)base=bind(paper);
  const t=travel.position,distance=12,forward=new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion);
  // Let cover lettering fade before the document arrives, avoiding doubled text.
  base.veil.material.opacity=THREE.MathUtils.smoothstep(t,.16,.44);
  const up=new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion);
  const end=camera.position.clone().addScaledVector(forward,distance);
  const endRotation=camera.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2));
  const {width,height}=paper.getObjectByName('paper face').geometry.parameters;
  const visibleHeight=2*distance*Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  const endScale=new THREE.Vector3(visibleHeight*camera.aspect/width,1,visibleHeight/height);
  paper.position.copy(base.position).lerp(end,t).addScaledVector(up,Math.sin(t*Math.PI)*1.6);
  paper.quaternion.copy(base.quaternion).slerp(endRotation,t);paper.scale.copy(base.scale).lerp(endScale,t);
  if(phase==='opening'||phase==='closing'){
   // Use the same projected surface in both directions so the page never cuts in.
   paper.updateMatrixWorld(true);
   const sheet=paper.getObjectByName('paper face'),bar=host.querySelector('.paper-reader-bar').getBoundingClientRect().height;
   const corners=[[-width/2,height/2-height*bar/innerHeight],[width/2,height/2-height*bar/innerHeight],[width/2,-height/2],[-width/2,-height/2]].map(([x,y])=>{
    const q=sheet.localToWorld(new THREE.Vector3(x,y,0)).project(camera);return [(q.x+1)*innerWidth/2,(1-q.y)*innerHeight/2];
   });
   page.style.width=innerWidth+'px';page.style.height=(innerHeight-bar)+'px';
   page.style.transform=projectiveTransform(corners,innerWidth,innerHeight-bar);
   const reveal=THREE.MathUtils.smoothstep(t,ready ? .45 : .78,ready ? .88 : 1);
   page.style.opacity=String(phase==='opening'?reveal:Math.min(1,t*3));
  }
  if(!travel.active&&travel.target===1&&phase==='opening'){
   phase='reading';host.classList.remove('is-opening');host.classList.add('is-readable');page.removeAttribute('style');frame.hidden=!ready;if(ready)frame.focus({preventScroll:true});
  }
  if(!travel.active&&travel.target===0){
   paper.position.copy(base.position);paper.quaternion.copy(base.quaternion);paper.scale.copy(base.scale);
   base.veil.material.opacity=0;
   if(paperParent)paperParent.attach(paper);paperParent=null;
   phase='closed';index=-1;base=null;host.hidden=true;busy(false);
   window.MochiReadingProgress?.setActiveCourse(null);
   const focus=returnFocus?.isConnected&&returnFocus!==document.body?returnFocus:document.querySelector('#catalog-toggle');
   focus?.focus({preventScroll:true});
  }
 }
 return {open,update,close:closeReader,get active(){return phase!=='closed';},get moving(){return travel.active;},
  owns:paper=>index>=0&&selected()===paper,
  snapshot:()=>({phase,index,progress:travel.position,ready})};
}

// Homography from a rectangular reading surface to the projected sheet's four corners.
export function projectiveTransform(corners,width,height){
 const rows=[];
 [[0,0],[1,0],[1,1],[0,1]].forEach(([u,v],i)=>{
  const [x,y]=corners[i];rows.push([u,v,1,0,0,0,-x*u,-x*v,x],[0,0,0,u,v,1,-y*u,-y*v,y]);
 });
 for(let col=0;col<8;col++){
  let pivot=col;for(let r=col+1;r<8;r++)if(Math.abs(rows[r][col])>Math.abs(rows[pivot][col]))pivot=r;
  [rows[col],rows[pivot]]=[rows[pivot],rows[col]];const divisor=rows[col][col];
  if(Math.abs(divisor)<1e-9)return 'none';
  for(let j=col;j<9;j++)rows[col][j]/=divisor;
  for(let r=0;r<8;r++)if(r!==col){const factor=rows[r][col];for(let j=col;j<9;j++)rows[r][j]-=factor*rows[col][j];}
 }
 const [a,b,c,d,e,f,g,h]=rows.map(r=>r[8]);
 return `matrix3d(${[a/width,d/width,0,g/width,b/height,e/height,0,h/height,0,0,1,0,c,f,0,1].join(',')})`;
}
