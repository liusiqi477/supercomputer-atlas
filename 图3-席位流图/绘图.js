'use strict';

document.getElementById('slot-3').insertAdjacentHTML('beforebegin', `<section class="panel seat-flow">
  <div class="section-head">
    <h2>全球超算席位演变<span class="chart-help"><button type="button" aria-label="全球超算席位演变的编码与操作说明" aria-describedby="seatsGuide">i</button><span id="seatsGuide" role="tooltip"><b>厚度</b>表示上榜台数，每期共 500 台。<br><b>实线</b>标出当前期次，虚线跟随鼠标。<br><b>筛选</b>原色表示命中席位，浅色表示其余席位。<br><b>操作</b>悬停查看该国台数，点击跳转期次。</span></span></h2>
    <div class="seat-key" aria-label="国家和地区"></div>
    <span id="seat-reading"></span>
  </div>
  <svg id="area-chart" viewBox="0 0 960 265" role="img" aria-label="历期 TOP500 上榜台数堆积面积图" aria-describedby="seat-guide">
    <desc id="seat-guide">色带厚度表示上榜台数</desc>
  </svg>
</section>`);

function connectSeatFlow(pickPeriod){
  // Match the order and geometry of the original seat-flow chart.
  const countries=[
    'United States','Japan','Germany','United Kingdom','France','Other','China'
  ];
  const individual=new Set(countries.filter(key=>key!=='Other'));
  const groupKey=row=>individual.has(row.country)?row.country:'Other';
  const groupName=key=>key==='Other'?'其他':countryName(key);
  const groupColor=key=>key==='Other'?'#c9d7e8':VORONOI_COLORS[key];
  const summarize=rows=>d3.rollup(rows,items=>items.length,groupKey);
  const totals=rawReleases.map(r=>{
    const seats=new Map();
    for(const [country,{count}] of r.byCountry){
      const key=groupKey({country});
      seats.set(key,(seats.get(key)||0)+count);
    }
    return seats;
  });
  const svg=d3.select('#area-chart');
  const x=d3.scaleLinear().domain([0,releases.length-1]).range([47,930]);
  const y=d3.scaleLinear().domain([0,500]).range([222,17]);
  const stack=d3.stack().keys(countries).value((counts,key)=>counts.get(key)||0);
  const layers=stack(totals);
  const area=d3.area().x((_,i)=>x(i)).y0(d=>y(d[0])).y1(d=>y(d[1]));
  const key=d3.select('.seat-key').selectAll('span').data(countries).join('span');
  key.append('i').style('background',groupColor);
  key.append('span').text(groupName);

  const bands=svg.append('g').selectAll('path').data(layers).join('path')
    .attr('class','seat-band')
    .attr('fill',d=>d3.interpolateRgb(groupColor(d.key),'#ffffff')(.8))
    .attr('stroke','#ffffff').attr('stroke-width',.65);
  const dateClip=svg.append('defs').append('clipPath').attr('id','seat-date-window')
    .append('rect').attr('y',17);
  const matching=svg.append('g').attr('clip-path','url(#seat-date-window)')
    .selectAll('path').data(layers).join('path')
    .attr('class','seat-matches').attr('fill',d=>groupColor(d.key));
  const levels=[0,100,200,300,400,500];
  const rules=svg.append('g').selectAll('line').data(levels).join('line')
    .attr('x1',47).attr('x2',930).attr('stroke','#ffffff').attr('stroke-opacity',.43);
  const labels=svg.append('g').selectAll('text').data(levels).join('text')
    .attr('class','seat-axis').attr('x',39).attr('text-anchor','end').text(d=>d);
  const years=svg.append('g').selectAll('text')
    .data([1993,2000,2005,2010,2015,2020,+dates.at(-1).slice(0,4)]).join('text')
    .attr('class','seat-axis').attr('x',year=>x(dates.findIndex(date=>date.startsWith(String(year)))))
    .attr('text-anchor','middle').text(d=>d);
  // 实线跟随播放期次，原有的悬停虚线独立移动。
  const playMarker=svg.append('g').attr('class','seat-playhead')
    .attr('pointer-events','none').attr('aria-hidden','true');
  const playLines=playMarker.selectAll('line').data(['#fff','#15385d']).join('line')
    .attr('y1',15).attr('stroke',color=>color).attr('stroke-width',(_,i)=>i?2:5);
  playMarker.append('path').attr('d','M-6,6H6L0,16Z')
    .attr('fill','#15385d').attr('stroke','#fff').attr('stroke-width',1);
  const guide=svg.append('line').attr('y1',17).attr('stroke','#1d63c9').attr('stroke-width',1.5)
    .attr('stroke-dasharray','4 3').attr('pointer-events','none').attr('display','none');
  const cursor=svg.append('rect').attr('x',47).attr('y',17)
    .attr('width',883).attr('fill','transparent').attr('class','seat-cursor');

  const detailAxes=axes.filter(axis=>axis.key!=='date');
  let counts=totals,filtered=false,lastFilters='';
  let first=0,last=releases.length-1,hasDateFilter=false;
  const seatCount=(index,key)=>index<first||index>last?0:counts[index].get(key)||0;

  function nearest(event){
    return Math.max(0,Math.min(releases.length-1,Math.round(x.invert(d3.pointer(event,svg.node())[0]))));
  }
  function seatCard(index,active){
    if(!active)return null;
    const total=totals[index].get(active)||0;
    const inRange=!hasDateFilter||(index>=first&&index<=last);
    const match=counts[index].get(active)||0;
    return {title:groupName(active)+' · '+dates[index],color:groupColor(active),side:total+' 台',
      sub:filtered?(inRange?'筛选命中 '+match+' 台':'所选时段外'):''};
  }
  cursor.on('pointermove',event=>{
    const index=nearest(event);
    const [px,py]=d3.pointer(event,svg.node());
    const pos=Math.max(0,Math.min(releases.length-1,x.invert(px)));
    const a=Math.floor(pos),b=Math.ceil(pos),v=y.invert(py);
    // 色带边界在相邻榜单间线性插值，按鼠标实际位置高亮。
    const active=layers.find(layer=>{
      const lo=layer[a][0]+(layer[b][0]-layer[a][0])*(pos-a);
      const hi=layer[a][1]+(layer[b][1]-layer[a][1])*(pos-a);
      return hi>lo&&v>=lo&&v<=hi;
    })?.key;
    guide.attr('display',null).attr('x1',x(index)).attr('x2',x(index));
    AtlasTip.show(event,'seats-'+index+'-'+active,()=>seatCard(index,active));
  }).on('pointerleave',()=>{guide.attr('display','none');AtlasTip.hide();})
    .on('click',event=>pickPeriod(nearest(event)));

  function drawMatching(){
    matching.attr('d',layer=>area(layer.map(([lo],i)=>[lo,lo+(counts[i].get(layer.key)||0)])));
  }
  function layoutSeatChart(){
    const node=svg.node();
    if(!node.clientWidth||!node.clientHeight)return;
    const height=960*node.clientHeight/node.clientWidth;
    const bottom=height-29;
    svg.attr('viewBox','0 0 960 '+height);
    y.range([bottom,17]);
    bands.attr('d',area);
    drawMatching();
    rules.attr('y1',y).attr('y2',y);
    labels.attr('y',value=>y(value)+5);
    years.attr('y',height-7);
    dateClip.attr('height',bottom-17);
    playLines.attr('y2',bottom);
    cursor.attr('height',bottom-17);guide.attr('y2',bottom);
  }
  new ResizeObserver(layoutSeatChart).observe(svg.node());
  layoutSeatChart();

  return function drawSeats(index,acceptCountry,dateRange){
    const activeAxes=detailAxes.filter(axis=>axis.range||axis.selected?.size);
    const useChartFilters=Boolean(dateRange||activeAxes.length);
    const filters=JSON.stringify([view.continent,[...view.countries],
      activeAxes.map(axis=>[axis.key,axis.range||[...axis.selected]])]);
    if(filters!==lastFilters){
      lastFilters=filters;
      const unrestricted=!activeAxes.length&&!view.continent&&view.countries.size===countryKeys.length;
      counts=unrestricted?totals:releases.map(rows=>summarize(rows.filter(row=>acceptCountry(row)&&activeAxes.every(axis=>{
        if(axis.range)return row[axis.key]>=axis.range[0]&&row[axis.key]<=axis.range[1];
        return axis.selected.has(row[axis.key]);
      }))));
      drawMatching();
    }
    playMarker.attr('transform','translate('+x(index)+',0)');
    // 只有显式的日期筛选才裁剪色带，播放时始终保留全部历史。
    hasDateFilter=Boolean(dateRange);
    first=dateRange?d3.bisectLeft(dateAt,dateRange[0]):0;
    last=dateRange?d3.bisectRight(dateAt,dateRange[1])-1:releases.length-1;
    const left=x(Math.max(0,first-.5));
    const right=x(Math.min(releases.length-1,last+.5));
    dateClip.attr('x',left).attr('width',Math.max(0,right-left));
    filtered=useChartFilters||Boolean(view.continent)||view.countries.size<countryKeys.length;
    $('seat-guide').textContent='色带厚度表示上榜台数，实线标出当前期次 '+dates[index]+
      (filtered?'，原色表示命中席位，浅色表示其余席位。':'。');
    const count=key=>seatCount(index,key);
    $('seat-reading').textContent='中国 '+count('China')+' 台 · 美国 '+count('United States')+' 台';
  };
}
