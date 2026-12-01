/* Constant-hold print frames are encoded once and reused on the return path.
   Both containers use explicit sample times, independent of screen refresh. */
const Film = (() => {
  const utf = s => new TextEncoder().encode(s);
  const join = (...parts) => {
    const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
    let at=0;for(const p of parts){out.set(p,at);at+=p.length;}return out;
  };
  const bytes=(...n)=>Uint8Array.from(n), zeros=n=>new Uint8Array(n);
  const u16=n=>bytes(n>>>8,n);
  const u32=n=>bytes(n>>>24,n>>>16,n>>>8,n);
  const box=(tag,...p)=>{const data=join(...p);return join(u32(data.length+8),utf(tag),data);};
  const full=(tag,flags,...p)=>box(tag,u32(flags),...p);
  const matrix=join(u32(65536),u32(0),u32(0),u32(0),u32(65536),u32(0),u32(0),u32(0),u32(0x40000000));
  function sampleTable(entry,packets,delta,offset,samples) {
    const tail=samples-(packets.length-1)*delta;
    const times=tail===delta?join(u32(1),u32(packets.length),u32(delta)):
      join(u32(2),u32(packets.length-1),u32(delta),u32(1),u32(tail));
    return box('stbl',full('stsd',0,u32(1),entry),full('stts',0,times),
      full('stsc',0,u32(1),u32(1),u32(packets.length),u32(1)),
      full('stsz',0,u32(0),u32(packets.length),...packets.map(p=>u32(p.length))),full('stco',0,u32(1),u32(offset)));
  }
  function track(entry,packets,delta,offset,scale,duration,w,h,audio) {
    const samples=Math.round(scale*duration/1000);
    const tkhd=full('tkhd',7,zeros(8),u32(audio?2:1),u32(0),u32(duration),zeros(8),u16(0),u16(0),u16(audio?256:0),u16(0),matrix,u32(w*65536),u32(h*65536));
    const mediaHeader=full('mdhd',0,zeros(8),u32(scale),u32(samples),u16(0x55c4),u16(0));
    const handler=full('hdlr',0,u32(0),utf(audio?'soun':'vide'),zeros(12),utf(audio?'Beat\0':'Botanica\0'));
    const dinf=box('dinf',full('dref',0,u32(1),full('url ',1)));
    return box('trak',tkhd,box('mdia',mediaHeader,handler,box('minf',audio?full('smhd',0,zeros(4)):full('vmhd',1,zeros(8)),dinf,sampleTable(entry,packets,delta,offset,samples))));
  }
  function mp4(video,config,w,h,delta,audio) {
    const duration=video.length*delta;
    const ftyp=box('ftyp',utf('isom'),u32(512),utf('isomiso2avc1mp41'));
    const avc=box('avc1',zeros(6),u16(1),zeros(16),u16(w),u16(h),u32(0x480000),u32(0x480000),u32(0),u16(1),zeros(32),u16(24),u16(65535),box('avcC',config));
    const offset=ftyp.length+8;
    const vtrack=track(avc,video,delta,offset,1000,duration,w,h,false);
    const dataSize=video.reduce((n,v)=>n+v.length,0);
    let atrack=bytes();
    if(audio.length){
      const desc=(id,data)=>join(bytes(id,data.length),data);
      const aac=desc(3,join(u16(2),bytes(0),desc(4,join(bytes(0x40,0x15),zeros(3),u32(64000),u32(64000),desc(5,bytes(0x11,0x88)))),desc(6,bytes(2))));
      const entry=box('mp4a',zeros(6),u16(1),zeros(8),u16(1),u16(16),zeros(4),u32(48000*65536),full('esds',0,aac));
      atrack=track(entry,audio,1024,offset+dataSize,48000,duration,0,0,true);
    }
    const mvhd=full('mvhd',0,zeros(8),u32(1000),u32(duration),u32(65536),u16(256),zeros(10),matrix,zeros(24),u32(3));
    const mediaHeader=join(u32(8+dataSize+audio.reduce((n,v)=>n+v.length,0)),utf('mdat'));
    return new Blob([ftyp,mediaHeader,...video,...audio,box('moov',mvhd,vtrack,atrack)],{type:'video/mp4'});
  }
  const from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  function beatPackets(bank,duration,delta,tickMs) {
    const normal=bank.normal.map(from64), accent=bank.accent.map(from64), silent=from64(bank.silence);
    const n=Math.ceil(duration/tickMs), result=[];
    for(let i=0;i<n;i++){
      const beat=Math.floor((i+.5)*tickMs/delta), start=Math.round(beat*delta/tickMs);
      const sounds=beat%5===0?accent:normal;
      result.push(sounds[i-start]||silent);
    }return result;
  }
  const uint=n=>n<=255?bytes(n):n<=65535?u16(n):u32(n);
  function vint(n){let size=1;while(n>=2**(7*size)-1)size++;
    const v=new Uint8Array(size);for(let i=size-1;i>=0;i--){v[i]=n%256;n=Math.floor(n/256);}
    v[0]|=1<<(8-size);return v;}
  function elem(id,value){return join(uint(id).slice(id>65535&&id<=0xffffff?1:0),vint(value.length),value);}
  const fields=(id,...vs)=>elem(id,join(...vs));
  const num=(id,n)=>elem(id,uint(n));
  const str=(id,s)=>elem(id,utf(s));
  function webm(frames,w,h,delta,audio) {
    const head=fields(0x1a45dfa3,num(0x4286,1),num(0x42f7,1),num(0x42f2,4),num(0x42f3,8),str(0x4282,'webm'),num(0x4287,4),num(0x4285,2));
    const f64=n=>{const buf=new ArrayBuffer(8);new DataView(buf).setFloat64(0,n);return new Uint8Array(buf);};
    const info=fields(0x1549a966,num(0x2ad7b1,1000000),str(0x4d80,'Botanica'),str(0x5741,'Botanica'),elem(0x4489,f64(frames.length*delta)));
    const video=fields(0xae,num(0xd7,1),num(0x73c5,1),num(0x83,1),num(0x23e383,delta*1000000),str(0x86,'V_VP8'),fields(0xe0,num(0xb0,w),num(0xba,h)));
    const atrack=audio.length?fields(0xae,num(0xd7,2),num(0x73c5,2),num(0x83,2),str(0x86,'A_OPUS'),elem(0x63a2,join(utf('OpusHead'),bytes(1,1,0,0,128,187,0,0,0,0,0))),num(0x56aa,0),num(0x56bb,80000000),fields(0xe1,elem(0xb5,f64(48000)),num(0x9f,1))):bytes();
    const tracks=fields(0x1654ae6b,video,atrack);
    const blocks=[], cues=[];let offset=info.length+tracks.length,ai=0;
    for(let i=0;i<frames.length;i++){
      const start=i*delta, end=start+delta;
      const group=[num(0xe7,start),elem(0xa3,join(bytes(0x81,0,0,128),frames[i]))];
      while(ai<audio.length&&ai*20<end){group.push(elem(0xa3,join(bytes(0x82),u16(ai*20-start),bytes(128),audio[ai++])));}
      const cluster=fields(0x1f43b675,...group);blocks.push(cluster);
      cues.push(fields(0xbb,num(0xb3,start),fields(0xb7,num(0xf7,1),num(0xf1,offset))));offset+=cluster.length;
    }
    const index=fields(0x1c53bb6b,...cues), size=offset+index.length;
    return new Blob([head,uint(0x18538067),vint(size),info,tracks,...blocks,index],{type:'video/webm'});
  }
  async function avcConfig(w,h){
    if(typeof VideoEncoder==='undefined')return null;
    for(const codec of ['avc1.420033','avc1.4d0033','avc1.640033']){
      const cfg={codec,width:w,height:h,bitrate:Math.round(w*h*6),framerate:5,avc:{format:'avc'},latencyMode:'quality'};
      try{if((await VideoEncoder.isConfigSupported(cfg)).supported)return cfg;}catch{}
    }return null;
  }
  async function vp8(canvas){
    const blob=await new Promise((res,rej)=>canvas.toBlob(b=>b?res(b):rej(Error('浏览器未能编码画布。')),'image/webp',.97));
    const data=new Uint8Array(await blob.arrayBuffer()), view=new DataView(data.buffer);
    for(let i=12;i+8<=data.length;){const len=view.getUint32(i+4,true);
      if(String.fromCharCode(...data.subarray(i,i+4))==='VP8 ')return data.slice(i+8,i+8+len);
      i+=8+len+(len%2);}
    throw Error('当前浏览器缺少 WebP 视频帧编码器。');
  }
  async function encode({format,w,h,delta,steps,draw,sound,signal,progress}){
    let encoder,config,description,err;
    const cache=new Map(), packets=[], encoded=new Map();
    const c=PrintEngine.canvas(w,h);
    try{
      if(format==='mp4'){
        config=await avcConfig(w,h);if(!config)throw Error('此尺寸无法使用 H.264，请选择 WebM。');
        encoder=new VideoEncoder({output:(packet,meta)=>{
          if(meta?.decoderConfig?.description)description=new Uint8Array(meta.decoderConfig.description);
          const data=new Uint8Array(packet.byteLength);packet.copyTo(data);encoded.set(packet.timestamp,data);
        },error:e=>{err=e;}});encoder.configure(config);
      }
      for(let i=0;i<steps.length;i++){
        signal.throwIfAborted();
        const step=steps[i], key=Array.isArray(step)?step.join('/'):step;
        let packet=cache.get(key);
        if(!packet){
          draw(c,step);
          if(encoder){
            const ts=i*delta*1000, frame=new VideoFrame(c,{timestamp:ts,duration:delta*1000});
            try{encoder.encode(frame,{keyFrame:true});}finally{frame.close();}
            await encoder.flush();if(err)throw err;packet=encoded.get(ts);
            if(!packet)throw Error('视频编码器没有返回画帧。');
          }else packet=await vp8(c);
          cache.set(key,packet);
        }
        packets.push(packet);progress(i+1,steps.length);
        await new Promise(r=>setTimeout(r,0));
      }
      signal.throwIfAborted();
      const duration=steps.length*delta;
      const audio=sound?beatPackets(BEAT_BANK[format],duration,delta,format==='mp4'?1024/48:20):[];
      if(encoder&&!description)throw Error('未能取得 H.264 编码参数。');
      return format==='mp4'?mp4(packets,description,w,h,delta,audio):webm(packets,w,h,delta,audio);
    }finally{if(encoder&&encoder.state!=='closed')encoder.close();c.width=c.height=1;}
  }
  return {encode,avcConfig};
})();
