'use strict';
(()=>{
const $=id=>document.getElementById(id),q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const stage=$('stage'),frame=$('canvas'),guide=$('guide'),head=q('header'),live=$('live');
const {facts:F,markup}=ATLAS_STORY,G=EARTH;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad=i=>String(i).padStart(2,'0'),mix=(a,b,t)=>a+(b-a)*t,clamp=x=>Math.max(0,Math.min(1,x));
const ease=t=>t*t*(3-2*t),ramp=(t,a,b)=>ease(clamp((t-a)/(b-a)));
const date=i=>F.periods[i].replace(/(....)(..)/,'$1.$2'),idx=d=>F.periods.indexOf(d);
// Zero-based presentation positions. The timeline inside the dashboard is independent.
const MERGE=17,FAST=18,CASE=19,SUMMARY=33,FREE=34;
const questions=all('#questions li span').map(n=>n.textContent);
const chapters=['开场','算力版图','硬件与应用','席位演变','历史快放','从领先到赶超','格局分化','总结'],starts=[0,2,6,15,17,19,25,33,35];
const section=k=>starts.findLastIndex(x=>x<=k),mode=k=>Math.min(4,section(k));
const sphere=$('sphere'),pins=$('pins'),ctx=pins.getContext('2d'),earth=createEarth(sphere);
const focusColor='#c25a2c',blue='#215da7';
let step=-1,ready=false,waiting=null,token=0,doc,win,side,app,api,parts,chrome,boxes,rail;
let edited=false,restore=null,flight=null,cam,scene,animating=false;
const inside=s=>doc.querySelector(s),list=s=>[...doc.querySelectorAll(s)];
function resize(){document.documentElement.style.setProperty('--fit',Math.min(innerWidth/1600,innerHeight/900))}
resize();addEventListener('resize',resize);
function tween(ms,draw,done,delay=0){
 const id=token,t0=performance.now()+delay;
 if(reduced){draw(1);done?.();return}
 function tick(now){
   if(id!==token)return;
   if(now<t0){requestAnimationFrame(tick);return}
   const t=clamp((now-t0)/ms);draw(t);
   if(t<1)requestAnimationFrame(tick);else done?.();
 }
 requestAnimationFrame(tick);
}
function animate(el,frames,duration=670,delay=0,easing='cubic-bezier(.25,.72,.15,1)',fill='backwards'){
 if(!reduced)el.animate(frames,{duration,delay,easing,fill,id:'story'});
}
function reveal(el,delay=0,duration=670){
 animate(el,[{clipPath:'inset(0 0 101% 0)',translate:'0 17px'},{clipPath:'inset(-5% 0 -8% 0)',translate:'none'}],duration,delay);
}
function visibility(el,show){el.style.visibility=show?'visible':'hidden'}
function clearGuide(){guide.innerHTML='<svg width="1600" height="900" aria-hidden="true"></svg>'}
function svg(tag,attrs){
 const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
 guide.firstChild.append(el);return el;
}
function path(d,color=blue,width=1.65,draw=true){
 const n=svg('path',{d,fill:'none',stroke:color,'stroke-width':width,'stroke-linejoin':'round','stroke-linecap':'round',pathLength:1});
 if(draw)animate(n,[{strokeDasharray:1,strokeDashoffset:1},{strokeDasharray:1,strokeDashoffset:0}],700);
 return n;
}
function dot(x,y,color=blue,r=5){return svg('circle',{cx:x,cy:y,fill:color,r,stroke:'#fff','stroke-width':2})}
function leader(x,y,end,color=blue){
 const d='M'+x+' '+y+'L'+end.join(' ');
 path(d,'#f4f7fb',4);path(d,color);dot(x,y,color);
}
function note(x,y,small,main,sub='',cls='',delay=80){
 const n=document.createElement('div');n.className='note '+cls;
 n.style.left=x+'px';n.style.top=y+'px';
 n.innerHTML=(small?'<small>'+small+'</small>':'')+'<strong>'+main+'</strong>'+(sub?'<p>'+sub+'</p>':'');
 guide.append(n);reveal(n,delay);return n;
}
function bounds(n){
 const r=(typeof n==='string'?inside(n):n).getBoundingClientRect();
 const [l,t,s]=cam;return {x:l+s*r.x,y:t+s*r.y,w:s*r.width,h:s*r.height,cx:l+s*(r.x+r.width/2),cy:t+s*(r.y+r.height/2)};
}
function bracket(n,p=5,color=blue){
 const {x,y,w,h}=bounds(n),a=x-p,b=y-p,W=w+p*2,H=h+p*2,l=Math.min(15,W/2,H/2);
 return path('M'+a+' '+(b+l)+'v-'+l+'h'+l+' M'+(a+W-l)+' '+b+'h'+l+'v'+l+
   ' M'+(a+W)+' '+(b+H-l)+'v'+l+'h-'+l+' M'+(a+l)+' '+(b+H)+'h-'+l+'v-'+l,color,2.5);
}
function intro(k){
 $('cover').style.opacity=1;
 const start=performance.now(),old=scene;
 const title=$('title'),items=all('#questions li'),target=k?'translateY(-174px) scale(.93)':'none';
 $('cover').style.visibility='visible';$('cover').style.opacity='1';$('night').style.opacity=1;
 frame.style.visibility='hidden';visibility(sphere,true);
 if(k)animate(title,[{transform:title.style.transform||'none'},{transform:target}],1550);
 title.style.transform=target;
 items.forEach((el,i)=>{
   el.style.setProperty('--rule',0);visibility(el,k);
   if(k){
     tween(1,()=>el.style.setProperty('--rule',1),null,630+i*930);
     reveal(el,810+i*930,970);
   }
 });
 visibility($('source'),true);
 if(!k){
   reveal(q('h1'),1980,1390);reveal($('mast'),2400,1100);
   all('#facts span').forEach((el,i)=>{
     const b=el.firstChild;b.innerHTML=[...b.textContent].map(c=>'<i>'+c+'</i>').join('');
     reveal(el,3200+i*650,860);
     [...b.children].forEach((n,j)=>animate(n,[{transform:'translateY(115%)'},{transform:'none'}],850,3290+i*650+j*75));
   });
   reveal($('source'),5300);
 }
 const id=token;
 function render(now){
   if(id!==token)return;
   const t=reduced?15000:now-start,f=ramp(t,0,7100),u=ramp(t,0,2500);
   scene=k?{x:mix(old?.x||1130,1230,u),y:427,r:mix(old?.r||389,344,u),
     lon:(old?.lon??50)+t*.0023,tilt:22,age:72,flat:0,day:0}:
     {x:mix(843,1178,ramp(t,0,3000)),y:427,r:mix(216,371,f),lon:14+t*.0042,
      tilt:mix(15,22,f),age:72*clamp((t-700)/8700),flat:0,day:0};
   earth(scene);
   if(!reduced)requestAnimationFrame(render);
 }
 render(start);
}
// Camera poses use stage coordinates. The final pose is measured before transforms,
// so fractional CSS grid columns survive both the pull-back and its reverse.
const large=[0,0,1600/1440],home=[80,0,1];
function target(m){
 const origin=m===4?home:large;
 const panels=boxes.map(({x,y,width:w},i)=>{
   const z=[1.59,1.85,2.24][i];
   if(m===4)return [80+x,y,1];
   if(i+1===m)return [800-w*z/2,[99,103,169][i],z];
   return i===0?[-590,104,1]:i===1?(m<2?[1630,185,1.34]:[485,-539,1.32]):[370,962,1.46];
 });
 return {origin,panels};
}
function pose({origin,panels}){
 cam=origin;
 const [l,t,s]=origin;
 frame.style.transform='translate('+l+'px,'+t+'px) scale('+s+')';
 parts.forEach((el,i)=>{
   const [x,y,z]=panels[i],b=boxes[i];
   el.style.transformOrigin='0 0';
   el.style.transform='translate('+((x-l)/s-b.x)+'px,'+((y-t)/s-b.y)+'px) scale('+z/s+')';
 });
}
function chromeAt(t){
 chrome.forEach((el,i)=>{
   el.style.opacity=t;el.style.transform=['translateY('+(-80*(1-t))+'px)','translateX('+(-260*(1-t))+'px)','translateY('+(98*(1-t))+'px)'][i];
 });
 rail.style.borderColor=t===1?'':'transparent';
}
function rest(m){
 inside('#seat-reading').style.opacity='';
 pose(target(m));chromeAt(+(m===4));
 parts.forEach((el,i)=>{visibility(el,m===4||m===i+1);el.style.opacity='';el.style.clipPath=''});
 inside('.planet').style.opacity=m===1?0:1;
 if(m===4)for(const el of [...chrome,...parts])for(const prop of ['opacity','transform','transformOrigin','visibility'])el.style[prop]='';
}
function blend(a,b,t){return a.map((v,i)=>mix(v,b[i],t))}
function interpolate(a,b,t){return {origin:blend(a.origin,b.origin,t),panels:a.panels.map((p,i)=>blend(p,b.panels[i],t))}}
function screen(n,x,y){
 const m=n.getScreenCTM();return [cam[0]+(x*m.a+y*m.c+m.e)*cam[2],cam[1]+(x*m.b+y*m.d+m.f)*cam[2]];
}
const exampleCell=()=>inside('.original .system[data-rank="'+(api.rank||3)+'"]');
const linked=()=>inside('#parallel .highlight');
function camera(from,m,done){
 if(from<1||m===from){rest(m);done();return}
 const gather=from===3&&m===4,horiz=from===1&&m===2,vert=from===2&&m===3;
 const a=target(from),b=target(m);
 if(vert)inside('#seat-reading').style.opacity=0;
 parts.forEach((n,i)=>visibility(n,from===4||m===4||[from,m].includes(i+1)));
 const middle={origin:large,panels:horiz?[[10,145,1.03],[659,151,1.39],a.panels[2]]:
   vert?[a.panels[0],[428,-96,1.18],[324,366,1.5]]:null};
 const link=horiz||vert?path('',horiz?focusColor:blue,2,false):null;
 const beacon=link?dot(0,0,horiz?focusColor:blue,6):null;
 if(horiz){
   const r=bounds(exampleCell()),s=1.22;
   const zoom=[r.cx+(a.panels[0][0]-r.cx)*s-100,r.cy+(a.panels[0][1]-r.cy)*s,1.59*s];
   middle.zoom=zoom;
 }
 animating=true;
 tween(gather?1840:horiz?2320:vert?1960:1260,t=>{
   let u=ease(t),p=interpolate(a,b,u);
   if(horiz||vert){
     const f=horiz?.56:.48;
     p=t<f?interpolate(a,middle,ramp(t,0,f)):interpolate(middle,b,ramp(t,f,1));
     if(horiz&&t<f){
       const w=ramp(t,0,.19);
       p.panels[0]=blend(blend(a.panels[0],middle.zoom,w),middle.panels[0],ramp(t,.16,f));
     }
   }
   if(gather){
     // As the area chart recedes, bring its two neighbours through the left/top edges.
     const v=ramp(t,0,.94),h=ramp(t,.08,.96);
     p.panels[2]=blend(a.panels[2],b.panels[2],v);
     const [x,y,z]=p.panels[2];
     p.panels[1]=[x,y-boxes[1].height*z-230*(1-h),z];
     p.panels[0]=[x-(boxes[1].x-boxes[0].x)*z-290*(1-h),y-boxes[1].height*z,z];
   }
   pose(p);
   if(vert)inside('#seat-reading').style.opacity=ramp(t,.82,1);
   chromeAt(gather?ramp(t,.59,1):mix(+(from===4),+(m===4),u));
   inside('.planet').style.opacity=from===1?0:m===1?1-u:1;
   if(link){
     const r=bounds(horiz?exampleCell():'#parallel [data-axis="date"] .axis-track');
     if(vert)r.cy=r.y+r.h;
     const dest=horiz?linked():inside('.seat-playhead');
     const end=horiz?dest.getPointAtLength(0):{x:0,y:15};
     const [x,y]=screen(dest,end.x,end.y);
     const mid=(r.cx+x)/2,midY=(r.cy+p.panels[2][1])/2;
     const d='M'+r.cx+' '+r.cy+(horiz?'C'+[mid,r.cy,mid,y,x,y].join(' '):'V'+midY+'H'+x+'V'+y);
     link.setAttribute('d',d);
     const v=ramp(t,.30,.64),at=link.getPointAtLength(link.getTotalLength()*v);
     link.style.strokeDasharray='1';link.style.strokeDashoffset=1-v-ramp(t,.62,.79);
     link.style.opacity=beacon.style.opacity=ramp(t,.26,.39)*(1-ramp(t,.65,.78));
     beacon.setAttribute('cx',at.x);beacon.setAttribute('cy',at.y);
   }
 },()=>{animating=false;rest(m);clearGuide();done()});
}

// Geographic positions and the computed diagram are deliberately separate.
function anchors(progress=0,planes=null,alpha=1,labels=1){
 pins.style.visibility='visible';ctx.setTransform(1.5,0,0,1.5,0,0);ctx.clearRect(0,0,1600,900);
 const offsets={'United States':[-14,-14],China:[-14,30],Japan:[14,-12],Germany:[16,-32]};
 const group=inside('.original .country-fill').parentNode;
 const marked=[];
 G.names.forEach((c,i)=>{
   const [L,B]=G.anchors[i],start=[800+604*L/180,440-302*B/90];
   const [x,y]=progress?blend(start,screen(group,...planes[i].slice(0,2)),progress):start;
   ctx.globalAlpha=alpha;ctx.beginPath();ctx.arc(x,y,offsets[c]?7:4.5,0,7);
   ctx.fillStyle=api.colors[c];ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.8;ctx.stroke();
   if(offsets[c])marked.push([c,x,y]);
 });
 for(const [c,x,y] of marked){
   const [dx,dy]=offsets[c];ctx.globalAlpha=labels*alpha;ctx.textAlign=dx<0?'right':'left';
   ctx.font='600 20px Microsoft YaHei';ctx.lineWidth=4;ctx.strokeStyle='#f4f7fb';ctx.fillStyle='#142c46';
   ctx.strokeText(api.countryName(c),x+dx,y+dy);ctx.fillText(api.countryName(c),x+dx,y+dy);
 }
 ctx.globalAlpha=1;
}
const flat={x:800,y:440,r:366,lon:0,tilt:0,flat:1,age:72,day:1};
function flatten(from){
 rest(1);parts[0].style.opacity=0;
 visibility(sphere,true);const start=scene||flat;
 const finish=()=>{
   scene=flat;earth(flat);anchors();
   note(800,785,'地理锚点','国家或地区的相对地理位置','','line center');
 };
 if(from!==0){finish();return}
 const a=q('#questions li'),h=q('h2'),dx=h.offsetLeft+head.offsetLeft-88-a.lastChild.offsetLeft;
 visibility($('cover'),true);visibility(a,step===2&&$('title').style.transform!=='none');$('cover').style.opacity=1;head.style.opacity=0;
 animate(a,[{transform:'none'},{transform:'translate('+dx+'px,-419px)'}],1150,0,undefined,'both');
 for(const el of [$('title'),$('source'),...all('#questions li').slice(1)])animate(el,[{clipPath:'inset(0)'},{clipPath:'inset(0 100% 0 0)'}],710,0,undefined,'both');
 animating=true;
 tween(4600,t=>{
   const u=ramp(t,0,.33),f=ramp(t,.29,.86),day=ramp(t,.35,.85),out=ramp(t,.21,.28);
   scene={x:mix(start.x,800,u),y:mix(start.y,440,u),r:mix(start.r,349,u),
     lon:mix((start.lon+180)%360-180,0,ramp(t,0,.52)),tilt:mix(start.tilt,0,u),flat:f,day,age:72};
   earth(scene);$('night').style.opacity=1-day;head.style.opacity=out;q('time').style.opacity=ramp(t,.79,.95);
   $('cover').style.opacity=1-out;
   head.style.color=day<.53?'white':'';$('folio').style.color=day<.53?'#f3c88e':'';
   if(t>.8)anchors(0,null,ramp(t,.8,1));
 },()=>{animating=false;visibility($('cover'),false);finish()});
}
function solve(){
 rest(1);earth(flat);visibility(sphere,true);anchors();
 const base=inside('.original .country-fill').parentElement.parentElement;
 const fills=G.names.map(c=>inside('.original .country-fill[data-country="'+c+'"]'));
 const borders=list('.original .country-border'),byName=new Map(borders.map(n=>[n.__data__.country,n]));
 const cells=list('.original .system').map(n=>{
   const b=n.getBBox();return [n,b.x+b.width/2,b.y+b.height/2];
 });
 const other=[inside('.world-title'),inside('.shade-legend'),...list('.original>g,.original>.top-system').filter(n=>n!==base)];
 const saved=[...fills,...borders].map(n=>[n,n.getAttribute('d'),n.getAttribute('fill')]);
 const circle=screen(base,0,0),unit=circle[1]-screen(base,0,-1)[1];
 inside('.viz').style.overflow='visible';
 const enter=cells.map(([n,x,y])=>[n,x,y,Math.hypot(x,y)*.55+(1-x)*.12]);
 const reset=()=>{
   saved.forEach(([el,d,fill])=>{el.setAttribute('d',d);el.setAttribute('fill',fill)});
   for(const [n] of cells)n.removeAttribute('transform');
   for(const n of other)n.style.opacity='';
   inside('.viz').style.overflow='';base.style.transform='';restore=null;
 };
 restore=reset;
 for(const el of other)el.style.opacity=0;
 cells.forEach(([n,x,y])=>n.setAttribute('transform','translate('+x+' '+y+') scale(0)'));
 fills.forEach(n=>n.setAttribute('fill',api.colors[n.dataset.country]));
 const caption=note(800,786,'加权 Voronoi','按 HPL 实测性能分配面积','','center line');
 animating=true;
 tween(6200,t=>{
   const move=ramp(t,0,.28),grow=ramp(t,.21,.41),adjust=ramp(t,.60,.77);
   const pos=ramp(t,.38,.61)*G.adjust+adjust*(G.frames.length-1-G.adjust);
   const i=Math.floor(pos),planes=G.frames[i].map((a,j)=>blend(a,G.frames[Math.ceil(pos)][j],pos-i));
   // One shared set of half-planes. Until contact, grow each cell about its site.
   const scale=1.2-.2*ramp(t,.63,.91);
   base.style.transform='translateY('+((440-circle[1])*(scale-1)/.2/unit*148)+'px) scale('+(148*scale)+')';
   sphere.style.opacity=1-ramp(t,.04,.28);
   anchors(move,planes,1-ramp(t,.38,.52),1-ramp(t,.03,.18));
   if(t<.79)planes.forEach((s,j)=>{
     const poly=api.powerCell(s,planes);
     const d=poly.length?'M'+poly.map(([x,y])=>mix(s[0],x,grow)+','+mix(s[1],y,grow)).join('L')+'Z':'';
     fills[j].setAttribute('d',d);byName.get(G.names[j]).setAttribute('d',d);
   });
   if(t>.75){
     const f=ramp(t,.75,1);
     for(const [n,x,y,delay] of enter){
       const v=ramp(f,delay*.65,delay*.65+.48);
       n.setAttribute('transform','translate('+x*(1-v)+' '+y*(1-v)+') scale('+v+')');
     }
     other.forEach(n=>n.style.opacity=ramp(t,.86,1));
   }
   caption.style.opacity=1-ramp(t,.67,.82);
 },()=>{animating=false;reset();hideEarth();clearGuide();worldNote(3)});
}
function hideEarth(){
 visibility(sphere,false);visibility(pins,false);sphere.style.opacity=1;
}
function worldNote(k){
 const r=bounds(exampleCell()),x=r.cx+.12*r.w,y=r.cy+.04*r.h;
 if(k===3){
   note(83,329,'空间布局','相对地理位置','国家或地区');
   note(1192,499,'单机位置','算力分区内排列','不表示精确经纬度');
 }else if(k===4){
   const [a,b]=screen(inside('.original .country-fill'),-.60,.36);
   leader(a,b,[472,b,396,522,349,522]);
   note(84,422,'面积','HPL 实测性能','Rmax');
   leader(x,y,[1167,y+8,1202,y+8],focusColor);
   note(1221,y-49,'颜色','国家或地区','同色单元属于同一地区','warm');
 }else{
   leader(x,y,[1165,y,1201,y],focusColor);
   bracket('.shade-legend',4);
   note(78,217,'颜色深浅','累计上榜次数','同一地区内，越深越多');
   note(1220,y-43,'单元','单台超级计算机','','warm');
 }
}

function parallel(k){
 const titles=list('#parallel .axis-title');
 if(k<=10){
   const j=k-6,n=linked(),a=titles[j];
   const ends=n.getAttribute('d').split('M').filter(Boolean).map(s=>s.split(/[L,]/).map(Number));
   const lens=ends.map(([x,y,u,v])=>Math.hypot(x-u,y-v));
   const sum=k=>lens.slice(0,k).reduce((x,y)=>x+y,0);
   bracket(a,6);
   const specs=[
    ['年份','上榜期次','一条线对应一台上榜系统，颜色区分国家或地区'],
    ['HPL 实测性能','对数刻度','相同的轴上距离表示相同的倍数'],
    ['整机厂商','制造商类别','同一厂商的连线汇入同一类别'],
    ['整机架构','硬件组织方式','集群、大规模并行等'],
    ['使用领域','系统应用属性','科研、工商业、学术等']
   ];
   note(800,794,...specs[j],'line center warm');
   const mark=dot(0,0,focusColor,6);
   function follow(t){
     const distance=mix(sum(Math.max(0,j-1)),sum(j),ease(t));

     const p=n.getPointAtLength(distance),[x,y]=screen(n,p.x,p.y);
     mark.setAttribute('cx',x);mark.setAttribute('cy',y);
     n.style.clipPath='inset(-20% '+Math.max(0,(ends.at(-1)[2]-p.x-.4)/(ends.at(-1)[2]-ends[0][0])*100)+'% -20% -2%) fill-box';
   }
   follow(0);tween(j?1120:480,follow);
   restore=()=>{n.style.clipPath='';restore=null};

 }else if(k===11){
   list('#pies figure svg').forEach((n,i)=>tween(1,()=>bracket(n,4),null,i*180));
   note(800,793,'全部系统','<em>500</em> 台','环形图表示各类别的台数占比','line center');
 }else if(k===14){
   note(800,793,'恢复全部','<em>'+api.count+'</em> 台','连线与环形图同步更新','line center');
   bracket('#parallel [data-axis="date"] .axis-title',6);
 }else{
   const label=k===12?'科研':'大规模并行';
   bracket('#parallel .category[aria-label="'+label+'"] .block',5);
   note(800,793,k===12?'使用领域 · 科研':'科研 × 大规模并行',
     (k===12?'500':F.research)+' → <em>'+api.count+'</em> 台','浅灰线保留未命中记录','line center');
 }
}
function seats(k){
 if(k===15){
   note(800,103,'色带 · 国家或地区','厚度表示上榜台数','每期合计 500 台','center line');
   note(800,763,'横轴','榜单期次','1993.06—2026.11','line center');
   bracket('.seat-key',5);return;
 }
 const start=idx('201911'),end=idx('202111');
 const marker=inside('.seat-playhead');
 const label=note(800,105,'时间观察线','读取当期席位构成','','center line');
 note(800,760,'沿横轴移动','每期合计 500 台','','line center');
 let read=-1;
 const finish=()=>{api.instant(()=>setDate(end));api.readSeats(end);restore=null};
 restore=finish;
 // No single-country narrative here. The same marker samples both original readings.
 tween(3450,t=>{
   const v=mix(start,end,ease(t)),i=Math.round(v);
   if(i!==read){api.readSeats(i);read=i;q('time').textContent=date(i)}
   marker.setAttribute('transform','translate('+(47+883*v/67)+',0)');
 },()=>{finish();bracket('#seat-reading',4);label.querySelector('strong').textContent='实线标示当前期次'});
}
function setDate(i){
 const el=inside('#edition');if(+el.value===i)return;
 el.value=i;el.dispatchEvent(new win.Event('change',{bubbles:true}));
}
const milestones=[
 '200911','200911','201506','201511','201606','201606','201911',
 '201911','201911','201911','202411','202411','202411','202411'
];
const stops=k=>idx(milestones[k-CASE]||'202411');
function configure(k,old){
 app.stop();api.hide();app.hoverWorld(null);
 const paired=k>=CASE&&k<SUMMARY,trace=k>=5&&k<=10;
 const research=k===12||k===13,mpp=k===13;
 const advance=paired&&k>CASE&&old===k-1&&stops(k-1)<stops(k);
 const d=k<MERGE?idx('201911'):k===MERGE?0:k===FAST?67:advance?stops(k-1):stops(k);
 if(api.pinned&&(!trace||d!==api.current||api.rank!==3))app.choose(null);
 if(edited||!paired&&!api.all){
   side.getElementById('resetFilters').click();
   if(side.getElementById('countrySort').textContent.endsWith('↑'))side.getElementById('countrySort').click();
   side.getElementById('countries').scrollTop=0;
   if(!side.getElementById('layer').checked)side.getElementById('layer').click();
   side.getElementById('records').open=false;edited=false;
 }
 const pick=(label,on)=>{
   const n=inside('#parallel .category[aria-label="'+label+'"]');
   if(n.classList.contains('picked')!==on)n.dispatchEvent(new win.MouseEvent('click',{bubbles:true}));
 };
 if(!research)pick('科研',false);
 if(!mpp)pick('大规模并行',false);
 if(k!==MERGE&&k!==FAST)api.instant(()=>setDate(d));
 if(paired&&!api.pair){
   // "清空" only clears countries present in this edition. Clear dormant keys too.
   side.getElementById('clearShown').click();api.clearHiddenCountries();
   for(const c of ['美国','中国'])side.querySelector('[aria-label="选择 '+c+'"]').click();
 }
 if(research)pick('科研',true);
 if(mpp)pick('大规模并行',true);
 if(trace&&api.rank!==3)app.choose(inside('.original .system[data-rank="3"]').__data__);
 if(k===15||k===16){api.point(d);api.readSeats(d)}
 return d;
}
function interactive(on){
 frame.inert=!on;
 if(!on&&document.activeElement===frame)frame.blur();
}
function caption(html){live.innerHTML=html;reveal(live,20,620)}

// Live annotations share the chart's scales, node data and colour palette.
const CN='China',US='United States';
const china=v=>'<em class="warm">'+v+'</em>',usa=v=>'<em>'+v+'</em>';
const stamp=$('caseTitle');
let effects=[],highlighted=false;
function resetFocus(){
 effects.forEach(a=>a.cancel());effects=[];
 if(highlighted){api.spotlight(null);highlighted=false}
 clearGuide();
}
function spot(predicate){
 api.spotlight(predicate);highlighted=true;
}
function titleAt(i,text){
 stamp.innerHTML='<time>'+date(i)+'</time><span>'+text+'</span>';
}
function compare(i){
 const {china:c,us:u}=F.pair[i];
 return '<span>'+china('中国')+'　'+c.n+' 台　'+china(c.share+'%')+'</span><small>占全榜 Rmax</small><span>'+usa('美国')+'　'+u.n+' 台　'+usa(u.share+'%')+'</span>';
}
function outline(n,color,width,delay=0){
 // The chart stylesheet sets stroke !important. Override that property only
 // during this annotation, then restore the exact original inline declaration.
 const prev=n.style.getPropertyValue('stroke'),priority=n.style.getPropertyPriority('stroke');
 n.style.setProperty('stroke',color,'important');
 const style={strokeWidth:width+'px',strokeLinejoin:'round'};
 const a=n.animate([{...style,strokeOpacity:.18},{...style,strokeOpacity:1}],
  {duration:reduced?0:450,delay:reduced?0:delay,fill:'forwards',easing:'ease-out'});
 effects.push({cancel(){a.cancel();n.style.setProperty('stroke',prev,priority)}});
}
function countries(...keys){
 for(const n of list('.original .country-border')){
   const c=n.__data__.country;
   if(keys.includes(c))outline(n,api.colors[c],2.3/148);
 }
}
function machines(predicate){
 spot(predicate);
 for(const n of list('.original .system')){
   const row=n.__data__;
   if(!predicate(row))continue;
   outline(n,'#142c49',2.1/148,110);
   const r=bounds(n);
   if(Math.min(r.w,r.h)<15){
     const ring=svg('circle',{cx:r.cx,cy:r.cy,r:9,stroke:api.colors[row.country],fill:'none','stroke-width':1.7});
     animate(ring,[{r:'18px',opacity:0},{r:'9px',opacity:1}],620);
   }
 }
}
function category(label,color){
 const n=inside('#parallel .category[aria-label="'+label+'"] .block');
 if(n)bracket(n,3,color);
}
function after(ms,fn){
 const epoch=token;
 tween(1,()=>{if(epoch===token&&!edited)fn()},null,ms);
}
// The two bands occupy the upper and lower edges of the original stack. Place
// both indicators on those actual boundaries, including during sub-period motion.
function seatPins(both=true){
 const chart=inside('#area-chart'),bottom=+inside('.seat-playhead line').getAttribute('y2');
 const [x0,y0]=screen(chart,47,17),[x1,y1]=screen(chart,930,bottom);
 const markers=(both?[CN,US]:[CN]).map(country=>{
   const color=api.colors[country];
   const point=dot(0,0,color,4.8),tick=path('',color,2,false);
   return {country,point,tick};
 });
 return phase=>{
   const x=mix(x0,x1,phase/(F.periods.length-1)),i=Math.floor(phase),j=Math.ceil(phase);
   for(const {country,point,tick} of markers){
     const key=country===CN?'china':'us';
     const v=mix(F.pair[i][key].n,F.pair[j][key].n,phase-i)/500;
     const y=mix(y0,y1,country===CN?v:1-v);
     point.setAttribute('cx',x);point.setAttribute('cy',y);
     tick.setAttribute('d','M'+(x-9)+' '+y+'h18');
   }
 };
}
function readAt(k,i){
 const {china:c,us:u}=F.pair[i];
 if(k===22)return '<b>'+china('中国')+'</b><span>上榜 '+c.n+' 台</span><span>集群 '+c.cluster+' 台</span><span>工商业 '+c.industry+' 台</span>';
 if(k===29)return '<span>'+china('中国')+'　'+c.n+' 台</span><small>上榜席位</small><span>'+usa('美国')+'　'+u.n+' 台</span>';
 return compare(i);
}
const topics=['中美席位与算力','美国上榜系统','中美席位与算力','中国上榜系统','中国首次在两项指标上领先美国',
 '中国上榜系统','中国席位达到峰值','中美算力对比','中美使用领域','高性能系统','中美席位变化','中国上榜系统','申报背景','榜单覆盖范围'];
function settle(k){
 const i=stops(k),{china:c,us:u}=F.pair[i];
 resetFocus();titleAt(i,topics[k-CASE]);
 const pair=()=>{seatPins()(i);caption(compare(i));after(920,()=>countries(CN,US))};
 if(k===19||k===23){
   pair();
   if(k===19){
     for(const name of ['美国','中国'])bracket(side.querySelector('[aria-label="选择 '+name+'"]'),4,name==='美国'?blue:focusColor);
   }
 }else if(k===20){
   const vendors=['Hewlett-Packard','IBM'];
   spot(s=>s.country===US&&vendors.includes(s.vendor));
   vendors.forEach(n=>category(n,blue));
   caption('<span>惠普 '+usa(u.hp)+' 台 · IBM '+usa(u.ibm)+' 台</span><span>集群 '+usa(u.cluster)+' 台</span><span>工商业 '+usa(u.industry)+' 台</span>');
   after(2400,()=>{resetFocus();spot(s=>s.country===US&&s.architecture==='Cluster');category('集群',blue)});
   after(4500,()=>{resetFocus();spot(s=>s.country===US&&s.segment==='Industry');category('工商业',blue)});
 }else if(k===21){
   seatPins()(i);countries(CN);caption(readAt(22,i));
 }else if(k===22){
   const prev=F.pair[i-1].china;
   const change=(a,b,unit=' 台')=>a+' → '+china(b)+unit;
   caption('<span>中国上榜　'+change(prev.n,c.n)+'</span><span>集群　'+change(prev.cluster,c.cluster)+'</span><span>工商业　'+change(prev.industry,c.industry)+'</span><span>全榜算力份额　'+change(prev.share+'%',c.share+'%','')+'</span>');
   seatPins(false)(i);countries(CN);
   category('集群',focusColor);category('工商业',focusColor);
   spot(s=>s.country===CN&&s.architecture==='Cluster');
   after(3400,()=>{
     resetFocus();bracket('#parallel [data-axis="vendor"] .axis-title',4,focusColor);
     spot(s=>s.country===CN&&['Sugon','Lenovo','Inspur'].includes(s.vendor));
     caption('<b>中国 · 整机厂商</b><span>曙光 '+china(c.sugon)+' 台</span><span>联想 '+china(c.lenovo)+' 台</span><span>浪潮 '+china(c.inspur)+' 台</span>');
   });
 }else if(k===24){
   category('集群',focusColor);spot(s=>s.country===CN&&s.architecture==='Cluster');
   caption('<span>中国 '+c.n+' 台系统中，'+china(c.cluster+' 台')+' 采用集群架构</span>');
   after(2150,()=>{
     resetFocus();category('大规模并行',focusColor);
     machines(s=>s.country===CN&&s.architecture==='MPP');
     caption('<b>'+china(c.mpp+' 台')+' 大规模并行系统</b><span>占中国当期上榜算力的 '+china(c.mppShare+'%')+'</span>');
   });
 }else if(k===25){
   seatPins(false)(i);countries(CN);
   caption('<b>'+china('中国 '+c.n+' 台')+'</b><span>高性能计算能力提升与超算建设规模扩大</span>');
 }else if(k===26){
   seatPins()(i);countries(CN,US);
   caption('<span>'+china('中国')+'　'+c.n+' 台　'+china(c.share+'%')+'</span><small>全榜算力份额</small><span>'+usa('美国')+'　'+u.n+' 台　'+usa(u.share+'%')+'</span>');
 }else if(k===27){
   caption('<span>'+china('中国')+'　工商业 '+china(c.industry)+' 台</span><span>'+usa('美国')+'　科研 '+usa(u.research)+' 台</span>');
   category('工商业',focusColor);spot(s=>s.country===CN&&s.segment==='Industry');
   after(1750,()=>{resetFocus();category('科研',blue);spot(s=>s.country===US&&s.segment==='Research')});
 }else if(k===28){
   const axis=api.axis('rmax'),svgEl=inside('#parallel');
   const [x,y]=screen(svgEl,axis.x,axis.scale(10)),[,top]=screen(svgEl,axis.x,axis.scale.range()[1]);
   path('M'+(x-13)+' '+top+'h26v'+(y-top)+'h-26Z',blue,1.7);
   machines(s=>(s.country===CN||s.country===US)&&s.rmax>=10);
   caption('<b>≥ 10 PFlop/s</b><span>'+china('中国 '+c.high+' 台')+'　'+usa('美国 '+u.high+' 台')+'</span>');
   after(2750,()=>titleAt(i,'美国达到该性能门槛的系统更多'));
 }else if(k===29){
   seatPins(false)(i);countries(CN);
   caption('<b>中国上榜席位</b><span>2019.11　'+china(F.pair[idx('201911')].china.n+' 台')+'　→　2024.11　'+china(c.n+' 台')+'</span>');
 }else if(k===30){
   const sequence=F.pair.slice(i-3,i+1).map(p=>p.china.n);
   const band=inside('#area-chart'),base=+inside('.seat-playhead line').getAttribute('y2');
   sequence.forEach((v,j)=>{
     const [x,y]=screen(band,47+883*(i-3+j)/67,17+(base-17)*v/500);
     const pin=dot(x,y,focusColor,3.45);
     animate(pin,[{opacity:0},{opacity:1}],380,j*320);
   });
   caption('<span>2023.06 至 2024.11</span><b>'+sequence.join(' → ')+' 台</b><span>连续三期新增上榜系统 '+china('0 台')+'</span>');
 }else if(k===31){
   seatPins(false)(i);
   caption('<b>技术出口限制背景下，新系统申报一度减少，既有系统陆续退出榜单</b>');
 }else if(k===32){
   caption('<b>榜单席位减少并不直接代表实际算力下降。</b>');
 }
 interactive(true);
}
// Analysis runs the dashboard's normal morph for every edition, leaving more
// than its 350 ms transition window between updates. The original rail and seat
// cursor interpolate continuously. Only the 68-edition montage uses fast().
function analyse(k){
 const start=api.current,end=stops(k);
 if(start===end||reduced){
   api.instant(()=>setDate(end));settle(k);return;
 }
 const offsets=[0];
 for(let i=start+1;i<=end;i++){
   const duration=k===21?440:k===25?680:k===29?(i>=idx('202311')?1030:510):1210;
   offsets.push(offsets.at(-1)+duration);
 }
 const movePins=seatPins(k!==22&&k!==29);
 let last=start,origin=null;
 const epoch=token;
 api.start();animating=true;
 const finish=()=>{
   animating=false;api.finish();restore=null;
 };
 restore=finish;
 function frameAt(now){
   if(epoch!==token)return;
   origin??=now;
   const elapsed=now-origin;
   let j=0;
   while(j<offsets.length-2&&elapsed>=offsets[j+1])j++;
   const local=clamp((elapsed-offsets[j])/(offsets[j+1]-offsets[j]));
   const phase=start+j+(offsets.length===2?ease(local):local);
   const next=Math.min(last+1,Math.round(phase));
   if(next!==last){setDate(next);last=next}
   const drawn=Math.min(phase,last+.5);
   api.point(drawn);movePins(drawn);
   if(stamp.dataset.period!==String(last)){
     stamp.dataset.period=last;
     titleAt(last,k===22?'中国上榜系统':k===29?'中美席位变化':'中美席位与算力');
     live.innerHTML=readAt(k,last);
   }
   if(elapsed>=offsets.at(-1)&&last===end){
     finish();tween(1,()=>settle(k),null,180);
   }else requestAnimationFrame(frameAt);
 }
 delete stamp.dataset.period;frameAt(performance.now());
}
function closing(k){
 interactive(true);
 if(k===SUMMARY){
   caption('<b class="sum">算力分布 · 硬件特征 · 竞争格局</b>');
   parts.forEach((panel,j)=>after(j*1150,()=>{
     clearGuide();bracket(panel,3);
   }));
   after(3580,clearGuide);
 }else{
   frame.focus();stage.classList.remove('tools-on');
 }
}
function buttons(){
 $('pause').hidden=$('skip').hidden=!flight;
 $('pause').textContent=flight?.paused?'继续':'暂停';
 $('replay').hidden=step!==FAST;
 $('next').disabled=step===FREE;$('prev').disabled=!step;
}
function stopFast(){
 if(!flight)return;
 cancelAnimationFrame(flight.raf);flight=null;api.finish();buttons();
}
function playFast(){
 interactive(false);api.start();api.fast(0);
 const f=flight={paused:false,start:null,elapsed:0,steps:[0],frames:[],sync:[],costs:[],index:0};
 buttons();
 const stamp=i=>{const [a,b,c,d,e,g,j]=api.test();if(i!==a||a!==b||b!==c||c!==d||!e||!g||!j)f.sync.push(i)};
 stamp(0);
 const finish=skip=>{
   if(f!==flight)return;
   if(skip)api.fast(67);
   const ms=f.start===null?0:performance.now()-f.start,sorted=f.frames.slice().sort((a,b)=>a-b);
   const result={duration:ms,elapsed:f.elapsed,skip,indices:f.steps,syncErrors:f.sync,frames:f.frames.length,
     worstFrame:Math.max(...sorted),p95:sorted[Math.floor(sorted.length*.95)],maxUpdate:Math.max(...f.costs)};
   window.historyReport=result;console.info('TOP500 fast playback',JSON.stringify(result));
   stopFast();interactive(true);
   caption('<b>2026.11</b> 第 68 期　·　500 台系统');
 };
 f.finish=finish;
 f.tick=now=>{
   if(f!==flight||f.paused)return;
   if(f.start===null)f.start=now;
   const elapsed=now-f.start;
   if(elapsed>f.elapsed)f.frames.push(elapsed-f.elapsed);
   f.elapsed=elapsed;
   const t=67*clamp(elapsed/5500);
   // At most one new edition per painted frame, even following a long frame.
   const i=Math.min(f.index+1,Math.floor(t));
   if(i!==f.index){
     const mark=performance.now();api.fast(i);stamp(i);f.costs.push(performance.now()-mark);
     f.steps.push(i);f.index=i;
   }
   api.point(Math.min(t,i+.999));
   if(!live.firstChild||live.firstChild.textContent!==date(i)||live.textContent.includes('已暂停'))live.innerHTML='<b>'+date(i)+'</b><span>第 '+pad(i+1)+' / 68 期</span>';
   if(i===67)finish(false);else f.raf=requestAnimationFrame(f.tick);
 };
 f.raf=requestAnimationFrame(f.tick);
}
function pause(){
 if(!flight)return;
 const f=flight;f.paused=!f.paused;buttons();
 if(f.paused){cancelAnimationFrame(f.raf);caption('<b>'+date(api.current)+'</b> 已暂停　·　空格继续')}
 else{f.start=performance.now()-f.elapsed;f.raf=requestAnimationFrame(f.tick)}
}
function go(k,replay=false){
 k=Math.min(FREE,Math.max(0,k));
 if(k&&!ready){waiting=k;return}
 const old=step,m=mode(k),from=mode(old);
 if(ready){stopFast();interactive(false)}
 token++;step=k;animating=false;restore?.();resetFocus();stamp.replaceChildren();live.replaceChildren();
 document.getAnimations().filter(a=>a.id==='story').forEach(a=>a.cancel());
 stage.dataset.mode=m;stage.dataset.step=k;document.body.classList.toggle('dark',!m);
 $('page').textContent=pad(k+1)+' / '+(FREE+1);buttons();
 all('nav button').forEach((n,i)=>{
   if(i===section(k))n.setAttribute('aria-current','step');else n.removeAttribute('aria-current');
   $('progress').children[i].style.setProperty('--v',clamp((k-starts[i]+1)/(starts[i+1]-starts[i])));
 });
 head.style.opacity=1;head.style.color='';q('time').style.opacity=1;$('folio').style.color='';hideEarth();
 if(!m){if(ready)app.stop();intro(k);return}
 $('night').style.opacity=0;visibility($('cover'),false);$('cover').style.opacity=0;
 frame.style.visibility='visible';
 $('folio').textContent=pad(m);q('h2').textContent=questions[m-1]||'';
 if(k===FREE&&old===SUMMARY){rest(4);closing(k);return}
 const d=configure(k,old);q('time').textContent=date(d);
 if(k===2){flatten(from);return}
 if(k===3&&old===2){solve();return}
 if(from!==m&&m<4)reveal(head,260);
 camera(from,m,()=>{
   if(m===1)worldNote(k);
   else if(m===2)parallel(k);
   else if(m===3)seats(k);
   else if(k===MERGE){
     api.instant(()=>setDate(0));
     caption('<b>1993.06</b> 68 期 TOP500 榜单　·　空格开始快放');
   }else if(k===FAST){
     if(replay||old===MERGE)playFast();
     else{api.instant(()=>setDate(67));interactive(true);caption('<b>2026.11</b> 第 68 期　·　R 重播')}
   }else if(k<SUMMARY)analyse(k);
   else closing(k);
 });
}
function next(){if(flight)flight.finish(true);else if(step<FREE&&(!animating||step!==MERGE))go(step+1)}
function full(){
 const promise=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
 promise.catch(()=>$('full').title='请按 F11 全屏');
}
chapters.forEach((label,i)=>{
 const n=document.createElement('button');n.innerHTML='<b>'+pad(i+1)+'</b>'+label;
 n.onclick=()=>go(starts[i]);q('nav').append(n);
 $('progress').append(document.createElement('i'));
});
$('prev').onclick=()=>go(step-1);$('next').onclick=next;$('full').onclick=full;
$('pause').onclick=pause;$('skip').onclick=()=>flight?.finish(true);$('replay').onclick=()=>go(FAST,true);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&flight&&!flight.paused)pause()});
function shortcut(e){
 if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
 if(e.code==='KeyF'){full();return}
 if(e.code==='KeyR'&&step===FAST){go(FAST,true);return}
 if(e.key===' '||e.key==='ArrowRight'){e.preventDefault();if(flight&&e.key===' ')pause();else next();return}
 const c=section(step),keys={ArrowLeft:step-1,ArrowUp:starts[Math.max(0,c-1)],ArrowDown:starts[Math.min(chapters.length-1,c+1)],Home:0,End:FREE};
 if(Object.hasOwn(keys,e.key)){e.preventDefault();go(keys[e.key])}
}
addEventListener('keydown',shortcut);
let last=-Infinity;
addEventListener('wheel',e=>{
 if(e.ctrlKey||!e.deltaY||Math.abs(e.deltaY)<Math.abs(e.deltaX)||flight)return;
 e.preventDefault();const now=performance.now(),gap=now-last;last=now;
 if(gap>300&&!animating&&!(step===MERGE&&e.deltaY>0))go(step+Math.sign(e.deltaY));
},{passive:false});
let bar;
function toolsAt(y){
 clearTimeout(bar);
 stage.classList.toggle('tools-on',y>826);
 if(y>826)bar=setTimeout(()=>stage.classList.remove('tools-on'),3200);
}
addEventListener('pointermove',e=>toolsAt((e.clientY-stage.getBoundingClientRect().top)*900/stage.getBoundingClientRect().height));
function handsOn(e){
 if(!e.isTrusted||frame.inert||edited)return;
 if(e.type==='keydown'&&['Escape','Tab','Shift','Control','Alt','Meta','f','F'].includes(e.key))return;
 edited=true;resetFocus();stamp.replaceChildren();live.replaceChildren();
}
frame.addEventListener('load',()=>{
 if(ready)return;
 win=frame.contentWindow;doc=frame.contentDocument;app=win.atlasDashboard;api=win.storyAPI;
 if(!app||!api){$('failure').hidden=false;return}
 side=inside('#filterHost').shadowRoot;
 parts=['.world-card','.right>.panel:first-child','.seat-flow'].map(inside);
 boxes=parts.map(n=>n.getBoundingClientRect());
 chrome=['.mast','#filterHost','.global-time'].map(inside);rail=inside('.right');
 doc.addEventListener('pointermove',()=>toolsAt(0));
 for(const type of ['pointerdown','click','keydown','input'])doc.addEventListener(type,handsOn,true);
 doc.addEventListener('keydown',e=>{
   if(e.key==='Escape'){frame.blur();window.focus()}
   if(e.code==='KeyF'&&!e.composedPath()[0].closest?.('input,select,textarea'))full();
 });
 ready=true;api.instant(()=>setDate(idx("201911")));
 if(waiting!==null)go(waiting);
});
go(0);
frame.srcdoc=markup.replace('<script defer src="公共/d3.min.js">','<script defer src="presentation/motion.js"></script><script defer src="公共/d3.min.js">')
 .replace(/(<script defer src="公共\/dashboard\.js[^>]*><\/script>)/,'$1<script defer src="presentation/bridge.js"></script>');
})();
