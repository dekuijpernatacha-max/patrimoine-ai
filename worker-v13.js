import {audioStats} from './quality-v6.js';
let recognizer,loadedModel;
self.onmessage=async({data})=>{try{self.postMessage({status:'Worker Whisper démarré · préparation du modèle…'});
 const model=['tiny','base','small','medium'].includes(data.model)?data.model:'tiny';
 if(!recognizer||loadedModel!==model){if(recognizer)await recognizer.dispose();self.postMessage({status:`Téléchargement / chargement de Whisper ${model}…`});self.postMessage({status:'Chargement de la bibliothèque Transformers.js…'});const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');env.allowLocalModels=false;env.useBrowserCache=true;env.backends.onnx.wasm.numThreads=1;self.postMessage({status:'Initialisation ONNX / téléchargement des poids…'});recognizer=await pipeline('automatic-speech-recognition',`Xenova/whisper-${model}`,{device:'wasm',dtype:'q8',progress_callback:p=>{if(p.status==='progress'&&p.progress!=null)self.postMessage({status:`Téléchargement ${p.file||''} : ${Math.round(p.progress)} %`})}});loadedModel=model;self.postMessage({status:'Modèle Whisper chargé.'});}
 self.postMessage({status:`Whisper ${model} · transcription locale…`});let pcm=new Float32Array(data.pcm);const stats=audioStats(pcm);
 // Only skip exactly silent buffers, not quiet speech. Optional modest gain, never clipping.
 if(stats.peak===0){self.postMessage({text:'',index:data.index,silent:true});return;}
 if(data.normalize&&stats.rms>0&&stats.rms<0.035){const gain=Math.min(4,0.035/stats.rms,0.95/stats.peak);if(gain>1)for(let i=0;i<pcm.length;i++)pcm[i]*=gain;}
 const result=await recognizer(pcm,{language:data.language,task:'transcribe',chunk_length_s:0,do_sample:false});const text=result.text||'';self.postMessage({text,index:data.index,quiet:stats.rms<0.002});
}catch(e){self.postMessage({error:String(e.message||e)})}};
