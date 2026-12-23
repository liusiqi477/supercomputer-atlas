// 在仓库根目录运行 node tools/build-web.cjs，无需安装依赖。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const dir = path.resolve(__dirname, '../公共');
function read(name, key) {
  const source = fs.readFileSync(path.join(dir,name+'.js'),'utf8');
  const mark = 'const '+key+' = ';
  const start = source.indexOf(mark);
  assert(start >= 0, name+' 缺少 '+key);
  return JSON.parse(source.slice(start+mark.length).split(/;\s*(?:const |$)/)[0]);
}
const data = read('top500','SYSTEM_DATA').releases;
const geo = read('atlas','GEOGRAPHY');
const hardware = read('parallel-data','PARALLEL_DATA');
const cities = read('city-locations','CITY_LOCATIONS');
const layouts = read('voronoi-layout','VORONOI_LAYOUT');
const colors = read('voronoi-layout','VORONOI_COLORS');
const d3 = require(path.join(dir,'d3.min.js'));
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

// 字符串只存一份。ID 仅用于同机跨期匹配，统一为连续整数。
function dictionary(){
  const entries = new Map();
  return {code(value){
    if(!entries.has(value)) entries.set(value,entries.size);
    return entries.get(value);
  }, values(){return [...entries.keys()];}};
}
const countries=dictionary(), names=dictionary(), sites=dictionary(), vendors=dictionary();
const town=dictionary(), ids=dictionary(), running=new Map();
const frequencies = {country:new Map(),vendor:new Map(),architecture:new Map(),segment:new Map()};
const count=(field,value)=>field.set(value,(field.get(value)||0)+1);
const periods = data.map(({period,systems},i)=>{
  const extra=hardware.editions[i];
  assert.equal(extra.period,period);
  assert.equal(layouts[i].period,period);
  assert.equal(systems.length,500);
  assert.equal(extra.values.length,systems.length);
  assert.equal(cities.editions[period].length,systems.length);
  assert.equal(layouts[i].cells.length,systems.length);
  const stats=new Map();
  const leader=systems[0].rmax;
  for(const s of systems) count(running,systemKey(s));
  const rows=systems.map((s,j)=>{
    assert.equal(s.rank,j+1);
    const [arch,segment]=extra.values[j];
    const place=cities.places[cities.editions[period][j]];
    const city=place&&Number.isFinite(place[1])&&Number.isFinite(place[2])?place[0]:'';
    const c=countries.code(s.country);
    if(!stats.has(c))stats.set(c,[0,0]);
    const summary=stats.get(c);
    summary[0]++;summary[1]+=s.rmax;
    count(frequencies.country,s.country);
    count(frequencies.vendor,s.vendor);
    count(frequencies.architecture,hardware.architectures[arch]);
    count(frequencies.segment,hardware.segments[segment]);
    return [ids.code(systemKey(s)),c,vendors.code(s.vendor),names.code(s.name),sites.code(s.site),
      town.code(city),s.rmax,arch,segment,running.get(systemKey(s))];
  });
  return {period,rows,stats:[...stats],total:d3.sum(systems,s=>s.rmax),
    ratio:leader/data[0].systems[0].rmax,delta:i?leader/data[i-1].systems[0].rmax-1:0};
});
const ranked=Object.fromEntries(Object.entries(frequencies).map(([k,m])=>[k,[...m].sort((a,b)=>b[1]-a[1])]));
const dictionaries={countries:countries.values(),vendors:vendors.values(),names:names.values(),sites:sites.values(),
  cities:town.values(),architectures:hardware.architectures,segments:hardware.segments};
const countryNames=Object.fromEntries(dictionaries.countries.map(c=>[c,geo.names[c]||c]));
const maxAppearances=d3.max(running.values());

// 相邻多边形共用顶点。只做无损去重，不改变坐标或轮廓顺序。
const polygons=layouts.map(({period,country,cells})=>{
  const points=[],refs=new Map();
  const paths=cells.map(poly=>poly.map(p=>{
    const key=p.join(',');
    if(!refs.has(key)){refs.set(key,points.length);points.push(p);}
    return refs.get(key);
  }));
  return {period,country,points,paths};
});
const header='// 由 tools/build-web.cjs 自动生成，请勿手工修改。\n';
const literal=x=>'JSON.parse('+JSON.stringify(JSON.stringify(x))+')';
const list=arr=>'[\n'+arr.map(literal).join(',\n')+'\n]';
function emit(file,body){
  fs.writeFileSync(path.join(dir,file),header+body+'\n');
  console.log(file,Buffer.byteLength(body),'bytes');
}
emit('atlas-data.js','const GEOGRAPHY={names:'+literal(countryNames)+'};\n'+
  'const SYSTEM_DATA=decodeAtlas('+literal(dictionaries)+',\n'+list(periods)+',\n'+literal(ranked)+','+maxAppearances+');');
emit('atlas-layout.js','const VORONOI_COLORS='+literal(colors)+';\n'+
  'const VORONOI_LAYOUT='+list(polygons)+'.map(decodeLayout);');
