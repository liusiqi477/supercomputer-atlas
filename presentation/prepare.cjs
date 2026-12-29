// Run from the project root when the source data changes: node presentation/prepare.cjs
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const R=Function(read('公共/decode.js')+read('公共/atlas-data.js')+';return SYSTEM_DATA.releases')();
const periods=R.map(r=>r.period);
const at=date=>R[periods.indexOf(date)];
const cn=r=>r.country==='China',research=r=>r.segment==='Research',mpp=r=>r.architecture==='MPP';
const total=a=>a.reduce((s,r)=>s+r.rmax,0);
const base=at('201911'),rows=base.systems.filter(research),sub=rows.filter(mpp);
function summarize(r,c){
 const a=r.systems.filter(x=>x.country===c),power=total(a);
 const count=(key,value)=>a.filter(x=>x[key]===value).length;
 return {n:a.length,share:(100*power/r.total).toFixed(2),
  cluster:count('architecture','Cluster'),industry:count('segment','Industry'),research:a.filter(research).length,
  mpp:a.filter(mpp).length,mppShare:power?(100*total(a.filter(mpp))/power).toFixed(2):null,
  high:a.filter(x=>x.rmax>=10).length,hp:count('vendor','Hewlett-Packard'),ibm:count('vendor','IBM'),
  sugon:count('vendor','Sugon'),lenovo:count('vendor','Lenovo'),inspur:count('vendor','Inspur')};
}
const pair=R.map((r,i)=>{
 const china=summarize(r,'China'),us=summarize(r,'United States');
 const before=new Set(R[i-1]?.systems.filter(cn).map(x=>x.id));
 china.joined=r.systems.filter(s=>cn(s)&&!before.has(s.id)).length;
 return {china,us};
});
const get=d=>pair[periods.indexOf(d)];
const facts={periods,pair,records:R.reduce((n,r)=>n+r.systems.length,0),
 share:get('201911').china.share,research:rows.length,mpp:sub.length};
assert.equal(periods.length,68);
assert(R.every(r=>r.systems.length===500));
assert.equal(new Set(R.flatMap(r=>r.systems.map(s=>s.country))).size,64);
assert.deepEqual([rows.length,sub.length],[101,32]);
assert.equal(R.find(r=>r.byCountry.get('China')?.count>r.byCountry.get('United States').count).period,'201606');
assert.equal(R.find(r=>r.byCountry.get('China')?.sum>r.byCountry.get('United States').sum).period,'201606');
for(const [date,counts,shares] of [
 ['200911',[21,277],['4.93','58.68']],['201506',[37,233],['13.67','44.47']],
 ['201511',[109,199],['21.23','41.31']],['201606',[168,165],['37.27','30.53']],
 ['201911',[228,117],['32.29','37.10']],['202411',[63,173],['2.72','55.26']]
]){
 const {china,us}=get(date);
 assert.deepEqual([china.n,us.n],counts);assert.deepEqual([china.share,us.share],shares);
}
const {us:u}=get('200911'),{china:j}=get('201506'),{china:k}=get('201511'),{china:m}=get('201606');
assert.deepEqual([u.hp,u.ibm,u.cluster,u.industry],[117,109,238,189]);
assert.deepEqual([j.cluster,j.industry,k.cluster,k.industry,k.sugon,k.lenovo,k.inspur],[34,22,106,84,49,24,15]);
assert.deepEqual([m.cluster,m.mpp,m.mppShare],[165,3,'45.57']);
const {china,us}=get('201911');
assert.deepEqual([china.high,us.high,china.industry,us.research],[2,8,179,40]);
assert.equal(Math.max(...pair.map(p=>p.china.n)),228);
const late=['202306','202311','202406','202411'].map(d=>get(d).china);
assert.deepEqual(late.map(v=>v.n),[134,104,80,63]);
assert.deepEqual(late.slice(1).map(v=>v.joined),[0,0,0]);
const markup=read('联动画布.html');
assert(markup.includes('id="slot-3"')&&markup.includes('id="chronology"'));
fs.writeFileSync(path.join(__dirname,'offline.js'),'// 离线入口沿用原画布 HTML 和全部外部资源。由 prepare.cjs 生成。\nwindow.ATLAS_STORY='+JSON.stringify({facts,markup})+';\n');
console.log('Verified',facts.records,'records and both case studies');
