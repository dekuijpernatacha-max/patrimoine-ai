// Patrimoine AI — correctif ciblé V12.1. Compatible avec app-v12.js.
// Ne transmet que des paroles reconnues (ou du silence après une reconnaissance).
const BUILD='V12.1';
let recognizer,loadedModel,seenSpeech=false,busy=false;
const post=(payload)=>self.postMessage(payload);
const status=(message)=>post({status:`Correctif ${BUILD} · ${message}`});
function stats(pcm){let sum=0,peak=0;for(const x of pcm){if(!Number.isFinite(x))throw Error('Échantillons audio invalides (NaN/infini).');sum+=x*x;peak=Math.max(peak,Math.abs(x));}return {rms:Math.sqrt(sum/Math.max(1,pcm.length)),peak};}
const dbfs=(v)=>v>0?`${(20*Math.log10(v)).toFixed(1)} dBFS`:'silence numérique';
function recognizedText(result){
  const r=Array.isArray(result)?result:[result];
  return r.map(x=>{
    const direct=typeof x?.text==='string'?x.text.trim():'';
    if(/\p{L}|\p{N}/u.test(direct))return direct;
    return Array.isArray(x?.chunks)?x.chunks.map(c=>typeof c.text==='string'?c.text:'').join(' ').trim():'';
  }).join(' ').replace(/<\|[^|]*\|>/g,'').trim();
}
function words(text){return /[\p{L}\p{N}]/u.test(text);}
function gainAudio(pcm,s,maxGain=4){
  if(!s.rms||!s.peak||s.rms>=0.04)return pcm;
  const g=Math.min(maxGain,0.04/s.rms,0.95/s.peak);
  return g>1?Float32Array.from(pcm,x=>x*g):pcm;
}
async function load(model){
  if(recognizer&&loadedModel===model)return;
  if(recognizer){await recognizer.dispose();recognizer=null;loadedModel=null;}
  status(`chargement de Whisper ${model}…`);
  const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
  env.allowLocalModels=false;env.useBrowserCache=true;env.backends.onnx.wasm.numThreads=1;
  recognizer=await pipeline('automatic-speech-recognition',`Xenova/whisper-${model}`,{device:'wasm',dtype:'q8',progress_callback:p=>{if(p.status==='progress'&&p.progress!=null)status(`téléchargement ${p.file||''} : ${Math.round(p.progress)} %`);}});
  loadedModel=model;
}
self.onmessage=async({data})=>{
  if(busy)return post({error:'Le moteur a reçu deux segments simultanément.'});
  busy=true;
  try{
    const model=['tiny','base','small','medium'].includes(data.model)?data.model:'tiny';
    const lang=({french:'fr',dutch:'nl',english:'en',fr:'fr',nl:'nl',en:'en'})[data.language];
    if(!lang)throw Error('Langue de transcription non reconnue.');
    const pcm=new Float32Array(data.pcm);
    if(!pcm.length)throw Error('Le lecteur audio a transmis un segment vide.');
    const s=stats(pcm),seconds=(pcm.length/16000).toFixed(1),segment=Number(data.index)+1;
    const diagnostic=`segment ${segment}, ${seconds} s, niveau ${dbfs(s.rms)}, crête ${dbfs(s.peak)}`;
    status(diagnostic);
    // Ne jamais déclarer une transcription complète sans avoir reçu de texte.
    // Le contrat V12 n'envoie pas le nombre total de segments au worker :
    // si le premier segment est entièrement silencieux, arrêter explicitement.
    if(s.peak===0){
      if(!seenSpeech)throw Error(`Aucun signal audio décodé (${diagnostic}). Écoute le début du fichier : s’il contient une voix, le lecteur M4A est en cause. Sinon teste un extrait qui commence par des paroles.`);
      post({text:'',index:data.index,silent:true});return;
    }
    await load(model);
    status(`Whisper ${model} · ${diagnostic}`);
    const base={language:lang,task:'transcribe',do_sample:false};
    let input=data.normalize?gainAudio(pcm,s):pcm;
    let text=recognizedText(await recognizer(input,{...base,return_timestamps:false}));
    if(!words(text)){
      status(`aucun mot au premier essai · nouvelle reconnaissance (${diagnostic})`);
      input=gainAudio(pcm,s,8);
      text=recognizedText(await recognizer(input,{...base,return_timestamps:true}));
    }
    if(!words(text)){
      // Permettre les pauses numériques ou très faibles après une vraie transcription.
      // Sur un signal non silencieux, interrompre pour éviter de perdre des paroles.
      if(seenSpeech&&s.peak<0.0001){post({text:'',index:data.index,silent:true,quiet:true});return;}
      throw Error(`Whisper ${model} n’a reconnu aucun mot après deux essais (${diagnostic}). Essaie Tiny ou Base, et un extrait où la voix est audible. Aucun texte vide n’est validé.`);
    }
    seenSpeech=true;
    post({text,index:data.index,quiet:s.rms<0.002});
  }catch(e){post({error:`${BUILD} — ${e.message||e}`});}
  finally{busy=false;}
};
