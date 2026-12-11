import {decodeDocumentKey} from './crypto.js?v=shared-password-20261211';

const root=new URL('../',import.meta.url);
export const RESOURCES=[
  {id:'bookshelf',label:'我的书架',paths:['bookshelf/books/justice-heart.epub.enc'],magic:'MYBOOK01',aad:'bookshelf/justice-heart/edition-1'},
  {id:'radar-course',label:'加密学习空间',paths:['radar-board/sealed/i.bin','desk-live-preview/course-catalogs/radar-board/sealed/i.bin'],magic:'RADNOTE1',aad:'radar-course-v1/i'},
  {id:'csp-manual',label:'CSP2025T 用户手册',paths:['radar-board/manual/CSP2025T_UM10055_Rev2.0.pdf.enc'],magic:'CSPMENC1'},
  {id:'dsp-textbook',label:'现代数字信号处理教材',paths:['modern-dsp/books/时域离散随机信号处理.pdf.enc','manual-encrypted/时域离散随机信号处理.pdf.enc'],magic:'CSPMENC1'}
];
export async function verifyResource(control,encoded,signal){
  const raw=decodeDocumentKey(encoded);let sealed,plain;
  try{
    const urls=control.paths?control.paths.map(path=>new URL(path,root)): [new URL(control.url,location.href)];
    let response;
    for(const url of urls){
      if(url.origin!==location.origin)throw Error('RESOURCE');
      response=await fetch(url,{cache:'no-store',credentials:'same-origin',signal});
      if(response.ok)break;
      if(response.status!==404)throw Error('RESOURCE');
    }
    if(!response?.ok)throw Error('RESOURCE');
    sealed=new Uint8Array(await response.arrayBuffer());
    if(sealed.length<36||new TextDecoder().decode(sealed.subarray(0,8))!==control.magic)throw Error('RESOURCE');
    const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
    plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:sealed.subarray(8,20),tagLength:128,...(control.aad?{additionalData:new TextEncoder().encode(control.aad)}:{})},key,sealed.subarray(20)));
    if(control.magic==='MYBOOK01'&&(plain[0]!==0x50||plain[1]!==0x4b))throw Error('RESOURCE');
  }finally{raw.fill(0);sealed?.fill(0);plain?.fill(0);}
}
