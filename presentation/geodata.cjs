// Build only. The browser reads the packaged file and never needs sibling projects.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const scripts='../compute-atlas/scripts/';
const dataset=Function(read('公共/decode.js')+read('公共/atlas-data.js')+';return SYSTEM_DATA')();
const raw=Function(read('公共/top500.js')+';return SYSTEM_DATA.releases')();
const loc=Function(read('公共/city-locations.js')+';return CITY_LOCATIONS')();
const seen=new Map(),countries=new Set();
dataset.releases.forEach(({period,systems},i)=>{
 assert.equal(raw[i].period,period);
 systems.forEach(({country,rmax,name},j)=>{
  const original=raw[i].systems[j];
  assert.deepEqual([country,rmax,name],[original.country,original.rmax,original.name]);
  countries.add(country);
  const [city,lon,lat]=loc.places[loc.editions[period][j]];
  // Deliberately exclude display_lon/display_lat (country fallbacks).
  if(!city||!Number.isFinite(lon)||!Number.isFinite(lat))return;
  const key=[lon,lat].join(',');
  if(!seen.has(key))seen.set(key,[lon,lat,i]);
 });
});
assert.equal(countries.size,64);
const coords=JSON.parse(read(scripts+'locations.json')).coords;
const code=read(scripts+'build_voronoi.cjs');
const solver=code.slice(code.indexOf('const circle ='),code.indexOf('const round='))
 .replace('if(state.max<','save(sites,w);if(state.max<');
const snapshots=[];
const save=(sites,w)=>snapshots.push(sites.map(([x,y],i)=>[x,y,(w[i]-x*x-y*y)/2]));
const {circle,measure,solve,geographicSite}=Function('coords','save',solver+';return {circle,measure,solve,geographicSite}')(coords,save);
const index=dataset.releases.findIndex(r=>r.period==='201911'),release=dataset.releases[index];
const names=[...release.byCountry.keys()].sort(),sites=names.map(geographicSite);
const weights=names.map(c=>release.systems.filter(s=>s.country===c).reduce((a,s)=>a+s.rmax,0));
const weighted=solve(circle,sites,weights);
const frames=snapshots.splice(0);
const centers=weighted.map(measure);
// Resolve at intermediate centroid positions to prevent collapsing small neighbours.
for(let t=1;t<=16;t++){
 const shifted=sites.map(([x,y],i)=>[x+(centers[i].x-x)*t/32,y+(centers[i].y-y)*t/32]);
 solve(circle,shifted,weights);
 frames.push(snapshots.at(-1)); snapshots.length=0;
}
const exact=Function(read('公共/transition-sites.js')+';return TRANSITION_SITES')()[index];
const err=Math.max(...frames.at(-1).flatMap((s,i)=>s.map((x,j)=>Math.abs(x-exact[names[i]][j]))));
assert(err<1e-8); frames[frames.length-1]=names.map(k=>exact[k]);
const land=JSON.parse(read('../long-march/.cache/ne_50m_land.json'));
const coast=land.features.flatMap(({geometry:g})=>g.type==='Polygon'?[g.coordinates]:g.coordinates)
 .map(poly=>poly.map(ring=>ring.map(([x,y])=>[+x.toFixed(3),+y.toFixed(3)])));
fs.writeFileSync(path.join(__dirname,'geodata.js'),'// Natural Earth 1:50m Land (public domain) · original TOP500 city coordinates and power planes\nwindow.EARTH='+JSON.stringify({
 coast,points:[...seen.values()],names,anchors:names.map(k=>coords[k]),frames,adjust:frames.length-17
})+';\n');
console.log({countries:countries.size,points:seen.size,anchors:names.length,frames:frames.length,err});
