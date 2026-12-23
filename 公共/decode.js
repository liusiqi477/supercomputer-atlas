'use strict';
// 还原视图用到的字段。三张图共用同一条记录，避免再次复制 34,000 个对象。
function decodeAtlas(dict,periods,ranked,maxAppearances){
  const releases=periods.map(({period,stats,rows,total,ratio,delta},edition)=>{
    const systems=rows.map(([id,c,v,n,s,t,rmax,a,g,appearances],j)=>({
      id,rank:j+1,country:dict.countries[c],vendor:dict.vendors[v],name:dict.names[n],
      site:dict.sites[s],city:dict.cities[t],rmax,architecture:dict.architectures[a],
      segment:dict.segments[g],appearances,edition,key:period+'-'+(j+1)
    }));
    const byCountry=new Map(stats.map(([c,[count,sum]])=>[dict.countries[c],{count,sum,mean:sum/count}]));
    return {period,systems,byCountry,total,ratio,delta};
  });
  return {releases,ranked,maxAppearances};
}

function decodeLayout({period,country,points,paths}){
  // 只在第一次显示该期时连接顶点，后续重用已解码的多边形。
  let cells;
  return {period,country,get cells(){
    if(!cells){
      cells=paths.map(poly=>poly.map(i=>points[i]));
      paths=null;points=null;
    }
    return cells;
  }};
}
