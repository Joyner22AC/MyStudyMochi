// Password-encrypted local key envelopes. Original document keys stay unchanged.
export const ITERATIONS = 600000;
const IDS = new Set(['bookshelf', 'radar-course', 'csp-manual', 'dsp-textbook']);
const fields = ['v','id','kdf','iterations','cipher','salt','iv','sealed'].sort().join(',');
const enc = new TextEncoder();

function encode(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function decode(text, length) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9_-]+$/.test(text) || text.length > 128) throw Error('FORMAT');
  const bytes = Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(text.length/4)*4,'=')), c=>c.charCodeAt(0));
  if (bytes.length !== length || encode(bytes) !== text) { bytes.fill(0); throw Error('FORMAT'); }
  return bytes;
}
export function decodeDocumentKey(text) { return decode(text,32); }
function passwordBytes(password) {
  if (typeof password !== 'string' || [...password].length < 12 || [...password].length > 256) throw Error('PASSWORD_LENGTH');
  return enc.encode(password);
}
async function derive(password, salt) {
  const bytes = passwordBytes(password);
  try {
    const source = await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveKey']);
    return await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:ITERATIONS,hash:'SHA-256'},source,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  } finally { bytes.fill(0); }
}
function aad(id) { return enc.encode(`mystudy/local-key/v1/${id}/${ITERATIONS}`); }
export function validateEnvelope(record, id) {
  if (!record || typeof record !== 'object' || Array.isArray(record) || Object.keys(record).sort().join(',') !== fields ||
      record.v !== 1 || !IDS.has(id) || record.id !== id || record.kdf !== 'PBKDF2-SHA256' ||
      record.iterations !== ITERATIONS || record.cipher !== 'AES-256-GCM') throw Error('FORMAT');
  for (const [field, length] of [['salt',16],['iv',12],['sealed',48]]) decode(record[field],length).fill(0);
  return record;
}
export async function sealKey(encoded, password, id) {
  if (!IDS.has(id)) throw Error('FORMAT');
  const raw = decodeDocumentKey(encoded), salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  try {
    const key = await derive(password,salt);
    const sealed = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(id),tagLength:128},key,raw));
    return {v:1,id,kdf:'PBKDF2-SHA256',iterations:ITERATIONS,cipher:'AES-256-GCM',salt:encode(salt),iv:encode(iv),sealed:encode(sealed)};
  } finally { raw.fill(0); }
}
export async function openKey(record, password, id) {
  validateEnvelope(record,id);
  const salt=decode(record.salt,16),iv=decode(record.iv,12),sealed=decode(record.sealed,48);
  let raw;
  try {
    const key=await derive(password,salt);
    raw=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad(id),tagLength:128},key,sealed));
    if(raw.length!==32)throw Error('FORMAT');
    return encode(raw);
  } finally { salt.fill(0);iv.fill(0);sealed.fill(0);raw?.fill(0); }
}
