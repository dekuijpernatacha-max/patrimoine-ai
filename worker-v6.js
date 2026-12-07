// Patrimoine AI V12.2 — reconnaissance expérimentale, contrat V12 inchangé.
const BUILD='V12.2';
let recognizer=null, loaded='', busy=false;
const post=p=>self.postMessage(p);
const status=s=>post({status:`Correctif ${BUILD} · ${s}`});
function stats(pcm){let sum=0,peak=0;for(const x of pcm){if(!Number.isFinite(x)||Math.abs(x)>1.05)throw Error('Signal PCM invalide (valeur non finie ou hors plage).');sum+=x*x;peak=Math.max(peak,Math.abs(x));}return {rms:Math.sqrt(sum/Math.max(1,pcm.length)),peak};}
const dbfs=v=>v>0?`${(20*Math.log10(v)).toFixed(1)} dBFS`:'silence numérique';
function textOf(result){return (Array.isArray(result)?result:[result]).map(x=>typeof x?.text==='string'&&x.text.trim()?x.text:(x?.chunks||[]).map(c=>c.text||'').join(' ')).join(' ').replace(/<\|[^|]*\|>/g,'').trim();}
function tokens(t){return t.toLocaleLowerCase().normalize('NFC').match(/[\p{L}\p{N}]+/gu)||[];}
function suspicious(text,seconds){const w=tokens(text);if(!w.length)return 'aucun mot';if(w.length>Math.max(12,seconds*7+6))return 'débit de mots anormal';for(let n=1;n<=Math.min(12,Math.floor(w.length/3));n++){for(let i=0;i+3*n<=w.length;i++){let count=1;while(i+(count+1)*n<=w.length&&w.slice(i,i+n).every((x,j)=>x===w[i+count*n+j]))count++;if(count>=4||(count>=3&&n*count>=9))return 'boucle de répétition';}}
if(w.length>=15){const pairs=new Map();for(let i=0;i<w.length-2;i++){const k=w.slice(i,i+3).join(' ');pairs.set(k,(pairs.get(k)||0)+1);}if(Math.max(...pairs.values())>=4&&pairs.size/(w.length-2)<0.55)return 'répétitions nombreuses';}return '';}
function normalize(pcm,s){if(!s.rms||!s.peak||s.rms>=0.02)return pcm;const g=Math.min(2,0.02/s.rms,0.90/s.peak);return g>1?Float32Array.from(pcm,x=>x*g):pcm;}
async function load(model,dtype){const key=model+':'+dtype;if(recognizer&&loaded===key)return;if(recognizer){await recognizer.dispose();recognizer=null;loaded='';}const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');env.allowLocalModels=false;env.useBrowserCache=true;env.backends.onnx.wasm.numThreads=1;status(`chargement Whisper ${model} ${dtype}…`);recognizer=await pipeline('automatic-speech-recognition',`Xenova/whisper-${model}`,{device:'wasm',dtype,progress_callback:p=>{if(p.status==='progress'&&p.progress!=null)status(`téléchargement ${p.file||''} : ${Math.round(p.progress)} %`);}});loaded=key;}
self.onmessage=async({data})=>{if(busy)return post({error:'Deux segments simultanés.'});busy=true;try{
 const model=['tiny','base','small','medium'].includes(data.model)?data.model:'base';
 const language=({fr:'french',french:'french',nl:'dutch',dutch:'dutch',en:'english',english:'english'})[data.language];if(!language)throw Error('Langue non reconnue.');
 const pcm=new Float32Array(data.pcm);if(!pcm.length)throw Error('Segment vide.');const s=stats(pcm),seconds=pcm.length/16000;
 const diag=`segment ${Number(data.index)+1}, ${seconds.toFixed(1)} s, RMS ${dbfs(s.rms)}, crête ${dbfs(s.peak)}`;
 if(s.peak===0)throw Error(`Signal entièrement silencieux (${diag}). Impossible de distinguer une pause d’un défaut de décodage. Aucun texte inventé.`);
 // Isolate potential quantization problems on the two lighter models.
 const dtype=['tiny','base'].includes(model)?'fp32':'q8';
 await load(model,dtype);status(`Whisper ${model} ${dtype} · ${diag}`);
 const opts={language,task:'transcribe',do_sample:false,max_new_tokens:Math.min(350,Math.max(48,Math.ceil(seconds*12+20)))};
 const input=data.normalize?normalize(pcm,s):pcm;
 let text=textOf(await recognizer(input,{...opts,return_timestamps:false}));let issue=suspicious(text,seconds);
 if(issue){status(`${issue} · seconde tentative sans amplification, avec horodatage`);text=textOf(await recognizer(pcm,{...opts,return_timestamps:true,no_repeat_ngram_size:4}));issue=suspicious(text,seconds);}
 if(issue)throw Error(`Résultat non fiable : ${issue} après deux essais (${diag}, ${model} ${dtype}). Segment non validé. Essaie un extrait parlant clairement, ou un autre modèle.`);
 post({text,index:data.index,quiet:s.rms<0.002});
 }catch(e){post({error:`${BUILD} — ${e.message||e}`});}finally{busy=false;}};
