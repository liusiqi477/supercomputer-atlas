'use strict';
// 本图的页面结构与绘图逻辑。总览与单图预览共用此文件。
document.getElementById('slot-2').insertAdjacentHTML('beforebegin', `<section class="panel"><div class="section-head"><h2>硬件与使用领域<span class="chart-help"><button type="button" aria-label="硬件与使用领域的编码与操作说明" aria-describedby="parallelGuide">i</button><span id="parallelGuide" role="tooltip"><b>连线</b>每条代表一次上榜，彩色区分国家或地区，同一时段内未选中的记录以浅灰色显示。分类内按国家分组排列，性能轴为对数刻度。<br><b>圆环</b>显示筛选后各类别的记录占比。<br><b>操作</b>拖选年份或性能，点击类别筛选。拖动轴标题换序，点击连线定位单机。</span></span></h2></div><div id="pies" aria-label="四个维度的筛选记录构成"></div><div class="filter-well"><div id="chips" aria-label="已选条件"></div></div><div class="parallel-scroll"><div class="parallel-stage"><canvas id="lineCanvas"></canvas><svg id="parallel" role="group" aria-label="五轴平行坐标"></svg></div></div><span id="selectionReading" hidden></span></section>`);

const sideRoot = document.getElementById('filterHost')?.shadowRoot;
const $ = id => document.getElementById(id) || sideRoot?.getElementById(id);
const rawReleases = SYSTEM_DATA.releases;
const countryName = value => GEOGRAPHY.names[value] || value;
const architectureNames = {
  Cluster: '集群', MPP: '大规模并行', SMP: '对称多处理',
  Constellations: '多共享内存节点', 'Single Processor': '单处理器', SIMD: '单指令多数据'
};
const segmentNames = {
  Industry: '工商业', Research: '科研', Academic: '学术', Government: '政府',
  Vendor: '厂商', Classified: '保密机构', Others: '其他'
};
const dates = rawReleases.map(r => r.period.slice(0, 4) + '.' + r.period.slice(4));
const releases = rawReleases.map(release=>release.systems);
const allRows = releases.flat();
const byKey = new Map(allRows.map(row => [row.key, row]));
function performance(value) {
  const units = [[1000, 'EFlop/s'], [1, 'PFlop/s'], [.001, 'TFlop/s'], [1e-6, 'GFlop/s']];
  const [factor, unit] = units.find(([factor]) => value >= factor) || units[3];
  return (value / factor).toLocaleString('zh-CN', {maximumFractionDigits: 2}) + ' ' + unit;
}
function showTip(event, row) {
  hoveredKey = row.key; emphasize();window.atlasDashboard?.hoverLine(row);
  AtlasTip.show(event,'line-'+row.key,()=>selectedRows.includes(row)?AtlasTip.machine(row,row.edition):null);
}
function clearLine(){
  hoveredKey=null;emphasize();window.atlasDashboard?.hoverLine(null);
}
function hideTip(){AtlasTip.hide();clearLine();}

function drawTable() {
  if(sideRoot){window.atlasDashboard?.drawDetails();return;}
  if (!$('records').open) return;
  const query = $('search').value.trim().toLowerCase();
  const rankQuery = /^#\d+$/.test(query);
  const rows = selectedRows.filter(row => rankQuery ? row.rank === Number(query.slice(1)) : !query
    || [row.name, row.site, row.country, row.vendor, countryName(row.country), dates[row.edition]]
      .some(value => String(value).toLowerCase().includes(query)) || String(row.rank) === query);
  const tableRows = d3.select('#rows').selectAll('tr').data(rows.slice(0, visibleLimit), row => row.key).join('tr')
    .attr('tabindex', 0).attr('aria-selected', row => pinnedKey === row.key)
    .on('pointermove', showTip).on('pointerleave', hideTip)
    .on('click', (_, row) => {pinnedKey = row.key; emphasize(); drawTable();})
    .on('keydown', (event, row) => {if (event.key === 'Enter') {pinnedKey = row.key; emphasize(); drawTable();}});
  tableRows.each(function (row) {
    const node = d3.select(this); node.selectAll('*').remove();
    node.append('td').text(dates[row.edition]); node.append('td').text('#' + row.rank);
    const identity = node.append('td'); identity.append('span').text(row.name); identity.append('small').text(row.site);
    for (const value of [countryName(row.country), row.vendor, architectureNames[row.architecture], segmentNames[row.segment]]) node.append('td').text(value);
  });
  $('tableCount').textContent = '显示 ' + Math.min(visibleLimit, rows.length).toLocaleString() + ' / ' + rows.length.toLocaleString() + ' 条';
  $('moreRows').hidden = visibleLimit >= rows.length;
}
const dateAt = rawReleases.map(r => Date.UTC(+r.period.slice(0,4), +r.period.slice(4)-1));
const integrated = Boolean($('world'));
const topY = integrated ? 34 : 42, bottomY = integrated ? 306 : 357;
const axes = [
  {key:'date', title:'年份', scale:d3.scaleUtc().domain(d3.extent(dateAt)).range([bottomY,topY])},
  {key:'country', title:'国家／地区', label:countryName},
  {key:'rmax', title:'HPL 实测性能', scale:d3.scaleLog().domain(d3.extent(allRows,r=>r.rmax)).range([bottomY,topY])},
  {key:'rank', title:'全球名次', scale:d3.scaleLinear().domain([1,500]).range([topY,bottomY])},
  {key:'vendor', title:'整机厂商', label:v=>v},
  {key:'architecture', title:'整机架构', label:v=>architectureNames[v] || v},
  {key:'segment', title:'使用领域', label:v=>segmentNames[v] || v}
].filter(a => integrated ? !['country','rank'].includes(a.key) : a.key !== 'rmax');
const svg = d3.select('#parallel');
const canvas = $('lineCanvas');
const ctx = canvas.getContext('2d');
const trackWidth = 20;
const height = integrated ? 314 : 400;
let width = 0;
let order = [...axes];
let periodLines = [], selectedRows = [], mutedRows = [];
let hoveredKey = null, pinnedKey = null, visibleLimit = 200;
let hoverCategory = null;
let pendingFrame = 0;
const VENDOR_TOP = 10;
const formatDate = d3.utcFormat('%Y.%m.%d');
const axisColors={
  date:'#6d8cb8', rmax:'#1d63c9', vendor:'#2e6fc4', architecture:'#4380cb', segment:'#5489c9'
};
const highlight=svg.append('path').attr('class','highlight').style('stroke-width',2.2);
const rowColor=row=>window.atlasDashboard?.lineColor(row)||'#9db4d1';
const timeValue = (row,axis) => axis.key === 'date' ? dateAt[row.edition] : row[axis.key];

function layoutAxis(axis) {
  axis.group = svg.append('g').attr('data-axis',axis.key).style('--axis-ink',axisColors[axis.key]);
  const title = axis.group.append('text').attr('class','axis-title').attr('y',22).text(axis.title);
  title.on('pointermove.definition',event=>{
    if(event.buttons||tailTrigger)return;
    event.stopPropagation();clearLine();
    AtlasTip.show(event,'axis-'+axis.key,()=>({description:axisDefinitions[axis.key]}));
  }).on('pointerleave.definition',hideTip);
  title.call(d3.drag().container(()=>svg.node()).on('drag', event => {
    title.attr('x',event.x-axis.x);
  }).on('end',event=>{
    const nearest = d3.leastIndex(order, a=>Math.abs(a.x-event.x));
    order.splice(order.indexOf(axis),1);
    order.splice(nearest,0,axis);
    title.attr('x',0);
    layout();
  }));
  if (axis.scale) drawContinuous(axis);
  else drawCategorical(axis);
}

function drawContinuous(axis) {
  const group = axis.group;
  group.append('rect').attr('class','axis-track').attr('x',-10).attr('y',topY)
    .attr('width',trackWidth).attr('height',bottomY-topY);
  const ticks = axis.key==='date' ? d3.axisLeft(axis.scale).ticks(d3.utcYear.every(4)).tickFormat(d3.utcFormat('%Y'))
    : axis.key==='rmax' ? d3.axisLeft(axis.scale).tickValues([1e-6,.001,1,1000]).tickFormat(v=>performance(v).replace('Flop/s',''))
    : d3.axisLeft(axis.scale).tickValues([1,50,100,150,200,250,300,350,400,450,500]);
  group.append('g').attr('class','scale').attr('transform','translate(-10,0)').call(ticks.tickSize(-trackWidth).tickPadding(4));
  if(integrated && axis.key==='date'){
    axis.band=group.append('rect').attr('class','anchor-band').attr('x',-10).attr('width',20).attr('pointer-events','none');
    const hit=group.append('rect').attr('x',-15).attr('width',30).attr('y',topY).attr('height',bottomY-topY)
      .attr('fill','transparent').style('cursor','ns-resize').style('touch-action','none');
    hit.call(d3.drag().container(()=>group.node()).on('start',()=>window.atlasDashboard?.stop())
      .on('drag end',e=>{
        const other=d3.leastIndex(dateAt,t=>Math.abs(axis.scale(t)-e.y));
        window.atlasDashboard?.extend(other);
      }));
    hit.on('dblclick',()=>clearAxis(axis));
    return;
  }
  axis.brush = d3.brushY().extent([[-12,topY],[12,bottomY]]).handleSize(8).on('brush end',event=>{
    axis.range = event.selection ? event.selection.map(y=>+axis.scale.invert(y)).sort(d3.ascending) : null;
    if (event.type==='end') {
      cancelAnimationFrame(pendingFrame); pendingFrame=0; refresh();
    } else if (!pendingFrame) {
      pendingFrame=requestAnimationFrame(()=>{pendingFrame=0; refresh();});
    }
  });
  axis.control=group.append('g').attr('class','brush').call(axis.brush);
  axis.control.on('dblclick.clear', event=>{event.preventDefault();axis.control.call(axis.brush.move,null);});
}

// Segment 是部署机构分类。术语依据 TOP500 Description、TOP500 市场分类及 LLNL 并行计算教程。
// Constellations 采用 Dongarra 等对 TOP500 历史架构的定义。
const categoryGlossary={
  architecture:{
    Cluster:'多台独立计算机联网协作。',
    MPP:'大量节点高速互连，各有本地内存。',
    SMP:'对等处理器共享主存和操作系统。',
    SIMD:'一条指令同时处理多个数据元素。',
    Constellations:'节点内共享内存，每个节点的处理器数多于节点总数。',
    'Single Processor':'系统只有一个主处理器。'
  },
  segment:{
    Academic:'高校等教育机构。',
    Industry:'银行、制造企业等商业机构。',
    Research:'科研院所或实验室。',
    Government:'政府部门或所属机构。',
    Vendor:'部署单位为计算机厂商。',
    Classified:'榜单将部署单位列为保密类别。',
    Others:'未归入上述类别的机构。'
  },
  vendor:{
    IBM:'国际商业机器公司',
    'Hewlett-Packard':'惠普公司',
    Lenovo:'联想集团',
    'Cray Inc.':'克雷，超级计算机制造商。',
    SGI:'Silicon Graphics（硅图）',
    HPE:'慧与（Hewlett Packard Enterprise）',
    'Self-made':'由部署方或项目团队自行集成。'
  }
};
const axisDefinitions={
  date:'TOP500 榜单发布年月。',
  rmax:'LINPACK 实测的最高浮点运算速率。',
  vendor:'整机的制造商或供应商。',
  architecture:'处理器、内存和节点的组织方式。',
  segment:'按部署机构分类，如高校、企业。'
};
const showCategoryLabel=c=>c.h>=14;
function categoryCard(axis,c){
  const description=c.tail?'点击展开，再点收起。':
    categoryGlossary[axis.key]?.[c.value]||axisDefinitions[axis.key];
  // 窄色块没有轴标签，只有这些类别需要补名称。
  return {title:showCategoryLabel(c)?'':axis.label(c.value),description};
}
function drawCategorical(axis) {
  axis.selected = new Set();
  const ranked = SYSTEM_DATA.ranked[axis.key].map(([value,count])=>({value,count}));
  const minCount=15/(bottomY-topY)*allRows.length;
  let headN=ranked.findIndex(d=>d.count<minCount);
  if(headN<4)headN=4;
  if(headN>VENDOR_TOP)headN=VENDOR_TOP;
  if (axis.key==='vendor' && ranked.length>headN+2) {
    const head = ranked.slice(0,headN);
    const rest = ranked.slice(headN);
    const tail = rest.map(d=>d.value);
    axis.categories = head.concat({value:'__other__',count:d3.sum(rest,d=>d.count),tail});
    axis.tail = tail;
    axis.displayKey = v => head.some(d=>d.value===v) ? v : '__other__';
    const baseLabel = axis.label;
    axis.label = v => v==='__other__' ? '其他 '+tail.length+' 家' : baseLabel(v);
  } else {
    axis.categories = ranked;
    axis.displayKey = v => v;
  }
  let y=topY;
  axis.centers=new Map();
  for (const cat of axis.categories) {
    cat.y=y; cat.h=(bottomY-topY)*cat.count/allRows.length;
    axis.centers.set(cat.value,y+cat.h/2);
    y+=cat.h;
  }
  axis.blocks=axis.group.selectAll('.category').data(axis.categories).join('g').attr('class','category')
    .attr('role','button').attr('tabindex',0).attr('aria-label',c=>axis.label(c.value))
    .on('click',(e,c)=>{if(c.tail){openTailPanel(axis,e);return;}toggleCategory(axis,c.value);})
    .on('keydown',(e,c)=>{if(['Enter',' '].includes(e.key)){e.preventDefault();if(c.tail)openTailPanel(axis,e);else toggleCategory(axis,c.value);}});
  axis.blocks.append('rect').attr('class','block').attr('x',-10).attr('width',20).attr('rx',2)
    .attr('y',c=>c.y).attr('height',c=>c.h);
  axis.blocks.filter(c=>c.tail).attr('aria-controls','tailPanel').attr('aria-expanded','false');
  axis.blocks.on('pointerenter.card focus.card',(e,c)=>{
    if(e.buttons||tailTrigger)return;
    clearLine();hoverCategory={axis,value:c.value};paint();
    AtlasTip.show(e,axis.key+'-'+c.value,()=>categoryCard(axis,c));
  }).on('pointermove.card',e=>e.stopPropagation())
    .on('pointerleave.card blur.card',()=>{hoverCategory=null;paint();hideTip();});
  axis.blocks.filter(showCategoryLabel).append('text').attr('class','cat-label').attr('x',-14)
    .attr('y',c=>c.y+c.h/2+3).text(c=>axis.label(c.value));
}
let tailTrigger=null;
function closeTailPanel(){
  const box=$('tailPanel');
  if(box)box.hidden=true;
  tailTrigger?.setAttribute('aria-expanded','false');
  tailTrigger=null;
}
function openTailPanel(axis,event){
  const trigger=event.currentTarget;
  let box=$('tailPanel');
  hideTip();
  if(hoverCategory){hoverCategory=null;paint();}
  if(box&&!box.hidden){closeTailPanel();return;}
  if(!box){
    box=document.createElement('div');
    box.id='tailPanel';box.className='tail-panel';
    box.setAttribute('role','group');box.setAttribute('aria-label','其他整机厂商');
    document.body.appendChild(box);
    const body=d3.select(box);
    body.append('b').text('其他 '+axis.tail.length+' 家厂商');
    body.append('div').attr('class','tail-list').selectAll('button').data(axis.tail).join('button')
      .text(v=>v).on('click',(_,v)=>toggleCategory(axis,v));
  }
  tailTrigger=trigger;
  trigger.setAttribute('aria-expanded','true');
  box.hidden=false;
  syncTailPanel(axis);
  const r=trigger.getBoundingClientRect(),gap=10;
  const left=r.right+gap+box.offsetWidth<=innerWidth-8?r.right+gap:r.left-box.offsetWidth-gap;
  box.style.left=Math.max(8,left)+'px';
  box.style.top=Math.max(8,Math.min(r.top,innerHeight-box.offsetHeight-8))+'px';
  if(event.type==='keydown')box.querySelector('button')?.focus();
}
function syncTailPanel(axis){
  if(!tailTrigger)return;
  d3.select('#tailPanel').selectAll('button').classed('on',v=>axis.selected.has(v))
    .attr('aria-pressed',v=>String(axis.selected.has(v)));
}
document.addEventListener('pointerdown',event=>{
  if(!tailTrigger)return;
  const path=event.composedPath();
  if(!path.includes(tailTrigger)&&!path.includes($('tailPanel')))closeTailPanel();
},true);
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||!tailTrigger)return;
  const trigger=tailTrigger;closeTailPanel();trigger.focus();AtlasTip.hide();
  event.preventDefault();event.stopImmediatePropagation();
});
function toggleCategory(axis,value) {
  if (axis.selected.has(value)) axis.selected.delete(value);
  else axis.selected.add(value);
  refresh(true);
}
function axisCard(event,title,value){
  AtlasTip.show(event,'axis-value-'+title+value,()=>({title:value}));
}
axes.forEach(layoutAxis);
// 仅在记录第一次进入视图时计算连续轴和分类中心坐标。
const countryOrder=new Map([...SYSTEM_DATA.ranked.country]
  .sort((a,b)=>b[1]-a[1]||d3.ascending(a[0],b[0])).map(([c],i)=>[c,i]));
axes.forEach((axis,index)=>{axis.slot=index;});
let spreadTimer=null;
function arrangeLines(animate=false){
  if(!integrated||!window.atlasDashboard)return;
  spreadTimer?.stop();spreadTimer=null;
  const moving=[];
  const tween=animate && periodLines.length<=1500 &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches;
  for(const [i,axis] of order.entries()){
    if(axis.scale)continue;
    const groups=d3.group(periodLines,r=>axis.displayKey(r[axis.key]));
    const prev=order[i-1],next=order[i+1];
    // 同一国家内尽量沿用相邻轴的顺序。右侧尚未布局，用类别中心避免上次筛选影响本次排列。
    const nextY=!next?()=>0:next.scale?r=>r.y[next.slot]:r=>next.centers.get(next.displayKey(r[next.key]));
    for(const cat of axis.categories){
      const rows=groups.get(cat.value);
      if(!rows)continue;
      rows.sort((a,b)=>countryOrder.get(a.country)-countryOrder.get(b.country)
        ||(prev && a.y[prev.slot]-b.y[prev.slot])||nextY(a)-nextY(b)
        ||a.edition-b.edition||a.rank-b.rank);
      const span=cat.h*.88;
      rows.forEach((row,j)=>{
        const y=cat.y+cat.h/2+((j+.5)/rows.length-.5)*span;
        if(tween && Math.abs(y-row.y[axis.slot])>.1) moving.push([row,axis.slot,row.y[axis.slot],y]);
        row.y[axis.slot]=y;
      });
    }
  }
  if(moving.length){
    // 绘图、高亮、鼠标命中始终读取同一组坐标。
    const move=t=>{for(const [row,slot,y0,y1] of moving)row.y[slot]=y0+(y1-y0)*t;};
    move(0);
    spreadTimer=d3.timer(ms=>{
      const t=Math.min(1,ms/160);
      move(d3.easeCubicOut(t));paint();emphasize();
      if(t===1){spreadTimer.stop();spreadTimer=null;}
    });
  }
}
function layout() {
  width=$('lineCanvas').parentElement.clientWidth;
  svg.attr('viewBox','0 0 '+width+' '+height).attr('preserveAspectRatio','none');
  const ratio=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.round(width*ratio); canvas.height=Math.round(height*ratio);
  ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
  order.forEach((a,i)=>{
    a.x=52+i*(width-104)/(order.length-1);
    a.group.attr('transform','translate('+a.x+',0)');
  });
  if(!integrated||window.atlasDashboard){arrangeLines();paint();emphasize();}
  window.atlasDashboard?.orderPies();
}
function traceLine(row){
  for(let i=1;i<order.length;i++){
    const a=order[i-1],b=order[i];
    ctx.moveTo(a.x+10,row.y[a.slot]);ctx.lineTo(b.x-10,row.y[b.slot]);
  }
}
function paint() {
  ctx.clearRect(0,0,width,height);
  // 未命中记录统一使用浅灰色，一次描边使重叠处保持浅淡。
  const focused=row=>pinnedKey ? row.key===pinnedKey :
    !hoverCategory || hoverCategory.axis.displayKey(row[hoverCategory.axis.key])===hoverCategory.value;
  if(mutedRows.length||hoverCategory||pinnedKey){
    ctx.strokeStyle='#d3d3d3';
    ctx.lineWidth=.85;
    ctx.globalAlpha=.62;
    ctx.beginPath();
    for(const row of mutedRows)traceLine(row);
    if(hoverCategory||pinnedKey)for(const row of selectedRows)if(!focused(row))traceLine(row);
    ctx.stroke();
  }
  const n=selectedRows.length||1;
  const baseWidth=n<=500?1.2+.4*Math.min(1,(500-n)/400):Math.max(.85,1.2*(500/n)**.18);
  const baseAlpha=Math.min(.75,Math.max(.055,.4*(500/n)**.68));
  ctx.lineWidth=hoverCategory?baseWidth+.4:baseWidth;
  ctx.globalAlpha=hoverCategory?Math.min(.95,baseAlpha+.45):baseAlpha;
  for(const row of selectedRows){
    if(!focused(row))continue;
    ctx.strokeStyle=integrated?rowColor(row):'steelblue';
    ctx.beginPath();
    traceLine(row);
    ctx.stroke();
  }
  ctx.globalAlpha=1;
}
function emphasize() {
  const row=byKey.get(hoveredKey || pinnedKey);
  const path=row?order.slice(1).map((b,i)=>{
    const a=order[i];return 'M'+(a.x+10)+','+row.y[a.slot]+'L'+(b.x-10)+','+row.y[b.slot];
  }).join(''):null;
  highlight.attr('d',path).style('stroke',row?rowColor(row):null);
}
function describe(axis) {
  if(axis.selected?.size) return [...axis.selected].map(axis.label).join('、');
  if(!axis.range) return '';
  if(axis.key==='rmax') return axis.range.map(performance).join(' — ');
  if(axis.key==='date') return axis.range.map(formatDate).join(' 至 ');
  return '名次 '+Math.ceil(axis.range[0])+'–'+Math.floor(axis.range[1]);
}
function refresh(animate=false) {
  clearLine(); if(!integrated)pinnedKey=null; visibleLimit=200;
  const range=axes.find(a=>a.key==='date')?.range;
  const start=range?d3.bisectLeft(dateAt,range[0]):0;
  const end=range?d3.bisectRight(dateAt,range[1]):releases.length;
  periodLines=!range?allRows:end===start+1?releases[start]:releases.slice(start,end).flat();
  selectedRows=[];mutedRows=[];
  for(const row of periodLines){
    const matches=(!window.atlasDashboard || window.atlasDashboard.accept(row)) && axes.every(a=>{
      if(a.range){const value=timeValue(row,a);return value>=a.range[0] && value<=a.range[1];}
      return !a.selected?.size || a.selected.has(row[a.key]);
    });
    (matches?selectedRows:mutedRows).push(row);
    row.y ??= axes.map(a=>a.scale ? a.scale(timeValue(row,a)) : a.centers.get(a.displayKey(row[a.key])));
  }
  for(const a of axes.filter(a=>a.blocks)){
    if(a.tail)syncTailPanel(a);
    const picked=c=>c.tail?c.tail.some(v=>a.selected.has(v)):a.selected.has(c.value);
    a.blocks.classed('picked',picked).attr('aria-pressed',c=>picked(c));
    if(a.tail){
      const n=a.tail.filter(v=>a.selected.has(v)).length;
      const other=a.blocks.filter(c=>c.tail);
      other.select('.cat-label').text(n?'其他 '+(a.tail.length)+' 家 · 已选 '+n:'其他 '+a.tail.length+' 家');
    }
  }
  $('selectionReading').textContent=axes.map(describe).filter(Boolean).join(' · ');
  if($('tableCount'))$('tableCount').textContent=selectedRows.length.toLocaleString()+' 条';
  arrangeLines(animate);paint();emphasize();drawTable();
  window.atlasDashboard?.update();
}
function nearest(event){
  const [x,y]=d3.pointer(event,svg.node());
  const i=order.findIndex((a,j)=>j>0 && x>=order[j-1].x+10 && x<=a.x-10);
  if(i<1 || y<topY || y>bottomY) return null;
  const a=order[i-1], b=order[i], fraction=(x-a.x-10)/(b.x-a.x-20);
  let nearest=null, best=3;
  for(const row of selectedRows){
    const distance=Math.abs(y-row.y[a.slot]*(1-fraction)-row.y[b.slot]*fraction);
    if(distance<best){nearest=row;best=distance;}
  }
  return nearest;
}
let pressedLine=null;
svg.on('pointerdown.selectLine',e=>{
  pressedLine=integrated&&e.button===0&&e.target===svg.node()?nearest(e):null;
}).on('pointercancel.selectLine',()=>{pressedLine=null;}).on('pointermove',e=>{
  if(tailTrigger)return;
  if(integrated&&!e.buttons){
    const axis=axes.find(a=>a.scale&&a.group.node().contains(e.target)&&!e.target.closest('.axis-title'));
    if(axis){
      const y=d3.pointer(e,svg.node())[1];
      if(y>=topY&&y<=bottomY){
        hoveredKey=null;emphasize();window.atlasDashboard?.hoverLine(null);
        const v=axis.scale.invert(y);
        if(axis.key==='date')axisCard(e,'榜单期次',dates[d3.leastIndex(dateAt,t=>Math.abs(t-v))]);
        else axisCard(e,'实测性能',AtlasTip.rate(v));
        return;
      }
    }
  }
  const row=!e.buttons && e.target===svg.node() && nearest(e);
  if(row)showTip(e,row);else hideTip();
}).on('pointerleave',hideTip).on('click.selectLine',e=>{
  if(integrated&&e.target===svg.node()&&pressedLine)window.atlasDashboard.choose(pressedLine);
  pressedLine=null;
});
function clearAxis(axis){
  if(axis.control)axis.control.call(axis.brush.move,null);
  else{axis.range=null;window.atlasDashboard?.clearOffset();refresh();}
}
($('reset')||$('resetFilters')).onclick=()=>{
  closeTailPanel();window.atlasDashboard?.clear();
  for(const a of axes){a.selected?.clear(); if(a.range)clearAxis(a);}
  order=[...axes];$('search').value='';layout();refresh();
};
$('records').ontoggle=drawTable;
$('search').oninput=()=>{visibleLimit=200;drawTable();};
if($('moreRows'))$('moreRows').onclick=()=>{visibleLimit+=200;drawTable();};

// 联动入口在时间轴初始化后统一刷新，避免先绘制两遍全量历史。
layout();
if(!integrated)refresh();
new ResizeObserver(()=>{if(canvas.parentElement.clientWidth!==width) layout();}).observe(canvas.parentElement);
new ResizeObserver(()=>{
  if(parent!==window)parent.postMessage({kind:'height',height:Math.ceil(document.body.getBoundingClientRect().height+16)},'*');
}).observe(document.body);

function chips(){
  const items=[];
  function add(type,key,label,remove,color){items.push({type,key,label,remove,color});}
  if(view.continent)add('region',view.continent,view.continent,()=>{$('continent').value='';view.continent='';refresh();},'#755d83');
  if(view.countries.size<=4)for(const c of view.countries){
    add('country',c,countryName(c),()=>{view.countries.delete(c);refresh();},VORONOI_COLORS[c]);
  }
  for(const a of axes){
    if(a.range&&(a!==dateAxis||view.offset)){
      add(a.key,'range',describe(a),()=>clearAxis(a),axisColors[a.key]);
    }
    if(!a.selected)continue;
    for(const v of a.selected){
      add(a.key,v,a.label(v),()=>toggleCategory(a,v),axisColors[a.key]);
    }
  }
  d3.select('#chips').selectAll('button').data(items,d=>d.type+'|'+d.key).join('button')
    .text(d=>d.label+' ×').attr('aria-label',d=>'清除 '+d.label)
    .style('--chip-ink',d=>d.color).style('--chip-bg',d=>d3.interpolateRgb(d.color,'#ffffff')(.88))
    .on('click',(_,d)=>d.remove());
}

// Each ring encodes the composition of the matching records within one dimension.
function pieCategory(a,row){
  if(a.key==='date')return Math.floor(Number(dates[row.edition].slice(0,4))/10)*10+' 年代';
  if(a.key==='rmax'){
    const ranges=['< 1 G','1 G–1 T','1 T–1 P','1 P–1 E','≥ 1 E'];
    return ranges[d3.bisectRight([1e-6,.001,1,1000],row.rmax)];
  }
  return a.label(row[a.key]);
}
const pieKeys=new Map();
for(const a of axes.filter(a=>a.key!=='date')){
  const totals=a.key==='rmax'
    ?d3.rollups(allRows,rs=>rs.length,r=>pieCategory(a,r)).sort((x,y)=>y[1]-x[1])
    :SYSTEM_DATA.ranked[a.key].map(([value,count])=>[a.label(value),count]);
  pieKeys.set(a.key,totals.length>6?[...totals.slice(0,5).map(d=>d[0]),'其余类别']:totals.map(d=>d[0]));
}
function orderPies(){
  const cards=d3.select('#pies').selectAll('figure').data(order.filter(a=>a!==dateAxis),a=>a.key).join(enter=>{
    const fig=enter.append('figure').attr('tabindex',0);
    fig.append('svg').attr('viewBox','-18 -18 36 36');
    fig.append('figcaption');return fig;
  }).order();
  cards.attr('data-key',a=>a.key).style('--axis-ink',a=>axisColors[a.key]);
  // 复用各轴的绘制位置，换序后圆环仍在对应轴的正上方。
  cards.style('left',a=>a.x+'px');
  cards.select('figcaption').text(a=>a.key==='rmax'?'性能':a.title);
  return cards;
}
function drawPies(){
  const cards=orderPies();
  cards.each(function(a){
    const keys=pieKeys.get(a.key);
    const counts=d3.rollup(selectedRows,rs=>rs.length,r=>{
      const k=pieCategory(a,r);return keys.includes(k)?k:'其余类别';
    });
    const slices=d3.pie().sort(null).value(k=>counts.get(k)||0)(keys);
    const fig=d3.select(this);
    const tint=d3.interpolateLab(axisColors[a.key],'#ffffff');
    const rows=slices.filter(d=>d.value>0).sort((a,b)=>b.value-a.value).map(d=>({
      label:d.data,count:AtlasTip.number(d.value)+' 条',color:tint(d.index*.145),
      percent:AtlasTip.pct(d.value,selectedRows.length)
    }));
    this.cardData={list:rows};
    fig.attr('aria-label',a.title+' '+rows.map(r=>[r.label,r.count,r.percent].join(' ')).join('，'));
    AtlasTip.bind(this,'pie-'+a.key,()=>this.cardData);
    const g=fig.select('svg');g.selectAll('circle').data([0]).join('circle').attr('r',16).attr('fill',tint(.88));
    g.selectAll('path').data(slices).join('path').attr('d',d3.arc().innerRadius(9.5).outerRadius(16))
      .attr('fill',d=>tint(d.index*.145)).attr('stroke','#ffffff').attr('stroke-width',.45);
  });
}
