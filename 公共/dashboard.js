'use strict';
const continents={"亚洲": ["China", "Cyprus", "Hong Kong", "India", "Indonesia", "Israel", "Japan", "Kazakhstan", "Malaysia", "Oman", "Philippines", "Qatar", "Saudi Arabia", "Singapore", "South Korea", "Taiwan", "Thailand", "Turkey", "United Arab Emirates", "Uzbekistan", "Vietnam"], "欧洲": ["Austria", "Belarus", "Belgium", "Bulgaria", "Croatia", "Czechia", "Denmark", "Finland", "France", "Germany", "Greece", "Hungary", "Iceland", "Ireland", "Italy", "Liechtenstein", "Luxembourg", "Netherlands", "Norway", "Poland", "Portugal", "Russia", "Slovakia", "Slovenia", "Spain", "Sweden", "Switzerland", "United Kingdom"], "北美洲": ["Canada", "Mexico", "Puerto Rico", "United States"], "南美洲": ["Argentina", "Brazil", "Colombia", "Peru", "Venezuela"], "非洲": ["Egypt", "Morocco", "Nigeria", "South Africa"], "大洋洲": ["Australia", "New Zealand"]};

const view = {current:47, countries:new Set(), continent:'', offset:0, timer:null, descending:true};
const totalByCountry=d3.rollup(allRows,rows=>rows.length,r=>r.country);
const countryKeys=[...totalByCountry.keys()].sort((a,b)=>totalByCountry.get(b)-totalByCountry.get(a));
view.countries=new Set(countryKeys);
const dateAxis=axes.find(a=>a.key==='date');
const periodMarker=dateAxis.group.append('path').attr('d','M13,-4l-8,4 8,4Z').attr('fill','#202d24').attr('pointer-events','none');
const district=new Map(Object.entries(continents).flatMap(([area,cs])=>cs.map(c=>[c,area])));
const withinRegion=c=>!view.continent || district.get(c)===view.continent;
const prettySpeed=v=>v<1e-6 ? (v*1e9).toLocaleString('zh-CN',{maximumFractionDigits:1})+' MFlop/s' : performance(v);
function syncDateRange(){
  const end=Math.max(0,Math.min(dateAt.length-1,view.current+view.offset));
  dateAxis.range=[dateAt[view.current],dateAt[end]].sort(d3.ascending);
  const pixels=dateAxis.range.map(dateAxis.scale).sort(d3.ascending);
  dateAxis.band.attr('y',pixels[0]).attr('height',Math.max(2,pixels[1]-pixels[0]));
}
function extend(other){
  const delta=other-view.current;
  if(delta===view.offset)return;
  view.offset=delta;syncDateRange();refresh();
}
function accept(row){
  return withinRegion(row.country) && view.countries.has(row.country);
}
function lineColor(row){
  return renderNaturalAtlas.systemColor(row);
}
const periodDuration=650;
let playhead=view.current;
function stopPlayback(){
  if(view.timer){view.timer.stop();view.timer=null;window.leaderFlight.freeze();}
  setPlaying(false);
}
function setPeriod(index){
  view.current=Math.max(0,Math.min(dates.length-1,index));
  if(!view.timer)playhead=view.current;
  syncDateRange();refresh();
}
const lastPeriod=dates.length-1;
const rail=$('chronology');
const positionAt=index=>100*index/lastPeriod+'%';
const eventsByIndex=new Map();
function showDate(index,event){
  const note=eventsByIndex.get(index);
  const leader=releases[index][0];
  if(event.clientX==null&&event.currentTarget===$('time')){
    const rect=rail.getBoundingClientRect();
    event={currentTarget:event.currentTarget,clientX:rect.left+rect.width*index/lastPeriod,clientY:rect.top+rect.height/2};
  }
  AtlasTip.show(event,'date-'+index,()=>({title:dates[index],sub:note?AtlasTip.displayName(leader)+' · '+countryName(leader.country):''}),true);
}
function hideDate(){AtlasTip.hide();}
function goToPeriod(index){
  stopPlayback();
  if(index!==view.current)setPeriod(index);
  else window.leaderFlight.frame(view.current,0);
}
function setPlaying(playing){
  const name=playing?'暂停':'播放';
  $('play').classList.toggle('playing',playing);
  $('play').setAttribute('aria-label',name);
  $('play').dataset.hint=name+'（空格）';
}
function updateTimeline(){
  const i=view.current;
  $('time').value=i;
  $('time').setAttribute('aria-valuetext',dates[i]);
  $('edition').value=i;
  $('editionText').textContent=dates[i];
  $('prevPeriod').disabled=i===0;
  $('nextPeriod').disabled=i===lastPeriod;
  rail.style.setProperty('--progress',positionAt(i));
  d3.select('#milestones').selectAll('button').attr('aria-current',d=>d.index===i?'date':null);
}
$('time').max=lastPeriod;
dates.forEach((d,i)=>{
  $('edition').add(new Option(d,i));
  const year=+d.slice(0,4);
  const end=i===lastPeriod;
  if(!end&&i&&d.slice(0,4)===dates[i-1].slice(0,4))return;
  const tick=d3.select('#yearTicks').append('span').style('left',positionAt(i));
  if(i===0||end||(year%5===0 && lastPeriod-i>=3)){
    tick.attr('class','major').append('b').text(year);
  }
});
const firstLeader=test=>releases.findIndex(rows=>test(rows[0]));
const milestones=[
  {index:0,label:'首期',note:'TOP500 首期榜单'},
  ...[[.001,'T'],[1,'P'],[1000,'E']].map(([threshold,unit])=>({
    index:firstLeader(s=>s.rmax>=threshold),label:'突破 1 '+unit,note:'榜首首次突破 1 '+unit+'Flop/s'
  })),
  {index:firstLeader(s=>s.country==='China'),label:'中国首次登顶',minor:true},
  {index:firstLeader(s=>s.name.includes('TaihuLight')),label:'神威登顶',note:'神威·太湖之光首次登顶',minor:true}
].filter(d=>d.index>=0).sort((a,b)=>a.index-b.index);
for(const d of milestones)eventsByIndex.set(d.index,d.note||d.label);
d3.select('#milestones').selectAll('button').data(milestones).join('button')
  .attr('class',d=>d.index===0?'origin':d.minor?'minor':null)
  .attr('aria-label',d=>dates[d.index]+' '+eventsByIndex.get(d.index))
  .style('left',d=>positionAt(d.index)).text(d=>d.label)
  .on('pointerenter focus',(event,d)=>showDate(d.index,event)).on('pointerleave blur',hideDate)
  .on('click',(_,d)=>{goToPeriod(d.index);hideDate();});
$('time').onpointerdown=stopPlayback;
$('time').onpointermove=e=>{
  const box=rail.getBoundingClientRect();
  const index=Math.round(lastPeriod*(e.clientX-box.left)/box.width);
  showDate(Math.max(0,Math.min(lastPeriod,index)),e);
};
$('time').onpointerleave=$('time').onblur=$('time').onpointercancel=hideDate;
$('time').oninput=e=>{goToPeriod(+$('time').value);showDate(view.current,e);};
$('time').onchange=hideDate;
$('edition').onchange=()=>goToPeriod(+$('edition').value);
$('prevPeriod').onclick=()=>goToPeriod(view.current-1);
$('nextPeriod').onclick=()=>goToPeriod(view.current+1);
$('play').onclick=()=>{
  if(view.timer)return stopPlayback();
  hideDate();
  window.leaderFlight.freeze();
  if(view.current===lastPeriod){
    playhead=0;window.leaderFlight.frame(0,0);setPeriod(0);
  }
  if(Math.floor(playhead)!==view.current)playhead=view.current;
  let previous=0;
  setPlaying(true);
  view.timer=d3.timer(elapsed=>{
    const dt=elapsed-previous;
    previous=elapsed;
    // 按经过的真实时间推进。节点和过渡动画均不增加播放时长。
    playhead=Math.min(lastPeriod,playhead+dt*Number($('playRate').value)/periodDuration);
    const next=Math.floor(playhead);
    if(next!==view.current)setPeriod(next);
    window.leaderFlight.frame(playhead,Math.min(50,dt)/1000);
    if(playhead===lastPeriod)stopPlayback();
  });
};
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
  const target=e.composedPath()[0];
  if(target.closest?.('input:not(#time),select,textarea,summary,[contenteditable]'))return;
  if(e.code==='Space'&&!target.closest?.('button,[role=button]')){
    e.preventDefault();if(!e.repeat)$('play').click();
  }else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();goToPeriod(view.current+(e.key==='ArrowRight'?1:-1));
  }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPlayback();});
Object.keys(continents).forEach(c=>$('continent').add(new Option(c,c)));
$('continent').onchange=()=>{view.continent=$('continent').value;view.countries=new Set(countryKeys);refresh();};
$('countryQuery').oninput=()=>countryList();
$('metric').onchange=()=>{$('countries').scrollTop=0;countryList();};
$('countrySort').onclick=()=>{view.descending=!view.descending;$('countries').scrollTop=0;countryList();};
$('sideToggle').onclick=()=>{
  const expanded=$('sideToggle').getAttribute('aria-expanded')==='true';
  $('sideToggle').setAttribute('aria-expanded',String(!expanded));
  requestAnimationFrame(countryList);
};
$('countries').onscroll=()=>{$('countryChecks').scrollTop=$('countries').scrollTop;};
let hits=new Set(), periodAvailable=true;
// 排行条取图一累计上榜 1 次的色阶，所有国家勾选框共用主题色。
const firstAppearanceColors=new Map(countryKeys.map(c=>
  [c,d3.interpolateRgb(VORONOI_COLORS[c],'#ffffff')(.30)]));
function countryList(){
  const term=$('countryQuery').value.trim().toLowerCase();
  const periodRows=periodAvailable ? releases[view.current].filter(r=>axes.every(a=>{
    if(a.range){const v=timeValue(r,a);return v>=a.range[0] && v<=a.range[1];}
    return !a.selected?.size || a.selected.has(r[a.key]);
  })) : [];
  const metric=$('metric').value;
  const useMean=metric==='mean';
  const direction=view.descending?'降序':'升序';
  $('countrySort').textContent=view.descending?'↓':'↑';
  $('countrySort').dataset.hint=(useMean?'平均性能':'上榜台数')+direction+'，点击切换排序方向';
  $('countrySort').setAttribute('aria-label',$('countrySort').dataset.hint);
  $('countries').parentElement.dataset.metric=metric;
  const totals=d3.rollup(periodRows,rs=>({count:rs.length,mean:d3.mean(rs,r=>r.rmax),sum:d3.sum(rs,r=>r.rmax)}),r=>r.country);
  const scope=[...totals].filter(([c])=>withinRegion(c)).map(([country,stats])=>({country,...stats}));
  const shown=scope.filter(d=>(countryName(d.country)+' '+d.country).toLowerCase().includes(term))
    .sort((a,b)=>(view.descending?-1:1)*(a[metric]-b[metric])||countryName(a.country).localeCompare(countryName(b.country),'zh'));
  const max=d3.max(scope,d=>d[metric])||1;
  for(const [id,enable] of [['checkShown',true],['clearShown',false]]){
    $(id).onclick=()=>{for(const d of shown){if(enable)view.countries.add(d.country);else view.countries.delete(d.country);}refresh();};
  }
  $('countryCount').textContent='已选 '+scope.filter(d=>view.countries.has(d.country)).length+' / '+scope.length;
  const boxes=d3.select($('countryChecks')).selectAll('.check-row').data(shown,d=>d.country).join(enter=>{
    const row=enter.append('div').attr('class','check-row');
    row.append('input').attr('type','checkbox').attr('aria-label',d=>'选择 '+countryName(d.country))
      .on('change',function(_,d){
        if(this.checked)view.countries.add(d.country);else view.countries.delete(d.country);refresh();
      });
    return row;
  });
  const list=d3.select($('countries'));
  const rows=list.selectAll('.country-row').data(shown,d=>d.country).join(enter=>{
    const row=enter.append('div').attr('class','country-row');
    row.append('i').attr('class','bar').attr('aria-hidden','true');
    const label=row.append('label');
    label.append('span').attr('class','row-name');label.append('span').attr('class','row-total');return row;
  });
  rows.on('pointerenter.tip',function(e,d){
    const row=this;
    AtlasTip.show(e,'country-'+d.country,()=>{
      const current=row.__data__;
      if(!current)return null;
      const total='总计 '+AtlasTip.rate(current.sum);
      return {value:$('metric').value==='mean'?current.count+' 台 · '+total:total};
    });
  }).on('pointerleave.tip',AtlasTip.hide);
  rows.select('.bar').style('width',d=>100*d[metric]/max+'%')
    .style('background',d=>firstAppearanceColors.get(d.country));
  boxes.select('input').property('checked',d=>view.countries.has(d.country));
  rows.select('label').each(function(d){
    const label=d3.select(this);
    const average=prettySpeed(d.mean);

    label.select('.row-name').text(countryName(d.country));
    label.select('.row-total').text(useMean?average:d.count+' 台');
  });
  $('countryChecks').style.height=$('countries').clientHeight+'px';
  $('countryChecks').scrollTop=$('countries').scrollTop;
  list.selectAll('.empty').data(shown.length?[]:[0]).join('div').attr('class','empty').text('无匹配的国家或地区');
}
const renderNaturalAtlas=createNaturalAtlas((i,rank)=>hits.has(releases[i][rank-1].key));
function drawWorld(){renderNaturalAtlas(view.current,selection);}
$('layer').onchange=drawWorld;
function drawPlanet(){window.leaderFlight.draw(view.current,Boolean(view.timer));}
const drawSeats=connectSeatFlow(index=>{stopPlayback();setPeriod(index);});
let selection=null;
function card(target,s,i){
  const loc=CITY_LOCATIONS.places[CITY_LOCATIONS.editions[rawReleases[i].period][s.rank-1]];
  const root=d3.select(target);root.selectAll('*').remove();
  root.append('small').text('TOP500 · '+dates[i]+'　全球第 '+s.rank+' 名');
  root.append('b').text(s.name);
  root.append('span').attr('class','info-line').text([countryName(s.country),Number.isFinite(loc[1])&&Number.isFinite(loc[2])?loc[0]:''].filter(Boolean).join(' · '));
  root.append('span').attr('class','info-line').text('部署机构　'+(s.site||'未披露'));
  root.append('strong').text('HPL 实测性能　'+prettySpeed(s.rmax));
  target.style.setProperty('--accent',VORONOI_COLORS[s.country]);target.hidden=false;
}
function drawDetails(){
  if(!$('records').open)return;
  const i=view.current,q=$('search').value.trim().toLowerCase();
  const items=releases[i].filter(s=>hits.has(s.key)).filter(s=>!q||[s.name,s.site,countryName(s.country),s.country].join(' ').toLowerCase().includes(q)||String(s.rank)===q.replace(/^#/, ''));
  $('resultCount').textContent=items.length+' / 500 台';
  d3.select($('results')).selectAll('button').data(items,s=>s.rank).join('button').attr('class','result')
    .attr('aria-pressed',s=>selection?.i===i&&selection.rank===s.rank)
    .each(function(s){
      const el=d3.select(this);el.selectAll('span').data(['#'+s.rank,s.name,countryName(s.country),prettySpeed(s.rmax)]).join('span').text(v=>v);
    }).on('click',(_,s)=>{
      choose(s);
    });
  if(selection&&selection.i===i&&hits.has(releases[i][selection.rank-1].key))card($('detail'),releases[i][selection.rank-1],i);
  else $('detail').hidden=true;
}

function updateCurrent(){
  periodMarker.attr('display',periodAvailable?null:'none').attr('transform','translate(0,'+dateAxis.scale(dateAt[view.current])+')');
  updateTimeline();
  $('count').textContent=periodAvailable?'命中 '+releases[view.current].filter(r=>hits.has(r.key)).length+' / 500 台':'0 期';
  $('world').style.visibility=periodAvailable?'visible':'hidden';
  document.querySelector('.planet').style.visibility=periodAvailable?'visible':'hidden';
  drawWorld();drawPlanet();countryList();drawSeats(view.current,accept,view.offset?dateAxis.range:null);drawPies();drawDetails();AtlasTip.refresh();
}

function choose(row){
  stopPlayback();
  const clearPick=!row||row.key===pinnedKey;
  const old=view.current;
  pinnedKey=clearPick?null:row.key;
  selection=clearPick?null:{i:row.edition,rank:row.rank};
  hoveredKey=null;
  if(!clearPick)$('layer').checked=true;
  if(!clearPick&&row.edition!==old){
    const end=Math.max(0,Math.min(dates.length-1,old+view.offset));
    view.current=row.edition;
    view.offset=(Math.abs(old-view.current)>=Math.abs(end-view.current)?old:end)-view.current;
    syncDateRange();refresh();
  }else{drawWorld();drawDetails();emphasize();}
}
function hoverWorld(rank){
  hoveredKey=rank?releases[view.current][rank-1].key:null;emphasize();
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&pinnedKey){choose(null);AtlasTip.hide();}});
function update(){
  hits=new Set(selectedRows.map(r=>r.key));
  if(selection&&(selection.i!==view.current||!hits.has(pinnedKey))){selection=null;pinnedKey=null;emphasize();}
  chips();updateCurrent();
}
function clear(){
  stopPlayback();view.countries=new Set(countryKeys);view.continent='';$('continent').value='';$('countryQuery').value='';
}
window.atlasDashboard={choose,hoverWorld,hoverLine(row){renderNaturalAtlas.hoverFromLine(row?.edition===view.current?row.rank:null);},drawDetails,accept,lineColor,clear,update,extend,orderPies,stop:stopPlayback,
  clearOffset(){view.offset=0;syncDateRange();}
};
for(const root of [document,sideRoot]){
  for(const node of root.querySelectorAll('button[title],select[title],#countrySort')){
    node.dataset.hint=node.title||node.getAttribute('aria-label');
    node.removeAttribute('title');
    AtlasTip.bind(node,'control-'+node.id,()=>({description:node.dataset.hint}));
  }
}
syncDateRange();
refresh();

