export const SAMPLE_RATE=16000;
export const MODES={tiny:{label:'Tiny',step:25,overlap:3},base:{label:'Base',step:25,overlap:3},small:{label:'Small',step:25,overlap:3},medium:{label:'Medium',step:25,overlap:3}};
export function audioStats(pcm){let sum=0,peak=0;for(const x of pcm){if(!Number.isFinite(x)||Math.abs(x)>1.05)throw Error('Échantillon audio invalide.');sum+=x*x;peak=Math.max(peak,Math.abs(x));}return {rms:Math.sqrt(sum/Math.max(1,pcm.length)),peak};}
export function mixWindow(out,buffer,timestamp,start){
 const rate=buffer.sampleRate, channels=Array.from({length:buffer.numberOfChannels},(_,c)=>buffer.getChannelData(c));
 if(!Number.isFinite(rate)||rate<=0||!channels.length||!buffer.length||!Number.isFinite(timestamp))throw Error('Format audio décodé invalide.');
 const first=Math.max(0,Math.ceil((timestamp-start)*SAMPLE_RATE-1e-6));
 const last=Math.min(out.length,Math.ceil((timestamp+buffer.length/rate-start)*SAMPLE_RATE-1e-6));
 for(let i=first;i<last;i++){
  const pos=Math.max(0,(start+i/SAMPLE_RATE-timestamp)*rate);let value=0;
  if(rate>SAMPLE_RATE){ // Average the source interval before downsampling, to reduce aliasing.
   const end=Math.min(buffer.length,pos+rate/SAMPLE_RATE);let weight=0;
   for(let k=Math.floor(pos);k<end&&k<buffer.length;k++){const w=Math.min(end,k+1)-Math.max(pos,k);if(w<=0)continue;for(const ch of channels)value+=ch[k]*w;weight+=w;}
   value=weight?value/(weight*channels.length):0;
  }else{const lo=Math.min(buffer.length-1,Math.floor(pos)),hi=Math.min(buffer.length-1,lo+1),f=pos-Math.floor(pos);for(const ch of channels)value+=ch[lo]*(1-f)+ch[hi]*f;value/=channels.length;}
  out[i]=Math.max(-1,Math.min(1,value));
 }
 return Math.max(0,last-first);
}
export function wavPCM(pcm){const b=new ArrayBuffer(44+pcm.length*2),v=new DataView(b);const s=(offset,t)=>{for(let i=0;i<t.length;i++)v.setUint8(offset+i,t.charCodeAt(i));};s(0,'RIFF');v.setUint32(4,b.byteLength-8,true);s(8,'WAVE');s(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);s(36,'data');v.setUint32(40,pcm.length*2,true);for(let i=0;i<pcm.length;i++)v.setInt16(44+2*i,Math.round(Math.max(-1,Math.min(1,pcm[i]))*(pcm[i]<0?32768:32767)),true);return b;}
export function textOf(result){return (Array.isArray(result)?result:[result]).map(x=>typeof x?.text==='string'&&x.text.trim()?x.text:(x?.chunks||[]).map(c=>c.text||'').join(' ')).join(' ').replace(/<\|[^|]*\|>/g,'').trim();}
export function suspicious(text,seconds){const w=text.toLocaleLowerCase().normalize('NFC').match(/[\p{L}\p{N}]+/gu)||[];if(!w.length)return 'aucun mot';if(w.length>Math.max(12,seconds*7+6))return 'débit de mots anormal';for(let n=1;n<=Math.min(12,Math.floor(w.length/3));n++){for(let i=0;i+3*n<=w.length;i++){let count=1;while(i+(count+1)*n<=w.length&&w.slice(i,i+n).every((x,j)=>x===w[i+count*n+j]))count++;if(count>=4||(count>=3&&n*count>=9))return 'boucle de répétition';}}return '';}
export function normalizePCM(pcm,enabled){const s=audioStats(pcm);if(!enabled||!s.rms||s.rms>=0.02)return pcm;const gain=Math.min(2,0.02/s.rms,0.9/s.peak);return gain>1?Float32Array.from(pcm,x=>x*gain):pcm;}
// Dependency injected so the real worker decision logic can be tested without downloading model weights.
export async function recognizeSegment(pcm,{language,normalize=false},recognizer,notify=()=>{}){const s=audioStats(pcm);if(!pcm.length)throw Error('Segment vide.');if(s.peak===0)return {text:'',silent:true};const seconds=pcm.length/SAMPLE_RATE;const opts={language,task:'transcribe',return_timestamps:false,do_sample:false,max_new_tokens:Math.min(440,Math.max(32,Math.ceil(seconds*10+20)))};let text=textOf(await recognizer(normalizePCM(pcm,normalize),opts));let issue=suspicious(text,seconds);if(issue){notify('Nouvel essai : '+issue);text=textOf(await recognizer(pcm,{...opts,return_timestamps:true}));issue=suspicious(text,seconds);}return issue?{text:'',unreliable:issue}:{text,quiet:s.rms<0.002};}
