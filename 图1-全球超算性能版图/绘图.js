'use strict';
// 本图的页面结构与绘图逻辑。总览与单图预览共用此文件。
document.getElementById('slot-1').insertAdjacentHTML('beforebegin', `<section class="world-card"><div class="world-title"><h2>全球超算性能版图<span class="chart-help"><button type="button" aria-label="性能版图的编码与操作说明" aria-describedby="mapGuide">i</button><span id="mapGuide" role="tooltip"><b>面积</b>表示实测性能占全榜的比例。<br><b>颜色</b>区分国家或地区。每格一台，同一国家内颜色越深代表累计上榜次数越多。悬停单机可在色标上查看次数，金边标出榜首。<br><b>联动</b>点击单机，在图二定位。<br><b>火箭</b>横向位置表示相对首期榜首的性能倍数，每向右一格增长至十倍。</span></span></h2><span id="count"></span></div><div class="shade-legend" aria-label="累计上榜次数颜色深浅比例尺"><span class="sl-label">累计上榜次数</span><span class="sl-scale" id="shadeScale"></span><span class="sl-sample" id="shadeSample"></span></div><div id="world"></div>
<section class="asteroid-band planet" aria-labelledby="leaderTrajectoryTitle">
  <div class="asteroid-head trajectory-head">
    <h3 id="leaderTrajectoryTitle">榜首性能</h3>
    <span id="flightName"></span>
    <strong id="astNow"></strong>
    <div id="flightGain"><small>首期的</small><b id="flightRatio"></b></div>
  </div>
  <div class="flight-meta"><span id="flightUnit">每格 ×10</span><span id="flightNote"></span><span id="flightChange"></span></div>
  <svg id="asteroids" role="img"></svg>
</section></section>`);
// 绘图层沿用“三张图/图1-自然配色(1).html”配套的 voronoi-chart-opt.js。

(() => {
  const exact = {
    "United States":"#31579B","China":"#D46A3C","Japan":"#E8A33D","Germany":"#7FA263",
    "France":"#5C91B8","United Kingdom":"#6B5AA3","Russia":"#7763A8","South Korea":"#E0B845",
    "India":"#C98055","Italy":"#8AA76A","Spain":"#C88A5E","Canada":"#3F8FA0",
    "Brazil":"#4F9C77","Australia":"#D2945E","Taiwan":"#D98A4E","Netherlands":"#4E9AA6",
    "Switzerland":"#9EA868","Singapore":"#C98A55","Hong Kong":"#C97A5C","Poland":"#8E9D61",
    "Sweden":"#6E9FA8","Norway":"#5C97B1","Finland":"#88A06B","Mexico":"#4E9A82",
    "Israel":"#C99A5C","Saudi Arabia":"#D6A052","United Arab Emirates":"#DDA963",
    "South Africa":"#A0A35E","Nigeria":"#9DA868","Egypt":"#C99A55"
  };
  const family = {
    "美洲":["United States","Canada","Mexico","Brazil","Argentina","Colombia","Peru","Venezuela","Puerto Rico","Chile"],
    "欧洲":["Germany","France","United Kingdom","Italy","Spain","Russia","Netherlands","Switzerland","Poland","Sweden","Norway","Finland","Austria","Belgium","Denmark","Ireland","Portugal","Czechia","Hungary","Greece","Turkey","Ukraine","Belarus","Slovakia","Slovenia","Croatia","Bulgaria","Romania","Iceland","Luxembourg","Liechtenstein","Cyprus"],
    "亚洲":["China","Japan","South Korea","India","Taiwan","Singapore","Hong Kong","Israel","Saudi Arabia","United Arab Emirates","Indonesia","Malaysia","Thailand","Vietnam","Philippines","Qatar","Oman","Kazakhstan","Uzbekistan","Bangladesh","Pakistan","Turkey"],
    "大洋洲":["Australia","New Zealand"],
    "非洲":["South Africa","Egypt","Nigeria","Morocco","Algeria","Tunisia"]
  };
  const base = {"美洲":"#3E8C9A","欧洲":"#7766A3","亚洲":"#D98A45","大洋洲":"#CE925E","非洲":"#A2A661"};
  const hash = s => [...s].reduce((a,c) => (a*31 + c.charCodeAt(0)) >>> 0, 7);
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  for (const country of Object.keys(VORONOI_COLORS)) {
    if (exact[country]) { VORONOI_COLORS[country] = exact[country]; continue; }
    const group = Object.keys(family).find(k => family[k].includes(country)) || "亚洲";
    const hsl = d3.hsl(base[group]);
    const step = (hash(country) % 9) - 4;
    VORONOI_COLORS[country] = d3.hsl(
      clamp(hsl.h + step * 2.5, 0, 360),
      clamp(hsl.s + step * 0.012, 0.28, 0.56),
      clamp(hsl.l + step * 0.018, 0.44, 0.70)
    ).formatHex();
  }
  // Reserve the most frequent countries' natural colours. Separate close neighbours in Lab space.
  const countries=Object.keys(VORONOI_COLORS);
  const palette=[];
  for(let h=0;h<360;h+=9)for(const l of [40,51,62,73])for(const c of [28,44,60]){
    const candidate=d3.hcl(h,c,l);
    if(candidate.displayable())palette.push({ink:candidate.formatHex(),lab:d3.lab(candidate)});
  }
  const distance=(a,b)=>Math.hypot(a.l-b.l,a.a-b.a,a.b-b.b);
  const assigned=[];
  countries.forEach((country,index)=>{
    let ink=VORONOI_COLORS[country],lab=d3.lab(ink);
    if(assigned.some(other=>distance(other,lab)<13)){
      const preferred=lab;
      const best=d3.greatest(palette,p=>d3.min(assigned,other=>distance(other,p.lab))-.08*distance(preferred,p.lab));
      ink=best.ink;lab=d3.lab(ink);
    }
    VORONOI_COLORS[country]=ink;assigned.push(lab);
  });
})();

// 相邻期次之间插值加权 Voronoi 的平面参数。所有国家共用同一组分界线，
// 即使相邻关系改变，也不会因分别插值多边形顶点而出现裂缝。
const countryCircle=Array.from({length:144},(_,i)=>[Math.cos(i*Math.PI/72),Math.sin(i*Math.PI/72)]);
function powerCell(site,sites){
  let cell=countryCircle;
  for(const other of sites){
    if(other===site)continue;
    const dx=other[0]-site[0],dy=other[1]-site[1],h=site[2]-other[2];
    if(!cell.some(p=>p[0]*dx+p[1]*dy>h))continue;
    let last=cell.at(-1),a=last[0]*dx+last[1]*dy-h;
    const clipped=[];
    for(const p of cell){
      const b=p[0]*dx+p[1]*dy-h;
      if((a>0)!==(b>0)){
        const k=a/(a-b);
        clipped.push([last[0]+k*(p[0]-last[0]),last[1]+k*(p[1]-last[1])]);
      }
      if(b<=0)clipped.push(p);
      last=p;a=b;
    }
    cell=clipped;
    if(cell.length<3)return [];
  }
  return cell;
}
function transitionPlanes(from,to){
  const left=TRANSITION_SITES[from],right=TRANSITION_SITES[to];
  // 只在一期出现的国家从面积为零的临界权重长出，或收缩到零。
  function collapsed([x,y],i){
    let ceiling=Infinity;
    for(const [c,[a,b,h]] of Object.entries(TRANSITION_SITES[i])){
      for(const [u,v] of VORONOI_LAYOUT[i].country[c]){
        ceiling=Math.min(ceiling,(a-x)*u+(b-y)*v+h);
      }
    }
    return [x,y,ceiling-1e-7];
  }
  return Array.from(new Set([...Object.keys(left),...Object.keys(right)]),country=>{
    const a=left[country]||collapsed(right[country],from);
    const b=right[country]||collapsed(left[country],to);
    return {country,at:t=>a.map((n,i)=>n+(b[i]-n)*t)};
  });
}

function createNaturalAtlas(isMatch){
const data=SYSTEM_DATA.releases;
const name=countryName,fmt=AtlasModel.performance;
const R=148;
const pathOf=poly=>'M'+poly.map(p=>p.join(',')).join('L')+'Z';
const share=(part,total)=>{
  const pct=part/total*100;
  return (pct>0&&pct<.01?'<0.01':pct.toFixed(pct<1?2:1))+'%';
};
const editions=data.map((r,i)=>{
  const byCountry=d3.group(r.systems,s=>s.country),layout=VORONOI_LAYOUT[i];
  const total=d3.sum(r.systems,s=>s.rmax);
  const countries=[...byCountry].map(([country,systems])=>{
    const poly=layout.country[country],center=d3.polygonCentroid(poly);
    return {country,systems,sum:d3.sum(systems,s=>s.rmax),poly,center,path:pathOf(poly),
      bounds:[d3.extent(poly,p=>p[0]),d3.extent(poly,p=>p[1])]};
  }).sort((a,b)=>b.sum-a.sum);
  return {total,countries,group:new Map(countries.map(c=>[c.country,c])),layout};
});
const radius=()=>R;
// 数据从临时编号切换到官方编号时，单独匹配相邻两期的同一台系统。
// 先核对上期名次及设备信息，再接受两边均唯一的设备组合。原始记录不改动。
const formerIds=new Map();
const switchAt=data.findIndex((r,i)=>i>0&&r.systems.every(s=>s.officialId)&&data[i-1].systems.every(s=>!s.officialId));
if(switchAt>0){
  const before=data[switchAt-1].systems,after=data[switchAt].systems;
  const key=s=>JSON.stringify([s.country,s.name,s.site,s.cores,s.vendor]);
  const used=new Set();
  function link(s,old){
    if(!s.new&&old&&!used.has(old.id)&&key(old)===key(s)){
      formerIds.set(s.id,old.id);used.add(old.id);
    }
  }
  for(const s of after)link(s,before[s.prev-1]);
  const singles=arr=>new Map([...d3.group(arr,key)].filter(([,rows])=>rows.length===1).map(([k,[s]])=>[k,s]));
  const unique=singles(before);
  for(const [k,s] of singles(after))link(s,unique.get(k));
}
const cellId=id=>formerIds.get(id)||id;
const systemKey=s=>cellId(s.id);
const appearanceHistory=[];
const running=new Map();
for(const r of data){
  for(const s of r.systems)running.set(systemKey(s),(running.get(systemKey(s))||0)+1);
  appearanceHistory.push(new Map(running));
}
const maxAppearances=d3.max(running.values());
// 单机、刻度和指针共用同一对数尺度。中点保留国家原色，首期与左侧排行一致。
const shadePosition=d3.scaleLog().domain([1,Math.max(2,maxAppearances)]).clamp(true);
const shadeRamps=new Map(Object.entries(VORONOI_COLORS).map(([country,base])=>{
  const light=d3.interpolateRgb(base,'#ffffff')(.30);
  const dark=d3.interpolateRgb(base,'#000000')(.26);
  return [country,d3.scaleLinear().domain([0,.5,1]).range([light,base,dark])];
}));
const shadeAt=(country,count)=>shadeRamps.get(country)(shadePosition(count));
const appearances=(s,i)=>appearanceHistory[i].get(systemKey(s))||1;
const shade=(country,id,i)=>shadeAt(country,appearanceHistory[i].get(cellId(id))||1);
const shadeScale=d3.select('#shadeScale');
const shadeBar=shadeScale.append('span').attr('class','sl-bar');
const shadePoint=shadeBar.append('span').attr('class','sl-point');
const shadeSample=d3.select('#shadeSample');
const shadeTicks=[1,2,3,5,10,15].filter(n=>n<maxAppearances/1.25).concat(maxAppearances)
  .map(count=>({count,pos:100*shadePosition(count)}));
shadeScale.append('span').attr('class','sl-ticks').selectAll('b').data(shadeTicks).join('b')
  .style('left',d=>d.pos+'%').text(d=>d.count);
const lensRadius=118;
const mainX=-108,lensX=112,lensY=-12;

let current=0, hover='', hoverRank=null, selection=null, partialCountry=false;
const mutedFill='#e4e5df';
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function activeSystem(s){return isMatch(current,s.rank);}
function activeCountry(c){return editions[current].group.get(c).systems.some(activeSystem);}
function highlight(){
  const e=editions[current];
  const rank=hoverRank||(selection?.i===current?selection.rank:null);
  const sys=rank?e.layout.cells[rank-1]:null;
  // 悬停优先于固定选择；无选择时使用当期排名最高的命中系统作为色标示例。
  const rows=data[current].systems;
  const machine=hoverRank?rows[hoverRank-1]:hover?null:rank?rows[rank-1]:null;
  const country=machine?.country||hover||rows.find(activeSystem)?.country||rows[0].country;
  const count=machine?appearances(machine,current):null;
  const ramp=shadeRamps.get(country);
  shadeBar.style('background','linear-gradient(90deg,'+ramp(0)+','+ramp(.5)+' 50%,'+ramp(1)+')');
  shadePoint.style('display',count?'block':'none').style('left',count?100*shadePosition(count)+'%':null);
  shadeSample.text(name(country)+(count?' · '+count+' 次':' 示例'));
  for(const f of [panel.trueView,panel.zoomView]){
    f.outline.attr('d',sys?pathOf(sys):null);
    f.systemOutline.attr('d',sys?pathOf(sys):null);
  }
}
function makeLayers(parent,isZoom){
  const clips=parent.append('defs');
  const scene=parent.append('g'),fills=scene.append('g'),systems=scene.append('g'),borders=scene.append('g');
  const outline=scene.append('path').attr('class','selected-border').attr('fill','none').attr('stroke','#293c34');
  const systemOutline=scene.append('path').attr('class','system-outline').attr('fill','none').attr('stroke','#402232');
  const leader=parent.append('g').attr('class','top-system').attr('pointer-events','none');
  leader.append('path').attr('class','gold-base');
  leader.append('path').attr('class','gold-stroke');
  leader.append('path').attr('class','gold-wave');
  const badge=leader.append('g');
  badge.append('circle').attr('r',7.1);
  badge.append('text').attr('y',3.2).text('1');
  const labels=parent.append('g').attr('pointer-events','none');
  return {clips,scene,fills,systems,borders,outline,systemOutline,labels,isZoom,leader,badge};
}
function bindHover(svg,panel){
  let pressedRank=null;
  svg.on('pointerdown',event=>{
    const cell=event.target.closest('.system:not(.muted-cell)');
    pressedRank=event.button===0&&cell?+cell.dataset.rank:null;
  }).on('pointercancel',()=>{pressedRank=null;}).on('pointermove',event=>{
    const node=event.target.closest('[data-country]');
    if(!node){leave();return;}
    const c=node.dataset.country,r=node.dataset.rank?+node.dataset.rank:null;
    const s=r?data[panel.index].systems[r-1]:null;
    if(c!==hover||r!==hoverRank){hover=c;hoverRank=r;highlight();window.atlasDashboard.hoverWorld(node.classList.contains('muted-cell')?null:r);}
    AtlasTip.show(event,'map-'+(r||c),()=>{
      if(!node.isConnected)return null;
      if(r){
        const rank=Number(node.dataset.rank);
        const machine=data[panel.index].systems[rank-1];
        if(!machine||systemKey(machine)!==systemKey(s))return null;
        return AtlasTip.machine(machine,panel.index);
      }
      const g=editions[panel.index].group.get(c);
      return g?AtlasTip.country(c,g.systems.length,g.sum):null;
    });
  }).on('pointerleave',leave).on('click',event=>{
    const node=event.target.closest('.system:not(.muted-cell)');
    if(node&&pressedRank)window.atlasDashboard.choose(releases[panel.index][pressedRank-1]);
    pressedRank=null;
  });
  function leave(){if(hover||hoverRank){hover='';hoverRank=null;highlight();window.atlasDashboard.hoverWorld(null);}AtlasTip.hide();}
}
function makePanel(key){
  const root=d3.select('#world').append('section').attr('class','panel').attr('data-view',key);
  const top=root.append('div').attr('class','heading');
  const left=top.append('div'),role=left.append('small'),period=left.append('b').attr('class','period');
  const right=top.append('div');right.append('small').text('全榜 Rmax');const sum=right.append('strong');
  const figure=root.append('figure').attr('class','figure');
  const svg=figure.append('svg').attr('class','viz').attr('role','img').attr('viewBox','-212 -178 424 356');
  const clipId='optic-'+key;
  svg.append('defs').append('clipPath').attr('id',clipId).append('circle').attr('r',lensRadius);
  const source=svg.append('g').attr('class','original'),trueView=makeLayers(source,false);
  const ring=source.append('circle').attr('class','sample-ring');
  const locator=source.append('path').attr('class','locator');
  const caption=source.append('text').attr('class','optic-text');
  const guide=svg.append('path').attr('class','lens-link');
  const lens=svg.append('g').attr('class','lens').attr('transform','translate('+lensX+','+lensY+')');
  const glass=lens.append('g').attr('clip-path','url(#'+clipId+')');
  glass.append('circle').attr('r',lensRadius).attr('fill','#fffefa');
  const zoomView=makeLayers(glass,true);
  lens.append('circle').attr('class','lens-rim').attr('r',lensRadius);
  const lensText=lens.append('text').attr('class','optic-text').attr('y',lensRadius+16);
  // 圆内引线轻一些，放在国名和榜首标记下方。
  const fade=svg.select('defs').append('radialGradient').attr('id','label-fade-'+key)
    .attr('gradientUnits','userSpaceOnUse').attr('cx',0).attr('cy',0).attr('r',R);
  for(const [offset,alpha] of [[0,.34],[.96,.4],[1,1]]){
    fade.append('stop').attr('offset',offset).attr('stop-color','white').attr('stop-opacity',alpha);
  }
  svg.select('defs').append('mask').attr('id','leader-mask-'+key)
    .attr('maskUnits','userSpaceOnUse').attr('x',-212).attr('y',-178).attr('width',424).attr('height',356)
    .append('rect').attr('x',-212).attr('y',-178).attr('width',424).attr('height',356)
    .attr('fill','url(#label-fade-'+key+')');
  const edgeLabels=source.insert('g',()=>trueView.leader.node()).attr('class','edge-labels')
    .attr('mask','url(#leader-mask-'+key+')').attr('pointer-events','none');
  const panel={edgeLabels,root,role,period,sum,svg,source,trueView,zoomView,lens,guide,ring,locator,caption,lensText};
  bindHover(svg,panel);return panel;
}
const panel=makePanel('b');
function usesLens(){return false;}
function labelRows(groups,e,scale,layer,isZoom,lensOn){
  const rows=[];
  for(const g of groups){
    const x=g.center[0]*scale,y=g.center[1]*scale;
    const text=name(g.country),value=share(g.sum,e.total)+(layer?'':' · '+g.systems.length+' 台');
    const ideal=g.sum/e.total>=.08?13.5:g.sum/e.total>=.025?11:9.5;
    let font=ideal;
    const fits=(w,h)=>{
      const corners=[[-w,-h],[w,-h],[-w,h],[w,h]].map(([u,v])=>[x+u,y+v]);
      if(!corners.every(([u,v])=>d3.polygonContains(g.poly,[u/scale,v/scale])))return false;
      if(isZoom)return corners.every(([u,v])=>Math.hypot(u,v)<lensRadius-2);
      if(!lensOn)return true;
      const dx=Math.max(Math.abs(x+mainX-lensX)-w,0),dy=Math.max(Math.abs(y-lensY)-h,0);
      return Math.hypot(dx,dy)>lensRadius+1;
    };
    for(;font>=8.5;font-=.75){
      const width=text.length*font*.52+1.2;
      if(fits(Math.max(width,value.length*font*.29+2),font+1)){rows.push({country:g.country,x,y,font,text,value});break;}
      if(fits(width,font*.63+1)){rows.push({country:g.country,x,y,font,text,value:''});break;}
    }
  }
  return rows;
}
// 选取榜首单元内部、避开国家文字的位置。
function badgePosition(poly,center,label){
  const width=label?Math.max(label.text.length*label.font*.54,(label.value||'').length*label.font*.3):0;
  const height=label?label.font*(label.value?1.15:.65):0;
  const [x0,x1]=d3.extent(poly,d=>d[0]),[y0,y1]=d3.extent(poly,d=>d[1]);
  let best=center,room=-Infinity;
  for(let y=y0;y<=y1;y+=2)for(let x=x0;x<=x1;x+=2){
    if(!d3.polygonContains(poly,[x,y]))continue;
    let r=label?Math.hypot(Math.max(0,Math.abs(x-label.x)-width),Math.max(0,Math.abs(y-label.y)-height)):Infinity;
    for(let j=0;j<poly.length;j++){
      const [u,v]=poly[j],[a,b]=poly[(j+1)%poly.length];
      r=Math.min(r,Math.abs((a-u)*(y-v)-(b-v)*(x-u))/(Math.hypot(a-u,b-v)||1));
    }
    const score=Math.min(r,10)-.025*Math.hypot(x-center[0],y-center[1]);
    if(score>room){best=[x,y];room=score;}
  }
  return best;
}
// 同一台机器蝉联时，沿质心发出的相同射线匹配两期轮廓，避免顶点数变化造成扭转。
function radialSamples(poly,rays=countryCircle,center=d3.polygonCentroid(poly)){
  const [cx,cy]=center;
  return rays.map(([dx,dy])=>{
    let r=Infinity;
    for(let j=0;j<poly.length;j++){
      const [x,y]=poly[j],[u,v]=poly[(j+1)%poly.length];
      const denominator=dx*(v-y)-dy*(u-x);
      if(denominator>1e-10)r=Math.min(r,((x-cx)*(v-y)-(y-cy)*(u-x))/denominator);
    }
    return [cx+dx*r,cy+dy*r];
  });
}
function drawLeader(f,i,scale,layer,animate){
  const leader=data[i].systems[0];
  const previous=f.index==null?null:data[f.index].systems[0];
  const changed=previous&&(leader.name!==previous.name||leader.country!==previous.country);
  const visible=layer&&activeSystem(leader);
  f.leader.interrupt().attr('display',visible?null:'none').attr('opacity',1);
  const wave=f.leader.select('.gold-wave').interrupt().attr('opacity',0);
  if(!visible){f.leaderShape=null;return;}
  const poly=editions[i].layout.cells[0].map(([x,y])=>[x*scale,y*scale]);
  const center=d3.polygonCentroid(poly);
  const label=f.visibleLabels.find(d=>d.country===leader.country);
  const badge=badgePosition(poly,center,label);
  const paths=f.leader.selectAll('path');
  function paintLeader(points,position){
    f.badge.attr('transform','translate('+position.join(',')+')');
    paths.attr('d',pathOf(points));
  }
  if(animate&&!changed&&f.leaderShape){
    const shape=d3.interpolateArray(radialSamples(f.leaderShape.poly),radialSamples(poly));
    const location=d3.interpolateArray(f.leaderShape.badge,badge);
    f.leader.transition().duration(morphTime()).ease(d3.easeCubicInOut)
      .tween('outline',()=>t=>paintLeader(shape(t),location(t)))
      .on('end',()=>paintLeader(poly,badge));
  }else{
    paintLeader(poly,badge);
    if(animate&&changed){
      f.leader.attr('opacity',0).transition().delay(165).duration(95).attr('opacity',1);
      wave.attr('opacity',.92).attr('stroke-width',1.6).transition().delay(215).duration(290)
        .ease(d3.easeCubicOut).attr('stroke-width',10).attr('opacity',0);
    }
  }
  f.leaderShape={poly,badge};
}
// 单元是凸多边形。取两期所有顶点的辐角，在两条轮廓上找到对应点。
// 比固定点数的采样保留了更多尖角，t=0、1 时仍为榜单原始边界。
function cellTween(a,b){
  if(!a||!b){
    const points=a||b,center=d3.polygonCentroid(points);
    const collapsed=points.map(()=>center);
    const interpolate=d3.interpolateArray(a||collapsed,b||collapsed);
    // 让新单元提前填入旧单元腾出的区域，减少高换榜率时的空隙。
    return a?t=>interpolate(t*t):t=>interpolate(t*(2-t));
  }
  const ca=d3.polygonCentroid(a),cb=d3.polygonCentroid(b);
  const angles=(poly,c)=>poly.map(([x,y])=>Math.atan2(y-c[1],x-c[0]));
  const rays=angles(a,ca).concat(angles(b,cb)).sort(d3.ascending)
    .map(t=>[Math.cos(t),Math.sin(t)]);
  return d3.interpolateArray(radialSamples(a,rays,ca),radialSamples(b,rays,cb));
}
const countryCode=new Map(Object.keys(VORONOI_COLORS).map((c,i)=>[c,i]));
function updateCells(f,i,layer,animate,scale){
  const dest=editions[i],prev=editions[f.index];
  const planes=animate?transitionPlanes(f.index,i):dest.countries;
  const countries=planes.map(({country})=>dest.group.get(country)||prev.group.get(country));
  const clipId=d=>'country-mask-'+(f.isZoom?'zoom-':'main-')+countryCode.get(d.country);
  // 每个国家保留一份遮罩，遮罩、底色和边界随同一条曲线更新。
  const masks=f.clips.selectAll('clipPath').data(countries,d=>d.country).join(enter=>{
    const mask=enter.append('clipPath').attr('id',clipId);
    mask.append('path');return mask;
  });
  const fills=f.fills.selectAll('path').data(countries,d=>d.country).join('path')
    .attr('class','country-fill').attr('data-country',d=>d.country)
    .classed('muted-cell',d=>!dest.group.has(d.country)||!activeCountry(d.country))
    .attr('fill',d=>{
      if(!dest.group.has(d.country))return d3.interpolateRgb(VORONOI_COLORS[d.country],'#fffefa')(.36);
      if(!activeCountry(d.country))return mutedFill;
      if(!layer&&!partialCountry)return VORONOI_COLORS[d.country];
      const fraction=d3.sum(d.systems,s=>activeSystem(s)?s.rmax:0)/d.sum;
      return d3.interpolateRgb(mutedFill,d3.interpolateRgb(VORONOI_COLORS[d.country],'#fffefa')(.36))(fraction);
    });
  const borders=f.borders.selectAll('path').data(countries,d=>d.country).join('path')
    .attr('class','country-border').attr('fill','none').attr('stroke-width',1.05/scale)
    .attr('stroke-linejoin','round');
  const regions=f.systems.selectAll('g.machine-group').data(countries,d=>d.country).join('g')
    .attr('class','machine-group').attr('clip-path',d=>'url(#'+clipId(d)+')');
  const tasks=[];
  regions.each(function(g){
    const next=dest.group.get(g.country);
    const systems=layer||partialCountry?next?.systems||[]:[];
    const keep=d3.select(this).selectAll('path').data(systems,systemKey);
    const leaving=keep.exit();
    if(!animate)leaving.remove();
    else leaving.attr('pointer-events','none').attr('data-rank',null).each(function(s){
      tasks.push({node:this,shape:cellTween(prev.layout.cells[s.rank-1],null),remove:true});
    });
    const old=prev?.group.get(g.country);
    const before=new Map(old?.systems.map(s=>[systemKey(s),prev.layout.cells[s.rank-1]]));
    keep.enter().append('path').attr('class','system').merge(keep)
      .attr('data-country',s=>s.country).attr('data-rank',s=>s.rank)
      .classed('muted-cell',s=>!activeSystem(s))
      .attr('stroke-width',layer ? .34/scale:0).attr('stroke-linejoin','round')
      .each(function(s){
        const poly=dest.layout.cells[s.rank-1],fill=activeSystem(s)?shade(s.country,s.id,i):mutedFill;
        const oldFill=this.getAttribute('fill');
        if(!animate){
          this.setAttribute('d',pathOf(poly));this.setAttribute('fill',fill);return;
        }
        const from=oldFill?before.get(systemKey(s)):null;
        const color=oldFill&&oldFill!==fill?d3.interpolateRgb(oldFill,fill):null;
        if(!color)this.setAttribute('fill',fill);
        tasks.push({node:this,shape:cellTween(from,poly),poly,color,fill});
      });
  });
  const masksD=masks.select('path').nodes(),fillsD=fills.nodes(),bordersD=borders.nodes();
  function paintCountry(k,path){
    masksD[k].setAttribute('d',path);
    fillsD[k].setAttribute('d',path);
    bordersD[k].setAttribute('d',path);
  }
  function finish(){
    countries.forEach((g,k)=>paintCountry(k,dest.group.get(g.country)?.path||''));
    for(const job of tasks){
      if(job.remove){job.node.remove();continue;}
      job.node.setAttribute('d',pathOf(job.poly));
      job.node.setAttribute('fill',job.fill);
    }
    for(const parts of [regions,masks,fills,borders])parts.filter(g=>!dest.group.has(g.country)).remove();
  }
  if(!animate){finish();return;}
  // 整张版图始终不透明，只有进出榜单的局部单元伸缩。
  function frame(t){
    const sites=planes.map(p=>p.at(t));
    for(let k=0;k<sites.length;k++){
      const poly=powerCell(sites[k],sites);
      paintCountry(k,poly.length?pathOf(poly):'');
    }
    for(const job of tasks){
      job.node.setAttribute('d',pathOf(job.shape(t)));
      if(job.color)job.node.setAttribute('fill',job.color(t));
    }
  }
  frame(0);
  f.scene.transition().duration(morphTime()).ease(d3.easeCubicInOut)
    .tween('cells',()=>frame).on('end interrupt cancel',finish);
}
function morphTime(){
  return document.getElementById('playRate')?.value==='2'?245:350;
}
function drawFigure(f,i,zoom){
  const e=editions[i],layer=$('layer').checked,groups=e.countries;
  const scale=radius(i)*(f.isZoom?zoom:1);
  f.scene.interrupt();
  const animate=!f.isZoom&&!reduced.matches&&f.index!=null&&i!==f.index
    &&typeof TRANSITION_SITES!=='undefined'&&f.scene.node().getClientRects().length>0;
  f.scene.attr('transform','scale('+scale+')');
  updateCells(f,i,layer,animate,scale);
  f.outline.attr('stroke-width',4.8/scale);
  f.systemOutline.attr('stroke-width',2.4/scale);
  f.visibleLabels=labelRows(groups,e,scale,layer,f.isZoom,usesLens());
  const labels=f.labels.selectAll('text').data(f.visibleLabels,d=>d.country).join('text')
    .interrupt().attr('class','mark-label').attr('font-size',d=>d.font);
  labels.each(function(d){
    const t=d3.select(this),y=d.value?d.y-1:d.y+d.font*.34;
    const start=animate&&t.attr('x')!==null;
    t.text(null);t.append('tspan').text(d.text);
    if(d.value)t.append('tspan').attr('x',0).attr('dy','1.15em').attr('font-size',d.font*.94).text(d.value);
    const target='translate('+d.x+','+y+')';
    t.attr('x',0).attr('opacity',1);
    if(start)t.transition().duration(morphTime()).ease(d3.easeCubicInOut).attr('transform',target);
    else t.attr('transform',target);
  });
  drawLeader(f,i,scale,layer,animate);
  f.index=i;
}
function drawPanel(p,i,role,zoom){
  const e=editions[i];p.index=i;p.role.text(role);p.period.text(dates[i]);p.sum.text(fmt(e.total));
  const on=usesLens(),r=radius(i);
  p.svg.attr('aria-label',dates[i]+' 全球超算性能版图，全榜 '+fmt(e.total));
  p.source.attr('transform','translate('+(on?mainX:0)+',0)');
  for(const item of [p.lens,p.guide,p.ring,p.locator,p.caption])item.attr('display',on?null:'none');
  drawFigure(p.trueView,i,1);
  if(on){
    const sample=lensRadius/zoom;
    p.ring.attr('r',sample).attr('visibility',sample>=2?'visible':'hidden');
    p.locator.attr('d',r<4?'M-7,0H-2M2,0H7M0,-7V-2M0,2V7':'');
    p.caption.attr('y',Math.min(162,Math.max(r,sample,5)+15)).text('真实比例');
    const length=Math.hypot(lensX-mainX,lensY),ux=(lensX-mainX)/length,uy=lensY/length;
    p.guide.attr('d','M'+(mainX+ux*sample)+','+(uy*sample)+'L'+(lensX-ux*lensRadius)+','+(lensY-uy*lensRadius));
    drawFigure(p.zoomView,i,zoom);
    p.lensText.text('放大 ×'+zoom.toLocaleString('zh-CN',{maximumFractionDigits:2}));
  }
}
// Small or narrow countries retain their true area; connect their names to a visible cell.
function drawEdgeLabels(p,i,zoom){
  const lens=usesLens(),r=radius(i),e=editions[i],lanes=new Map();
  const inside=new Set([...p.trueView.visibleLabels,...(lens?p.zoomView.visibleLabels:[])].map(d=>d.country));
  for(const g of e.countries){
    if(inside.has(g.country))continue;
    const cell=g.poly;
    // 靠近外缘的区块从外侧引出，内部小区块仍保留实际锚点。
    const [cx,cy]=g.center;
    const outer=d3.greatest(cell,([a,b])=>a*cx+b*cy);
    const u=cx*.28+outer[0]*.72,v=cy*.28+outer[1]*.72;
    let x=u*r+(lens?mainX:0),y=v*r,center=lens?mainX:0,extent=r;
    if(lens&&Math.hypot(u*r*zoom,v*r*zoom)<lensRadius-1){
      center=lensX;extent=lensRadius;x=center+u*r*zoom;y=lensY+v*r*zoom;
    }
    const right=x>=center;
    const lane=lens&&((center===lensX&&!right)||(center===mainX&&right))?'middle':right?'right':'left';
    if(!lanes.has(lane))lanes.set(lane,[]);
    const target=(extent+17)*y/(Math.hypot(x-center,y)||1);
    lanes.get(lane).push({c:g.country,x,y,right,target});
  }
  const labelX=(d,y)=>{
    const rim=Math.sqrt(Math.max(0,(r+8)**2-y**2));
    return (d.right?1:-1)*Math.min(210-name(d.c).length*10.1,Math.max(29,rim+5));
  };
  const length=(d,y)=>Math.hypot(Math.abs(labelX(d,y))-7-Math.abs(d.x),y-d.y);
  for(const items of lanes.values()){
    items.sort((a,b)=>a.target-b.target || a.y-b.y);
    const gap=Math.min(13.2,332/Math.max(1,items.length-1));
    let prev=-166-gap;
    for(const item of items){
      item.ty=Math.max(-166,item.target,prev+gap);prev=item.ty;
    }
    let next=166+gap;
    for(const item of [...items].reverse()){item.ty=Math.min(item.ty,next-gap);next=item.ty;}
    // 对调同侧文字的位置，缩短引线，避免相邻标注交叉。区块位置与面积保持不变。
    for(let pass=0;pass<5;pass++){
      let changed=false;
      for(let j=0;j<items.length;j++)for(let k=j+1;k<items.length;k++){
        const a=items[j],b=items[k];
        if(length(a,b.ty)+length(b,a.ty)+.01<length(a,a.ty)+length(b,b.ty)){
          [a.ty,b.ty]=[b.ty,a.ty];changed=true;
        }
      }
      if(!changed)break;
    }
  }
  const smooth=!reduced.matches&&p.edgeIndex!=null&&p.edgeIndex!==i;
  p.edgeIndex=i;
  const rows=p.edgeLabels.selectAll('g').data([...lanes.values()].flat(),d=>d.c).join(enter=>{
    const g=enter.append('g');g.append('path').attr('class','leader');
    g.append('text').attr('class','edge-label').attr('font-size',10);return g;
  });
  rows.each(function(d){
    const txt=name(d.c),edge=labelX(d,d.ty);
    const end=edge+(d.right?-2:2),g=d3.select(this);
    const path=g.select('path').interrupt().attr('stroke',VORONOI_COLORS[d.c]).attr('stroke-opacity',.66);
    const label=g.select('text').interrupt().text(txt);
    const anchor=d.right?'start':'end';
    const move=smooth&&label.attr('text-anchor')===anchor;
    const glide=selection=>move?selection.transition().duration(morphTime()).ease(d3.easeCubicInOut):selection;
    const elbow=end+(d.right?-5:5);
    glide(path).attr('d','M'+d.x+','+d.y+'L'+elbow+','+d.ty+'H'+end);
    glide(label.attr('text-anchor',anchor)).attr('x',edge).attr('y',d.ty+3.45);
  });
}

function renderNaturalAtlas(index, chosen){
  current=index;selection=chosen;hover='';hoverRank=null;
  partialCountry=editions[index].countries.some(g=>g.systems.some(activeSystem) && !g.systems.every(activeSystem));
  drawPanel(panel,index,'榜单期次',1);
  drawEdgeLabels(panel,index,1);
  highlight();
 }
renderNaturalAtlas.hoverFromLine=rank=>{
  if(hoverRank===rank)return;
  hoverRank=rank;highlight();
};
renderNaturalAtlas.systemColor=row=>VORONOI_COLORS[row.country];
return renderNaturalAtlas;
}



(() => {
  const svg=d3.select('#asteroids');
  const data=SYSTEM_DATA.releases;
  const leaders=data.map(r=>r.systems.find(s=>s.rank===1));
  const base=leaders[0].rmax;
  const ratios=leaders.map(s=>s.rmax/base);
  const powers=ratios.map(r=>Math.log10(r));
  const maxPower=Math.ceil(d3.max(powers));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const name=d3.select('#flightName'),speed=d3.select('#astNow'),gain=d3.select('#flightRatio');
  function ratioText(v){
    const scale=v>=1e8?1e8:v>=1e4?1e4:1;
    const digits=v/scale<10?2:1;
    return (v/scale).toLocaleString('zh-CN',{maximumFractionDigits:digits,useGrouping:false})+
      (scale===1e8?' 亿倍':scale===1e4?' 万倍':' 倍');
  }
  // 横向只编码相对首期的数量级，直线前进；整段轨迹同一坐标系，跨十倍不重置。
  const change=d3.select('#flightChange'),note=d3.select('#flightNote');
  const limits=[[.001,'T'],[1,'P'],[1000,'E']].map(([value,unit])=>({
    unit,first:leaders.findIndex(s=>s.rmax>=value)
  }));
  const defs=svg.append('defs');
  const shade=defs.append('linearGradient').attr('id','flight-wash').attr('x2','0%').attr('y2','100%');
  for(const [offset,opacity] of [[0,.16],[1,.018]]){
    shade.append('stop').attr('offset',offset).attr('stop-color','#368364').attr('stop-opacity',opacity);
  }
  const scene=svg.append('g').attr('aria-hidden','true');
  const area=scene.append('path').attr('fill','url(#flight-wash)');
  const rule=scene.append('path').attr('stroke','#d3ded6').attr('fill','none');
  const scale=scene.append('g');
  const marks=scale.selectAll('g').data(d3.range(maxPower+1)).join('g');
  const stems=marks.append('line').attr('stroke','#dce6df').attr('stroke-width',1);
  const labels=marks.append('text').attr('text-anchor','middle')
    .style('font','600 12px "Segoe UI",sans-serif').text(i=>'10'+'⁰¹²³⁴⁵⁶⁷⁸⁹'[i]);
  marks.append('rect').attr('x',-15).attr('width',30).attr('height',21).attr('fill','transparent')
    .on('pointerenter',(e,i)=>AtlasTip.show(e,'tick-'+i,()=>({title:AtlasTip.rate(base*10**i)})))
    .on('pointerleave',AtlasTip.hide);
  const track=scene.append('path').attr('fill','none').attr('stroke','#a8bdb0')
    .attr('stroke-width',1.4).attr('stroke-dasharray','2 4').attr('stroke-linecap','round');
  const trail=scene.append('path').attr('fill','none').attr('stroke','#2c795d')
    .attr('stroke-width',2.1).attr('stroke-linecap','round');
  const stops=scene.selectAll('circle').data(d3.range(maxPower+1)).join('circle')
    .attr('r',2.8).attr('stroke','#fffefa').attr('stroke-width',1.2);
  const guide=scene.append('line').attr('stroke','#ad782a').attr('stroke-width',1.2);
  const pin=scene.append('circle').attr('fill','#b98430').attr('r',2.6);
  // 火箭水平朝右；三态火焰：前进大火、后退无火、停留小火。
  const flamePath=L=>'M0,-2.7 Q'+(-L*.45)+',-3.2 '+(-L)+',0 Q'+(-L*.45)+',3.2 0,2.7Z';
  const flameCore=L=>'M0,-1.4 Q'+(-L*.35)+',-1.6 '+(-L*.72)+',0 Q'+(-L*.35)+',1.6 0,1.4Z';
  const rocket=scene.append('g').attr('class','ast-rocket').attr('stroke-linejoin','round').attr('pointer-events','none');
  const plume=rocket.append('g').attr('transform','translate(-15 0)');
  const flameOuter=plume.append('path').attr('d',flamePath(6)).attr('fill','#f08a3c');
  const flameInner=plume.append('path').attr('d',flameCore(6)).attr('fill','#ffe9b8');
  function part(d,fill){return rocket.append('path').attr('d',d).attr('fill',fill);}
  part('M-5 -3 L-14 -10 H-18 L-15 -3.2 V3.2 L-18 10 H-14 L-5 3Z','#1d63c9');
  part('M-16 -3.2 H-12 V3.2 H-16Z','#d98a2b');
  part('M-13 -4 H2 Q10 -4 17 0 Q10 4 2 4 H-13Z','#ffffff').attr('stroke','#144ea3').attr('stroke-width',1.35);
  part('M-12 1 Q3 2.5 12 1 Q8 3.4 2 3.4 H-12Z','#d6e6fa');
  part('M7 -4.2 Q12 -3.3 17.6 0 Q12 3.3 7 4.2 Q8 0 7 -4.2Z','#144ea3');
  part('M-17 0 L-10 -1.4 L-5 0 L-10 1.4Z','#1d63c9');
  rocket.append('circle').attr('r',2.9).attr('fill','#144ea3');
  rocket.append('circle').attr('r',1.45).attr('fill','#a8d0ff');

  let flameMode='';
  function setFlame(mode){
    if(mode===flameMode)return;
    flameMode=mode;
    const L=mode==='burn'?18:mode==='idle'?6:0,op=mode==='off'?0:1,dur=mode==='burn'?160:280;
    flameOuter.interrupt().transition().duration(dur).ease(d3.easeCubicOut).attr('d',flamePath(L)).attr('opacity',op);
    flameInner.interrupt().transition().duration(dur).ease(d3.easeCubicOut).attr('d',flameCore(L)).attr('opacity',op);
  }

  let width=0,baseline=0,lineY=0,left=0,span=0;
  let index=-1,lastDrawn=-1,shown=0,start=0,manual=null,playingMove=false,moveDir=0,flameTimer=null;
  const x=p=>left+span*p/maxPower;
  const arc=p=>'M'+left+','+lineY+' H'+x(p);
  function render(power,jolt=0){
    shown=power;
    if(!width)return;
    const px=x(power)+jolt,py=lineY;
    const path=arc(power);
    area.attr('d',path+' V'+baseline+' H'+left+'Z');
    trail.attr('d',path);
    guide.attr('x1',x(power)).attr('x2',x(power)).attr('y1',py+4).attr('y2',baseline);
    pin.attr('cx',x(power)).attr('cy',baseline);
    stops.attr('fill',d=>d<=power?'#1d63c9':'#d0ddef').attr('opacity',d=>Math.min(1,Math.max(0,(Math.abs(x(d)-x(power))-19)/5)));
    labels.style('fill',d=>d<=power?'#144ea3':'#8fa2ba');
    rocket.attr('transform','translate('+px+','+py+')');
  }
  function layout(w,h){
    if(w<100||h<42)return;
    width=w;left=23;span=w-left*2;baseline=h-21;
    lineY=Math.max(14,Math.min(baseline-16,Math.round((baseline+12)/2)));
    svg.attr('viewBox','0 0 '+w+' '+h);
    rule.attr('d','M'+left+','+baseline+'h'+span);
    track.attr('d',arc(maxPower));
    marks.attr('transform',i=>'translate('+x(i)+',0)');
    stems.attr('y1',lineY).attr('y2',baseline+3);
    labels.attr('y',baseline+17);
    marks.select('rect').attr('y',baseline);
    stops.attr('cx',x).attr('cy',lineY);
    render(shown);
  }
  function freeze(){
    manual?.stop();manual=null;playingMove=false;clearTimeout(flameTimer);
    if(index>=0){render(powers[index]);setFlame('idle');}
  }
  // 以榜单播放进度驱动，运动长度取决于本期真实增幅。停留期不抖动。
  function advance(t){
    const end=powers[index];
    if(t>=1||reduced.matches){freeze();return;}
    const u=Math.max(0,t),distance=end-start;
    const jolt=moveDir*(1-u)*(1-u)*-9;
    render(start+distance*u*u*(3-2*u),jolt);
  }
  function draw(next,playing=false){
    if(next===index)return;
    const first=index<0;
    const prev=lastDrawn;
    index=next;lastDrawn=next;
    const s=leaders[index],color=VORONOI_COLORS[s.country];
    const period=data[index].period.replace(/(....)(..)/,'$1.$2');
    const full=(GEOGRAPHY.names[s.country]||s.country)+' · '+s.name;
    const value=AtlasModel.performance(s.rmax),multiple=ratioText(ratios[index]);
    name.text(AtlasTip.displayName(s)).style('--leader-color',color);
    speed.text(value);gain.text(multiple);
    const delta=index?s.rmax/leaders[index-1].rmax-1:0;
    change.text(!index?'首期基准':Math.abs(delta)<1e-7?'与上期持平':
      '较上期 '+(delta>0?'+':'')+(100*delta).toFixed(1)+'%');
    const event=limits.find(d=>d.first===index);
    note.text(event?'首次突破 1 '+event.unit+'Flop/s':'');
    svg.attr('aria-label',period+' 榜首 '+full+'，'+value+'，为首期的 '+multiple+'。横向每格为十倍。');
    const fromPower=prev>=0?powers[prev]:powers[index];
    const dir=prev<0?0:Math.sign(powers[index]-fromPower);
    const diff=Math.abs(powers[index]-fromPower);
    manual?.stop();manual=null;clearTimeout(flameTimer);
    if(first||reduced.matches||diff<1e-7){
      render(powers[index]);setFlame('idle');return;
    }
    setFlame(dir>0?'burn':'off');
    flameTimer=setTimeout(()=>setFlame('idle'),dir>0?620:840);
    playingMove=playing;start=fromPower;moveDir=dir;
    if(!playing){
      const duration=240+Math.min(230,diff*340);
      render(fromPower,dir*-9);
      manual=d3.timer(ms=>advance(ms/duration));
    }
  }
  function frame(phase){
    if(phase===0&&index===data.length-1){render(0);return;}
    if(!playingMove)return;
    const duration=.53+Math.min(.39,Math.abs(powers[index]-start)*.65);
    advance((phase-index)/duration);
  }
  new ResizeObserver(([{contentRect:r}])=>layout(r.width,r.height)).observe(svg.node());
  window.leaderFlight={draw,frame,freeze};
})();
