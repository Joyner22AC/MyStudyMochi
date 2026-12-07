// The toolbar belongs to the room. Course navigation stays inside the live note.
export function createReaderNavigation({host,frame,getCourse,remember,isReading}) {
 const bar=host.querySelector('.paper-reader-bar');
 const chapters=host.querySelector('[data-chapters]');
 const reveal=host.querySelector('[data-show-menu]');
 const conceal=host.querySelector('[data-hide-menu]');
 let timer=null,hovering=false,detach=()=>{};

 function schedule() {
  clearTimeout(timer);
  if(chapters.hidden)return;
  timer=setTimeout(()=>{
   const keyboardFocus=bar.querySelector(':focus-visible');
   if(hovering||keyboardFocus){schedule();return;}
   hide();
  },4500);
 }
 function show() {
  host.classList.remove('is-menu-hidden');
  bar.inert=false;
  reveal.setAttribute('aria-expanded','true');
  schedule();
 }
 function hide() {
  if(!isReading())return;
  clearTimeout(timer);
  if(bar.contains(document.activeElement))frame.focus({preventScroll:true});
  host.classList.add('is-menu-hidden');
  bar.inert=true;
  reveal.setAttribute('aria-expanded','false');
 }
 function stop() {
  clearTimeout(timer);detach();detach=()=>{};hovering=false;
 }
 function reset() {
  stop();chapters.hidden=true;show();
 }
 function loaded(doc) {
  stop();
  const win=frame.contentWindow;
  const course=new URL(getCourse().href,location.href);
  const courseArticle=doc.querySelector('#course-article');
  const catalogBack=doc.querySelector('#catalog-back');
  const path=url=>url.pathname.replace(/index\.html$/,'').replace(/\/$/,'');
  function refresh() {
   const inPrivateNote=courseArticle&&win.getComputedStyle(courseArticle).display!=='none';
   chapters.hidden=path(new URL(win.location.href))===path(course)&&!inPrivateNote;
   show();
  }
  function back() {
   remember();
   // Use the encrypted course's own back action to keep its in-memory unlock.
   if(catalogBack&&courseArticle&&win.getComputedStyle(courseArticle).display!=='none')catalogBack.click();
   else frame.src=course.href;
  }
  let lastY=win.scrollY,upward=0;
  function scroll() {
   const y=Math.max(0,win.scrollY),delta=y-lastY;
   lastY=y;
   if(delta>0){upward=0;if(y>32)hide();}
   else if(delta<0){upward-=delta;if(upward>70){show();upward=0;}}
  }
  function keys(event) {
   if(event.key==='Tab'&&event.shiftKey&&host.classList.contains('is-menu-hidden'))show();
  }
  chapters.addEventListener('click',back);
  win.addEventListener('scroll',scroll,{passive:true});
  doc.addEventListener('keydown',keys);
  // Encrypted notes change sections without reloading the iframe.
  const observer=new MutationObserver(refresh);
  if(courseArticle)observer.observe(courseArticle,{attributes:true,attributeFilter:['style','hidden','class']});
  detach=()=>{
   chapters.removeEventListener('click',back);
   win.removeEventListener('scroll',scroll);
   doc.removeEventListener('keydown',keys);
   observer.disconnect();
  };
  refresh();
 }
 function revealMenu() {
  show();
  (chapters.hidden?bar.querySelector('[data-close]'):chapters).focus({preventScroll:true});
 }
 reveal.addEventListener('click',revealMenu);
 reveal.addEventListener('focus',revealMenu);
 reveal.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse')show();});
 conceal.addEventListener('click',hide);
 bar.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse')hovering=true;});
 bar.addEventListener('pointerleave',()=>{hovering=false;schedule();});
 bar.addEventListener('focusin',schedule);
 bar.addEventListener('focusout',schedule);
 return {loaded,reset,stop,show};
}
