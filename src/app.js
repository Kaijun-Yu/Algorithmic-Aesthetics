(() => {
  'use strict';
  const $=id=>document.getElementById(id), {styles,palettes,prepare,render,canvas}=PrintEngine;
  const paths={
    brand:'M3 9c4-1 6-4 9-4s6 3 9 4M3 12c4-1 6-4 9-4s6 3 9 4M3 15c4-1 6-4 9-4s6 3 9 4M5 18c3-1 5-4 7-4s4 3 7 4M9 20l3-3 3 3',
    canvas:'M6 4H4v3m14-3h2v3M6 20H4v-3m14 3h2v-3M8 8h8v8H8z',
    layers:'M3 8l9-4 9 4-9 4zM3 12l9 4 9-4M3 16l9 4 9-4',
    sliders:'M4 6h4m4 0h8M4 12h10m4 0h2M4 18h3m4 0h9M8 4v4m6 2v4m-7 2v4',
    film:'M3 5h18v14H3zM7 5v14M17 5v14M3 10h4m-4 4h4m10-4h4m-4 4h4',
    arrow:'M4 12h16m-6-6 6 6-6 6',
    mute:'M4 9h4l5-4v14l-5-4H4z M17 9l5 6m0-6-5 6',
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
  const examplePhoto=window.BOTANICA_PHOTO||'assets/lily-side.png';
  let photo;
  const defaults={title:'Prosaic Intelligence',fontSize:78,invert:true,cell:20,contrast:108,grain:3.5,slit:43,rings:false,ink:palettes[0][1],paper:palettes[0][2]};
  const opt={...defaults};
  const forward=styles.map((_,i)=>i+1);
  const steps=[...forward,...forward.slice().reverse()];
  const st={i:0,tempo:220,sound:false,playing:false};
  const duration=()=>(steps.length*st.tempo/1000).toFixed(2);
  const btn=(label,cls)=>{const b=document.createElement('button');b.className=cls;b.type='button';b.setAttribute('aria-label',label);return b;};
  const press=(el,v)=>el.setAttribute('aria-pressed',String(v));
  const loadImage=url=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('无法读取图片，请使用 PNG、JPEG 或 WebP。'));im.src=url;});
  let timerToast;
  function toast(s){$('toast').textContent=s;$('toast').classList.add('on');clearTimeout(timerToast);timerToast=setTimeout(()=>$('toast').classList.remove('on'),2300);}
  function setRange(el){el.style.setProperty('--pct',(100*(+el.value-+el.min)/(+el.max-+el.min))+'%');}
  let lastPreview='',revision=0,raf=0,clockStart=0,player=0,audioCtx;
  const invalidate=()=>{revision++;schedule();};
  function update(){
    if(!photo)return;
    const id=steps[st.i],def=styles[id-1],key=revision+'-'+id;
    if(key!==lastPreview){render($('art'),photo.field,id,opt);lastPreview=key;}
    $('art').setAttribute('aria-label',def[0]+'，'+photo.name);$('capNo').textContent=pad(id);
    $('capTitle').textContent=def[0];$('capEnglish').textContent=def[1].toUpperCase();$('capAsset').textContent=photo.name;
    $('capAsset').title=photo.name;$('algorithm').textContent=def[2]+' · '+def[3];
    $('now').textContent=(st.i*st.tempo/1000).toFixed(2).padStart(5,'0');
    $('total').textContent=duration();$('stepCount').textContent=pad(st.i+1)+' / '+steps.length;
    $('play').innerHTML=icon(st.playing?'pause':'play');$('play').setAttribute('aria-label',st.playing?'暂停':'播放正反循环');
    Array.from($('filters').children).forEach((e,i)=>{press(e,i+1===id);});
    Array.from($('timeline').children).forEach((e,i)=>{e.setAttribute('aria-current',String(i===st.i));e.tabIndex=i===st.i?0:-1;});
    Array.from($('palettes').children).forEach((e,i)=>press(e,opt.ink===palettes[i][1]&&opt.paper===palettes[i][2]));
    $('ringRow').hidden=id!==6;$('param-slit').hidden=id!==16&&id!==17;
    $('effectSettings').hidden=![6,16,17].includes(id);
  }
  function schedule(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;update();});}
  function stop(){st.playing=false;cancelAnimationFrame(player);}
  function seek(i){stop();st.i=(i+steps.length)%steps.length;schedule();}
  function tick(accent){
    if(!audioCtx||audioCtx.state!=='running')return;
    const osc=audioCtx.createOscillator(),gain=audioCtx.createGain(),t=audioCtx.currentTime;
    osc.frequency.value=accent?1100:825;gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.25,t+.001);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.10);osc.connect(gain).connect(audioCtx.destination);osc.start(t);osc.stop(t+.11);
  }
  function play(){
    if(!photo)return;
    if(st.playing){stop();schedule();return;}
    st.playing=true;clockStart=performance.now()-st.i*st.tempo;
    if(st.sound){audioCtx?.resume();tick(st.i%5===0);}
    function frame(t){if(!st.playing)return;const i=Math.floor(Math.max(0,t-clockStart)/st.tempo)%steps.length;
      if(i!==st.i){st.i=i;if(st.sound)tick(i%5===0);update();}player=requestAnimationFrame(frame);}
    schedule();player=requestAnimationFrame(frame);
  }
  let photoTicket=0;
  async function setPhoto(url,name,isExample){
    const ticket=++photoTicket;
    try{
      const image=await loadImage(url);
      if(ticket!==photoTicket)return;
      const next={name,field:prepare(image,isExample)};
      photo=next;updateSourcePreview(image);seek(0);revision++;update();
      if(!isExample&&!matchMedia('(prefers-reduced-motion: reduce)').matches)play();
      await previewChips(next);
    }catch(err){
      if(ticket===photoTicket)toast(err.message);
    }
  }
  function updateSourcePreview(image){
    const thumb=canvas(112,84),g=thumb.getContext('2d');
    const scale=Math.min(thumb.width/image.width,thumb.height/image.height);
    const width=image.width*scale,height=image.height*scale;
    g.fillStyle=defaults.paper;
    g.fillRect(0,0,thumb.width,thumb.height);
    g.drawImage(image,(thumb.width-width)/2,(thumb.height-height)/2,width,height);
    $('sourcePreview').src=thumb.toDataURL();
  }
  $('uploadPhoto').onclick=()=>$('uploadFile').click();
  $('uploadFile').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    e.target.value='';
    const url=URL.createObjectURL(file);
    try{await setPhoto(url,file.name,false);}
    finally{URL.revokeObjectURL(url);}
  };
  function createFilters(){
    styles.forEach((def,i)=>{
      const b=btn(pad(i+1)+' '+def[0],'filter-btn');b.title=def[1]+' · '+def[3];b.dataset.family=def[2];
      const im=new Image();im.className='preview-chip';im.alt='';
      const text=document.createElement('span');text.className='chip-text';const n=document.createElement('span');n.className='chip-id';n.textContent=pad(i+1);
      const name=document.createElement('strong');name.textContent=def[0];text.append(n,name);b.append(im,text);
      b.onclick=()=>seek(steps.indexOf(i+1));$('filters').append(b);
    });
    function filterFamily(){
      const family=$('family').value;
      let visible=0;
      for(const b of $('filters').children){
        b.hidden=!!family&&b.dataset.family!==family;
        if(!b.hidden)visible++;
      }
      $('filterCount').textContent=visible;
    }
    $('family').onchange=filterFamily;
    filterFamily();
  }
  async function previewChips(source){
    const chip=canvas(128,90);
    for(const [i,id] of forward.entries()){
      await new Promise(resolve=>setTimeout(resolve,0));
      if(source!==photo)return;
      render(chip,source.field,id,{...defaults,title:''});
      const url=chip.toDataURL();
      $('filters').children[i].querySelector('img').src=url;
      $('timeline').children[i].firstChild.src=url;
      $('timeline').children[steps.length-1-i].firstChild.src=url;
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
    function setColors(ink,paper){
      opt.ink=ink;
      opt.paper=paper;
      $('ink').value=ink;
      $('paperColor').value=paper;
      $('paper').style.backgroundColor=paper;
      invalidate();
    }
    palettes.forEach(([name,ink,paper])=>{
      const b=btn(name,'palette'), sw=document.createElement('i');
      sw.className='swatch';
      sw.style.background=`linear-gradient(90deg, ${ink} 50%, ${paper} 50%)`;
      b.append(sw,name);
      b.onclick=()=>setColors(ink,paper);
      $('palettes').append(b);
    });
    $('ink').oninput=$('paperColor').oninput=()=>setColors($('ink').value,$('paperColor').value);
    setColors(opt.ink,opt.paper);
    $('titleText').oninput=e=>{opt.title=e.target.value;invalidate();};
    $('fontSize').oninput=e=>{opt.fontSize=+e.target.value;$('fontOut').textContent=opt.fontSize+' px';setRange(e.target);invalidate();};
    $('invert').onchange=e=>{opt.invert=e.target.checked;invalidate();};$('rings').onchange=e=>{opt.rings=e.target.checked;invalidate();};
    $('tempo').oninput=e=>{st.tempo=+e.target.value;if(st.playing)clockStart=performance.now()-st.i*st.tempo;$('tempoOut').textContent=st.tempo+' ms';setRange(e.target);schedule();};
    setRange($('tempo'));setRange($('fontSize'));
  }
  steps.forEach((id,i)=>{
    const reverse=i>=forward.length;
    const phase=reverse?'倒序':'正序';
    const label='第 '+(i+1)+' 步 · '+phase+' · '+styles[id-1][0];
    const button=btn(label,'step');
    button.title=label;
    button.dataset.phase=reverse?'reverse':'forward';
    const preview=new Image();
    preview.alt='';
    button.append(preview);
    button.onclick=()=>seek(i);
    $('timeline').append(button);
  });
  $('prev').onclick=()=>seek(st.i-1);$('next').onclick=()=>seek(st.i+1);$('play').onclick=play;
  const panelButtons=[...document.querySelectorAll('[data-panel]')];
  function showPanel(panel){
    $('filterPanel').hidden=panel!=='filters';
    $('settingsPanel').hidden=panel!=='settings';
    for(const button of panelButtons)press(button,button.dataset.panel===panel);
  }
  for(const button of panelButtons){
    button.onclick=()=>{
      showPanel(button.dataset.panel);
      if(button.closest('.rail')){
        const tab=document.querySelector('.panel-tabs [data-panel="'+button.dataset.panel+'"]');
        tab.focus({preventScroll:true});
        tab.scrollIntoView({block:'nearest'});
      }
    };
  }
  $('effectSettings').onclick=()=>{
    showPanel('settings');
    $('textureSettings').open=true;
    (steps[st.i]===6?$('rings'):$('slit')).focus();
  };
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
    $('exportSpec').textContent=steps.length+' 步 × '+st.tempo+' ms · '+duration()+' s · '+(st.sound?'合成节拍声':'静音');$('download').disabled=false;
  }
  function openExport(kind){
    if(!photo)return;stop();schedule();exportKind=kind;const still=kind==='still';
    $('dialogTitle').textContent=still?'导出当前画面':'导出编舞视频';$('exportSummary').textContent=still?styles[steps[st.i]-1][0]+' · '+photo.name:photo.name+' · 17 种滤镜正序、倒序各播放一次。';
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
    const still=exportKind==='still',w=+$('resolution').value,h=Math.round(w*45/64),format=$('format').value,settings={...opt},source=photo.field;
    const lock=v=>{for(const id of ['download','resolution','format'])$(id).disabled=v;$('abort').hidden=!v;};lock(true);
    $('progress').hidden=still;$('progress').value=0;$('exportStatus').textContent='正在生成…';
    try{
      let blob,name;
      if(still){const id=steps[st.i],c=canvas(w,h);render(c,source,id,settings);blob=await new Promise((res,rej)=>c.toBlob(x=>x?res(x):rej(Error('PNG 编码失败。')),'image/png'));c.width=c.height=1;name='Botanica-'+pad(id)+'-'+styles[id-1][0]+'-'+w+'.png';}
      else{
        blob=await Film.encode({format,w,h,delta:st.tempo,steps,draw:(c,id)=>render(c,source,id,settings),sound:st.sound,signal,progress:(i,n)=>{$('progress').value=i/n*100;$('exportStatus').textContent='正在编码 '+i+' / '+n+' 步';}});
        name='Botanica-'+duration()+'s-'+w+'.'+format;}
      signal.throwIfAborted();save(blob,name);$('exportDialog').close();toast('已生成 '+name);
    }catch(err){$('exportStatus').textContent=signal.aborted?'已取消导出。':'导出失败。'+err.message+(format==='mp4'?' 可切换 WebM 重试。':'');}
    finally{controller=null;lock(false);$('progress').hidden=true;}
  };
  controls();
  createFilters();
  setPhoto(examplePhoto,'侧姿百合',true);
})();
