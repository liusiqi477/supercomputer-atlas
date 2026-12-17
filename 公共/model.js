'use strict';
const AtlasModel = (() => {
  const bands = [
    {max:3, label:'1–3', color:'#ac7a13'},
    {max:10, label:'4–10', color:'#b82557'},
    {max:50, label:'11–50', color:'#da6924'},
    {max:100, label:'51–100', color:'#14877b'},
    {max:500, label:'101–500', color:'#858a83'}
  ];
  const medals = ['#c69424','#8c9291','#b3764b'];
  const band = rank => bands.findIndex(item => rank <= item.max);
  function performance(value) {
    const units = [[1000,'EFlop/s'],[1,'PFlop/s'],[0.001,'TFlop/s'],[0.000001,'GFlop/s']];
    const [factor,unit] = units.find(([factor]) => value >= factor) || units[3];
    return (value/factor).toLocaleString('en',{maximumFractionDigits:2}) + ' ' + unit;
  }
  function prepare(releases) {
    let previous = new Map();
    for (const release of releases) {
      const used = new Map(), counts = new Map(), assignments = new Map();
      for (const system of release.systems) {
        const c = system.country;
        if (!used.has(c)) {used.set(c,new Set()); counts.set(c,{country:c,count:0,top:0});}
        const row = counts.get(c);
        row.count++;
        if (system.rank <= 10) row.top++;
        const old = previous.get(system.id);
        if (old?.country === c) {assignments.set(system.id,old); used.get(c).add(old.slot);}
      }
      const next = new Map();
      for (const system of release.systems) {
        const c = system.country;
        if (!assignments.has(system.id)) {
          let slot = next.get(c) || 0;
          while (used.get(c).has(slot)) slot++;
          used.get(c).add(slot); next.set(c,slot+1);
          assignments.set(system.id,{country:c,slot});
        }
        system.slot = assignments.get(system.id).slot;
      }
      previous = assignments;
      release.rows = Array.from(counts.values()).sort((a,b)=>b.count-a.count || b.top-a.top || a.country.localeCompare(b.country));
      release.date = new Date(Date.UTC(+release.period.slice(0,4),+release.period.slice(4)-1,1));
    }
  }
  function symbols(systems, layout, view) {
    const placed = systems.filter(s=>Object.hasOwn(layout.slots,s.country)).map(s=>{
      const [x,y] = layout.slots[s.country][s.slot];
      return {s,x,y,px:x,py:y,external:s.slot >= (layout.overflow[s.country]?.first ?? Infinity)};
    });
    // Offset only the cup glyph when its footprint would obscure neighbouring systems.
    const trophies = [];
    for (const p of placed.filter(p=>p.s.rank<=3)) {
      const occupied = placed.filter(other=>other!==p);
      const rings = layout.outlines[p.s.country].split('M').slice(1).map(part =>
        part.slice(0,-1).split('L').map(pair => pair.split(',').map(Number)));
      function inland(x,y) {
        let inside=false;
        for(const ring of rings) {
          for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
            const [ax,ay]=ring[i],[bx,by]=ring[j];
            if((ay>y)!==(by>y) && x<(bx-ax)*(y-ay)/(by-ay)+ax) inside=!inside;
          }
        }
        return inside;
      }
      let found=false;
      for(const preferLand of [true,false]) {
        const limit=preferLand?28:100;
        for(let r=0;r<=limit && !found;r+=3) {
          const steps=r?Math.ceil(2*Math.PI*r/3):1;
          for(let i=0;i<steps;i++) {
            const angle=-Math.PI/2+i*2*Math.PI/steps;
            const x=p.x+r*Math.cos(angle),y=p.y+r*Math.sin(angle);
            if(x<9||x>view[0]-9||y<9||y>view[1]-9) continue;
            if(occupied.some(o=>Math.hypot(o.x-x,o.y-y)<9.9)) continue;
            if(trophies.some(o=>Math.hypot(o.px-x,o.py-y)<18)) continue;
            if(preferLand && !inland(x,y)) continue;
            p.px=x;p.py=y;found=true;break;
          }
        }
        if(found)break;
      }
      trophies.push(p);
    }
    return placed;
  }
  return {bands,medals,band,performance,prepare,symbols};
})();
