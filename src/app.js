(() => {
  'use strict';
  const $=id=>document.getElementById(id), {styles,palettes,prepare,render,canvas}=PrintEngine;
  const paths={
    loop:'M4 11a7 7 0 0 1 12-5l2 2 M18 3v5h-5 M20 13a7 7 0 0 1-12 5l-2-2 M6 21v-5h5',
    control:'M4 7h6m4 0h6M4 17h10m4 0h2 M10 4v6m6 4v6',mute:'M4 9h4l5-4v14l-5-4H4z M17 9l5 6m0-6-5 6',
    sound:'M3 9h4l5-4v14l-5-4H3z M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
    image:'M3 4h18v16H3z M4 17l5-5 4 4 3-3 4 4 M8 8h.01',
    export:'M12 3v12m-4-4 4 4 4-4 M4 16v4h16v-4',expand:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
    shrink:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',prev:'M6 5v14m12-14-9 7 9 7z',next:'M18 5v14M6 5l9 7-9 7z',
    play:'M7 4l13 8-13 8z',pause:'M7 5h3v14H7z M14 5h3v14h-3z',upload:'M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4',
    close:'M6 6l12 12m0-12L6 18'
  };
  const icon=n=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(['play','pause'].includes(n)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[n]+'"/></svg>';
  document.querySelectorAll('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i));
  const pad=n=>String(n).padStart(2,'0');
  const builtin=window.BOTANICA_IMAGES||['assets/lily-side.png','assets/lily-open.png'];
  const assets=[{name:'侧姿百合'},{name:'盛放百合'}];
  const defaults={title:'Prosaic Intelligence',fontSize:78,invert:true,cell:20,contrast:108,grain:3.5,slit:43,rings:false,ink:palettes[0][1],paper:palettes[0][2]};
  const opt={...defaults};
  const steps=[1,2,3,4,5,6,7,8,9,10,11,12,13,13,14,15,16,17,8,14,15,16,17,7,8].map((id,i)=>[id,i<13?0:1]);
  const position=i=>i<25?i:49-i;
  const st={mode:'sequence',i:0,style:1,slot:0,tempo:220,sound:false,playing:false,ready:false};
  const chosen=()=>st.mode==='sequence'?steps[position(st.i)]:[st.style,st.slot];
  const btn=(label,cls)=>{const b=document.createElement('button');b.className=cls;b.type='button';b.setAttribute('aria-label',label);return b;};
  const press=(el,v)=>el.setAttribute('aria-pressed',String(v));
  const loadImage=url=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('无法读取图片，请使用 PNG、JPEG 或 WebP。'));im.src=url;});
  let timerToast;
  function toast(s){$('toast').textContent=s;$('toast').classList.add('on');clearTimeout(timerToast);timerToast=setTimeout(()=>$('toast').classList.remove('on'),2300);}
  function setRange(el){el.style.setProperty('--pct',(100*(+el.value-+el.min)/(+el.max-+el.min))+'%');}
  function draw(target,pair,settings=opt){return render(target,assets[pair[1]].field,pair[0],settings);}
  let lastPreview='',revision=0,raf=0,clockStart=0,player=0,audioCtx;
  const invalidate=()=>{revision++;schedule();};
  function update(){
    if(!st.ready)return;
    const pair=chosen(),[id,slot]=pair,def=styles[id-1],key=revision+'-'+pair;
    if(key!==lastPreview){draw($('art'),pair);lastPreview=key;}
    $('art').setAttribute('aria-label',def[0]+'，'+assets[slot].name);$('capNo').textContent=pad(id);
    $('capTitle').textContent=def[0];$('capEnglish').textContent=def[1].toUpperCase();$('capAsset').textContent='素材 '+(slot?'B':'A')+' · '+assets[slot].name;
    $('algorithm').textContent=def[2]+' · '+def[3];
    press($('sequenceMode'),st.mode==='sequence');press($('singleMode'),st.mode==='single');
    $('now').textContent=(st.i*st.tempo/1000).toFixed(2).padStart(5,'0');
    $('total').textContent=(50*st.tempo/1000).toFixed(2);$('stepCount').textContent=pad(st.i+1)+' / 50';
    $('play').innerHTML=icon(st.playing?'pause':'play');$('play').setAttribute('aria-label',st.playing?'暂停':'播放编舞');
    Array.from($('assets').children).forEach((e,i)=>{e.classList.toggle('active',i===slot);press(e.querySelector('.asset-select'),i===slot);});
    Array.from($('filters').children).forEach((e,i)=>{press(e,i+1===id);});
    Array.from($('timeline').children).forEach((e,i)=>{e.setAttribute('aria-current',String(i===st.i));e.tabIndex=i===st.i?0:-1;});
    Array.from($('palettes').children).forEach((e,i)=>press(e,opt.ink===palettes[i][1]&&opt.paper===palettes[i][2]));
    $('assign').hidden=st.mode!=='single';
    $('assign').textContent='写入第 '+pad(st.i+1)+' 步及其镜像';
    $('ringRow').hidden=id!==6;$('param-slit').hidden=id!==16&&id!==17;
  }
  function schedule(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;update();});}
  function stop(){st.playing=false;cancelAnimationFrame(player);}
  function manual(id,slot){stop();st.mode='single';st.style=id;st.slot=slot;schedule();}
  function seek(i){stop();st.mode='sequence';st.i=(i+50)%50;schedule();}
  function tick(accent){
    if(!audioCtx||audioCtx.state!=='running')return;
    const osc=audioCtx.createOscillator(),gain=audioCtx.createGain(),t=audioCtx.currentTime;
    osc.frequency.value=accent?1100:825;gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.25,t+.001);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.10);osc.connect(gain).connect(audioCtx.destination);osc.start(t);osc.stop(t+.11);
  }
  function play(){
    if(!st.ready)return;
    if(st.playing){stop();schedule();return;}
    st.mode='sequence';st.playing=true;clockStart=performance.now()-st.i*st.tempo;
    if(st.sound){audioCtx?.resume();tick(st.i%5===0);}
    function frame(t){if(!st.playing)return;const i=Math.floor(Math.max(0,t-clockStart)/st.tempo)%50;
      if(i!==st.i){st.i=i;if(st.sound)tick(i%5===0);update();}player=requestAnimationFrame(frame);}
    schedule();player=requestAnimationFrame(frame);
  }
  function timelineLabels(){
    Array.from($('timeline').children).forEach((e,i)=>{const [id,slot]=steps[position(i)],label='第 '+(i+1)+' 步 · '+styles[id-1][0]+' · 素材 '+(slot?'B':'A');e.title=label;e.setAttribute('aria-label',label);});
  }
  const uploadTickets=[0,0];let uploadSlot=0;
  function thumbnail(src){
    const c=canvas(240,85),g=c.getContext('2d');g.drawImage(src.sheet,0,0,960,675,58,0,124,85);
    g.globalCompositeOperation='source-in';g.fillStyle=defaults.ink;g.fillRect(0,0,240,85);g.globalCompositeOperation='destination-over';g.fillStyle=defaults.paper;g.fillRect(0,0,240,85);
    return c.toDataURL();
  }
  function sourceCards(){
    $('assets').replaceChildren();
    assets.forEach((a,i)=>{
      const card=document.createElement('div');card.className='asset';
      const letter=i?'B':'A';
      const view=btn('选用素材 '+letter+' · '+a.name,'asset-select');
      view.title='选用素材 '+letter;const im=new Image();im.src=a.thumb;im.alt='';view.append(im);
      view.onclick=()=>manual(chosen()[0],i);
      const foot=document.createElement('div');foot.className='asset-footer';
      const num=document.createElement('b');num.textContent=letter;const name=document.createElement('span');name.textContent=a.name;name.title=a.name;
      const upload=btn('替换素材 '+letter,'upload');upload.innerHTML=icon('upload');upload.title='上传并替换素材 '+letter;
      upload.onclick=()=>{uploadSlot=i;$('uploadFile').value='';$('uploadFile').click();};
      foot.append(num,name,upload);card.append(view,foot);$('assets').append(card);
    });
  }
  $('uploadFile').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    const slot=uploadSlot,ticket=++uploadTickets[slot],url=URL.createObjectURL(file);
    try{const img=await loadImage(url),field=prepare(img,false);if(ticket!==uploadTickets[slot])return;
      assets[slot]={name:file.name.replace(/\.[^.]+$/,'')||file.name,field,thumb:thumbnail(field)};
      sourceCards();manual(chosen()[0],slot);invalidate();toast('已替换素材 '+(slot?'B':'A'));
    }catch(err){toast(err.message);}finally{URL.revokeObjectURL(url);}
  };
  function createFilters(){
    styles.forEach((def,i)=>{
      const b=btn(pad(i+1)+' '+def[0],'filter-btn');b.title=def[1]+' · '+def[3];b.dataset.family=def[2];
      const im=new Image();im.className='preview-chip';im.alt='';
      const text=document.createElement('span');text.className='chip-text';const n=document.createElement('span');n.className='chip-id';n.textContent=pad(i+1);
      const name=document.createElement('strong');name.textContent=def[0];text.append(n,name);b.append(im,text);
      b.onclick=()=>manual(i+1,chosen()[1]);$('filters').append(b);
    });
    $('family').onchange=()=>{for(const b of $('filters').children)b.hidden=!!$('family').value&&b.dataset.family!==$('family').value;};
  }
  async function previewChips(){
    const c=canvas(320,225),chip=canvas(66,60),ctx=chip.getContext('2d');
    for(let i=0;i<17;i++){
      if(window.BOTANICA_CHIPS){$('filters').children[i].querySelector('img').src=window.BOTANICA_CHIPS[i];continue;}
      const slot=i>=13?1:0;render(c,assets[slot].field,i+1,{...defaults,title:''});
      ctx.drawImage(c,slot?96:91,26,122,110,0,0,66,60);$('filters').children[i].querySelector('img').src=chip.toDataURL('image/png');
      await new Promise(r=>setTimeout(r,0));
    }
  }
  function controls(){
    const ranges=[['cell','网格粒度',6,48,1,' px'],['contrast','墨色对比度',30,180,1,'%'],['grain','纸张颗粒',0,12,.5,'%'],['slit','拉伸采样线',0,100,1,'%']];
    for(const [k,name,min,max,step,unit] of ranges){
      const div=document.createElement('div');div.className='param';div.id='param-'+k;
      const row=document.createElement('div');row.className='control-row';const lab=document.createElement('label');lab.htmlFor=k;lab.textContent=name;
      const out=document.createElement('output');out.htmlFor=k;out.textContent=opt[k]+unit;
      const inp=document.createElement('input');Object.assign(inp,{type:'range',id:k,min,max,step,value:opt[k]});setRange(inp);
      inp.oninput=()=>{opt[k]=+inp.value;out.textContent=inp.value+unit;setRange(inp);invalidate();};row.append(lab,out);div.append(row,inp);$('ranges').append(div);
    }
    palettes.forEach(([name,ink,paper])=>{const b=btn(name,'palette');const sw=document.createElement('i');sw.className='swatch';sw.style.background=ink;b.append(sw,name);
      b.onclick=()=>{opt.ink=ink;opt.paper=paper;$('ink').value=ink;$('paperColor').value=paper;invalidate();};$('palettes').append(b);});
    for(const [k,id] of [['ink','ink'],['paper','paperColor']])$(id).oninput=()=>{opt[k]=$(id).value;invalidate();};
    $('titleText').oninput=e=>{opt.title=e.target.value;invalidate();};
    $('fontSize').oninput=e=>{opt.fontSize=+e.target.value;$('fontOut').textContent=opt.fontSize+' px';setRange(e.target);invalidate();};
    $('invert').onchange=e=>{opt.invert=e.target.checked;invalidate();};$('rings').onchange=e=>{opt.rings=e.target.checked;invalidate();};
    $('tempo').oninput=e=>{st.tempo=+e.target.value;if(st.playing)clockStart=performance.now()-st.i*st.tempo;$('tempoOut').textContent=st.tempo+' ms';setRange(e.target);schedule();};
    setRange($('tempo'));setRange($('fontSize'));
  }
  for(let i=0;i<50;i++){const b=btn('','step');b.onclick=()=>seek(i);$('timeline').append(b);}timelineLabels();
  $('prev').onclick=()=>seek(st.i-1);$('next').onclick=()=>seek(st.i+1);$('play').onclick=play;
  $('sequenceMode').onclick=()=>{seek(st.i);};$('singleMode').onclick=()=>{manual(...chosen());};
  $('assign').onclick=()=>{steps[position(st.i)]=chosen().slice();timelineLabels();seek(st.i);toast('已同步正放与倒放中的对应画面');};
  $('sound').onclick=async()=>{try{if(!st.sound){const AC=window.AudioContext||window.webkitAudioContext;audioCtx=audioCtx||new AC();await audioCtx.resume();}
    st.sound=!st.sound;press($('sound'),st.sound);$('sound').querySelector('[data-i]').innerHTML=icon(st.sound?'sound':'mute');$('sound').title=st.sound?'关闭合成节拍声':'开启合成节拍声';if(st.sound)tick(true);
    }catch{toast('当前浏览器无法播放节拍声');}};
  function enlarge(){const big=$('stage').classList.toggle('enlarged');$('full').innerHTML=icon(big?'shrink':'expand');$('full').title=big?'退出放大（Esc）':'放大画布';$('full').setAttribute('aria-label',$('full').title);}
  $('full').onclick=enlarge;
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&$('stage').classList.contains('enlarged')){enlarge();return;}
    if($('exportDialog').open||e.altKey||e.ctrlKey||e.metaKey||e.target.matches('input,select,textarea,summary'))return;
    if(e.code==='Space'&&!e.target.closest('button')){e.preventDefault();play();}
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seek(st.i+(e.key==='ArrowRight'?1:-1));if(e.target.closest('#timeline'))$('timeline').children[st.i].focus();}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&st.playing){stop();schedule();}});
  let exportKind='video',controller=null,formatTicket=0;
  const resolutionOptions={still:[1280,2560,3840],video:[1280,1920,2560]};
  function option(value,text){const o=document.createElement('option');o.value=value;o.textContent=text;return o;}
  async function exportInfo(){
    const ticket=++formatTicket, w=+$('resolution').value,h=Math.round(w*45/64);
    if(exportKind==='still'){$('exportSpec').textContent='PNG · '+w+' × '+h+' · 无损';return;}
    $('download').disabled=true;const supported=await Film.avcConfig(w,h);
    if(ticket!==formatTicket||!$('exportDialog').open)return;
    const old=$('format').value;$('format').replaceChildren();
    if(supported)$('format').append(option('mp4','MP4 · H.264'));
    $('format').append(option('webm','WebM · VP8'));if(old==='webm')$('format').value=old;
    $('exportSpec').textContent='50 步 × '+st.tempo+' ms · '+(50*st.tempo/1000).toFixed(2)+' s · '+(st.sound?'合成节拍声':'静音');$('download').disabled=false;
  }
  function openExport(kind){
    if(!st.ready)return;stop();schedule();exportKind=kind;const still=kind==='still';
    $('dialogTitle').textContent=still?'导出当前画面':'导出编舞视频';$('exportSummary').textContent=still?styles[chosen()[0]-1][0]+' · '+assets[chosen()[1]].name:'导出时间线上的 25 步正放与 25 步倒放。';
    $('resolution').replaceChildren(...resolutionOptions[kind].map(w=>option(w,w+' × '+w*45/64)));
    $('resolution').value=still?3840:1920;$('format').replaceChildren();$('formatRow').hidden=still;
    $('progress').hidden=true;$('exportStatus').textContent='';$('download').disabled=false;
    $('exportDialog').showModal();exportInfo();
  }
  $('resolution').onchange=exportInfo;$('still').onclick=()=>openExport('still');$('video').onclick=()=>openExport('video');
  $('exportDialog').addEventListener('close',()=>{formatTicket++;controller?.abort();});
  $('abort').onclick=()=>controller?.abort();
  function save(blob,name){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
  $('download').onclick=async()=>{
    if(controller)return;controller=new AbortController();const signal=controller.signal;
    const still=exportKind==='still',w=+$('resolution').value,h=Math.round(w*45/64),format=$('format').value,settings={...opt};
    const lock=v=>{for(const id of ['download','resolution','format'])$(id).disabled=v;$('abort').hidden=!v;};lock(true);
    $('progress').hidden=still;$('progress').value=0;$('exportStatus').textContent='正在生成…';
    try{
      let blob,name;
      if(still){const pair=chosen(),c=canvas(w,h);draw(c,pair,settings);blob=await new Promise((res,rej)=>c.toBlob(x=>x?res(x):rej(Error('PNG 编码失败。')),'image/png'));c.width=c.height=1;name='Botanica-'+pad(pair[0])+'-'+styles[pair[0]-1][0]+'-'+w+'.png';}
      else{const seq=Array.from({length:50},(_,i)=>steps[position(i)].slice());
        blob=await Film.encode({format,w,h,delta:st.tempo,steps:seq,draw:(c,p)=>draw(c,p,settings),sound:st.sound,signal,progress:(i,n)=>{$('progress').value=i/n*100;$('exportStatus').textContent='正在编码 '+i+' / '+n+' 步';}});
        name='Botanica-'+(st.tempo*50/1000).toFixed(2)+'s-'+w+'.'+format;}
      signal.throwIfAborted();save(blob,name);$('exportDialog').close();toast('已生成 '+name);
    }catch(err){$('exportStatus').textContent=signal.aborted?'已取消导出。':'导出失败。'+err.message+(format==='mp4'?' 可切换 WebM 重试。':'');}
    finally{controller=null;lock(false);$('progress').hidden=true;}
  };
  async function start(){try{
    const fields=await Promise.all(builtin.map(async url=>prepare(await loadImage(url),true)));
    fields.forEach((field,i)=>{assets[i].field=field;assets[i].thumb=thumbnail(field);});
    sourceCards();controls();createFilters();st.ready=true;update();await previewChips();
  }catch(err){$('capTitle').textContent='素材加载失败';toast(err.message);}}
  start();
})();
