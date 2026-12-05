// Local OOXML text extraction. No document is sent to any server.
const decoder=new TextDecoder();
const MAX_XML=16*1024*1024, MAX_TEXT=1000000;
function assert(ok,msg){if(!ok)throw new Error(msg)}
async function openZip(file){
  assert(file.size<=100*1024*1024,'Document trop volumineux (maximum 100 Mo).');
  const start=Math.max(0,file.size-65557),tail=new DataView(await file.slice(start).arrayBuffer());
  let end=-1;for(let i=tail.byteLength-22;i>=0;i--)if(tail.getUint32(i,true)===0x06054b50&&i+22+tail.getUint16(i+20,true)===tail.byteLength){end=i;break;}
  assert(end>=0,'Fichier Office invalide ou endommagé.');
  const count=tail.getUint16(end+10,true),size=tail.getUint32(end+12,true),offset=tail.getUint32(end+16,true);
  assert(tail.getUint16(end+4,true)===0&&tail.getUint16(end+6,true)===0&&count<65535&&size<=MAX_XML&&offset+size<=start+end,'Archive Office non prise en charge.');
  const bytes=new Uint8Array(await file.slice(offset,offset+size).arrayBuffer()),v=new DataView(bytes.buffer),entries=new Map();let p=0;
  for(let i=0;i<count;i++){
    assert(p+46<=size&&v.getUint32(p,true)===0x02014b50,'Répertoire Office invalide.');
    const n=v.getUint16(p+28,true),x=v.getUint16(p+30,true),c=v.getUint16(p+32,true);
    assert(p+46+n+x+c<=size,'Archive Office tronquée.');
    entries.set(decoder.decode(bytes.subarray(p+46,p+46+n)),{flags:v.getUint16(p+8,true),method:v.getUint16(p+10,true),compressed:v.getUint32(p+20,true),length:v.getUint32(p+24,true),offset:v.getUint32(p+42,true)});p+=46+n+x+c;
  }
  return {has:name=>entries.has(name),async xml(name){
    const e=entries.get(name);assert(e,'Élément manquant : '+name);assert(!(e.flags&1)&&e.length<=MAX_XML&&e.compressed<=MAX_XML,'Document protégé ou élément trop volumineux.');
    const head=new DataView(await file.slice(e.offset,e.offset+30).arrayBuffer());assert(head.byteLength===30&&head.getUint32(0,true)===0x04034b50,'Archive Office invalide.');
    const begin=e.offset+30+head.getUint16(26,true)+head.getUint16(28,true);assert(begin+e.compressed<=file.size,'Archive Office tronquée.');
    const part=file.slice(begin,begin+e.compressed);let raw;
    if(e.method===0)raw=new Uint8Array(await part.arrayBuffer());
    else if(e.method===8){let stream;try{stream=part.stream().pipeThrough(new DecompressionStream('deflate-raw'))}catch(_){throw Error('Décompression Office non disponible : mets Safari/iOS à jour.');}
      const reader=stream.getReader(),pieces=[];let total=0;try{while(true){const {value,done}=await reader.read();if(done)break;total+=value.length;assert(total<=e.length&&total<=MAX_XML,'Élément Office trop volumineux.');pieces.push(value)}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
      raw=new Uint8Array(total);let at=0;for(const b of pieces){raw.set(b,at);at+=b.length}
    }else throw Error('Compression Office non prise en charge.');
    assert(raw.length===e.length,'Élément Office incomplet.');const text=decoder.decode(raw);assert(!/<!DOCTYPE/i.test(text),'XML Office non pris en charge.');
    const doc=new DOMParser().parseFromString(text,'application/xml');assert(!doc.getElementsByTagName('parsererror').length,'XML Office invalide.');return doc;
  }};
}
const all=(n,local)=>Array.from(n.getElementsByTagNameNS('*',local));
function paragraphs(doc){return all(doc,'p').map(p=>{let s='';for(const el of p.getElementsByTagName('*')){if(el.localName==='t')s+=el.textContent;else if(el.localName==='tab')s+='\t';else if(el.localName==='br')s+='\n';}return s.trim()}).filter(Boolean).join('\n')}
function path(base,target){if(target.startsWith('/'))return target.slice(1);const items=base.split('/');for(const part of target.split('/')){if(part==='..')items.pop();else if(part&&part!=='.')items.push(part)}return items.join('/')}
export async function extractOffice(file){
 const ext=file.name.split('.').pop().toLowerCase();assert(['docx','pptx'].includes(ext),'Utilise un fichier .docx ou .pptx (pas .doc ou .ppt).');const zip=await openZip(file);let text='',kind;
 if(ext==='docx'){kind='word';text=paragraphs(await zip.xml('word/document.xml'));}
 else {kind='powerpoint';const pres=await zip.xml('ppt/presentation.xml'),rels=await zip.xml('ppt/_rels/presentation.xml.rels');const targets=new Map(all(rels,'Relationship').filter(r=>r.getAttribute('TargetMode')!=='External').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));const slides=all(pres,'sldId');assert(slides.length<=1000,'Présentation trop longue.');let result=[],length=0;
  for(const [i,s] of slides.entries()){const id=Array.from(s.attributes).find(a=>a.localName==='id'&&a.namespaceURI)?.value;const target=targets.get(id);assert(target,'Diapositive introuvable.');const slidePath=path('ppt',target);const content=paragraphs(await zip.xml(slidePath));let block=`## Diapositive ${i+1}\n${content||'[Aucun texte extractible]'}`;
   const parts=slidePath.split('/'),name=parts.pop(),rp=parts.join('/')+'/_rels/'+name+'.rels';if(zip.has(rp)){const sr=await zip.xml(rp);const nr=all(sr,'Relationship').find(r=>r.getAttribute('Type')?.endsWith('/notesSlide')&&r.getAttribute('TargetMode')!=='External');if(nr){const np=path(parts.join('/'),nr.getAttribute('Target'));if(zip.has(np)){const notes=await zip.xml(np);const bodies=all(notes,'sp').filter(sp=>all(sp,'ph').some(ph=>ph.getAttribute('type')==='body'));const nt=bodies.map(paragraphs).filter(Boolean).join('\n');if(nt)block+='\n\nNotes du présentateur :\n'+nt;}}}
   length+=block.length;assert(length<=MAX_TEXT,'Trop de texte pour un seul document.');result.push(block);
  }text=result.join('\n\n');
 }
 assert(text.trim(),'Aucun texte extractible dans ce document.');assert(text.length<=MAX_TEXT,'Trop de texte pour un seul document.');return {name:file.name,text,kind};
}
