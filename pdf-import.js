// Local extraction, page by page. Only the library code is downloaded.
const BASE='https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.624/legacy/build/';
let library;
export async function extractPDF(file, progress=()=>{}) {
  if(file.size>80*1024*1024)throw Error('PDF supérieur à 80 Mo : divise-le en plusieurs documents.');
  const pdfjs=await (library ||= import(BASE+'pdf.mjs').catch(e=>{library=null;throw e}));
  pdfjs.GlobalWorkerOptions.workerSrc=BASE+'pdf.worker.mjs';
  const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true,disableFontFace:true});
  task.onPassword=()=>{task.destroy().catch(()=>{});};
  let blocks=[],count=0,chars=0,missing=0;
  try {const pdf=await task.promise;
    if(pdf.numPages>500)throw Error('PDF supérieur à 500 pages : divise-le en plusieurs documents.');
    for(let i=1;i<=pdf.numPages;i++){
      progress(`PDF : page ${i}/${pdf.numPages}`);
      const page=await pdf.getPage(i); let text='';
      const reader=page.streamTextContent().getReader();
      try{while(true){const {value,done}=await reader.read();if(done)break;for(const item of value.items){if(typeof item.str==='string')text+=item.str+(item.hasEOL?'\n':' ');}}}finally{reader.releaseLock();}
      text=text.trim();if(text){count++;chars+=text.length;}else missing++;
      if(chars>1000000)throw Error('Trop de texte pour un seul PDF. Divise-le en plusieurs documents.');
      blocks.push(`## Page ${i}\n${text||'[Aucun texte extractible — image ou page vide]'}`);page.cleanup();
    }
    if(!count)throw Error('PDF sans texte extractible (probablement scanné). OCR non intégré.');
    return {name:file.name,kind:'pdf',text:blocks.join('\n\n'),warning:missing?`${missing} page(s) sans texte extractible`:''};
  }finally{await task.destroy().catch(()=>{});}
}
