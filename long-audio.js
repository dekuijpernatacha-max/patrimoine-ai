// AAC in M4A: remux a small interval into a standalone MP4 then decode it with Web Audio.
// This does not depend on WebCodecs AudioDecoder, and never decodes the whole recording.
const URL_LIB='https://cdn.jsdelivr.net/npm/mediabunny@1.65.2/+esm';
export async function openAudioChunks(source){
  const m=await import(URL_LIB);const input=new m.Input({source:new m.BlobSource(source),formats:m.ALL_FORMATS});
  try{const track=await input.getPrimaryAudioTrack();if(!track)throw Error('Piste audio introuvable.');
    const cfg=await track.getDecoderConfig();if(!cfg?.codec?.startsWith('mp4a.'))throw Error('Découpage de secours réservé aux M4A/AAC.');
    const duration=await track.computeDuration();if(!Number.isFinite(duration)||duration<=0)throw Error('Durée invalide.');
    const sink=new m.EncodedPacketSink(track);
    return {duration,dispose:()=>input.dispose(),async read(start,end){
      const first=await sink.getPacket(Math.max(0,start-0.12))||await sink.getFirstPacket();if(!first)throw Error('Paquet audio absent.');
      const target=new m.BufferTarget();const output=new m.Output({format:new m.Mp4OutputFormat({fastStart:'in-memory'}),target});
      const outTrack=new m.EncodedAudioPacketSource('aac');output.addAudioTrack(outTrack);await output.start();let n=0,origin=first.timestamp;
      try{for await(const packet of sink.packets(first,undefined)){
        if(packet.timestamp>=end+0.04)break;
        await outTrack.add(packet.clone({timestamp:Math.max(0,packet.timestamp-origin)}),n++===0?{decoderConfig:cfg}:undefined);
        if(n>5000)throw Error('Segment anormalement volumineux.');
      }if(!n)throw Error('Segment vide.');await output.finalize();}catch(e){try{await output.cancel()}catch(_){}throw e}
      const C=globalThis.AudioContext||globalThis.webkitAudioContext;const ctx=new C({sampleRate:16000});
      try{const buffer=await ctx.decodeAudioData(target.buffer);return {buffer,timestamp:origin};}finally{await ctx.close().catch(()=>{});}
    }};
  }catch(e){input.dispose();throw e}
}
