/* All filters operate on ink coverage. Transparent pixels are paper. */
const PrintEngine = (() => {
  const W = 960, H = 675, U = W / 1280;
  const styles = [
    ['像素张量矩阵','Pixel tensor','机器视觉','逐格采样，标注 0–9 级墨量。'],
    ['四叉树边缘叠印','Quadtree overlay','递归几何','在连续色调上叠印自适应分区边界。'],
    ['四叉树量化色块','Tonal quadtree','递归几何','按区域方差细分，以三阶明暗铺色。'],
    ['有机孢子晕染','Organic spores','复古印刷','在花瓣上生成深浅墨斑与扩散的软边。'],
    ['纯四叉树线框','Quadtree wireframe','递归几何','只绘制有效叶节点的几何边界。'],
    ['四叉树圆堆积','Circle packing','递归几何','把每个叶节点替换为与其相切的圆。'],
    ['半调网点','Halftone dots','复古印刷','以网格平均墨量控制圆点面积。'],
    ['蓝晒原图','Cyanotype','复古印刷','保留连续色调、花瓣纹理与纸张颗粒。'],
    ['细腻像素阶梯','Fine pixelation','机器视觉','小尺度采样，保留轮廓的像素阶梯。'],
    ['拜耳有序抖动','Bayer dithering','复古印刷','用 8 × 8 拜耳矩阵排列二值墨点。'],
    ['垂直扫描线版画','Vertical engraving','复古印刷','竖向刻线随局部明暗连续改变粗细。'],
    ['随机噪点点云','Stochastic stipple','复古印刷','墨量决定落点概率，形成砂粒版画。'],
    ['极简残影过渡','Ghost halftone','数字故障','以低密度浅色网点留出换花间隙。'],
    ['植物志边缘线稿','Botanical etching','机器视觉','Sobel 梯度提取花瓣、叶脉与茎的线条。'],
    ['子像素故障块','Subpixel glitch','数字故障','在粗马赛克中错移并嵌入细碎噪块。'],
    ['垂直像素拉伸','Vertical slit-scan','数字故障','复制采样整行的实色像素，铺满采样线以上的画布。'],
    ['水平像素拉伸','Horizontal slit-scan','数字故障','复制采样整列的实色像素，铺满采样线以左的画布。']
  ];
  const palettes = [
    ['经典钴蓝','#163995','#fcfbf6'],['普鲁士蓝','#173e5a','#edf0e8'],
    ['电光克莱因','#1437d5','#f2f2f8'],['孔雀石绿','#155849','#edf0e4'],
    ['朱砂殷红','#9b2537','#f3ebe0'],['极简碳黑','#292b2c','#f1efe8']
  ];
  const canvas = (w,h) => Object.assign(document.createElement('canvas'),{width:w,height:h});
  const clamp = n => Math.max(0,Math.min(1,n));
  function random(seed) {
    return () => {seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;};
  }
  function prepare(image,builtin) {
    const sheet=canvas(W,H), g=sheet.getContext('2d',{willReadFrequently:true});
    g.fillStyle='white';g.fillRect(0,0,W,H);
    const scale=Math.min(W*(builtin?.74:.92)/image.width,H*(builtin?.81:.90)/image.height);
    const w=image.width*scale,h=image.height*scale;
    g.imageSmoothingQuality='high';
    g.drawImage(image,(builtin?.523:.5)*W-w/2,(builtin?.531:.5)*H-h/2,w,h);
    const img=g.getImageData(0,0,W,H), px=img.data;
    const tone=new Float32Array(W*H), stride=W+1;
    const sum=new Float64Array((W+1)*(H+1)), square=new Float64Array(sum.length);
    for(let y=0;y<H;y++){
      let row=0,sq=0;
      for(let x=0;x<W;x++){
        const k=y*W+x,i=k*4;
        const v=clamp((1-(px[i]*.2126+px[i+1]*.7152+px[i+2]*.0722)/255-.007)/.993);
        tone[k]=v;row+=v;sq+=v*v;
        const p=(y+1)*stride+x+1;
        sum[p]=sum[p-stride]+row;square[p]=square[p-stride]+sq;
        px[i]=px[i+1]=px[i+2]=0;px[i+3]=v*255;
      }
    }
    g.putImageData(img,0,0);
    function area(arr,x,y,size) {
      const x1=Math.max(0,Math.min(W,Math.floor(x))), y1=Math.max(0,Math.min(H,Math.floor(y)));
      const x2=Math.max(x1,Math.min(W,Math.ceil(x+size))), y2=Math.max(y1,Math.min(H,Math.ceil(y+size)));
      return (arr[y2*stride+x2]-arr[y1*stride+x2]-arr[y2*stride+x1]+arr[y1*stride+x1])/Math.max(1,(x2-x1)*(y2-y1));
    }
    return {sheet,tone,mean:(x,y,s)=>area(sum,x,y,s),moment:(x,y,s)=>area(square,x,y,s)};
  }
  const bayer=(()=>{let a=[[0]];while(a.length<8){const n=a.length,b=Array.from({length:n*2},()=>[]);
    for(let y=0;y<2*n;y++)for(let x=0;x<2*n;x++)b[y][x]=a[y%n][x%n]*4+[[0,2],[3,1]][+(y>=n)][+(x>=n)];
    a=b;}return a;})();
  const grain=canvas(192,192);
  {const g=grain.getContext('2d'), im=g.createImageData(192,192), rand=random(808);
    for(let i=0;i<im.data.length;i+=4){const k=rand()>.48?255:0;
      im.data[i]=im.data[i+1]=im.data[i+2]=k;im.data[i+3]=rand()*230;}
    g.putImageData(im,0,0);}
  function titleBounds(g,opt) {
    g.font=opt.fontSize*U+'px "Times New Roman", "Songti SC", SimSun, serif';
    g.textAlign='center';g.textBaseline='alphabetic';
    const m=g.measureText(opt.title);
    const baseline=(H+m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2;
    return {baseline,top:baseline-m.actualBoundingBoxAscent,bottom:baseline+m.actualBoundingBoxDescent};
  }

  // Work in output pixels, after ink, paper and grain have become an opaque print.
  function stretchPrintedLine(out,vertical,percent) {
    const g=out.getContext('2d'), w=out.width, h=out.height;
    const cut=Math.round(((vertical?h:w)-1)*clamp(percent/100));
    if(cut===0)return;
    const band=g.createImageData(vertical?w:cut,vertical?cut:h);
    const pixels=new Uint32Array(band.data.buffer);
    if(vertical){
      const row=new Uint32Array(g.getImageData(0,cut,w,1).data.buffer);
      for(let y=0;y<cut;y++)pixels.set(row,y*w);
    }else{
      const column=new Uint32Array(g.getImageData(cut,0,1,h).data.buffer);
      for(let y=0;y<h;y++)pixels.fill(column[y],y*cut,(y+1)*cut);
    }
    g.putImageData(band,0,0);
  }

  // Choose the opposite palette color on the finished print, including stretched pixels.
  function overprintTitle(out,opt) {
    const g=out.getContext('2d'), sx=out.width/W, sy=out.height/H;
    g.save();g.scale(sx,sy);
    const bounds=titleBounds(g,opt);
    if(!opt.invert){
      g.fillStyle=opt.ink;g.fillText(opt.title,W/2,bounds.baseline,W*.94);
      g.restore();return;
    }
    g.restore();
    const top=Math.max(0,Math.floor(bounds.top*sy)-2);
    const height=Math.min(out.height,Math.ceil(bounds.bottom*sy)+2)-top;
    if(height<=0)return;
    const mask=canvas(out.width,height);
    const mg=mask.getContext('2d',{willReadFrequently:true});
    mg.setTransform(sx,0,0,sy,0,-top);
    titleBounds(mg,opt);
    mg.fillText(opt.title,W/2,bounds.baseline,W*.94);
    const glyphs=mg.getImageData(0,0,mask.width,height).data;
    const band=g.getImageData(0,top,out.width,height), pixels=band.data;
    const rgb=hex=>[1,3,5].map(start=>parseInt(hex.slice(start,start+2),16));
    const ink=rgb(opt.ink),paper=rgb(opt.paper);
    const towardInk=ink.map((value,c)=>value-paper[c]);
    const midpoint=ink.map((value,c)=>(value+paper[c])/2);
    for(let i=0;i<pixels.length;i+=4){
      if(!glyphs[i+3])continue;
      // The sign tells us which of the two palette colors this pixel is closer to.
      const onInk=(pixels[i]-midpoint[0])*towardInk[0]
        +(pixels[i+1]-midpoint[1])*towardInk[1]
        +(pixels[i+2]-midpoint[2])*towardInk[2] > 0;
      const lettering=onInk ? paper : ink;
      const coverage=glyphs[i+3]/255;
      for(let c=0;c<3;c++){
        const before=pixels[i+c];
        pixels[i+c]=before+(lettering[c]-before)*coverage;
      }
    }
    g.putImageData(band,0,top);
  }

  function render(out,src,id,opt) {
    const g=out.getContext('2d'), s=out.width/W, cell=Math.max(3,opt.cell*U);
    const contrast=opt.contrast/100, ink=v=>clamp(v*contrast);
    g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-over';g.globalAlpha=1;
    g.clearRect(0,0,out.width,out.height);g.save();g.scale(s,out.height/H);
    g.fillStyle=g.strokeStyle='#000';g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
    const rand=random(7521+id*71), tone=src.tone;
    const sample=(x,y)=>tone[Math.max(0,Math.min(H-1,Math.floor(y)))*W+Math.max(0,Math.min(W-1,Math.floor(x)))];
    function dot(x,y,r){if(r<=0)return;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();}
    function grid(size,fn) {for(let y=0;y<H;y+=size)for(let x=0;x<W;x+=size){const v=src.mean(x,y,size);if(v>.012)fn(x,y,size,v);}}
    function raster(adjust) {
      const tmp=canvas(W,H), ctx=tmp.getContext('2d'), im=ctx.createImageData(W,H);
      for(let k=0;k<tone.length;k++){im.data[k*4+3]=255*clamp(adjust(tone[k],k));}
      ctx.putImageData(im,0,0);return tmp;
    }
    const original=()=>contrast===1?src.sheet:raster(v=>ink(v));
    function base(){g.globalAlpha=1;g.drawImage(original(),0,0);}
    function tree(x,y,size) {
      if(x>=W||y>=H)return;
      const avg=src.mean(x,y,size);
      if(avg<.001)return;
      const variance=Math.max(0,src.moment(x,y,size)-avg*avg);
      if(size>Math.max(2.3,cell*.34)&&(size>cell*7 || variance>.008)){
        const half=size/2;
        tree(x,y,half);tree(x+half,y,half);tree(x,y+half,half);tree(x+half,y+half,half);return;
      }
      const d=ink(avg);
      if(d<.025)return;
      if(id===2||id===5){
        g.globalAlpha=id===2?.45+.32*d:.28+.65*d;
        g.lineWidth=id===2?.78:.65;g.strokeRect(x,y,size,size);
      } else if(id===3){
        g.globalAlpha=d<.25?.23:d<.61?.57:.96;g.fillRect(x,y,size+.04,size+.04);
      } else {
        g.globalAlpha=.24+.76*d;g.beginPath();g.arc(x+size/2,y+size/2,Math.max(.15,size*.46),0,Math.PI*2);
        if(opt.rings){g.lineWidth=Math.min(1.1,size*.19);g.stroke();}else g.fill();
      }
    }
    switch(id) {
      case 1:
        g.font='bold '+cell*.64+'px Consolas, monospace';g.textAlign='center';g.textBaseline='middle';
        grid(cell,(x,y,z,v)=>{
          const d=ink(v);if(d<.038)return;
          g.globalAlpha=Math.max(.18,Math.round(d*9)/9);g.fillRect(x+.24,y+.24,z-.48,z-.48);
          if(d>.12 && rand()>.25){g.globalCompositeOperation='destination-out';g.globalAlpha=.88;
            g.fillText(String(Math.round(d*9)),x+z/2,y+z*.52);g.globalCompositeOperation='source-over';}
        });break;
      case 2:base();tree(0,0,1024);break;
      case 3:case 5:case 6:tree(0,0,1024);break;
      case 4:{
        g.globalAlpha=.88;g.drawImage(original(),0,0);g.globalAlpha=1;
        for(let i=0;i<540;i++){
          const x=rand()*W,y=rand()*H,d=sample(x,y),radius=cell*(.12+rand()**2*.43);
          if(d<.21||sample(x+radius,y)<.1||sample(x-radius,y)<.1)continue;
          g.globalCompositeOperation=rand()<.22?'destination-out':'source-over';
          const bloom=g.createRadialGradient(x,y,0,x,y,radius);
          bloom.addColorStop(0,'rgba(0,0,0,.81)');bloom.addColorStop(.36,'rgba(0,0,0,.56)');
          bloom.addColorStop(.71,'rgba(0,0,0,.17)');bloom.addColorStop(1,'rgba(0,0,0,0)');
          g.fillStyle=bloom;g.fillRect(x-radius,y-radius,2*radius,2*radius);
        }
        g.fillStyle='#000';g.globalCompositeOperation='source-over';
        break;}
      case 7:case 13:{
        const z=id===13?Math.max(2,cell*.27):Math.max(3,cell*.76);
        grid(z,(x,y,a,v)=>{g.globalAlpha=id===13?.15:.99;
          dot(x+a/2,y+a/2,Math.sqrt(ink(v))*a*(id===13?.18:.50));});break;}
      case 8:case 16:case 17:base();break;
      case 9:grid(Math.max(2,cell*.34),(x,y,z,v)=>{g.globalAlpha=Math.round(ink(v)*16)/16;g.fillRect(x,y,z+.13,z+.13);});break;
      case 10:{
        const z=Math.max(1,Math.round(cell*.14));
        grid(z,(x,y,a,v)=>{if(ink(v)>(bayer[(y/z)%8][(x/z)%8]+.5)/64){g.fillRect(x,y,a,a);}});
        break;}
      case 11:{
        const z=Math.max(2.2,cell*.39), dy=Math.max(.9,z/4);
        for(let x=z/2;x<W;x+=z){let run=[];
          const finish=()=>{if(!run.length)return;g.beginPath();g.moveTo(x-run[0][1],run[0][0]);
            for(const [y,r] of run)g.lineTo(x-r,y);
            for(let j=run.length-1;j>=0;j--)g.lineTo(x+run[j][1],run[j][0]);
            g.closePath();g.fill();run=[];};
          for(let y=0;y<H;y+=dy){const d=ink(sample(x,y));if(d>.025)run.push([y,z*.49*d**.75]);else finish();}finish();}
        break;}
      case 12:{
        const z=Math.max(.78,cell*.105);
        for(let y=0;y<H;y+=z)for(let x=0;x<W;x+=z){const px=x+rand()*z,py=y+rand()*z,d=ink(sample(px,py));
          if(rand()<d){g.globalAlpha=.68+rand()*.32;dot(px,py,z*(.30+rand()*.43));}}
        break;}
      case 14:{
        const a=Math.max(1,Math.round(cell*.09));
        const lines=raster((v,k)=>{const x=k%W,y=Math.floor(k/W);
          if(x<a||y<a||x>=W-a||y>=H-a)return 0;
          const off=a*W;
          const gx=tone[k-off+a]+2*tone[k+a]+tone[k+off+a]-tone[k-off-a]-2*tone[k-a]-tone[k+off-a];
          const gy=tone[k+off-a]+2*tone[k+off]+tone[k+off+a]-tone[k-off-a]-2*tone[k-off]-tone[k-off+a];
          return ink(Math.hypot(gx,gy)*1.32+v*.042);});
        g.drawImage(lines,0,0);break;}
      case 15:grid(cell*.88,(x,y,z,v)=>{
        const d=ink(v);g.globalAlpha=clamp(d*(.43+.62*rand()));g.fillRect(x,y,z+.1,z+.1);
        const count=2+Math.floor(rand()*8);
        for(let i=0;i<count;i++){const a=z*(.05+.24*rand()), dx=(rand()-.5)*z*1.75;
          g.globalAlpha=clamp(d*(.28+.72*rand()));g.fillRect(x+z*.5+dx,y+rand()*z,a,a);}
      });break;
    }
    g.globalAlpha=1;
    const slitScan=id===16||id===17;
    if(opt.title&&!opt.invert&&!slitScan){
      const {baseline}=titleBounds(g,opt);
      g.fillText(opt.title,W/2,baseline,W*.94);
    }
    g.globalCompositeOperation='source-in';g.fillStyle=opt.ink;g.fillRect(0,0,W,H);
    g.globalCompositeOperation='destination-over';g.fillStyle=opt.paper;g.fillRect(0,0,W,H);
    if(opt.grain>0){
      g.globalCompositeOperation='source-over';g.globalAlpha=opt.grain/100;
      g.fillStyle=g.createPattern(grain,'repeat');g.fillRect(0,0,W,H);
    }
    g.restore();
    if(slitScan)stretchPrintedLine(out,id===16,opt.slit);
    if(opt.title&&(opt.invert||slitScan))overprintTitle(out,opt);
    return out;
  }
  return {styles,palettes,prepare,render,canvas};
})();
