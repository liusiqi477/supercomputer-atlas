'use strict';

// 三张图、排行和时间轴共用一个浮层。内容按当前数据生成，不把榜单文本作为 HTML 插入。
const AtlasTip=(()=>{
  const box=document.getElementById('tip');
  const aliases=new Map([
    ['Sunway TaihuLight','神威·太湖之光'],['Tianhe-2 (MilkyWay-2)','天河二号'],
    ['NUDT TH MPP','天河一号 A'],['Supercomputer Fugaku','富岳'],
    ['BlueGene/L DD2 beta-System (0.7 GHz PowerPC 440)','Blue Gene/L'],
    ['eServer Blue Gene Solution','Blue Gene/L'],['Cray XT5-HE Opteron Six Core 2.6 GHz','Cray XT5-HE']
  ]);
  const cityNames=new Map(Object.entries({
    Wuxi:'无锡',Guangzhou:'广州',Tianjin:'天津',Beijing:'北京',Shanghai:'上海',
    Shenzhen:'深圳',Jinan:'济南',Chengdu:'成都',Hangzhou:'杭州',Nanjing:'南京',
    Hefei:'合肥',Wuhan:'武汉',Qingdao:'青岛',Changsha:'长沙',Chongqing:'重庆',
    Suzhou:'苏州',Xiamen:'厦门',Zhengzhou:'郑州',Dalian:'大连',Nanchang:'南昌'
  }));
  const displayName=s=>aliases.get(s.name)||s.name;
  const rate=v=>v<1e-6?(v*1e9).toLocaleString('zh-CN',{maximumFractionDigits:1})+' MFlop/s':AtlasModel.performance(v);
  const number=n=>n.toLocaleString('zh-CN');
  const pct=(n,total)=>total?(n/total*100).toFixed(1)+'%':'—';
  function machine(s,i){
    if(!s)return null;
    const place=CITY_LOCATIONS.places[CITY_LOCATIONS.editions[rawReleases[i].period][s.rank-1]];
    const city=place&&Number.isFinite(place[1])&&Number.isFinite(place[2])?place[0]:'';
    const location=[countryName(s.country),s.country==='China'?cityNames.get(city)||city:city];
    return {title:displayName(s),color:VORONOI_COLORS[s.country],side:'#'+s.rank,
      sub:location.filter(Boolean).join(' · '),value:rate(s.rmax)};
  }
  function country(code,count,sum){
    return {title:countryName(code),color:VORONOI_COLORS[code],
      side:number(count)+' 台',value:'总计 '+rate(sum)};
  }
  function add(parent,cls,value){
    const node=document.createElement('span');
    node.className='at-'+cls;
    if(value!=null)node.textContent=value;
    parent.appendChild(node);return node;
  }
  function dot(parent,color){
    if(color)add(parent,'dot').style.backgroundColor=color;
  }
  function content(card){
    box.replaceChildren();
    box.className='atlas-tip';
    if(card.list){
      if(!card.list.length)add(box,'sub','当前筛选无记录');
      for(const item of card.list){
        const row=add(box,'row');
        dot(row,item.color);add(row,'item',item.label);add(row,'value',item.percent);
      }
      return;
    }
    if(card.title||card.side){
      const head=add(box,'row');
      dot(head,card.color);
      if(card.title)add(head,'title',card.title);
      if(card.side)add(head,'side',card.side);
    }
    if(card.sub||card.value){
      const row=add(box,'row');
      if(card.sub)add(row,'sub',card.sub);
      if(card.value)add(row,'value',card.value);
    }
    if(card.description)add(box,'description',card.description);
  }
  let active=null,delay=0,exit=0;
  function hide(){
    clearTimeout(delay);clearTimeout(exit);delay=0;active=null;
    box.classList.remove('at-open');
    if(!box.hidden)exit=setTimeout(()=>{box.hidden=true;},85);
  }
  function paint(){
    if(!active)return;
    const {source,read,x,y}=active;
    const card=source.isConnected===false?null:read();
    if(!card){hide();return;}
    content(card);
    box.hidden=false;
    const w=box.offsetWidth,h=box.offsetHeight,gap=10,pad=6;
    // 朝绘图区较近的边缘展开，给指针附近和图表中心留出空间。
    const plot=source.closest?.('.viz,#parallel,#area-chart,#pies,.global-time');
    const rect=plot?.getBoundingClientRect();
    const preferLeft=rect&&x<rect.left+rect.width/2;
    const preferTop=!rect||y<rect.top+rect.height/2;
    const fitsLeft=x-gap-w>=pad,fitsTop=y-gap-h>=pad;
    const left=fitsLeft&&(preferLeft||x+gap+w>innerWidth-pad)?x-gap-w:x+gap;
    const top=fitsTop&&(preferTop||y+gap+h>innerHeight-pad)?y-gap-h:y+gap;
    box.style.left=Math.max(pad,Math.min(innerWidth-w-pad,left))+'px';
    box.style.top=Math.max(pad,Math.min(innerHeight-h-pad,top))+'px';
    box.classList.add('at-open');
  }
  function show(event,key,read,immediate=false){
    const source=event.currentTarget;
    const rect=source.getBoundingClientRect();
    const x=event.clientX??rect.left+rect.width/2,y=event.clientY??rect.top+rect.height/2;
    if(active?.key===key&&active.source===source){
      active.read=read;
      // 小范围移动保持锚点不动。若指针进入卡片范围，再将卡片移开。
      if(!box.hidden){
        const b=box.getBoundingClientRect();
        if(x>=b.left&&x<=b.right&&y>=b.top&&y<=b.bottom){active.x=x;active.y=y;paint();}
      }
      return;
    }
    clearTimeout(delay);clearTimeout(exit);delay=0;
    active={key,read,x,y,source};
    if(immediate||!box.hidden)paint();
    else delay=setTimeout(()=>{delay=0;paint();},80);
  }
  function refresh(){if(active&&!delay)paint();}
  function bind(node,key,read){
    d3.select(node).on('pointerenter.tooltip focus.tooltip',e=>show(e,key,read))
      .on('pointerleave.tooltip blur.tooltip',hide);
  }
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});
  document.addEventListener('pointerdown',hide,true);
  document.addEventListener('visibilitychange',hide);
  window.addEventListener('blur',hide);
  return {show,hide,refresh,bind,displayName,rate,number,pct,machine,country};
})();
